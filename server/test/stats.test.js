/** Visits, tagged posts and what the owner sees. Nothing in here may say who. */
import { Miniflare } from 'miniflare';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import { after, before, beforeEach, test } from 'node:test';

const UC = `UC${'a'.repeat(22)}`;
const UC2 = `UC${'b'.repeat(22)}`;
const DAY = 86_400_000;
const FAR = 20 * 60_000;
const s = {};
let mf, web, db, feed, down, slow, asked, page;

const vid = (n) => `video${String(n).padStart(6, '0')}`;
const entry = (n, o = {}) => `<entry>
  <id>yt:video:${vid(n)}</id><yt:videoId>${o.id ?? vid(n)}</yt:videoId><yt:channelId>${UC}</yt:channelId>
  <title>${o.title ?? `Video ${n}`}</title>
  <link rel="alternate" href="https://www.youtube.com/${o.short ? 'shorts/' : 'watch?v='}${vid(n)}"/>
  <published>${o.published ?? new Date(Date.UTC(2026, 0, n)).toISOString()}</published>
  <media:group><media:title>${o.title ?? ''}</media:title><media:description>&lt;entry&gt; no</media:description></media:group>
</entry>`;
const feedOf = (...entries) =>
  `<?xml version="1.0"?><feed xmlns:yt="x"><title>The channel</title>${entries.join('')}</feed>`;

async function call(method, path, body, who, headers) {
  const r = await mf.dispatchFetch(`https://api.test${path}`, {
    method,
    headers: {
      'CF-Connecting-IP': crypto.randomUUID(),
      ...(who && { Authorization: `Bearer ${s[who]}` }),
      ...headers,
    },
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  });
  return { status: r.status, ...(await r.json()) };
}
const sql = (text, ...v) =>
  db
    .prepare(text)
    .bind(...v)
    .all()
    .then((r) => r.results);
const post = async (who, o = {}) =>
  (
    await call(
      'POST',
      '/builds',
      {
        title: 'Build',
        mode: 'PvP',
        classType: 1,
        summary: 'x',
        howTo: 'long words',
        loadout: { equipped: [{ hash: 5 }] },
        ...o,
      },
      who,
    )
  ).id;

before(async () => {
  web = http
    .createServer(async (q, r) => {
      if (q.url.startsWith('/Platform')) {
        const who = /Bearer (\w)/.exec(q.headers.authorization ?? '')[1];
        const id = String('abc'.indexOf(who) + 1);
        r.end(
          JSON.stringify({
            ErrorCode: 1,
            Response: { bungieNetUser: { membershipId: id, uniqueName: `Person ${who}` } },
          }),
        );
        return;
      }
      asked.push(q.url);
      if (slow) {
        await new Promise((x) => setTimeout(x, slow));
      }
      if (down) {
        r.statusCode = 500;
        r.end('<feed></feed>');
      } else if (q.url.startsWith('/feeds/')) {
        r.end(feed);
      } else if (q.url.startsWith('/oembed')) {
        r.statusCode = q.url.includes('nothere') ? 404 : 200;
        r.end(JSON.stringify({ title: 'Asked <b>title</b>' }));
      } else {
        r.end(page);
      }
    })
    .listen(0);
  await new Promise((r) => web.once('listening', r));
  const at = `http://127.0.0.1:${web.address().port}`;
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
      BUNGIE_ORIGIN: at,
      YOUTUBE_ORIGIN: at,
      SITE_URL: 'https://site.test/builds-maker/',
    },
  });
  db = await mf.getD1Database('DB');
  for (const x of fs.readFileSync('schema.sql', 'utf8').split(';')) {
    if (x.trim()) {
      await db.prepare(x).run();
    }
  }
});
after(async () => {
  await mf.dispose();
  web.close();
});
beforeEach(async () => {
  asked = [];
  down = false;
  slow = 0;
  feed = feedOf(entry(3), entry(2, { short: true }), entry(1));
  page = `<html>"channelId":"${UC2}"${'x'.repeat(90_000)}<link rel="canonical" href="https://www.youtube.com/channel/${UC}"><p>`;
  for (const t of [
    'channels',
    'videos',
    'page_links',
    'links',
    'counts',
    'posts',
    'creators',
    'profiles',
    'builds',
    'episodes',
    'sessions',
    'users',
  ]) {
    await sql(`DELETE FROM ${t}`);
  }
  for (const who of ['a', 'b', 'c']) {
    s[who] = (await call('POST', '/auth', { token: who })).session;
  }
});

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Firefox/140.0';
/** Someone opening one of the server's own pages in a browser. fetch won't send Sec-Fetch headers. */
const visit = async (path, headers = {}, method = 'GET', ip = crypto.randomUUID()) => {
  const at = await mf.ready;
  return new Promise((done, fail) => {
    http
      .request({ host: at.hostname, port: at.port, path, method }, (r) =>
        r.resume().on('end', () => done({ status: r.statusCode, headers: r.headers })),
      )
      .on('error', fail)
      .setHeaders(
        new Map(
          Object.entries({
            Host: 'api.test',
            'MF-Original-URL': `https://api.test${path}`,
            'CF-Connecting-IP': ip,
            'User-Agent': UA,
            'Sec-Fetch-Mode': 'navigate',
            'Sec-Fetch-Dest': 'document',
            ...headers,
          }),
        ),
      )
      .end();
  });
};
const counts = async () => {
  await new Promise((r) => setTimeout(r, 60)); // pages count after they answer
  return Object.fromEntries(
    (await sql('SELECT kind, key, n FROM counts ORDER BY kind, key')).map((r) => [
      `${r.kind} ${r.key}`,
      r.n,
    ]),
  );
};
const open = (o, who, headers) => call('POST', '/count', { open: o }, who, headers);
const add = (name, o = {}, who = 'a') =>
  call('PUT', `/posts/${name}`, { source: 'tiktok', target: 'builds', label: 'Clip', ...o }, who);

