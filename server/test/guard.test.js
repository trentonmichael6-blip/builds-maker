import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { call, db, GUN, mf, ok, plan, post, run } from './world.js';

// 1 owns the site, 2 and 3 are two ordinary people
const young = (who) => run('UPDATE users SET created = ? WHERE id = ?', Date.now(), String(who));
const build = (o = {}) => ({
  title: 'A build',
  mode: 'PvP',
  classType: 1,
  summary: 'x',
  howTo: 'y',
  loadout: { equipped: [{ hash: GUN }] },
  ...o,
});
beforeEach(async () => {
  for (const t of ['comments', 'reports', 'setups', 'ideas']) {
    await run(`DELETE FROM ${t}`);
  }
  await run('UPDATE users SET created = 1, banned = 0');
});

test('one person can never change what is someone else’s', async () => {
  const mine = await post(2);
  const comment = (await ok('POST', `/builds/${mine}/comments`, { text: 'Mine' }, 2)).id;
  const idea = (await ok('POST', '/ideas', { title: 'My own idea' }, 2)).id;
  await run(
    `INSERT INTO setups (id, author, platform, input, aim, body, search, created, updated)
     VALUES ('setup', '2', 'pc', 'mnk', 'wrist', '{}', '', 1, 1)`,
  );
  for (const [method, path, body] of [
    ['PUT', `/builds/${mine}`, build()],
    ['DELETE', `/builds/${mine}`],
    ['PATCH', `/builds/${mine}`, { hidden: true }],
    ['DELETE', `/comments/${comment}`],
    ['PATCH', `/comments/${comment}`, { hidden: true }],
    ['DELETE', `/ideas/${idea}`],
    ['PATCH', `/ideas/${idea}`, { status: 'picked' }],
    ['DELETE', '/setups/setup'],
    ['PATCH', '/setups/setup', { hidden: true }],
    ['DELETE', `/versions/${mine}/1.0`],
  ]) {
    const other = await call(method, path, body, 3);
    assert.ok([403, 404].includes(other.status), `${method} ${path} as 3: ${other.status}`);
    assert.equal((await call(method, path, body)).status, 401, `${method} ${path} signed out`);
  }
  assert.equal((await ok('GET', `/builds/${mine}`)).title, 'Build by 2');
  assert.equal((await ok('GET', `/builds/${mine}/comments`)).comments[0].text, 'Mine');
  // An author can't be typed in either
  const { id } = await ok('POST', '/builds', build({ author: '2', id: mine }), 3);
  assert.notEqual(id, mine);
  assert.equal((await ok('GET', `/builds/${id}`)).author.id, '3');
});

test('only the owner can do what the owner does', async () => {
  const id = await post(2);
  const week = await plan();
  for (const [method, path, body] of [
    ['GET', '/reports'],
    ['POST', '/ban/3', { banned: true }],
    ['POST', '/creators/2', { on: true }],
    ['POST', `/feature/${id}`, { on: true }],
    ['GET', '/owner'],
    ['GET', '/bugs'],
    ['PUT', '/wheel', { exotics: [] }],
    ['PUT', `/tested/${week}`, { score: 9 }],
    ['POST', '/challenge', { title: 'x' }],
    ['PUT', `/challenge/${week}`, { title: 'x' }],
    ['DELETE', `/challenge/${week}`],
    ['POST', `/challenge/${week}/out`, { user: '2', on: true, why: 'x' }],
    ['PUT', '/videos/links', { links: [] }],
    ['PUT', '/links/x', { url: 'https://youtube.com' }],
    ['DELETE', '/links/x'],
    ['PATCH', `/builds/${id}`, { hidden: true }],
  ]) {
    const status = (await call(method, path, body, 2)).status;
    assert.equal(status, 403, `${method} ${path} as 2`);
    const out = (await call(method, path, body)).status;
    assert.ok([401, 403, 404].includes(out), `${method} ${path} signed out: ${out}`);
  }
});

test('signing out ends the session on the server, and old ones run out', async () => {
  const auth = async () => (await call('POST', '/auth', { token: 'user5' })).session;
  const me = async (key, method = 'GET', path = '/me') =>
    (
      await mf.dispatchFetch(`https://api.test${path}`, {
        method,
        headers: { Authorization: `Bearer ${key}` },
      })
    ).status;
  const [one, two] = [await auth(), await auth()];
  assert.equal(await me(one), 200);
  assert.equal(await me(one, 'DELETE', '/auth'), 200);
  assert.equal(await me(one), 401);
  assert.equal(await me(two), 200, 'other devices stay signed in');
  await run("UPDATE sessions SET expires = 1 WHERE user = '5'");
  assert.equal(await me(two), 401);
  const all = [];
  for (let i = 0; i < 12; i++) {
    all.push(await auth());
  }
  assert.equal(await me(all[1]), 401, 'ten devices at most');
  assert.equal(await me(all[2]), 200);
  assert.equal(await me(all[11]), 200);
});

