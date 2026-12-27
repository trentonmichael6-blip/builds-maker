/**
 * Which videos and posts bring people, and what they do here. Only totals per day are kept: no
 * address, account, referrer or anything else about one visitor is ever stored or logged, and no two
 * totals can be tied to the same person.
 */
import { tooMany } from './dimlink.js';

const DAY = 86_400_000;
/** One total can't be pushed past this in a day */
const DAY_MAX = 10_000;
const WEEKS = 12;
const MAX_POSTS = 300;

const dayOf = (now) => Math.floor(now / DAY);
/** Weeks start on Monday, UTC. Day 0 was a Thursday. */
export const weekOf = (day) => Math.floor((day + 3) / 7);

/** Places a post can be made for. The site's own names for them. */
export const PLACES = ['youtube', 'shorts', 'tiktok', 'discord', 'x'];
const NAME = /^[a-z\d][a-z\d-]{0,39}$/;
const TARGET =
  /^(?:|builds|challenge|tested|wheel|ideas|setups|guns|scroll|start|learn|(?:builds|challenge)\/[\w-]{1,40}|creators\/\d{1,20}|guns\/[a-z\d-]{1,80})$/;

const TAGS = {
  ...Object.fromEntries(PLACES.map((p) => [p, p])),
  twitter: 'x',
  homescreen: 'app',
  shortlink: 'link',
};
const HOSTS = [
  ['youtube', /(?:^|\.)(?:youtube\.com|youtu\.be)$/],
  ['tiktok', /(?:^|\.)tiktok\.com$/],
  ['discord', /(?:^|\.)discord(?:app)?\.com$/],
  ['x', /^(?:(?:.+\.)?x\.com|t\.co|(?:.+\.)?twitter\.com)$/],
  ['search', /(?:^|\.)(?:google|bing|duckduckgo|yahoo|ecosia|startpage|brave)\.[a-z.]{2,6}$/],
  ['reddit', /(?:^|\.)reddit\.com$/],
];

/** Where someone came from, as one word from our own list. The address itself goes no further. */
export function sourceOf({ source, medium, from } = {}) {
  const text = (v) => (typeof v === 'string' ? v.toLowerCase().slice(0, 60) : '');
  const tag = text(source);
  if (tag) {
    const known = Object.hasOwn(TAGS, tag) ? TAGS[tag] : 'other';
    return known === 'youtube' && /^shorts?$/.test(text(medium)) ? 'shorts' : known;
  }
  const host = text(from);
  return host ? (HOSTS.find(([, rule]) => rule.test(host))?.[0] ?? 'other') : 'direct';
}

const add = `ON CONFLICT (kind, key, day) DO UPDATE SET n = n + 1 WHERE n < ${DAY_MAX}`;

/** Someone opened the site. A post only counts when the owner made it. */
export const countOpen = ({ q, now }, sent) => {
  const post = typeof sent.campaign === 'string' ? sent.campaign.toLowerCase().slice(0, 60) : '';
  return [
    q(
      `INSERT INTO counts (kind, key, day, n) VALUES ('open', ?, ?, 1) ${add}`,
      sourceOf(sent),
      dayOf(now),
    ),
    ...(NAME.test(post)
      ? [
          q(
            `INSERT INTO counts (kind, key, day, n) SELECT 'post', name, ?2, 1 FROM posts WHERE name = ?1 ${add}`,
            post,
            dayOf(now),
          ),
        ]
      : []),
  ];
};
/** Someone looked at a build. */
export const countBuild = ({ q, now }, id) =>
  q(
    `INSERT INTO counts (kind, key, day, n) SELECT 'build', id, ?2, 1 FROM builds WHERE id = ?1 AND hidden = 0 ${add}`,
    id,
    dayOf(now),
  );

const BOT =
  /bot|crawl|spider|slurp|preview|fetch|scan|monitor|headless|facebookexternal|curl|python/i;

/**
 * The server's own pages run no scripts, so they are counted here. Only for browsers someone is
 * really using, and not when they came from another page of ours. When the address had tags, they
 * are gone from it afterwards.
 */
export function visitPage(req, url, home) {
  const tagged = [...url.searchParams.keys()].some((k) => k.startsWith('utm_'));
  const clean = new URL(url);
  for (const k of [...clean.searchParams.keys()].filter((x) => x.startsWith('utm_'))) {
    clean.searchParams.delete(k);
  }
  const h = req.headers;
  const person =
    req.method === 'GET' &&
    h.get('Sec-Fetch-Mode') === 'navigate' &&
    h.get('Sec-Fetch-Dest') === 'document' &&
    h.get('Purpose') !== 'prefetch' &&
    !h.has('Sec-Purpose') &&
    !BOT.test(h.get('User-Agent') ?? 'bot');
  const from = URL.parse(h.get('Referer') ?? '')?.hostname ?? '';
  const ours = [url.hostname, URL.parse(home)?.hostname].includes(from);
  const get = (name) => url.searchParams.get(`utm_${name}`);
  return {
    sent:
      person && (tagged || !ours)
        ? { source: get('source'), medium: get('medium'), campaign: get('campaign'), from }
        : undefined,
    build: person ? /^\/b\/(\w{1,32})(?:\/|$)/.exec(url.pathname)?.[1] : undefined,
    redirect: tagged ? clean.pathname + clean.search : undefined,
  };
}

