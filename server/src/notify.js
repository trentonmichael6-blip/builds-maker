/**
 * Notifications. One small row per thing that happened, grouped when read, so
 * deleting a comment or a build takes its notification with it.
 *
 * Unread counts sit in note_state, so the check the site makes every few minutes
 * reads a couple of rows. Weekly challenge news is worked out from the challenge
 * itself: nothing is written per person.
 */
import { badgeName } from './badge-list.js';

const DAY = 86_400_000;
export const KINDS = [
  'comment',
  'reply',
  'follow',
  'post',
  'votes',
  'featured',
  'challenge',
  'tested',
  'idea',
  'remix',
  'badge',
];
export const KEEP = 100;
const KEEP_FOR = 60 * DAY;
/** Most followers told about one new build, newest first */
const FAN_OUT = 300;
export const MILESTONES = [5, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000];

/** The biggest milestone passed between two counts, if any. */
export const milestone = (from, to) => MILESTONES.findLast((m) => from < m && to >= m);

const unreadOf = (user) => `(SELECT COUNT(*) FROM notes WHERE user = ${user} AND read = 0)`;
const recount = ({ q }, user) =>
  q(
    `INSERT INTO note_state (user, unread) VALUES (?1, ${unreadOf('?1')})
     ON CONFLICT (user) DO UPDATE SET unread = excluded.unread`,
    user,
  );

/** Statements that tell one person something. Never about their own actions. */
export function tell(ctx, user, kind, ref, { actor = null, build = null, n = 1 } = {}) {
  const { q, now } = ctx;
  if (!user || user === actor) {
    return [];
  }
  return [
    q(
      `INSERT OR IGNORE INTO notes (user, kind, ref, actor, build, n, created)
       SELECT u.id, ?2, ?3, ?4, ?5, ?6, ?7 FROM users u LEFT JOIN note_state s ON s.user = u.id
       WHERE u.id = ?1 AND u.banned = 0 AND instr(COALESCE(s.off, ''), ?8) = 0`,
      user,
      kind,
      ref,
      actor,
      build,
      n,
      now,
      `,${kind},`,
    ),
    prune(ctx, user),
    recount(ctx, user),
  ];
}

const prune = ({ q, now }, user) =>
  q(
    `DELETE FROM notes WHERE user = ?1 AND (created < ?2 OR id <= COALESCE(
       (SELECT id FROM notes WHERE user = ?1 ORDER BY id DESC LIMIT 1 OFFSET ${KEEP}), 0))`,
    user,
    now - KEEP_FOR,
  );

/** Remove every notification matching a condition on `notes`, and fix the counts it changes. */
export const forget = ({ q }, where, ...args) => [
  q(
    `UPDATE note_state SET unread =
       (SELECT COUNT(*) FROM notes WHERE notes.user = note_state.user AND read = 0 AND NOT COALESCE((${where}), 0))
     WHERE user IN (SELECT notes.user FROM notes WHERE ${where})`,
    ...args,
  ),
  q(`DELETE FROM notes WHERE ${where}`, ...args),
];
export const forgetBuild = (ctx, build) => forget(ctx, 'build = ?1', build);
export const forgetComment = (ctx, comment) =>
  forget(ctx, "ref = ?1 AND kind IN ('comment', 'reply')", comment);
/** An idea has one row for being picked and one for being filmed. */
const ideaRefs = "kind = 'idea' AND ref IN (?1 || ':picked', ?1 || ':filmed')";
export const forgetIdea = (ctx, idea) => forget(ctx, ideaRefs, idea);
/** Everything someone caused, and everything about their builds. */
export const forgetPerson = (ctx, user) => [
  ...forget(
    ctx,
    `(COALESCE(actor, '') = ?1 OR COALESCE(build, '') IN (SELECT id FROM builds WHERE author = ?1))`,
    user,
  ),
  ctx.q('DELETE FROM notes WHERE user = ?', user),
  ctx.q('DELETE FROM note_state WHERE user = ?', user),
];

// ---- What happened -------------------------------------------------------------

export const onComment = (ctx, comment, build, buildAuthor, repliedTo) => {
  const about = { actor: ctx.me.id, build };
  return [
    ...tell(ctx, repliedTo, 'reply', comment, about),
    ...(buildAuthor === repliedTo ? [] : tell(ctx, buildAuthor, 'comment', comment, about)),
  ];
};

export const onVotes = (ctx, build, author, from, to) => {
  const m = milestone(from, to);
  return m ? tell(ctx, author, 'votes', `${build}:${m}`, { build, n: m }) : [];
};

/** Following again after unfollowing is not news twice. */
export const onFollow = (ctx, target, on) =>
  on
    ? [
        ...tell(ctx, target, 'follow', ctx.me.id, { actor: ctx.me.id }),
        ctx.q(
          "UPDATE notes SET n = 1 WHERE user = ? AND kind = 'follow' AND ref = ?",
          target,
          ctx.me.id,
        ),
      ]
    : [
        ctx.q(
          "UPDATE notes SET n = 0, read = 1 WHERE user = ? AND kind = 'follow' AND ref = ?",
          target,
          ctx.me.id,
        ),
        recount(ctx, target),
      ];

