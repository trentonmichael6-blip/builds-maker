/** Posts to Discord, against a stand-in. Nobody gets pinged, nothing goes out twice, and nothing breaks. */
import { Miniflare } from 'miniflare';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import { after, before, beforeEach, test } from 'node:test';
import { hookOf, safe, tick, tickBugs, updates } from '../src/discord.js';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const NOW = Date.UTC(2026, 11, 21, 12);
const token = 'a'.repeat(68);
const NEWS = `https://discord.com/api/webhooks/111111111111111111/${token}`;
const BUGS = `https://discord.com/api/webhooks/222222222222222222/${token}`;
let mf, db, web, env, posts, answer, logged;
const realError = console.error;

const q = (sql, ...v) => db.prepare(sql).bind(...v);
const at = (now, extra) => ({
  db,
  q,
  env: { ...env, ...extra },
  now,
  id: () => crypto.randomUUID(),
});
const run = (now = NOW, extra) => tick(at(now, extra), []);
const texts = () => posts.map((p) => p.body.embeds[0].title);
const challenge = (id, o = {}) =>
  q(
    'INSERT INTO challenges (id, title, rules, items, twists, starts, ends, created, settled) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    id,
    o.title ?? 'Sunshot week',
    '',
    JSON.stringify([{ name: 'Sunshot' }]),
    '[]',
    o.starts ?? NOW - 2 * DAY,
    o.ends ?? NOW + 5 * DAY,
    o.created ?? NOW - 20 * MINUTE,
    o.settled ?? 0,
  ).run();
const bug = (id, message = 'It broke', created = NOW - MINUTE) =>
  q(
    "INSERT INTO bugs (id, page, device, site, message, created) VALUES (?, '/builds', 'Firefox, Windows, 1x1, no touch', '0.1', ?, ?)",
    id,
    message,
    created,
  ).run();

before(async () => {
  web = http
    .createServer((r, s) => {
      let sent = '';
      r.on('data', (d) => (sent += d));
      r.on('end', () => {
        posts.push({ url: r.url, body: JSON.parse(sent) });
        const [status, body, headers] = answer(posts.length);
        s.writeHead(status, headers);
        s.end(body === undefined ? undefined : JSON.stringify(body));
      });
    })
    .listen(0);
  await new Promise((r) => web.once('listening', r));
  mf = new Miniflare({ modules: true, script: 'export default {}', d1Databases: ['DB'] });
  db = await mf.getD1Database('DB');
  for (const x of fs.readFileSync('schema.sql', 'utf8').split(';')) {
    if (x.trim()) {
      await db.prepare(x).run();
    }
  }
});
after(async () => {
  console.error = realError;
  await mf.dispose();
  web.close();
});
beforeEach(async () => {
  posts = [];
  logged = [];
  console.error = (...x) => logged.push(x.join(' '));
  answer = () => [200, {}];
  env = {
    SITE_URL: 'https://site.test/builds-maker/',
    ADMIN_ID: '1',
    DISCORD_NEWS_WEBHOOK: NEWS,
    DISCORD_BUGS_WEBHOOK: BUGS,
    DISCORD_ORIGIN: `http://127.0.0.1:${web.address().port}`,
  };
  for (const t of [
    'challenges',
    'challenge_entries',
    'bugs',
    'discord_posts',
    'settings',
    'builds',
    'users',
  ]) {
    await db.prepare(`DELETE FROM ${t}`).run();
  }
});

test('only real Discord addresses are used', () => {
  const of = (DISCORD_NEWS_WEBHOOK) => hookOf({ DISCORD_NEWS_WEBHOOK }, 'news');
  assert.equal(of(` ${NEWS}\n`), NEWS);
  assert.equal(of(NEWS.replace('discord.com', 'discordapp.com')), NEWS);
  for (const bad of [
    undefined,
    '',
    'https://discord.gg/abc',
    NEWS.replace('https', 'http'),
    NEWS.replace('discord.com', 'discord.com.evil.test'),
    NEWS.replace('discord.com', 'evil.test/discord.com'),
    `${NEWS}/../../x`,
    `${NEWS}?thread_id=1`,
  ]) {
    assert.equal(of(bad), undefined, bad);
  }
});

