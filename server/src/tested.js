/**
 * What the site owner found when testing a finished challenge's top 5, and the season table.
 *
 * A score belongs to a build in one challenge. It is only shown while that build is in the top 5
 * or is one of the owner's own picks, so a disqualification changes the list and keeps the rest.
 * Until the week has a video, only the owner sees what they found, so the site doesn't spoil it.
 */
import { TOP, WEEK, looks, settleDue } from './challenge.js';
import { onlyHttps } from './https.js';
import { forget, tell } from './notify.js';

const PAGE = 10;
/** Season 1 starts at this reset. Site: src/app/tested/client.ts gets the dates from here. */
export const SEASON_ONE = Date.UTC(2026, 11, 22, 17);
const SEASON = 13 * WEEK;
export const seasonOf = (now) => Math.max(1, Math.floor((now - SEASON_ONE) / SEASON) + 1);

const COUNTS = ['matches', 'wins', 'k', 'd', 'a'];

/** Same links the site can play: src/app/community/video.ts */
export function isYoutube(link) {
  let url;
  try {
    url = new URL(link);
  } catch {
    return false;
  }
  const host = url.hostname.replace(/^(?:www|m)\./, '');
  const [first, second] = url.pathname.split('/').filter(Boolean);
  const id =
    host === 'youtu.be'
      ? first
      : host === 'youtube.com' && first === 'watch'
        ? url.searchParams.get('v')
        : host === 'youtube.com' && ['shorts', 'live', 'embed'].includes(first)
          ? second
          : undefined;
  return url.protocol === 'https:' && /^[\w-]{11}$/.test(id ?? '');
}

/** The tested builds of these challenges, in place order with the owner's picks last. */
async function buildsIn(ctx, ids) {
  const { q, me } = ctx;
  const list = JSON.stringify(ids);
  const about = `b.id, b.title, b.version, b.class, b.mode, u.id AS author, u.name,
    t.score, t.verdict, t.start, t.matches, t.wins, t.k, t.d, t.a`;
  // The + keeps the database from starting at every visible build. It should start at the week.
  const visible = `JOIN builds b ON b.id = x.build AND +b.hidden = 0
    JOIN users u ON u.id = b.author AND u.banned = 0`;
  const { results } = await q(
    `SELECT x.challenge, x.place, ${about} FROM challenge_entries x ${visible}
       LEFT JOIN tested t ON t.challenge = x.challenge AND t.build = x.build
       WHERE x.challenge IN (SELECT value FROM json_each(?1)) AND x.place <= ${TOP}
     UNION ALL
     SELECT x.challenge, NULL, ${about} FROM tested x ${visible}
       JOIN tested t ON t.challenge = x.challenge AND t.build = x.build
       WHERE x.challenge IN (SELECT value FROM json_each(?1)) AND x.pick = 1 AND NOT EXISTS
         (SELECT 1 FROM challenge_entries e
          WHERE e.challenge = x.challenge AND e.build = x.build AND e.place <= ${TOP})`,
    list,
  ).all();
  const builds = [...new Set(results.map((r) => r.id))];
  const [cards, mine] = await Promise.all([
    looks(ctx, builds),
    // The owner's own matches, to fill the numbers in from
    me?.admin && builds.length
      ? q(
          `SELECT m.build, COUNT(*) AS matches, SUM(m.win) AS wins, SUM(m.k) AS k, SUM(m.d) AS d,
             SUM(m.a) AS a FROM json_each(?) j JOIN build_matches m ON m.build = j.value
           WHERE m.user = ? GROUP BY m.build`,
          JSON.stringify(builds),
          me.id,
        ).all()
      : undefined,
  ]);
  return results
    .map((r) => {
      const own = mine?.results.find((x) => x.build === r.id);
      return {
        challenge: r.challenge,
        build: { id: r.id, title: r.title, version: r.version, classType: r.class, mode: r.mode },
        author: { id: r.author, name: r.name },
        look: cards.get(r.id),
        place: r.place,
        pick: r.place === null,
        score: r.score,
        verdict: r.verdict ?? '',
        start: r.start,
        ...Object.fromEntries(COUNTS.map((c) => [c, r[c]])),
        ...(own && { mine: Object.fromEntries(COUNTS.map((c) => [c, own[c]])) }),
      };
    })
    .sort(
      (a, b) => (a.place ?? 9) - (b.place ?? 9) || a.build.title.localeCompare(b.build.title, 'en'),
    );
}

