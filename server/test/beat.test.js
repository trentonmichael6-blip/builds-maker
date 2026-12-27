/** Beat my score: who can set one, which matches count, and what gets erased. */
import { Miniflare } from 'miniflare';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import { after, before, test } from 'node:test';

const GUN = 767170345;
const OTHER = 5;
const HOUR = 3_600_000;
const START = Date.now();
let mf, bungie, db;
let down = false;
let hook;
const s = {};
const reports = {};
let next = 100_000;

/** Player "a" has the Destiny account 901, "b" has 902 and so on. A match an hour from now by default. */
function match(who, k, d, o = {}) {
  const id = String(next++);
  const v = (value) => ({ basic: { value } });
  const entry = (extra = {}) => ({
    player: {
      destinyUserInfo: { membershipId: `90${'abcd'.indexOf(who) + 1}` },
      characterClass: o.cls ?? 'Hunter',
    },
    values: {
      kills: v(k),
      deaths: v(d),
      assists: v(2),
      standing: v(o.lost ? 1 : 0),
      completed: v(o.left ? 0 : 1),
      completionReason: v(o.reason ?? 0),
      startSeconds: v(o.start ?? 0),
      timePlayedSeconds: v(o.played ?? 600),
      activityDurationSeconds: v(600),
      ...extra,
    },
    extended: { weapons: [{ referenceId: o.gun ?? GUN, values: { uniqueWeaponKills: v(k) } }] },
  });
  reports[id] = {
    period: new Date(o.at ?? START + HOUR).toISOString(),
    activityDetails: { mode: o.mode ?? 73, modes: o.modes ?? [5, 73], isPrivate: !!o.private },
    entries: o.twice ? [entry({ completed: v(0) }), entry()] : [entry()],
  };
  return id;
}
async function call(method, path, body, who) {
  const r = await mf.dispatchFetch(`https://api.test${path}`, {
    method,
    headers: {
      'CF-Connecting-IP': crypto.randomUUID(),
      ...(who ? { Authorization: `Bearer ${s[who]}` } : {}),
    },
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  });
  return { status: r.status, ...(await r.json()) };
}
const ok = async (...args) => {
  const r = await call(...args);
  assert.equal(r.status, 200, `${args[0]} ${args[1]}: ${r.error}`);
  return r;
};
const post = async (who = 'a', o = {}) =>
  (
    await ok(
      'POST',
      '/builds',
      {
        title: 'Daybreak',
        mode: 'PvP',
        classType: 1,
        version: '4.1',
        summary: 'x',
        howTo: 'x',
        loadout: { equipped: [{ hash: GUN }] },
        ...o,
      },
      who,
    )
  ).id;
const old = { at: START - HOUR };
/** A build with a score to beat, set by the site owner */
async function target(k = 20, d = 10, metric = 'kills', build = undefined) {
  build ??= await post();
  await ok('PUT', `/beat/${build}`, { match: match('a', k, d, old), metric }, 'a');
  return build;
}
const send = (build, who, ...matches) => call('POST', `/beat/${build}`, { matches }, who);
const get = (build, who) => ok('GET', `/beat/${build}`, undefined, who);
/** Sends one match and says why it didn't count */
const why = async (build, who, id) => Object.values((await send(build, who, id)).results)[0];

