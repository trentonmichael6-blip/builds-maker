/**
 * "Beat my score": a result on a build that others try to beat in real matches. People send match
 * numbers, never scores. Everything is worked out from Bungie's own report, like in results.js.
 */
import { BATCH, accounts, bungie, judge } from './results.js';

const DAY = 86_400_000;
const TOP = 20;
/** Reports one person can have checked in a day. Kept in memory, so it's a brake, not a wall. */
const PER_DAY = 100;
/** Kills needed before a K/D counts, so 1 kill and no deaths doesn't win */
export const MIN_KILLS = 10;
const isMatch = (m) => typeof m === 'string' && /^\d{5,20}$/.test(m);

const used = new Map();
function spend(user, n, now) {
  for (const [k, v] of used) {
    if (v.until <= now) {
      used.delete(k);
    }
  }
  const mine = used.get(user) ?? { n: 0, until: now + DAY };
  if (mine.n + n > PER_DAY) {
    return false;
  }
  mine.n += n;
  used.set(user, mine);
  return true;
}

/** What a result is worth. K/D is rounded, so two that look the same are the same. */
export const scoreOf = (metric, { k, d }) =>
  metric === 'kd' ? Math.round((k / Math.max(d, 1)) * 100) / 100 : k;

/**
 * There from start to finish, once. Joining late or leaving early makes a good K/D easy. A second
 * entry means they left and came back.
 */
export function wholeMatch(report, ids) {
  const mine = (report.entries ?? []).filter((e) =>
    ids.includes(e.player?.destinyUserInfo?.membershipId),
  );
  const value = (key) => mine[0]?.values?.[key]?.basic?.value ?? 0;
  if (mine.length !== 1 || value('completed') !== 1) {
    return false;
  }
  const length = value('activityDurationSeconds');
  const slack = Math.max(60, length * 0.1);
  return !length || (value('startSeconds') <= slack && value('timePlayedSeconds') >= length * 0.8);
}

/** Look at one match for a build. Returns { why } when it doesn't count. */
async function check(ctx, id, ids, build) {
  try {
    const { code, body: report } = await bungie(
      ctx,
      `/Platform/Destiny2/Stats/PostGameCarnageReport/${id}/`,
      'https://stats.bungie.net',
    );
    if (code !== 1 || !report) {
      // 1653: Bungie has no such match
      return { why: code === 1653 ? 'player' : 'later' };
    }
    const r = judge(report, ids, build);
    if (r.why) {
      return r;
    }
    // A PvE run that failed or was left early
    if (!wholeMatch(report, ids) || (r.kind === 'pve' && !r.win)) {
      return { why: 'part' };
    }
    const mode = report.activityDetails.mode;
    return { ...r, mode: Number.isInteger(mode) ? mode : 0 };
  } catch {
    return { why: 'later' };
  }
}

const setBy = (target, me) => Boolean(me && target?.user === me.id);