test('only the owner sees the totals and makes posts', async () => {
  await add('clip');
  for (const [who, status] of [
    [null, 401],
    ['b', 403],
  ]) {
    assert.equal((await call('GET', '/stats', undefined, who)).status, status);
    assert.equal((await add('mine', {}, who)).status, status);
    assert.equal((await call('DELETE', '/posts/clip', undefined, who)).status, status);
  }
  assert.deepEqual(
    (await sql('SELECT name FROM posts')).map((p) => p.name),
    ['clip'],
  );
});

test('a post needs a good name, place and page', async () => {
  for (const name of ['Clip', '-clip', 'a b', 'a'.repeat(41), 'clip%27']) {
    assert.equal((await add(name)).status, 400, name);
  }
  assert.equal((await add('a', { source: 'myspace' })).field, 'source');
  for (const target of ['https://x.com', '//x.com', 'settings', 'builds/../x', 'javascript:1']) {
    assert.equal((await add('a', { target })).field, 'target', target);
  }
  for (const [i, target] of ['', 'wheel', 'builds/ab12', 'guns/ace-1', 'ideas'].entries()) {
    assert.equal((await add(`ok-${i}`, { target })).status, 200, target);
  }
  assert.equal((await add('ok-1')).status, 409);
});

test('a visit is one word and a number', async () => {
  await add('clip');
  await open({ source: 'tiktok', medium: 'social', campaign: 'clip', from: 'www.tiktok.com' });
  await open({ source: 'YouTube', medium: 'shorts', campaign: 'not-a-post' });
  await open({ source: 'twitter' });
  await open({ source: 'someone@example.com' });
  await open({ source: 'constructor' });
  await open({ source: 'shortlink' });
  await open({ from: 'm.youtube.com' });
  await open({ from: 'notyoutube.com' });
  await open({ from: 'www.google.co.uk' });
  await open({ from: 't.co' });
  await open({ from: 12, source: {}, campaign: [] });
  await open({});
  assert.deepEqual(await counts(), {
    'open direct': 2,
    'open link': 1,
    'open other': 3,
    'open search': 1,
    'open shorts': 1,
    'open tiktok': 1,
    'open x': 2,
    'open youtube': 1,
    'post clip': 1,
  });
});

test('build views count real builds, and go away with them', async () => {
  const id = await post('b');
  const hidden = await post('c');
  await sql('UPDATE builds SET hidden = 1 WHERE id = ?', hidden);
  for (const build of [id, id, hidden, 'nothere', "' OR 1", 7]) {
    assert.equal((await call('POST', '/count', { build })).ok, true);
  }
  assert.deepEqual(await counts(), { [`build ${id}`]: 2 });
  await call('DELETE', `/builds/${id}`, undefined, 'b');
  assert.deepEqual(await counts(), {});
});

test('one person cannot run it up, and the owner does not count', async () => {
  await open({}, 'a');
  assert.deepEqual(await counts(), {});
  const same = { 'CF-Connecting-IP': '203.0.113.9' };
  await Promise.all(Array.from({ length: 60 }, () => open({}, undefined, same)));
  assert.deepEqual(await counts(), { 'open direct': 40 });
  for (const body of ['', '[]', 'null', '{"open":1}', '{"open":null}', 'x'.repeat(5000)]) {
    assert.equal((await call('POST', '/count', body)).status, 200);
  }
  assert.deepEqual(await counts(), { 'open direct': 40 });
});

