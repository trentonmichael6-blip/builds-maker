import { Miniflare } from 'miniflare';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import { after, before, beforeEach, test } from 'node:test';
import { PAINTER, localPainter } from '../painter/parts.mjs';
import { drawable } from '../src/public/previews.js';

const SITE = 'https://site.test/builds-maker/';
const MAIN = `${SITE}preview-1.jpg`;
const SHOT = '/common/destiny2_content/screenshots/1.jpg';
// 1x1 JPEG
const DOT = Buffer.from(
  '/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAAA//EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AN//Z',
  'base64',
);
const items = {
  11: { name: 'Fatebringer', type: 'Hand Cannon', itemType: 3, tier: 5 },
  12: { name: 'Celestial Nighthawk', type: 'Helmet', itemType: 2, tier: 6, shot: SHOT },
  13: { name: "Tommy's Matchbook", type: 'Auto Rifle', itemType: 3, tier: 6, shot: SHOT },
};
let mf;
let db;
let web;
let artDown = false;
let artAsked = [];

const run = (sql, ...a) =>
  db
    .prepare(sql)
    .bind(...a)
    .run();
const get = (path) => mf.dispatchFetch(`https://api.test${path}`, { redirect: 'manual' });
const head = async (path) => {
  const text = await (await get(path)).text();
  const tag = (name) =>
    new RegExp(`<meta (?:property|name)="${name}" content="([^"]*)"`)
      .exec(text)?.[1]
      .replaceAll('&#39;', "'")
      .replaceAll('&amp;', '&');
  return {
    image: tag('og:image'),
    alt: tag('og:image:alt'),
    card: tag('twitter:card'),
    xAlt: tag('twitter:image:alt'),
    text,
  };
};
const pathOf = (address) => {
  assert.match(address, /^https:\/\/api\.test\/i\//);
  return new URL(address).pathname;
};
const post = (id, o = {}) => {
  const b = { title: 'Daybreak', version: '4.2', mode: 'PvP', author: '1', hashes: [11, 12], ...o };
  const body = {
    summary: 'x',
    howTo: 'x',
    preview: SHOT,
    ...o.body,
    loadout: { equipped: b.hashes.map((hash) => ({ hash })), mods: [] },
  };
  return run(
    `INSERT INTO builds (id, author, title, version, mode, class, tags, body, search, created, updated)
     VALUES (?, ?, ?, ?, ?, 1, '[]', ?, '', 1, 1)`,
    id,
    b.author,
    b.title,
    b.version,
    b.mode,
    JSON.stringify(body),
  );
};

before(async () => {
  web = http
    .createServer((q, r) => {
      if (q.url.startsWith('/common/')) {
        artAsked.push(q.url);
        r.statusCode = artDown ? 404 : 200;
        r.end(artDown ? '<html>' : DOT);
        return;
      }
      r.setHeader('Content-Type', 'application/json');
      r.end(
        JSON.stringify(q.url.startsWith('/items/') || q.url.startsWith('/cards/') ? items : {}),
      );
    })
    .listen(0);
  const at = `http://127.0.0.1:${web.address().port}`;
  mf = new Miniflare({
    workers: [
      {
        name: 'api',
        modules: true,
        modulesRoot: 'src',
        scriptPath: 'src/worker.js',
        modulesRules: [{ type: 'ESModule', include: ['**/*.js'] }],
        compatibilityDate: '2026-01-01',
        d1Databases: ['DB'],
        durableObjects: {
          PAINTER: { className: 'Painter', scriptName: PAINTER, useSQLite: true },
        },
        bindings: {
          WEB_API_KEY: 'x',
          ADMIN_ID: '1',
          SITE_ORIGIN: 'https://site.test',
          SITE_URL: SITE,
          LITE_URL: `${at}/`,
        },
      },
      localPainter({ BUNGIE_ORIGIN: at }),
    ],
  });
  db = await mf.getD1Database('DB', 'api');
});
after(async () => {
  await mf.dispose();
  web.close();
});
beforeEach(async () => {
  for (const { name } of (
    await db
      .prepare(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite%' AND name NOT LIKE '\\_cf%' ESCAPE '\\'",
      )
      .all()
  ).results) {
    await run(`DROP TABLE "${name}"`);
  }
  for (const sql of fs.readFileSync('schema.sql', 'utf8').split(';')) {
    if (sql.trim()) {
      await db.prepare(sql).run();
    }
  }
  await run("INSERT INTO users (id, name, created) VALUES ('1', 'GhostGrip#0001', 1)");
  await run("INSERT INTO users (id, name, created) VALUES ('2', 'Sam#0002', 1)");
  artDown = false;
  artAsked = [];
});

/** Width and height from the JPEG itself */
async function picture(address) {
  const r = await get(pathOf(address));
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('Content-Type'), 'image/jpeg');
  const b = Buffer.from(await r.arrayBuffer());
  const at = b.indexOf(Buffer.from([0xff, 0xc0]));
  assert.deepEqual([b.readUInt16BE(at + 7), b.readUInt16BE(at + 5)], [1200, 630]);
  assert.ok(b.length < 300_000, `${b.length} bytes`);
  return b;
}
const goesToMain = async (path) => {
  const r = await get(path);
  assert.deepEqual([r.status, r.headers.get('Location')], [302, MAIN], path);
};