async function show({ db, q, me }, build, row) {
  const target = await q(
    `SELECT t.*, u.name FROM beat_targets t JOIN users u ON u.id = t.user
     WHERE t.build = ? AND u.banned = 0`,
    build,
  ).first();
  // The owner on any build, a creator on their own, but nobody else replaces the owner's
  const canSet = Boolean(
    me &&
    !me.banned &&
    (me.admin || (me.creator && row.author === me.id && (!target || setBy(target, me)))),
  );
  if (!target) {
    return { target: null, canSet, top: [], tried: 0, beaten: 0, mine: null };
  }
  const [top, counts, mine, off] = await db.batch([
    // A score below zero is one the owner took off
    q(
      `SELECT s.user, s.score, s.k, s.d, s.a, s.at, u.name FROM beat_scores s
       JOIN users u ON u.id = s.user
       WHERE s.build = ? AND s.score > 0 AND u.banned = 0
       ORDER BY s.score DESC, s.at, s.user LIMIT ${TOP}`,
      build,
    ),
    q(
      `SELECT COUNT(*) AS tried, COALESCE(SUM(score > ?2), 0) AS beaten FROM beat_scores
       WHERE build = ?1 AND score > 0`,
      build,
      target.score,
    ),
    q(
      `SELECT s.score, s.k, s.d, s.a, s.at, (SELECT COUNT(*) + 1 FROM beat_scores o
         WHERE o.build = s.build AND o.score >= s.score AND (o.score > s.score OR o.at < s.at
           OR (o.at = s.at AND o.user < s.user))) AS place FROM beat_scores s WHERE s.build = ? AND s.user = ?`,
      build,
      me?.id ?? '',
    ),
    q(
      `SELECT s.user, s.score, u.name FROM beat_scores s JOIN users u ON u.id = s.user
       WHERE s.build = ? AND s.score < 0 AND ? LIMIT ${TOP}`,
      build,
      me?.admin ? 1 : 0,
    ),
  ]);
  const person = ({ user, name }) => ({ id: user, name });
  const own = mine.results[0];
  return {
    target: {
      user: person(target),
      metric: target.metric,
      mode: target.mode,
      version: target.version,
      score: target.score,
      k: target.k,
      d: target.d,
      a: target.a,
      at: target.at,
      created: target.created,
    },
    canSet,
    canRemove: setBy(target, me) || Boolean(me?.admin),
    top: top.results.map(({ user, name, ...s }) => ({ user: person({ user, name }), ...s })),
    tried: counts.results[0].tried,
    beaten: counts.results[0].beaten,
    mine: own?.score > 0 ? own : null,
    /** The owner took yours off */
    ...(own?.score < 0 && { off: true }),
    ...(me?.admin && {
      taken: off.results.map((r) => ({ user: person(r), score: -r.score })),
    }),
  };
}

const whys = {
  private: "Private matches don't count.",
  mode: "That match isn't the kind of activity this build is for.",
  player: "You weren't in that match, or it isn't there yet. New ones can take a few minutes.",
  class: "You weren't on this build's class.",
  guns: "This build's guns got less than 60% of your gun kills in that one.",
  part: 'You have to be there from start to finish.',
  later: "Bungie.net didn't answer. Try again in a minute.",
};

