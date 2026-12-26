/**
 * Bug reports, for the owner's page. Anyone can send one, signed in or not. Nothing about who sent
 * it is saved: the address it came from is only counted in memory, and account numbers, emails and
 * the like are taken out here even if the page already did it.
 */
import { tooMany } from './dimlink.js';

const DAY = 86_400_000;
const A_DAY = 200;
const KEEP = 500;

// ---- The site does the same before sending: src/app/bugs/clean.ts. A test compares the two. ----

/** Takes out what could say who someone is. */
export const cleanText = (text) =>
  text
    .replace(/[\u200b-\u200f\u2028\u2029\u202a-\u202e\u2060\u2066-\u2069\ufeff]/g, '')
    .replace(/(https?:\/\/[^\s?#]+)[?#]\S*/gi, '$1')
    .replace(/\/\d{5,}\/d[12](?=\/|\b)/g, '')
    .replace(/[^\s@＠<>()]+[@＠][^\s@＠<>()]+\.[^\s@＠<>()]+/g, '[email]')
    .replace(/\b(password|passcode|token|secret)(\s*[:=]\s*)\S+/gi, '$1$2[removed]')
    .replace(/[^\s#]+#\d{3,4}(?!\d)/g, '[name]')
    .replace(/\b(?=[\w-]*\d)[\w-]{20,}(?:\.[\w-]+)*|\b[\w-]{40,}/g, '[code]')
    .replace(/\b\d{1,3}(?:\.\d{1,3}){3}\b/g, '[address]')
    .replace(/\+?\(?\p{Nd}(?:[\s().-]{0,2}\p{Nd}){6,}/gu, '[number]');

/** A page's address without the account in it, or whatever they typed, cleaned the same way. */
export function cleanPage(typed) {
  const path = typed
    .trim()
    .replace(/^https?:\/\/[^/\s]+/i, '')
    .replace(/[?#].*$/s, '')
    .replace(/^\/\d+\/d[12](?=\/|$)/, '')
    // These end in a person or a private key
    .replace(/^(\/(?:creators|overlay))\/.*$/, '$1');
  if (typed.trim() && !path) {
    return '/';
  }
  // Item numbers are fine: /guns/1234567890
  return /^(?:\/(?:[a-z-]{1,24}|\d{1,10}|(?=[a-z]*\d)[a-z\d]{16}))+\/?$/.test(path)
    ? path
    : cleanText(path).slice(0, 200);
}

const DEVICE =
  /^[A-Za-z][A-Za-z \d]{0,24}, [A-Za-z][A-Za-z ]{0,20}, \d{2,5}x\d{2,5}, (?:touch|no touch)$/;

async function save(ctx, ip) {
  const { db, q, now, body, text, fail, id } = ctx;
  // Each report counts as four, so five a minute
  if ([1, 2, 3, 4].map(() => tooMany(`bug ${ip}`, now)).at(-1)) {
    fail(429, 'That is a lot of reports at once. Wait a minute and try again.');
  }
  const p = await body(10_000);
  // People can't see this box
  if (p.website) {
    return { ok: true };
  }
  const message = cleanText(text(p.message, 1000, 'What went wrong', true))
    .trim()
    .slice(0, 1200);
  if (!message) {
    fail(400, 'What went wrong is missing.');
  }
  const page = cleanPage(text(p.page, 300, 'The page').replace(/\s+/g, ' '));
  const device =
    typeof p.device === 'string' && DEVICE.test(p.device) ? p.device : 'Unknown device';
  const site = typeof p.site === 'string' && /^[\w.-]{1,20}$/.test(p.site) ? p.site : '';
  const [counts] = (
    await db.batch([
      q(
        `SELECT (SELECT COUNT(*) FROM bugs WHERE created > ?1) AS today,
           EXISTS (SELECT 1 FROM bugs WHERE message = ?2 AND page = ?3) AS known`,
        now - DAY,
        message,
        page,
      ),
      q(
        `INSERT INTO bugs (id, page, device, site, message, created)
         SELECT ?1, ?2, ?3, ?4, ?5, ?6 WHERE (SELECT COUNT(*) FROM bugs WHERE created > ?7) < ${A_DAY}
           AND NOT EXISTS (SELECT 1 FROM bugs WHERE message = ?5 AND page = ?2)`,
        id(),
        page,
        device,
        site,
        message,
        now,
        now - DAY,
      ),
      q(
        `DELETE FROM bugs WHERE id IN
           (SELECT id FROM bugs ORDER BY created DESC LIMIT -1 OFFSET ${KEEP})`,
      ),
    ])
  )[0].results;
  // The same report again is already here, so there is nothing to tell them
  if (counts.today >= A_DAY && !counts.known) {
    fail(429, 'There are too many reports today. Try again tomorrow.');
  }
  return { ok: true };
}

/** /bugs. Sending is open to everyone. The rest is only for the site owner. */
export async function bugs(ctx, key, m, ip) {
  const { q, me, need, fail } = ctx;
  if (!key && m === 'POST') {
    return save(ctx, ip);
  }
  need();
  if (!me.admin) {
    fail(403, 'Only the site owner can do that.');
  }
  if (!key && m === 'GET') {
    const { results } = await q(`SELECT * FROM bugs ORDER BY created DESC LIMIT ${KEEP}`).all();
    return { bugs: results };
  }
  if (key && m === 'DELETE') {
    await q('DELETE FROM bugs WHERE id = ?', key).run();
    return { ok: true };
  }
  return fail(404, 'Nothing here.');
}