/** Whole weeks, from challenge rows joined with their episode. */
async function weeks(ctx, rows) {
  const all = rows.length
    ? await buildsIn(
        ctx,
        rows.map((r) => r.id),
      )
    : [];
  const secret = { score: null, verdict: '', start: null };
  for (const c of COUNTS) {
    secret[c] = null;
  }
  const show = (r, b) => (r.video || ctx.me?.admin ? b : { ...b, ...secret });
  return rows.map((r) => ({
    challenge: {
      id: r.id,
      title: r.title,
      rules: r.rules,
      items: JSON.parse(r.items),
      twists: JSON.parse(r.twists),
      starts: r.starts,
      ends: r.ends,
    },
    video: r.video ?? '',
    title: r.video || ctx.me?.admin ? (r.name ?? '') : '',
    notes: r.video || ctx.me?.admin ? (r.notes ?? '') : '',
    // Someone let back in after picks were added comes first
    builds: all
      .filter((b) => b.challenge === r.id)
      .slice(0, TOP)
      .map(({ challenge: _, ...b }) => show(r, b)),
  }));
}
const WEEKS = `SELECT c.*, p.video, p.title AS name, p.notes
  FROM challenges c LEFT JOIN episodes p ON p.challenge = c.id WHERE c.settled > 0`;

/** The person who tests, so the site never has their name in its code. */
const tester = async ({ q, env }) =>
  (await q('SELECT id, name FROM users WHERE id = ?', env.ADMIN_ID ?? '').first()) ?? null;

/** A number in range, or null to clear it. */
function number(ctx, value, name, max, min = 0, step = 1) {
  if (value === null) {
    return null;
  }
  if (typeof value !== 'number' || value < min || value > max || !Number.isInteger(value / step)) {
    ctx.fail(
      400,
      `${name} has to be ${step < 1 ? 'a number' : 'a whole number'} from ${min} to ${max.toLocaleString('en')}${step < 1 ? ', in halves' : ''}.`,
    );
  }
  return value;
}

/** The fields of one build that were sent, checked. */
function fields(ctx, b) {
  const out = {};
  if (b.score !== undefined) {
    out.score = number(ctx, b.score, 'The score', 10, 1, 0.5);
  }
  if (b.verdict !== undefined) {
    out.verdict = ctx.text(b.verdict, 300, 'The verdict');
  }
  if (b.start !== undefined) {
    out.start = number(ctx, b.start, 'The start time in seconds', 43_200);
  }
  const names = { matches: 'Matches', wins: 'Wins', k: 'Kills', d: 'Deaths', a: 'Assists' };
  for (const c of COUNTS) {
    if (b[c] !== undefined) {
      out[c] = number(ctx, b[c], names[c], 99_999);
    }
  }
  return out;
}

