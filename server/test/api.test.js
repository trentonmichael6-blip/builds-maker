import { Miniflare } from 'miniflare';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import { after, before, test } from 'node:test';
import { best, hot } from '../src/rank.js';

let mf, bungie, db;
const SITE = 'https://site.test';
const s = {};

async function call(method, path, body, who) {
  const r = await mf.dispatchFetch(`https://api.test${path}`, {
    method,
    headers: { Origin: SITE, ...(who ? { Authorization: `Bearer ${s[who]}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return {
    status: r.status,
    cors: r.headers.get('access-control-allow-origin'),
    ...(await r.json()),
  };
}
const build = (o = {}) => ({
  title: 'Test build',
  mode: 'PvP',
  classType: 1,
  tags: ['Solo', '<b>'],
  summary: 'Short',
  howTo: 'Shoot',
  itemNames: 'Bygones 100%',
  loadout: {
    equipped: [{ hash: 767170345, id: '6917530212615578299', socketOverrides: { 1: 5 } }],
    mods: [1],
  },
  ...o,
});

before(async () => {
  bungie = http
    .createServer((q, r) => {
      const n = /Bearer user(\d+)/.exec(q.headers.authorization ?? '')?.[1];
      r.setHeader('content-type', 'application/json');
      r.end(
        JSON.stringify(
          n && q.headers['x-api-key'] === 'KEY'
            ? {
                ErrorCode: 1,
                Response: { bungieNetUser: { membershipId: n, uniqueName: `Guardian${n}` } },
              }
            : { ErrorCode: 99 },
        ),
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
      SITE_ORIGIN: SITE,
      BUNGIE_ORIGIN: `http://127.0.0.1:${bungie.address().port}`,
    },
  });
  db = await mf.getD1Database('DB');
  for (const sql of fs
    .readFileSync('schema.sql', 'utf8')
    .split(';')
    .map((x) => x.trim())
    .filter(Boolean)) {
    await db.prepare(sql).run();
  }
  for (const n of [1, 2, 3, 4, 5]) {
    s[n] = (await call('POST', '/auth', { token: `user${n}` })).session;
  }
});
after(async () => {
  await mf.dispose();
  bungie.close();
});

test('ranking', () => {
  assert.ok(best(40, 2) > best(1, 0));
  assert.equal(best(0, 0), 0);
  assert.ok(hot(10, 0, 0) > hot(1, 0, 0));
  assert.ok(hot(1, 0, 2 * 86_400_000) > hot(10, 0, 0), 'a new build can pass an old one');
});

test('sign-in needs a real Bungie account, and only the site gets CORS', async () => {
  assert.equal((await call('POST', '/auth', { token: 'fake' })).status, 401);
  assert.equal((await call('POST', '/builds', build())).status, 401);
  assert.equal((await call('GET', '/builds')).cors, SITE);
  const r = await mf.dispatchFetch('https://api.test/builds', {
    headers: { Origin: 'https://evil.test' },
  });
  assert.equal(r.headers.get('access-control-allow-origin'), null);
  await r.text();
  const row = await db.prepare('SELECT hash FROM sessions LIMIT 1').first();
  assert.ok(!Object.values(s).includes(row.hash), 'sessions are stored hashed');
});

test('publish, search, vote, comment', async () => {
  const { id } = await call('POST', '/builds', build(), 2);
  const got = await call('GET', `/builds/${id}`, undefined, 3);
  assert.equal(got.author.name, 'Guardian2');
  assert.equal(got.loadout.equipped[0].id, undefined, 'instance IDs are dropped');
  assert.deepEqual(got.tags, ['Solo']);
  assert.deepEqual([got.up, got.myVote], [1, 0]);
  let v = await call('POST', `/builds/${id}/vote`, { v: 1 }, 3);
  assert.deepEqual([v.up, v.down], [2, 0]);
  v = await call('POST', `/builds/${id}/vote`, { v: 1 }, 3);
  assert.equal(v.up, 2, 'voting twice counts once');
  v = await call('POST', `/builds/${id}/vote`, { v: -1 }, 3);
  assert.deepEqual([v.up, v.down], [1, 1]);
  v = await call('POST', `/builds/${id}/vote`, { fun: true }, 3);
  assert.deepEqual([v.down, v.fun, v.myVote], [1, 1, -1], 'fun keeps the vote');
  assert.equal((await call('POST', `/builds/${id}/vote`, { v: 9 }, 3)).status, 400);
  assert.equal((await call('GET', '/builds?q=bygones+100%25')).builds.length, 1);
  assert.equal((await call('GET', '/builds?q=%25zzz')).builds.length, 0);
  assert.equal((await call('GET', '/builds?mode=PvE')).builds.length, 0);
  for (const x of ['popular', 'best', 'fun', 'new', "x'; DROP TABLE builds"]) {
    assert.equal((await call('GET', `/builds?sort=${encodeURIComponent(x)}`)).builds.length, 1);
  }
  const c = await call('POST', `/builds/${id}/comments`, { text: '<script>hi</script>' }, 3);
  const reply = await call('POST', `/builds/${id}/comments`, { text: 'reply', parent: c.id }, 2);
  await call('POST', `/builds/${id}/comments`, { text: 'reply to reply', parent: reply.id }, 3);
  let list = (await call('GET', `/builds/${id}/comments`)).comments;
  assert.equal(list.length, 3);
  assert.equal(list[2].parent, c.id);
  assert.equal((await call('POST', `/comments/${c.id}/vote`, { v: 1 }, 2)).up, 1);
  assert.equal((await call('DELETE', `/comments/${c.id}`, undefined, 2)).status, 403);
  assert.equal((await call('DELETE', `/comments/${c.id}`, undefined, 3)).ok, true);
  list = (await call('GET', `/builds/${id}/comments`)).comments;
  assert.deepEqual([list[0].gone, list[0].text, list[0].author], [true, '', null]);
  assert.equal((await call('GET', `/builds/${id}`)).comments, 2);
});

test('only the author edits, bad input is refused', async () => {
  const { id } = await call('POST', '/builds', build({ title: 'Mine' }), 4);
  assert.equal((await call('PUT', `/builds/${id}`, build(), 3)).status, 403);
  assert.equal(
    (await call('PUT', `/builds/${id}`, build(), 1)).status,
    403,
    'even the owner of the site',
  );
  assert.equal(
    (await call('PUT', `/builds/${id}`, build({ title: 'New', version: '1.1' }), 4)).id,
    id,
  );
  assert.equal((await call('GET', `/builds/${id}`)).version, '1.1');
  assert.equal((await call('DELETE', `/builds/${id}`, undefined, 3)).status, 403);
  assert.equal((await call('POST', '/builds', build({ title: ' ' }), 4)).status, 400);
  assert.equal(
    (await call('POST', '/builds', build({ video: 'javascript:alert(1)' }), 4)).status,
    400,
  );
  assert.equal(
    (await call('POST', '/builds', build({ loadout: { equipped: [] } }), 4)).status,
    400,
  );
  assert.equal((await call('POST', '/builds', build({ howTo: 'x'.repeat(7000) }), 4)).status, 400);
});

TESTCREATOR;
test('videos are for creators, and only the owner picks creators', async () => {
  const video = 'https://youtu.be/dQw4w9WgXcQ';
  assert.equal((await call('POST', '/builds', build({ video }), 4)).status, 403);
  assert.equal((await call('POST', '/creators/4', { on: true }, 3)).status, 403);
  assert.equal((await call('POST', '/creators/4', { on: true }, 1)).status, 200);
  assert.equal((await call('GET', '/me', undefined, 4)).creator, true);
  const { id } = await call('POST', '/builds', build({ video, title: 'With video' }), 4);
  assert.equal((await call('GET', `/builds/${id}`)).author.creator, true);
  const list = await call('GET', '/builds?video=1');
  assert.deepEqual(
    list.builds.map((b) => b.title),
    ['With video'],
  );
  assert.equal((await call('GET', '/me', undefined, 1)).creator, true);
  await call('POST', '/creators/4', { on: false }, 1);
  assert.equal((await call('GET', '/me', undefined, 4)).creator, false);
});

test('limits, reports, bans and erasing', async () => {
  let last;
  for (let i = 0; i < 6; i++) {
    last = await call('POST', '/builds', build({ title: `Spam ${i}` }), 5);
  }
  assert.equal(last.status, 429);
  const { id } = await call('POST', '/builds', build({ title: 'Bad one' }), 2);
  for (const n of [3, 3, 4]) {
    await call('POST', '/reports', { kind: 'build', target: id, reason: 'spam' }, n);
  }
  assert.equal(
    (await call('GET', `/builds/${id}`)).status,
    200,
    'one person reporting twice counts once',
  );
  await call('POST', '/reports', { kind: 'build', target: id, reason: 'spam' }, 5);
  assert.equal((await call('GET', `/builds/${id}`)).status, 404, 'hidden after three people');
  assert.equal((await call('GET', '/reports', undefined, 3)).status, 403);
  assert.ok((await call('GET', '/reports', undefined, 1)).reports.length >= 3);
  await call('PATCH', `/builds/${id}`, { hidden: false }, 1);
  assert.equal((await call('GET', `/builds/${id}`)).status, 200);
  assert.equal((await call('POST', '/ban/5', {}, 3)).status, 403);
  assert.equal((await call('POST', '/ban/5', {}, 1)).ok, true);
  assert.equal((await call('GET', '/builds?q=spam')).builds.length, 0);
  assert.equal((await call('POST', '/builds', build(), 5)).status, 401);
  s[5] = (await call('POST', '/auth', { token: 'user5' })).session;
  assert.equal((await call('POST', '/builds', build(), 5)).status, 403);
  assert.equal((await call('DELETE', '/me', undefined, 2)).ok, true);
  assert.equal((await call('GET', `/builds/${id}`)).status, 404);
  assert.equal((await call('GET', '/builds?author=2')).builds.length, 0);
});