test('clicks say which kind of page they were on', async () => {
  const hit = (page) => call('POST', '/count', { key: 'subscribe', page });
  await hit('build');
  await hit('/builds/ab12');
  await hit();
  assert.deepEqual(await counts(), { 'from build': 1, 'youtube subscribe': 3 });
  await call('POST', '/count', { key: 'someoneelse', page: 'build' });
  assert.equal((await counts())['from build'], 1);
});

test('share pages count browsers, not robots, and drop the tags', async () => {
  const id = await post('b');
  await add('clip', { source: 'discord', target: `builds/${id}` });
  const tags = 'utm_source=discord&utm_medium=chat&utm_campaign=clip';
  const r = await visit(`/b/${id}?${tags}&v=2`, {}, 'GET', '203.0.113.1');
  assert.equal(r.status, 302);
  assert.equal(r.headers.location, `/b/${id}?v=2`);
  assert.equal(r.headers['cache-control'], 'no-store');
  const once = { [`build ${id}`]: 1, 'open discord': 1, 'post clip': 1 };
  assert.deepEqual(await counts(), once);

  // The browser goes straight on to the clean address, which is the same visit
  assert.equal((await visit(r.headers.location, {}, 'GET', '203.0.113.1')).status, 200);
  await visit(`/b/${id}?${tags}`, { 'User-Agent': 'Discordbot/2.0' });
  await visit(`/b/${id}`, { 'Sec-Fetch-Mode': 'no-cors' });
  await visit(`/b/${id}`, { 'Sec-Purpose': 'prefetch' });
  await visit(`/b/${id}`, {}, 'HEAD');
  await visit('/b/nothere');
  assert.deepEqual(await counts(), once);

  // Someone else, coming from another page of ours
  await visit(`/b/${id}`, { Referer: 'https://api.test/' });
  assert.deepEqual(await counts(), { ...once, [`build ${id}`]: 2 });
});

test('a link cannot send people somewhere else', async () => {
  const id = await post('b');
  for (const path of [`//evil.test/b/${id}?utm_source=x`, `/b/${id}//evil.test?utm_source=x`]) {
    const to = (await visit(path)).headers.location;
    assert.ok(!to || new URL(to, 'https://api.test').host === 'api.test', `${path} went to ${to}`);
  }
});

test('the owner gets it by week, without their own account and builds', async () => {
  await post('a', { video: 'https://youtu.be/frombuild01' });
  const id = await post('b', { title: 'Theirs' });
  await add('clip');
  await open({ source: 'tiktok', campaign: 'clip' });
  await call('POST', '/count', { build: id });
  await sql(
    "INSERT INTO counts (kind, key, day, n) VALUES ('open', 'x', ?, 5)",
    Math.floor(Date.now() / DAY) - 14,
  );
  await sql(
    "INSERT INTO counts (kind, key, day, n) VALUES ('open', 'x', ?, 5)",
    Math.floor(Date.now() / DAY) - 200,
  );
  const got = await call('GET', '/stats', undefined, 'a');
  assert.equal(got.status, 200);
  const of = (kind, key) => got.counts.filter((c) => c.kind === kind && c.key === key);
  assert.deepEqual(of('open', 'tiktok'), [{ kind: 'open', key: 'tiktok', week: got.week, n: 1 }]);
  assert.deepEqual(of('open', 'x'), [{ kind: 'open', key: 'x', week: got.week - 2, n: 5 }]);
  assert.equal(of('post', 'clip')[0].n, 1);
  assert.deepEqual(got.signups, [{ week: got.week, n: 2 }]);
  assert.deepEqual(got.posted, [{ week: got.week, n: 1 }]);
  assert.deepEqual(got.builds.map((b) => b.title).toSorted(), ['Build', 'Theirs']);
  assert.equal(got.posts[0].label, 'Clip');
  assert.equal(new Date((got.week * 7 - 3) * DAY).getUTCDay(), 1);

  await call('DELETE', '/posts/clip', undefined, 'a');
  assert.equal((await counts())['post clip'], undefined);
});

test('only the owner can see and test Discord', async () => {
  for (const [who, status] of [
    [null, 401],
    ['b', 403],
  ]) {
    assert.equal((await call('GET', '/discord', undefined, who)).status, status);
    assert.equal((await call('POST', '/discord', { channel: 'news' }, who)).status, status);
  }
  const got = await call('GET', '/discord', undefined, 'a');
  assert.deepEqual([got.news, got.bugs], [{ on: false }, { on: false }]);
  assert.equal((await call('POST', '/discord', { channel: 'news' }, 'a')).status, 400);
  assert.equal((await call('POST', '/discord', { channel: 'x' }, 'a')).status, 400);
});