test('comments: links, repeats, the hidden box and new accounts', async () => {
  const id = await post(2);
  const say = async (text, who = 3, o = {}) =>
    (await call('POST', `/builds/${id}/comments`, { text, ...o }, who)).status;
  assert.equal(await say('Great build.'), 200);
  assert.equal(await say('great build. '), 409);
  assert.equal(await say('Great build.', 4), 200);
  const other = await post(4);
  const there = (text) => call('POST', `/builds/${other}/comments`, { text }, 3);
  assert.equal((await there('Great build.')).status, 200, 'short words are fine somewhere else');
  const long = 'Buy your guns from me, the best guns in the whole game';
  assert.equal(await say(long), 200);
  assert.equal((await there(long)).status, 409);
  assert.equal(await say('http://a.com'), 400);
  assert.equal(await say('Look: https://a.com and b.net'), 200);
  assert.equal(await say('a.com b.com www.c.com'), 400);
  assert.equal(await say('Fine', 3, { website: 'x' }), 400);
  await young(6);
  assert.equal(await say('Works.me too, 1.5x faster', 6), 200);
  assert.equal(await say('The roll on light.gg is better', 6), 200);
  assert.equal(await say('see light.gg.spam.com', 6), 400);
  assert.equal(await say('cheap stuff at spam.xyz', 6), 400);
  await run(
    `WITH RECURSIVE x(n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM x WHERE n < 15)
     INSERT INTO comments (id, build, author, text, created) SELECT 'c' || n, ?, '6', 't' || n, ? FROM x`,
    id,
    Date.now() - 3_600_000,
  );
  assert.equal(await say('One more', 6), 429);
});

test('builds: repeats, links, the hidden box and new accounts', async () => {
  const send = async (o, who) => (await call('POST', '/builds', build(o), who)).status;
  assert.equal(await send({}, 7), 200);
  assert.equal(await send({}, 7), 409);
  assert.equal(await send({ howTo: 'a.com '.repeat(6) }, 7), 400);
  assert.equal(await send({ title: 'B', website: 'x' }, 7), 400);
  await young(8);
  assert.equal(await send({ howTo: 'see spam.com' }, 8), 400);
  assert.equal(await send({ gear: ['spam.com'] }, 8), 400);
  const setup = { platform: 'PC', input: 'Controller', notes: 'https://spam.com' };
  assert.equal((await call('PUT', '/setups', setup, 8)).status, 400);
  const idea = { title: 'Look at this', text: 'https://spam.com' };
  assert.equal((await call('POST', '/ideas', idea, 8)).status, 400);
  assert.equal(await send({ title: '1' }, 8), 200);
  const { id } = await ok('POST', '/builds', build({ title: '2' }), 8);
  assert.equal(await send({ title: '3' }, 8), 429);
  // No way around it by editing
  assert.equal(
    (await call('PUT', `/builds/${id}`, build({ version: '2', changes: 'spam.com' }), 8)).status,
    400,
  );
});

test('new accounts can report, but not hide a build with it', async () => {
  const id = await post(2);
  const report = (who) => call('POST', '/reports', { kind: 'build', target: id, reason: 'x' }, who);
  for (const who of [9, 10, 11]) {
    await young(who);
    assert.equal((await report(who)).status, 200);
  }
  assert.equal((await call('GET', `/builds/${id}`)).status, 200);
  assert.equal((await ok('GET', '/reports', undefined, 1)).reports.length, 3);
  for (const who of [12, 13, 14]) {
    await report(who);
  }
  assert.equal((await call('GET', `/builds/${id}`)).status, 404);
});

test('everything that changes something has a limit per minute', async () => {
  const id = await post(2);
  const got = [];
  for (let i = 0; i < 62; i++) {
    got.push((await call('POST', `/builds/${id}/vote`, { v: i % 2 }, 14)).status);
  }
  assert.equal(got[40], 200);
  assert.equal(got.at(-1), 429);
  assert.equal(
    (await call('GET', `/builds/${id}`, undefined, 14)).status,
    200,
    'looking still works',
  );
});

