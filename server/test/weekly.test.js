/** Notifications and the weekly challenge. */
import { Miniflare } from 'miniflare';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import { after, before, test } from 'node:test';
import { TWISTS, WEEK, problem, weekStart } from '../src/challenge.js';
import { challengeNews, group, milestone } from '../src/notify.js';
import { grown, noBadges } from './grown.js';

let mf, bungie, db;
let bungieDown = false;
let lookups = 0;
const s = {};
const HOUR = 3_600_000;
const GUN = 11;
const OTHER_GUN = 12;
const EXOTIC_CHEST = 13;
const SOLAR_SUB = 14;
const VOID_SUB = 15;
const items = {
  [GUN]: {
    itemType: 3,
    defaultDamageType: 1,
    inventory: { tierType: 5, bucketTypeHash: 1498876634 },
  },
  [OTHER_GUN]: {
    itemType: 3,
    defaultDamageType: 4,
    inventory: { tierType: 5, bucketTypeHash: 2465295065 },
  },
  [EXOTIC_CHEST]: { itemType: 2, inventory: { tierType: 6 } },
  [SOLAR_SUB]: { itemType: 16, talentGrid: { hudDamageType: 3 }, inventory: {} },
  [VOID_SUB]: { itemType: 16, talentGrid: { hudDamageType: 4 }, inventory: {} },
};

async function call(method, path, body, who) {
  const r = await mf.dispatchFetch(`https://api.test${path}`, {
    method,
    headers: {
      'CF-Connecting-IP': crypto.randomUUID(),
      ...(who ? { Authorization: `Bearer ${s[who]}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: r.status, ...(await r.json()) };
}
const ok = async (...args) => {
  const r = await call(...args);
  assert.equal(r.status, 200, `${args[0]} ${args[1]}: ${r.error}`);
  return r;
};
const post = async (who, hashes = [GUN], title = `Build by ${who}`) =>
  (
    await ok(
      'POST',
      '/builds',
      {
        title,
        mode: 'PvP',
        classType: 1,
        summary: 'x',
        howTo: 'x',
        loadout: { equipped: hashes.map((hash) => ({ hash })) },
      },
      who,
    )
  ).id;
const run = (sql, ...a) =>
  db
    .prepare(sql)
    .bind(...a)
    .run();
const unread = async (who) => (await ok('GET', '/notes/count', undefined, who)).unread;
const notes = async (who) => (await ok('GET', '/notes', undefined, who)).notes;
const wipe = async () => {
  for (const t of [
    'notes',
    'note_state',
    'builds',
    'votes',
    'comments',
    'follows',
    'challenges',
    'challenge_entries',
    'featured',
    'reports',
  ]) {
    await run(`DELETE FROM ${t}`);
  }
  await noBadges(run);
};

before(async () => {
  bungie = http
    .createServer((q, r) => {
      r.setHeader('content-type', 'application/json');
      const hash = /InventoryItemDefinition\/(\d+)\//.exec(q.url)?.[1];
      if (hash) {
        lookups++;
        return r.end(
          JSON.stringify(bungieDown ? { ErrorCode: 5 } : { ErrorCode: 1, Response: items[hash] }),
        );
      }
      const n = /Bearer user(\d+)/.exec(q.headers.authorization ?? '')?.[1];
      return r.end(
        JSON.stringify({
          ErrorCode: 1,
          Response: { bungieNetUser: { membershipId: n, uniqueName: `Guardian${n}` } },
        }),
      );
    })
    .listen(0);
  await new Promise((r) => bungie.once('listening', r));
  mf = new Miniflare({
    modules: true,
    modulesRoot: 'src',
    scriptPath: 'src/worker.js',
    modulesRules: [{ type: 'ESModule', include: ['**/*.js'] }],
    compatibilityDate: '2026-01-01',
    d1Databases: ['DB'],
    bindings: {
      WEB_API_KEY: 'KEY',
      ADMIN_ID: '1',
      SITE_ORIGIN: 'https://site.test',
      BUNGIE_ORIGIN: `http://127.0.0.1:${bungie.address().port}`,
    },
  });
  db = await mf.getD1Database('DB');
  // Twice, because the live database gets the whole file on every deploy
  for (let i = 0; i < 2; i++) {
    for (const sql of fs
      .readFileSync('schema.sql', 'utf8')
      .split(';')
      .map((x) => x.trim())) {
      if (sql) {
        await db.prepare(sql).run();
      }
    }
  }
  await grown(db);
  for (let n = 1; n <= 9; n++) {
    s[n] = (await call('POST', '/auth', { token: `user${n}` })).session;
  }
});
after(async () => {
  await mf.dispose();
  bungie.close();
});

test('the week turns over at Tuesday 17:00 UTC exactly', () => {
  const reset = Date.UTC(2026, 11, 29, 17);
  assert.equal(new Date(reset).getUTCDay(), 2);
  assert.equal(weekStart(reset), reset);
  assert.equal(weekStart(reset - 1), reset - WEEK);
  assert.equal(weekStart(reset + WEEK - 1), reset);
  // Summer time and years before the anchor change nothing
  assert.equal(weekStart(Date.UTC(2027, 6, 6, 17)), Date.UTC(2027, 6, 6, 17));
  assert.equal(weekStart(Date.UTC(2025, 11, 30, 16, 59)), Date.UTC(2025, 11, 23, 17));
});

test('the site offers the same twists the server checks', () => {
  const site = fs.readFileSync('../src/app/challenge/rules.ts', 'utf8');
  const elements = /const elements = \[([^\]]+)\]/.exec(site)[1].match(/\w+/g);
  assert.deepEqual(TWISTS, ['noExoticArmor', 'noExoticGun', ...elements.map((e) => `only:${e}`)]);
});

