import { Miniflare } from 'miniflare';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import { after, before, test } from 'node:test';
import { HSTS, onlyHttps } from '../src/https.js';

const SITE = 'https://site.test';
let mf;
let db;
let bungie;
let asked = 0;

const ask = (url, init) => mf.dispatchFetch(url, { redirect: 'manual', ...init });
const post = (path, body, session, base = 'https://api.test') =>
  ask(base + path, {
    method: 'POST',
    headers: { Origin: SITE, ...(session && { Authorization: `Bearer ${session}` }) },
    body: JSON.stringify(body),
  });

before(async () => {
  bungie = http
    .createServer((q, r) => {
      asked++;
      r.setHeader('Content-Type', 'application/json');
      r.end(
        JSON.stringify({
          ErrorCode: 1,
          Response: { bungieNetUser: { membershipId: '1', uniqueName: 'Tester#1' } },
        }),
      );
    })
    .listen(0);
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
      SITE_ORIGIN: SITE,
      SITE_URL: `${SITE}/builds-maker/`,
      WEB_OAUTH_CLIENT_ID: '42',
      WEB_OAUTH_CLIENT_SECRET: 'x',
      BUNGIE_ORIGIN: `http://127.0.0.1:${bungie.address().port}`,
      LITE_URL: `http://127.0.0.1:${bungie.address().port}/`,
    },
  });
  db = await mf.getD1Database('DB');
  for (const sql of fs.readFileSync('schema.sql', 'utf8').split(';')) {
    if (sql.trim()) {
      await db.prepare(sql).run();
    }
  }
});
after(async () => {
  await mf.dispose();
  bungie.close();
});

test('an http page moves to the same https address for good', async () => {
  for (const path of ['/', '/all-builds', '/all-builds?page=2', '/pvp/hunter', '/sitemap.xml']) {
    for (const method of ['GET', 'HEAD']) {
      const r = await ask(`http://api.test${path}`, { method });
      assert.equal(r.status, 301, path);
      assert.equal(r.headers.get('Location'), `https://api.test${path}`);
      assert.equal(r.headers.get('Strict-Transport-Security'), null, 'not over http');
    }
  }
});

test('any other http request is refused and never moved', async () => {
  const body = '{"token":"a"}';
  const auth = { Authorization: 'Bearer secret' };
  const before = asked;
  for (const [method, path, headers] of [
    ['POST', '/signin/code'],
    ['POST', '/signin/refresh'],
    ['POST', '/auth'],
    ['POST', '/builds', auth],
    ['PUT', '/sync', auth],
    ['PATCH', '/comments/a', auth],
    ['DELETE', '/me', auth],
    ['GET', '/me/data', auth],
    ['GET', '/home', auth],
    ['GET', '/overlay/some-private-key'],
    ['GET', '/builds'],
    ['OPTIONS', '/builds'],
    // A page address, but not a page visit
    ['POST', '/all-builds'],
    ['GET', '/all-builds', auth],
  ]) {
    const r = await ask(`http://api.test${path}`, {
      method,
      headers: { Origin: SITE, ...headers },
      body: ['GET', 'OPTIONS'].includes(method) ? undefined : body,
    });
    const what = `${method} ${path}`;
    assert.equal(r.status, 403, what);
    assert.equal(r.headers.get('Location'), null, what);
    assert.equal(r.headers.get('Access-Control-Allow-Origin'), null, what);
    assert.match((await r.json()).error, /https/, what);
  }
  assert.equal(asked, before, 'nothing went on to Bungie');
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM sessions').first()).n, 0);
});

test('every https answer tells browsers to stay on https', async () => {
  assert.match(HSTS, /^max-age=[1-9]\d*$/, 'no includeSubDomains or preload yet');
  for (const [path, init] of [
    ['/'],
    ['/favicon.svg'],
    ['/home'],
    ['/nothing-here'],
    ['/All-Builds'],
    ['/me', { method: 'DELETE' }],
    ['/builds', { method: 'OPTIONS' }],
    ['/signin/code', { method: 'POST' }],
  ]) {
    const r = await ask(`https://api.test${path}`, init);
    assert.equal(r.headers.get('Strict-Transport-Security'), HSTS, `${path} ${r.status}`);
    assert.equal(r.headers.get('Set-Cookie'), null);
  }
});

test('local testing works over http, and never pins localhost to https', async () => {
  for (const base of ['http://localhost:8445', 'http://127.0.0.1:8445', 'https://localhost:8445']) {
    const r = await ask(`${base}/home`);
    assert.equal(r.status, 200, base);
    assert.equal(r.headers.get('Strict-Transport-Security'), null);
  }
  // Only the real names count
  assert.equal((await ask('http://localhost.evil.test/home')).status, 403);
});

test('pages and the sitemap only have https addresses', async () => {
  for (const path of ['/', '/all-builds', '/sitemap.xml', '/robots.txt', '/feed.xml']) {
    const page = await (await ask(`https://api.test${path}`)).text();
    const plain = (page.match(/http:\/\/[^\s"'<]+/g) ?? []).filter(
      // Names of file formats, not links
      (a) => !/^http:\/\/www\.(w3|sitemaps)\.org\//.test(a),
    );
    assert.deepEqual(plain, [], path);
  }
});

test('links people post have to be https', async () => {
  const { session } = await (await post('/auth', { token: 'a' })).json();
  const send = async (method, path, body) => {
    const r = await ask(`https://api.test${path}`, {
      method,
      headers: { Authorization: `Bearer ${session}` },
      body: JSON.stringify(body),
    });
    return [r.status, (await r.json()).error];
  };
  const build = (video) => ({
    title: 'A',
    mode: 'PvP',
    classType: 1,
    summary: 'x',
    howTo: 'x',
    video,
    loadout: { equipped: [{ hash: 11 }] },
  });
  const video = 'youtube.com/watch?v=aaaaaaaaaaa';
  for (const [method, path, body] of [
    ['POST', '/builds', build(`http://${video}`)],
    ['POST', '/videos', { url: `http://${video}` }],
    ['PUT', '/videos', { url: 'http://youtube.com/@name' }],
    ['PUT', '/videos', { url: ' HTTP://youtube.com/@name' }],
    ['PUT', '/videos/links', { links: [{ label: 'X', url: 'http://x.com/name' }] }],
    ['PUT', '/links/ep1', { target: 'challenge', video: `http://${video}` }],
  ]) {
    const [status, error] = await send(method, path, body);
    assert.equal(status, 400, `${method} ${path}`);
    assert.match(error, /https:\/\//, `${method} ${path}: ${error}`);
  }
  assert.equal((await send('POST', '/builds', build(`https://${video}`)))[0], 200);
  assert.equal(
    (await send('PUT', '/links/ep1', { target: 'challenge', video: `https://${video}` }))[0],
    200,
  );
  onlyHttps(undefined, assert.fail);
  onlyHttps('', assert.fail);
});
