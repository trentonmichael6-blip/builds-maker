/**
 * The page OBS shows. OBS isn't signed in, so whoever has the key can read what is in here, and
 * nothing else. Matches never come through this server: the page asks Bungie.net for them, which
 * is why it needs to know the Destiny account and characters.
 */
import { accounts } from './results.js';

/** Matches taken out by hand. The newest ones are kept. */
const MOST_OUT = 200;
const MINUTE = 60_000;
const KEY = /^[\w-]{32}$/;
const KINDS = ['all', 'pvp', 'gambit', 'pve'];
const LOOK = {
  size: ['l', 'm', 's'],
  layout: ['bar', 'box'],
  side: ['left', 'right'],
  idle: ['last', 'hide'],
};
const PARTS = ['version', 'record', 'kd', 'last', 'delay'];

/** 192 random bits, so nobody finds one by guessing */
const newKey = () =>
  btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(24))))
    .replaceAll('+', '-')
    .replaceAll('/', '_');

const isObject = (x) => typeof x === 'object' && x !== null && !Array.isArray(x);
const isId = (x, min = 5) => typeof x === 'string' && /^\d{5,20}$/.test(x) && x.length >= min;

export async function overlay(ctx, key, sub, method) {
  const { q, me, now, need, body, text, fail } = ctx;
  if (sub) {
    fail(404, 'Nothing here.');
  }
  // Phones and PCs can be minutes apart, and a session has to start at the right match
  if (key === 'now' && method === 'GET') {
    return { now };
  }

  if (key && key !== 'new-key') {
    const row =
      method === 'GET' && KEY.test(key)
        ? await q(
            `SELECT o.data, o.updated FROM overlays o JOIN users u ON u.id = o.user
             WHERE o.key = ? AND u.banned = 0`,
            key,
          ).first()
        : undefined;
    if (!row) {
      fail(404, "That overlay link doesn't work anymore.");
    }
    return { ...JSON.parse(row.data), updated: row.updated, now };
  }

  need();
  const find = () => q('SELECT key, data, updated FROM overlays WHERE user = ?', me.id).first();
  const show = (row) =>
    row
      ? { on: true, key: row.key, data: JSON.parse(row.data), updated: row.updated, now }
      : { on: false, now };

  if (key === 'new-key') {
    if (method !== 'POST') {
      fail(404, 'Nothing here.');
    }
    await q('UPDATE overlays SET key = ?, updated = ? WHERE user = ?', newKey(), now, me.id).run();
    return show(await find());
  }
  if (method === 'GET') {
    return show(await find());
  }
  if (method === 'DELETE') {
    await q('DELETE FROM overlays WHERE user = ?', me.id).run();
    return show();
  }
  if (method !== 'PUT') {
    fail(404, 'Nothing here.');
  }

  const p = await body();
  const row = await find();
  if (!row && p.on !== true) {
    fail(404, 'Your overlay is off. Turn it on first.');
  }
  const old = row
    ? JSON.parse(row.data)
    : { session: null, at: 0, kinds: 'all', look: {}, account: undefined };
  const next = { ...old };

  if (p.kinds !== undefined) {
    if (!KINDS.includes(p.kinds)) {
      fail(400, 'Pick which matches count.');
    }
    next.kinds = p.kinds;
  }

  if (p.look !== undefined) {
    const { look } = p;
    if (
      !isObject(look) ||
      Object.entries(LOOK).some(([k, all]) => look[k] !== undefined && !all.includes(look[k])) ||
      (look.hide !== undefined &&
        (!Array.isArray(look.hide) || look.hide.some((h) => !PARTS.includes(h))))
    ) {
      fail(400, "Those overlay options weren't readable.");
    }
    next.look = {
      ...Object.fromEntries(Object.entries(LOOK).map(([k, all]) => [k, look[k] ?? all[0]])),
      hide: PARTS.filter((h) => look.hide?.includes(h)),
    };
  }

  if (p.session !== undefined) {
    // From two devices, the button pressed last wins, not the request that got here last
    const at = Number.isInteger(p.at) && p.at > 0 ? Math.min(p.at, now) : now;
    if (at >= old.at) {
      next.at = at;
      next.session = p.session === null ? null : session(p.session);
    }
  }

  if (p.account !== undefined) {
    const { account } = p;
    if (
      !isObject(account) ||
      !Number.isInteger(account.type) ||
      account.type < 1 ||
      account.type > 20 ||
      !isId(account.id, 10) ||
      !Array.isArray(account.characters) ||
      !account.characters.length ||
      account.characters.length > 5 ||
      !account.characters.every((c) => isId(c, 10))
    ) {
      fail(400, "That Destiny account wasn't readable.");
    }
    if (account.id !== old.account?.id) {
      await owns(account.id);
    }
    next.account = { type: account.type, id: account.id, characters: account.characters };
  }
  if (!next.account) {
    fail(400, "That Destiny account wasn't readable.");
  }

  const data = JSON.stringify(next);
  if (row && data === row.data) {
    return show(row);
  }
  await q(
    `INSERT INTO overlays (user, key, data, updated) VALUES (?, ?, ?, ?)
     ON CONFLICT (user) DO UPDATE SET data = excluded.data, updated = excluded.updated`,
    me.id,
    newKey(),
    data,
    now,
  ).run();
  return show(await find());

  function session(s) {
    const time = (x) => Number.isInteger(x) && x > 1_500_000_000_000 && x < now + 10 * MINUTE;
    const out = s?.out ?? [];
    if (
      !isObject(s) ||
      !time(s.start) ||
      (s.end !== undefined && (!time(s.end) || s.end < s.start)) ||
      !Array.isArray(out) ||
      out.length > MOST_OUT ||
      !out.every((m) => isId(m)) ||
      (s.build !== undefined && !/^[\w-]{1,40}$/.test(s.build))
    ) {
      fail(400, "That session wasn't readable.");
    }
    return {
      name: text(s.name, 60, 'The build name', true),
      version: text(s.version, 10, 'The version'),
      build: s.build === undefined ? undefined : String(s.build),
      start: s.start,
      end: s.end,
      out,
    };
  }

  /** Nobody may put someone else's matches on their overlay */
  async function owns(id) {
    let ids = await accounts(ctx).catch(() => []);
    if (ids.length && !ids.includes(id)) {
      // The saved list can be a month old
      await q('UPDATE players SET checked = 0 WHERE user = ?', me.id).run();
      ids = await accounts(ctx).catch(() => []);
    }
    if (!ids.length) {
      fail(502, "Bungie.net didn't answer. Try again in a minute.");
    }
    if (!ids.includes(id)) {
      fail(403, "That Destiny account isn't linked to your Bungie.net sign-in.");
    }
  }
}
export const forgetOverlay = ({ q }, user) => [q('DELETE FROM overlays WHERE user = ?', user)];
