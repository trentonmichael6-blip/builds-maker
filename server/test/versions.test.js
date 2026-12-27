/** Version history: what an edit saves, and what it must leave alone. */
import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { call, db, ok, post, run, vote } from './world.js';

const A = 100;
const B = 200;
const build = (o = {}) => ({
  title: 'Daybreak',
  mode: 'PvP',
  classType: 1,
  version: '1.0',
  summary: 's',
  howTo: 'secret sauce',
  loadout: { equipped: [{ hash: A }], mods: [7] },
  details: { [A]: { perks: [1, 2] } },
  ...o,
});
const gun = (hash) => ({ loadout: { equipped: [{ hash }] }, details: {} });
const put = (id, o, who = 2) => ok('PUT', `/builds/${id}`, build(o), who);
const list = async (id, who) => (await ok('GET', `/versions/${id}`, undefined, who)).versions;
const rows = async (id) =>
  (await db.prepare('SELECT * FROM build_versions WHERE build = ?').bind(id).all()).results;
const start = async (o) => (await ok('POST', '/builds', build(o), 2)).id;

beforeEach(() => run('DELETE FROM build_versions'));

test('a new version keeps the old gear, the note goes on the new one', async () => {
  const id = await start();
  await put(id, { version: '1.1', changes: '  New gun  ', ...gun(B), title: 'Daybreak Two' });
  const [now, old, ...rest] = await list(id);
  assert.equal(rest.length, 0);
  assert.deepEqual([now.version, now.note, now.body], ['1.1', 'New gun', undefined]);
  assert.deepEqual([old.version, old.note], ['1.0', '']);
  const body = JSON.parse(old.body);
  assert.equal(body.title, 'Daybreak');
  assert.deepEqual(body.loadout.equipped, [{ hash: A }]);
  assert.deepEqual(body.details, { [A]: { perks: [1, 2] } });
  assert.equal(body.howTo, undefined);
  assert.ok(old.created <= now.created);

  await put(id, { version: '1.2', changes: 'Third' });
  const all = await list(id);
  assert.deepEqual(
    all.map((v) => [v.version, v.note]),
    [
      ['1.2', 'Third'],
      ['1.1', 'New gun'],
      ['1.0', ''],
    ],
  );
  assert.equal(JSON.parse(all[1].body).title, 'Daybreak Two');
});

test('the same version again adds nothing to the list, but can add or clear a note', async () => {
  const id = await start();
  assert.equal((await list(id)).length, 1);
  await put(id, gun(B));
  assert.deepEqual(
    (await list(id)).map((v) => v.note),
    [''],
  );
  await put(id, { changes: 'Fixed a typo' });
  assert.equal((await list(id))[0].note, 'Fixed a typo');
  await put(id, { summary: 'other' });
  await put(id, { changes: null });
  assert.equal((await list(id))[0].note, 'Fixed a typo');
  await put(id, { changes: '' });
  assert.equal((await list(id))[0].note, '');
  // Later changes to a version are part of it
  await put(id, gun(B));
  await put(id, { version: '2' });
  assert.deepEqual(JSON.parse((await list(id))[1].body).loadout.equipped, [{ hash: B }]);
});

test('a bad note stops the edit before anything is saved', async () => {
  const id = await start();
  for (const changes of [5, {}, [], true, 'x'.repeat(301)]) {
    const r = await call('PUT', `/builds/${id}`, build({ version: '9', changes }), 2);
    assert.equal(r.status, 400, JSON.stringify(changes));
  }
  for (const sent of [[], [1], { changes: 'x' }]) {
    assert.equal((await call('PUT', `/builds/${id}`, sent, 2)).status, 400);
  }
  assert.equal((await rows(id)).length, 0);
  assert.equal((await ok('GET', `/builds/${id}`)).version, '1.0');
});

