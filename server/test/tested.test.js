/** Scores for the top 5, the owner's picks, the season table and "featured in a video". */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { WEEK } from '../src/challenge.js';
import { SEASON_ONE, honors, isYoutube, seasonOf } from '../src/tested.js';
import { call, db, enterAll, finish, ok, out, placesIn, plan, post, run } from './world.js';

const VIDEO = 'https://youtu.be/abcdefghijk';
const put = (id, body, who = 1) => call('PUT', `/tested/${id}`, body, who);
const week = (id, who) => ok('GET', `/tested/${id}`, undefined, who);
/** A finished challenge with these points */
async function done(points) {
  const id = await plan();
  const b = await enterAll(id, points);
  await finish(id);
  await ok('GET', '/hub');
  return [id, b];
}
/** Make room for another challenge in the same week. */
const shift = (id, weeks) =>
  run(
    'UPDATE challenges SET starts = starts - ?2, ends = ends - ?2 WHERE id = ?1',
    id,
    weeks * WEEK,
  );
const told = async (who) =>
  (await ok('GET', '/notes', undefined, who)).notes.filter((n) => n.kind === 'tested');

test('YouTube links', () => {
  for (const good of [
    VIDEO,
    `${VIDEO}?si=x`,
    'https://www.youtube.com/watch?v=abcdefghijk&t=5s',
    'https://m.youtube.com/shorts/abcdefghijk',
    'https://youtube.com/live/abcdefghijk',
  ]) {
    assert.ok(isYoutube(good), good);
  }
  for (const bad of [
    'abcdefghijk',
    'http://youtu.be/abcdefghijk',
    'https://youtu.be/short',
    'https://youtube.com/@someone',
    'https://youtube.com.evil.test/watch?v=abcdefghijk',
    'https://evil.test/youtu.be/abcdefghijk',
    'javascript:alert(1)',
  ]) {
    assert.ok(!isYoutube(bad), bad);
  }
});

test('only the owner, only after the end, only valid numbers', async () => {
  const open = await plan();
  assert.equal((await put(open, { video: VIDEO })).status, 404, 'still running');
  assert.equal((await call('GET', `/tested/${open}`)).status, 404);
  await finish(open);
  assert.equal((await put(open, { video: VIDEO }, 2)).status, 403);
  assert.equal((await put(open, { video: VIDEO }, null)).status, 401);
  assert.equal((await put('nope', { video: VIDEO })).status, 404);
  await shift(open, 1);
  const [id, b] = await done({ 2: 2, 3: 0 });
  assert.equal((await put(id, { video: 'https://twitch.tv/x' })).status, 400);
  const bad = async (o) => {
    const r = await put(id, { builds: [{ build: b[2], ...o }] });
    assert.equal(r.status, 400, JSON.stringify(o));
  };
  for (const o of [
    { score: 0.5 },
    { score: 10.5 },
    { score: 7.25 },
    { score: '7' },
    { verdict: 'x'.repeat(301) },
    { verdict: 5 },
    { start: -1 },
    { start: 43_201 },
    { start: 1.5 },
    { matches: -1 },
    { k: 100_000 },
    { matches: 3, wins: 4 },
  ]) {
    await bad(o);
  }
  assert.equal((await put(id, { builds: 'x' })).status, 400);
  assert.equal((await put(id, { builds: [null] })).status, 400);
  assert.equal(
    (await put(id, { builds: [{ build: b[3], score: 5 }] })).status,
    400,
    'got no votes, so it has to be a pick',
  );
  const n = await db.prepare('SELECT COUNT(*) AS n FROM tested').first();
  assert.equal(n.n, 0, 'nothing half saved');
});

