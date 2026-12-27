/**
 * The pictures apps show under a link. painter/ draws them and this decides what is on them.
 *
 * A picture's address ends in a code made from everything on it, so a change gives it a new address
 * and apps fetch it again. Each one is drawn the first time someone asks, then kept in `previews`.
 * Every request checks that the post can still be seen. When anything goes wrong, or there is
 * nothing to draw, the main picture is used.
 */
import { CLASSES } from './data.js';
import { lookup } from './items.js';

/** Raise this after changing how the pictures look (painter/design.js), so they are drawn again. */
const LOOK = 1;
/** The main picture is a file on the site: icons/preview-1.jpg. Give a new one a new number. */
export const MAIN = 'preview-1.jpg';
export const MAIN_ALT = 'Builds Maker: Destiny 2 builds with real match results';
const DAY = 86_400;
const HOUR = 3_600_000;
const TIMEOUT = 15_000;
const failed = new Map();

/** Letters the fonts have: Latin, Greek, Cyrillic, Hebrew and Vietnamese, with normal punctuation. */
const NOT_OURS =
  /[^\u0020-\u007e\u00a1-\u024f\u0370-\u03ff\u0400-\u052f\u05d0-\u05ea\u1e00-\u1eff\u2010-\u2014\u2018-\u201e\u2020-\u2022\u2026\u20ac\u2122]/gu;

/**
 * Text as it can be drawn. Fancy letters turn into plain ones, and emoji and letters there is no
 * font for are left out. Empty when too little is left to still be the same name.
 */
export function drawable(s) {
  const tidy = (t) => t.replace(/\s+/g, ' ').trim();
  const letters = (t) => (t.match(/[\p{L}\p{N}]/gu) ?? []).length;
  const plain = tidy(String(s ?? '').normalize('NFKC'));
  const left = tidy(plain.replace(NOT_OURS, ''));
  return letters(left) && letters(left) >= letters(plain) / 2 ? left : '';
}

const nameOf = (s) => String(s ?? '').replace(/#\d{1,4}$/, '');
/** The only pictures the painter may fetch: Bungie's own */
const art = (p) =>
  /^\/common\/destiny2_content\/screenshots\/[\w-]+\.(?:jpg|png)$/.test(p ?? '') ? p : undefined;

async function buildPicture(env, id) {
  const r = await env.DB.prepare(
    `SELECT b.title, b.version, b.mode, b.class, u.name, b.body ->> '$.preview' AS preview,
       (SELECT json_group_array(value ->> '$.hash') FROM json_each(b.body, '$.loadout.equipped')) AS hashes,
       (SELECT MAX(t.score) FROM tested t JOIN episodes p ON p.challenge = t.challenge AND p.video <> ''
        WHERE t.build = b.id) AS score
     FROM builds b JOIN users u ON u.id = b.author WHERE b.id = ? AND b.hidden = 0 AND u.banned = 0`,
  )
    .bind(id)
    .first();
  if (!r || !drawable(r.title)) {
    return undefined;
  }
  const items = [...(await lookup(env, 'items', JSON.parse(r.hashes))).values()];
  const exotics = items.filter((i) => i?.tier === 6);
  const exotic = exotics.find((i) => i.itemType === 2) ?? exotics.find((i) => i.itemType === 3);
  const cls = CLASSES[r.class] ?? CLASSES[3];
  const mode = r.mode === 'Any' ? '' : r.mode;
  const kind = [cls, mode].filter(Boolean).join(' ');
  return {
    kind: 'build',
    content: {
      title: drawable(r.title),
      version: drawable(r.version),
      exotic: drawable(exotic?.name),
      facts: kind,
      author: drawable(nameOf(r.name)),
      score: r.score ?? undefined,
      art: art(r.preview) ?? art(exotic?.shot),
    },
    alt: buildAlt({
      name: `${r.title} ${r.version}`,
      kind,
      exotic: exotic?.name,
      author: nameOf(r.name),
      score: r.score,
    }),
  };
}

export const buildAlt = ({ name, kind, exotic, author, score }) =>
  `${name}, ${kind} build${exotic ? ` with ${exotic}` : ''}${author ? ` by ${author}` : ''}${score ? `, tested ${score} out of 10` : ''}`;

/** The challenge that is running now, or undefined between weeks. */
export async function thisWeek(env, now = Date.now()) {
  const c = await env.DB.prepare(
    'SELECT id, title, rules, items, ends FROM challenges WHERE starts <= ?1 AND ends > ?1',
  )
    .bind(now)
    .first();
  return c && { ...c, items: JSON.parse(c.items) };
}

async function wheelPicture(env, id) {
  const week = await thisWeek(env);
  if (!week || week.id !== id) {
    return undefined;
  }
  const names = week.items.map((i) => i.name).join(' or ');
  const item = [...(await lookup(env, 'items', [week.items[0].hashes[0]])).values()][0];
  if (!drawable(names)) {
    return undefined;
  }
  // The owner can also pick a gun that isn't exotic
  const label = item && item.tier !== 6 ? 'This week’s pick' : 'This week’s exotic';
  return {
    kind: 'wheel',
    content: { label, exotic: drawable(names), art: art(item?.shot) },
    alt: `${label}: ${names}. Build around this.`,
  };
}

/** A finished challenge and its top 5. Only builds anyone can see. Leave the id out for the newest. */
export async function topFive(env, id) {
  const c = await env.DB.prepare(
    `SELECT id, title, items, ends FROM challenges WHERE settled > 0 AND (?1 IS NULL OR id = ?1)
     ORDER BY ends DESC LIMIT 1`,
  )
    .bind(id ?? null)
    .first();
  if (!c) {
    return undefined;
  }
  const { results } = await env.DB.prepare(
    `SELECT e.place, b.id, b.title, b.version, b.class, u.id AS author, u.name,
       b.body ->> '$.preview' AS preview
     FROM challenge_entries e JOIN builds b ON b.id = e.build AND b.hidden = 0
     JOIN users u ON u.id = b.author AND u.banned = 0
     WHERE e.challenge = ? AND e.out = 0 AND e.place <= 5 ORDER BY e.place, e.created`,
  )
    .bind(c.id)
    .all();
  return { ...c, items: JSON.parse(c.items), builds: results.slice(0, 5) };
}

async function weekPicture(env, id) {
  const week = await topFive(env, id);
  if (!week?.builds.length) {
    return undefined;
  }
  return {
    kind: 'week',
    content: {
      builds: week.builds.map((b) => ({
        place: b.place,
        title: drawable(b.title) || `${CLASSES[b.class] ?? CLASSES[3]} build`,
        version: drawable(b.version),
        author: drawable(nameOf(b.name)),
      })),
      art: art(week.builds[0].preview),
    },
    alt: `Top 5 builds: ${week.builds.map((b) => `${b.place}. ${b.title} ${b.version}`).join(', ')}`,
  };
}

const KINDS = { b: buildPicture, x: wheelPicture, t: weekPicture };

async function pictureOf(env, letter, id) {
  const p = await KINDS[letter]?.(env, id);
  if (!p) {
    return undefined;
  }
  const all = new TextEncoder().encode(JSON.stringify([LOOK, p.kind, p.content]));
  const d = new Uint8Array(await crypto.subtle.digest('SHA-1', all));
  const code = [...d.slice(0, 6)].map((x) => x.toString(16).padStart(2, '0')).join('');
  return { ...p, code, path: `/i/${letter}-${id}-${code}.jpg` };
}

export const mainPicture = (site) => ({ image: site.home + MAIN, imageAlt: MAIN_ALT });

/** For a page's head: the address of its picture and the words for it. */
export async function previewFor(site, letter, id) {
  let p;
  try {
    // Without the painter every address would only lead to the main one
    p = site.env.PAINTER && id && (await pictureOf(site.env, letter, id));
  } catch (e) {
    console.error(e?.message);
  }
  return p
    ? { image: site.origin + p.path, imageAlt: p.alt, imageSize: [1200, 630] }
    : mainPicture(site);
}

const bytesOf = (b64) =>
  Uint8Array.fromBase64
    ? Uint8Array.fromBase64(b64)
    : Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));

