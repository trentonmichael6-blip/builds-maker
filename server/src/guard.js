/**
 * Limits and spam checks for everything people send. Counts per minute live in memory, so they are
 * per copy of the server and never stored. The ones per day come from the database.
 */
import { tooMany } from './dimlink.js';

const DAY = 86_400_000;
/** Votes, edits, follows and everything else that changes something */
const WRITES = 60;
const WRITES_PER_ADDRESS = 120;
/** Devices someone can be signed in on. The oldest sign-in goes first. */
export const DEVICES = 10;
/** Accounts younger than this can post less, and their reports don't hide anything by themselves */
export const NEW = DAY;
const LINK =
  /\bhttps?:\S*|\bwww\.\S*|\bt\.me\/|\b(?:[\w-]{1,63}\.){1,5}(?:com|net|org|gg|io|ru|xyz|tv|shop|info|biz)\b/gi;
/** Destiny sites people name all the time. These don't count. */
const KNOWN = new Set([
  'bungie.net',
  'd2foundry.gg',
  'd2gunsmith.com',
  'destinyitemmanager.com',
  'destinytracker.com',
  'light.gg',
]);
const known = (link) =>
  KNOWN.has(
    link
      .toLowerCase()
      .replace(/^https?:\/*/, '')
      .replace(/^www\./, '')
      .split(/[/?#]/)[0],
  );

export const isNew = (me, now) => now - me.created < NEW;

/** Before any request that changes something. */
export function slowDown(ctx, ip) {
  const { me, now, fail } = ctx;
  if (me?.admin) {
    return;
  }
  if (
    (me && tooMany(`write ${me.id}`, now, WRITES)) ||
    (ip && tooMany(`write from ${ip}`, now, WRITES_PER_ADDRESS))
  ) {
    fail(429, 'That was a lot at once. Wait a minute and try again.');
  }
}

/** A box people can't see. Programs that fill in every box give themselves away. */
export function notTrapped(sent, fail) {
  if (sent.website) {
    fail(400, 'Something filled in a hidden box. Reload the page and try again.');
  }
}

/** For any words other people can read. `max` is for accounts older than a day. */
export function checkLinks({ me, now, fail }, max, ...texts) {
  if (me.admin) {
    return;
  }
  const all = texts.filter((t) => typeof t === 'string').join('\n');
  if (/\bhttp:/i.test(all)) {
    fail(400, 'Links have to start with https://, not http://.');
  }
  const found = (all.match(LINK) ?? []).filter((l) => !known(l)).length;
  if (found && isNew(me, now)) {
    fail(400, "New accounts can't post links for the first day.");
  }
  if (found > max) {
    fail(400, `You can add up to ${max} links here.`);
  }
}

/** On a new build and on every edit. The video has its own rules. */
export function checkBuildLinks(ctx, b, note) {
  const { summary, howTo, why, strengths, weaknesses, swaps, gear } = JSON.parse(b.json);
  const texts = [summary, howTo, why, strengths, weaknesses, swaps, ...gear];
  checkLinks(ctx, 5, b.title, b.version, note, ...texts);
}

/** Longer words than this can't be posted twice in a day anywhere. Short ones, like "Thanks!", can. */
const LONG = 40;

/**
 * Saves a comment, or says why not. The limits are part of saving it, so sending many at the same
 * moment doesn't get around them.
 */
export async function saveComment({ q, me, now, fail }, c) {
  const all = isNew(me, now) ? 15 : 60;
  const r = await q(
    `INSERT INTO comments (id, build, author, parent, text, created)
     SELECT ?1, ?2, ?3, ?4, ?5, ?6 WHERE ?7 = 1 OR (
       (SELECT COUNT(*) FROM comments WHERE author = ?3 AND created > ?6 - 60000) < 6
       AND (SELECT COUNT(*) FROM comments WHERE author = ?3 AND created > ?6 - ${DAY}) < ?8
       AND NOT EXISTS (${SAME}))`,
    c.id,
    c.build,
    me.id,
    c.parent,
    c.text,
    now,
    me.admin ? 1 : 0,
    all,
  ).run();
  if (r.meta.changes) {
    return;
  }
  const same = await q(
    `SELECT 1 FROM (SELECT ?1, ?2, ?3, ?4, ?5, ?6) WHERE EXISTS (${SAME})`,
    c.id,
    c.build,
    me.id,
    c.parent,
    c.text,
    now,
  ).first();
  if (same) {
    fail(409, 'You already wrote that today.');
  }
  const { n } = await q(
    'SELECT COUNT(*) AS n FROM comments WHERE author = ? AND created > ?',
    me.id,
    now - DAY,
  ).first();
  if (n < all) {
    fail(429, 'Slow down a little. Try again in a minute.');
  }
  fail(
    429,
    isNew(me, now)
      ? 'New accounts can write 15 comments on the first day. Try again tomorrow.'
      : 'That is the comment limit for today.',
  );
}
const SAME = `SELECT 1 FROM comments WHERE author = ?3 AND created > ?6 - ${DAY} AND deleted = 0
  AND LOWER(text) = LOWER(?5)
  AND (LENGTH(?5) > ${LONG} OR (build = ?2 AND COALESCE(parent, '') = COALESCE(?4, '')))`;

/** The same for a build. */
export async function saveBuild({ q, me, now, fail }, id, b, hot) {
  const max = isNew(me, now) ? 2 : 5;
  const r = await q(
    `INSERT INTO builds (id, author, title, mode, class, tags, version, body, search, created, updated, hot)
     SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?10, ?11 WHERE ?12 = 1 OR (
       (SELECT COUNT(*) FROM builds WHERE author = ?2 AND created > ?10 - ${DAY}) < ?13
       AND NOT EXISTS (SELECT 1 FROM builds
         WHERE author = ?2 AND title = ?3 AND version = ?7 AND body = ?8))`,
    id,
    me.id,
    b.title,
    b.mode,
    b.cls,
    JSON.stringify(b.tags),
    b.version,
    b.json,
    b.search,
    now,
    hot,
    me.admin ? 1 : 0,
    max,
  ).run();
  if (r.meta.changes) {
    return;
  }
  const { n } = await q(
    'SELECT COUNT(*) AS n FROM builds WHERE author = ? AND created > ?',
    me.id,
    now - DAY,
  ).first();
  if (n < max) {
    fail(409, 'You already posted this build.');
  }
  fail(
    429,
    isNew(me, now)
      ? 'New accounts can post 2 builds on the first day. Try again tomorrow.'
      : 'You can post 5 builds a day. Try again tomorrow.',
  );
}

export async function checkReport({ q, me, now, fail }) {
  if (me.admin) {
    return;
  }
  const { n } = await q(
    'SELECT COUNT(*) AS n FROM reports WHERE user = ? AND created > ?',
    me.id,
    now - DAY,
  ).first();
  if (n >= 20 || tooMany(`report ${me.id}`, now, 5)) {
    fail(429, 'That is a lot of reports. Try again later.');
  }
}

/** On every page and every answer with something in it. */
export const SAFE = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Permissions-Policy':
    'accelerometer=(), camera=(), geolocation=(), gyroscope=(), microphone=(), payment=(), usb=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
};