test('scores show up, and only the fields sent change', async () => {
  const [id, b] = await done({ 2: 3, 3: 2, 4: 1 });
  assert.deepEqual((await ok('GET', '/tested')).weeks, []);
  const empty = (await week(id)).builds[0];
  assert.deepEqual(
    [empty.place, empty.pick, empty.score, empty.verdict, empty.start, empty.wins],
    [1, false, null, '', null, null],
  );
  let r = await put(id, {
    video: VIDEO,
    title: 'Episode 1',
    builds: [
      { build: b[2], score: 8.5, verdict: 'Great', start: 75, matches: 10, wins: 7 },
      { build: b[4], score: 4 },
    ],
  });
  assert.equal(r.status, 200, r.error);
  assert.deepEqual(
    r.builds.map((x) => [x.place, x.score]),
    [
      [1, 8.5],
      [2, null],
      [3, 4],
    ],
  );
  r = await put(id, { builds: [{ build: b[2], verdict: 'Better', wins: null }] });
  assert.deepEqual(
    [r.video, r.title, r.builds[0].score, r.builds[0].verdict, r.builds[0].start, r.builds[0].wins],
    [VIDEO, 'Episode 1', 8.5, 'Better', 75, null],
  );
  // Wins are checked against what is saved already
  assert.equal((await put(id, { builds: [{ build: b[2], wins: 11 }] })).status, 400);
  const list = await ok('GET', '/tested');
  assert.deepEqual(list.by, { id: '1', name: 'Guardian1' });
  assert.equal(list.weeks[0].challenge.title, 'Gun week');
  assert.equal(list.weeks[0].builds[0].look.summary, 'Slide and shoot.');
  assert.equal(list.more, false);
  await ok(
    'PUT',
    `/tested/${id}`,
    {
      video: '',
      builds: [
        { build: b[2], score: null },
        { build: b[4], score: null },
      ],
    },
    1,
  );
  assert.deepEqual((await ok('GET', '/tested')).weeks, []);
});

test('picks fill up to 5, and never past it', async () => {
  const [id, b] = await done({ 2: 3, 3: 2, 4: 1, 5: 0 });
  const other = await post(6, 'Never entered');
  const third = await post(7, 'One too many');
  let r = await put(id, {
    builds: [
      { build: b[5], pick: true, score: 6 },
      { build: other, pick: true },
    ],
  });
  assert.equal(r.status, 200, r.error);
  assert.deepEqual(
    r.builds.map((x) => [x.build.id, x.place, x.pick]),
    [
      [b[2], 1, false],
      [b[3], 2, false],
      [b[4], 3, false],
      [b[5], null, true],
      [other, null, true],
    ],
  );
  assert.match((await put(id, { builds: [{ build: third, pick: true }] })).error, /5 builds/);
  // Swapping one out in the same save is fine
  r = await put(id, {
    builds: [
      { build: other, pick: false },
      { build: third, pick: true },
    ],
  });
  assert.equal(r.status, 200, r.error);
  assert.equal((await put(id, { builds: [{ build: 'nope', pick: true }] })).status, 404);
  // A build from the top 5 can't be taken out this way
  r = await put(id, { builds: [{ build: b[2], pick: false }] });
  assert.equal(r.builds.length, 5);
  assert.equal((await ok('GET', '/season')).rows.length, 3, 'picks give no points');
  // No entries at all: everything is a pick
  await shift(id, 1);
  const [none] = await done({});
  r = await put(none, { builds: [{ build: other, pick: true, score: 9 }] });
  assert.equal(r.builds.length, 1);
  assert.equal((await ok('GET', '/tested', undefined, 1)).weeks.length, 2);

  // Nobody else sees any of it until there is a video
  for (const who of [undefined, 6]) {
    assert.deepEqual((await ok('GET', '/tested', undefined, who)).weeks, []);
    assert.equal((await week(none, who)).builds[0].score, null);
  }
  await put(none, { video: VIDEO });
  assert.equal((await week(none)).builds[0].score, 9);
  assert.equal((await ok('GET', '/tested')).weeks.length, 1);
});

test('a disqualification keeps the scores of everyone else', async () => {
  const [id, b] = await done({ 2: 6, 3: 5, 4: 4, 5: 3, 6: 2, 7: 1 });
  await put(id, {
    video: VIDEO,
    builds: [2, 3, 4, 5, 6].map((n) => ({ build: b[n], score: n })),
  });
  await out(id, '3', true);
  const scores = async () =>
    Object.fromEntries((await week(id)).builds.map((x) => [x.author.id, [x.place, x.score]]));
  assert.deepEqual(await scores(), { 2: [1, 2], 4: [2, 4], 5: [3, 5], 6: [4, 6], 7: [5, null] });
  await out(id, '3', false);
  assert.deepEqual((await scores())[3], [2, 3]);
});

