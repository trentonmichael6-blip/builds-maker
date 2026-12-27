/** Videos from a channel, short links, and totals that say nothing about who. */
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
/** The check for new videos runs after the answer, so give it a moment. */
async function until(check) {
  for (let i = 0; i < 60; i++) {
    if (await check()) {
      return;
    }
    await new Promise((r) => setTimeout(r, 50));
  }
  assert.fail('waited too long');
}
const stale = () => sql('UPDATE channels SET checked = checked - ?', FAR);
const ids = (r) => r.videos.map((v) => v.id);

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

test('nothing set up gives nothing', async () => {
  assert.deepEqual(await call('GET', '/home'), {
    status: 200,
    owner: { id: '1', name: 'Person a' },
    channel: null,
    latest: null,
    builds: [],
  });
  assert.deepEqual((await call('GET', '/videos/1')).videos, []);
  assert.deepEqual((await call('GET', '/videos/nobody')).videos, []);
});

test('only creators can change videos, and only the owner can make links', async () => {
  for (const [who, status] of [
    [undefined, 401],
    ['b', 403],
  ]) {
    assert.equal(
      (await call('PUT', '/videos', { url: 'https://youtube.com/@name' }, who)).status,
      status,
    );
    assert.equal((await call('POST', '/videos', { url: vid(1) }, who)).status, status);
    assert.equal((await call('PATCH', `/videos/${vid(1)}`, { pinned: true }, who)).status, status);
    assert.equal((await call('DELETE', `/videos/${vid(1)}`, undefined, who)).status, status);
    assert.equal((await call('GET', '/links', undefined, who)).status, status);
    assert.equal((await call('PUT', '/links/ep1', { target: 'builds' }, who)).status, status);
    assert.equal((await call('DELETE', '/links/ep1', undefined, who)).status, status);
  }
  await call('POST', '/creators/2', { on: true }, 'a');
  assert.equal((await call('PUT', '/links/ep1', { target: 'builds' }, 'b')).status, 403);
  // A creator can't touch the owner's list
  await call('PUT', '/videos', { url: 'https://youtube.com/@name' }, 'a');
  assert.equal((await call('PATCH', `/videos/${vid(1)}`, { hidden: true }, 'b')).status, 404);
  assert.deepEqual(asked.length, 2);
});