test('words from people cannot ping, link or format', () => {
  for (const bad of ['@everyone', '@here', '<@123>', '<@&123>', '<#1>', '@\u200beveryone']) {
    assert.doesNotMatch(safe(bad), /@(?:everyone|here|&|\d)|(?<!\\)<[@#]/, bad);
  }
  assert.doesNotMatch(safe('https://evil.test discord.gg/x'), /:\/\/|discord\.gg/);
  assert.equal(safe('[a](b) **c** `d`'), '\\[a\\]\\(b\\) \\*\\*c\\*\\* \\`d\\`');
  assert.equal(safe('a\n\n# b'), 'a \\# b');
  assert.equal(safe('x'.repeat(500)).length, 100);
});

test('a spin goes out once, after ten minutes to fix it', async () => {
  await challenge('c1', {
    title: '@everyone [free](https://evil.test)',
    created: NOW - 5 * MINUTE,
  });
  await run();
  assert.deepEqual(posts, []);
  await run(NOW + 10 * MINUTE);
  await run(NOW + 20 * MINUTE);
  assert.deepEqual(texts(), ['The Exotic Wheel has spun']);
  const [{ body, url }] = posts;
  assert.ok(url.startsWith('/api/webhooks/1111'));
  assert.deepEqual(body.allowed_mentions, { parse: [] });
  assert.equal(body.content, undefined);
  assert.doesNotMatch(body.embeds[0].description, /@everyone|\]\(https:\/\/evil/);
  assert.match(
    body.embeds[0].description,
    /Sunshot[\s\S]*https:\/\/site\.test\/builds-maker\/challenge\/c1/,
  );
});

test('two clocks at once still post once', async () => {
  await challenge('c1');
  await Promise.all([run(), run(), run()]);
  assert.equal(posts.length, 1);
});

test('a reminder the day before the end, and not at the last minute', async () => {
  const ends = NOW + 3 * DAY;
  await challenge('c1', { created: NOW - 3 * DAY, ends });
  await run(ends - DAY - MINUTE);
  assert.deepEqual(texts(), []);
  await run(ends - DAY);
  await run(ends - 5 * HOUR);
  assert.deepEqual(texts(), ['Voting ends tomorrow']);
  await db.prepare('DELETE FROM discord_posts').run();
  await run(ends - 30 * MINUTE);
  assert.equal(posts.length, 1);
});

test('the top 5 come out by themselves, with no names of people', async () => {
  await challenge('c1', { created: NOW - 6 * DAY, ends: NOW - MINUTE });
  for (let n = 1; n <= 7; n++) {
    await q(
      'INSERT INTO users (id, name, created) VALUES (?, ?, 1)',
      `u${n}`,
      `Person${n}#1234`,
    ).run();
    await q(
      "INSERT INTO builds (id, author, title, mode, class, tags, version, body, search, created, updated, up) VALUES (?, ?, ?, 'PvP', 1, '[]', '1.0', '{}', '', 1, 1, ?)",
      `b${n}`,
      `u${n}`,
      `Build ${n}`,
      n,
    ).run();
    await q(
      'INSERT INTO challenge_entries (challenge, user, build, created) VALUES (?, ?, ?, 1)',
      'c1',
      `u${n}`,
      `b${n}`,
    ).run();
  }
  await run();
  await run(NOW + HOUR);
  assert.deepEqual(texts(), ['The top 5 are in']);
  const said = posts[0].body.embeds[0].description;
  assert.match(
    said,
    /1\\\. \[Build 7\]\(https:\/\/site\.test\/builds-maker\/builds\/b7\), 7 points/,
  );
  assert.doesNotMatch(said, /Person|Build 2\]/);
});

test('bug reports go to the private channel only', async () => {
  await bug('1', '@everyone look ``` https://evil.test');
  await tickBugs(at(NOW));
  await tickBugs(at(NOW + MINUTE));
  assert.equal(posts.length, 1);
  assert.ok(posts[0].url.startsWith('/api/webhooks/2222'));
  const said = posts[0].body.embeds[0].description;
  assert.doesNotMatch(said, /@everyone/);
  assert.equal(said.split('```').length, 3);

  // Without that webhook they go nowhere, least of all to the news
  await bug('2');
  await run(NOW, { DISCORD_BUGS_WEBHOOK: '' });
  assert.equal(posts.length, 1);
});

test('a flood of reports is held back', async () => {
  for (let n = 0; n < 60; n++) {
    await bug(`b${n}`, `Broken ${n}`);
  }
  for (let n = 0; n < 6; n++) {
    await run(NOW + n * 9 * MINUTE);
  }
  assert.equal(posts.length, 10);
  assert.equal(new Set(posts.map((p) => p.body.embeds[0].description)).size, 10);
});

test('when Discord is down it tries again later, and never says the address', async () => {
  await challenge('c1');
  answer = () => [500];
  await run();
  await run(NOW + MINUTE);
  assert.equal(posts.length, 1);
  answer = () => [200, {}];
  await run(NOW + 40 * MINUTE);
  await run(NOW + 80 * MINUTE);
  assert.equal(posts.length, 2);
  // Nobody there at all
  await challenge('c2', { starts: NOW + 5 * DAY, ends: NOW + 12 * DAY });
  await run(NOW, { DISCORD_ORIGIN: 'http://127.0.0.1:1' });
  assert.ok(logged.length >= 2);
  assert.ok(!logged.join().includes(token) && !logged.join().includes('webhooks'));
  const kept = JSON.stringify((await db.prepare('SELECT * FROM settings').all()).results);
  assert.ok(!kept.includes(token));
});

test('it waits when Discord says to slow down', async () => {
  await bug('1');
  await bug('2');
  answer = () => [429, { retry_after: 7200 }];
  await run();
  await run(NOW + HOUR);
  assert.equal(posts.length, 1);
  answer = () => [200, {}];
  await run(NOW + 2 * HOUR + MINUTE);
  assert.equal(posts.length, 3);
});

test('updates wait for the site, and old ones stay quiet', () => {
  const all = [
    { id: 'b', date: '2026-12-21', title: 'B', text: 'b' },
    { id: 'a', date: '2026-12-20', title: 'A', text: 'a', path: 'faq' },
    { id: 'old', date: '2026-12-01', title: 'Old', text: 'x' },
  ];
  const keys = (DEPLOYED) =>
    updates({ env: { ...env, DEPLOYED }, now: NOW }, all).map((u) => u.key);
  assert.deepEqual(keys(String(NOW - HOUR)), ['update a', 'update b']);
  assert.deepEqual(keys(String(NOW - MINUTE)), []);
});

test('nothing set up means nothing sent and nothing broken', async () => {
  await challenge('c1');
  await bug('1');
  await run(NOW, { DISCORD_NEWS_WEBHOOK: '', DISCORD_BUGS_WEBHOOK: 'https://evil.test/hook' });
  assert.deepEqual(posts, []);
  assert.deepEqual(logged, []);
});

test('every file of the server is published', () => {
  const listed = fs.readFileSync('deploy.mjs', 'utf8');
  for (const f of fs.readdirSync('src').filter((x) => x.endsWith('.js'))) {
    assert.ok(listed.includes(`'${f}'`), `${f} is missing in deploy.mjs`);
  }
});
