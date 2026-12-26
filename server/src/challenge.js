/**
 * The weekly challenge: one a week, from one Tuesday 17:00 UTC reset to the next.
 * Nothing runs on a timer. The first request after the end settles it, inside one
 * transaction that only works while it is still open, so it happens exactly once.
 */
import { forget, tell } from './notify.js';

const DAY = 86_400_000;
export const WEEK = 7 * DAY;
/** A Tuesday at 17:00 UTC */
const RESET = Date.UTC(2026, 0, 6, 17);
/** When the week that contains this moment started. */
export const weekStart = (now) => RESET + Math.floor((now - RESET) / WEEK) * WEEK;

const ELEMENTS = { arc: 2, solar: 3, void: 4, stasis: 6, strand: 7 };
export const TWISTS = [
  'noExoticArmor',
  'noExoticGun',
  ...Object.keys(ELEMENTS).map((e) => `only:${e}`),
];
const EXOTIC = 6;
const KINETIC_SLOT = 1498876634;

/**
 * What is wrong with a build for this challenge, or undefined when it fits.
 * `facts` is what Bungie.net says about each item, and is only needed for twists.
 */
export function problem(challenge, equipped, facts) {
  const hashes = equipped.map((i) => i.hash);
  const missing = challenge.items.filter((i) => !i.hashes.some((h) => hashes.includes(h)));
  if (missing.length) {
    return `This build doesn't have ${missing.map((i) => i.name).join(' or ')} in its main loadout.`;
  }
  const known = challenge.twists.length ? hashes.map((h) => facts.get(h)) : [];
  for (const t of challenge.twists) {
    if (t === 'noExoticArmor' && known.some((f) => f.armor && f.tier === EXOTIC)) {
      return "This week's rule is no exotic armor, and this build has some.";
    }
    if (t === 'noExoticGun' && known.some((f) => f.weapon && f.tier === EXOTIC)) {
      return "This week's rule is no exotic guns, and this build has one.";
    }
    const element = t.startsWith('only:') && t.slice(5);
    if (element) {
      const subclass = known.find((f) => f.subclass);
      if (subclass?.element !== ELEMENTS[element]) {
        return `This week's rule needs a ${element} subclass.`;
      }
      // The Kinetic slot can't hold Arc, Solar or Void, and the others can't be asked
      // for everywhere, so only the Energy and Power slots count
      const wrong = known.some(
        (f) => f.weapon && f.bucket !== KINETIC_SLOT && f.element !== subclass.element,
      );
      if (wrong) {
        return `This week's rule needs ${element} guns in the Energy and Power slots.`;
      }
    }
  }
  return undefined;
}

/** Ask Bungie.net about items we haven't seen before, and remember the answers. */
async function readFacts({ db, q, env, fail }, hashes) {
  const list = [...new Set(hashes)].slice(0, 20);
  const rows = await q(
    'SELECT hash, facts FROM item_facts WHERE hash IN (SELECT value FROM json_each(?))',
    JSON.stringify(list),
  ).all();
  const facts = new Map(rows.results.map((r) => [r.hash, JSON.parse(r.facts)]));
  const unknown = list.filter((h) => !facts.has(h));
  const found = await Promise.all(
    unknown.map(async (h) => {
      const r = await fetch(
        `${env.BUNGIE_ORIGIN ?? 'https://www.bungie.net'}/Platform/Destiny2/Manifest/DestinyInventoryItemDefinition/${h}/`,
        { headers: { 'X-API-Key': env.WEB_API_KEY, Origin: env.SITE_ORIGIN.split(',')[0] } },
      ).catch(() => undefined);
      const d = (await r?.json().catch(() => undefined))?.Response;
      return (
        d && {
          tier: d.inventory?.tierType ?? 0,
          bucket: d.inventory?.bucketTypeHash ?? 0,
          armor: d.itemType === 2,
          weapon: d.itemType === 3,
          subclass: d.itemType === 16,
          element:
            d.itemType === 16 ? (d.talentGrid?.hudDamageType ?? 0) : (d.defaultDamageType ?? 0),
        }
      );
    }),
  );
  if (found.some((f) => !f)) {
    fail(503, "Bungie.net isn't answering, so the gear can't be checked. Try again in a bit.");
  }
  if (unknown.length) {
    await db.batch(
      unknown.map((h, i) =>
        q('INSERT OR IGNORE INTO item_facts VALUES (?, ?)', h, JSON.stringify(found[i])),
      ),
    );
  }
  unknown.forEach((h, i) => facts.set(h, found[i]));
  return facts;
}