test('deleted builds and banned people leave without breaking the page', async () => {
  const [id, b] = await done({ 2: 3, 3: 2, 4: 1 });
  const pick = await post(8, 'Pick');
  await put(id, {
    video: VIDEO,
    builds: [
      { build: b[2], score: 5 },
      { build: b[3], score: 6 },
      { build: b[4], score: 7 },
      { build: pick, pick: true, score: 8 },
    ],
  });
  await ok('DELETE', `/builds/${b[3]}`, undefined, 3);
  await ok('POST', '/ban/4', {}, 1);
  await ok('POST', '/ban/8', {}, 1);
  assert.deepEqual(
    (await week(id)).builds.map((x) => x.score),
    [5],
  );
  await ok('PATCH', `/builds/${b[2]}`, { hidden: true }, 1);
  assert.deepEqual((await week(id)).builds, []);
  const [w] = (await ok('GET', '/tested')).weeks;
  assert.deepEqual([w.video, w.builds], [VIDEO, []]);
  assert.deepEqual((await ok('GET', '/season')).rows, []);
});

test('ten weeks a page', async () => {
  for (let i = 0; i < 11; i++) {
    await run(
      `INSERT INTO challenges (id, title, rules, items, twists, starts, ends, created, settled)
       VALUES (?1, ?1, '', '[]', '[]', ?2, ?2, 1, 1)`,
      `w${i}`,
      1000 + i,
    );
    await run('INSERT INTO episodes (challenge, video, updated) VALUES (?, ?, 1)', `w${i}`, VIDEO);
  }
  const one = await ok('GET', '/tested');
  assert.deepEqual([one.weeks.length, one.more, one.weeks[0].challenge.id], [10, true, 'w10']);
  const two = await ok('GET', '/tested?page=1');
  assert.deepEqual([two.weeks.length, two.more, two.weeks[0].challenge.id], [1, false, 'w0']);
  assert.equal((await ok('GET', '/tested?page=x')).weeks.length, 10);
});

test("the owner's matches come along for the owner only", async () => {
  const [id, b] = await done({ 2: 1 });
  for (const [user, match, win] of [
    ['1', 'm1', 1],
    ['1', 'm2', 0],
    ['2', 'm3', 1],
  ]) {
    await run(
      "INSERT INTO build_matches VALUES (?, ?, ?, '1.0', 'pvp', 1, ?, 10, 5, 2, 1)",
      user,
      match,
      b[2],
      win,
    );
  }
  assert.deepEqual((await week(id, 1)).builds[0].mine, { matches: 2, wins: 1, k: 20, d: 10, a: 4 });
  assert.equal((await week(id, 2)).builds[0].mine, undefined);
  assert.equal((await week(id)).builds[0].mine, undefined);
});

test('a build hears about its video once', async () => {
  const [id, b] = await done({ 1: 5, 2: 3, 3: 1 });
  await put(id, { builds: [{ build: b[2], score: 8 }] });
  assert.equal((await told(2)).length, 0, 'a score alone is not a video');
  await put(id, { video: VIDEO });
  await put(id, { video: `${VIDEO}?si=1`, builds: [{ build: b[2], score: 9 }] });
  await put(id, { video: '' });
  await put(id, { video: VIDEO });
  const [n, ...rest] = await told(2);
  assert.equal(rest.length, 0);
  assert.deepEqual([n.build.id, n.challenge], [b[2], { id, title: 'Gun week' }]);
  assert.equal((await told(3)).length, 1);
  const pick = await post(4, 'Pick');
  await put(id, {
    builds: [
      { build: pick, pick: true },
      { build: b[1], pick: true },
    ],
  });
  assert.equal((await told(4)).length, 1);
  assert.equal((await told(1)).length, 0, 'not about your own video');
  await put(id, { builds: [{ build: pick, pick: false }] });
  assert.equal((await told(4)).length, 0);
  // Turned off
  await ok('PUT', '/notes/settings', { off: ['tested'] }, 5);
  const quiet = await post(5, 'Quiet');
  await put(id, { builds: [{ build: quiet, pick: true }] });
  assert.equal((await told(5)).length, 0);
});

test('badges on builds, and what someone has to show for it', async () => {
  const [id, b] = await done({ 2: 3, 3: 2 });
  const marks = async (build) => {
    const r = await ok('GET', `/builds/${build}`);
    return { top: r.top, tested: r.tested, wins: r.wins, featured: r.featured };
  };
  const second = { place: 2, challenge: id, title: 'Gun week' };
  assert.deepEqual(await marks(b[3]), {
    top: [second],
    wins: [],
    featured: false,
    tested: undefined,
  });
  const pick = await post(4, 'Pick');
  await put(id, { builds: [{ build: pick, pick: true, score: 3 }] });
  assert.equal((await marks(pick)).tested, undefined, 'no video yet');
  await put(id, { video: VIDEO });
  const film = { challenge: id, title: 'Gun week', score: null };
  assert.deepEqual((await marks(pick)).tested, { ...film, score: 3 });
  assert.deepEqual((await marks(b[2])).wins, ['Gun week']);
  const listed = (await ok('GET', '/builds')).builds.find((x) => x.id === b[3]);
  assert.deepEqual([listed.top, listed.tested], [[second], film]);
  const ctx = { q: (sql, ...a) => db.prepare(sql).bind(...a) };
  assert.deepEqual(await honors(ctx, '3'), { tops: 1, videos: 1 });
  assert.deepEqual(await honors(ctx, '4'), { tops: 0, videos: 1 });
  assert.deepEqual(await honors(ctx, '5'), { tops: 0, videos: 0 });
});