test('typed code stays text, and answers carry the safety headers', async () => {
  const nasty = `'); DROP TABLE users; -- <script>alert(1)</script>`;
  const { id } = await ok('POST', '/builds', build({ title: nasty, howTo: nasty }), 4);
  assert.equal((await ok('GET', `/builds/${id}`)).title, nasty);
  await ok('GET', `/builds?q=${encodeURIComponent(nasty)}&sort=${encodeURIComponent(nasty)}`);
  const page = await mf.dispatchFetch(`https://api.test/b/${id}`);
  assert.ok(!(await page.text()).includes('<script>alert'));
  const api = await mf.dispatchFetch('https://api.test/builds', {
    headers: { Origin: 'https://evil.test' },
  });
  assert.notEqual(api.headers.get('access-control-allow-origin'), 'https://evil.test');
  assert.notEqual(api.headers.get('access-control-allow-origin'), '*');
  for (const r of [page, api]) {
    assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(r.headers.get('x-frame-options'), 'DENY');
    assert.match(r.headers.get('content-security-policy'), /frame-ancestors 'none'/);
    assert.ok(r.headers.get('referrer-policy'));
  }
});

test('sending many at the same moment does not get around the limits', async () => {
  const many = await Promise.all(
    Array.from({ length: 9 }, (_, n) => call('POST', '/builds', build({ title: `B${n}` }), 9)),
  );
  assert.equal(many.filter((r) => r.status === 200).length, 5);
  const id = await post(2);
  const twice = await Promise.all(
    [1, 2, 3].map(() => call('POST', `/builds/${id}/comments`, { text: 'Same' }, 10)),
  );
  assert.deepEqual(twice.map((r) => r.status).sort(), [200, 409, 409]);
  // Every saved build has its author's vote, and a refused one leaves nothing behind
  const { n } = await db
    .prepare('SELECT COUNT(*) AS n FROM votes WHERE build NOT IN (SELECT id FROM builds)')
    .first();
  assert.equal(n, 0);
});

test('reports: banned people do not count, and they go away with a comment', async () => {
  const id = await post(2);
  const report = (who, o = { kind: 'build', target: id }) =>
    ok('POST', '/reports', { ...o, reason: 'x' }, who);
  await report(3);
  await report(4);
  await run("UPDATE users SET banned = 1 WHERE id IN ('3', '4')");
  await report(5);
  assert.equal((await call('GET', `/builds/${id}`)).status, 200);
  await run('DELETE FROM reports');
  const c = (await ok('POST', `/builds/${id}/comments`, { text: 'Rude' }, 6)).id;
  await report(7, { kind: 'comment', target: c });
  await ok('PATCH', `/comments/${c}`, { hidden: true }, 1);
  assert.equal((await call('POST', `/comments/${c}/vote`, { v: 1 }, 7)).status, 404);
  assert.equal((await ok('GET', `/builds/${id}/comments`)).comments[0].hidden, false);
  await ok('PATCH', `/comments/${c}`, { hidden: false }, 1);
  await report(7, { kind: 'comment', target: c });
  await ok('DELETE', `/comments/${c}`, undefined, 6);
  assert.equal((await ok('GET', '/reports', undefined, 1)).reports.length, 0);
});

test('the search list has nothing hidden, and mistakes say which box they are in', async () => {
  const shown = await post(2, 'Shown one');
  const hidden = await post(3, 'Hidden one');
  await run('UPDATE builds SET hidden = 1 WHERE id = ?', hidden);
  await post(4, 'By a banned one');
  await run("UPDATE users SET banned = 1 WHERE id = '4'");
  const list = await ok('GET', '/search');
  assert.deepEqual(
    list.builds.map((b) => b.id),
    [shown],
  );
  assert.deepEqual(
    list.people.map((p) => [p.id, p.builds]),
    [['2', 1]],
  );
  assert.deepEqual(Object.keys(list.builds[0]).sort(), [
    'by',
    'id',
    'kind',
    'title',
    'version',
    'words',
  ]);
  for (const [path, body, field] of [
    ['/builds', build({ title: '' }), 'title'],
    ['/builds', build({ howTo: ' ' }), 'howTo'],
    ['/builds', build({ summary: 'x'.repeat(300) }), 'summary'],
    [`/builds/${shown}/comments`, { text: '' }, 'text'],
    ['/ideas', { title: '' }, 'title'],
    ['/reports', { kind: 'build', target: shown, reason: '' }, 'reason'],
  ]) {
    const r = await call('POST', path, body, 7);
    assert.equal(r.status, 400, path);
    assert.equal(r.field, field, path);
  }
  const setup = { platform: 'PC', input: 'Controller', fov: 500 };
  assert.equal((await call('PUT', '/setups', setup, 7)).field, 'fov');
});
