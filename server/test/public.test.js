import { Miniflare } from 'miniflare';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import { after, before, test } from 'node:test';
import { changesPages } from '../src/public/data.js';
import { esc, html, jsonLd, slugify } from '../src/public/html.js';
import { ICON_VERSION } from '../src/public/icons.js';
import { API, codeFrom } from '../src/public/index.js';

let mf, db, files, liteCalls, liteDown, daybreak;
const ORIGIN = 'https://api.test';
const LONG = 'Stay behind cover, land your bursts, then fall back and heal before the next fight. ';

// Fatebringer 10, a legendary helmet 11, an exotic chest 12, perks 20 to 22
const lite = {
  cards: {
    10: {
      name: 'Fatebringer',
      type: 'Hand Cannon',
      itemType: 3,
      tier: 5,
      icon: '/common/destiny2_content/icons/a.jpg',
    },
    12: {
      name: "<Raiju's> Harness",
      type: 'Chest Armor',
      itemType: 2,
      tier: 6,
      cls: 1,
      icon: 'https://evil.test/x.png',
    },
    30: { name: 'Bygones', type: 'Pulse Rifle', itemType: 3, tier: 5 },
    31: { name: 'Knucklehead Radar', type: 'Helmet', itemType: 2, tier: 6, cls: 1 },
  },
  items: {
    30: { name: 'Bygones', type: 'Pulse Rifle', itemType: 3, tier: 5 },
    31: { name: 'Knucklehead Radar', type: 'Helmet', itemType: 2, tier: 6, cls: 1 },
    32: { name: 'Stopping Power', type: 'Trait', itemType: 19, plug: 'frames' },
    10: { name: 'Fatebringer', type: 'Hand Cannon', itemType: 3, tier: 5 },
    11: { name: 'Plain Hood', type: 'Helmet', itemType: 2, tier: 5 },
    12: { name: "<Raiju's> Harness", type: 'Chest Armor', itemType: 2, tier: 6 },
    20: { name: 'Explosive Payload', type: 'Trait', itemType: 19, plug: 'frames' },
    21: { name: 'Explosive Payload', type: 'Enhanced Trait', itemType: 19, plug: 'frames' },
    22: { name: 'Pretty Shader', type: 'Shader', itemType: 19, plug: 'shader' },
  },
  guns: {
    40: {
      slug: 'gridskipper',
      name: 'Gridskipper',
      main: 40,
      hashes: [40],
      frame: { name: 'Rapid-Fire Frame', desc: '[Disruption] Fires fast <b>.' },
      stats: [['Impact', 29]],
      columns: [
        {
          type: 'Trait',
          perks: [
            { h: 1, name: 'Keep Away' },
            { h: 2, name: 'Demolitionist' },
          ],
        },
        { type: 'Trait', perks: [{ h: 3, name: 'Headseeker', desc: 'More damage.' }] },
      ],
      pvp: { n: 3, pairs: [['Keep Away', 'Headseeker', 2]], perks: {} },
    },
  },
  how: {
    30: { title: 'Play Gambit', steps: ['Bank motes.'], vendors: [] },
    10: { title: 'Play the Vault of Glass raid', steps: ['Bring five friends.'], vendors: [] },
  },
};
const SHARDS = { cards: 16, items: 256, how: 64, guns: 128 };

const get = async (path, o = {}) => {
  const r = await mf.dispatchFetch(ORIGIN + path, { redirect: 'manual', ...o });
  return { status: r.status, headers: r.headers, text: await r.text() };
};
const api = async (method, path, body, who) => {
  const r = await mf.dispatchFetch(ORIGIN + path, {
    method,
    headers: who ? { Authorization: `Bearer ${who}` } : {},
    body: body && JSON.stringify(body),
  });
  return { status: r.status, ...(await r.json()) };
};
const post = async (o, who = 'one') => {
  const r = await api(
    'POST',
    '/builds',
    {
      title: 'Raid gun',
      mode: 'Raid',
      classType: 0,
      summary: 'Short',
      howTo: LONG,
      gear: ['Fatebringer', 'Plain Hood'],
      loadout: { equipped: [{ hash: 10 }, { hash: 11 }], mods: [] },
      details: { 10: { perks: [20, 22] } },
      ...o,
    },
    who,
  );
  assert.equal(r.status, 200, r.error);
  return r.id;
};
const locs = async () =>
  [...(await get('/sitemap.xml')).text.matchAll(/<loc>https:\/\/api\.test([^<]*)/g)].map(
    (m) => m[1],
  );