test('milestones and grouping', () => {
  assert.equal(milestone(4, 5), 5);
  assert.equal(milestone(5, 6), undefined);
  assert.equal(milestone(4, 11), 10);
  assert.equal(milestone(10, 9), undefined);
  const row = (o) => ({ kind: 'comment', build: 'b', title: 'B', n: 1, read: 0, created: 1, ...o });
  const g = group([
    row({ id: 4, actor: 'x', name: 'X' }),
    row({ id: 3, actor: 'y', name: 'Y' }),
    row({ id: 2, actor: 'x', name: 'X' }),
    row({ id: 1, actor: 'z', name: 'Z', read: 1 }),
  ]);
  assert.deepEqual(
    g.map((x) => [x.count, x.people.length, x.read]),
    [
      [3, 2, false],
      [1, 1, true],
    ],
  );
});

test('comments, replies, follows and posts reach the right people', async () => {
  await wipe();
  const b = await post(2);
  await ok('POST', `/builds/${b}/comments`, { text: 'mine' }, 2);
  assert.equal(await unread(2), 0, 'nothing about your own comment');
  const { id: c } = await ok('POST', `/builds/${b}/comments`, { text: 'nice' }, 3);
  await ok('POST', `/builds/${b}/comments`, { text: 'also nice' }, 4);
  assert.equal(await unread(2), 2);
  let list = await notes(2);
  assert.equal(list.length, 1, 'grouped into one line');
  assert.equal(list[0].count, 2);
  assert.deepEqual(
    list[0].people.map((p) => p.name),
    ['Guardian4', 'Guardian3'],
  );
  assert.equal(list[0].text, 'also nice');
  // The author replies: only the person replied to hears about it
  const { id: r } = await ok('POST', `/builds/${b}/comments`, { text: 'thanks', parent: c }, 2);
  assert.equal((await notes(3))[0].kind, 'reply');
  assert.equal(await unread(2), 2);
  // A reply to a reply goes to its writer, and the author is told once, not twice
  await ok('POST', `/builds/${b}/comments`, { text: 'np', parent: r }, 5);
  assert.equal((await notes(2)).filter((n) => n.kind === 'reply').length, 1);
  assert.equal(await unread(2), 3);
  assert.equal(await unread(3), 1);

  // Following twice is one notification, unfollowing takes it back
  await ok('POST', '/users/2/follow', { on: true }, 3);
  await ok('POST', '/users/2/follow', { on: true }, 3);
  assert.equal(await unread(2), 4);
  await ok('POST', '/users/2/follow', { on: false }, 3);
  assert.equal(await unread(2), 3);
  assert.ok(!(await notes(2)).some((n) => n.kind === 'follow'));
  await ok('POST', '/users/2/follow', { on: true }, 3);
  assert.equal(await unread(2), 3, 'no spam from toggling');
  assert.ok((await notes(2)).some((n) => n.kind === 'follow'));

  const before3 = await unread(3);
  const p = await post(2, [GUN], 'New one');
  assert.equal(await unread(3), before3 + 1);
  assert.equal(await unread(4), 0, 'not a follower');
  assert.equal((await notes(3))[0].build.title, 'New one');
  await ok('DELETE', `/builds/${p}`, undefined, 2);
  assert.equal(await unread(3), before3, 'gone with the build');

  // Reading some, then the rest
  list = await notes(2);
  const one = list.find((n) => n.kind === 'comment');
  assert.equal((await ok('POST', '/notes/read', { ids: one.ids }, 2)).unread, 3 - one.count);
  assert.equal((await ok('POST', '/notes/read', {}, 2)).unread, 0);
  // Someone else's ids do nothing
  await ok('POST', '/notes/read', { ids: list.flatMap((n) => n.ids) }, 3);
  assert.equal((await call('GET', '/notes')).status, 401);
});