test('a build has its own picture, drawn once', async () => {
  await post('abc');
  const h = await head('/b/abc');
  assert.equal(h.card, 'summary_large_image');
  assert.equal(h.alt, 'Daybreak 4.2, Hunter PvP build with Celestial Nighthawk by GhostGrip');
  assert.equal(h.xAlt, h.alt);
  const first = await picture(h.image);
  assert.deepEqual(artAsked, [SHOT]);
  assert.deepEqual(await picture(h.image), first);
  assert.equal(artAsked.length, 1, 'the second one was saved');
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM previews').first()).n, 1);
});

test('a change gives it a new address, and votes do not', async () => {
  await post('abc');
  const was = (await head('/b/abc')).image;
  await run('UPDATE builds SET up = 50, comments = 9');
  assert.equal((await head('/b/abc')).image, was);
  for (const change of [
    "UPDATE builds SET version = '4.3'",
    "UPDATE builds SET title = 'Nightfall'",
    "UPDATE users SET name = 'Newname#1' WHERE id = '1'",
  ]) {
    const before = (await head('/b/abc')).image;
    await run(change);
    const now = (await head('/b/abc')).image;
    assert.notEqual(now, before, change);
    // The old address leads to the new picture
    const r = await get(pathOf(before));
    assert.deepEqual([r.status, r.headers.get('Location')], [302, now]);
  }
});

test('the score only shows once the video is out', async () => {
  await post('abc');
  await run(
    "INSERT INTO tested (challenge, build, version, score, updated) VALUES ('w', 'abc', '4.2', 8.5, 1)",
  );
  assert.doesNotMatch((await head('/b/abc')).alt, /tested/);
  await run(
    "INSERT INTO episodes (challenge, video, updated) VALUES ('w', 'https://youtu.be/x', 1)",
  );
  assert.match((await head('/b/abc')).alt, /tested 8\.5 out of 10/);
});

test('hidden, deleted and banned builds have no picture', async () => {
  await post('abc');
  const path = pathOf((await head('/b/abc')).image);
  assert.equal((await get(path)).status, 200);
  await run('UPDATE builds SET hidden = 1');
  await goesToMain(path);
  await run('UPDATE builds SET hidden = 0');
  await run("UPDATE users SET banned = 1 WHERE id = '1'");
  await goesToMain(path);
  await run('DELETE FROM builds');
  await goesToMain(path);
  for (const bad of [
    '',
    'nope',
    'b-abc-1.jpg',
    'q-abc-aaaaaaaaaaaa.jpg',
    "b-a'b-aaaaaaaaaaaa.jpg",
  ]) {
    await goesToMain(`/i/${bad}`);
  }
});

test('long names, odd letters and missing pictures still work', async () => {
  artDown = true;
  const names = [
    'Supercalifragilisticexpialidocious Everlasting Invisibility Loop Of Doom',
    'W'.repeat(60),
    '<script>&"\'</script>',
    'Ночной охотник',
    '𝓓𝓪𝔂𝓫𝓻𝓮𝓪𝓴 🔥🔥',
    'a\u0301e\u0301 \u202e x',
  ];
  for (const [i, title] of names.entries()) {
    await post(`n${i}`, { title, author: i % 2 ? '1' : '2' });
    await picture((await head(`/b/n${i}`)).image);
  }
  // Drawn without Bungie's picture, so it is tried again after a while
  const { until } = await db.prepare('SELECT MAX(until) AS until FROM previews').first();
  assert.ok(until < Date.now() + 3_700_000);
  // Nothing we can draw
  await post('jp', { title: '夜明けの狩人' });
  assert.equal((await head('/b/jp')).image, MAIN);
  // No exotic, no picture, no class or mode to name
  await post('bare', { hashes: [], mode: 'Any', body: { preview: undefined } });
  await picture((await head('/b/bare')).image);
});