/** POST /count {open} or {build}, from the app. Always says ok, so it can't be probed. */
export async function countVisit(ctx, sent, ip) {
  // The address is only looked at here, in memory, and forgotten within a minute or so
  if (tooMany(`open ${ip}`, ctx.now, 40)) {
    return;
  }
  if (sent.open && typeof sent.open === 'object') {
    await ctx.db.batch(countOpen(ctx, sent.open));
  } else if (typeof sent.build === 'string' && /^\w{1,32}$/.test(sent.build)) {
    await countBuild(ctx, sent.build).run();
  }
}

/* ---- For the owner ---- */

/** GET /stats: the last 12 weeks. Everything is added up here, so the page only has to show it. */
export async function stats({ db, q, env, me, need, fail, now }) {
  if (!need().admin) {
    fail(403, 'Only the site owner can do that.');
  }
  const week = weekOf(dayOf(now));
  const firstDay = (week - WEEKS + 1) * 7 - 3;
  const since = firstDay * DAY;
  const byWeek = (table, who) =>
    q(
      `SELECT (created / ${DAY} + 3) / 7 AS week, COUNT(*) AS n FROM ${table}
       WHERE created >= ? AND ${who} <> ? GROUP BY 1`,
      since,
      env.ADMIN_ID ?? '',
    );
  const [counts, people, posted, builds, videos, links, posts, first] = await db.batch([
    q(
      `SELECT kind, key, (day + 3) / 7 AS week, SUM(n) AS n FROM counts WHERE day >= ?
       GROUP BY 1, 2, 3 ORDER BY n DESC LIMIT 5000`,
      firstDay,
    ),
    byWeek('users', 'id'),
    byWeek('builds', 'author'),
    q(
      `SELECT b.id, b.title, b.version, b.up, b.down, u.name, b.body->>'video' AS video
       FROM builds b JOIN users u ON u.id = b.author
       WHERE b.id IN (SELECT key FROM counts WHERE kind = 'build' AND day >= ?1)
          OR (b.author = ?2 AND b.body->>'video' <> '') LIMIT 500`,
      firstDay,
      env.ADMIN_ID ?? '',
    ),
    q('SELECT id, title FROM videos WHERE owner = ?', me.id),
    q('SELECT slug, video, label FROM links ORDER BY created DESC LIMIT 300'),
    q(`SELECT * FROM posts ORDER BY created DESC LIMIT ${MAX_POSTS}`),
    q("SELECT MIN(day) AS day FROM counts WHERE kind = 'open'"),
  ]);
  return {
    week,
    weeks: WEEKS,
    counts: counts.results,
    signups: people.results,
    posted: posted.results,
    builds: builds.results,
    videos: videos.results,
    links: links.results,
    posts: posts.results,
    since: first.results[0]?.day ?? null,
  };
}

/** PUT /posts/:name saves a tagged link, DELETE takes it off with its count. */
export async function posts(ctx, name, sub, m) {
  const { db, q, now, need, body, text, fail } = ctx;
  if (!need().admin) {
    fail(403, 'Only the site owner can do that.');
  }
  if (!name || sub || !NAME.test(name)) {
    fail(400, 'Use small letters, numbers and dashes for the name.', 'name');
  }
  if (m === 'DELETE') {
    await db.batch([
      q('DELETE FROM posts WHERE name = ?', name),
      q("DELETE FROM counts WHERE kind = 'post' AND key = ?", name),
    ]);
    return { ok: true };
  }
  if (m !== 'PUT') {
    fail(404, 'Nothing here.');
  }
  const b = await body(2000);
  if (!PLACES.includes(b.source)) {
    fail(400, 'Pick where you will post it.', 'source');
  }
  const target = text(b.target, 120, 'The page').replace(/^\//, '');
  if (!TARGET.test(target)) {
    fail(400, 'Links only open pages on this site, like challenge or builds/ and an ID.', 'target');
  }
  const { n } = await q('SELECT COUNT(*) AS n FROM posts').first();
  if (n >= MAX_POSTS) {
    fail(400, `You can keep ${MAX_POSTS} links. Delete an old one first.`);
  }
  const saved = await q(
    'INSERT OR IGNORE INTO posts (name, source, target, label, created) VALUES (?, ?, ?, ?, ?)',
    name,
    b.source,
    target,
    text(b.label, 80, 'The note', true),
    now,
  ).run();
  if (!saved.meta.changes) {
    fail(409, 'You used that name before. Pick another one.', 'label');
  }
  return { ok: true };
}