async function setTarget(ctx, build, row, state) {
  const { db, q, me, now, body, fail } = ctx;
  if (!state.canSet) {
    fail(
      403,
      state.target
        ? 'Only the person who set this score can change it.'
        : 'Only the site owner, or a creator on their own build, can set a score to beat.',
    );
  }
  const { match, metric, clear } = await body();
  if (!isMatch(match) || !['kills', 'kd'].includes(metric)) {
    fail(400, 'Pick a match, and what to beat.');
  }
  const old = await q('SELECT match, metric FROM beat_targets WHERE build = ?', build).first();
  if (old && old.match === match && old.metric === metric) {
    return show(ctx, build, row); // nothing changed, so every try stays
  }
  if (state.tried && clear !== true) {
    fail(409, `A new score starts everyone over. ${state.tried} so far would be erased.`);
  }
  if (!spend(me.id, 1, now)) {
    fail(429, "That's all the matches that can be checked today. Try again tomorrow.");
  }
  const ids = await accounts(ctx).catch(() => []);
  if (!ids.length) {
    fail(502, whys.later);
  }
  const r = await check(ctx, match, ids, row);
  if (r.why) {
    fail(r.why === 'later' ? 502 : 400, whys[r.why]);
  }
  if (!r.mode) {
    fail(400, "Bungie.net doesn't say what kind of match that was. Pick another one.");
  }
  if (metric === 'kd' && (r.kind === 'pve' || r.k < MIN_KILLS)) {
    fail(
      400,
      r.kind === 'pve'
        ? 'K/D is for PvP and Gambit. Pick most kills.'
        : `A K/D needs at least ${MIN_KILLS} kills in the match.`,
    );
  }
  await db.batch([
    q('DELETE FROM beat_scores WHERE build = ?', build),
    q(
      `INSERT OR REPLACE INTO beat_targets
         (build, user, match, metric, mode, version, score, k, d, a, at, created)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      build,
      me.id,
      match,
      metric,
      r.mode,
      row.version,
      scoreOf(metric, r),
      r.k,
      r.d,
      r.a,
      r.at,
      now,
    ),
  ]);
  return show(ctx, build, row);
}

async function submit(ctx, build, row) {
  const { q, me, now, body, fail } = ctx;
  const { matches } = await body();
  if (
    !Array.isArray(matches) ||
    !matches.length ||
    matches.length > BATCH ||
    !matches.every(isMatch)
  ) {
    fail(400, `Send 1 to ${BATCH} matches at a time.`);
  }
  const target = await q('SELECT * FROM beat_targets WHERE build = ?', build).first();
  if (!target) {
    fail(404, "There's no score to beat on this build anymore.");
  }
  if (setBy(target, me)) {
    fail(400, 'This is your own score. Others try to beat it.');
  }
  const mine = await q(
    'SELECT match, score FROM beat_scores WHERE build = ? AND user = ?',
    build,
    me.id,
  ).first();
  if (mine?.score < 0) {
    fail(403, 'The site owner took your result off this one.');
  }
  const ask = [...new Set(matches)];
  if (!spend(me.id, ask.length, now)) {
    fail(429, "That's all the matches you can send today. Try again tomorrow.");
  }
  const ids = await accounts(ctx).catch(() => []);
  if (!ids.length) {
    fail(502, whys.later);
  }
  const elsewhere = new Set(
    (
      await q(
        `SELECT match FROM beat_scores
         WHERE user = ? AND build != ? AND match IN (SELECT value FROM json_each(?))`,
        me.id,
        build,
        JSON.stringify(ask),
      ).all()
    ).results.map((r) => r.match),
  );
  const judged = await Promise.all(
    ask.map(async (id) => {
      if (elsewhere.has(id)) {
        return [id, { why: 'used' }];
      }
      const r = await check(ctx, id, ids, row);
      return [
        id,
        r.why
          ? r
          : r.mode !== target.mode
            ? { why: 'playlist' }
            : r.at < target.created
              ? { why: 'before' }
              : target.metric === 'kd' && r.k < MIN_KILLS
                ? { why: 'kills' }
                : { ...r, id, score: scoreOf(target.metric, r) },
      ];
    }),
  );
  // Same score: the one played first
  const best = judged
    .map(([, r]) => r)
    .filter((r) => !r.why)
    .sort((a, b) => b.score - a.score || a.at - b.at)[0];
  let saved = false;
  if (best) {
    // Checked again while saving, since Bungie can take seconds: the same score to beat is still
    // there, the build still shows, and the match isn't on another build
    const done = await q(
      `INSERT INTO beat_scores (build, user, match, score, k, d, a, at, created)
       SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9
       WHERE EXISTS (SELECT 1 FROM beat_targets WHERE build = ?1 AND created = ?10 AND match = ?11)
         AND EXISTS (SELECT 1 FROM builds WHERE id = ?1 AND hidden = 0)
         AND EXISTS (SELECT 1 FROM users WHERE id = ?2 AND banned = 0)
         AND NOT EXISTS (SELECT 1 FROM beat_scores WHERE user = ?2 AND match = ?3 AND build != ?1)
       ON CONFLICT (build, user) DO UPDATE SET match = excluded.match, score = excluded.score,
         k = excluded.k, d = excluded.d, a = excluded.a, at = excluded.at,
         created = excluded.created
       WHERE beat_scores.score > 0 AND excluded.score > beat_scores.score`,
      build,
      me.id,
      best.id,
      best.score,
      best.k,
      best.d,
      best.a,
      best.at,
      now,
      target.created,
      target.match,
    ).run();
    saved = done.meta.changes > 0;
  }
  const state = await show(ctx, build, row);
  if (state.target?.created !== target.created) {
    fail(409, 'The score to beat changed while yours was being checked. Look again and resend.');
  }
  return {
    results: Object.fromEntries(judged.map(([id, r]) => [id, r.why ?? 'counted'])),
    best: best ? { score: best.score, k: best.k, d: best.d, a: best.a } : null,
    /** It is their new best */
    saved,
    state,
  };
}

/**
 * GET /beat/<build>            the score to beat, who tried, and how you did
 * POST /beat/<build>           { matches }: your tries
 * PUT /beat/<build>            { match, metric, clear }: set the score to beat
 * DELETE /beat/<build>/target  take it off, and every try with it
 * DELETE /beat/<build>/me      take your own try off
 * DELETE /beat/<build>/<user>  the owner takes one off. That person can't try again until the
 *                              score changes, or until PUT on the same address puts it back.
 */
export async function beat(ctx, build, sub, method) {
  const { db, q, me, need, fail } = ctx;
  if (!build) {
    fail(404, 'Nothing here.');
  }
  if (method !== 'GET') {
    need();
  }
  const found = await q(
    'SELECT author, mode, class, version, body, hidden FROM builds WHERE id = ?',
    build,
  ).first();
  if (!found || (found.hidden && found.author !== me?.id && !me?.admin)) {
    fail(404, "That build isn't here anymore.");
  }
  const { loadout, wishlist } = JSON.parse(found.body);
  const row = {
    author: found.author,
    version: found.version,
    mode: found.mode,
    cls: found.class,
    guns: [...(loadout?.equipped ?? []), ...(wishlist?.equipped ?? [])].map((i) => i.hash),
  };

  if (!sub && method === 'GET') {
    return show(ctx, build, row);
  }
  if (!sub && method === 'POST') {
    if (found.hidden) {
      fail(400, "This build is hidden, so it doesn't take scores.");
    }
    return submit(ctx, build, row);
  }
  if (!sub && method === 'PUT') {
    return setTarget(ctx, build, row, await show(ctx, build, row));
  }
  if (sub === 'me' && method === 'DELETE') {
    await q(
      'DELETE FROM beat_scores WHERE build = ? AND user = ? AND score > 0',
      build,
      me.id,
    ).run();
    return show(ctx, build, row);
  }
  if (sub === 'target' && method === 'DELETE') {
    const target = await q('SELECT user FROM beat_targets WHERE build = ?', build).first();
    if (target && !me.admin && !setBy(target, me)) {
      fail(403, 'Only the person who set this score can take it off.');
    }
    await db.batch(forgetBeat(ctx, build));
    return show(ctx, build, row);
  }
  if (sub && (method === 'DELETE' || method === 'PUT')) {
    if (!me.admin) {
      fail(403, 'Only the site owner can do that.');
    }
    await q(
      `UPDATE beat_scores SET score = ABS(score) * ? WHERE build = ? AND user = ?`,
      method === 'PUT' ? 1 : -1,
      build,
      sub,
    ).run();
    return show(ctx, build, row);
  }
  return fail(404, 'Nothing here.');
}
export const forgetBeat = ({ q }, build) => [
  q('DELETE FROM beat_scores WHERE build = ?', build),
  q('DELETE FROM beat_targets WHERE build = ?', build),
];
/** Before their builds are erased, and when someone is banned. */
export const forgetBeatPerson = ({ q }, user) => [
  q('DELETE FROM beat_scores WHERE user = ?', user),
  q(
    `DELETE FROM beat_scores WHERE build IN (SELECT build FROM beat_targets WHERE user = ?1
       UNION SELECT id FROM builds WHERE author = ?1)`,
    user,
  ),
  q(
    `DELETE FROM beat_targets WHERE user = ?1 OR build IN (SELECT id FROM builds WHERE author = ?1)`,
    user,
  ),
];
