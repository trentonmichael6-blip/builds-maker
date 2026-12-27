/**
 * "Make the owner play this": build ideas with votes. Votes are one per account, and nobody votes
 * on their own idea. The site owner marks ideas as picked, filmed or not this one.
 */
import { looks } from './challenge.js';
import { tooMany } from './dimlink.js';
import { checkLinks, notTrapped } from './guard.js';
import { onlyHttps } from './https.js';
import { forgetIdea, onIdea } from './notify.js';
import { isYoutube } from './tested.js';

const DAY = 86_400_000;
const PAGE = 20;
const A_DAY = 3;
const AT_ONCE = 10;
const STATUSES = ['open', 'picked', 'filmed', 'no'];
/** The lists people can ask for. Each one starts from an index on `ideas`. */
const LISTS = {
  top: "i.status = 'open' AND i.hidden = 0 ORDER BY i.votes DESC, i.created",
  new: "i.status = 'open' AND i.hidden = 0 ORDER BY i.created DESC",
  picked: "i.status = 'picked' AND i.hidden = 0 ORDER BY i.votes DESC, i.created",
  filmed: "i.status = 'filmed' AND i.hidden = 0 ORDER BY i.changed DESC",
  mine: 'i.author = ?2 ORDER BY i.created DESC',
};
/** Only the owner sees what was turned down or hidden. */
const OWNER_LISTS = {
  no: "i.status = 'no' AND i.hidden = 0 ORDER BY i.created DESC",
  hidden: `i.status IN (${STATUSES.map((s) => `'${s}'`).join()}) AND i.hidden = 1 ORDER BY i.changed DESC`,
};

/** Characters nobody can see, which would hide a repeat or turn the page's text around */
const unseen = /[\u200b\u200e\u200f\u2028\u2029\u2060\u2066-\u2069\ufeff]/g;
/** Two titles that differ only in capitals, spaces or marks are the same idea. */
export const sameAs = (title) =>
  title
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

