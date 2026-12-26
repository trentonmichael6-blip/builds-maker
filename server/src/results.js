/**
 * How builds do in real matches. People send match numbers, never scores: the report comes from
 * Bungie.net, so nobody can make up a win. A match counts when the person was in it, on the
 * build's class, and the build's guns got most of their weapon kills.
 */
import { best } from './rank.js';

const DAY = 86_400_000;
/** Each one is a request to Bungie, and a free Worker gets 50 in total */
export const BATCH = 5;
const PER_DAY = 400;
const PER_BUILD = 500;
/** Share of weapon kills the build's guns need */
const ENOUGH = 0.6;
/** Decided matches before a build can be sorted by results */
const PROVEN = 10;
const CLASSES = ['Titan', 'Hunter', 'Warlock'];
const PVP = 5;
const PVE = 7;
const GAMBIT = [63, 64, 75];

export const bungie = async ({ env }, path, origin) => {
  const r = await fetch(`${env.BUNGIE_ORIGIN ?? origin}${path}`, {
    headers: { 'X-API-Key': env.WEB_API_KEY },
    signal: AbortSignal.timeout(8000),
  });
  const data = await r.json();
  return { code: data?.ErrorCode, body: data?.Response };
};

export const kindOf = (modes) =>
  modes.some((m) => GAMBIT.includes(m))
    ? 'gambit'
    : modes.includes(PVP)
      ? 'pvp'
      : modes.includes(PVE)
        ? 'pve'
        : undefined;

const kindFor = { PvP: 'pvp', Gambit: 'gambit', PvE: 'pve', Raid: 'pve', Dungeon: 'pve' };

/**
 * Judge one report. Returns { why } when it doesn't count, or the numbers to keep.
 * @param {{ mode: string, cls: number, guns: number[] }} build
 */
export function judge(report, ids, build) {
  const { modes = [], isPrivate } = report?.activityDetails ?? {};
  const kind = kindOf(modes);
  if (isPrivate) {
    return { why: 'private' };
  }
  if (!kind || (kindFor[build.mode] && kindFor[build.mode] !== kind)) {
    return { why: 'mode' };
  }
  // Someone who left and came back has more than one entry
  const mine = (report.entries ?? []).filter((e) =>
    ids.includes(e.player?.destinyUserInfo?.membershipId),
  );
  if (!mine.length) {
    return { why: 'player' };
  }
  if (build.cls < 3 && mine.some((e) => e.player.characterClass !== CLASSES[build.cls])) {
    return { why: 'class' };
  }
  const value = (e, key) => e.values?.[key]?.basic?.value ?? 0;
  const sum = (key) => mine.reduce((n, e) => n + value(e, key), 0);
  let all = 0;
  let theirs = 0;
  for (const w of mine.flatMap((e) => e.extended?.weapons ?? [])) {
    const n = w.values?.uniqueWeaponKills?.basic?.value ?? 0;
    all += n;
    theirs += build.guns.includes(w.referenceId) ? n : 0;
  }
  if (!all || theirs / all < ENOUGH) {
    return { why: 'guns' };
  }
  const last = mine.at(-1);
  return {
    kind,
    at: Date.parse(report.period) || 0,
    win:
      kind === 'pve'
        ? value(last, 'completed') === 1 && value(last, 'completionReason') === 0
        : last.values?.standing !== undefined && value(last, 'standing') === 0,
    k: sum('kills'),
    d: sum('deaths'),
    a: sum('assists'),
  };
}

/** The Destiny accounts behind a Bungie.net one. Public, and they almost never change. */
export async function accounts(ctx) {
  const { q, me, now } = ctx;
  const saved = await q('SELECT ids, checked FROM players WHERE user = ?', me.id).first();
  if (saved && saved.checked > now - 30 * DAY) {
    return JSON.parse(saved.ids);
  }
  const { body } = await bungie(
    ctx,
    `/Platform/User/GetMembershipsById/${me.id}/254/`,
    'https://www.bungie.net',
  );
  const ids = (body?.destinyMemberships ?? []).map((m) => String(m.membershipId));
  if (ids.length) {
    await q(
      `INSERT INTO players (user, ids, checked) VALUES (?, ?, ?)
       ON CONFLICT (user) DO UPDATE SET ids = excluded.ids, checked = excluded.checked`,
      me.id,
      JSON.stringify(ids),
      now,
    ).run();
  }
  return ids;
}

const SUMS = `COUNT(*) AS matches, COUNT(DISTINCT user) AS players,
  COALESCE(SUM(kind != 'pve'), 0) AS decided, COALESCE(SUM(kind != 'pve' AND win = 1), 0) AS wins,
  COALESCE(SUM(kind = 'pve'), 0) AS runs, COALESCE(SUM(kind = 'pve' AND win = 1), 0) AS clears,
  COALESCE(SUM(k), 0) AS k, COALESCE(SUM(d), 0) AS d, COALESCE(SUM(a), 0) AS a`;