async function check(ctx, challenge, equipped) {
  const facts = challenge.twists.length
    ? await readFacts(
        ctx,
        equipped.map((i) => i.hash),
      )
    : new Map();
  return problem(challenge, equipped, facts);
}

const read = (r) => r && { ...r, items: JSON.parse(r.items), twists: JSON.parse(r.twists) };
const open = (r) => ({
  id: r.id,
  title: r.title,
  rules: r.rules,
  items: r.items,
  twists: r.twists,
  starts: r.starts,
  ends: r.ends,
  over: r.settled > 0,
  won: r.won > 0,
});

/** Votes on a build without the author's own */
const votes = (build, user) => `
  (SELECT b.up - EXISTS (SELECT 1 FROM votes WHERE build = b.id AND user = ${user} AND v = 1)
   FROM builds b WHERE b.id = ${build})`;
const funs = (build, user) => `
  (SELECT b.fun - EXISTS (SELECT 1 FROM votes WHERE build = b.id AND user = ${user} AND fun = 1)
   FROM builds b WHERE b.id = ${build})`;

/**
 * Places from the final counts. One point per upvote and one per Fun vote since
 * entering. Ties go to more upvotes, then to whoever entered first. No points, no
 * place. The site owner can enter but never places, since they judge.
 */
const rank = ({ q, env }, challenge, when) => [
  q(
    `UPDATE challenge_entries AS e SET place = (
       SELECT r.place FROM (
         SELECT x.user, ROW_NUMBER() OVER (ORDER BY x.up + x.fun DESC, x.up DESC, x.created, x.user) AS place
         FROM challenge_entries x JOIN builds b ON b.id = x.build AND b.hidden = 0
         WHERE x.challenge = ?1 AND x.out = 0 AND x.up + x.fun > 0 AND x.user <> ?2
       ) r WHERE r.user = e.user)
     WHERE e.challenge = ?1 AND EXISTS (SELECT 1 FROM challenges WHERE id = ?1 AND ${when})`,
    challenge,
    env.ADMIN_ID ?? '',
  ),
  ...forget(
    { q },
    `kind = 'won' AND ref = ?1 AND user NOT IN
       (SELECT e.user FROM challenge_entries e WHERE e.challenge = ?1 AND e.place = 1)`,
    challenge,
  ),
];

/** The winner's own notification, worked out after ranking. */
async function congratulate(ctx, challenge) {
  const w = await ctx
    .q('SELECT user, build FROM challenge_entries WHERE challenge = ? AND place = 1', challenge)
    .first();
  if (w) {
    await ctx.db.batch(tell(ctx, w.user, 'won', challenge, { build: w.build }));
  }
}

/** Finish every challenge whose time is up. Safe to call from many requests at once. */
export async function settleDue(ctx) {
  const { db, q, now } = ctx;
  const due = await q('SELECT id FROM challenges WHERE settled = 0 AND ends <= ?', now).all();
  for (const { id } of due.results) {
    await db.batch([
      q(
        `UPDATE challenge_entries AS e SET
           up = MAX(0, COALESCE(${votes('e.build', 'e.user')}, 0) - base_up),
           fun = MAX(0, COALESCE(${funs('e.build', 'e.user')}, 0) - base_fun)
         WHERE challenge = ?1 AND EXISTS (SELECT 1 FROM challenges WHERE id = ?1 AND settled = 0)`,
        id,
      ),
      ...rank(ctx, id, 'settled = 0'),
      q(
        `UPDATE challenges SET settled = ?2,
           won = EXISTS (SELECT 1 FROM challenge_entries WHERE challenge = ?1 AND place = 1)
         WHERE id = ?1 AND settled = 0`,
        id,
        now,
      ),
    ]);
    await congratulate(ctx, id);
  }
}

