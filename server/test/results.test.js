/** Build results: which matches count, and the numbers that come out. */
import { Miniflare } from 'miniflare';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import { after, before, test } from 'node:test';

let mf, bungie, db;
let down = false;
const s = {};
const reports = {};
const GUN = 767170345;
const HEAVY = 3325463374;
const OTHER = 5;

/** kills: weapon hash -> kills */
const report = (id, { who = '900', win = true, kills = { [GUN]: 10 }, d = 5, ...o } = {}) => {
  const v = (value) => ({ basic: { value } });
  const total = Object.values(kills).reduce((a, b) => a + b, 0);
  reports[id] = {
    period: '2026-12-26T16:00:00Z',
    activityDetails: { modes: [5, 73], isPrivate: false, ...o.details },
    entries: [
      { player: { destinyUserInfo: { membershipId: '1' }, characterClass: 'Titan' }, values: {} },
      {
        player: { destinyUserInfo: { membershipId: who }, characterClass: o.cls ?? 'Hunter' },
        values: { kills: v(total), deaths: v(d), assists: v(2), standing: v(win ? 0 : 1) },
        extended: {
          weapons: Object.entries(kills).map(([h, n]) => ({
            referenceId: Number(h),
            values: { uniqueWeaponKills: v(n) },
          })),
        },
      },
    ],
  };
  return id;
};
async function call(method, path, body, who) {
  const r = await mf.dispatchFetch(`https://api.test${path}`, {
    method,
    headers: {
      'CF-Connecting-IP': crypto.randomUUID(),
      ...(who ? { Authorization: `Bearer ${s[who]}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: r.status, ...(await r.json()) };
}
const post = async (who, o = {}) =>
  (
    await call(
      'POST',
      '/builds',
      {
        title: 'Daybreak',
        mode: 'PvP',
        classType: 1,
        version: '4.1',
        summary: 'x',
        howTo: 'x',
        loadout: { equipped: [{ hash: GUN }, { hash: HEAVY }] },
        ...o,
      },
      who,
    )
  ).id;
const add = async (build, matches, who = 'a') =>
  call('POST', `/results/${build}`, { matches }, who);

before(async () => {
  bungie = http
    .createServer((q, r) => {
      r.setHeader('content-type', 'application/json');
      const id = /CarnageReport\/(\d+)\//.exec(q.url)?.[1];
      const user = /GetMembershipsById\/(\d+)\//.exec(q.url)?.[1];
      const who = /Bearer (\w)/.exec(q.headers.authorization ?? '')?.[1];
      r.end(
        JSON.stringify(
          down && id
            ? { ErrorCode: 5 }
            : id
              ? reports[id]
                ? { ErrorCode: 1, Response: reports[id] }
                : { ErrorCode: 1653 }
              : user
                ? {
                    ErrorCode: 1,
                    Response: { destinyMemberships: [{ membershipId: `90${user - 1}` }] },
                  }
                : {
                    ErrorCode: 1,
                    Response: {
                      bungieNetUser: { membershipId: who === 'a' ? '1' : '2', uniqueName: who },
                    },
                  },
        ),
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

test('only real matches with the build count', async () => {
  const build = await post('a');
  const r = await add(build, [
    report('100001'),
    report('100002', { win: false, kills: { [GUN]: 3, [OTHER]: 2 }, d: 10 }),
    report('100003', { kills: { [GUN]: 3, [OTHER]: 7 } }),
    report('100004', { who: '777' }),
    report('100005', { details: { isPrivate: true } }),
  ]);
  assert.deepEqual(r.results, {
    100001: 'counted',
    100002: 'counted',
    100003: 'guns',
    100004: 'player',
    100005: 'private',
  });
  const more = await add(build, [
    report('100006', { cls: 'Titan' }),
    report('100007', { details: { modes: [7] } }),
    report('100008', { kills: {} }),
    '100009',
  ]);
  assert.deepEqual(Object.values(more.results), ['class', 'mode', 'guns', 'player']);

  // The same match twice is still one match, on the version it was played with
  await db.prepare("UPDATE builds SET version = '4.2'").run();
  await add(build, ['100001']);
  const got = await call('GET', `/results/${build}`);
  assert.equal(got.total.matches, 2);
  assert.equal(got.total.wins, 1);
  assert.equal(got.total.k, 15);
  assert.equal(got.total.d, 15);
  assert.equal(got.author.matches, 2);
  assert.deepEqual(
    got.versions.map((v) => v.version),
    ['4.1'],
  );
  assert.equal(got.mine, 0, 'nobody is signed in');
  const [listed] = (await call('GET', '/builds')).builds;
  assert.equal(listed.stats.matches, 2);
  assert.ok(!('score' in listed.stats) && !('build' in listed.stats));
});

test('a match counts for one build per person', async () => {
  const one = await post('a');
  const two = await post('a', { title: 'Second' });
  await add(one, [report('200001')]);
  await add(two, ['200001']);
  assert.equal((await call('GET', `/results/${one}`)).total.matches, 0);
  assert.equal((await call('GET', `/results/${two}`)).total.matches, 1);
});

test('says when to try again, and checks what is sent', async () => {
  const build = await post('a');
  down = true;
  assert.deepEqual((await add(build, [report('300001')])).results, { 300001: 'later' });
  down = false;
  assert.equal((await add(build, ['300001'])).results['300001'], 'counted');
  assert.equal((await add(build, [])).status, 400);
  assert.equal((await add(build, ['1/../2'])).status, 400);
  assert.equal((await add(build, Array(6).fill('300001'))).status, 400);
  assert.equal((await add(build, ['300001'], null)).status, 401);
  assert.equal((await add('nope', ['300001'])).status, 404);
});

test('sorting needs enough matches, and leaving takes your matches along', async () => {
  const good = await post('b', { title: 'Proven' });
  const lucky = await post('b', { title: 'Lucky' });
  for (let i = 0; i < 10; i += 5) {
    await add(
      good,
      [0, 1, 2, 3, 4].map((n) => report(`4000${i + n}0`, { win: i + n < 7 })),
    );
  }
  await add(lucky, [report('410001', { who: '901' })], 'b');
  const order = (await call('GET', '/builds?sort=results')).builds.map((b) => b.title);
  assert.equal(order[0], 'Proven');
  assert.ok(order.includes('Lucky'));

  await call('DELETE', `/results/${good}`, undefined, 'a');
  assert.equal((await call('GET', `/results/${good}`)).total.matches, 0);
  assert.equal((await call('GET', `/builds/${good}`)).stats, undefined);
  await add(lucky, [report('410002')], 'a');
  await call('POST', '/ban/2', {}, 'a');
  const rows = await db.prepare('SELECT DISTINCT user FROM build_matches').all();
  assert.deepEqual(rows.results, [{ user: '1' }]);
});
