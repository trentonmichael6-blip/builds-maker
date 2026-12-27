/** Posts that call someone a cheater come down when they are reported. */
import { Miniflare } from 'miniflare';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import { after, before, beforeEach, test } from 'node:test';
import { accuses } from '../src/accuse.js';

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
    'reports',
    'comments',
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

test('knows a call-out from talk about a build', () => {
  for (const bad of [
    'Bob#1234 is cheating',
    'watch out for @some_guy, total hacker',
    'xXSlayerXx is a cheater',
    'Slayer99 was using aimbot',
    'cheater: Slayer99',
    'https://www.bungie.net/7/en/User/Profile/3/123 cheats',
  ]) {
    assert.ok(accuses(bad), bad);
  }
  for (const fine of [
    'This build feels like cheating',
    'It is basically a cheat code for Crucible',
    'Daybreak is a cheat code',
    'Everyone is cheating in Trials lately',
    'Bob#1234 has a great build',
    'Good against people who hack at you with swords',
    '',
    undefined,
  ]) {
    assert.ok(!accuses(fine), fine);
  }
});

test('one report takes it down, and the owner can put it back', async () => {
  const id = await post('b');
  const say = async (text) => (await call('POST', `/builds/${id}/comments`, { text }, 'b')).id;
  const report = (target, kind = 'comment') =>
    call('POST', '/reports', { kind, target, reason: 'x' }, 'c');
  const seen = async (c) =>
    (await call('GET', `/builds/${id}/comments`)).comments.some((x) => x.id === c && x.text);
  const bad = await say('Slayer99 is a cheater');
  const fine = await say('I do not like this one');
  assert.ok(await seen(bad));
  assert.equal((await report(bad)).status, 200);
  assert.equal((await report(fine)).status, 200);
  assert.ok(!(await seen(bad)));
  assert.ok(await seen(fine));
  const listed = (await call('GET', '/reports', undefined, 'a')).reports;
  assert.ok(listed.some((r) => r.target === bad && r.hidden));
  await call('PATCH', `/comments/${bad}`, { hidden: false }, 'a');
  assert.ok(await seen(bad));

  const named = await post('b', { title: 'Beat Slayer99', howTo: 'Slayer99 is hacking, use this' });
  await report(named, 'build');
  assert.equal((await call('GET', `/builds/${named}`)).status, 404);
  assert.equal((await call('GET', `/builds/${named}`, undefined, 'a')).hidden, true);
});