async function draw(env, p) {
  const painter = env.PAINTER.get(env.PAINTER.idFromName('painter'));
  let timer;
  const late = new Promise((_, no) => {
    timer = setTimeout(() => no(new Error('The painter took too long')), TIMEOUT);
  });
  try {
    return await Promise.race([painter.draw(p.kind, p.content), late]);
  } finally {
    clearTimeout(timer);
  }
}

/** GET /i/b-<build>-<code>.jpg, and x- for the wheel and t- for a top 5. */
export async function previewImage(site, name) {
  const { env } = site;
  const [, letter, id, code] = /^([bxt])-([\w-]{1,32})-([\da-f]{12})\.jpg$/.exec(name ?? '') ?? [];
  const go = (to, seconds) =>
    new Response(null, {
      status: 302,
      headers: { Location: to, 'Cache-Control': `public, max-age=${seconds}` },
    });
  const main = () => go(site.home + MAIN, 300);
  const p = letter && env.PAINTER && (await pictureOf(env, letter, id));
  if (!p) {
    return main();
  }
  if (p.code !== code) {
    return go(site.origin + p.path, 300);
  }
  const now = Date.now();
  const key = `${letter}-${id}`;
  let jpg = (
    await env.DB.prepare('SELECT jpg FROM previews WHERE key = ? AND code = ? AND until > ?')
      .bind(key, code, now)
      .first()
  )?.jpg;
  if (!jpg) {
    if (failed.get(key) > now) {
      return main();
    }
    try {
      const drawn = await draw(env, p);
      jpg = drawn.jpg;
      // With Bungie's picture missing, use this for now and try again in an hour
      await env.DB.prepare(
        `INSERT INTO previews (key, code, jpg, until) VALUES (?, ?, ?, ?)
         ON CONFLICT (key) DO UPDATE SET code = excluded.code, jpg = excluded.jpg, until = excluded.until`,
      )
        .bind(key, code, jpg, drawn.noArt ? now + HOUR : 8.64e15)
        .run();
    } catch (e) {
      console.error(e?.message);
      failed.set(key, now + 60_000);
      return main();
    }
  }
  return new Response(bytesOf(jpg), {
    headers: {
      'Content-Type': 'image/jpeg',
      'Cache-Control': `public, max-age=${DAY}`,
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

/** When builds are hidden or erased. Top 5 pictures can have them too, and are drawn again. */
export const forgetPreviews = ({ q }, build) => [
  q("DELETE FROM previews WHERE key = 'b-' || ? OR key LIKE 't-%'", build),
];
export const forgetPreviewsPerson = ({ q }, user) => [
  q(
    `DELETE FROM previews WHERE key LIKE 't-%'
       OR key IN (SELECT 'b-' || id FROM builds WHERE author = ?)`,
    user,
  ),
];