/** The ID in a pasted build address, or the ID itself. */
export const buildIn = (typed) =>
  /(?:^|\/)(?:builds|show)\/(\w{1,32})(?:[/?#]|$)/.exec(typed)?.[1] ??
  /^\w{1,32}$/.exec(typed)?.[0];

/** The CROSS JOIN makes the database start at the ideas, not at every person. */
async function list(ctx, where, ...args) {
  const { q, me } = ctx;
  const { results } = await q(
    `SELECT i.*, u.name, v.user IS NOT NULL AS voted, b.title AS build_title, b.id AS build_id
     FROM ideas i CROSS JOIN users u ON u.id = i.author AND (u.banned = 0 OR ?1 = 1)
     LEFT JOIN idea_votes v ON v.idea = i.id AND v.user = ?2
     LEFT JOIN builds b ON b.id = i.build AND +b.hidden = 0
     WHERE ${where}`,
    me?.admin ? 1 : 0,
    me?.id ?? '',
    ...args,
  ).all();
  const cards = await looks(ctx, [...new Set(results.flatMap((r) => r.build_id ?? []))]);
  return results.map((r) => ({
    id: r.id,
    title: r.title,
    text: r.text,
    status: r.status,
    video: r.video,
    created: r.created,
    votes: r.votes,
    myVote: Boolean(r.voted),
    hidden: Boolean(r.hidden),
    author: { id: r.author, name: r.name },
    build: r.build_id
      ? { id: r.build_id, title: r.build_title, look: cards.get(r.build_id) }
      : undefined,
  }));
}

/** What is open or picked, to spot repeats: the most wanted and the newest. */
async function titles({ db, q }) {
  const some = (status, order, n) =>
    q(
      `SELECT id, title, votes, status FROM ideas WHERE status = '${status}' AND hidden = 0
       ORDER BY ${order} DESC LIMIT ${n}`,
    );
  const found = await db.batch([
    some('open', 'votes', 300),
    some('open', 'created', 100),
    some('picked', 'created', 100),
  ]);
  return [...new Map(found.flatMap((r) => r.results).map((r) => [r.id, r])).values()];
}

async function post(ctx) {
  const { q, me, now, need, body, text, fail, id } = ctx;
  need();
  if (tooMany(`idea ${me.id}`)) {
    fail(429, 'Slow down a little. Try again in a minute.');
  }
  const p = await body(10_000);
  notTrapped(p, fail);
  const clean = (value, max, name, required) =>
    text(typeof value === 'string' ? value.replace(unseen, '') : value, max, name, required);
  const title = clean(p.title, 80, 'The idea', true).replace(/\s+/g, ' ');
  if (!sameAs(title)) {
    fail(400, 'Write the idea in words.', 'title');
  }
  const more = clean(p.text, 500, 'The details');
  checkLinks(ctx, 2, title, more);
  const typed = clean(p.build, 300, 'The build link');
  const build = typed ? buildIn(typed) : undefined;
  if (
    typed &&
    !(build && (await q('SELECT id FROM builds WHERE id = ? AND hidden = 0', build).first()))
  ) {
    fail(
      400,
      "That build isn't on this site. Copy the address of its page here and try again.",
      'build',
    );
  }
  const used = await q(
    `SELECT COUNT(*) FILTER (WHERE created > ?2) AS today,
       COUNT(*) FILTER (WHERE status = 'open') AS open FROM ideas WHERE author = ?1`,
    me.id,
    now - DAY,
  ).first();
  if (used.today >= A_DAY && !me.admin) {
    fail(429, `You can post ${A_DAY} ideas a day. Try again tomorrow.`);
  }
  if (used.open >= AT_ONCE && !me.admin) {
    fail(429, `You have ${AT_ONCE} open ideas. Delete one to post another.`);
  }
  const key = sameAs(title);
  const same = (await titles(ctx)).find((t) => sameAs(t.title) === key);
  if (same) {
    fail(
      409,
      same.status === 'open'
        ? `"${same.title}" is already here. Vote for that one instead.`
        : `"${same.title}" is already picked.`,
    );
  }
  const newId = id();
  // Checked again while saving, so two quick presses can't both get in
  const saved = await q(
    `INSERT INTO ideas (id, author, title, text, build, created, changed)
     SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?6
     WHERE NOT EXISTS (SELECT 1 FROM ideas WHERE author = ?2 AND title = ?3 AND status = 'open')
       AND (?7 = 1 OR (SELECT COUNT(*) FROM ideas WHERE author = ?2 AND created > ?8) < ${A_DAY})`,
    newId,
    me.id,
    title,
    more,
    build ?? null,
    now,
    me.admin ? 1 : 0,
    now - DAY,
  ).run();
  if (!saved.meta.changes) {
    fail(409, 'You already posted that.', 'title');
  }
  return { id: newId };
}

async function vote(ctx, idea) {
  const { db, q, me, now, body, fail } = ctx;
  if (tooMany(`idea vote ${me.id}`)) {
    fail(429, 'That is a lot of votes at once. Wait a minute and try again.');
  }
  const { on } = await body(1000);
  if (typeof on !== 'boolean') {
    fail(400, 'That vote was not readable.');
  }
  if (on && idea.author === me.id) {
    fail(400, "You can't vote for your own idea.");
  }
  if (on && idea.status !== 'open') {
    fail(400, 'Voting is closed for this one.');
  }
  const [, , counted] = await db.batch([
    on
      ? q('INSERT OR IGNORE INTO idea_votes VALUES (?, ?, ?)', idea.id, me.id, now)
      : q('DELETE FROM idea_votes WHERE idea = ? AND user = ?', idea.id, me.id),
    q(
      'UPDATE ideas SET votes = (SELECT COUNT(*) FROM idea_votes WHERE idea = ?1) WHERE id = ?1',
      idea.id,
    ),
    q('SELECT votes FROM ideas WHERE id = ?', idea.id),
  ]);
  return { votes: counted.results[0]?.votes ?? 0, myVote: on };
}

/** The owner hides it, shows it again, or says what happens with it. */
async function change(ctx, idea) {
  const { db, q, me, now, body, text, fail } = ctx;
  if (!me.admin) {
    fail(403, 'Only the site owner can do that.');
  }
  const p = await body(2000);
  if (typeof p.hidden === 'boolean') {
    await db.batch([
      q('UPDATE ideas SET hidden = ?, reports = 0 WHERE id = ?', p.hidden ? 1 : 0, idea.id),
      ...(p.hidden ? forgetIdea(ctx, idea.id) : []),
      q('DELETE FROM reports WHERE target = ?', idea.id),
    ]);
    return { ok: true };
  }
  if (!STATUSES.includes(p.status)) {
    fail(400, 'Pick what happens with this idea.');
  }
  const video = p.status === 'filmed' ? text(p.video, 200, 'The video link', true) : '';
  onlyHttps(video, fail);
  if (video && !isYoutube(video)) {
    fail(400, 'Use a link to one YouTube video, like https://youtu.be/ and its ID.', 'video');
  }
  await db.batch([
    q(
      'UPDATE ideas SET status = ?, video = ?, changed = ? WHERE id = ?',
      p.status,
      video,
      now,
      idea.id,
    ),
    ...onIdea(ctx, idea, p.status),
  ]);
  return { ok: true };
}

/** /ideas */
export async function ideas(ctx, key, sub, m) {
  const { db, q, me, need, fail, params } = ctx;
  if (!key && m === 'GET') {
    const name = params.get('list') ?? 'top';
    const where = Object.hasOwn(LISTS, name)
      ? LISTS[name]
      : me?.admin && Object.hasOwn(OWNER_LISTS, name)
        ? OWNER_LISTS[name]
        : fail(404, 'Nothing here.');
    if (name === 'mine') {
      need();
    }
    const page = Math.min(Math.max(Number.parseInt(params.get('page') ?? '0', 10) || 0, 0), 200);
    const found = await list(ctx, `${where} LIMIT ${PAGE + 1} OFFSET ?3`, page * PAGE);
    return { ideas: found.slice(0, PAGE), more: found.length > PAGE };
  }
  if (!key && m === 'POST') {
    return post(ctx);
  }
  if (key === 'titles' && !sub && m === 'GET') {
    return { titles: await titles(ctx) };
  }
  if (key && !sub && m === 'GET') {
    const [idea] = await list(ctx, 'i.id = ?3', key);
    if (!idea || (idea.hidden && idea.author.id !== me?.id && !me?.admin)) {
      fail(404, "That idea isn't here anymore.");
    }
    return { idea };
  }
  if (!key || (sub && sub !== 'vote')) {
    fail(404, 'Nothing here.');
  }
  need();
  const idea = await q('SELECT * FROM ideas WHERE id = ?', key).first();
  if (!idea || (idea.hidden && !me.admin && (sub || idea.author !== me.id))) {
    fail(404, "That idea isn't here anymore.");
  }
  if (sub === 'vote' && m === 'POST') {
    return vote(ctx, idea);
  }
  if (!sub && m === 'PATCH') {
    return change(ctx, idea);
  }
  if (!sub && m === 'DELETE') {
    if (idea.author !== me.id && !me.admin) {
      fail(403, 'You can only delete your own idea.');
    }
    if (idea.status !== 'open' && !me.admin) {
      fail(400, 'This idea was already answered, so it stays.');
    }
    await db.batch([
      ...forgetIdea(ctx, key),
      q('DELETE FROM idea_votes WHERE idea = ?', key),
      q('DELETE FROM reports WHERE target = ?', key),
      q('DELETE FROM ideas WHERE id = ?', key),
    ]);
    return { ok: true };
  }
  return fail(404, 'Nothing here.');
}

/** A build was deleted. The idea stays, without the link. */
export const forgetIdeaBuild = ({ q }, build) => [
  q('UPDATE ideas SET build = NULL WHERE build = ?', build),
];

const forgetVotes = ({ q }, user) => [
  q(
    `UPDATE ideas SET votes = votes - 1 WHERE id IN (SELECT idea FROM idea_votes WHERE user = ?)`,
    user,
  ),
  q('DELETE FROM idea_votes WHERE user = ?', user),
];

/** Before their builds and account are erased. */
export const forgetIdeas = (ctx, user) => {
  const { q } = ctx;
  return [
    ...forgetVotes(ctx, user),
    q('DELETE FROM idea_votes WHERE idea IN (SELECT id FROM ideas WHERE author = ?)', user),
    q(
      "DELETE FROM reports WHERE kind = 'ideas' AND target IN (SELECT id FROM ideas WHERE author = ?)",
      user,
    ),
    q('DELETE FROM ideas WHERE author = ?', user),
    q(
      'UPDATE ideas SET build = NULL WHERE build IN (SELECT id FROM builds WHERE author = ?)',
      user,
    ),
  ];
};

/** Their votes stop counting for good. Their ideas stay hidden until shown again one by one. */
export const banIdeas = (ctx, user) => [
  ...forgetVotes(ctx, user),
  ctx.q('UPDATE ideas SET hidden = 1 WHERE author = ?', user),
];