async function save(ctx, week) {
  const { db, q, me, now, text, fail, body } = ctx;
  const p = await body();
  const { id } = week.challenge;
  const video = p.video === undefined ? week.video : text(p.video, 200, 'The video link');
  onlyHttps(video, fail);
  if (video && !isYoutube(video)) {
    fail(400, 'Use a link to one YouTube video, like https://youtu.be/ and its ID.', 'video');
  }
  const changes = p.builds === undefined ? [] : p.builds;
  if (!Array.isArray(changes) || changes.length > 10) {
    fail(400, 'Those builds were not readable.');
  }
  const list = new Map(week.builds.map((b) => [b.build.id, b]));
  const run = [];
  const added = [];
  for (const c of changes) {
    const build = text(c?.build, 40, 'The build', true);
    const before = list.get(build);
    if (c.pick === false && before?.pick) {
      list.delete(build);
      run.push(
        q('DELETE FROM tested WHERE challenge = ? AND build = ?', id, build),
        ...forget(ctx, "kind = 'tested' AND ref = ?1", `${id}:${build}`),
      );
      continue;
    }
    const set = fields(ctx, c);
    let { build: about, author } = before ?? {};
    if (!before) {
      if (c.pick !== true) {
        fail(400, 'You can only score builds from the top 5 or your own picks.');
      }
      const found = await q(
        `SELECT b.version, b.author FROM builds b JOIN users u ON u.id = b.author AND u.banned = 0
         WHERE b.id = ? AND b.hidden = 0`,
        build,
      ).first();
      if (!found) {
        fail(404, "That build isn't here.");
      }
      about = { version: found.version };
      author = { id: found.author };
      added.push(build);
    }
    const next = { ...before, ...set, build: { ...about, id: build }, author };
    if (next.matches !== null && next.wins !== null && next.wins > next.matches) {
      fail(400, "Wins can't be more than matches.");
    }
    list.set(build, next);
    // A new score is about the version it was given to
    const all = { ...set, ...(set.score !== undefined && { version: about.version }) };
    const names = Object.keys(all);
    if (!before || names.length) {
      run.push(
        q(
          'INSERT OR IGNORE INTO tested (challenge, build, version, updated) VALUES (?, ?, ?, ?)',
          id,
          build,
          about.version,
          now,
        ),
        q(
          // A place in the top 5 comes first, and a pick stays a pick
          `UPDATE tested SET ${names.map((n) => `${n} = ?, `).join('')}
             pick = MAX(pick, ?), updated = ? WHERE challenge = ? AND build = ?`,
          ...names.map((n) => all[n]),
          before ? 0 : 1,
          now,
          id,
          build,
        ),
      );
    }
  }
  if (added.length && list.size > TOP) {
    fail(400, `A week has ${TOP} builds at most, with your picks.`);
  }
  if (p.video !== undefined || p.title !== undefined || p.notes !== undefined) {
    run.push(
      q(
        `INSERT INTO episodes (challenge, video, title, notes, updated) VALUES (?, ?, ?, ?, ?)
         ON CONFLICT (challenge) DO UPDATE SET video = excluded.video, title = excluded.title,
           notes = excluded.notes, updated = excluded.updated`,
        id,
        video,
        p.title === undefined ? week.title : text(p.title, 100, 'The video title'),
        p.notes === undefined ? week.notes : text(p.notes, 5000, 'The notes'),
        now,
      ),
    );
  }
  if (week.video && !video) {
    // Everything about the test hides again
    for (const b of week.builds) {
      run.push(...forget(ctx, "kind = 'tested' AND ref = ?1", `${id}:${b.build.id}`));
    }
  }
  // Told once per build, when its video goes up or when it joins a week that has one
  const news = video ? (week.video ? added : [...list.keys()]) : [];
  for (const build of news) {
    const { author } = list.get(build);
    if (author.id !== me.id) {
      run.push(...tell(ctx, author.id, 'tested', `${id}:${build}`, { build }));
    }
  }
  if (run.length) {
    await db.batch(run);
  }
}

