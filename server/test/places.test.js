/** Places stay right when a build is hidden, shown, reported or deleted after the week is over. */
import { Miniflare } from 'miniflare';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import { after, before, test } from 'node:test';
import { grown } from './grown.js';

let mf, bungie, db;
const s = {};
const WEEK = 7 * 86_400_000;
const RESET = Date.UTC(2026, 0, 6, 17);
const start = RESET + Math.floor((Date.now() - RESET) / WEEK) * WEEK - WEEK;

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
const places = async () =>
  Object.fromEntries(
    (await db.prepare('SELECT user, place FROM challenge_entries ORDER BY user').all()).results.map(
      (r) => [r.user, r.place],
    ),
  );

before(async () => {
  bungie = http
    .createServer((q, r) => {
      const who = /Bearer (\w)/.exec(q.headers.authorization ?? '')?.[1];
      const membershipId = String('abcdef'.indexOf(who) + 1);
      r.end(
        JSON.stringify({
          ErrorCode: 1,
          Response: { bungieNetUser: { membershipId, uniqueName: who } },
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
  await grown(db);
  for (const who of 'abcdef') {
    s[who] = (await call('POST', '/auth', { token: who })).session;
  }
  await db
    .prepare(
      'INSERT INTO challenges (id, title, rules, items, twists, starts, ends, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    )
    .bind('week', 'Old week', '', '[{"name":"Gun","hashes":[5]}]', '[]', start, start + WEEK, start)
    .run();
  // b has 3 points, c 2, d 1
  for (const [user, build, votes] of [
    [2, 'bb', 3],
    [3, 'cc', 2],
    [4, 'dd', 1],
  ]) {
    await db.batch([
      db
        .prepare(
          `INSERT INTO builds (id, author, title, mode, class, tags, version, body, search, created, updated, up)
           VALUES (?, ?, ?, 'PvP', 1, '[]', '1.0', '{"loadout":{"equipped":[{"hash":5}]}}', '', 1, 1, ?)`,
        )
        .bind(build, String(user), build, votes),
      db
        .prepare(
          'INSERT INTO challenge_entries (challenge, user, build, created) VALUES (?, ?, ?, ?)',
        )
        .bind('week', String(user), build, start + user),
    ]);
  }
});
after(async () => {
  await mf.dispose();
  bungie.close();
});

test('the next one moves up, and goes back', async () => {
  await call('GET', '/hub');
  assert.deepEqual(await places(), { 2: 1, 3: 2, 4: 3 });
  await call('PATCH', '/builds/bb', { hidden: true }, 'a');
  assert.deepEqual(await places(), { 2: null, 3: 1, 4: 2 });
  await call('PATCH', '/builds/bb', { hidden: false }, 'a');
  assert.deepEqual(await places(), { 2: 1, 3: 2, 4: 3 });
});

test('enough reports hide it and move the rest up', async () => {
  for (const who of 'def') {
    await call('POST', '/reports', { kind: 'build', target: 'cc', reason: 'x' }, who);
  }
  assert.deepEqual(await places(), { 2: 1, 3: null, 4: 2 });
});

test('deleting a build, or everything someone posted, moves the rest up', async () => {
  await call('DELETE', '/builds/bb', undefined, 'b');
  assert.deepEqual(await places(), { 3: null, 4: 1 });
  assert.equal((await call('DELETE', '/me', undefined, 'd')).status, 200);
  assert.deepEqual(await places(), { 3: null });
});
