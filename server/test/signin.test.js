import { Miniflare } from 'miniflare';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import { after, before, beforeEach, test } from 'node:test';

const SITE = 'https://site.test';
const SECRET = 'client-secret-for-tests';
const CODE = 'c0de5ec2e7000000';
const REFRESH = 'refresh5ec2e7000000';
const given = {
  access_token: 'access5ec2e7000000',
  token_type: 'Bearer',
  expires_in: 3600,
  refresh_token: 'next5ec2e7000000',
  refresh_expires_in: 7776000,
  membership_id: '7',
};

let mf;
let bungie;
let logs = '';
let asked = [];
/** What Bungie says next */
let answer;
const reply = (status, body, type = 'application/json') => ({ status, body, type });

const send = async (path, body, { origin = SITE, method = 'POST', ip = '1.1.1.1' } = {}) => {
  const r = await mf.dispatchFetch(`https://api.test/signin/${path}`, {
    method,
    headers: { ...(origin && { Origin: origin }), 'CF-Connecting-IP': ip },
    body: body && (typeof body === 'string' ? body : JSON.stringify(body)),
  });
  const text = await r.text();
  return { status: r.status, headers: r.headers, text, body: text ? JSON.parse(text) : undefined };
};
let n = 0;
/** Each test asks from its own address, so the limits don't mix */
const from = () => ({ ip: `10.0.0.${++n}` });

