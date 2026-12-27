/** Titles and badges: what earns them, what doesn't, and what the owner can change. */
import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { BADGES } from '../src/badge-list.js';
import { call, db, ok, post, run, vote } from './world.js';

const DAY = 86_400_000;
const mine = async (who) => ok('GET', '/badges', undefined, who);
const earned = async (who) => (await mine(who)).badges.filter((b) => b.created).map((b) => b.id);
const now = async (who, id) => (await mine(who)).badges.find((b) => b.id === id).now;
const news = async (who) =>
  (await ok('GET', '/notes', undefined, who)).notes.filter((n) => n.kind === 'badge');
const put = (who, p) => call('PUT', '/badges', p, who);
const own = (method, path, p, who = 1) => call(method, `/badges/owner${path}`, p, who);
const remix = (from, who, hash = 77) =>
  ok(
    'POST',
    '/builds',
    {
      title: `Remix by ${who}`,
      mode: 'PvP',
      classType: 1,
      summary: 's',
      howTo: 'x',
      loadout: { equipped: [{ hash }] },
      remixOf: from,
    },
    who,
  );

beforeEach(async () => {
  for (const t of ['badges', 'badge_state', 'notes', 'note_state', 'remixes', 'votes', 'builds']) {
    await run(`DELETE FROM ${t}`);
  }
  // Everyone has been here for a while, and testing ended before that
  await run('UPDATE users SET created = 1000, banned = 0');
  await run("INSERT OR REPLACE INTO settings (key, value) VALUES ('testing-ends', '500')");
});

test('signed out it is only the list, with nothing about anyone', async () => {
  const r = await ok('GET', '/badges');
  assert.equal(r.badges.length, BADGES.length);
  assert.deepEqual(Object.keys(r.badges[0]).sort(), ['how', 'id', 'name', 'need']);
  assert.deepEqual(r.badges.at(-1), { id: 'hidden', name: '???', how: '', need: 1 });
  assert.equal((await call('POST', '/badges/found', { codes: ['a'] })).status, 401);
  assert.equal(r.title, undefined);
  assert.equal((await put(undefined, { title: '' })).status, 401);
});

test('everything earned at once makes one notification, and only once', async () => {
  for (let i = 0; i < 10; i++) {
    await run(
      `INSERT INTO builds (id, author, title, mode, class, tags, version, body, search, created, updated)
       VALUES (?, '2', 'x', 'PvP', 1, '[]', '1.0', '{}', '', 1, 1)`,
      `many${i}`,
    );
  }
  await run("DELETE FROM settings WHERE key = 'testing-ends'");
  assert.deepEqual(await earned(2), ['first-light', 'mad-scientist', 'day-one']);
  const [n, ...rest] = await news(2);
  assert.equal(rest.length, 0);
  assert.deepEqual([n.n, n.badges], [3, ['First Light', 'Mad Scientist', 'Day One']]);
  await earned(2);
  assert.equal((await news(2)).length, 1);
  // Deleting posts later doesn't take it back
  await run("DELETE FROM builds WHERE author = '2'");
  assert.equal((await earned(2)).length, 3);
});

test('hidden and deleted builds, own votes, banned and brand-new people do not count', async () => {
  const id = await post(2);
  await vote(id, 2);
  assert.equal(await now(2, 'guardian-approved'), 0);
  await vote(id, 3);
  await vote(id, 4);
  await vote(id, 5, { v: -1 });
  assert.equal(await now(2, 'guardian-approved'), 2);
  await run("UPDATE users SET banned = 1 WHERE id = '3'");
  await run("UPDATE users SET created = ? WHERE id = '4'", Date.now() - DAY / 2);
  assert.equal(await now(2, 'guardian-approved'), 0);
  assert.equal(await now(2, 'mad-scientist'), 1);
  await run('UPDATE builds SET hidden = 1');
  assert.equal(await now(2, 'mad-scientist'), 0);
});

test('remixes: other people only, and one person counts once', async () => {
  const id = await post(2);
  await remix(id, 2);
  await remix(id, 3, 71);
  await remix(id, 3, 72);
  assert.equal(await now(2, 'copied-homework'), 1);
  assert.equal(await now(2, 'remixer'), 0);
  assert.equal(await now(3, 'remixer'), 2);
  for (const who of [4, 5, 6, 7]) {
    await remix(id, who);
  }
  await remix(id, 3, 73);
  assert.ok((await earned(2)).includes('copied-homework'));
  assert.ok((await earned(3)).includes('remixer'));
});

test('weeks count when they are over, and a place in the top 5 once', async () => {
  const id = await post(2);
  for (let i = 0; i < 6; i++) {
    await run(
      `INSERT OR REPLACE INTO challenges (id, title, rules, items, twists, starts, ends, created, settled)
       VALUES (?, 'w', '', '[]', '[]', ?, ?, 1, 1)`,
      `badge${i}`,
      900 + i,
      i ? 2000 : Date.now() + DAY,
    );
    await run(
      `INSERT OR REPLACE INTO challenge_entries (challenge, user, build, created, place, out) VALUES (?, '2', ?, 1, ?, ?)`,
      `badge${i}`,
      id,
      i === 1 ? 5 : 6,
      i === 2 ? 1 : 0,
    );
  }
  assert.equal(await now(2, 'wheel-survivor'), 4);
  assert.ok((await earned(2)).includes('certified-menace'));
  await run("UPDATE challenge_entries SET out = 0 WHERE challenge = 'badge2'");
  assert.ok((await earned(2)).includes('wheel-survivor'));
  await run("DELETE FROM challenge_entries WHERE challenge LIKE 'badge%'");
  await run("DELETE FROM challenges WHERE id LIKE 'badge%'");
});

