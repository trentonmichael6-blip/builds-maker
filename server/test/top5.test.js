/** The top 5 of a weekly challenge: who places, ties, bans, late changes and who hears about it. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { weekStart } from '../src/challenge.js';
import {
  GUN,
  call,
  db,
  enterAll,
  finish,
  get,
  ok,
  out,
  placesIn,
  plan,
  run,
  unread,
  vote,
  won,
} from './world.js';

test('more than 5: everyone with points has a place, and the top 5 are told once', async () => {
  const id = await plan();
  await enterAll(id, { 2: 7, 3: 6, 4: 5, 5: 4, 6: 3, 7: 2, 8: 1, 9: 0 });
  assert.equal((await ok('GET', '/hub')).last, null, 'nothing has finished');
  await finish(id);
  // Many first visitors at the same moment
  await Promise.all(
    Array.from({ length: 8 }, (_, i) =>
      ok('GET', i % 2 ? '/hub' : `/challenge/${id}`, undefined, 2),
    ),
  );
  assert.deepEqual(await placesIn(id), {
    2: 1,
    3: 2,
    4: 3,
    5: 4,
    6: 5,
    7: 6,
    8: 7,
    9: null,
  });
  for (const [who, place] of [
    [2, 1],
    [4, 3],
    [6, 5],
  ]) {
    const list = await won(who);
    assert.deepEqual(
      list.map((n) => [n.n, n.challenge.title, n.build.title]),
      [[place, 'Gun week', `Build by ${who}`]],
    );
    assert.equal(await unread(who), 1);
  }
  assert.deepEqual(await won(7), []);
  const r = await get(id);
  assert.deepEqual(r.entries[0].look, {
    summary: 'Slide and shoot.',
    tags: ['Solar'],
    equipped: [GUN, 12],
  });
  assert.equal(r.entries[5].look, undefined, 'only the top 5 need pictures');
  assert.deepEqual((await ok('GET', '/hub')).last, { id, title: 'Gun week', placed: 5 });
  assert.equal((await ok('GET', '/challenge')).past[0].placed, 5);
  await run('INSERT INTO episodes (challenge, video, updated) VALUES (?, ?, 1)', id, 'x');
  assert.equal((await ok('GET', '/hub')).last, null, 'the video takes over');
});

test('a tie goes to more upvotes, then to who entered first', async () => {
  const id = await plan();
  const b = await enterAll(id, { 2: 0, 3: 2, 4: 2, 5: 1 });
  await vote(b[2], 9, { v: 1, fun: true });
  await vote(b[5], 9, { fun: true });
  await finish(id);
  // 3 and 4 have two upvotes, 2 and 5 have one upvote and one Fun
  assert.deepEqual(await placesIn(id), { 2: 3, 3: 1, 4: 2, 5: 4 });
});

test('no entries, no votes, and fewer than 5', async () => {
  let id = await plan();
  await finish(id);
  assert.deepEqual((await get(id)).entries, []);
  assert.equal((await ok('GET', '/hub')).last, null);
  await run('DELETE FROM challenges');
  id = await plan();
  await enterAll(id, { 2: 0, 3: 0 });
  await finish(id);
  assert.deepEqual(await placesIn(id), { 2: null, 3: null });
  assert.equal((await get(id)).won, false);
  assert.deepEqual(await won(2), []);
  await run('DELETE FROM challenges');
  id = await plan();
  await run('DELETE FROM builds');
  await enterAll(id, { 2: 3, 3: 1, 4: 0 });
  await finish(id);
  assert.deepEqual(await placesIn(id), { 2: 1, 3: 2, 4: null });
  assert.equal((await ok('GET', '/hub')).last.placed, 2);
});

test('the owner never places, and own votes never count', async () => {
  const id = await plan();
  const b = await enterAll(id, { 1: 9, 2: 2, 3: 0 });
  await vote(b[3], 3, { v: 1, fun: true });
  await finish(id);
  assert.deepEqual(await placesIn(id), { 1: null, 2: 1, 3: null });
  assert.deepEqual(await won(1), []);
  const mine = (await get(id)).entries.find((e) => e.author.id === '1');
  assert.deepEqual([mine.judge, mine.up], [true, 9]);
});

test('taking someone out later moves everyone up, and back', async () => {
  const id = await plan();
  await enterAll(id, { 2: 6, 3: 5, 4: 4, 5: 3, 6: 2, 7: 1 });
  await finish(id);
  await get(id);
  await ok('POST', '/notes/read', {}, 4);
  await out(id, '3', true);
  assert.deepEqual(await placesIn(id), { 2: 1, 4: 2, 5: 3, 6: 4, 7: 5 });
  assert.deepEqual(await won(3), []);
  assert.equal(await unread(3), 0);
  assert.deepEqual(
    (await won(4)).map((n) => [n.n, n.read]),
    [[2, false]],
    'corrected in place, and new again',
  );
  assert.equal(await unread(4), 1);
  assert.equal((await won(2)).length, 1);
  assert.deepEqual(
    (await won(7)).map((n) => n.n),
    [5],
  );
  await out(id, '3', false);
  assert.deepEqual(await placesIn(id), { 2: 1, 3: 2, 4: 3, 5: 4, 6: 5, 7: 6 });
  assert.deepEqual(await won(7), []);
  assert.deepEqual(
    (await won(3)).map((n) => n.n),
    [2],
  );
});

test('a hidden build loses its place without leaving a gap', async () => {
  const id = await plan();
  const b = await enterAll(id, { 2: 4, 3: 3, 4: 2 });
  await finish(id);
  await get(id);
  await ok('PATCH', `/builds/${b[2]}`, { hidden: true }, 1);
  assert.deepEqual(await placesIn(id), { 3: 1, 4: 2 });
  assert.deepEqual(await placesIn(id, 1), { 2: null, 3: 1, 4: 2 });
  await ok('PATCH', `/builds/${b[2]}`, { hidden: false }, 1);
  assert.deepEqual(await placesIn(id), { 2: 1, 3: 2, 4: 3 });
  await ok('DELETE', `/builds/${b[3]}`, undefined, 3);
  assert.deepEqual(await placesIn(id), { 2: 1, 4: 2 });
});

test('banned while it runs: their votes come off and their entry is out', async () => {
  const id = await plan();
  const b = await enterAll(id, { 2: 1, 3: 2, 9: 5 });
  await vote(b[2], 9, { v: 1, fun: true });
  assert.equal((await get(id)).entries.find((e) => e.author.id === '2').up, 2);
  await ok('POST', '/ban/9', {}, 1);
  await ok('POST', '/ban/9', {}, 1); // twice changes nothing
  const two = (await get(id)).entries.find((e) => e.author.id === '2');
  assert.deepEqual([two.up, two.fun], [1, 0]);
  const shown = await ok('GET', `/builds/${b[2]}`);
  assert.deepEqual([shown.up, shown.fun], [2, 0], 'the author and one other');
  // Voting again adds one, not two
  await vote(b[2], 10);
  assert.equal((await get(id)).entries.find((e) => e.author.id === '2').up, 2);
  await finish(id);
  assert.deepEqual(await placesIn(id), { 2: 1, 3: 2 }, 'a tie, and 2 entered first');
});

test('banned after the end: the counts stay final, places close up everywhere', async () => {
  const ids = [];
  for (let w = 0; w < 7; w++) {
    const id = await plan();
    await run('DELETE FROM builds');
    const b = await enterAll(id, { 9: 3, 2: 2 });
    await vote(b[2], 9);
    await finish(id);
    await get(id);
    // Move it back a few weeks to make room for the next one
    await run('UPDATE challenges SET starts = starts - ? WHERE id = ?', (w + 1) * 604_800_000, id);
    ids.push(id);
    await run('UPDATE users SET banned = 0');
  }
  await ok('POST', '/ban/9', {}, 1);
  const left = await db
    .prepare('SELECT DISTINCT user, place, up FROM challenge_entries WHERE out = 0')
    .all();
  assert.deepEqual(left.results, [{ user: '2', place: 1, up: 3 }]);
});

test('only the owner sees how many points came from new accounts', async () => {
  const id = await plan();
  const b = await enterAll(id, { 2: 3, 3: 1 });
  await run('UPDATE users SET created = ? WHERE id IN (13, 14)', Date.now());
  await vote(b[3], 13, { v: 1, fun: true });
  const seen = async (who) =>
    (await get(id, who)).entries.map((e) => [e.author.id, e.up + e.fun, e.newPoints]);
  assert.deepEqual(await seen(1), [
    ['2', 3, 2],
    ['3', 3, 3],
  ]);
  assert.ok((await seen(2)).every((e) => e[2] === undefined));
  assert.ok((await seen()).every((e) => e[2] === undefined));
  await finish(id);
  assert.equal((await get(id, 1)).entries[0].newPoints, 2);
});

test('settings are respected, and a challenge from before this update settles into a top 5', async () => {
  // Exactly the columns the old version wrote
  const now = Date.now();
  await run(
    `INSERT INTO challenges (id, title, rules, items, twists, starts, ends, created)
     VALUES ('old', 'Old week', '', ?, '[]', ?, ?, 1)`,
    JSON.stringify([{ name: 'Gun', hashes: [GUN] }]),
    weekStart(now),
    weekStart(now) + 604_800_000,
  );
  await ok('PUT', '/notes/settings', { off: ['challenge'] }, 3);
  await enterAll('old', { 2: 3, 3: 2, 4: 1 });
  await finish('old');
  assert.deepEqual(await placesIn('old'), { 2: 1, 3: 2, 4: 3 });
  assert.deepEqual(await won(3), []);
  assert.deepEqual(
    (await won(4)).map((n) => n.n),
    [3],
  );
  assert.equal((await call('GET', '/challenge/nope')).status, 404);
});
