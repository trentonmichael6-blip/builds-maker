/**
 * The owner's and creators' YouTube videos, short links like /ep12, and totals.
 * Totals are per day. Nothing here is ever about one visitor: no address, account or referrer
 * is stored or logged.
 */
import { waitUntil } from 'cloudflare:workers';
import { tooMany } from './dimlink.js';
import { onlyHttps } from './https.js';
import { countVisit } from './stats.js';

const MINUTE = 60_000;
const DAY = 86_400_000;
const FRESH = 15 * MINUTE;
const RETRY = 5 * MINUTE;
const FEED_TIMEOUT = 4000;
const PAGE_TIMEOUT = 5000;
const MAX_FEED = 400_000;
const MAX_PAGE = 2_000_000;
/** Videos kept per person. The feed itself only has the newest 15. */
const KEEP = 60;
const MAX_MANUAL = 40;
const PUBLIC_VIDEOS = 12;
/** One link or video can't be pushed past this in a day */
const DAY_MAX = 10_000;

const VIDEO = /^[\w-]{11}$/;
const SLUG = /^[a-z][a-z-]{0,18}\d{1,4}$/;
const TARGET =
  /^(?:builds|challenge|tested|wheel|ideas|setups|guns|scroll|start|learn|(?:builds|challenge)\/[\w-]{1,40}|creators\/\d{1,20}|guns\/[a-z\d-]{1,80})$/;
const MAX_LINKS = 4;
/** Where a creator's own links may go */
const LINK_HOSTS = new Set([
  'youtube.com',
  'twitch.tv',
  'x.com',
  'twitter.com',
  'tiktok.com',
  'instagram.com',
  'discord.gg',
  'discord.com',
  'bsky.app',
  'kick.com',
]);
const HEADERS = { 'User-Agent': 'BuildsMaker', 'Accept-Language': 'en' };

const youtubeOrigin = (env) => env.YOUTUBE_ORIGIN ?? 'https://www.youtube.com';
const dayOf = (now) => Math.floor(now / DAY);

/* ---- Reading YouTube ---- */

const named = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
/** XML entities to letters, once, so "&amp;lt;" stays "&lt;". */
const decode = (s) =>
  s.replace(/&(?:#x([\da-f]{1,6})|#(\d{1,7})|(amp|lt|gt|quot|apos));/gi, (_, hex, dec, name) => {
    if (name) {
      return named[name.toLowerCase()];
    }
    const code = hex ? Number.parseInt(hex, 16) : Number(dec);
    return code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code < 0xe000)
      ? String.fromCodePoint(code)
      : '';
  });
const cleanTitle = (s) =>
  [
    ...s
      // eslint-disable-next-line no-control-regex
      .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069\ufeff]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim(),
  ]
    .slice(0, 120)
    .join('');

/** The videos in a channel's feed. Titles are plain text and must be shown as text. */
export function parseFeed(xml, now) {
  const found = new Map();
  for (const [, entry] of xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)) {
    const id = /<yt:videoId>\s*([\w-]{11})\s*<\/yt:videoId>/.exec(entry)?.[1];
    if (!id || found.has(id) || found.size >= 15) {
      continue;
    }
    const raw = /<title>([\s\S]*?)<\/title>/.exec(entry)?.[1] ?? '';
    const cdata = /^\s*<!\[CDATA\[([\s\S]*)\]\]>\s*$/.exec(raw)?.[1];
    const published = Date.parse(/<published>([^<]{1,40})<\/published>/.exec(entry)?.[1] ?? '');
    found.set(id, {
      id,
      title: cleanTitle(cdata ?? decode(raw)) || 'Video',
      published: Number.isFinite(published) ? Math.min(Math.max(published, 0), now) : now,
      tall: /<link[^>]+href="https:\/\/www\.youtube\.com\/shorts\//.test(entry) ? 1 : 0,
    });
  }
  return [...found.values()];
}