test('a title and three badges, only ones they have', async () => {
  const id = await post(2);
  await earned(2);
  assert.equal((await put(2, { title: 'remixer', shown: [] })).status, 400);
  assert.equal((await put(2, { title: '', shown: ['nope'] })).status, 400);
  await ok('PUT', '/badges', { title: 'first-light', shown: ['first-light'] }, 2);
  assert.equal((await ok('GET', `/builds/${id}`)).author.title, 'First Light');
  assert.equal((await ok('GET', '/builds')).builds[0].author.title, 'First Light');
  await ok('POST', `/builds/${id}/comments`, { text: 'Look at my title' }, 2);
  const { comments } = await ok('GET', `/builds/${id}/comments`);
  assert.equal(comments[0].author.title, 'First Light');
  assert.equal((await ok('GET', '/users/2')).title, 'First Light');
  assert.deepEqual(
    (await ok('GET', '/badges/2')).shown.map((b) => b.name),
    ['First Light'],
  );
  // Nothing picked is different from picking nothing
  await ok('PUT', '/badges', { title: '', shown: [] }, 2);
  assert.deepEqual((await ok('GET', '/badges/2')).shown, []);
  assert.equal((await ok('GET', `/builds/${id}`)).author.title, undefined);
  for (const b of ['remixer', 'day-one', 'as-seen']) {
    await own('PUT', '/2', { badge: b, on: true });
  }
  const four = ['first-light', 'remixer', 'day-one', 'as-seen'];
  assert.equal((await put(2, { title: '', shown: four })).status, 400);
  assert.equal((await put(2, { title: '', shown: four.slice(1) })).status, 200);
});

test('the owner finds people, gives and removes, and a removed one stays away', async () => {
  await post(2);
  await ok('PUT', '/badges', { title: '', shown: null }, 2);
  await earned(2);
  await ok('PUT', '/badges', { title: 'first-light', shown: ['first-light'] }, 2);
  const name = (await db.prepare("SELECT name FROM users WHERE id = '2'").first()).name;
  const found = await own('GET', `?q=${encodeURIComponent(name)}`);
  assert.deepEqual(found.people.find((p) => p.id === '2').badges, ['first-light']);
  assert.equal((await own('GET', '?q=%25')).people.length, 0);

  await own('PUT', '/2', { badge: 'first-light', on: false });
  assert.deepEqual(await earned(2), []);
  assert.deepEqual([(await mine(2)).title, (await mine(2)).shown], ['', []]);
  await own('PUT', '/2', { badge: 'as-seen', on: true });
  assert.deepEqual(await earned(2), ['as-seen']);
  assert.ok((await news(2)).some((n) => n.badges[0] === 'As Seen on GhostGrip'));
  await own('PUT', '/2', { badge: 'first-light', on: true });
  assert.deepEqual(await earned(2), ['first-light', 'as-seen']);

  for (const [method, path] of [
    ['GET', '?q=a'],
    ['PUT', '/2'],
    ['PUT', '/testing'],
  ]) {
    assert.equal((await own(method, path, method === 'PUT' ? {} : undefined, 2)).status, 403);
    assert.equal((await own(method, path, method === 'PUT' ? {} : undefined, null)).status, 401);
  }
});

test('Day One is for people who joined before the owner ended testing', async () => {
  assert.equal(await now(2, 'day-one'), 0);
  assert.equal((await own('PUT', '/testing', { ends: 'x' })).status, 400);
  await own('PUT', '/testing', { ends: 2000 });
  assert.equal((await own('GET', '')).ends, 2000);
  assert.deepEqual(await earned(2), ['day-one']);
  await own('PUT', '/testing', { ends: null });
  assert.equal((await own('GET', '')).ends, null);
  assert.deepEqual(await earned(3), ['day-one']);
});

test('a banned person has no badges to see', async () => {
  await post(2);
  await earned(2);
  await run("UPDATE users SET banned = 1 WHERE id = '2'");
  assert.deepEqual(await ok('GET', '/badges/2'), { status: 200, shown: [], count: 0 });
});

test('the last one says nothing until they have it', async () => {
  const last = async () => (await mine(2)).badges.at(-1);
  const send = (codes) => ok('POST', '/badges/found', { codes }, 2);
  await send(['a', 'nope', 'a']);
  await send(['c']);
  assert.deepEqual(await last(), { id: 'hidden', name: '???', how: '', need: 1 });
  await send('abc');
  await send(['b']);
  assert.ok((await last()).created);
  assert.equal((await last()).id, 'x');
  assert.equal((await news(2)).length, 1);
  assert.equal((await mine(3)).badges.at(-1).name, '???');
});