/** /tested and /tested/:challenge */
export async function tested(ctx, key, sub, m) {
  const { q, me, params, need, fail } = ctx;
  await settleDue(ctx);
  if (!key && m === 'GET') {
    const page = Math.min(Math.max(Number.parseInt(params.get('page') ?? '0', 10) || 0, 0), 200);
    const rows = await q(
      `${WEEKS} AND (p.video <> '' OR ?1 = 1 AND EXISTS (SELECT 1 FROM tested t
           JOIN builds b ON b.id = t.build AND +b.hidden = 0
           WHERE t.challenge = c.id AND t.score IS NOT NULL AND (t.pick = 1 OR EXISTS
             (SELECT 1 FROM challenge_entries e
              WHERE e.challenge = c.id AND e.build = t.build AND e.place <= ${TOP}))))
       ORDER BY c.starts DESC LIMIT ${PAGE + 1} OFFSET ?2`,
      me?.admin ? 1 : 0,
      page * PAGE,
    ).all();
    return {
      by: await tester(ctx),
      weeks: await weeks(ctx, rows.results.slice(0, PAGE)),
      more: rows.results.length > PAGE,
    };
  }
  if (!key || sub || (m !== 'GET' && m !== 'PUT')) {
    return fail(404, 'Nothing here.');
  }
  if (m === 'PUT') {
    need();
    if (!me.admin) {
      fail(403, 'Only the site owner can do that.');
    }
  }
  const get = async () => {
    const row = await q(`${WEEKS} AND c.id = ?`, key).first();
    if (!row) {
      fail(404, "That challenge isn't here, or it isn't over yet.");
    }
    return (await weeks(ctx, [row]))[0];
  };
  let week = await get();
  if (m === 'PUT') {
    await save(ctx, week);
    week = await get();
  }
  return { by: await tester(ctx), ...week };
}

/** /season and /season/:number. 5 points for 1st down to 1 for 5th. */
export async function season(ctx, key) {
  const { q, now, fail } = ctx;
  await settleDue(ctx);
  const latest = seasonOf(now);
  const number = key === undefined ? latest : Number(key);
  if (!Number.isInteger(number) || number < 1 || number > latest) {
    fail(404, "That season isn't here.");
  }
  const starts = SEASON_ONE + (number - 1) * SEASON;
  const rows = await q(
    `SELECT u.id, u.name, SUM(${TOP + 1} - e.place) AS points, COUNT(*) AS tops,
       SUM(e.place = 1) AS wins, SUM(COALESCE(p.video, '') <> '') AS videos
     FROM challenges c JOIN challenge_entries e ON e.challenge = c.id AND e.place <= ${TOP}
     JOIN builds b ON b.id = e.build AND +b.hidden = 0 JOIN users u ON u.id = e.user AND u.banned = 0
     LEFT JOIN episodes p ON p.challenge = c.id
     WHERE c.starts >= ? AND c.starts < ? AND c.settled > 0
     GROUP BY e.user ORDER BY points DESC, wins DESC, u.name LIMIT 100`,
    starts,
    starts + SEASON,
  ).all();
  return {
    number,
    latest,
    starts,
    ends: starts + SEASON,
    rows: rows.results.map(({ id, name, ...r }) => ({ person: { id, name }, ...r })),
  };
}

/** How often someone was in the top 5, and in how many videos one of their builds was tested. */
export const honors = (ctx, user) => honorsQuery(ctx, user).first();
export const honorsQuery = ({ q }, user) =>
  q(
    `SELECT (SELECT COUNT(*) FROM challenge_entries WHERE user = ?1 AND place <= ${TOP}) AS tops,
       (SELECT COUNT(DISTINCT p.challenge) FROM builds b
        LEFT JOIN challenge_entries e ON e.build = b.id AND e.place <= ${TOP}
        LEFT JOIN tested t ON t.build = b.id AND t.pick = 1
        JOIN episodes p ON p.challenge IN (e.challenge, t.challenge) AND p.video <> ''
        WHERE b.author = ?1 AND b.hidden = 0) AS videos`,
    user,
  );

export const forgetTested = ({ q }, build) => [q('DELETE FROM tested WHERE build = ?', build)];
export const forgetTestedPerson = ({ q }, user) => [
  q('DELETE FROM tested WHERE build IN (SELECT id FROM builds WHERE author = ?)', user),
];