/** Places again after someone is taken out of a finished challenge. */
async function rerank(ctx, id) {
  const { db, q } = ctx;
  await db.batch([
    ...rank(ctx, id, 'settled > 0'),
    q(
      `UPDATE challenges SET won = EXISTS (SELECT 1 FROM challenge_entries WHERE challenge = ?1 AND place = 1)
       WHERE id = ?1 AND settled > 0`,
      id,
    ),
  ]);
  await congratulate(ctx, id);
}

/** A banned person loses their entries and wins. */
export async function banEntries(ctx, user) {
  const mine = await ctx.q('SELECT challenge FROM challenge_entries WHERE user = ?', user).all();
  await ctx
    .q("UPDATE challenge_entries SET out = 1, why = 'Banned', place = NULL WHERE user = ?", user)
    .run();
  for (const { challenge } of mine.results.slice(-5)) {
    await rerank(ctx, challenge);
  }
}

/** Editing a build that is in a running challenge can't take the required gear out. */
export async function checkEdit(ctx, build, equipped) {
  const c = read(
    await ctx
      .q(
        `SELECT c.* FROM challenge_entries e JOIN challenges c ON c.id = e.challenge
         WHERE e.build = ? AND c.settled = 0 AND c.ends > ?`,
        build,
        ctx.now,
      )
      .first(),
  );
  const wrong = c && (await check(ctx, c, equipped));
  if (wrong) {
    ctx.fail(400, `${wrong} It is entered in ${c.title}, so leave the challenge first.`);
  }
}

/** Adds "won a challenge" and "featured" to builds. One small query per page. */
export async function mark({ q }, builds) {
  if (!builds.length) {
    return builds;
  }
  const rows = await q(
    `SELECT e.build, c.title FROM json_each(?1) j JOIN challenge_entries e ON e.build = j.value
       JOIN challenges c ON c.id = e.challenge WHERE e.place = 1
     UNION ALL SELECT f.build, NULL FROM json_each(?1) j JOIN featured f ON f.build = j.value`,
    JSON.stringify(builds.map((b) => b.id)),
  ).all();
  return builds.map((b) => {
    const mine = rows.results.filter((r) => r.build === b.id);
    return {
      ...b,
      wins: mine.filter((r) => r.title !== null).map((r) => r.title),
      featured: mine.some((r) => r.title === null),
    };
  });
}

/** Entries in order. Running counts are live, finished ones are frozen. */
async function entries({ q, me, env }, c, max) {
  const count = (live, frozen, base) =>
    c.settled ? `e.${frozen}` : `MAX(0, COALESCE(${live}, 0) - e.${base})`;
  const rows = await q(
    `SELECT e.user, e.build, e.created, e.place, e.out, e.why, b.title, b.version, b.class, b.mode,
       u.name, b.hidden, ${count(votes('e.build', 'e.user'), 'up', 'base_up')} AS got_up,
       ${count(funs('e.build', 'e.user'), 'fun', 'base_fun')} AS got_fun
     FROM challenge_entries e JOIN builds b ON b.id = e.build JOIN users u ON u.id = e.user
     WHERE e.challenge = ?1 AND (?2 = 1 OR (e.out = 0 AND b.hidden = 0))
     ORDER BY e.out, e.place IS NULL, e.place, got_up + got_fun DESC, got_up DESC, e.created LIMIT ?3`,
    c.id,
    me?.admin ? 1 : 0,
    max,
  ).all();
  return rows.results.map((r) => ({
    build: { id: r.build, title: r.title, version: r.version, classType: r.class, mode: r.mode },
    author: { id: r.user, name: r.name },
    up: r.got_up,
    fun: r.got_fun,
    created: r.created,
    place: r.place,
    judge: r.user === env.ADMIN_ID,
    out: Boolean(r.out),
    hidden: Boolean(r.hidden),
    why: r.why,
  }));
}

