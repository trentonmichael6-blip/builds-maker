/**
 * Titles and badges. They are earned from what the database already knows, never from what a browser
 * says. Someone's own votes, hidden or deleted posts, banned people and accounts younger than a day
 * don't count toward one. A badge that was earned stays, unless the site owner takes it away.
 *
 * They are checked when someone posts a build or opens the Badges page, and a few people at a time
 * on the clock, so places, videos and votes are picked up too. All new ones make one notification.
 */
import { BADGES, FINDS, badgeName, known } from './badge-list.js';
import { NEW } from './guard.js';
import { tell } from './notify.js';
import { honorsQuery } from './tested.js';

/** When testing ended. No row means it is still going. */
const ENDS = 'testing-ends';
/** How many people the clock looks at each time */
const EACH = 10;
const SHOWN = 3;

const counts = ({ q, now }, user) =>
  q(
    `SELECT u.id, u.banned,
       (SELECT COUNT(*) FROM builds WHERE author = ?1 AND hidden = 0) AS builds,
       (SELECT COUNT(*) FROM builds b JOIN remixes r ON r.build = b.id LEFT JOIN builds o ON o.id = r.parent
        WHERE b.author = ?1 AND b.hidden = 0 AND COALESCE(o.author, '') <> ?1) AS remixed,
       (SELECT COUNT(DISTINCT b.author) FROM builds o JOIN remixes r ON r.parent = o.id
        JOIN builds b ON b.id = r.build AND b.hidden = 0 JOIN users p ON p.id = b.author
        WHERE o.author = ?1 AND o.hidden = 0 AND b.author <> ?1 AND p.banned = 0 AND p.created < ?2) AS copied,
       (SELECT COUNT(*) FROM challenge_entries e JOIN challenges c ON c.id = e.challenge AND c.ends <= ?3
        JOIN builds b ON b.id = e.build AND b.hidden = 0 WHERE e.user = ?1 AND e.out = 0) AS weeks,
       (SELECT COUNT(*) FROM challenge_entries WHERE user = ?1 AND place <= 5) AS placed,
       (SELECT COUNT(*) FROM builds b JOIN votes v ON v.build = b.id AND v.v = 1 JOIN users p ON p.id = v.user
        WHERE b.author = ?1 AND b.hidden = 0 AND v.user <> ?1 AND p.banned = 0 AND p.created < ?2) AS upvotes,
       u.created < COALESCE((SELECT CAST(value AS INTEGER) FROM settings WHERE key = '${ENDS}'), ?3 + 1) AS early
     FROM users u WHERE u.id = ?1`,
    user,
    now - NEW,
    now,
  );
const listOf = (text) => (text ? text.split(',').filter(Boolean) : []);

/** Looks at these people and hands out what they earned. Gives back what it read about each. */
export async function checkBadges(ctx, users) {
  const { db, q, now } = ctx;
  if (!users.length) {
    return [];
  }
  const rows = await db.batch(
    users.flatMap((u) => [
      counts(ctx, u),
      honorsQuery(ctx, u),
      q('SELECT badge, created FROM badges WHERE user = ?', u),
      q('SELECT * FROM badge_state WHERE user = ?', u),
    ]),
  );
  const write = [];
  const people = users.map((user, i) => {
    const [n, seen, have, state] = rows.slice(i * 4, i * 4 + 4).map((r) => r.results);
    if (!n[0] || n[0].banned) {
      return undefined;
    }
    const numbers = {
      ...n[0],
      videos: seen[0]?.videos ?? 0,
      found: listOf(state[0]?.found).length,
    };
    const mine = new Map(have.map((b) => [b.badge, b.created]));
    const taken = listOf(state[0]?.taken);
    const fresh = BADGES.filter(
      (b) => numbers[b.count] >= b.need && !mine.has(b.id) && !taken.includes(b.id),
    ).map((b) => b.id);
    for (const id of fresh) {
      mine.set(id, now);
      write.push(give(ctx, user, id));
    }
    write.push(
      ...(fresh.length ? tell(ctx, user, 'badge', fresh.join(), { n: fresh.length }) : []),
      q(
        `INSERT INTO badge_state (user, checked) VALUES (?1, ?2)
         ON CONFLICT (user) DO UPDATE SET checked = excluded.checked`,
        user,
        now,
      ),
    );
    return { numbers, mine, state: state[0] };
  });
  if (write.length) {
    await db.batch(write);
  }
  return people;
}
const give = ({ q, now }, user, badge) =>
  q('INSERT OR IGNORE INTO badges (user, badge, created) VALUES (?, ?, ?)', user, badge, now);