/** Reads until `find` returns something, or gives everything up to `max`. */
async function readUntil(response, max, find) {
  const reader = response.body?.getReader();
  const decoder = new TextDecoder();
  let held = '';
  let size = 0;
  while (reader) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }
    size += value.byteLength;
    held += decoder.decode(value, { stream: true });
    const found = find?.(held);
    if (found || size > max) {
      await reader.cancel();
      return found;
    }
    if (find) {
      held = held.slice(-300); // in case it was cut in half
    }
  }
  return find ? undefined : held;
}

/** The page's own channel. Other channels are mentioned on it too, so only trust these places. */
const ownChannel = (html) =>
  /(?:<link rel="canonical" href="https:\/\/www\.youtube\.com\/channel\/|itemprop="identifier" content="|"externalId":")(UC[\w-]{22})"/.exec(
    html,
  )?.[1];

/** A channel link in any normal form. Gives the parts we use, never the text itself. */
export function readChannelLink(raw) {
  if (!raw.startsWith('https://')) {
    return undefined;
  }
  const m =
    /^https:\/\/(?:(?:www|m)\.)?youtube\.com\/(?:(@[\p{L}\p{N}][\p{L}\p{N}._·-]{1,59})|channel\/(UC[\w-]{22})|c\/([\p{L}\p{N}_-]{1,60}))(?:[/?#].*)?$/u.exec(
      decodeLink(raw),
    );
  if (!m) {
    return undefined;
  }
  const [, handle, channel, custom] = m;
  const path = channel ? `channel/${channel}` : handle || `c/${custom}`;
  return { channel, path: path.split('/').map(encodeURIComponent).join('/').replace('%40', '@') };
}
const decodeLink = (raw) => {
  try {
    return decodeURIComponent(raw.trim());
  } catch {
    return '';
  }
};

/** The video in a YouTube link. The same rules as the site's own video.ts. */
export function readVideoLink(raw) {
  if (VIDEO.test(raw)) {
    return { id: raw, tall: 0 };
  }
  if (!raw.startsWith('https://')) {
    return undefined;
  }
  const m =
    /^https:\/\/(?:(?:www|m)\.)?(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:[^#]*&)?v=|(shorts)\/|live\/|embed\/))([\w-]{11})(?![\w-])/.exec(
      raw,
    );
  return m ? { id: m[2], tall: m[1] ? 1 : 0 } : undefined;
}

async function findChannel(ctx, link) {
  if (link.channel) {
    return link.channel;
  }
  let found;
  try {
    const r = await fetch(`${youtubeOrigin(ctx.env)}/${link.path}`, {
      headers: { ...HEADERS, Accept: 'text/html' },
      signal: AbortSignal.timeout(PAGE_TIMEOUT),
    });
    if (r.ok) {
      found = await readUntil(r, MAX_PAGE, ownChannel);
    } else {
      await r.body?.cancel();
    }
  } catch {
    // Said below
  }
  return (
    found ??
    ctx.fail(
      422,
      "Couldn't find that channel on YouTube. Paste the link that has /channel/ in it: on YouTube, open the channel's description, press Share channel, then Copy channel ID, and put it after youtube.com/channel/",
    )
  );
}

/** Only the first visitor after 15 minutes gets to do this. True when it is theirs. */
const claim = async ({ q, now }, user, channel) =>
  (
    await q(
      'UPDATE channels SET checked = ? WHERE user = ? AND channel = ? AND checked <= ?',
      now,
      user,
      channel,
      now - FRESH,
    ).run()
  ).meta.changes === 1;

/** Gets the feed and writes what changed. If YouTube is down, everything saved stays. */
async function refresh({ db, q, env, now }, user, channel) {
  let feed;
  try {
    const r = await fetch(`${youtubeOrigin(env)}/feeds/videos.xml?channel_id=${channel}`, {
      headers: HEADERS,
      signal: AbortSignal.timeout(FEED_TIMEOUT),
    });
    if (r.ok) {
      const xml = await readUntil(r, MAX_FEED);
      feed = xml?.includes('<feed') ? parseFeed(xml, now) : undefined;
    } else {
      await r.body?.cancel();
    }
  } catch {
    // Tried again below
  }
  if (!feed) {
    await q(
      'UPDATE channels SET checked = ? WHERE user = ? AND channel = ? AND checked = ?',
      now - FRESH + RETRY,
      user,
      channel,
      now,
    ).run();
    return;
  }
  if (!feed.length) {
    return;
  }
  const saved = (
    await q(
      'SELECT id, title, published, tall, manual, hidden, pinned FROM videos WHERE owner = ? ORDER BY published DESC',
      user,
    ).all()
  ).results;
  const before = new Map(saved.map((v) => [v.id, v]));
  const changed = feed.filter((v) => {
    const old = before.get(v.id);
    return (
      !old ||
      old.manual ||
      old.title !== v.title ||
      old.published !== v.published ||
      old.tall !== v.tall
    );
  });
  // Newer than the oldest one in the feed but not in it: deleted or made private on YouTube.
  // Hidden ones stay on the list, so they can't come back by surprise.
  const ids = new Set(feed.map((v) => v.id));
  const oldest = Math.min(...feed.map((v) => v.published));
  const fromFeed = saved.filter((v) => !v.manual && !v.hidden && !ids.has(v.id));
  const gone = [
    ...fromFeed.filter((v) => v.published > oldest),
    ...fromFeed.filter((v) => v.published <= oldest && !v.pinned).slice(KEEP),
  ].map((v) => v.id);
  // The channel may have been changed while YouTube was answering
  const still = 'EXISTS (SELECT 1 FROM channels WHERE user = ?1 AND channel = ?2)';
  const writes = [
    ...(changed.length
      ? [
          q(
            `INSERT INTO videos (owner, id, title, published, tall)
             SELECT ?1, value->>'id', value->>'title', value->>'published', value->>'tall'
             FROM json_each(?3) WHERE ${still}
             ON CONFLICT (owner, id) DO UPDATE SET title = excluded.title,
               published = excluded.published, tall = excluded.tall, manual = 0`,
            user,
            channel,
            JSON.stringify(changed),
          ),
        ]
      : []),
    ...(gone.length
      ? [
          q(
            `DELETE FROM videos WHERE owner = ?1 AND id IN (SELECT value FROM json_each(?3)) AND ${still}`,
            user,
            channel,
            JSON.stringify(gone),
          ),
        ]
      : []),
  ];
  if (writes.length) {
    await db.batch(writes);
  }
}

/** Checks YouTube after the answer has gone out, so nobody waits for it. */
async function freshen(ctx, user, row) {
  if (row?.channel && row.checked <= ctx.now - FRESH && (await claim(ctx, user, row.channel))) {
    waitUntil(refresh(ctx, user, row.channel).catch((e) => console.error(e?.message)));
  }
}

const videoOut = (v, mine) => ({
  id: v.id,
  title: v.title,
  published: v.published,
  tall: Boolean(v.tall),
  pinned: Boolean(v.pinned),
  ...(mine && { hidden: Boolean(v.hidden), manual: Boolean(v.manual) }),
});
/** The pinned one, then the channel's newest. A hand-added one has no real date, so it goes after. */
const LATEST = 'ORDER BY pinned DESC, manual, published DESC';

/* ---- GET /home ---- */

export async function home(ctx) {
  const { db, q, env, card } = ctx;
  const nothing = { owner: null, channel: null, latest: null, builds: [] };
  if (!env.ADMIN_ID) {
    return nothing;
  }
  const [who, latest, builds] = await db.batch([
    q(
      'SELECT u.id, u.name, c.channel, c.checked FROM users u LEFT JOIN channels c ON c.user = u.id WHERE u.id = ?',
      env.ADMIN_ID,
    ),
    q(`SELECT * FROM videos WHERE owner = ? AND hidden = 0 ${LATEST} LIMIT 1`, env.ADMIN_ID),
    q(
      `SELECT b.*, u.name, 1 AS creator FROM builds b JOIN users u ON u.id = b.author
       WHERE b.author = ? AND b.hidden = 0 AND b.body->>'video' LIKE '%youtu%'
       ORDER BY b.created DESC LIMIT 6`,
      env.ADMIN_ID,
    ),
  ]);
  const owner = who.results[0];
  if (!owner) {
    return nothing;
  }
  await freshen(ctx, owner.id, owner);
  return {
    owner: { id: owner.id, name: owner.name },
    channel: owner.channel ? { id: owner.channel } : null,
    latest: latest.results[0] ? videoOut(latest.results[0]) : null,
    builds: builds.results.map((row) => ({
      ...card(row),
      // The long parts are on the build's own page
      howTo: '',
      why: undefined,
      strengths: undefined,
      weaknesses: undefined,
      swaps: undefined,
      details: {},
      wishlist: undefined,
      wishlistDetails: undefined,
    })),
  };
}

/* ---- /videos ---- */

async function videosOf(ctx, user) {
  const { db, q, env, me } = ctx;
  const mine = me?.id === user;
  const [who, list] = await db.batch([
    q(
      `SELECT u.id, c.channel, c.checked, p.links FROM users u
       LEFT JOIN channels c ON c.user = u.id LEFT JOIN page_links p ON p.user = u.id
       WHERE u.id = ?1 AND u.banned = 0
         AND (u.id = ?2 OR EXISTS (SELECT 1 FROM creators WHERE id = u.id))`,
      user,
      env.ADMIN_ID ?? '',
    ),
    q(
      `SELECT * FROM videos WHERE owner = ? ${mine ? '' : 'AND hidden = 0'} ${LATEST} LIMIT ?`,
      user,
      mine ? 200 : PUBLIC_VIDEOS,
    ),
  ]);
  const row = who.results[0];
  if (!row) {
    // Someone who stopped being a creator keeps nothing public here
    return { row, out: { channel: null, videos: [], links: [], owner: false } };
  }
  return {
    row,
    out: {
      channel: row.channel ? { id: row.channel } : null,
      videos: list.results.map((v) => videoOut(v, mine)),
      links: JSON.parse(row.links ?? '[]').filter((link) => link.url?.startsWith('https://')),
      owner: row.id === env.ADMIN_ID,
    },
  };
}

/** Up to 4 links with a name each, only to places people know. */
function readLinks(raw, text, fail) {
  if (!Array.isArray(raw) || raw.length > MAX_LINKS) {
    fail(400, `You can have up to ${MAX_LINKS} links.`);
  }
  return raw.map((l) => {
    const label = text(l?.label, 30, "The link's name", true);
    let url;
    try {
      const link = text(l.url, 200, 'The link', true);
      onlyHttps(link, fail);
      url = new URL(link);
    } catch (e) {
      if (e.status) {
        throw e;
      }
    }
    const host = url?.hostname.replace(/^(?:www|m)\./, '');
    if (
      url?.protocol !== 'https:' ||
      !LINK_HOSTS.has(host) ||
      url.username ||
      url.password ||
      url.port
    ) {
      fail(
        400,
        `${label}: use a full https link to YouTube, Twitch, X, TikTok, Instagram, Discord, Bluesky or Kick.`,
      );
    }
    return { label, url: url.href };
  });
}

/** GET /videos/:user, and changes to your own at /videos, /videos/:id and /videos/links */
export async function videos(ctx, key, sub, m) {
  const { db, q, now, need, body, text, fail } = ctx;
  if (sub) {
    fail(404, 'Nothing here.');
  }
  if (key && m === 'GET') {
    const { row, out } = await videosOf(ctx, key);
    await freshen(ctx, key, row);
    return out;
  }
  const me = need();
  if (!me.creator) {
    fail(403, 'Only creators can add videos.');
  }

  if (!key && m === 'PUT') {
    const url = text((await body()).url, 200, 'The channel link');
    if (!url) {
      await db.batch([
        q('DELETE FROM channels WHERE user = ?', me.id),
        q('DELETE FROM videos WHERE owner = ? AND manual = 0', me.id),
      ]);
      return (await videosOf(ctx, me.id)).out;
    }
    onlyHttps(url, fail);
    const link = readChannelLink(url);
    if (!link) {
      fail(400, 'Use the link to the channel, like https://youtube.com/@name', 'url');
    }
    if (tooMany(`channel ${me.id}`)) {
      fail(429, 'That is a lot of tries at once. Wait a minute and try again.');
    }
    const channel = await findChannel(ctx, link);
    // The profile only takes plain letters, so a name with others uses the channel ID
    const page = `https://www.youtube.com/${/^(?:@[\w.-]+|c\/[\w-]+)$/.test(link.path) ? link.path : `channel/${channel}`}`;
    await db.batch([
      q(
        `DELETE FROM videos WHERE owner = ?1 AND manual = 0
           AND NOT EXISTS (SELECT 1 FROM channels WHERE user = ?1 AND channel = ?2)`,
        me.id,
        channel,
      ),
      q(
        `INSERT INTO channels (user, channel, checked) VALUES (?, ?, ?)
         ON CONFLICT (user) DO UPDATE SET channel = excluded.channel, checked = excluded.checked`,
        me.id,
        channel,
        now,
      ),
      q(
        `INSERT INTO profiles (id, youtube) VALUES (?, ?)
         ON CONFLICT (id) DO UPDATE SET youtube = excluded.youtube WHERE youtube = ''`,
        me.id,
        page,
      ),
    ]);
    await refresh(ctx, me.id, channel);
    return (await videosOf(ctx, me.id)).out;
  }

  if (!key && m === 'POST') {
    const b = await body();
    const url = text(b.url, 300, 'The video link', true);
    onlyHttps(url, fail);
    const video = readVideoLink(url);
    if (!video) {
      fail(400, 'Use a link to a YouTube video, like https://youtu.be/ and the video ID.', 'url');
    }
    const n = await q(
      'SELECT COUNT(*) AS n FROM videos WHERE owner = ? AND manual = 1 AND id != ?',
      me.id,
      video.id,
    ).first();
    if (n.n >= MAX_MANUAL) {
      fail(400, `You can add up to ${MAX_MANUAL} videos by hand. Remove one first.`);
    }
    const typed = text(b.title, 120, 'The title');
    if (!typed && tooMany(`video ${me.id}`)) {
      fail(429, 'That is a lot of videos at once. Wait a minute and try again.');
    }
    // One that is on the list already is shown again, with the new title if there is one
    await q(
      `INSERT INTO videos (owner, id, title, published, tall, manual) VALUES (?1, ?2, ?3, ?4, ?5, 1)
       ON CONFLICT (owner, id) DO UPDATE SET hidden = 0,
         title = CASE WHEN ?6 THEN excluded.title ELSE title END`,
      me.id,
      video.id,
      typed || (await askTitle(ctx, video.id)),
      now,
      video.tall,
      typed ? 1 : 0,
    ).run();
    return { ok: true };
  }

  if (key === 'links' && m === 'PUT') {
    const list = readLinks((await body()).links, text, fail);
    await (
      list.length
        ? q(
            'INSERT INTO page_links (user, links) VALUES (?, ?) ON CONFLICT (user) DO UPDATE SET links = excluded.links',
            me.id,
            JSON.stringify(list),
          )
        : q('DELETE FROM page_links WHERE user = ?', me.id)
    ).run();
    return { links: list };
  }

  if (key && (m === 'PATCH' || m === 'DELETE')) {
    const row = VIDEO.test(key)
      ? await q('SELECT manual FROM videos WHERE owner = ? AND id = ?', me.id, key).first()
      : undefined;
    if (!row) {
      fail(404, "That video isn't on your list.");
    }
    if (m === 'DELETE') {
      if (!row.manual) {
        fail(400, 'That one comes from your channel, so it would come back. Hide it instead.');
      }
      await q('DELETE FROM videos WHERE owner = ? AND id = ?', me.id, key).run();
      return { ok: true };
    }
    const { hidden, pinned } = await body();
    if (
      ![hidden, pinned].every((v) => v === undefined || typeof v === 'boolean') ||
      (hidden && pinned)
    ) {
      fail(400, 'That change was not readable.');
    }
    await db.batch([
      // One pin at a time. A pinned video shows and a hidden one can't stay pinned.
      ...(pinned
        ? [
            q('UPDATE videos SET pinned = 0 WHERE owner = ? AND pinned = 1', me.id),
            q('UPDATE videos SET pinned = 1, hidden = 0 WHERE owner = ? AND id = ?', me.id, key),
          ]
        : []),
      ...(pinned === false || hidden
        ? [q('UPDATE videos SET pinned = 0 WHERE owner = ? AND id = ?', me.id, key)]
        : []),
      ...(hidden === undefined
        ? []
        : [q('UPDATE videos SET hidden = ? WHERE owner = ? AND id = ?', +hidden, me.id, key)]),
      q('SELECT 1'),
    ]);
    return { ok: true };
  }
  return fail(404, 'Nothing here.');
}

/** YouTube's own answer to "what is this video called". */
async function askTitle({ env }, id) {
  try {
    const watch = encodeURIComponent(`https://www.youtube.com/watch?v=${id}`);
    const r = await fetch(`${youtubeOrigin(env)}/oembed?url=${watch}&format=json`, {
      headers: HEADERS,
      signal: AbortSignal.timeout(FEED_TIMEOUT),
    });
    if (r.ok) {
      const { title } = JSON.parse((await readUntil(r, 20_000)) ?? '{}');
      return (typeof title === 'string' && cleanTitle(title)) || 'Video';
    }
    await r.body?.cancel();
  } catch {
    // A plain name will do
  }
  return 'Video';
}

/* ---- Short links and totals ---- */

const add = `ON CONFLICT (kind, key, day) DO UPDATE SET n = n + 1 WHERE n < ${DAY_MAX}`;

/** GET /links/:slug opens one. Everything else is for the owner. */
export async function links(ctx, slug, sub, m, ip = '') {
  const { db, q, me, now, need, body, text, fail } = ctx;
  if (sub) {
    fail(404, 'Nothing here.');
  }
  if (slug && m === 'GET') {
    const row = SLUG.test(slug)
      ? await q('SELECT target FROM links WHERE slug = ?', slug).first()
      : undefined;
    if (!row) {
      fail(404, "That link doesn't go anywhere.");
    }
    // Too many from one place still open, they just don't add to the total
    if (!me?.admin && !tooMany(`visit ${ip}`, now)) {
      await q(
        `INSERT INTO counts (kind, key, day, n) VALUES ('visit', ?, ?, 1) ${add}`,
        slug,
        dayOf(now),
      ).run();
    }
    return { target: row.target };
  }
  if (!need().admin) {
    fail(403, 'Only the site owner can do that.');
  }

  if (!slug && m === 'GET') {
    const [list, totals] = await db.batch([
      q('SELECT * FROM links ORDER BY created DESC, slug DESC LIMIT 300'),
      q(
        'SELECT kind, key, SUM(n) AS n, SUM(CASE WHEN day > ? THEN n ELSE 0 END) AS week FROM counts GROUP BY kind, key',
        dayOf(now) - 7,
      ),
    ]);
    const of = new Map(totals.results.map((t) => [`${t.kind} ${t.key}`, t]));
    const total = (kind, key) => {
      const t = of.get(`${kind} ${key}`);
      return [t?.n ?? 0, t?.week ?? 0];
    };
    const [subscribe, subscribeWeek] = total('youtube', 'subscribe');
    return {
      links: list.results.map((l) => {
        const [visits, visitsWeek] = total('visit', l.slug);
        const [clicks, clicksWeek] = l.video ? total('youtube', l.video) : [0, 0];
        return { ...l, visits, visitsWeek, clicks, clicksWeek };
      }),
      subscribe: { clicks: subscribe, clicksWeek: subscribeWeek },
    };
  }

  if (slug && m === 'PUT') {
    if (!SLUG.test(slug)) {
      fail(400, 'A short link is small letters and then a number, like ep12.', 'slug');
    }
    const b = await body();
    const target = text(b.target, 120, 'The page', true).replace(/^\//, '');
    if (!TARGET.test(target)) {
      fail(400, 'Short links only open pages on this site, like challenge or builds/ and an ID.');
    }
    const link = text(b.video, 300, 'The video link');
    onlyHttps(link, fail);
    const video = link ? readVideoLink(link) : undefined;
    if (link && !video) {
      fail(400, "That isn't a link to a YouTube video.");
    }
    await q(
      `INSERT INTO links (slug, target, video, label, created) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (slug) DO UPDATE SET target = excluded.target, video = excluded.video, label = excluded.label`,
      slug,
      target,
      video?.id ?? '',
      text(b.label, 80, 'The note'),
      now,
    ).run();
    return { ok: true };
  }

  if (slug && m === 'DELETE') {
    await db.batch([
      q('DELETE FROM links WHERE slug = ?', slug),
      q("DELETE FROM counts WHERE kind = 'visit' AND key = ?", slug),
    ]);
    return { ok: true };
  }
  return fail(404, 'Nothing here.');
}

/** Kinds of pages with a button to YouTube */
const CLICK_PAGES = new Set(
  'builds build guns gun challenge results wheel tested ideas setups creators today faq search start learn'.split(
    ' ',
  ),
);

/** POST /count {key}: someone left for YouTube. Says ok no matter what, so it can't be probed. */
export async function count(ctx, ip) {
  const { q, env, me, now, body } = ctx;
  const sent = (await body(600).catch(() => undefined)) ?? {};
  if (me?.admin) {
    return { ok: true };
  }
  if (sent.open || sent.build) {
    await countVisit(ctx, sent, ip);
    return { ok: true };
  }
  const { key, page } = sent;
  const known = typeof key === 'string' && (key === 'subscribe' || VIDEO.test(key));
  // The address is only looked at here, in memory, and forgotten within a minute or so
  if (!known || tooMany(`count ${ip}`, now)) {
    return { ok: true };
  }
  const added = await q(
    `INSERT INTO counts (kind, key, day, n) SELECT 'youtube', ?1, ?2, 1
     WHERE ?1 = 'subscribe'
       OR EXISTS (SELECT 1 FROM videos WHERE owner = ?3 AND id = ?1)
       OR EXISTS (SELECT 1 FROM links WHERE video = ?1)
       OR EXISTS (SELECT 1 FROM episodes WHERE instr(video, ?1))
       OR EXISTS (SELECT 1 FROM builds WHERE author = ?3 AND instr(body->>'video', ?1))
     ${add}`,
    key,
    dayOf(now),
    env.ADMIN_ID ?? '',
  ).run();
  // Which kind of page the button was on
  if (added.meta.changes && CLICK_PAGES.has(page)) {
    await q(
      `INSERT INTO counts (kind, key, day, n) VALUES ('from', ?, ?, 1) ${add}`,
      page,
      dayOf(now),
    ).run();
  }
  return { ok: true };
}

/** Before their builds and account are erased. */
export const forgetTraffic = ({ q }, user) =>
  [
    'DELETE FROM channels WHERE user = ?',
    'DELETE FROM page_links WHERE user = ?',
    'DELETE FROM videos WHERE owner = ?',
    "DELETE FROM counts WHERE kind = 'build' AND key IN (SELECT id FROM builds WHERE author = ?)",
  ].map((sql) => q(sql, user));
