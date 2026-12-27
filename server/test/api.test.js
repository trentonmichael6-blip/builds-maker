import { Miniflare } from 'miniflare';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import { after, before, test } from 'node:test';
import { best, hot } from '../src/rank.js';
import { grown } from './grown.js';

let mf, bungie, db;
const SITE = 'https://site.test';
const s = {};

async function call(method, path, body, who) {
  const r = await mf.dispatchFetch(`https://api.test${path}`, {
    method,
    headers: {
      'CF-Connecting-IP': crypto.randomUUID(),
      Origin: SITE,
      ...(who ? { Authorization: `Bearer ${s[who]}` } : {}),
    },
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
  await grown(db);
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
  // Long words in other alphabets, and marks the database reads as wildcards
  for (const q of ['夜明け'.repeat(9), 'Рассвет'.repeat(5), '_'.repeat(30), '\'"%_']) {
    for (const list of ['builds', 'setups']) {
      const found = await call('GET', `/${list}?q=${encodeURIComponent(q)}`);
      assert.equal(found[list].length, 0, q);
    }
  }
  assert.equal((await call('GET', '/builds?sort=constructor')).builds.length, 1);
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

const push = (who, since, changes, first) =>
  call(
    'POST',
    '/sync',
    { since, first, changes: changes.map(([key, value]) => ({ kind: 'loadout', key, value })) },
    who,
  );
const values = (r) => Object.fromEntries(r.rows.map((x) => [x.key, x.value]));

test('sync carries changes between two browsers', async () => {
  assert.equal((await call('POST', '/sync', { since: 0, changes: [] })).status, 401);
  let a = await push(
    5,
    0,
    [
      ['x', '1'],
      ['y', '1'],
    ],
    true,
  );
  assert.deepEqual(a.rows, []);
  // A second browser joins with its own copy of x and something new
  let b = await push(
    5,
    0,
    [
      ['x', 'old'],
      ['z', '1'],
    ],
    true,
  );
  assert.deepEqual(values(b), { x: '1', y: '1' }, 'joining never replaces what is saved');
  a = await push(5, a.rev, []);
  assert.deepEqual(values(a), { z: '1' });
  // Both change x: the later edit wins and the other browser hears about it
  a = await push(5, a.rev, [['x', 'A']]);
  b = await push(5, b.rev, [['x', 'B']]);
  a = await push(5, a.rev, []);
  assert.deepEqual(values(a), { x: 'B' });
  // One edits y while the other deletes it: the edit survives
  await push(5, a.rev, [['y', 'edited']]);
  b = await push(5, b.rev, [['y', null]]);
  assert.deepEqual(values(b), { y: 'edited' });
  // A plain delete reaches the other browser
  b = await push(5, b.rev, [['z', null]]);
  a = await push(5, a.rev, []);
  assert.equal(values(a).z, null);
  // Nobody else can see any of it
  assert.deepEqual((await push(4, 0, [])).rows, []);
});

test('sync refuses bad input and starts over after an erase', async () => {
  const bad = (c) => call('POST', '/sync', { since: 0, changes: [c] }, 5);
  assert.equal((await bad({ kind: 'nope', key: 'a', value: '1' })).status, 400);
  assert.equal((await bad({ kind: 'tag', key: "a'; --", value: '1' })).status, 400);
  assert.equal((await bad({ kind: 'tag', key: 'a', value: 'x'.repeat(60_001) })).status, 400);
  const { rev } = await push(5, 0, []);
  await call('DELETE', '/sync', undefined, 5);
  assert.equal((await push(5, rev, [])).reset, true);
});

test('creator pages and follows', async () => {
  assert.equal((await call('PUT', '/me', { bio: 'hi' }, 4)).status, 403);
  assert.equal((await call('PUT', '/me', { youtube: 'https://evil.test' }, 1)).status, 400);
  await call(
    'PUT',
    '/me',
    { bio: 'Random builds', youtube: 'https://youtube.com/@SomeChannel' },
    1,
  );
  await call('POST', '/builds', build({ title: 'Owner build' }), 1);
  assert.deepEqual(
    await call('POST', '/users/1/follow', { on: true }, 4).then((r) => r.followers),
    1,
  );
  assert.equal((await call('POST', '/users/1/follow', { on: true }, 1)).status, 400);
  assert.equal((await call('POST', '/users/nobody/follow', { on: true }, 4)).status, 404);
  const page = await call('GET', '/users/1', undefined, 4);
  assert.equal(page.following, true);
  assert.equal(page.creator, true);
  assert.equal(page.bio, 'Random builds');
  const feed = await call('GET', '/builds?following=1', undefined, 4);
  assert.ok(feed.builds.length > 0 && feed.builds.every((b) => b.author.id === '1'));
  assert.equal((await call('GET', '/builds?following=1')).status, 401);
  assert.equal((await call('POST', '/users/1/follow', { on: false }, 4)).followers, 0);
});

test('shared links are safe pages with a preview', async () => {
  const { id } = await call(
    'POST',
    '/builds',
    build({
      title: '<script>x</script>',
      gear: ['Bygones', '"><img src=x>'],
      preview: '/common/destiny2_content/screenshots/123.jpg',
    }),
    1,
  );
  const r = await mf.dispatchFetch(`https://api.test/b/${id}`);
  const html = await r.text();
  assert.match(r.headers.get('content-type'), /text\/html/);
  assert.ok(!html.includes('<script>') && !html.includes('<img src=x'));
  assert.ok(html.includes(`og:image" content="${SITE}/preview-1.jpg`));
  const other = await call('POST', '/builds', build({ preview: 'https://evil.test/a.jpg' }), 1);
  const plain = await (await mf.dispatchFetch(`https://api.test/b/${other.id}`)).text();
  assert.ok(!plain.includes('evil.test'));
  assert.equal((await mf.dispatchFetch('https://api.test/b/nothing')).status, 404);
});

test('setups: one per platform, checked, filtered and voted on', async () => {
  const setup = (o) => ({
    platform: 'PC',
    input: 'Mouse and keyboard',
    aim: 'Wrist',
    gpu: 'RTX 4070',
    fpsPvp: 200,
    dpi: 1600,
    sens: 5,
    video: { shadow: 'Low', evil: 'x', ssao: '<b>' },
    ...o,
  });
  assert.equal((await call('PUT', '/setups', setup(), undefined)).status, 401);
  assert.equal((await call('PUT', '/setups', setup({ platform: 'Switch' }), 4)).status, 400);
  assert.equal((await call('PUT', '/setups', setup({ dpi: 999_999 }), 4)).status, 400);
  await call('PUT', '/setups', setup(), 4);
  await call('PUT', '/setups', setup({ sens: 6 }), 4);
  await call('PUT', '/setups', setup({ platform: 'Xbox', input: 'Controller', gpu: '' }), 4);
  const pc = (await call('GET', '/setups?platform=PC&aim=Wrist&q=4070')).setups;
  assert.equal(pc.length, 1);
  assert.equal(pc[0].sens, 6);
  assert.deepEqual(pc[0].video, { shadow: 'Low' });
  assert.equal((await call('GET', '/setups?platform=Xbox')).setups[0].aim, undefined);
  assert.equal((await call('GET', '/setups?platform=PlayStation')).setups.length, 0);
  const { id } = pc[0];
  assert.equal((await call('POST', `/setups/${id}/helpful`, { on: true }, 4)).status, 400);
  assert.equal((await call('POST', `/setups/${id}/helpful`, { on: true }, 5)).helpful, 1);
  assert.equal((await call('POST', `/setups/${id}/helpful`, { on: true }, 5)).helpful, 1);
  assert.equal((await call('DELETE', `/setups/${id}`, undefined, 5)).status, 403);
  assert.equal(
    (await call('POST', '/reports', { kind: 'setup', target: id, reason: 'spam' }, 5)).ok,
    true,
  );
  assert.equal((await call('GET', '/setups?mine=1', undefined, 4)).setups.length, 2);
  assert.equal((await call('DELETE', `/setups/${id}`, undefined, 4)).ok, true);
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
