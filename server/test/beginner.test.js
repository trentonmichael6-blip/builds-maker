/** Beginner friendly builds: nobody can give themselves the tag, and hard gear never gets it. */
import { Miniflare } from 'miniflare';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import { after, before, beforeEach, test } from 'node:test';
import { RESERVED } from '../src/beginner.js';
import { PAGES } from '../src/public/learn-pages.js';

const UC = `UC${'a'.repeat(22)}`;
const UC2 = `UC${'b'.repeat(22)}`;
const DAY = 86_400_000;
const FAR = 20 * 60_000;
const s = {};
let mf, web, db, feed, down, slow, asked, page;
const item = (name, itemType = 3) => ({ name, itemType, tier: 5 });
const names = {
  1: item('Easy Gun'),
  2: item('Raid Gun'),
  3: item('Mystery Gun'),
  4: item('Kepler Gun'),
  5: item('Lucky Gun'),
  7: item('Threadrunner', 16),
  8: item('Gunslinger', 16),
};
const how = {
  1: { title: 'Play Crucible matches', steps: [], gameText: 'Source: Complete Crucible matches.' },
  2: { title: 'Play the "Last Wish" raid', steps: [], gameText: 'Source: "Last Wish" Raid' },
  3: { title: "The game doesn't say where this drops", steps: [], unsure: true },
  4: { title: 'Explore Kepler', steps: [], gameText: 'Source: Exploring Kepler' },
  5: {
    title: 'Open Exotic Engrams',
    steps: [],
    gameText: 'Source: Exotic engrams; extremely rare world drops.',
  },
};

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
      const lite = /^\/lite\/(cards|items|how)\/(\d+)\.json/.exec(q.url);
      if (lite) {
        const n = Number(lite[2]);
        const size = { cards: 16, items: 256, how: 64 }[lite[1]];
        const table = lite[1] === 'how' ? how : names;
        r.end(
          JSON.stringify(
            Object.fromEntries(Object.entries(table).filter(([h]) => Number(h) % size === n)),
          ),
        );
        return;
      }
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
      LITE_URL: `${at}/lite/`,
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
    'beginner',
    'public_items',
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

const gear = (...hashes) => ({ loadout: { equipped: hashes.map((hash) => ({ hash })) } });
const sheet = {
  why: 'Shoot and throw',
  needs: [],
  free: true,
  simple: true,
  swaps: { 1: 'Any gun' },
};
const ask = (who, id, o = {}) => call('PUT', `/beginner/${id}`, { ...sheet, ...o }, who);
const tag = async (id) => (await call('GET', `/builds/${id}`)).beginner;

test('the owner decides, and the owner alone', async () => {
  const id = await post('b', gear(1, 8));
  assert.equal((await ask(null, id)).status, 401);
  assert.equal((await ask('c', id)).status, 403);
  assert.equal((await ask('b', id)).live, false);
  assert.equal(await tag(id), undefined);
  assert.equal((await call('POST', `/beginner/${id}`, { on: true }, 'b')).status, 403);
  assert.equal((await call('GET', '/beginner', undefined, 'b')).status, 403);
  assert.equal((await call('GET', `/beginner/${id}`, undefined, 'c')).status, 403);

  const list = await call('GET', '/beginner', undefined, 'a');
  assert.deepEqual([list.asked[0].build, list.asked[0].ok], [id, false]);
  assert.equal((await call('POST', `/beginner/${id}`, { on: true }, 'a')).status, 200);
  assert.deepEqual(await tag(id), {
    why: 'Shoot and throw',
    needs: [],
    free: true,
    swaps: { 1: 'Any gun' },
  });
  assert.deepEqual(
    (await call('GET', '/builds?beginner=1')).builds.map((b) => b.id),
    [id],
  );

  await call('POST', `/beginner/${id}`, { on: false }, 'a');
  assert.equal(await tag(id), undefined);
});

test('hard to get gear never gets it, not even from the owner', async () => {
  for (const hash of [2, 5]) {
    const id = await post('a', gear(1, hash));
    const r = await ask('a', id);
    assert.equal(r.status, 400);
    assert.match(r.error, /Raid Gun|Lucky Gun/);
    assert.equal((await call('POST', `/beginner/${id}`, { on: true }, 'a')).status, 400);
  }
});