before(async () => {
  bungie = http.createServer((q, r) => {
    let sent = '';
    q.on('data', (d) => (sent += d));
    q.on('end', () => {
      asked.push({ url: q.url, form: Object.fromEntries(new URLSearchParams(sent)) });
      if (answer === 'hang up') {
        q.socket.destroy();
        return;
      }
      r.writeHead(answer.status, { 'Content-Type': answer.type, ...answer.headers });
      r.end(typeof answer.body === 'string' ? answer.body : JSON.stringify(answer.body));
    });
  });
  await new Promise((done) => bungie.listen(0, done));
  mf = new Miniflare({
    modules: true,
    modulesRoot: 'src',
    scriptPath: 'src/worker.js',
    modulesRules: [{ type: 'ESModule', include: ['**/*.js'] }],
    compatibilityDate: '2026-01-01',
    d1Databases: ['DB'],
    handleRuntimeStdio: (out, err) => {
      out.on('data', (d) => (logs += d));
      err.on('data', (d) => (logs += d));
    },
    bindings: {
      WEB_API_KEY: 'x',
      SITE_ORIGIN: SITE,
      SITE_URL: `${SITE}/`,
      WEB_OAUTH_CLIENT_ID: '42',
      WEB_OAUTH_CLIENT_SECRET: SECRET,
      BUNGIE_ORIGIN: `http://127.0.0.1:${bungie.address().port}`,
    },
  });
  const db = await mf.getD1Database('DB');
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
beforeEach(() => {
  asked = [];
  answer = reply(200, given);
});

test('a sign-in code becomes a sign-in, with the secret added here', async () => {
  const r = await send('code', { code: CODE }, from());
  assert.equal(r.status, 200);
  const { token_type, ...rest } = given;
  assert.equal(token_type, 'Bearer');
  assert.deepEqual(r.body, rest);
  assert.equal(r.headers.get('Cache-Control'), 'no-store');
  assert.equal(r.headers.get('Access-Control-Allow-Origin'), SITE);
  assert.deepEqual(asked, [
    {
      url: '/platform/app/oauth/token/',
      form: {
        grant_type: 'authorization_code',
        code: CODE,
        client_id: '42',
        client_secret: SECRET,
      },
    },
  ]);
});

test('a refresh token gets a new sign-in', async () => {
  const r = await send('refresh', { refreshToken: REFRESH }, from());
  assert.equal(r.body.access_token, given.access_token);
  assert.equal(asked[0].form.grant_type, 'refresh_token');
  assert.equal(asked[0].form.refresh_token, REFRESH);
});

test('only our site can ask', async () => {
  for (const origin of [undefined, null, '', 'null', 'https://evil.test', `${SITE}.evil.test`]) {
    const r = await send('code', { code: CODE }, { ...from(), origin: origin ?? '' });
    assert.equal(r.status, 403, String(origin));
    assert.equal(r.headers.get('Access-Control-Allow-Origin'), null);
  }
  assert.equal((await send('code', undefined, { ...from(), method: 'GET' })).status, 405);
  assert.equal(asked.length, 0);
});

test('junk never reaches Bungie, and nobody can add their own fields', async () => {
  for (const bad of [
    '{',
    '',
    'null',
    '[]',
    {},
    { code: 5 },
    { code: '' },
    { code: 'a b' },
    { code: 'x&client_id=1' },
    { refreshToken: REFRESH },
    { code: 'a'.repeat(5000) },
  ]) {
    assert.equal((await send('code', bad, from())).status, 400, JSON.stringify(bad)?.slice(0, 40));
  }
  assert.equal(asked.length, 0);
  await send('code', { code: CODE, client_id: '1', grant_type: 'password' }, from());
  assert.equal(asked[0].form.client_id, '42');
  assert.equal(asked[0].form.grant_type, 'authorization_code');
});

test('too many from one address have to wait, and others are fine', async () => {
  const me = from();
  const all = [];
  for (let i = 0; i < 22; i++) {
    all.push((await send('refresh', { refreshToken: REFRESH }, me)).status);
  }
  assert.deepEqual([all[19], all[20], all[21]], [200, 429, 429]);
  assert.equal((await send('refresh', { refreshToken: REFRESH }, from())).status, 200);
});

test("Bungie's own answers about a sign-in are passed on", async () => {
  const said = { error: 'server_error', error_description: 'AuthorizationRecordExpired' };
  answer = reply(400, { ...said, extra: REFRESH });
  const r = await send('refresh', { refreshToken: REFRESH }, from());
  assert.equal(r.status, 400);
  assert.deepEqual(r.body, said);
});

test('an outage never looks like a sign-in that ran out', async () => {
  for (const [what, status] of [
    ['hang up', 502],
    [reply(403, '<html>blocked</html>', 'text/html'), 502],
    [reply(401, 'null'), 502],
    [reply(200, '<html>down</html>', 'text/html'), 502],
    [reply(200, {}), 502],
    [reply(429, { error: 'slow_down' }), 502],
    [reply(503, { error: 'server_error', error_description: 'SystemDisabled' }), 502],
    [{ ...reply(302, ''), headers: { Location: 'https://evil.test/' } }, 502],
    // The secret was changed at Bungie and not here yet
    [reply(400, { error: 'invalid_client', error_description: 'x' }), 503],
  ]) {
    answer = what;
    const r = await send('refresh', { refreshToken: REFRESH }, from());
    assert.equal(r.status, status, JSON.stringify(what));
    assert.ok(r.body.error);
  }
});

// Keep this last. It checks what all the tests above left behind.
test('no code, token or secret is stored, logged or shown', async () => {
  const db = await mf.getD1Database('DB');
  const tables = await db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all();
  let kept = '';
  for (const { name } of tables.results.filter((t) => !/^(_cf|sqlite)/.test(t.name))) {
    kept += JSON.stringify((await db.prepare(`SELECT * FROM "${name}"`).all()).results);
  }
  assert.match(logs, /Bungie refused the client secret/);
  answer = reply(400, { error: 'invalid_client', error_description: SECRET });
  const shown = (await send('code', { code: CODE }, from())).text;
  for (const s of [SECRET, CODE, REFRESH, given.access_token, given.refresh_token]) {
    assert.ok(!kept.includes(s) && !logs.includes(s) && !shown.includes(s), s);
  }
});