before(async () => {
  liteCalls = [];
  files = http
    .createServer((q, r) => {
      liteCalls.push(q.url);
      if (q.url === '/guns.json' && !liteDown) {
        r.end(
          JSON.stringify({
            types: ['Pulse Rifle'],
            list: [
              ['gridskipper', 'Gridskipper', 0, 5, 1, 'Void', '/common/x.png', 1, 40],
              ['old-thing', 'Old Thing', 0, 5, 1, 'Arc', '', 0, 41],
            ],
          }),
        );
        return;
      }
      const [, kind, n] = /^\/(\w+)\/(\d+)\.json$/.exec(q.url) ?? [];
      if (liteDown || !kind) {
        r.statusCode = 404;
        r.end();
        return;
      }
      r.setHeader('content-type', 'application/json');
      r.end(
        JSON.stringify(
          Object.fromEntries(
            Object.entries(lite[kind]).filter(([h]) => Number(h) % SHARDS[kind] === Number(n)),
          ),
        ),
      );
    })
    .listen(0);
  await new Promise((r) => files.once('listening', r));
  mf = new Miniflare({
    modules: true,
    modulesRoot: 'src',
    scriptPath: 'src/worker.js',
    modulesRules: [{ type: 'ESModule', include: ['**/*.js'] }],
    compatibilityDate: '2026-01-01',
    d1Databases: ['DB'],
    bindings: {
      ADMIN_ID: '1',
      SITE_ORIGIN: 'https://site.test',
      SITE_URL: 'https://site.test/builds-maker/',
      LITE_URL: `http://127.0.0.1:${files.address().port}/`,
      GOOGLE_SITE_VERIFICATION: '<meta name="google-site-verification" content="g-Code_1" />',
      BING_SITE_VERIFICATION: 'B1NG',
    },
  });
  db = await mf.getD1Database('DB');
  for (const sql of fs.readFileSync('schema.sql', 'utf8').split(';')) {
    if (sql.trim()) {
      await db.prepare(sql).run();
    }
  }
  const sha = async (s) =>
    [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))]
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  for (const [id, name, token] of [
    ['1', 'Owner#0001', 'one'],
    ['2', 'Regular#0002', 'two'],
    ['3', 'Trouble#0003', 'three'],
  ]) {
    await db.prepare('INSERT INTO users (id, name, created) VALUES (?, ?, 1)').bind(id, name).run();
    await db
      .prepare('INSERT INTO sessions (hash, user, expires) VALUES (?, ?, ?)')
      .bind(await sha(token), id, Date.now() + 1e9)
      .run();
  }
});
after(async () => {
  await mf.dispose();
  files.close();
});

test('escaping helpers', () => {
  const bad = `<b a="1" c='2'>&`;
  assert.equal(esc(bad), '&lt;b a=&quot;1&quot; c=&#39;2&#39;&gt;&amp;');
  assert.equal(
    String(html`<i>${[bad, html`<u>${bad}</u>`]}</i>`),
    `<i>${esc(bad)}<u>${esc(bad)}</u></i>`,
  );
  assert.equal(String(html`${false}${undefined}${0}`), '0');
  assert.ok(
    !String(jsonLd({ a: '</script><script>' }))
      .slice(35)
      .includes('<script'),
  );
  assert.equal(slugify("Felwinter's Lie"), 'felwinters-lie');
  assert.equal(slugify('</loc> É ../..'), 'loc-e');
  assert.equal(codeFrom('" onload="x'), undefined);
});

test('an empty site still has working pages', async () => {
  const home = await get('/');
  assert.equal(home.status, 200);
  assert.match(home.text, /No builds yet/);
  assert.equal((await get('/feed.xml')).status, 200);
  assert.deepEqual(
    (await locs()).filter((p) => !/^\/(?:learn\/|new-to-destiny$)/.test(p)),
    ['/', '/guns', '/guns/pulse-rifle', '/gun/gridskipper'],
  );
  assert.equal((await get('/b/starter-daybreak')).status, 404);
});

