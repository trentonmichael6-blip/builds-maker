/**
 * The weekly challenge: one a week, from one Tuesday 17:00 UTC reset to the next.
 * Nothing runs on a timer. The first request after the end settles it, inside one
 * transaction that only works while it is still open, so it happens exactly once.
 */
import { forget, onPlaces, tell } from './notify.js';
import { best, hot } from './rank.js';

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

/** How many get tested, and are told their place */
export const TOP = 5;

/**
 * Places from the final counts, for one or more challenges. One point per upvote and one per Fun
 * vote since entering. Ties go to more upvotes, then to whoever entered first. No points, no place.
 * Hidden builds, banned people and anyone taken out are skipped, so places never have gaps. The
 * site owner can enter but never places, since they judge.
 */
const rank = ({ q, env }, ids, when) =>
  q(
    `UPDATE challenge_entries AS e SET place = r.place FROM (
       SELECT challenge, user, CASE WHEN fits THEN ROW_NUMBER() OVER (
         PARTITION BY challenge, fits ORDER BY up + fun DESC, up DESC, created, user) END AS place
       FROM (
         SELECT x.challenge, x.user, x.up, x.fun, x.created,
           x.out = 0 AND x.up + x.fun > 0 AND x.user <> ?2 AND b.hidden = 0 AND u.banned = 0 AS fits
         FROM challenge_entries x JOIN builds b ON b.id = x.build JOIN users u ON u.id = x.user
         WHERE x.challenge IN (SELECT value FROM json_each(?1))
       )
     ) r
     WHERE e.challenge = r.challenge AND e.user = r.user AND e.place IS NOT r.place
       AND EXISTS (SELECT 1 FROM challenges WHERE id = e.challenge AND ${when})`,
    JSON.stringify(ids),
    env.ADMIN_ID ?? '',
  );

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
      rank(ctx, [id], 'settled = 0'),
      ...onPlaces(ctx, [id]),
      q(
        `UPDATE challenges SET settled = ?2,
           won = EXISTS (SELECT 1 FROM challenge_entries WHERE challenge = ?1 AND place = 1)
         WHERE id = ?1 AND settled = 0`,
        id,
        now,
      ),
    ]);
  }
}

/** Finished challenges with an entry by this person or with this build. */
export const weeksOf = async ({ q }, { user = null, build = null }) =>
  (
    await q(
      `SELECT DISTINCT e.challenge FROM challenge_entries e JOIN challenges c ON c.id = e.challenge
       WHERE ${build ? 'e.build' : 'e.user'} = ? AND c.settled > 0`,
      build ?? user,
    ).all()
  ).results.map((r) => r.challenge);

/** Places again after an entry left a finished challenge or came back. The votes stay frozen. */
export async function placeAgain(ctx, ids) {
  if (ids.length) {
    await ctx.db.batch([rank(ctx, ids, 'settled > 0'), ...onPlaces(ctx, ids)]);
  }
}

/** The same after the owner's decision, which can also leave nobody in the top 5. */
async function judge(ctx, ids) {
  await placeAgain(ctx, ids);
  await ctx
    .q(
      `UPDATE challenges SET won = EXISTS
         (SELECT 1 FROM challenge_entries WHERE challenge = challenges.id AND place = 1)
       WHERE id IN (SELECT value FROM json_each(?)) AND settled > 0`,
      JSON.stringify(ids),
    )
    .run();
}

/**
 * A banned person loses their entries and places. Their votes come off every build in the running
 * challenge. Finished ones keep their final counts: votes have no date, so there is no telling
 * which of them were cast in time.
 */