test('free to play is only said when it is true', async () => {
  const strand = await post('a', gear(1, 7));
  await ask('a', strand);
  assert.deepEqual([(await tag(strand)).free, (await tag(strand)).needs], [false, ['lightfall']]);
  const kepler = await post('a', gear(4, 8));
  await ask('a', kepler, { needs: ['renegades', 'made-up'] });
  assert.deepEqual((await tag(kepler)).needs, ['edge-of-fate', 'renegades']);
  const unsure = await post('a', gear(3, 8));
  await ask('a', unsure, { free: false });
  assert.equal((await tag(unsure)).free, false);
  assert.deepEqual((await call('GET', `/beginner/${unsure}`, undefined, 'a')).found.unsure, [
    'Mystery Gun',
  ]);
});

test('new gear has to be checked again, new words do not', async () => {
  const id = await post('b', gear(1, 8));
  await ask('b', id);
  await call('POST', `/beginner/${id}`, { on: true }, 'a');
  const edit = (o) =>
    call(
      'PUT',
      `/builds/${id}`,
      { title: 'New', mode: 'PvP', classType: 1, summary: 'y', howTo: 'long words', ...o },
      'b',
    );
  assert.equal((await edit(gear(1, 8))).id, id);
  assert.ok(await tag(id));
  assert.equal((await edit(gear(3, 8))).id, id);
  assert.equal(await tag(id), undefined);
  await call('DELETE', `/builds/${id}`, undefined, 'b');
  assert.deepEqual(await sql('SELECT * FROM beginner'), []);
});

test('nobody can type the tag, or put links in the sheet', async () => {
  const id = await post('b', { ...gear(1), tags: ['Beginner friendly', 'Free to play', 'Solar'] });
  assert.deepEqual((await call('GET', `/builds/${id}`)).tags, ['Solar']);
  assert.ok(RESERVED.test('beginner-friendly'));
  assert.equal((await ask('b', id, { simple: false })).field, 'simple');
  assert.equal((await ask('b', id, { why: '' })).status, 400);
  assert.equal((await ask('b', id, { why: 'see https://evil.test' })).status, 400);
  assert.equal((await ask('b', id, { swaps: { 1: 'www.evil.test' } })).status, 400);
});

test('says what is still to be made', async () => {
  const names = async () =>
    (await call('GET', '/beginner', undefined, 'a')).missing.map(
      (m) => `${m.classType} ${m.kind}${m.free ? ' free' : ''}`,
    );
  assert.equal((await names()).length, 6);
  const id = await post('a', { ...gear(1, 7), mode: 'PvE' });
  await ask('a', id);
  assert.ok((await names()).includes('1 PvE free'));
  const free = await post('a', { ...gear(1, 8), mode: 'Raid' });
  await ask('a', free);
  assert.ok(!(await names()).some((n) => n.startsWith('1 PvE')));
});

test('an erased account takes its sheets along', async () => {
  const id = await post('b', gear(1));
  await ask('b', id);
  await call('DELETE', '/me', undefined, 'b');
  assert.deepEqual(await sql('SELECT * FROM beginner'), []);
});

test('the guides here are the ones on the site, each with its own page', async () => {
  assert.deepEqual(
    PAGES,
    JSON.parse(fs.readFileSync('../src/app/learn/content.json', 'utf8')).pages,
    'run node scripts/learn.mjs',
  );
  const get = async (path) => {
    const r = await mf.dispatchFetch(`https://api.test${path}`, { redirect: 'manual' });
    return { status: r.status, text: await r.text() };
  };
  const map = (await get('/sitemap.xml')).text;
  const titles = new Set();
  for (const path of ['/new-to-destiny', ...PAGES.map((p) => `/learn/${p.id}`)]) {
    const { status, text } = await get(path);
    assert.equal(status, 200, path);
    assert.ok(map.includes(`https://api.test${path}</loc>`), path);
    titles.add(
      /<title>(.*?)<\/title>/.exec(text)[1] + /name="description" content="(.*?)"/.exec(text)[1],
    );
  }
  assert.equal(titles.size, PAGES.length + 1);
  assert.equal((await get('/learn/nope')).status, 404);
  assert.equal((await get('/learn')).status, 301);
});
