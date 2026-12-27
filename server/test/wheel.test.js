/** The Exotic Wheel's rule list. */
import { Miniflare } from 'miniflare';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import { after, before, test } from 'node:test';
import { TWISTS } from '../src/challenge.js';
import { DEFAULTS } from '../src/wheel.js';

let mf, bungie, db;
const s = {};

async function call(method, path, body, who) {
  const r = await mf.dispatchFetch(`https://api.test${path}`, {
    method,
    headers: {
      'CF-Connecting-IP': crypto.randomUUID(),
      ...(who ? { Authorization: `Bearer ${s[who]}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: r.status, ...(await r.json()) };
}

before(async () => {
  bungie = http
    .createServer((q, r) => {
      const who = /Bearer (\w)/.exec(q.headers.authorization ?? '')?.[1];
      r.setHeader('content-type', 'application/json');
      r.end(
        JSON.stringify({
          ErrorCode: 1,
          Response: { bungieNetUser: { membershipId: who === 'a' ? '1' : '2', uniqueName: who } },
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
  for (const who of ['a', 'b']) {
    s[who] = (await call('POST', '/auth', { token: who })).session;
  }
});
after(async () => {
  await mf.dispose();
  bungie.close();
});

test('everyone sees the built-in list until the owner saves one', async () => {
  const r = await call('GET', '/wheel');
  assert.equal(r.status, 200);
  assert.deepEqual(r.rules, DEFAULTS);
  assert.ok(DEFAULTS.length >= 12 && DEFAULTS.length <= 16);
  assert.ok(DEFAULTS.every((x) => x.text.length <= 80 && (!x.twist || TWISTS.includes(x.twist))));
  assert.equal(new Set(DEFAULTS.map((x) => x.text)).size, DEFAULTS.length);
});

test('only the owner can change it', async () => {
  const rules = [{ text: 'x' }];
  assert.equal((await call('PUT', '/wheel', { rules })).status, 401);
  assert.equal((await call('PUT', '/wheel', { rules }, 'b')).status, 403);
  assert.deepEqual((await call('GET', '/wheel')).rules, DEFAULTS);
});

test('the owner saves a list, and an empty one brings the first back', async () => {
  const rules = [
    { text: '  No   super ', extra: 1 },
    { text: 'Only Void', twist: 'only:void' },
    { text: 'No heavy', twist: '' },
  ];
  const clean = [
    { text: 'No super' },
    { text: 'Only Void', twist: 'only:void' },
    { text: 'No heavy' },
  ];
  const r = await call('PUT', '/wheel', { rules }, 'a');
  assert.equal(r.status, 200);
  assert.deepEqual(r.rules, clean);
  assert.deepEqual((await call('GET', '/wheel')).rules, clean);
  assert.equal((await call('PUT', '/wheel', { rules: [] }, 'a')).status, 200);
  assert.deepEqual((await call('GET', '/wheel')).rules, DEFAULTS);
});

test('bad lists are refused with a reason, and nothing is saved', async () => {
  const bad = [
    'x',
    null,
    Array.from({ length: 41 }, (_, i) => ({ text: `Rule ${i}` })),
    [{ text: '' }],
    [{ text: 'x'.repeat(81) }],
    [{ text: 5 }],
    [null],
    [{ text: 'x', twist: 'only:cheese' }],
    [{ text: 'No super' }, { text: 'no SUPER' }],
  ];
  for (const rules of bad) {
    const r = await call('PUT', '/wheel', { rules }, 'a');
    assert.equal(r.status, 400, JSON.stringify(rules)?.slice(0, 60));
    assert.ok(r.error);
  }
  assert.deepEqual((await call('GET', '/wheel')).rules, DEFAULTS);
  const full = Array.from({ length: 40 }, (_, i) => ({ text: `${i} `.padEnd(80, 'x') }));
  assert.equal((await call('PUT', '/wheel', { rules: full }, 'a')).status, 200);
  await call('PUT', '/wheel', { rules: [] }, 'a');
  assert.equal((await call('POST', '/wheel', {}, 'a')).status, 404);
  assert.equal((await call('GET', '/wheel/x')).status, 404);
});
