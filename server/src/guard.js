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
  /\bhttps?:\S*|\bwww\.\S*|\bt\.me\/|\b[\w-]+\.(?:com|net|org|gg|io|ru|xyz|tv|shop|info|biz)\b/gi;
const links = (text) => (text.match(LINK) ?? []).length;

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

/** Comments are the easiest place for spam, so they get the most checks. */
export async function checkComment({ q, me, now, fail }, text) {
  if (me.admin) {
    return;
  }
  const found = links(text);
  if (isNew(me, now)) {
    if (found) {
      fail(400, "New accounts can't post links for the first day.");
    }
    const { n } = await q('SELECT COUNT(*) AS n FROM comments WHERE author = ?', me.id).first();
    if (n >= 15) {
      fail(429, 'New accounts can write 15 comments on the first day. Try again tomorrow.');
    }
  } else if (found > 2) {
    fail(400, 'A comment can have up to 2 links.');
  }
  const same = await q(
    `SELECT 1 FROM comments WHERE author = ? AND created > ? AND deleted = 0
       AND LOWER(text) = LOWER(?) LIMIT 1`,
    me.id,
    now - DAY,
    text,
  ).first();
  if (same) {
    fail(409, 'You already wrote that today.');
  }
}

/** On a new build and on every edit. The video has its own rules. */
export function checkBuildLinks({ me, now, fail }, b) {
  if (me.admin) {
    return;
  }
  const { summary, howTo, why, strengths, weaknesses, swaps } = JSON.parse(b.json);
  const found = links([b.title, summary, howTo, why, strengths, weaknesses, swaps].join('\n'));
  if (found && isNew(me, now)) {
    fail(400, "New accounts can't post links for the first day.");
  }
  if (found > 5) {
    fail(400, 'A build can have up to 5 links.');
  }
}

export async function checkBuild({ q, me, now, fail }, b) {
  if (me.admin) {
    return;
  }
  if (isNew(me, now)) {
    const { n } = await q('SELECT COUNT(*) AS n FROM builds WHERE author = ?', me.id).first();
    if (n >= 2) {
      fail(429, 'New accounts can post 2 builds on the first day. Try again tomorrow.');
    }
  }
  const same = await q(
    'SELECT 1 FROM builds WHERE author = ? AND title = ? AND version = ? AND body = ? LIMIT 1',
    me.id,
    b.title,
    b.version,
    b.json,
  ).first();
  if (same) {
    fail(409, 'You already posted this build.');
  }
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

/** On every answer from the server. */
export const SAFE = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Permissions-Policy':
    'accelerometer=(), camera=(), geolocation=(), gyroscope=(), microphone=(), payment=(), usb=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
};