test('finds the channel behind every kind of link', async () => {
  const r = await call('PUT', '/videos', { url: 'https://www.youtube.com/@Some.Name-1?si=x' }, 'a');
  assert.deepEqual(r.channel, { id: UC }, 'its own channel, not the first one on the page');
  assert.deepEqual(asked, ['/@Some.Name-1', `/feeds/videos.xml?channel_id=${UC}`]);
  const profile = () => sql('SELECT youtube FROM profiles');
  assert.deepEqual(await profile(), [{ youtube: 'https://www.youtube.com/@Some.Name-1' }]);

  asked = [];
  const direct = `https://youtube.com/channel/${UC2}/videos`;
  assert.deepEqual((await call('PUT', '/videos', { url: direct }, 'a')).channel, { id: UC2 });
  assert.deepEqual(asked, [`/feeds/videos.xml?channel_id=${UC2}`]);
  assert.equal((await profile())[0].youtube, 'https://www.youtube.com/@Some.Name-1', 'kept');

  await call('PUT', '/videos', { url: 'https://youtube.com/c/Some_Name' }, 'a');
  assert.ok(asked.includes('/c/Some_Name'));

  for (const url of [
    'https://example.com/@name',
    'https://youtube.com.example.com/@name',
    'https://youtube.com/watch?v=aaaaaaaaaaa',
    'https://youtube.com/channel/nope',
    'http://127.0.0.1/@x',
    'http://youtube.com/@name',
    'youtube.com/@name',
    '@../../x',
    5,
  ]) {
    assert.equal((await call('PUT', '/videos', { url }, 'a')).status, 400, String(url));
  }
  page = '<html>nothing useful "channelId":"UC"</html>';
  const lost = await call('PUT', '/videos', { url: 'https://youtube.com/@gone' }, 'a');
  assert.equal(lost.status, 422);
  assert.match(lost.error, /\/channel\//);
  assert.deepEqual((await call('GET', '/home')).channel, { id: UC }, 'the old one stays');

  const off = await call('PUT', '/videos', { url: '' }, 'a');
  assert.deepEqual([off.channel, off.videos], [null, []]);
});

test('reads odd titles as plain text', async () => {
  feed = feedOf(
    entry(9, {
      title: '&lt;script&gt;alert(1)&lt;/script&gt; &amp;lt; &#39;q&#39; &#x1F525; &quot;',
    }),
    entry(8, { title: '<![CDATA[Fire & <b>ice</b>]]>' }),
    entry(7, { title: `${'é'.repeat(500)}` }),
    entry(6, { title: '&#0;&#x202e;  a\n\tb &#xD800;' }),
    entry(5, { title: '' }),
    entry(4, { published: 'not a date' }),
    entry(3, { id: 'bad' }),
    entry(9, { title: 'Twice' }),
    '<entry><title>No video</title></entry>',
  );
  const { videos } = await call(
    'PUT',
    '/videos',
    { url: `https://youtube.com/channel/${UC}` },
    'a',
  );
  const title = Object.fromEntries(videos.map((v) => [v.id, v.title]));
  assert.equal(title[vid(9)], `<script>alert(1)</script> &lt; 'q' \u{1F525} "`);
  assert.equal(title[vid(8)], 'Fire & <b>ice</b>');
  assert.equal(title[vid(7)].length, 120);
  assert.equal(title[vid(6)], 'a b');
  assert.equal(title[vid(5)], 'Video');
  assert.equal(videos.length, 6);
  assert.ok(videos.every((v) => Number.isInteger(v.published) && v.published <= Date.now()));
});

test('the newest video shows, unless one is pinned or hidden', async () => {
  const { videos } = await call('PUT', '/videos', { url: 'https://youtube.com/@name' }, 'a');
  assert.deepEqual(ids({ videos }), [vid(3), vid(2), vid(1)]);
  assert.deepEqual(
    videos.map((v) => v.tall),
    [false, true, false],
  );
  const latest = async () => (await call('GET', '/home')).latest?.id;
  assert.equal(await latest(), vid(3));
  const change = (n, c) => call('PATCH', `/videos/${vid(n)}`, c, 'a');
  await change(3, { hidden: true });
  assert.equal(await latest(), vid(2));
  await change(1, { pinned: true });
  await change(2, { pinned: true });
  assert.equal(await latest(), vid(2));
  assert.equal((await sql('SELECT SUM(pinned) AS n FROM videos'))[0].n, 1, 'one pin at a time');
  await change(2, { hidden: true });
  assert.equal(await latest(), vid(1));
  await change(2, { pinned: true });
  assert.equal(await latest(), vid(2), 'pinning shows it again');
  await change(2, { pinned: false });
  assert.equal(await latest(), vid(2));

  // Only he sees which ones are hidden
  assert.deepEqual(ids(await call('GET', '/videos/1')), [vid(2), vid(1)]);
  assert.ok(!('hidden' in (await call('GET', '/videos/1')).videos[0]));
  const own = await call('GET', '/videos/1', undefined, 'a');
  assert.equal(own.videos.find((v) => v.id === vid(3)).hidden, true);

  assert.equal((await change(2, { hidden: 'yes' })).status, 400);
  assert.equal((await change(2, { hidden: true, pinned: true })).status, 400);
  assert.equal((await change(50, { hidden: true })).status, 404);
  assert.equal((await call('DELETE', `/videos/${vid(1)}`, undefined, 'a')).status, 400);
});

test('videos can be added by hand', async () => {
  await call('PUT', '/videos', { url: 'https://youtube.com/@name' }, 'a');
  const put = (url, title) => call('POST', '/videos', { url, title }, 'a');
  assert.equal((await put('https://youtu.be/handmade001?t=5', '')).status, 200);
  await put('https://www.youtube.com/shorts/handmade002', 'My own title');
  await put('https://www.youtube.com/watch?app=x&v=nothere0001');
  const { videos } = await call('GET', '/videos/1', undefined, 'a');
  const got = Object.fromEntries(videos.map((v) => [v.id, v]));
  assert.equal(got.handmade001.title, 'Asked <b>title</b>');
  assert.equal(got.handmade002.title, 'My own title');
  assert.equal(got.handmade002.tall, true);
  assert.equal(got.nothere0001.title, 'Video');
  assert.equal((await call('GET', '/home')).latest.id, vid(3), "the channel's newest still leads");
  for (const url of [
    '',
    'http://youtu.be/handmade001',
    'youtu.be/handmade001',
    'https://example.com/watch?v=aaaaaaaaaaa',
    'https://youtu.be/short',
  ]) {
    assert.equal((await put(url)).status, 400, url);
  }
  assert.equal((await call('DELETE', '/videos/handmade001', undefined, 'a')).status, 200);

  // Taking the channel off keeps them
  await call('PUT', '/videos', { url: '' }, 'a');
  assert.deepEqual(ids(await call('GET', '/videos/1')).toSorted(), ['handmade002', 'nothere0001']);
});

test('many visitors cause one check, and nobody waits for it', async () => {
  await call('PUT', '/videos', { url: `https://youtube.com/channel/${UC}` }, 'a');
  asked = [];
  await call('GET', '/home');
  assert.deepEqual(asked, [], 'checked a moment ago');

  feed = feedOf(entry(4), entry(3, { title: 'New name' }), entry(1));
  await stale();
  slow = 700;
  const start = Date.now();
  const all = await Promise.all(Array.from({ length: 12 }, () => call('GET', '/home')));
  assert.ok(Date.now() - start < 650, 'answered before YouTube did');
  assert.ok(all.every((r) => r.latest.id === vid(3)));
  await until(async () => (await call('GET', '/home')).latest.id === vid(4));
  assert.equal(asked.length, 1);
  const { videos } = await call('GET', '/videos/1');
  assert.deepEqual(ids({ videos }), [vid(4), vid(3), vid(1)], 'a deleted video goes away');
  assert.equal(videos[1].title, 'New name');
});

test('when YouTube is down, what is saved stays and it tries again in 5 minutes', async () => {
  await call('PUT', '/videos', { url: `https://youtube.com/channel/${UC}` }, 'a');
  for (const bad of ['down', 'odd', 'empty']) {
    down = bad === 'down';
    feed = bad === 'odd' ? '<html>Sorry</html>' : '<feed></feed>';
    await stale();
    asked = [];
    await call('GET', '/home');
    await until(() => asked.length === 1);
    await new Promise((r) => setTimeout(r, 100));
    assert.equal((await call('GET', '/home')).latest.id, vid(3), bad);
    assert.equal(asked.length, 1, 'not again right away');
    if (bad !== 'empty') {
      const [{ checked }] = await sql('SELECT checked FROM channels');
      const wait = checked + 15 * 60_000 - Date.now();
      assert.ok(wait > 4 * 60_000 && wait <= 5 * 60_000, bad);
    }
  }
});

test("shows the owner's own builds that have a YouTube video", async () => {
  const video = `https://youtu.be/${vid(1)}`;
  const one = await post('a', { video });
  await post('a', { title: 'No video' });
  await post('a', { title: 'Twitch', video: 'https://www.twitch.tv/videos/1' });
  const hidden = await post('a', { title: 'Hidden', video });
  await call('PATCH', `/builds/${hidden}`, { hidden: true }, 'a');
  await call('POST', '/creators/2', { on: true }, 'a');
  await post('b', { title: 'Not his', video });
  const { builds } = await call('GET', '/home');
  assert.deepEqual(
    builds.map((b) => b.id),
    [one],
  );
  assert.equal(builds[0].video, video);
  assert.equal(builds[0].author.name, 'Person a');
  assert.equal(builds[0].howTo, '', 'only what the row needs');
});

test('short links only open pages on this site', async () => {
  const put = (slug, target, o) => call('PUT', `/links/${slug}`, { target, ...o }, 'a');
  for (const target of [
    'builds',
    '/challenge',
    'wheel',
    'builds/ab12-c_d',
    'challenge/0a1b2c3d',
    'creators/123',
    'guns/ace-of-spades-1',
  ]) {
    assert.equal((await put('ep12', target)).status, 200, target);
    assert.equal((await call('GET', '/links/ep12')).target, target.replace(/^\//, ''));
  }
  for (const target of [
    '',
    'https://example.com',
    '//example.com',
    'javascript:alert(1)',
    'builds//x',
    'builds/../settings',
    'builds?x=1',
    'builds/x#y',
    'builds/%2e%2e',
    'settings',
    'creators/me',
    'builds/x/edit',
    'builds\\x',
    7,
  ]) {
    assert.equal((await put('ep12', target)).status, 400, String(target));
  }
  for (const slug of ['12', 'ep', 'Ep12', 'ep12345', 'ep12x', '-ep1', `${'e'.repeat(20)}1`]) {
    assert.equal((await put(slug, 'builds')).status, 400, slug);
    assert.equal((await call('GET', `/links/${slug}`)).status, 404, slug);
  }
  assert.equal((await put('ep12', 'builds', { video: 'https://example.com/x' })).status, 400);
  assert.equal((await put('ep12', 'builds', { label: 'x'.repeat(81) })).status, 400);
});

test('counts totals per day, and never the owner', async () => {
  await call('PUT', '/videos', { url: 'https://youtube.com/@name' }, 'a');
  const link = { target: 'challenge', video: `https://youtu.be/${vid(3)}`, label: 'Week 1' };
  await call('PUT', '/links/ep1', link, 'a');
  await call('GET', '/links/ep1');
  await call('GET', '/links/ep1', undefined, 'b');
  await call('GET', '/links/ep1', undefined, 'a');
  await call('GET', '/links/nope1');
  const click = (key, who) => call('POST', '/count', key, who, { 'Content-Type': 'text/plain' });
  for (const key of [vid(3), vid(3), 'subscribe']) {
    assert.deepEqual(await click(JSON.stringify({ key })), { status: 200, ok: true });
  }
  await click(JSON.stringify({ key: vid(3) }), 'a');
  for (const odd of [
    '{"key":"unknown0001"}',
    '{"key":5}',
    '{"key":"visit"}',
    'not json',
    'null',
    '',
    'x'.repeat(900),
  ]) {
    assert.deepEqual(await click(odd), { status: 200, ok: true }, 'ignored quietly');
  }
  const today = Math.floor(Date.now() / DAY);
  for (const [kind, key, day, n] of [
    ['visit', 'ep1', today - 6, 10],
    ['visit', 'ep1', today - 7, 100],
    ['youtube', vid(3), today - 30, 5],
  ]) {
    await sql('INSERT INTO counts VALUES (?, ?, ?, ?)', kind, key, day, n);
  }
  const got = await call('GET', '/links', undefined, 'a');
  const [{ created, ...row }] = got.links;
  assert.ok(created > 0);
  assert.deepEqual(row, {
    slug: 'ep1',
    target: 'challenge',
    video: vid(3),
    label: 'Week 1',
    visits: 112,
    visitsWeek: 12,
    clicks: 7,
    clicksWeek: 2,
  });
  assert.deepEqual(got.subscribe, { clicks: 1, clicksWeek: 1 });

  // Editing keeps the totals, deleting takes them along
  await call('PUT', '/links/ep1', { ...link, target: 'builds' }, 'a');
  assert.equal((await call('GET', '/links', undefined, 'a')).links[0].visits, 112);
  await call('DELETE', '/links/ep1', undefined, 'a');
  assert.deepEqual(await sql("SELECT * FROM counts WHERE kind = 'visit'"), []);
});

test('counts videos from links, builds and episodes too', async () => {
  await call('PUT', '/links/ep1', { target: 'builds', video: 'fromlink001' }, 'a');
  await post('a', { video: 'https://youtu.be/frombuild01' });
  await sql(
    'INSERT INTO episodes (challenge, video, updated) VALUES (?, ?, 1)',
    'c1',
    'https://youtu.be/fromepisode',
  );
  await call('POST', '/creators/2', { on: true }, 'a');
  await post('b', { video: 'https://youtu.be/someoneelse' });
  for (const key of ['fromlink001', 'frombuild01', 'fromepisode', 'someoneelse']) {
    await call('POST', '/count', { key });
  }
  assert.deepEqual(
    (await sql('SELECT key FROM counts ORDER BY key')).map((r) => r.key),
    ['frombuild01', 'fromepisode', 'fromlink001'],
  );
});

test('one address or one bad day cannot run the numbers up', async () => {
  const hit = (ip) =>
    call('POST', '/count', { key: 'subscribe' }, undefined, { 'CF-Connecting-IP': ip });
  await Promise.all(Array.from({ length: 40 }, () => hit('203.0.113.7')));
  const n = async () => (await sql('SELECT n FROM counts'))[0].n;
  assert.equal(await n(), 20);
  await hit('203.0.113.8');
  assert.equal(await n(), 21);
  await sql('UPDATE counts SET n = 10000');
  await hit('203.0.113.9');
  assert.equal(await n(), 10_000);

  // Nothing about the people behind it is anywhere in the database
  const columns = await sql("SELECT name FROM pragma_table_info('counts')");
  assert.deepEqual(
    columns.map((c) => c.name),
    ['kind', 'key', 'day', 'n'],
  );
  for (const { name } of await sql(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE '\\_%' ESCAPE '\\' AND name NOT LIKE 'sqlite%'",
  )) {
    assert.ok(!JSON.stringify(await sql(`SELECT * FROM ${name}`)).includes('203.0.113'), name);
  }
});

test('creators get a few links to known places', async () => {
  const put = (links, who = 'b') => call('PUT', '/videos/links', { links }, who);
  const twitch = { label: 'Twitch', url: 'https://www.twitch.tv/name' };
  assert.equal((await put([twitch], null)).status, 401);
  assert.equal((await put([twitch])).status, 403);
  await call('POST', '/creators/2', { on: true }, 'a');
  const four = [
    twitch,
    { label: 'Discord', url: 'https://discord.gg/abc' },
    { label: 'X', url: 'https://x.com/name' },
    { label: 'Bluesky', url: 'https://bsky.app/profile/name' },
  ];
  assert.deepEqual((await put(four)).links, four);
  const seen = await call('GET', '/videos/2');
  assert.deepEqual(seen.links, four);
  assert.equal(seen.owner, false);
  assert.equal((await call('GET', '/videos/1')).owner, true);
  for (const bad of [
    [...four, twitch],
    'x',
    [null],
    [{ label: '', url: twitch.url }],
    [{ label: 'x'.repeat(31), url: twitch.url }],
    ...[
      'http://twitch.tv/name',
      'https://example.com',
      'https://twitch.tv.example.com',
      'https://twitch.tv@example.com',
      'https://user@twitch.tv/x',
      'https://twitch.tv:8080/x',
      'javascript:alert(1)',
      'twitch.tv/name',
      '',
      5,
    ].map((url) => [{ label: 'Me', url }]),
  ]) {
    assert.equal((await put(bad)).status, 400, JSON.stringify(bad));
  }
  assert.deepEqual((await call('GET', '/videos/2')).links, four, 'a bad try changes nothing');
  assert.deepEqual((await put([])).links, []);
  assert.deepEqual(await sql('SELECT * FROM page_links'), []);
});

test('someone who stops being a creator keeps nothing public', async () => {
  await call('POST', '/creators/2', { on: true }, 'a');
  await call('PUT', '/videos', { url: 'https://youtube.com/@name' }, 'b');
  const links = [{ label: 'Twitch', url: 'https://twitch.tv/name' }];
  await call('PUT', '/videos/links', { links }, 'b');
  assert.equal((await call('GET', '/videos/2')).videos.length, 3);
  assert.equal((await call('GET', '/home')).latest, null, "the home page is only the owner's");
  await call('POST', '/creators/2', { on: false }, 'a');
  await stale();
  asked = [];
  const r = await call('GET', '/videos/2');
  assert.deepEqual([r.channel, r.videos, r.links], [null, [], []]);
  assert.deepEqual(asked, [], 'and YouTube is not asked for them');

  await call('POST', '/creators/2', { on: true }, 'a');
  await call('DELETE', '/me', undefined, 'b');
  assert.deepEqual(await sql('SELECT * FROM videos'), []);
  assert.deepEqual(await sql('SELECT * FROM channels'), []);
  assert.deepEqual(await sql('SELECT * FROM page_links'), []);
});
