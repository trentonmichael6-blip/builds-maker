/**
 * "Beginner friendly" builds. The author asks for it with a short sheet: why it is easy, which
 * expansions it needs and an easier swap for each item. We check the gear against Bungie's own words
 * for where it comes from, and the site owner has the last word, since "simple to play" is something
 * only a person can say. New gear in the build means it has to be looked at again.
 */
import { onlyHttps } from './https.js';
import { lookup } from './public/items.js';

export const EXPANSIONS = [
  'witch-queen',
  'lightfall',
  'final-shape',
  'edge-of-fate',
  'renegades',
  'other-pack',
];

/** Where gear can't come from in a beginner build */
const HARD =
  /\braid\b|dungeon|trials|iron banner|nightfall|grandmaster|competitive|glory|pantheon|rite of the nine|extremely rare|from past seasons?|past season|season of|episode|solstice|dawning|festival|guardian games|revelry|\bevent\b|black armory|gambit prime|flawless|eververse|bright engram/i;
/** Places and subclasses that need an expansion */
const PLACES = [
  [/throne world|wellspring/i, 'witch-queen'],
  [/neomuna|neptune/i, 'lightfall'],
  [/pale heart/i, 'final-shape'],
  [/kepler/i, 'edge-of-fate'],
  [/renegades|lawless frontier|tharsis|equilibrium/i, 'renegades'],
];
const PAID_SUBCLASS = [
  [/^(?:Threadrunner|Berserker|Broodweaver)$/, 'lightfall'],
  [/^Prismatic /, 'final-shape'],
];

/** What Bungie's data says about a build's gear: { hard, unsure, needs } with item names. */
export function judge(equipped, cards, how, all) {
  const out = { hard: [], unsure: [], needs: [] };
  const need = (key) => !out.needs.includes(key) && out.needs.push(key);
  for (const { hash } of equipped) {
    const item = all.get(hash) ?? cards.get(hash);
    if (!item) {
      out.unsure.push(`Item ${hash}`);
      continue;
    }
    if (item.itemType === 16) {
      PAID_SUBCLASS.filter(([rule]) => rule.test(item.name)).forEach(([, key]) => need(key));
      continue;
    }
    const from = how.get(hash);
    const words = from ? `${from.title} ${from.gameText ?? ''}` : '';
    PLACES.filter(([rule]) => rule.test(words)).forEach(([, key]) => need(key));
    if (HARD.test(words)) {
      out.hard.push(item.name);
    } else if (!from || from.unsure) {
      out.unsure.push(item.name);
    }
  }
  return out;
}

async function judgeBuild({ env, fail }, body) {
  const equipped = JSON.parse(body).loadout.equipped;
  const hashes = equipped.map((i) => i.hash);
  const [cards, all, how] = await Promise.all(
    ['cards', 'items', 'how'].map((kind) => lookup(env, kind, hashes)),
  );
  // Not looked up is not the same as unknown: raid gear could slip through
  if (hashes.some((h) => !all.has(h) || !how.has(h))) {
    fail(503, "Couldn't check where the gear comes from. Try again in a minute.");
  }
  return judge(equipped, cards, how, all);
}

/** What everyone sees. "Free" only when nothing in it says otherwise. */
export const sheetOf = (r) => {
  const d = JSON.parse(r.data);
  return { ...d, free: Boolean(d.free) && !d.needs.length };
};

/** Adds the sheet to builds that have the tag. */
export async function markBeginner({ q }, builds) {
  if (!builds.length) {
    return builds;
  }
  const { results } = await q(
    'SELECT build, data FROM beginner WHERE ok = 1 AND build IN (SELECT value FROM json_each(?))',
    JSON.stringify(builds.map((b) => b.id)),
  ).all();
  const by = new Map(results.map((r) => [r.build, sheetOf(r)]));
  return builds.map((b) => (by.has(b.id) ? { ...b, beginner: by.get(b.id) } : b));
}

const gear = (json) =>
  JSON.stringify(
    JSON.parse(json)
      .loadout.equipped.map((i) => [i.hash, Object.entries(i.socketOverrides ?? {}).toSorted()])
      .toSorted(),
  );
/** After an edit: different gear has to be checked again. */
export const recheck = ({ q }, id, before, after) =>
  gear(before) === gear(after) ? [] : [q('UPDATE beginner SET ok = 0 WHERE build = ?', id)];

export const forgetBeginner = ({ q }, build) => [q('DELETE FROM beginner WHERE build = ?', build)];
export const forgetBeginnerPerson = ({ q }, user) => [
  q('DELETE FROM beginner WHERE build IN (SELECT id FROM builds WHERE author = ?)', user),
];

/** The same labels someone could type as an ordinary tag */
export const RESERVED = /^(?:beginner|beginner[ -]friendly|free|free to play|f2p|new light)$/i;