test('deleting, hiding, reporting and banning remove notifications', async () => {
  await wipe();
  const b = await post(2);
  const say = async (who) =>
    (await ok('POST', `/builds/${b}/comments`, { text: `hi ${who}` }, who)).id;
  const [c3, c4] = [await say(3), await say(4)];
  await say(5);
  await say(6);
  assert.equal(await unread(2), 4);
  await ok('DELETE', `/comments/${c3}`, undefined, 3);
  assert.equal(await unread(2), 3);
  await ok('PATCH', `/comments/${c4}`, { hidden: true }, 1);
  assert.equal(await unread(2), 2);
  await ok('POST', '/ban/5', {}, 1);
  assert.equal(await unread(2), 1);
  await ok('POST', '/ban/5', { on: false }, 1);
  s[5] = (await call('POST', '/auth', { token: 'user5' })).session;
  await ok('DELETE', '/me', undefined, 6);
  assert.equal(await unread(2), 0);
  s[6] = (await call('POST', '/auth', { token: 'user6' })).session;

  await ok('POST', '/users/2/follow', { on: true }, 7);
  const spam = await post(2, [GUN], 'Bad');
  assert.equal(await unread(7), 1);
  for (const n of [3, 4, 8]) {
    await ok('POST', '/reports', { kind: 'build', target: spam, reason: 'x' }, n);
  }
  assert.equal(await unread(7), 0, 'three reports hide it');
  const rep = (await ok('GET', '/reports', undefined, 1)).reports[0];
  assert.deepEqual([rep.author, rep.name, rep.hidden], ['2', 'Guardian2', 1]);
});

test('upvote milestones are grouped, once, and never say who', async () => {
  await wipe();
  const b = await post(2);
  const vote = (who, v) => ok('POST', `/builds/${b}/vote`, { v }, who);
  for (const n of [3, 4, 5]) {
    await vote(n, 1);
  }
  assert.equal(await unread(2), 0);
  await vote(6, 1);
  await vote(6, 0);
  await vote(6, 1);
  assert.equal(await unread(2), 1);
  const n = (await notes(2))[0];
  assert.deepEqual([n.kind, n.n, n.people], ['votes', 5, []]);
});