/** The clock: whoever was looked at longest ago. */
export async function checkSome(ctx) {
  const { results } = await ctx
    .q(
      `SELECT u.id FROM users u LEFT JOIN badge_state s ON s.user = u.id WHERE u.banned = 0
       ORDER BY COALESCE(s.checked, 0) LIMIT ${EACH}`,
    )
    .all();
  await checkBadges(
    ctx,
    results.map((r) => r.id),
  );
}

const out = (id, created) => ({ id, name: badgeName(id), how: known.get(id).how, created });
/** What anyone can see on someone's page. */
async function wornBy({ q }, user) {
  const { results } = await q(
    `SELECT b.badge, b.created, s.title, s.shown FROM badges b JOIN users u ON u.id = b.user AND u.banned = 0
     LEFT JOIN badge_state s ON s.user = b.user WHERE b.user = ? ORDER BY b.created DESC`,
    user,
  ).all();
  const all = results.filter((r) => known.has(r.badge));
  const picked = results[0]?.shown;
  const shown =
    picked === null || picked === undefined
      ? all.slice(0, SHOWN)
      : listOf(picked).flatMap((id) => all.find((r) => r.badge === id) ?? []);
  return { shown: shown.map((r) => out(r.badge, r.created)), count: all.length };
}

/** /badges */
export async function badges(ctx, key, sub, m) {
  const { db, q, me, need, body, fail, now, params } = ctx;
  const owner = () => {
    if (!need().admin) {
      fail(403, 'Only the site owner can do that.');
    }
  };
  const testing = async () =>
    Number((await q('SELECT value FROM settings WHERE key = ?', ENDS).first())?.value) || null;

  if (!key && m === 'GET') {
    const [mine] = me && !me.banned ? await checkBadges(ctx, [me.id]) : [];
    return {
      badges: BADGES.map(({ id, name, how, need: of, count, secret }) =>
        // Nothing about it until they have it, not even how far along they are
        secret && !mine?.mine.has(id)
          ? { id: 'hidden', name: '???', how: '', need: 1 }
          : {
              id,
              name,
              how,
              need: of,
              ...(mine && { created: mine.mine.get(id), now: Math.min(mine.numbers[count], of) }),
            },
      ),
      ...(mine && {
        title: mine.state?.title ?? '',
        shown:
          mine.state?.shown === undefined || mine.state.shown === null
            ? null
            : listOf(mine.state.shown),
      }),
    };
  }
  if (key === 'found' && !sub && m === 'POST') {
    need();
    const { codes } = await body(200);
    const old = await q('SELECT found FROM badge_state WHERE user = ?', me.id).first();
    const sent = Array.isArray(codes) ? codes : [];
    const found = FINDS.filter((f) => sent.includes(f) || listOf(old?.found).includes(f)).join();
    if (found !== (old?.found ?? '')) {
      await q(
        `INSERT INTO badge_state (user, found) VALUES (?1, ?2)
         ON CONFLICT (user) DO UPDATE SET found = excluded.found`,
        me.id,
        found,
      ).run();
      await checkBadges(ctx, [me.id]);
    }
    return { ok: true };
  }
  if (!key && m === 'PUT') {
    need();
    const p = await body(2000);
    const { results } = await q('SELECT badge FROM badges WHERE user = ?', me.id).all();
    const has = (id) => known.has(id) && results.some((r) => r.badge === id);
    const title = p.title || '';
    const shown = Array.isArray(p.shown) ? [...new Set(p.shown)] : null;
    if ((title && !has(title)) || shown?.some((id) => !has(id))) {
      fail(400, "You don't have that one yet.");
    }
    if (shown?.length > SHOWN) {
      fail(400, `You can show up to ${SHOWN} badges.`);
    }
    await q(
      `INSERT INTO badge_state (user, title, shown) VALUES (?1, ?2, ?3)
       ON CONFLICT (user) DO UPDATE SET title = excluded.title, shown = excluded.shown`,
      me.id,
      title,
      shown && shown.join(),
    ).run();
    return { title, shown };
  }

  // The owner's tools
  if (key === 'owner' && !sub && m === 'GET') {
    owner();
    const name = String(params?.get('q') ?? '')
      .trim()
      .slice(0, 40);
    const { results } = name
      ? await q(
          `SELECT u.id, u.name, (SELECT group_concat(badge) FROM badges WHERE user = u.id) AS badges
           FROM users u WHERE u.banned = 0 AND u.name LIKE ?1 ESCAPE '\\' ORDER BY u.name LIMIT 8`,
          `%${name.replace(/[%_\\]/g, '\\$&')}%`,
        ).all()
      : { results: [] };
    return {
      ends: await testing(),
      badges: BADGES.map((b) => ({ id: b.id, name: b.name })),
      people: results.map((r) => ({ ...r, badges: listOf(r.badges) })),
    };
  }
  if (key === 'owner' && sub === 'testing' && m === 'PUT') {
    owner();
    const { ends } = await body(200);
    if (ends !== null && !(Number.isInteger(ends) && ends > 0 && ends < 1e14)) {
      fail(400, 'Pick a day.');
    }
    await (
      ends === null
        ? q('DELETE FROM settings WHERE key = ?', ENDS)
        : q(
            'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value',
            ENDS,
            String(ends),
          )
    ).run();
    return { ends };
  }
  if (key === 'owner' && sub && m === 'PUT') {
    owner();
    const { badge, on } = await body(200);
    const who = await q('SELECT id FROM users WHERE id = ? AND banned = 0', sub).first();
    if (!who || !known.has(badge)) {
      fail(404, "That person or badge isn't here.");
    }
    const s = await q('SELECT title, shown, taken FROM badge_state WHERE user = ?', sub).first();
    const others = (text) => listOf(text).filter((id) => id !== badge);
    const taken = [...others(s?.taken), ...(on ? [] : [badge])].join();
    const had = await q('SELECT 1 FROM badges WHERE user = ? AND badge = ?', sub, badge).first();
    await db.batch([
      on ? give(ctx, sub, badge) : q('DELETE FROM badges WHERE user = ? AND badge = ?', sub, badge),
      q(
        `INSERT INTO badge_state (user, title, shown, taken) VALUES (?1, ?2, ?3, ?4)
         ON CONFLICT (user) DO UPDATE SET title = excluded.title, shown = excluded.shown, taken = excluded.taken`,
        sub,
        !on && s?.title === badge ? '' : (s?.title ?? ''),
        // Null means the newest ones show by themselves
        s?.shown === undefined || s.shown === null ? null : on ? s.shown : others(s.shown).join(),
        taken,
      ),
      ...(on && !had ? tell(ctx, sub, 'badge', badge, { n: 1 }) : []),
    ]);
    return { ok: true, at: now };
  }
  if (key && key !== 'owner' && !sub && m === 'GET') {
    return wornBy(ctx, key);
  }
  return fail(404, 'Nothing here.');
}

export const forgetBadges = ({ q }, user) => [
  q('DELETE FROM badges WHERE user = ?', user),
  q('DELETE FROM badge_state WHERE user = ?', user),
];