before(async () => {
  bungie = http
    .createServer(async (q, r) => {
      r.setHeader('content-type', 'application/json');
      const id = /CarnageReport\/(\d+)\//.exec(q.url)?.[1];
      const user = /GetMembershipsById\/(\d+)\//.exec(q.url)?.[1];
      const who = /Bearer (\w)/.exec(q.headers.authorization ?? '')?.[1];
      if (id && hook) {
        await hook();
      }
      if (id && down) {
        r.end(down);
        return;
      }
      r.end(
        JSON.stringify(
          id
            ? reports[id]
              ? { ErrorCode: 1, Response: reports[id] }
              : { ErrorCode: 1653 }
            : user
              ? { ErrorCode: 1, Response: { destinyMemberships: [{ membershipId: `90${user}` }] } }
              : {
                  ErrorCode: 1,
                  Response: {
                    bungieNetUser: {
                      membershipId: String('abcd'.indexOf(who) + 1),
                      uniqueName: `Person ${who}#0001`,
                    },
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
  for (const who of 'abcd') {
    s[who] = (await call('POST', '/auth', { token: who })).session;
  }
});
after(async () => {
  await mf.dispose();
  bungie.close();
});

test('a score, tries, the order and ties', async () => {
  const build = await post();
  const none = await get(build);
  assert.deepEqual([none.target, none.canSet, none.top], [null, false, []]);
  assert.equal((await get(build, 'a')).canSet, true);
  await target(20, 10, 'kills', build);

  const first = await get(build);
  assert.equal(first.target.score, 20);
  assert.equal(first.target.user.name, 'Person a#0001');
  assert.equal(first.target.version, '4.1');
  assert.ok(!('taken' in first) && !('match' in first.target));

  // The best of a batch is kept, a worse one later changes nothing, a better one replaces it
  let r = await send(build, 'b', match('b', 12, 1), match('b', 20, 9), match('b', 15, 1));
  assert.deepEqual(Object.values(r.results), ['counted', 'counted', 'counted']);
  assert.deepEqual([r.best.score, r.saved, r.state.beaten], [20, true, 0], 'a tie is not a win');
  r = await send(build, 'b', match('b', 19, 0));
  assert.deepEqual([r.saved, r.state.mine.score], [false, 20]);
  const winner = match('b', 25, 5, { at: START + 3 * HOUR });
  r = await send(build, 'b', winner, winner);
  assert.deepEqual([r.saved, r.state.beaten, r.state.tried, r.state.mine.place], [true, 1, 1, 1]);
  assert.equal((await send(build, 'b', winner)).saved, false, 'the same match again');

  // Same kills: whoever did it first is ahead
  await send(build, 'c', match('c', 25, 9, { at: START + 2 * HOUR }));
  await send(build, 'd', match('d', 25, 9, { at: START + 2 * HOUR }));
  const now = await get(build, 'b');
  assert.deepEqual(
    now.top.map((t) => t.user.id),
    ['3', '4', '2'],
  );
  assert.equal(now.mine.place, 3);
  assert.equal((await get(build, 'd')).mine.place, 2);

  // Nobody's tries change how the build itself does
  assert.equal((await ok('GET', `/results/${build}`)).total.matches, 0);

  await ok('DELETE', `/beat/${build}/me`, undefined, 'b');
  assert.deepEqual([(await get(build, 'b')).mine, (await get(build)).tried], [null, 2]);
});

test('K/D: no deaths, few kills, and rounding', async () => {
  const build = await target(20, 10, 'kd');
  assert.equal(await why(build, 'b', match('b', 1, 0)), 'kills');
  assert.equal(await why(build, 'b', match('b', 9, 0)), 'kills');
  const r = await send(build, 'b', match('b', 10, 0));
  assert.deepEqual([r.best.score, r.state.beaten], [10, 1]);
  // 2.004 looks like 2.00, so it is a tie and not a win
  const same = await send(build, 'c', match('c', 501, 250));
  assert.deepEqual([same.best.score, same.state.beaten], [2, 1]);

  const strict = await post();
  const put = (m, metric) => call('PUT', `/beat/${strict}`, { match: m, metric }, 'a');
  assert.equal((await put(match('a', 9, 0, old), 'kd')).status, 400);
  const run = await post('a', { mode: 'PvE' });
  const pve = match('a', 90, 0, { ...old, mode: 3, modes: [7, 3] });
  const set = (metric) => call('PUT', `/beat/${run}`, { match: pve, metric }, 'a');
  assert.match((await set('kd')).error, /kills/);
  assert.equal((await set('kills')).status, 200);
  const failed = match('b', 200, 0, { mode: 3, modes: [7, 3], reason: 2 });
  assert.equal(await why(run, 'b', failed), 'part');
});

test('what does not count', async () => {
  const build = await target();
  const bad = {
    player: match('c', 50, 1),
    private: match('b', 50, 1, { private: true }),
    playlist: match('b', 50, 1, { mode: 84, modes: [5, 84] }),
    mode: match('b', 50, 1, { mode: 3, modes: [7, 3] }),
    before: match('b', 50, 1, old),
    class: match('b', 50, 1, { cls: 'Titan' }),
    guns: match('b', 50, 1, { gun: OTHER }),
  };
  for (const [reason, id] of Object.entries(bad)) {
    assert.equal(await why(build, 'b', id), reason);
  }
  for (const o of [{ left: true }, { start: 300, played: 300 }, { played: 200 }, { twice: true }]) {
    assert.equal(await why(build, 'b', match('b', 50, 1, o)), 'part');
  }
  assert.equal(await why(build, 'b', '99999999'), 'player', 'no such match');
  assert.equal((await get(build)).tried, 0);
  assert.equal((await send(build, 'a', match('a', 99, 1))).status, 400, 'his own score');

  // Once per person, on one build
  const id = match('b', 30, 1);
  assert.equal(await why(build, 'b', id), 'counted');
  assert.equal(await why(await target(), 'b', id), 'used');
});

test('odd requests get an answer, not a crash', async () => {
  const build = await target();
  for (const body of ['null', '[]', '{', '"x"', '7', '{"matches":null}', '{"matches":{}}']) {
    assert.equal((await call('POST', `/beat/${build}`, body, 'b')).status, 400, body);
    assert.equal((await call('PUT', `/beat/${build}`, body, 'a')).status, 400, body);
  }
  for (const m of [[], [1], ['1/../2'], [null], Array(6).fill('100000')]) {
    assert.equal((await call('POST', `/beat/${build}`, { matches: m }, 'b')).status, 400);
  }
  assert.equal(
    (await call('PUT', `/beat/${build}`, { match: '100000', metric: 'constructor' }, 'a')).status,
    400,
  );
  assert.equal((await send(build, null, '100000')).status, 401);
  assert.equal((await send('nope', 'b', '100000')).status, 404);
  assert.equal((await call('GET', '/beat')).status, 404);
  assert.equal((await call('PATCH', `/beat/${build}`, {}, 'a')).status, 404);
  assert.equal((await call('DELETE', `/beat/${build}`, undefined, 'a')).status, 404);

  // Armor only: no gun can get a kill, so nothing counts
  const bare = await post('a', { loadout: { equipped: [{ hash: 12 }] } });
  const r = await call(
    'PUT',
    `/beat/${bare}`,
    { match: match('a', 9, 1, old), metric: 'kills' },
    'a',
  );
  assert.equal(r.status, 400);
});

test('Bungie errors ask to try again', async () => {
  const build = await target();
  const id = match('b', 30, 1);
  for (const answer of ['{"ErrorCode":5}', 'null', '<html>', '{"ErrorCode":1}', '{}']) {
    down = answer;
    assert.equal(await why(build, 'b', id), 'later', answer);
    const put = await call(
      'PUT',
      `/beat/${build}`,
      { match: match('a', 9, 1), metric: 'kills' },
      'a',
    );
    assert.equal(put.status, 502);
  }
  down = '{"ErrorCode":1,"Response":{}}';
  assert.equal(await why(build, 'b', id), 'mode', 'a report with nothing in it');
  down = false;
  assert.equal(await why(build, 'b', id), 'counted');
});

test('who can set one, and starting over', async () => {
  const build = await post('b');
  const mine = match('b', 12, 3, old);
  const put = (who, m, o) =>
    call('PUT', `/beat/${build}`, { match: m, metric: 'kills', ...o }, who);
  assert.equal((await put('b', mine)).status, 403, 'not a creator');
  await ok('POST', '/creators/2', { on: true }, 'a');
  assert.equal((await put('b', match('a', 12, 3, old))).status, 400, "someone else's match");
  assert.equal((await put('b', mine)).status, 200);
  assert.equal((await put('c', mine)).status, 403);
  const others = await post('c');
  assert.equal(
    (await call('PUT', `/beat/${others}`, { match: mine, metric: 'kills' }, 'b')).status,
    403,
    "a creator on someone else's build",
  );

  // The owner replaces it, after a yes. The creator can't take that one back.
  await send(build, 'c', match('c', 15, 3));
  const his = match('a', 14, 3, old);
  const asked = await put('a', his);
  assert.equal(asked.status, 409);
  assert.match(asked.error, /1 so far/);
  assert.equal((await get(build)).tried, 1);
  assert.equal((await put('a', his, { clear: true })).tried, 0);
  assert.equal((await put('b', mine, { clear: true })).status, 403);
  assert.equal((await call('DELETE', `/beat/${build}/target`, undefined, 'b')).status, 403);

  // Saving the same thing keeps every try, and so does editing the build
  await send(build, 'c', match('c', 15, 3));
  assert.equal((await put('a', his)).tried, 1);
  await db.prepare("UPDATE builds SET version = '5.0' WHERE id = ?").bind(build).run();
  const after = await get(build);
  assert.deepEqual([after.tried, after.target.version], [1, '4.1']);

  assert.equal((await ok('DELETE', `/beat/${build}/target`, undefined, 'a')).target, null);
  assert.equal(
    (await db.prepare('SELECT * FROM beat_scores WHERE build = ?').bind(build).all()).results
      .length,
    0,
  );
});

test('the owner takes a try off', async () => {
  const build = await target();
  await send(build, 'b', match('b', 99, 0));
  assert.equal((await call('DELETE', `/beat/${build}/2`, undefined, 'c')).status, 403);
  let r = await ok('DELETE', `/beat/${build}/2`, undefined, 'a');
  assert.deepEqual([r.tried, r.beaten, r.top], [0, 0, []]);
  assert.deepEqual(r.taken, [{ user: { id: '2', name: 'Person b#0001' }, score: 99 }]);
  // It can't be sent again, and taking your own off doesn't get around that
  await ok('DELETE', `/beat/${build}/me`, undefined, 'b');
  assert.equal((await send(build, 'b', match('b', 98, 0))).status, 403);
  r = await get(build, 'b');
  assert.deepEqual([r.mine, r.off, 'taken' in r], [null, true, false]);
  r = await ok('PUT', `/beat/${build}/2`, {}, 'a');
  assert.deepEqual([r.tried, r.top[0].score], [1, 99]);
});

test('the score changes while a try is being checked', async () => {
  for (const change of [
    (b) => ok('DELETE', `/beat/${b}/target`, undefined, 'a'),
    (b) =>
      db.prepare('UPDATE beat_targets SET created = created + 1 WHERE build = ?').bind(b).run(),
  ]) {
    const build = await target();
    hook = () => {
      hook = undefined;
      return change(build);
    };
    const r = await send(build, 'b', match('b', 50, 1));
    assert.equal(r.status, 409);
    assert.equal((await get(build)).tried, 0);
  }
  // Two builds at once with one match: only one gets it
  const [one, two] = [await target(), await target()];
  const id = match('b', 50, 1);
  await Promise.all([send(one, 'b', id), send(two, 'b', id)]);
  assert.equal((await get(one)).tried + (await get(two)).tried, 1);
});

test('hidden builds, bans and leaving', async () => {
  const build = await target();
  await send(build, 'c', match('c', 30, 1));
  await ok('PATCH', `/builds/${build}`, { hidden: true }, 'a');
  assert.equal((await call('GET', `/beat/${build}`)).status, 404);
  assert.equal((await send(build, 'b', match('b', 50, 1))).status, 404);
  await ok('PATCH', `/builds/${build}`, { hidden: false }, 'a');
  assert.equal((await get(build)).tried, 1, 'it all comes back');

  // Leaving takes your tries along. A deleted build takes everyone's.
  await ok('DELETE', '/me', undefined, 'c');
  assert.equal((await get(build)).tried, 0);
  s.c = (await call('POST', '/auth', { token: 'c' })).session;

  await ok('POST', '/creators/4', { on: true }, 'a');
  const theirs = await post('d');
  await ok('PUT', `/beat/${theirs}`, { match: match('d', 5, 1, old), metric: 'kills' }, 'd');
  await send(theirs, 'c', match('c', 9, 1));
  await send(build, 'd', match('d', 9, 1));
  await ok('POST', '/ban/4', {}, 'a');
  assert.equal((await get(build)).tried, 0);
  const left = async (table, id) =>
    (await db.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE build = ?`).bind(id).first()).n;
  assert.deepEqual([await left('beat_targets', theirs), await left('beat_scores', theirs)], [0, 0]);

  await send(build, 'c', match('c', 9, 1));
  await ok('DELETE', `/builds/${build}`, undefined, 'a');
  assert.deepEqual([await left('beat_targets', build), await left('beat_scores', build)], [0, 0]);
});

test('a day has a limit', async () => {
  const build = await target();
  let last;
  for (let i = 0; i < 21 && last?.status !== 429; i++) {
    last = await send(build, 'c', ...Array.from({ length: 5 }, () => match('c', 1, 1)));
  }
  assert.equal(last.status, 429);
});