test('settings, cap and pruning', async () => {
  await wipe();
  const b = await post(2);
  assert.deepEqual((await ok('PUT', '/notes/settings', { off: ['comment', 'nonsense'] }, 2)).off, [
    'comment',
  ]);
  await ok('POST', `/builds/${b}/comments`, { text: 'hi' }, 3);
  await ok('POST', '/users/2/follow', { on: true }, 3);
  assert.deepEqual(
    (await notes(2)).map((n) => n.kind),
    ['follow'],
  );
  await run(
    `WITH RECURSIVE x(n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM x WHERE n < 150)
     INSERT INTO notes (user, kind, ref, actor, created) SELECT '2', 'follow', 'f' || n, '4', ? FROM x`,
    Date.now(),
  );
  await ok('POST', '/users/2/follow', { on: true }, 4);
  const count = async () =>
    (await db.prepare("SELECT COUNT(*) AS n FROM notes WHERE user = '2'").first()).n;
  assert.equal(await count(), 100);
  assert.equal(await unread(2), 100);
  await run(
    "UPDATE notes SET created = ? WHERE user = '2' AND ref <> '4'",
    Date.now() - 61 * 24 * HOUR,
  );
  await notes(2);
  assert.equal(await count(), 1);
  assert.equal(await unread(2), 1);
});

const rules = (o = {}) => ({
  title: 'Gun week',
  rules: 'Have fun',
  items: [{ name: 'Gun', hashes: [GUN, 99] }],
  twists: [],
  starts: weekStart(Date.now()),
  ...o,
});
const results = async (id) => (await ok('GET', `/challenge/${id}`)).entries;
/** Move the running challenge so it ended a moment ago. */
const finish = (id) => run('UPDATE challenges SET ends = ? WHERE id = ?', Date.now() - 1, id);

test('empty pages stay out of the menus, and your own votes come back', async () => {
  await wipe();
  const has = async () => (await ok('GET', '/hub')).has;
  assert.deepEqual(await has(), { challenge: false, tested: false, ideas: false, setups: false });
  const { id } = await ok('POST', '/challenge', rules(), 1);
  assert.equal((await has()).challenge, true);
  const b = await post(2);
  assert.equal((await call('POST', `/challenge/${id}/enter`, { build: b }, 2)).status, 200);
  await ok('POST', `/builds/${b}/vote`, { v: 1, fun: true }, 3);
  const seen = async (who) => {
    const [e] = (await ok('GET', '/challenge', undefined, who)).current.entries;
    return [e.up, e.fun, e.myVote, e.myFun];
  };
  assert.deepEqual(await seen(3), [1, 1, 1, true]);
  assert.deepEqual(await seen(4), [1, 1, 0, false]);
  assert.deepEqual(await seen(), [1, 1, 0, false]);
});

test('planning a challenge', async () => {
  await wipe();
  assert.deepEqual((await ok('GET', '/challenge')).current, null);
  assert.equal((await ok('GET', '/hub')).challenge, null);
  assert.equal((await call('POST', '/challenge', rules(), 2)).status, 403);
  assert.equal((await call('POST', '/challenge', rules({ starts: Date.now() }), 1)).status, 400);
  assert.equal(
    (await call('POST', '/challenge', rules({ starts: weekStart(Date.now()) - WEEK }), 1)).status,
    400,
  );
  assert.equal((await call('POST', '/challenge', rules({ items: [] }), 1)).status, 400);
  assert.equal(
    (await call('POST', '/challenge', rules({ twists: ['only:arc', 'only:void'] }), 1)).status,
    400,
  );
  const next = weekStart(Date.now()) + WEEK;
  const { id } = await ok('POST', '/challenge', rules({ starts: next, title: 'Secret' }), 1);
  assert.equal(
    (await call('POST', '/challenge', rules({ starts: next }), 1)).status,
    409,
    'one a week',
  );
  const seen = await ok('GET', '/challenge', undefined, 2);
  assert.equal(seen.next, next);
  assert.equal(seen.planned, undefined);
  assert.equal(seen.current, null);
  assert.equal((await call('GET', `/challenge/${id}`, undefined, 2)).status, 404);
  assert.equal((await ok('GET', '/challenge', undefined, 1)).planned[0].title, 'Secret');
  const b = await post(2);
  assert.equal((await call('POST', `/challenge/${id}/enter`, { build: b }, 2)).status, 404);
  await ok('PUT', `/challenge/${id}`, rules({ starts: next + WEEK, title: 'Moved' }), 1);
  assert.equal((await ok('GET', '/challenge')).next, next + WEEK);
  await ok('DELETE', `/challenge/${id}`, undefined, 1);
  assert.equal((await ok('GET', '/challenge')).next, null);
});