test('with one build, pages are real and linked', async () => {
  daybreak = await post({
    title: 'Daybreak',
    mode: 'PvP',
    classType: 1,
    gear: ['Bygones', 'Knucklehead Radar'],
    loadout: { equipped: [{ hash: 30 }, { hash: 31 }], mods: [] },
    details: { 30: { perks: [32] } },
  });
  const home = await get('/');
  assert.equal(home.status, 200);
  assert.match(home.headers.get('content-type'), /text\/html/);
  assert.match(home.headers.get('cache-control'), /max-age=300/);
  assert.match(home.text, /google-site-verification" content="g-Code_1"/);
  assert.match(home.text, /msvalidate\.01" content="B1NG"/);
  assert.match(home.text, /href="https:\/\/site\.test\/builds-maker\/builds"/);

  const csp = home.headers.get('content-security-policy');
  assert.match(csp, /default-src 'none'/);
  assert.ok(!csp.includes('unsafe'));
  const css = /<style>([\S\s]*?)<\/style>/.exec(home.text)[1];
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(css));
  assert.ok(csp.includes(`'sha256-${Buffer.from(d).toString('base64')}'`));

  const gun = await get('/gun/bygones');
  assert.match(gun.text, /<h1 class="">Bygones builds<\/h1>/);
  assert.match(gun.text.replace(/\s+/g, ' '), /1 build on Builds Maker uses Bygones\./);
  assert.match(gun.text, /Where to get Bygones/);
  assert.match(gun.text, /Stopping Power/);
  assert.equal((await get('/exotic/knucklehead-radar')).status, 200);
  assert.equal((await get('/pvp/hunter')).status, 200);

  // The same build is on /pvp and /hunter, so only one of the three goes to search
  const all = await locs();
  assert.ok(all.includes('/pvp/hunter') && !all.includes('/pvp') && !all.includes('/hunter'));
  assert.match(
    (await get('/hunter')).text,
    /rel="canonical" href="https:\/\/api\.test\/pvp\/hunter"/,
  );
});

test('every gun has a page, even before a build uses it', async () => {
  const gun = await get('/gun/gridskipper');
  assert.equal(gun.status, 200);
  assert.match(gun.text, /Best Gridskipper rolls/);
  assert.match(gun.text, /Keep Away<\/strong> and <strong>Headseeker/);
  assert.match(gun.text, /in 2 of 3 write-ups/);
  assert.match(gun.text, /Fires fast &lt;b&gt;\./);
  assert.ok(!gun.text.includes('[Disruption]') && !gun.text.includes('noindex'));
  assert.match(gun.text, /href="https:\/\/site\.test\/builds-maker\/guns\/gridskipper"/);
  assert.match((await get('/guns')).text, /Pulse Rifle <small>2</);
  const type = await get('/guns/pulse-rifle');
  assert.ok(type.text.includes('/gun/gridskipper') && type.text.includes('/gun/old-thing'));
  assert.equal((await get('/guns/laser')).status, 404);
});

test('nothing to show means 404', async () => {
  for (const path of [
    '/gun/gjallarhorn',
    '/gun/constructor',
    '/gun/__proto__',
    '/exotic/triumphal-anthem-grips',
    '/raid',
    '/pve/warlock',
    '/pvp/pve',
    '/game-setups',
    '/creator/2',
    '/creator/999',
    '/b/nothing',
    '/b',
    '/all-builds?page=2',
    '/all-builds?page=x',
    '/pvp/hunter/extra',
  ]) {
    const r = await get(path);
    assert.equal(r.status, 404, path);
    assert.match(r.text, /name="robots" content="noindex"/, path);
  }
});

test('one address per page', async () => {
  const moved = async (from, to) => {
    const r = await get(from);
    assert.equal(r.status, 301, from);
    assert.equal(r.headers.get('location'), ORIGIN + to);
  };
  await moved('/PvP/Hunter/', '/pvp/hunter');
  await moved(`/b/${daybreak}/old-name`, `/b/${daybreak}/daybreak`);
  await moved('/gun/knucklehead-radar', '/exotic/knucklehead-radar');
  const short = await get(`/b/${daybreak}`);
  assert.equal(short.status, 200);
  assert.ok(short.text.includes(`canonical" href="${ORIGIN}/b/${daybreak}/daybreak"`));
});

test('posted builds show up with real names, and text is escaped everywhere', async () => {
  const evil = `</script><img src=x onerror=alert(1)>"'&`;
  const id = await post({
    title: evil.slice(0, 60),
    summary: evil,
    why: evil,
    strengths: evil,
    swaps: evil,
    loadout: { equipped: [{ hash: 10 }, { hash: 11 }, { hash: 12 }], mods: [] },
  });
  const other = await post({ title: 'Second', details: { 10: { perks: [21] } } }, 'two');
  for (const path of [
    `/b/${id}`,
    '/',
    '/raid/titan',
    '/gun/fatebringer',
    '/creator/1',
    '/feed.xml',
    '/sitemap.xml',
  ]) {
    const r = await get(path);
    assert.equal(r.status, 200, path);
    assert.ok(!/<img src=x|<\/script><img|<Raiju/.test(r.text), path);
    assert.ok(!r.text.includes('evil.test'), path);
  }
  const b = await get(`/b/${id}`);
  const data = JSON.parse(/<script type="application\/ld\+json">(.*?)<\/script>/.exec(b.text)[1]);
  assert.equal(data['@graph'][0].description, evil);
  assert.equal(data['@graph'][0].author.name, 'Owner');
  assert.ok(
    b.text.includes('href="/gun/fatebringer"') && b.text.includes('href="/exotic/raijus-harness"'),
  );

  // Enhanced and normal count as one perk, shaders don't count
  const gun = await get('/gun/fatebringer');
  assert.match(gun.text, /Explosive Payload <small>2 of 2<\/small>/);
  assert.ok(!gun.text.includes('Pretty Shader'));
  assert.match(gun.text, /Play the Vault of Glass raid/);

  const all = await locs();
  assert.ok(all.includes(`/b/${other}/second`) && all.includes('/gun/fatebringer'));
  // Only creators get a page in search
  assert.ok(all.includes('/creator/1') && !all.includes('/creator/2'));
  assert.match((await get('/creator/2')).text, /content="noindex"/);
  assert.equal(all.length, new Set(all).size);
  for (const path of all) {
    const r = await get(path);
    assert.equal(r.status, 200, path);
    assert.ok(!r.text.includes('content="noindex"'), path);
    assert.ok(r.text.includes(`rel="canonical" href="${ORIGIN}${path}"`), path);
    assert.ok(!API.some((a) => path.startsWith(`/${a}`)), path);
  }
});

test('hidden, deleted and banned builds are gone from every page at once', async () => {
  const title = 'Vanishing act';
  const seen = async () => {
    const pages = [
      '/',
      '/gun/fatebringer',
      '/raid/titan',
      '/feed.xml',
      '/sitemap.xml',
      '/creator/3',
      '/all-builds',
    ];
    const texts = await Promise.all(pages.map((p) => get(p)));
    return texts.some((r) => /vanishing.act/i.test(r.text));
  };
  let id = await post({ title }, 'three');
  assert.ok(await seen());
  await api('PATCH', `/builds/${id}`, { hidden: true }, 'one');
  assert.ok(!(await seen()));
  assert.equal((await get(`/b/${id}`)).status, 410);
  assert.ok(!(await get(`/b/${id}`)).text.includes(title));
  await api('DELETE', `/builds/${id}`, undefined, 'one');
  assert.equal((await get(`/b/${id}`)).status, 404);

  id = await post({ title }, 'three');
  assert.ok(await seen());
  await api('POST', '/ban/3', {}, 'one');
  assert.ok(!(await seen()));
  // Even if one build is shown again, a banned person stays out
  await api('PATCH', `/builds/${id}`, { hidden: false }, 'one');
  assert.ok(!(await seen()));
  assert.equal((await get(`/b/${id}`)).status, 410);
  assert.equal((await get('/creator/3')).status, 404);
});

test('thin builds stay out of search but their link works', async () => {
  const id = await post({ title: 'Thin', howTo: 'Shoot' });
  assert.match((await get(`/b/${id}`)).text, /content="noindex"/);
  assert.ok(!(await locs()).some((p) => p.includes(id)));
});

test('item names are kept, and pages survive without them', async () => {
  const before = liteCalls.length;
  await get('/gun/fatebringer');
  assert.equal(liteCalls.length, before, 'names came from our own database');

  liteDown = true;
  const id = await post({
    title: 'New gun',
    gear: ['Brand New Gun'],
    loadout: { equipped: [{ hash: 77 }] },
  });
  assert.match((await get(`/b/${id}`)).text, /Brand New Gun/);
  const gun = await get('/gun/brand-new-gun');
  assert.equal(gun.status, 200);
  assert.match(gun.text, /content="noindex"/, 'a typed name is not proof the gun is real');
  assert.ok(!(await locs()).includes('/gun/brand-new-gun'));
  liteDown = false;
});

test('setups page', async () => {
  await api(
    'PUT',
    '/setups',
    {
      platform: 'PC',
      input: 'Mouse and keyboard',
      gpu: '<b>RTX',
      fpsPvp: 200,
      video: { shadow: 'Low' },
    },
    'one',
  );
  const r = await get('/game-setups');
  assert.equal(r.status, 200);
  assert.match(r.text, /&lt;b&gt;RTX/);
  assert.match(r.text, /Shadow quality<\/dt>\s*<dd>Low/);
  assert.match(r.text, /200 fps/);
});

test('robots, sitemap, feed, files, HEAD and ETag', async () => {
  const robots = await get('/robots.txt');
  assert.match(robots.text, /Sitemap: https:\/\/api\.test\/sitemap\.xml/);
  assert.match(robots.text, /Disallow: \/builds\n/);
  const atom = await get('/feed.xml');
  assert.match(atom.headers.get('content-type'), /atom\+xml/);
  assert.ok(atom.text.startsWith('<?xml'));
  assert.equal((await get('/archivo-narrow-700.woff2')).headers.get('content-type'), 'font/woff2');
  assert.equal((await get('/favicon.svg')).status, 200);
  assert.match((await get('/BingSiteAuth.xml')).text, /<user>B1NG<\/user>/);
  assert.equal((await get('/google0123456789abcdef.html')).status, 404);

  const page = await get('/pvp/hunter');
  const head = await get('/pvp/hunter', { method: 'HEAD' });
  assert.equal(head.status, 200);
  assert.equal(head.text, '');
  assert.equal(head.headers.get('etag'), page.headers.get('etag'));
  assert.equal((await get('/b/nothing', { method: 'HEAD' })).status, 404);
  const again = await get('/pvp/hunter', {
    headers: { 'If-None-Match': page.headers.get('etag') },
  });
  assert.equal(again.status, 304);
});

test('the JSON API is left alone', async () => {
  for (const path of ['/builds', '/setups', '/users/1', '/nope', '/me']) {
    assert.match((await get(path)).headers.get('content-type'), /application\/json/, path);
  }
  assert.equal((await get('/', { method: 'POST' })).status, 404);
  assert.match((await get('/', { method: 'POST' })).text, /Nothing here/);
  assert.ok(changesPages('PATCH', '/builds/abc') && changesPages('DELETE', '/me'));
  assert.ok(!changesPages('POST', '/builds/abc/vote') && !changesPages('GET', '/builds'));
});

test('a broken database says try later, not 404', async () => {
  await db.prepare('ALTER TABLE public_cache RENAME TO broken').run();
  const r = await get('/pvp/hunter');
  assert.equal(r.status, 503);
  assert.ok(r.headers.get('retry-after'));
  // Posting still works
  await post({ title: 'Still posts' }, 'two');
  await db.prepare('ALTER TABLE broken RENAME TO public_cache').run();
});

test('HTTP redirects anonymous pages only, preserving public pagination and build paths', async () => {
  for (const path of ['/', '/guns', '/b/abc/daybreak', '/all-builds?page=2', '/sitemap.xml']) {
    for (const method of ['GET', 'HEAD']) {
      const r = await mf.dispatchFetch('http://api.test' + path, { method, redirect: 'manual' });
      assert.equal(r.status, 301, path);
      assert.equal(r.headers.get('Location'), ORIGIN + path);
      assert.equal(r.headers.has('Strict-Transport-Security'), false);
    }
  }
});

test('no HTTP replay of writes, authentication, credentials or private queries', async () => {
  for (const [path, init] of [
    ['/auth', { method: 'POST', body: 'dummy' }],
    ['/builds', { method: 'POST' }],
    ['/auth', {}],
    ['/me', {}],
    ['/sync', {}],
    ['/overlay/private', {}],
    ['/guns', { method: 'PUT' }],
    ['/', { method: 'PATCH' }],
    ['/', { method: 'DELETE' }],
    ['/', { method: 'OPTIONS' }],
    ['/guns', { headers: { Authorization: 'Bearer dummy' } }],
    ['/b/abc', { headers: { Cookie: 'session=dummy' } }],
    ['/', { headers: { 'X-API-Key': 'dummy' } }],
    ['/?code=dummy', {}],
    ['/all-builds?page=2&token=dummy', {}],
  ]) {
    const r = await mf.dispatchFetch('http://api.test' + path, { ...init, redirect: 'manual' });
    assert.equal(r.status, 403, path);
    assert.equal(r.headers.has('Location'), false);
    assert.equal(r.headers.has('Strict-Transport-Security'), false);
    assert.equal(r.headers.get('Cache-Control'), 'no-store');
    assert.doesNotMatch(await r.text(), /dummy/);
  }
});

test('HSTS covers HTTPS pages, API, errors, preflight and cached responses', async () => {
  const first = await mf.dispatchFetch(ORIGIN + '/favicon.svg');
  for (const [path, init] of [
    ['/favicon.svg', {}],
    ['/builds', {}],
    ['/missing', {}],
    ['/auth', { method: 'OPTIONS' }],
    ['/favicon.svg', { headers: { 'If-None-Match': first.headers.get('ETag') } }],
  ]) {
    const r = await mf.dispatchFetch(ORIGIN + path, init);
    assert.equal(r.headers.get('Strict-Transport-Security'), 'max-age=300', path);
  }
  const local = await mf.dispatchFetch('http://localhost:8445/favicon.svg', { redirect: 'manual' });
  assert.equal(local.status, 200);
  assert.equal(local.headers.has('Strict-Transport-Security'), false);
});

test('icons: the site, the app list and the server all name files that exist', async () => {
  const page = await (await mf.dispatchFetch(ORIGIN + '/')).text();
  for (const [name, type, start] of [
    [`/icon-${ICON_VERSION}.svg`, 'image/svg+xml', '<svg'],
    [`/icon-${ICON_VERSION}.ico`, 'image/x-icon', '\0\0\u0001\0\u0003'],
    [`/icon-${ICON_VERSION}-180.png`, 'image/png', '\u0089PNG'],
  ]) {
    assert.ok(page.includes(`href="${name}"`), name);
    const r = await mf.dispatchFetch(ORIGIN + name);
    assert.equal(r.status, 200, name);
    assert.equal(r.headers.get('Content-Type'), type);
    assert.ok(
      Buffer.from(await r.arrayBuffer())
        .toString('latin1')
        .startsWith(start),
      name,
    );
  }
  for (const name of ['/favicon.ico', '/favicon.svg', '/apple-touch-icon.png']) {
    assert.equal((await mf.dispatchFetch(ORIGIN + name)).status, 200, name);
  }
  const root = new URL('../../', import.meta.url);
  for (const file of ['src/index.html', 'config/manifest-webapp.ts']) {
    const names = fs.readFileSync(new URL(file, root), 'utf8').match(/icon-\d+[\w-]*\.\w+/g);
    assert.equal(names.length, 3, file);
    for (const n of names) {
      assert.ok(fs.existsSync(new URL(`icons/app/${n}`, root)), `${file}: ${n}`);
    }
  }
});