/**
 * Someone's idea was picked or filmed. Changing it back hides the news and keeps its row, so
 * picking it again is not news twice.
 */
export const onIdea = (ctx, idea, status) => [
  ctx.q(
    `UPDATE notes SET n = 0, read = 1 WHERE ${ideaRefs} AND ref <> ?2`,
    idea.id,
    `${idea.id}:${status}`,
  ),
  ...(status === 'picked' || status === 'filmed'
    ? [
        ctx.q("UPDATE notes SET n = 1 WHERE kind = 'idea' AND ref = ?", `${idea.id}:${status}`),
        ...tell(ctx, idea.author, 'idea', `${idea.id}:${status}`, { actor: ctx.me.id }),
      ]
    : [recount(ctx, idea.author)]),
];

export const onPost = ({ q, me, now }, build) => [
  q(
    `INSERT OR IGNORE INTO notes (user, kind, ref, actor, build, created)
     SELECT f.user, 'post', ?1, ?2, ?1, ?3 FROM follows f JOIN users u ON u.id = f.user AND u.banned = 0
     LEFT JOIN note_state s ON s.user = f.user
     WHERE f.creator = ?2 AND f.user <> ?2 AND instr(COALESCE(s.off, ''), ',post,') = 0
     ORDER BY f.created DESC LIMIT ${FAN_OUT}`,
    build,
    me.id,
    now,
  ),
  q(
    `INSERT INTO note_state (user, unread)
     SELECT n.user, ${unreadOf('n.user')} FROM notes n WHERE n.ref = ?1 AND n.kind = 'post'
     ON CONFLICT (user) DO UPDATE SET unread = excluded.unread`,
    build,
  ),
];

/** Someone posted a remix of this person's build. Taking the remix down takes the news with it. */
export const onRemix = (ctx, build, author) =>
  tell(ctx, author, 'remix', build, { actor: ctx.me.id, build });

/** Older results are not news anymore, and their notifications may be pruned already */
const NEWS_FOR = 30 * DAY;

/**
 * Tells everyone in the top 5 of these challenges their place. Each person has one row per
 * challenge with the place in `n`, so running this again changes nothing, and a place that moved
 * is corrected in that same row.
 */
export const onPlaces = (ctx, challenges) => {
  const { q, now } = ctx;
  const ids = JSON.stringify(challenges);
  const about = "kind = 'won' AND ref IN (SELECT value FROM json_each(?1))";
  const place = `(SELECT e.place FROM challenge_entries e
    WHERE e.challenge = notes.ref AND e.user = notes.user AND e.place <= 5)`;
  return [
    ...forget(ctx, `${about} AND ${place} IS NULL`, ids),
    q(
      `UPDATE notes SET n = ${place}, read = 0, created = ?2 WHERE ${about} AND n <> ${place}`,
      ids,
      now,
    ),
    q(
      `INSERT OR IGNORE INTO notes (user, kind, ref, build, n, created)
       SELECT e.user, 'won', e.challenge, e.build, e.place, ?2 FROM challenge_entries e
       JOIN challenges c ON c.id = e.challenge AND c.ends > ?3
       JOIN users u ON u.id = e.user AND u.banned = 0 LEFT JOIN note_state s ON s.user = e.user
       WHERE e.challenge IN (SELECT value FROM json_each(?1)) AND e.place <= 5
         AND instr(COALESCE(s.off, ''), ',challenge,') = 0`,
      ids,
      now,
      now - NEWS_FOR,
    ),
    q(
      `INSERT INTO note_state (user, unread)
       SELECT DISTINCT n.user, ${unreadOf('n.user')} FROM notes n
       WHERE n.kind = 'won' AND n.ref IN (SELECT value FROM json_each(?1))
       ON CONFLICT (user) DO UPDATE SET unread = excluded.unread`,
      ids,
    ),
  ];
};

// ---- Challenge news --------------------------------------------------------------

/** Start, last day and results, from the challenges themselves. */
export function challengeNews(challenges, now) {
  return challenges
    .flatMap((c) => {
      const about = { kind: 'challenge', challenge: { id: c.id, title: c.title } };
      const starts = Math.max(c.starts, c.created);
      const last = c.ends - DAY;
      return [
        now >= starts && now < c.ends && { ...about, what: 'start', at: starts },
        now >= last && now < c.ends && last > starts && { ...about, what: 'ending', at: last },
        c.settled > 0 && c.won > 0 && { ...about, what: 'results', at: c.settled },
      ];
    })
    .filter((e) => e && e.at > now - 14 * DAY)
    .sort((a, b) => b.at - a.at);
}

async function state({ q, me, now }) {
  const [s, c] = await Promise.all([
    q(
      `SELECT COALESCE(s.unread, 0) AS unread, COALESCE(NULLIF(s.seen, 0), u.created) AS seen,
         COALESCE(s.off, '') AS off FROM users u LEFT JOIN note_state s ON s.user = u.id WHERE u.id = ?`,
      me.id,
    ).first(),
    q(
      'SELECT id, title, starts, ends, created, settled, won FROM challenges WHERE starts <= ? ORDER BY starts DESC LIMIT 2',
      now,
    ).all(),
  ]);
  const off = s.off.split(',').filter(Boolean);
  const news = off.includes('challenge') ? [] : challengeNews(c.results, now);
  return { ...s, off, news: news.map((e) => ({ ...e, read: e.at <= s.seen })) };
}