test('entering: the gear is checked, one entry each, old votes do not count', async () => {
  await wipe();
  const { id } = await ok('POST', '/challenge', rules(), 1);
  const bad = await post(2, [OTHER_GUN]);
  const old = await post(2, [GUN]);
  const enter = (build, who) => call('POST', `/challenge/${id}/enter`, { build }, who);
  assert.match((await enter(bad, 2)).error, /doesn't have Gun/);
  assert.equal((await enter(old, 3)).status, 400, "someone else's build");
  assert.equal((await enter(old)).status, 401);
  await ok('POST', `/builds/${old}/vote`, { v: 1, fun: true }, 3);
  assert.equal((await enter(old, 2)).status, 200);
  assert.deepEqual(
    (await results(id)).map((e) => [e.up, e.fun]),
    [[0, 0]],
  );
  await ok('POST', `/builds/${old}/vote`, { v: 1, fun: true }, 4);
  // The author can't score with their own vote
  await ok('POST', `/builds/${old}/vote`, { fun: true }, 2);
  await ok('POST', `/builds/${old}/vote`, { v: 0 }, 2);
  await ok('POST', `/builds/${old}/vote`, { v: 1 }, 2);
  assert.deepEqual(
    (await results(id)).map((e) => [e.up, e.fun]),
    [[1, 1]],
  );
  // Another reissue of the same gun is fine, and entering again swaps the entry
  const other = await post(2, [99]);
  assert.equal((await enter(other, 2)).status, 200);
  assert.deepEqual(
    (await results(id)).map((e) => e.build.id),
    [other],
  );
  const edit = {
    title: 'x',
    summary: 'x',
    howTo: 'x',
    loadout: { equipped: [{ hash: OTHER_GUN }] },
  };
  assert.match((await call('PUT', `/builds/${other}`, edit, 2)).error, /leave the challenge first/);
  assert.equal((await call('DELETE', `/challenge/${id}`, undefined, 1)).status, 400);
  await ok(
    'PUT',
    `/challenge/${id}`,
    rules({ title: 'Renamed', items: [{ name: 'Other', hashes: [OTHER_GUN] }] }),
    1,
  );
  const now = await ok('GET', '/challenge', undefined, 2);
  assert.equal(now.current.title, 'Renamed');
  assert.equal(now.current.items[0].name, 'Gun', 'gear is fixed once it runs');
  assert.equal(now.mine.build, other);
  await ok('DELETE', `/challenge/${id}/enter`, undefined, 2);
  assert.equal((await ok('GET', '/hub')).challenge.entries, 0);
  await ok('PUT', `/builds/${other}`, edit, 2);
});

test('twists are checked against Bungie.net and remembered', async () => {
  await wipe();
  const c = { items: [{ name: 'Gun', hashes: [GUN] }], twists: ['only:solar'] };
  assert.match(problem(c, [{ hash: GUN }], new Map([[GUN, { weapon: true }]])), /solar subclass/);
  const { id } = await ok(
    'POST',
    '/challenge',
    rules({ twists: ['noExoticArmor', 'only:solar'] }),
    1,
  );
  const enter = async (...hashes) => {
    const b = await post(3, hashes);
    const r = await call('POST', `/challenge/${id}/enter`, { build: b }, 3);
    await ok('DELETE', `/builds/${b}`, undefined, 3);
    return r.status === 200 ? 'in' : r.error;
  };
  bungieDown = true;
  assert.match(await enter(GUN, SOLAR_SUB), /isn't answering/);
  bungieDown = false;
  assert.equal(await enter(GUN, SOLAR_SUB), 'in');
  assert.match(await enter(GUN, SOLAR_SUB, EXOTIC_CHEST), /no exotic armor/);
  assert.match(await enter(GUN, VOID_SUB), /solar subclass/);
  const before = lookups;
  assert.match(await enter(GUN, SOLAR_SUB, OTHER_GUN), /Energy and Power/);
  assert.equal(lookups, before + 1, 'known items are not asked about again');
});

test('settling: once, with ties, a frozen count and a won mark', async () => {
  await wipe();
  const { id } = await ok('POST', '/challenge', rules(), 1);
  const b = {};
  for (const n of [1, 2, 3, 4]) {
    b[n] = await post(n);
    await ok('POST', `/challenge/${id}/enter`, { build: b[n] }, n);
    await run('UPDATE challenge_entries SET created = ? WHERE user = ?', 1000 + n, String(n));
  }
  const vote = (build, who, o) => ok('POST', `/builds/${build}/vote`, o, who);
  // 1 is the owner with the most points. 2 and 3 tie on points, 3 has more upvotes. 4 has none.
  for (const n of [2, 3, 4, 7, 8]) {
    await vote(b[1], n, { v: 1, fun: true });
  }
  await vote(b[2], 7, { v: 1, fun: true });
  await vote(b[3], 7, { v: 1 });
  await vote(b[3], 8, { v: 1 });
  assert.equal((await ok('GET', '/challenge')).current.entries.length, 4);
  await finish(id);
  // The first thing to happen after the end is a late vote. It must not count.
  await vote(b[2], 8, { v: 1, fun: true });
  const many = await Promise.all(Array.from({ length: 8 }, () => ok('GET', '/challenge')));
  assert.equal(many[0].current, null);
  assert.equal(many[0].past.length, 1);
  assert.equal(many[0].past[0].winner.author.name, 'Guardian3');
  assert.deepEqual(
    (await results(id)).map((e) => [e.author.id, e.place, e.up, e.fun]),
    [
      ['3', 1, 2, 0],
      ['2', 2, 1, 1],
      ['1', null, 5, 5],
      ['4', null, 0, 0],
    ],
  );
  const won = await db.prepare("SELECT COUNT(*) AS n FROM notes WHERE kind = 'won'").first();
  assert.equal(won.n, 2, 'everyone who placed hears about it');
  assert.deepEqual((await ok('GET', `/builds/${b[3]}`)).wins, ['Gun week']);
  assert.deepEqual((await ok('GET', '/builds?author=2')).builds[0].wins, []);
  assert.equal((await ok('GET', '/users/3')).wins, 1);
  assert.equal((await call('POST', `/challenge/${id}/enter`, { build: b[4] }, 5)).status, 400);

  // Taking the winner out moves the next person up, and moves the notification
  const out = (user, on, why = 'Broke a rule') =>
    call('POST', `/challenge/${id}/out`, { user, on, why }, 1);
  assert.equal(
    (await call('POST', `/challenge/${id}/out`, { user: '3', on: true, why: 'x' }, 2)).status,
    403,
  );
  assert.equal((await out('3', true, '')).status, 400, 'needs a reason');
  assert.equal((await out('3', true)).status, 200);
  assert.equal((await ok('GET', '/challenge')).past[0].winner.author.id, '2');
  assert.equal((await notes(2)).find((n) => n.kind === 'won').n, 1);
  assert.ok(!(await notes(3)).some((n) => n.kind === 'won'));
  await out('3', false);
  assert.equal((await ok('GET', '/challenge')).past[0].winner.author.id, '3');
  await ok('POST', '/ban/3', {}, 1);
  assert.equal((await ok('GET', '/challenge')).past[0].winner.author.id, '2');
  await ok('DELETE', `/builds/${b[2]}`, undefined, 2);
  const past = (await ok('GET', '/challenge')).past[0];
  assert.deepEqual([past.winner, past.won], [null, true]);
  await ok('POST', '/ban/3', { on: false }, 1);
  s[3] = (await call('POST', '/auth', { token: 'user3' })).session;
});

test('no entries, and an entry nobody voted on', async () => {
  await wipe();
  let { id } = await ok('POST', '/challenge', rules(), 1);
  await finish(id);
  let r = await ok('GET', '/challenge');
  assert.deepEqual([r.past[0].won, r.past[0].winner, r.past[0].entries], [false, null, 0]);
  await wipe();
  ({ id } = await ok('POST', '/challenge', rules(), 1));
  await ok('POST', `/challenge/${id}/enter`, { build: await post(2) }, 2);
  await finish(id);
  r = await ok('GET', '/challenge');
  assert.deepEqual([r.past[0].won, r.past[0].entries], [false, 1]);
});

test('challenge news costs no rows per person and respects settings', async () => {
  const t = 1_000 * WEEK;
  const c = { id: 'c', title: 'C', starts: t, ends: t + WEEK, created: 0, settled: 0, won: 0 };
  const what = (now, o) => challengeNews([{ ...c, ...o }], now).map((e) => e.what);
  assert.deepEqual(what(t - 1), []);
  assert.deepEqual(what(t), ['start']);
  assert.deepEqual(what(t + 6 * 24 * HOUR - 1), ['start']);
  assert.deepEqual(what(t + 6 * 24 * HOUR), ['ending', 'start']);
  assert.deepEqual(what(t + WEEK), []);
  assert.deepEqual(what(t + WEEK, { settled: t + WEEK, won: 1 }), ['results']);
  assert.deepEqual(what(t + WEEK, { settled: t + WEEK, won: 0 }), []);
  await wipe();
  await ok('POST', '/challenge', rules(), 1);
  await run('UPDATE users SET created = 1');
  const n = (await notes(8)).filter((x) => x.kind === 'challenge');
  assert.ok(n.length >= 1);
  assert.equal(await unread(8), n.length);
  await ok('POST', '/notes/read', { ids: [], seen: n[0].at }, 8);
  assert.equal(await unread(8), 0);
  await ok('PUT', '/notes/settings', { off: ['challenge'] }, 9);
  assert.equal(await unread(9), 0);
});

test('featuring and the owner page', async () => {
  await wipe();
  const b = await post(2);
  assert.equal((await call('POST', `/feature/${b}`, { on: true }, 2)).status, 403);
  await ok('POST', `/feature/${b}`, { on: true }, 1);
  assert.equal((await notes(2))[0].kind, 'featured');
  assert.equal((await ok('GET', '/hub')).featured[0].id, b);
  assert.equal((await ok('GET', `/builds/${b}`)).featured, true);
  await ok('POST', `/feature/${b}`, { on: false }, 1);
  assert.equal(await unread(2), 0);
  assert.equal((await call('GET', '/owner', undefined, 2)).status, 403);
  await ok('POST', `/builds/${b}/comments`, { text: 'hey' }, 3);
  const o = await ok('GET', '/owner', undefined, 1);
  assert.equal(o.counts.builds, 1);
  assert.equal(o.comments[0].text, 'hey');
  // Erasing yourself takes every trace along
  const { id } = await ok('POST', '/challenge', rules(), 1);
  await ok('POST', `/challenge/${id}/enter`, { build: b }, 2);
  await ok('DELETE', '/me', undefined, 2);
  for (const t of ['notes', 'note_state', 'challenge_entries']) {
    assert.equal(
      (await db.prepare(`SELECT COUNT(*) AS n FROM ${t} WHERE user = '2'`).first()).n,
      0,
      t,
    );
  }
});