test('seasons are 13 weeks, and points add up', async () => {
  const end = SEASON_ONE + 13 * WEEK;
  assert.deepEqual([SEASON_ONE - 1, SEASON_ONE, end - 1, end].map(seasonOf), [1, 1, 1, 2]);
  await enterSeason('before', SEASON_ONE - WEEK, { 2: 1 });
  await enterSeason('first', SEASON_ONE, { 2: 1, 3: 2, 4: 3, 5: 4, 6: 5, 7: 6 });
  await enterSeason('last', end - WEEK, { 3: 1, 2: 5, 4: 2 });
  await enterSeason('next', end, { 5: 1 });
  await run('INSERT INTO episodes (challenge, video, updated) VALUES (?, ?, 1)', 'last', VIDEO);
  const r = await ok('GET', '/season/1');
  assert.deepEqual([r.number, r.starts, r.ends], [1, SEASON_ONE, end]);
  assert.deepEqual(
    r.rows.map((x) => [x.person.id, x.points, x.tops, x.wins, x.videos]),
    [
      ['3', 9, 2, 1, 1],
      ['4', 7, 2, 0, 1],
      ['2', 6, 2, 1, 1],
      ['5', 2, 1, 0, 0],
      ['6', 1, 1, 0, 0],
    ],
  );
  for (const bad of ['0', '1.5', 'x', '99', '-1']) {
    assert.equal((await call('GET', `/season/${bad}`)).status, 404, bad);
  }
  assert.equal((await placesIn('first'))[7], 6);
});

/** A settled challenge that started then, with these places */
async function enterSeason(id, starts, places) {
  await run(
    `INSERT INTO challenges (id, title, rules, items, twists, starts, ends, created, settled, won)
     VALUES (?1, ?1, '', '[]', '[]', ?2, ?3, 1, 1, 1)`,
    id,
    starts,
    starts + WEEK,
  );
  for (const [who, place] of Object.entries(places)) {
    const build = `${id}-${who}`;
    await run(
      `INSERT INTO builds (id, author, title, mode, class, tags, version, body, search, created, updated)
       VALUES (?1, ?2, ?1, 'PvP', 1, '[]', '1.0', '{}', '', 1, 1)`,
      build,
      who,
    );
    await run(
      'INSERT INTO challenge_entries (challenge, user, build, created, up, place) VALUES (?, ?, ?, 1, ?, ?)',
      id,
      who,
      build,
      10 - place,
      place,
    );
  }
}

test('the owner sees a score before the video, and taking the video off hides it all again', async () => {
  const [id, b] = await done({ 2: 3, 3: 1 });
  await put(id, { title: 'Secret', builds: [{ build: b[2], score: 9 }] });
  assert.equal((await ok('GET', `/builds/${b[2]}`, undefined, 1)).score, 9);
  for (const who of [undefined, 2]) {
    const build = await ok('GET', `/builds/${b[2]}`, undefined, who);
    assert.ok(!('score' in build) && !build.tested);
    assert.equal((await week(id, who)).title, '');
  }
  await put(id, { video: VIDEO });
  assert.equal((await told(2)).length, 1);
  assert.equal((await ok('GET', `/builds/${b[2]}`)).tested.score, 9);
  await put(id, { video: '' });
  assert.equal((await told(2)).length, 0);
  assert.equal((await week(id)).builds[0].score, null);
});

test('a week is read from its entries, however many builds there are', async () => {
  const rows = await db
    .prepare(
      `EXPLAIN QUERY PLAN SELECT x.place FROM challenge_entries x
       JOIN builds b ON b.id = x.build AND +b.hidden = 0 WHERE x.challenge = 'x' AND x.place <= 5`,
    )
    .all();
  assert.ok(
    !rows.results.some((r) => / builds_(hot|best|fun|new)/.test(r.detail)),
    JSON.stringify(rows.results),
  );
});