/** /beginner and /beginner/:build */
export async function beginner(ctx, key, m) {
  const { q, me, now, need, body, text, fail } = ctx;
  if (!key && m === 'GET') {
    if (!need().admin) {
      fail(403, 'Only the site owner can do that.');
    }
    const [asked, classes] = await ctx.db.batch([
      q(
        `SELECT g.build, g.data, g.found, g.ok, b.title, b.version, b.class, u.name FROM beginner g
         JOIN builds b ON b.id = g.build JOIN users u ON u.id = b.author
         WHERE b.hidden = 0 ORDER BY g.ok, g.updated DESC LIMIT 100`,
      ),
      q(
        `SELECT b.class, b.mode, g.data FROM beginner g JOIN builds b ON b.id = g.build
         WHERE g.ok = 1 AND b.hidden = 0`,
      ),
    ]);
    const have = classes.results.map((r) => ({ ...r, ...sheetOf(r) }));
    const missing = [];
    for (const cls of [1, 0, 2]) {
      for (const pvp of [false, true]) {
        const fits = have.filter((b) => [cls, 3].includes(b.class) && (b.mode === 'PvP') === pvp);
        const kind = pvp ? 'PvP' : 'PvE';
        if (!fits.length) {
          missing.push({ classType: cls, kind, free: false });
        } else if (!fits.some((b) => b.free)) {
          missing.push({ classType: cls, kind, free: true });
        }
      }
    }
    return {
      missing,
      asked: asked.results.map(({ data, found, ok, ...r }) => ({
        ...r,
        ok: Boolean(ok),
        sheet: sheetOf({ data }),
        found: JSON.parse(found),
      })),
    };
  }
  if (!key) {
    fail(404, 'Nothing here.');
  }
  need();
  const b = await q('SELECT author, hidden, body FROM builds WHERE id = ?', key).first();
  if (!b || (b.author !== me.id && !me.admin)) {
    fail(b ? 403 : 404, b ? 'Only the author can do that.' : "That build isn't here anymore.");
  }
  if (m === 'GET') {
    const r = await q('SELECT data, ok, found FROM beginner WHERE build = ?', key).first();
    return {
      sheet: r ? sheetOf(r) : null,
      ok: Boolean(r?.ok),
      found: r ? JSON.parse(r.found) : await judgeBuild(ctx, b.body),
    };
  }
  if (m === 'DELETE') {
    await q('DELETE FROM beginner WHERE build = ?', key).run();
    return { ok: true };
  }
  if (m === 'POST') {
    if (!me.admin) {
      fail(403, 'Only the site owner can do that.');
    }
    const { on } = await body(200);
    const found = await judgeBuild(ctx, b.body);
    if (on && found.hard.length) {
      fail(400, `Not beginner gear: ${found.hard.join(', ')}.`);
    }
    const r = await q(
      'UPDATE beginner SET ok = ?, found = ? WHERE build = ?',
      on ? 1 : 0,
      JSON.stringify(found),
      key,
    ).run();
    if (!r.meta.changes) {
      fail(404, 'Nobody asked for it on this build.');
    }
    return { ok: true };
  }
  if (m !== 'PUT') {
    fail(404, 'Nothing here.');
  }
  if (b.author !== me.id) {
    fail(403, 'Only the author can do that.');
  }
  const sent = await body(8000);
  const why = text(sent.why, 200, 'Why it is easy', true);
  const equipped = JSON.parse(b.body).loadout.equipped;
  const swaps = {};
  for (const { hash } of equipped) {
    const swap = text(sent.swaps?.[hash], 120, 'An easier swap');
    if (swap) {
      swaps[hash] = swap;
    }
  }
  for (const words of [why, ...Object.values(swaps)]) {
    onlyHttps(words, fail);
    if (/:\/\/|\bwww\./i.test(words)) {
      fail(400, 'Leave links out of this part.');
    }
  }
  if (sent.simple !== true) {
    fail(400, 'Only easy builds can have this. Tick the box if yours is.', 'simple');
  }
  const found = await judgeBuild(ctx, b.body);
  if (found.hard.length) {
    fail(
      400,
      `These are hard to get, so it can't be a beginner build yet: ${found.hard.join(', ')}.`,
    );
  }
  const picked = (Array.isArray(sent.needs) ? sent.needs : []).filter((x) =>
    EXPANSIONS.includes(x),
  );
  const needs = EXPANSIONS.filter((x) => picked.includes(x) || found.needs.includes(x));
  const data = JSON.stringify({ why, needs, free: sent.free === true && !needs.length, swaps });
  // The owner's own builds don't have to wait for the owner
  await q(
    `INSERT INTO beginner (build, data, found, ok, updated) VALUES (?1, ?2, ?3, ?4, ?5)
     ON CONFLICT (build) DO UPDATE SET data = ?2, found = ?3, ok = ?4, updated = ?5`,
    key,
    data,
    JSON.stringify(found),
    me.admin ? 1 : 0,
    now,
  ).run();
  return { ok: true, live: me.admin };
}