/** What the Builds page shows on top: the running challenge and featured builds. */
export async function hub(ctx) {
  await settleDue(ctx);
  const { q, now } = ctx;
  const [c, f] = await Promise.all([
    q(
      `SELECT c.*, (SELECT COUNT(*) FROM challenge_entries e JOIN builds b ON b.id = e.build
         WHERE e.challenge = c.id AND e.out = 0 AND b.hidden = 0) AS entries
       FROM challenges c WHERE starts <= ?1 AND ends > ?1`,
      now,
    ).first(),
    q(
      `SELECT b.id, b.title, u.name FROM featured f JOIN builds b ON b.id = f.build AND b.hidden = 0
       JOIN users u ON u.id = b.author ORDER BY f.created DESC LIMIT 3`,
    ).all(),
  ]);
  return {
    now,
    challenge: c ? { ...open(read(c)), entries: c.entries } : null,
    featured: f.results,
  };
}

function parse({ text, fail, now }, p) {
  const items = (Array.isArray(p.items) ? p.items : []).slice(0, 3).map((i) => ({
    name: text(i?.name, 80, 'The item name', true),
    hashes: (Array.isArray(i?.hashes) ? i.hashes : [])
      .filter((h) => Number.isInteger(h) && h > 0 && h <= 0xffffffff)
      .slice(0, 20),
  }));
  if (!items.length || items.some((i) => !i.hashes.length)) {
    fail(400, 'Pick a gun or exotic everyone has to use.');
  }
  const twists = TWISTS.filter((t) => Array.isArray(p.twists) && p.twists.includes(t));
  if (twists.filter((t) => t.startsWith('only:')).length > 1) {
    fail(400, 'Pick one element at most.');
  }
  const starts = p.starts;
  if (!Number.isInteger(starts) || weekStart(starts) !== starts) {
    fail(400, 'A challenge starts at a Tuesday 17:00 UTC reset.');
  }
  if (starts < weekStart(now) || starts > now + 26 * WEEK) {
    fail(400, 'Pick this week or one of the next 26.');
  }
  return {
    title: text(p.title, 60, 'The title', true),
    rules: text(p.rules, 600, 'The rules'),
    items: JSON.stringify(items),
    twists: JSON.stringify(twists),
    starts,
  };
}

