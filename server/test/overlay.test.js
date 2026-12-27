/** The overlay: what it takes, who can read it, and who can't. */
import { Miniflare } from 'miniflare';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import { after, before, beforeEach, test } from 'node:test';

let mf, bungie, db;
let down = false;
let asked = 0;
const s = {};

async function call(method, path, body, who) {
  const r = await mf.dispatchFetch(`https://api.test${path}`, {
    method,
    headers: {
      'CF-Connecting-IP': crypto.randomUUID(),
      ...(who ? { Authorization: `Bearer ${s[who]}` } : {}),
    },
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  });
  return { status: r.status, ...(await r.json()) };
}
const signIn = async (who) => {
  s[who] = (await call('POST', '/auth', { token: who })).session;
};
/** Person a owns the account 9000000001, b owns 9000000002 */
const account = (n = 1) => ({ type: 3, id: `900000000${n}`, characters: ['2305843009000000001'] });
const start = Date.now() - 600_000;
const session = (o) => ({ name: 'Daybreak', version: '4.2', start, out: [], ...o });
const on = (who = 'a', o = {}) =>
  call('PUT', '/overlay', { on: true, account: account(who === 'a' ? 1 : 2), ...o }, who);

before(async () => {
  bungie = http
    .createServer((q, r) => {
      const user = /GetMembershipsById\/(\d+)\//.exec(q.url)?.[1];
      const who = /Bearer (\w)/.exec(q.headers.authorization ?? '')?.[1];
      if (user) {
        asked++;
        r.end(
          down
            ? '<html>Down</html>'
            : JSON.stringify({
                ErrorCode: 1,
                Response: { destinyMemberships: [{ membershipId: `900000000${user}` }] },
              }),
        );
        return;
      }
      const id = who === 'a' ? '1' : '2';
      r.end(
        JSON.stringify({
          ErrorCode: 1,
          Response: { bungieNetUser: { membershipId: id, uniqueName: `Guardian${id}` } },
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
      WEB_API_KEY: 'x',
      ADMIN_ID: '1',
      SITE_ORIGIN: 'https://site.test',
      BUNGIE_ORIGIN: `http://127.0.0.1:${bungie.address().port}`,
    },
  });
  db = await mf.getD1Database('DB');
  for (const sql of fs.readFileSync('schema.sql', 'utf8').split(';')) {
    if (sql.trim()) {
      await db.prepare(sql).run();
    }
  }
});
beforeEach(async () => {
  down = false;
  for (const t of ['overlays', 'players', 'users', 'sessions']) {
    await db.prepare(`DELETE FROM ${t}`).run();
  }
  await signIn('a');
  await signIn('b');
});
after(async () => {
  await mf.dispose();
  bungie.close();
});

test('turning it on, reading it signed out, changing the link and turning it off', async () => {
  assert.equal((await call('GET', '/overlay')).status, 401);
  assert.equal((await call('GET', '/overlay', undefined, 'a')).on, false);
  assert.equal((await call('PUT', '/overlay', { session: session() }, 'a')).status, 404);

  const mine = await on('a', { session: session() });
  assert.equal(mine.on, true);
  assert.match(mine.key, /^[\w-]{32}$/);
  const seen = await call('GET', `/overlay/${mine.key}`);
  assert.equal(seen.status, 200);
  assert.equal(seen.session.name, 'Daybreak');
  assert.equal(seen.account.id, '9000000001');
  assert.ok(Math.abs(seen.now - Date.now()) < 5000);
  // Nothing about the Bungie.net sign-in, and no key
  assert.deepEqual(Object.keys(seen).sort(), [
    'account',
    'at',
    'kinds',
    'look',
    'now',
    'session',
    'status',
    'updated',
  ]);

  // Turning it on again from another device keeps the link
  assert.equal((await on('a')).key, mine.key);
  const fresh = await call('POST', '/overlay/new-key', undefined, 'a');
  assert.notEqual(fresh.key, mine.key);
  assert.equal(fresh.data.session.name, 'Daybreak');
  assert.equal((await call('GET', `/overlay/${mine.key}`)).status, 404);
  assert.equal((await call('GET', `/overlay/${fresh.key}`)).status, 200);

  assert.equal((await call('DELETE', '/overlay', undefined, 'a')).on, false);
  assert.equal((await call('GET', `/overlay/${fresh.key}`)).status, 404);
  assert.equal((await call('POST', '/overlay/new-key', undefined, 'a')).on, false);
});

test('one person can not touch or point at another', async () => {
  const a = await on('a', { session: session() });
  const b = await on('b', { session: session({ name: 'Other' }) });
  assert.notEqual(a.key, b.key);
  await call('DELETE', '/overlay', undefined, 'b');
  assert.equal((await call('GET', `/overlay/${a.key}`)).session.name, 'Daybreak');
  assert.equal((await on('b', { account: account(1) })).status, 403);
  assert.equal((await call('PUT', '/overlay', { account: account(2) }, 'a')).status, 403);
  assert.equal((await call('GET', `/overlay/${a.key}`)).account.id, '9000000001');
  // The key opens one thing and changes nothing
  for (const m of ['PUT', 'POST', 'DELETE']) {
    assert.equal((await call(m, `/overlay/${a.key}`, {}, 'b')).status, 404);
  }
});

test('asks Bungie.net about the account once, and says so when it is down', async () => {
  down = true;
  assert.equal((await on('a')).status, 502);
  down = false;
  asked = 0;
  await on('a');
  await on('a', { session: session() });
  await call('PUT', '/overlay', { session: session({ end: Date.now() }) }, 'a');
  assert.equal(asked, 1);
  // A linked account added after the list was saved
  await db.prepare("UPDATE players SET ids = '[\"5\"]' WHERE user = '2'").run();
  await db
    .prepare("INSERT OR REPLACE INTO players VALUES ('2', '[\"5\"]', ?)")
    .bind(Date.now())
    .run();
  assert.equal((await on('b')).status, 200);
});

test('the button pressed last wins, whatever order they arrive in', async () => {
  const now = Date.now();
  await on('a', { session: session({ name: 'New' }), at: now - 1000 });
  const late = await call(
    'PUT',
    '/overlay',
    { session: session({ name: 'Old' }), at: now - 5000 },
    'a',
  );
  assert.equal(late.data.session.name, 'New');
  // A clock that runs ahead can't lock the other devices out
  await call('PUT', '/overlay', { session: session({ name: 'Ahead' }), at: now + 9e9 }, 'a');
  const r = await call('PUT', '/overlay', { session: null, at: Date.now() + 5 }, 'a');
  assert.equal(r.data.session, null);
});

test('options', async () => {
  const look = { size: 's', layout: 'box', side: 'right', idle: 'hide', hide: ['delay', 'delay'] };
  const r = await on('a', { look, kinds: 'pvp' });
  assert.deepEqual(r.data.look, { ...look, hide: ['delay'] });
  assert.equal(r.data.kinds, 'pvp');
  for (const bad of [
    { look: { size: 'xl' } },
    { look: { hide: 'delay' } },
    { look: { hide: [{}] } },
    { look: [] },
    { look: null },
    { look: 5 },
    { kinds: 'raid' },
    { kinds: ['pvp'] },
    { kinds: null },
  ]) {
    assert.equal((await call('PUT', '/overlay', bad, 'a')).status, 400, JSON.stringify(bad));
  }
});

test('takes odd names and turns down anything unreadable', async () => {
  const key = (await on('a')).key;
  for (const name of ['🔥'.repeat(30), 'لا إله', '<b>x</b>', "'; DROP TABLE overlays; --"]) {
    assert.equal((await call('PUT', '/overlay', { session: session({ name }) }, 'a')).status, 200);
    assert.equal((await call('GET', `/overlay/${key}`)).session.name, name);
  }
  const before = await call('GET', `/overlay/${key}`);
  const bad = [
    { session: 5 },
    { session: [] },
    { session: 'x' },
    { session: {} },
    { session: session({ name: '' }) },
    { session: session({ name: 5 }) },
    { session: session({ name: 'x'.repeat(61) }) },
    { session: session({ version: 'x'.repeat(11) }) },
    { session: session({ version: {} }) },
    { session: session({ start: 'now' }) },
    { session: session({ start: 1.5 }) },
    { session: session({ start: Date.now() + 9e8 }) },
    { session: session({ end: start - 1 }) },
    { session: session({ end: null }) },
    { session: session({ out: {} }) },
    { session: session({ out: ['1; x'] }) },
    { session: session({ out: [12345678] }) },
    { session: session({ out: Array(201).fill('12345678') }) },
    { session: session({ build: '../x' }) },
    { session: session({ build: {} }) },
    { account: null },
    { account: { ...account(), type: '3' } },
    { account: { ...account(), id: 9000000001 } },
    { account: { ...account(), characters: [] } },
    { account: { ...account(), characters: ['x'] } },
    { account: { ...account(), characters: Array(6).fill('2305843009000000001') } },
  ];
  for (const b of bad) {
    assert.equal(
      (await call('PUT', '/overlay', b, 'a')).status,
      400,
      JSON.stringify(b).slice(0, 80),
    );
  }
  for (const b of ['null', '5', '"x"', '{', '<html>']) {
    assert.equal((await call('PUT', '/overlay', b, 'a')).status, 400, b);
  }
  assert.ok((await call('PUT', '/overlay', '[]', 'a')).status < 500);
  assert.ok((await on('b', { account: undefined })).status === 400);
  const { now: _a, ...x } = before;
  const { now: _b, ...y } = await call('GET', `/overlay/${key}`);
  assert.deepEqual(x, y);
});

test('wrong keys and paths', async () => {
  for (const k of ['x', 'a'.repeat(32), 'a'.repeat(500), '%27%20OR%201', 'now/x', 'new-key/x']) {
    assert.equal((await call('GET', `/overlay/${k}`)).status, 404, k);
  }
  assert.ok((await call('GET', '/overlay/now')).now);
  assert.equal((await call('POST', '/overlay', {}, 'a')).status, 404);
  assert.equal((await call('GET', '/overlay/new-key', undefined, 'a')).status, 404);
});

test('a ban or erasing everything takes the overlay away', async () => {
  const b = await on('b', { session: session() });
  await db.prepare("UPDATE users SET banned = 1 WHERE id = '2'").run();
  assert.equal((await call('GET', `/overlay/${b.key}`)).status, 404);
  assert.equal((await on('b')).status, 403);
  await db.prepare("UPDATE users SET banned = 0 WHERE id = '2'").run();
  assert.equal((await call('POST', '/ban/2', {}, 'a')).status, 200);
  assert.equal((await call('GET', `/overlay/${b.key}`)).status, 404);

  const a = await on('a');
  assert.equal((await call('DELETE', '/me', undefined, 'a')).status, 200);
  assert.equal((await call('GET', `/overlay/${a.key}`)).status, 404);
});