test('text that can be drawn', () => {
  assert.equal(drawable('𝓓𝓪𝔂 🔥'), 'Day');
  assert.equal(drawable('🔥🔥'), '');
  assert.equal(drawable('夜明け ok'), '');
  assert.equal(drawable(undefined), '');
  assert.equal(drawable('  Tommy’s   Matchbook '), 'Tommy’s Matchbook');
});

const week = (id, from, settled, items = [{ name: "Tommy's Matchbook", hashes: [13] }]) =>
  run(
    `INSERT INTO challenges (id, title, rules, items, twists, starts, ends, created, settled)
     VALUES (?, 'Matchbook week', 'No super', ?, '[]', ?, ?, 1, ?)`,
    id,
    JSON.stringify(items),
    from,
    from + 7 * 86_400_000,
    settled,
  );

test("the wheel page has this week's exotic", async () => {
  assert.equal((await head('/exotic-wheel')).image, MAIN);
  await week('w1', Date.now() - 1000, 0);
  const h = await head('/exotic-wheel');
  assert.equal(h.alt, "This week’s exotic: Tommy's Matchbook. Build around this.");
  await picture(h.image);
  // Next week has another exotic
  await run('UPDATE challenges SET starts = 1, ends = 2');
  await goesToMain(pathOf(h.image));
});

test('weekly results have the top 5, without hidden builds or votes', async () => {
  const now = Date.now();
  await week('w1', now - 9 * 86_400_000, 1);
  for (let i = 1; i <= 6; i++) {
    await post(`t${i}`, { title: `Build ${i}`, author: '2' });
    await run(
      "INSERT INTO challenge_entries (challenge, user, build, created, up, place) VALUES ('w1', ?, ?, 1, 77, ?)",
      `u${i}`,
      `t${i}`,
      i,
    );
  }
  await run("UPDATE builds SET hidden = 1 WHERE id = 't2'");
  const h = await head('/top-5/w1');
  assert.equal(
    h.alt,
    'Top 5 builds: 1. Build 1 4.2, 3. Build 3 4.2, 4. Build 4 4.2, 5. Build 5 4.2',
  );
  assert.doesNotMatch(h.text, />77<|Build 2|Build 6/);
  await picture(h.image);
  assert.equal((await head('/top-5')).image, h.image, 'the newest one');
  assert.equal((await get('/top-5/none')).status, 404);
  // Not before the votes are counted
  await run('UPDATE challenges SET settled = 0');
  assert.equal((await get('/top-5/w1')).status, 404);
  await goesToMain(pathOf(h.image));
});

test('every other page has the main picture, and it exists', async () => {
  await post('abc');
  for (const path of ['/', '/all-builds', '/game-setups', '/creator/1', '/nothing-here/x']) {
    const r = await head(path);
    if (r.image) {
      assert.deepEqual([r.image, r.card], [MAIN, 'summary_large_image'], path);
      assert.ok(r.alt);
    }
  }
  assert.ok(fs.existsSync('../icons/preview-1.jpg'));
});

test('erasing an account or hiding a build removes its pictures', async () => {
  await post('abc');
  await post('def', { author: '2' });
  await picture((await head('/b/abc')).image);
  await picture((await head('/b/def')).image);
  const { forgetPreviews, forgetPreviewsPerson } = await import('../src/public/previews.js');
  const ctx = { q: (sql, ...a) => db.prepare(sql).bind(...a) };
  const left = async () =>
    (await db.prepare('SELECT key FROM previews ORDER BY key').all()).results.map((r) => r.key);
  await db.batch(forgetPreviewsPerson(ctx, '1'));
  assert.deepEqual(await left(), ['b-def']);
  await db.batch(forgetPreviews(ctx, 'def'));
  assert.deepEqual(await left(), []);
});