/** /challenge */
export async function challenge(ctx, key, sub, m) {
  const { q, me, now, need, body, text, fail, id } = ctx;
  const owner = () => {
    need();
    if (!me.admin) {
      fail(403, 'Only the site owner can do that.');
    }
  };
  await settleDue(ctx);

  if (!key && m === 'GET') {
    const [running, next, past] = await Promise.all([
      q('SELECT * FROM challenges WHERE starts <= ?1 AND ends > ?1', now).first(),
      q('SELECT * FROM challenges WHERE starts > ? ORDER BY starts LIMIT 26', now).all(),
      q(
        `SELECT c.*, b.id AS build, b.title AS build_title, u.id AS winner, u.name, e.up, e.fun,
           (SELECT COUNT(*) FROM challenge_entries WHERE challenge = c.id AND out = 0) AS entries
         FROM challenges c LEFT JOIN challenge_entries e ON e.challenge = c.id AND e.place = 1
         LEFT JOIN builds b ON b.id = e.build AND b.hidden = 0 LEFT JOIN users u ON u.id = b.author
         WHERE c.settled > 0 ORDER BY c.starts DESC LIMIT 20`,
      ).all(),
    ]);
    const current = read(running);
    const mine =
      current && me
        ? await q(
            'SELECT build, out, why FROM challenge_entries WHERE challenge = ? AND user = ?',
            current.id,
            me.id,
          ).first()
        : undefined;
    return {
      now,
      current: current ? { ...open(current), entries: await entries(ctx, current, 100) } : null,
      mine: mine ? { ...mine, out: Boolean(mine.out) } : null,
      next: next.results[0]?.starts ?? null,
      // What is coming stays a surprise for everyone else
      planned: me?.admin ? next.results.map((r) => open(read(r))) : undefined,
      past: past.results.map((r) => ({
        ...open(read(r)),
        entries: r.entries,
        winner: r.build
          ? {
              build: { id: r.build, title: r.build_title },
              author: { id: r.winner, name: r.name },
              up: r.up,
              fun: r.fun,
            }
          : null,
      })),
    };
  }

  if (!key && m === 'POST') {
    owner();
    const c = parse(ctx, await body());
    const newId = id();
    const r = await q(
      'INSERT OR IGNORE INTO challenges (id, title, rules, items, twists, starts, ends, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      newId,
      c.title,
      c.rules,
      c.items,
      c.twists,
      c.starts,
      c.starts + WEEK,
      now,
    ).run();
    if (!r.meta.changes) {
      fail(409, 'There is already a challenge that week.');
    }
    return { id: newId };
  }

  const c = key && read(await q('SELECT * FROM challenges WHERE id = ?', key).first());
  if (!c || (c.starts > now && !me?.admin)) {
    fail(404, "That challenge isn't here.");
  }

  if (!sub && m === 'GET') {
    return { ...open(c), entries: await entries(ctx, c, 100) };
  }
  if (!sub && m === 'PUT') {
    owner();
    if (c.settled) {
      fail(400, 'That challenge is over.');
    }
    const p = await body();
    const n = await q(
      'SELECT COUNT(*) AS n FROM challenge_entries WHERE challenge = ?',
      key,
    ).first();
    // Nobody's entry should stop counting because the rules moved
    const next = parse(ctx, n.n || c.starts <= now ? { ...p, ...frozen(c) } : p);
    const taken = await q(
      'SELECT id FROM challenges WHERE starts = ? AND id <> ?',
      next.starts,
      key,
    ).first();
    if (taken) {
      fail(409, 'There is already a challenge that week.');
    }
    await q(
      'UPDATE challenges SET title = ?, rules = ?, items = ?, twists = ?, starts = ?, ends = ? WHERE id = ?',
      next.title,
      next.rules,
      next.items,
      next.twists,
      next.starts,
      next.starts + WEEK,
      key,
    ).run();
    return { ok: true };
  }
  if (!sub && m === 'DELETE') {
    owner();
    const r = await q(
      'DELETE FROM challenges WHERE id = ?1 AND NOT EXISTS (SELECT 1 FROM challenge_entries WHERE challenge = ?1)',
      key,
    ).run();
    if (!r.meta.changes) {
      fail(400, 'People have entered, so it has to run to the end.');
    }
    return { ok: true };
  }

  if (sub === 'enter' && (m === 'POST' || m === 'DELETE')) {
    need();
    if (now < c.starts || now >= c.ends) {
      fail(400, now < c.starts ? "That challenge hasn't started." : 'That challenge is over.');
    }
    const mine = await q(
      'SELECT build, out FROM challenge_entries WHERE challenge = ? AND user = ?',
      key,
      me.id,
    ).first();
    if (mine?.out) {
      fail(403, 'Your entry was taken out of this challenge.');
    }
    if (m === 'DELETE') {
      await q('DELETE FROM challenge_entries WHERE challenge = ? AND user = ?', key, me.id).run();
      return { ok: true };
    }
    const { build } = await body();
    if (mine?.build === build) {
      return { ok: true };
    }
    const b = await q(
      'SELECT author, hidden, body FROM builds WHERE id = ?',
      String(build),
    ).first();
    if (!b || b.hidden || b.author !== me.id) {
      fail(400, 'You can only enter a build you posted.');
    }
    const wrong = await check(ctx, c, JSON.parse(b.body).loadout?.equipped ?? []);
    if (wrong) {
      fail(400, wrong);
    }
    // Only votes from here on count, so old builds don't start ahead
    await q(
      `INSERT INTO challenge_entries (challenge, user, build, created, base_up, base_fun)
       SELECT ?1, ?2, ?3, ?4, ${votes('?3', '?2')}, ${funs('?3', '?2')}
       WHERE EXISTS (SELECT 1 FROM challenges WHERE id = ?1 AND settled = 0)
       ON CONFLICT (challenge, user) DO UPDATE SET build = excluded.build, created = excluded.created,
         base_up = excluded.base_up, base_fun = excluded.base_fun WHERE challenge_entries.out = 0`,
      key,
      me.id,
      String(build),
      now,
    ).run();
    return { ok: true };
  }

  if (sub === 'out' && m === 'POST') {
    owner();
    const p = await body();
    const r = await q(
      'UPDATE challenge_entries SET out = ?, why = ?, place = NULL WHERE challenge = ? AND user = ?',
      p.on ? 1 : 0,
      p.on ? text(p.why, 200, 'The reason', true) : '',
      key,
      String(p.user),
    ).run();
    if (!r.meta.changes) {
      fail(404, "That entry isn't here anymore.");
    }
    if (c.settled) {
      await rerank(ctx, key);
    }
    return { ok: true };
  }
  return fail(404, 'Nothing here.');
}