export async function banEntries(ctx, user) {
  const { db, q, now } = ctx;
  const cast = await q(
    `SELECT b.id, b.up - (v.v = 1) AS up, b.down - (v.v = -1) AS down, b.fun - v.fun AS fun, b.created
     FROM challenges c JOIN challenge_entries e ON e.challenge = c.id AND e.user <> ?1
     JOIN votes v ON v.build = e.build AND v.user = ?1 JOIN builds b ON b.id = e.build
     WHERE c.settled = 0 AND c.ends > ?2`,
    user,
    now,
  ).all();
  await db.batch([
    ...cast.results.flatMap((b) => [
      q(
        'UPDATE builds SET up = ?, down = ?, fun = ?, hot = ?, best = ? WHERE id = ?',
        b.up,
        b.down,
        b.fun,
        hot(b.up, b.down, b.created),
        best(b.up, b.down),
        b.id,
      ),
      q('DELETE FROM votes WHERE build = ? AND user = ?', b.id, user),
    ]),
    q("UPDATE challenge_entries SET out = 1, why = 'Banned', place = NULL WHERE user = ?", user),
  ]);
  await judge(ctx, await weeksOf(ctx, { user }));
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

/** Adds top 5 places, "tested in a video" and "featured" to builds. One small query per page. */
export async function mark({ q, me }, builds) {
  if (!builds.length) {
    return builds;
  }
  const rows = await q(
    `SELECT e.build, e.place, c.id, c.title, c.starts, COALESCE(p.video, '') <> '' AS filmed, t.score
       FROM json_each(?1) j JOIN challenge_entries e ON e.build = j.value AND e.place <= ${TOP}
       JOIN challenges c ON c.id = e.challenge LEFT JOIN episodes p ON p.challenge = c.id
       LEFT JOIN tested t ON t.challenge = c.id AND t.build = e.build
     UNION ALL SELECT t.build, NULL, c.id, c.title, c.starts, COALESCE(p.video, '') <> '', t.score FROM json_each(?1) j
       JOIN tested t ON t.build = j.value AND t.pick = 1
       LEFT JOIN episodes p ON p.challenge = t.challenge
       JOIN challenges c ON c.id = t.challenge
     UNION ALL SELECT f.build, NULL, NULL, NULL, 0, 0, NULL
       FROM json_each(?1) j JOIN featured f ON f.build = j.value`,
    JSON.stringify(builds.map((b) => b.id)),
  ).all();
  return builds.map((b) => {
    const mine = rows.results.filter((r) => r.build === b.id);
    const top = mine
      .filter((r) => r.place !== null)
      .sort((x, y) => x.place - y.place || y.starts - x.starts);
    const secret = mine
      .filter((r) => !r.filmed && r.score !== null)
      .sort((x, y) => y.starts - x.starts)[0];
    const film = mine.filter((r) => r.filmed).sort((x, y) => y.starts - x.starts)[0];
    return {
      ...b,
      wins: top.filter((r) => r.place === 1).map((r) => r.title),
      top: top.map((r) => ({ place: r.place, challenge: r.id, title: r.title })),
      // So he can show it while filming, before the video is up
      ...(me?.admin && { score: secret?.score }),
      tested: film && { challenge: film.id, title: film.title, score: film.score },
      featured: mine.some((r) => r.id === null),
    };
  });
}

/** Points from accounts made after the challenge started. Only the owner sees these. */
const NEW_VOTES = `,
  (SELECT COALESCE(SUM((v.v = 1) + v.fun), 0) FROM votes v JOIN users n ON n.id = v.user
   WHERE v.build = e.build AND v.user <> e.user
     AND n.created > (SELECT starts FROM challenges WHERE id = ?1)) AS new_points`;

/** Most entries one page lists */
const MOST = 100;

/** Entries in order. Running counts are live, finished ones are frozen. */
async function entries({ q, me, env }, c, max) {
  const count = (live, frozen, base) =>
    c.settled ? `e.${frozen}` : `MAX(0, COALESCE(${live}, 0) - e.${base})`;
  const rows = await q(
    `SELECT e.user, e.build, e.created, e.place, e.out, e.why, b.title, b.version, b.class, b.mode,
       u.name, b.hidden, ${count(votes('e.build', 'e.user'), 'up', 'base_up')} AS got_up,
       ${count(funs('e.build', 'e.user'), 'fun', 'base_fun')} AS got_fun
       ${me?.admin ? NEW_VOTES : ''},
       (SELECT v.v FROM votes v WHERE v.build = e.build AND v.user = ?4) AS my_v,
       (SELECT v.fun FROM votes v WHERE v.build = e.build AND v.user = ?4) AS my_fun
     FROM challenge_entries e JOIN builds b ON b.id = e.build JOIN users u ON u.id = e.user
     WHERE e.challenge = ?1 AND (?2 = 1 OR (e.out = 0 AND b.hidden = 0))
     ORDER BY e.out, e.place IS NULL, e.place, got_up + got_fun DESC, got_up DESC, e.created LIMIT ?3`,
    c.id,
    me?.admin ? 1 : 0,
    max,
    me?.id ?? '',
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
    myVote: r.my_v ?? 0,
    myFun: Boolean(r.my_fun),
    newPoints:
      r.new_points === undefined ? undefined : Math.min(r.new_points, r.got_up + r.got_fun),
  }));
}