/** Rows about the same thing become one line, newest first. */
export function group(rows) {
  const groups = new Map();
  for (const r of rows) {
    const key = {
      comment: `comment:${r.build}`,
      reply: `reply:${r.build}`,
      follow: 'follow',
      votes: `votes:${r.build}`,
    }[r.kind];
    // Read and unread stay apart, so old news doesn't light up again
    const k = key ? `${key}:${r.read}` : `${r.kind}:${r.id}`;
    const g = groups.get(k);
    if (!g) {
      groups.set(k, {
        ids: [r.id],
        kind: r.kind,
        build: r.build ? { id: r.build, title: r.title } : undefined,
        // Upvotes never name anyone
        people: r.actor ? [{ id: r.actor, name: r.name }] : [],
        n: r.n,
        count: 1,
        text: r.text ?? undefined,
        challenge: r.challenge ? { id: r.challenge_id, title: r.challenge } : undefined,
        ...(r.idea && {
          idea: { id: r.idea_id, title: r.idea },
          what: r.ref.endsWith(':filmed') ? 'filmed' : 'picked',
        }),
        ...(r.kind === 'badge' && { badges: r.ref.split(',').map(badgeName).filter(Boolean) }),
        at: r.created,
        read: Boolean(r.read),
      });
      continue;
    }
    g.ids.push(r.id);
    g.count++;
    g.n = Math.max(g.n, r.n);
    if (r.actor && !g.people.some((p) => p.id === r.actor)) {
      g.people.push({ id: r.actor, name: r.name });
    }
  }
  return [...groups.values()];
}

/** /notes */
export async function notes(ctx, key, m) {
  const { db, q, me, now, need, body, fail } = ctx;
  need();
  if (key === 'count' && m === 'GET') {
    const s = await state(ctx);
    return { unread: s.unread + s.news.filter((e) => !e.read).length };
  }
  if (!key && m === 'GET') {
    await db.batch([prune(ctx, me.id), recount(ctx, me.id)]);
    const [s, rows] = await Promise.all([
      state(ctx),
      q(
        `SELECT n.*, b.title, u.name, substr(c.text, 1, 140) AS text, h.title AS challenge,
           h.id AS challenge_id, i.id AS idea_id, i.title AS idea
         FROM notes n LEFT JOIN builds b ON b.id = n.build LEFT JOIN users u ON u.id = n.actor
         LEFT JOIN comments c ON n.kind IN ('comment', 'reply') AND c.id = n.ref
         LEFT JOIN challenges h ON h.id = CASE n.kind WHEN 'won' THEN n.ref
           -- "challenge:build", since one person can have two builds in a week
           WHEN 'tested' THEN substr(n.ref, 1, instr(n.ref, ':') - 1) END
         LEFT JOIN ideas i ON n.kind = 'idea' AND i.id = substr(n.ref, 1, instr(n.ref, ':') - 1)
         WHERE n.user = ? AND n.n > 0 AND (n.build IS NULL OR b.hidden = 0)
           AND (n.kind <> 'idea' OR i.hidden = 0)
         ORDER BY n.id DESC LIMIT ${KEEP}`,
        me.id,
      ).all(),
    ]);
    const list = [
      ...group(rows.results).map((g) => ({
        ...g,
        people: g.people.slice(0, 3),
        names: g.people.length,
      })),
      ...s.news.map((e) => ({ ...e, ids: [], people: [], names: 0, n: 1, count: 1 })),
    ].sort((a, b) => b.at - a.at);
    return { notes: list, off: s.off };
  }
  if (key === 'read' && m === 'POST') {
    const p = await body();
    const ids = Array.isArray(p.ids) ? p.ids.filter(Number.isInteger).slice(0, KEEP) : undefined;
    const seen = Number.isInteger(p.seen) ? Math.min(p.seen, now) : 0;
    await db.batch([
      ids
        ? q(
            'UPDATE notes SET read = 1 WHERE user = ? AND id IN (SELECT value FROM json_each(?))',
            me.id,
            JSON.stringify(ids),
          )
        : q('UPDATE notes SET read = 1 WHERE user = ? AND read = 0', me.id),
      recount(ctx, me.id),
      q('UPDATE note_state SET seen = MAX(seen, ?) WHERE user = ?', ids ? seen : now, me.id),
    ]);
    return notes(ctx, 'count', 'GET');
  }
  if (key === 'settings' && m === 'PUT') {
    const p = await body();
    const off = KINDS.filter((k) => Array.isArray(p.off) && p.off.includes(k));
    await q(
      'INSERT INTO note_state (user, off) VALUES (?, ?) ON CONFLICT (user) DO UPDATE SET off = excluded.off',
      me.id,
      off.length ? `,${off.join(',')},` : '',
    ).run();
    return { off };
  }
  return fail(404, 'Nothing here.');
}