/** Add up a build again after its matches changed. */
export async function tally({ q, db }, builds) {
  for (const build of builds) {
    const r = await q(`SELECT ${SUMS} FROM build_matches WHERE build = ?`, build).first();
    await db.batch(
      r.matches
        ? [
            q(
              `INSERT OR REPLACE INTO build_stats
                 (build, matches, players, decided, wins, runs, clears, k, d, a, score)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              build,
              r.matches,
              r.players,
              r.decided,
              r.wins,
              r.runs,
              r.clears,
              r.k,
              r.d,
              r.a,
              r.decided >= PROVEN ? best(r.wins, r.decided - r.wins) : 0,
            ),
          ]
        : [q('DELETE FROM build_stats WHERE build = ?', build)],
    );
  }
}

/** Builds one person has matches on, to tally again once those are gone. */
export const buildsOf = async ({ q }, user) =>
  (
    await q('SELECT DISTINCT build FROM build_matches WHERE user = ? LIMIT 15', user).all()
  ).results.map((r) => r.build);
export const forgetMatches = ({ q }, user) => [
  q('DELETE FROM build_matches WHERE user = ?1', user),
  q('DELETE FROM players WHERE user = ?1', user),
];
export const forgetResults = ({ q }, build) => [
  q('DELETE FROM build_matches WHERE build = ?', build),
  q('DELETE FROM build_stats WHERE build = ?', build),
];

/** Put the short version on builds in a list. */
export async function withStats({ q }, builds) {
  if (!builds.length) {
    return builds;
  }
  const rows = await q(
    `SELECT s.* FROM json_each(?) j JOIN build_stats s ON s.build = j.value`,
    JSON.stringify(builds.map((b) => b.id)),
  ).all();
  const byBuild = new Map(rows.results.map(({ build, score: _, ...s }) => [build, s]));
  return builds.map((b) => ({ ...b, stats: byBuild.get(b.id) }));
}

export async function results(ctx, build, method) {
  const { q, me, now, need, body, fail } = ctx;
  if (method === 'POST' || method === 'DELETE') {
    need();
  }
  const row = await q(
    'SELECT author, mode, class, version, body, hidden FROM builds WHERE id = ?',
    build,
  ).first();
  if (!row || (row.hidden && row.author !== me?.id && !me?.admin)) {
    fail(404, "That build isn't here anymore.");
  }

  if (method === 'DELETE') {
    await q('DELETE FROM build_matches WHERE build = ? AND user = ?', build, me.id).run();
    await tally(ctx, [build]);
    return { ok: true };
  }

  if (method === 'POST') {
    const { matches } = await body();
    if (
      !Array.isArray(matches) ||
      !matches.length ||
      matches.length > BATCH ||
      !matches.every((m) => typeof m === 'string' && /^\d{5,20}$/.test(m))
    ) {
      fail(400, `Send 1 to ${BATCH} matches at a time.`);
    }
    const used = await q(
      `SELECT COALESCE(SUM(added > ?2), 0) AS today, COALESCE(SUM(build = ?3), 0) AS here
       FROM build_matches WHERE user = ?1`,
      me.id,
      now - DAY,
      build,
    ).first();
    if (used.today >= PER_DAY || used.here >= PER_BUILD) {
      fail(429, "That's all the matches you can add for now.");
    }
    const ids = await accounts(ctx).catch(() => []);
    if (!ids.length) {
      fail(502, "Bungie.net didn't answer. Try again in a minute.");
    }
    const { loadout, wishlist } = JSON.parse(row.body);
    const guns = [...(loadout?.equipped ?? []), ...(wishlist?.equipped ?? [])].map((i) => i.hash);
    const judged = await Promise.all(
      [...new Set(matches)].map(async (id) => {
        try {
          const { code, body: report } = await bungie(
            ctx,
            `/Platform/Destiny2/Stats/PostGameCarnageReport/${id}/`,
            'https://stats.bungie.net',
          );
          if (code === 1 && report) {
            return [id, judge(report, ids, { mode: row.mode, cls: row.class, guns })];
          }
          // 1653: Bungie has no such match
          return [id, { why: code === 1653 ? 'player' : 'later' }];
        } catch {
          return [id, { why: 'later' }];
        }
      }),
    );
    const good = judged.filter(([, r]) => !r.why);
    if (good.length) {
      // One match counts for one build per person. The latest choice wins.
      const moved = (
        await q(
          'SELECT DISTINCT build FROM build_matches WHERE user = ? AND match IN (SELECT value FROM json_each(?))',
          me.id,
          JSON.stringify(good.map(([id]) => id)),
        ).all()
      ).results.map((r) => r.build);
      await ctx.db.batch(
        good.map(([id, r]) =>
          q(
            // Sent again from another device, it keeps the version it was played on
            `INSERT INTO build_matches
               (user, match, build, version, kind, at, win, k, d, a, added)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT (user, match) DO UPDATE SET build = excluded.build,
               version = iif(build = excluded.build, version, excluded.version)`,
            me.id,
            id,
            build,
            row.version,
            r.kind,
            r.at,
            r.win ? 1 : 0,
            r.k,
            r.d,
            r.a,
            now,
          ),
        ),
      );
      await tally(ctx, [...new Set([build, ...moved])]);
    }
    return { results: Object.fromEntries(judged.map(([id, r]) => [id, r.why ?? 'counted'])) };
  }

  if (method === 'GET') {
    const [total, author, versions, recent, mine] = await ctx.db.batch([
      q(`SELECT ${SUMS} FROM build_matches WHERE build = ?`, build),
      q(`SELECT ${SUMS} FROM build_matches WHERE build = ? AND user = ?`, build, row.author),
      q(
        `SELECT version, ${SUMS}, MAX(at) AS latest FROM build_matches WHERE build = ?
         GROUP BY version ORDER BY latest DESC LIMIT 20`,
        build,
      ),
      q(
        `SELECT kind, win, k, d, a, at FROM build_matches WHERE build = ? ORDER BY at DESC LIMIT 20`,
        build,
      ),
      q(
        'SELECT COUNT(*) AS n FROM build_matches WHERE build = ? AND user = ?',
        build,
        me?.id ?? '',
      ),
    ]);
    return {
      total: total.results[0],
      author: author.results[0],
      versions: versions.results,
      recent: recent.results.map((r) => ({ ...r, win: Boolean(r.win) })),
      mine: mine.results[0].n,
    };
  }
  return fail(404, 'Nothing here.');
}