/** What a small card of a build shows, by build ID. */
export async function looks({ q }, builds) {
  if (!builds.length) {
    return new Map();
  }
  const rows = await q(
    `SELECT b.id, b.tags, json_extract(b.body, '$.summary') AS summary,
       json_extract(b.body, '$.preview') AS preview,
       (SELECT json_group_array(json_extract(i.value, '$.hash'))
        FROM json_each(b.body, '$.loadout.equipped') i) AS equipped
     FROM json_each(?) j JOIN builds b ON b.id = j.value`,
    JSON.stringify(builds),
  ).all();
  return new Map(
    rows.results.map((r) => [
      r.id,
      {
        summary: r.summary ?? '',
        preview: r.preview ?? undefined,
        tags: JSON.parse(r.tags),
        equipped: JSON.parse(r.equipped),
      },
    ]),
  );
}

/** One challenge with its entries. Puts places right first if a build was hidden or shown again. */
async function whole(ctx, c) {
  let list = await entries(ctx, c, MOST);
  if (c.settled && list.length < MOST) {
    const fits = list.filter((e) => !e.out && !e.hidden && !e.judge && e.up + e.fun > 0);
    if (
      fits.some((e, i) => e.place !== i + 1) ||
      list.some((e) => e.place !== null && !fits.includes(e))
    ) {
      await placeAgain(ctx, [c.id]);
      list = await entries(ctx, c, MOST);
    }
  }
  const shown = list.filter((e) => !e.out && !e.hidden && !e.judge).slice(0, TOP);
  const cards = await looks(
    ctx,
    shown.map((e) => e.build.id),
  );
  return {
    ...open(c),
    entries: list.map((e) => ({ ...e, look: cards.get(e.build.id) })),
  };
}

/** What the Builds page shows on top: the running challenge and featured builds. */
export async function hub(ctx) {
  await settleDue(ctx);
  const { q, now } = ctx;
  const [c, f, last, has] = await Promise.all([
    q(
      `SELECT c.*, (SELECT COUNT(*) FROM challenge_entries e JOIN builds b ON b.id = e.build
         WHERE e.challenge = c.id AND e.out = 0 AND b.hidden = 0) AS entries
       FROM challenges c WHERE starts <= ?1 AND ends > ?1`,
      now,
    ).first(),
    q(
      `SELECT b.id, b.title, u.name FROM featured f JOIN builds b ON b.id = f.build AND +b.hidden = 0
       JOIN users u ON u.id = b.author ORDER BY f.created DESC LIMIT 3`,
    ).all(),
    // Last week's top 5, for a few days or until its video is up
    q(
      `SELECT c.id, c.title, (SELECT COUNT(*) FROM challenge_entries e JOIN builds b ON b.id = e.build
         WHERE e.challenge = c.id AND e.place <= ${TOP} AND b.hidden = 0) AS placed,
         COALESCE((SELECT video FROM episodes WHERE challenge = c.id), '') AS video
       FROM challenges c WHERE c.settled > 0 AND c.ends > ? ORDER BY c.ends DESC LIMIT 1`,
      now - 5 * DAY,
    ).first(),
    // Pages with nothing on them stay out of the menus
    q(
      `SELECT EXISTS (SELECT 1 FROM challenges WHERE starts <= ?) AS challenge,
         EXISTS (SELECT 1 FROM episodes WHERE video <> '') AS tested,
         EXISTS (SELECT 1 FROM ideas WHERE hidden = 0) AS ideas,
         EXISTS (SELECT 1 FROM setups WHERE hidden = 0) AS setups`,
      now,
    ).first(),
  ]);
  return {
    now,
    has: Object.fromEntries(Object.entries(has).map(([page, on]) => [page, Boolean(on)])),
    challenge: c ? { ...open(read(c)), entries: c.entries } : null,
    featured: f.results,
    last:
      last?.placed && !last.video ? { id: last.id, title: last.title, placed: last.placed } : null,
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
           (SELECT COUNT(*) FROM challenge_entries WHERE challenge = c.id AND out = 0) AS entries,
           (SELECT COUNT(*) FROM challenge_entries WHERE challenge = c.id AND place <= ${TOP}) AS placed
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
      current: current ? { ...open(current), entries: await entries(ctx, current, MOST) } : null,
      mine: mine ? { ...mine, out: Boolean(mine.out) } : null,
      next: next.results[0]?.starts ?? null,
      // What is coming stays a surprise for everyone else
      planned: me?.admin ? next.results.map((r) => open(read(r))) : undefined,
      past: past.results.map((r) => ({
        ...open(read(r)),
        entries: r.entries,
        placed: r.placed,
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
    return whole(ctx, c);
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
    if (!p.on) {
      const u = await q('SELECT banned FROM users WHERE id = ?', String(p.user)).first();
      if (u?.banned) {
        fail(400, 'They are banned. Lift the ban first.');
      }
    }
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
      await judge(ctx, [key]);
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