const frozen = (c) => ({ items: c.items, twists: c.twists, starts: c.starts });

/** Owner only: a build on top of the Builds page, and a word to its author. */
export async function feature(ctx, build) {
  const { db, q, now, me, need, body, fail } = ctx;
  need();
  if (!me.admin) {
    fail(403, 'Only the site owner can do that.');
  }
  const { on } = await body();
  const b = await q('SELECT author FROM builds WHERE id = ? AND hidden = 0', build).first();
  if (!b) {
    fail(404, "That build isn't here anymore.");
  }
  await db.batch(
    on
      ? [
          q('INSERT OR IGNORE INTO featured (build, created) VALUES (?, ?)', build, now),
          ...tell(ctx, b.author === me.id ? '' : b.author, 'featured', build, { build }),
        ]
      : [
          q('DELETE FROM featured WHERE build = ?', build),
          ...forget(ctx, "kind = 'featured' AND ref = ?1", build),
        ],
  );
  return { ok: true };
}

/** Owner only: real counts, straight from the tables. */
export async function overview({ q, me, need, fail, now }) {
  need();
  if (!me.admin) {
    fail(403, 'Only the site owner can do that.');
  }
  const week = now - 7 * DAY;
  const [counts, banned, creators, comments] = await Promise.all([
    q(
      `SELECT (SELECT COUNT(*) FROM users) AS people,
         (SELECT COUNT(*) FROM users WHERE created > ?1) AS newPeople,
         (SELECT COUNT(*) FROM builds) AS builds,
         (SELECT COUNT(*) FROM builds WHERE created > ?1) AS newBuilds,
         (SELECT COUNT(*) FROM builds WHERE hidden = 1) AS hidden,
         (SELECT COUNT(*) FROM comments WHERE deleted = 0) AS comments,
         (SELECT COUNT(*) FROM comments WHERE deleted = 0 AND created > ?1) AS newComments,
         (SELECT COUNT(*) FROM setups) AS setups,
         (SELECT COUNT(DISTINCT target) FROM reports) AS reported`,
      week,
    ).first(),
    q('SELECT id, name FROM users WHERE banned = 1 ORDER BY name LIMIT 100').all(),
    q(
      'SELECT u.id, u.name FROM creators c JOIN users u ON u.id = c.id ORDER BY u.name LIMIT 100',
    ).all(),
    q(
      `SELECT c.id, c.text, c.created, c.hidden, c.build, b.title, u.id AS author, u.name
       FROM comments c JOIN builds b ON b.id = c.build JOIN users u ON u.id = c.author
       WHERE c.deleted = 0 ORDER BY c.rowid DESC LIMIT 15`,
    ).all(),
  ]);
  return {
    counts,
    banned: banned.results,
    creators: creators.results,
    comments: comments.results.map((c) => ({ ...c, hidden: Boolean(c.hidden) })),
  };
}