test('going back to an old name keeps both copies', async () => {
  const id = await start();
  await put(id, { version: '1.1', ...gun(B) });
  await put(id, { version: '1.0', ...gun(300), changes: 'Back' });
  await put(id, { version: '1.1', ...gun(400) });
  await put(id, { version: '1.0', ...gun(500) });
  const all = await list(id);
  assert.deepEqual(
    all.map((v) => [
      v.version,
      Boolean(v.earlier),
      v.body && JSON.parse(v.body).loadout.equipped[0].hash,
    ]),
    [
      ['1.0', false, undefined],
      ['1.1', false, 400],
      ['1.0', true, 300],
      ['1.1', true, B],
      ['1.0', true, A],
    ],
  );
  assert.equal(all[2].note, 'Back');
  assert.equal(new Set(all.map((v) => v.id)).size, 5);
  // Its odd name works for removing it
  await ok('DELETE', `/versions/${id}/${encodeURIComponent(all[2].id)}`, undefined, 2);
  assert.equal((await list(id)).length, 4);
});

test('30 at most, and the oldest goes first', async () => {
  // By the owner, who has no limit per minute
  const { id } = await ok('POST', '/builds', build({ version: '0' }), 1);
  for (let i = 1; i <= 34; i++) {
    await put(id, { version: String(i) }, 1);
  }
  const all = await list(id);
  assert.equal(all.length, 30);
  assert.equal(all[0].version, '34');
  assert.equal(all.at(-1).version, '5');
});

test('who can see and remove them', async () => {
  const id = await start();
  await put(id, { version: '1.1' });
  const del = (v, who) => call('DELETE', `/versions/${id}/${v}`, undefined, who);
  assert.equal((await del('1.0')).status, 401);
  assert.equal((await del('1.0', 3)).status, 403);
  assert.equal((await del('1.0', 1)).status, 403);
  assert.equal((await del('1.1', 2)).status, 400);
  assert.equal((await del('7', 2)).status, 404);
  await run('UPDATE builds SET hidden = 1 WHERE id = ?', id);
  assert.equal((await call('GET', `/versions/${id}`)).status, 404);
  assert.equal((await call('GET', `/versions/${id}`, undefined, 3)).status, 404);
  assert.equal((await list(id, 1)).length, 2);
  assert.equal((await list(id, 2)).length, 2);
  assert.equal((await del('1.0', 2)).status, 200);
  assert.equal((await list(id, 2)).length, 1);
  assert.equal((await call('GET', '/versions/nope')).status, 404);
  assert.equal((await call('POST', `/versions/${id}`, {}, 2)).status, 404);
  assert.equal((await call('DELETE', `/versions/${id}`, undefined, 2)).status, 404);
});

test('an edit keeps votes, comments and matches, and deleting takes the versions along', async () => {
  const id = await start();
  const other = await post(3);
  await vote(id, 3);
  await vote(id, 4, { v: 1, fun: true });
  await ok('POST', `/builds/${id}/comments`, { text: 'Nice' }, 3);
  await run(
    `INSERT INTO build_matches (user, match, build, version, kind, at, win, k, d, a, added)
     VALUES ('2', '11111', ?, '1.0', 'pvp', 5, 1, 10, 5, 2, 5)`,
    id,
  );
  const before = await ok('GET', `/builds/${id}`);
  await put(id, { version: '1.1', ...gun(B), changes: 'x' });
  const after = await ok('GET', `/builds/${id}`);
  for (const k of ['up', 'down', 'fun', 'comments', 'created', 'id']) {
    assert.equal(after[k], before[k], k);
  }
  assert.equal(after.version, '1.1');
  assert.equal((await ok('GET', `/builds/${id}/comments`)).comments.length, 1);
  const { versions } = await ok('GET', `/results/${id}`);
  assert.deepEqual(
    versions.map((v) => [v.version, v.matches]),
    [['1.0', 1]],
  );
  await ok('PUT', `/builds/${other}`, build({ version: '3' }), 3);
  await ok('DELETE', `/builds/${id}`, undefined, 2);
  assert.equal((await rows(id)).length, 0);
  assert.equal((await rows(other)).length, 2);
  await ok('DELETE', '/me', undefined, 3);
  assert.equal((await rows(other)).length, 0);
});
