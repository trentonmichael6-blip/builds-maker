/** Bug reports: anyone can send one, nothing personal is kept, and only the owner reads them. */
import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { bugs, cleanPage, cleanText } from '../src/bugs.js';
import { call, db, ok, run } from './world.js';

const DEVICE = 'Chrome 131, Windows, 1920x1080, no touch';
const good = { page: '/builds', device: DEVICE, site: '0.6.0', message: 'The page is blank' };
class Fail extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
/** Straight to the feature, since every request in a test comes from the same address. */
let from = 0;
const send = async (body, { ip = `ip${from++}`, now = Date.now() } = {}) => {
  const ctx = {
    db,
    now,
    q: (sql, ...args) => db.prepare(sql).bind(...args),
    body: async () => body,
    id: () => `id${from++}`,
    text: (v = '', max, name, required) => {
      if (typeof v !== 'string' || v.length > max || (required && !v.trim())) {
        throw new Fail(400, name);
      }
      return v.trim();
    },
    fail: (status, message) => {
      throw new Fail(status, message);
    },
  };
  return bugs(ctx, undefined, 'POST', ip).then(
    () => 200,
    (e) => e.status ?? 500,
  );
};
const all = async () => (await ok('GET', '/bugs', undefined, 1)).bugs;
const fill = (n, at = 1) =>
  run(
    `WITH RECURSIVE x(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM x WHERE i < ?1)
     INSERT INTO bugs SELECT 'f' || i, '/', 'd', '1', 'm' || i, ?2 + i FROM x`,
    n,
    at,
  );
beforeEach(() => run('DELETE FROM bugs'));

test('personal details are taken out', () => {
  for (const [typed, saved] of [
    ['Write to me.now+x@mail.example.com please', 'Write to [email] please'],
    ['Call +1 (555) 010-9999 now', 'Call [number] now'],
    ['Account 4611686018000000001 broke', 'Account [number] broke'],
    ['I am Some_One#1234.', 'I am [name].'],
    ['token: abc', 'token: [removed]'],
    ['key eyJhbGciOiJIUzI1NiJ9abc.eyJzdWIiOiIx.x9 end', 'key [code] end'],
    ['from 192.168.10.12 ok', 'from [address] ok'],
    ['at https://site.test/x/123456/d2/today?code=1#a ok', 'at https://site.test/x/today ok'],
    ['٠١٢٣٤٥٦٧٨٩', '[number]'],
    ['1920x1080, 0.6.0, 12 of 100, 3:45', '1920x1080, 0.6.0, 12 of 100, 3:45'],
    ['error #404', 'error #404'],
    ['الصفحة فارغة 🔥', 'الصفحة فارغة 🔥'],
  ]) {
    assert.equal(cleanText(typed), saved);
  }
  for (const [typed, saved] of [
    ['/4611686018000000001/d2/inventory?x=1#y', '/inventory'],
    ['/4611686018000000001/d2', '/'],
    ['https://site.test/461168601/d2/builds/abcdef0123456789', '/builds/abcdef0123456789'],
    ['/guns/1234567890', '/guns/1234567890'],
    ['/creators/12345678', '/creators'],
    ['/overlay/abcdef0123456789abcdef', '/overlay'],
    ['/ep12', '/ep12'],
    ['The builds page', 'The builds page'],
    ['me@mail.example', '[email]'],
    ['', ''],
    ['?code=5', '/'],
  ]) {
    assert.equal(cleanPage(typed), saved);
  }
  const slow = Date.now();
  for (const c of ['a', '1', '@', '.', '1 ', '-', '#', 'a1-']) {
    cleanText(c.repeat(1000).slice(0, 1000));
  }
  assert.ok(Date.now() - slow < 200);
});

test('sending, reading and clearing', async () => {
  await ok('POST', '/bugs', { ...good, page: '/99999/d2/builds?q=me', name: 'Someone' });
  await ok('POST', '/bugs', { ...good }); // the same again
  const [b, ...rest] = await all();
  assert.equal(rest.length, 0);
  assert.deepEqual(Object.keys(b).sort(), ['created', 'device', 'id', 'message', 'page', 'site']);
  assert.deepEqual(
    [b.page, b.device, b.site, b.message],
    ['/builds', DEVICE, '0.6.0', 'The page is blank'],
  );
  for (const who of [undefined, 2]) {
    const status = who ? 403 : 401;
    assert.equal((await call('GET', '/bugs', undefined, who)).status, status);
    assert.equal((await call('DELETE', `/bugs/${b.id}`, undefined, who)).status, status);
  }
  await ok('DELETE', `/bugs/${b.id}`, undefined, 1);
  assert.deepEqual(await all(), []);
});

test('odd reports', async () => {
  assert.equal(await send({ ...good, website: 'spam' }), 200);
  assert.deepEqual(await all(), []);
  for (const o of [{ message: '' }, { message: 5 }, { message: 'x'.repeat(1001) }, { page: {} }]) {
    assert.equal(await send({ ...good, ...o }), 400, JSON.stringify(o));
  }
  assert.equal(await send([]), 400);
  assert.equal((await call('POST', '/bugs', [])).status, 400);
  assert.equal(await send({ ...good, device: ['x'], site: { a: 1 }, message: '<b>x</b>' }), 200);
  assert.equal(
    await send({ message: 'No page', device: 'Mozilla/5.0 (X11; Linux) AppleWebKit' }),
    200,
  );
  const rows = await all();
  assert.deepEqual(rows.map((b) => [b.page, b.device, b.site, b.message]).sort(), [
    ['', 'Unknown device', '', 'No page'],
    ['/builds', 'Unknown device', '', '<b>x</b>'],
  ]);
});

test('limits: a minute, a day, and how many are kept', async () => {
  const now = Date.now();
  for (let i = 1; i <= 6; i++) {
    const status = await send({ ...good, message: `Try ${i}` }, { ip: 'same', now });
    assert.equal(status, i < 6 ? 200 : 429);
  }
  assert.equal(await send({ ...good, message: 'Later' }, { ip: 'same', now: now + 61_000 }), 200);
  await run('DELETE FROM bugs');
  await fill(200, now - 1000);
  assert.equal(await send({ ...good, message: 'One more' }), 429);
  assert.equal((await all()).length, 200);
  // A day later. The oldest make room.
  await run('DELETE FROM bugs');
  await fill(500);
  assert.equal(await send({ ...good, message: 'Newest' }), 200);
  const rows = await all();
  assert.equal(rows.length, 500);
  assert.equal(rows[0].message, 'Newest');
  assert.ok(!rows.some((b) => b.message === 'm1'));
});
