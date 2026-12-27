/** Remixes: the credit, what counts as a change, and what happens when the original goes. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isDifferent } from '../src/remix.js';
import { call, mf, ok, run } from './world.js';

const A = 100;
const B = 200;
const build = (o = {}) => ({
  title: 'Daybreak',
  mode: 'PvP',
  classType: 1,
  version: '4.2',
  summary: 's',
  howTo: 'Slide and shoot.',
  loadout: {
    equipped: [{ hash: A }, { hash: 5, socketOverrides: { 1: 8, 2: 9 } }],
    mods: [7, 7, 6],
  },
  details: { [A]: { perks: [1, 2], stats: { 1: 10 } } },
  ...o,
});
const changed = { loadout: { equipped: [{ hash: B }, { hash: 5 }], mods: [7, 7, 6] } };
const start = async (who = 2) => (await ok('POST', '/builds', build(), who)).id;
const remix = (from, who, o = changed) =>
  call('POST', '/builds', { ...build(o), title: 'My take', remixOf: from }, who);
const see = (id, who) => ok('GET', `/builds/${id}`, undefined, who);
const news = async (who) =>
  (await ok('GET', '/notes', undefined, who)).notes.filter((n) => n.kind === 'remix');

test('what counts as a change', () => {
  const was = build();
  const same = (o) => assert.equal(isDifferent(was, build(o)), false);
  const other = (o) => assert.equal(isDifferent(was, build(o)), true);
  same({});
  same({
    title: 'New name',
    howTo: 'New words',
    mode: 'PvE',
    wishlist: { equipped: [{ hash: B }] },
  });
  // Another order, other armor stats, and a roll only one of them has
  same({
    loadout: {
      equipped: [{ hash: 5, socketOverrides: { 1: 9, 2: 8 } }, { hash: A }],
      mods: [6, 7, 7],
    },
  });
  same({ details: { [A]: { perks: [2, 1], stats: { 1: 30 } } } });
  same({ details: {} });
  other(changed);
  other({ loadout: { ...was.loadout, mods: [7, 6] } });
  other({
    loadout: {
      ...was.loadout,
      equipped: [{ hash: A }, { hash: 5, socketOverrides: { 1: 8, 2: 10 } }],
    },
  });
  other({ details: { [A]: { perks: [1, 3] } } });
});

test('a remix shows its credit, starts fresh, and is listed on the original', async () => {
  const from = await start();
  await ok('POST', `/builds/${from}/vote`, { v: 1, fun: true }, 4);
  assert.equal((await remix(from, 3, {})).status, 400);
  assert.equal((await see(from)).remixes, undefined);
  const { id } = await remix(from, 3);

  const made = await see(id);
  assert.deepEqual([made.up, made.fun, made.comments], [1, 0, 0]);
  assert.equal(made.remix.id, from);
  assert.equal(made.remix.title, 'Daybreak');
  assert.equal(made.remix.version, '4.2');
  assert.equal(made.remix.author.id, '2');
  assert.deepEqual(JSON.parse(made.remix.was).loadout.mods, [7, 7, 6]);

  const original = await see(from);
  assert.equal(original.remixes.n, 1);
  assert.deepEqual(
    original.remixes.top.map((r) => [r.id, r.title, r.author.id]),
    [[id, 'My take', '3']],
  );
  const page = await (await mf.dispatchFetch(`https://api.test/b/${id}/my-take`)).text();
  assert.match(page, new RegExp(`Remixed from\\s+<a href="/b/${from}/daybreak">Daybreak</a>`));
});

test('the credit stays through edits, and an edit can not turn it back into a copy', async () => {
  const from = await start();
  const { id } = await remix(from, 3);
  await ok('PUT', `/builds/${id}`, { ...build(changed), title: 'All mine', remixOf: null }, 3);
  assert.equal((await see(id)).remix.id, from);
  assert.equal((await call('PUT', `/builds/${id}`, build(), 3)).status, 400);
  // The original can still be edited to anything
  await ok('PUT', `/builds/${from}`, build(changed), 2);
});

test('the creator hears about it once, not about their own, and can turn it off', async () => {
  const from = await start();
  await remix(from, 2);
  assert.equal((await news(2)).length, 0);
  const { id } = await remix(from, 3);
  const [n, ...rest] = await news(2);
  assert.equal(rest.length, 0);
  assert.deepEqual([n.build.id, n.people[0].id], [id, '3']);
  await ok('DELETE', `/builds/${id}`, undefined, 3);
  assert.equal((await news(2)).length, 0);
  assert.equal((await see(from)).remixes.n, 1);

  assert.deepEqual((await ok('PUT', '/notes/settings', { off: ['remix'] }, 2)).off, ['remix']);
  await remix(from, 4);
  assert.equal((await news(2)).length, 0);
  await ok('PUT', '/notes/settings', { off: [] }, 2);
});

test('a remix stays when the original is hidden or deleted', async () => {
  const from = await start();
  const { id } = await remix(from, 3);
  await ok('PATCH', `/builds/${from}`, { hidden: true }, 1);
  assert.deepEqual((await see(id)).remix, { gone: true });
  assert.equal((await remix(from, 4)).status, 404);
  await ok('PATCH', `/builds/${from}`, { hidden: false }, 1);
  assert.equal((await see(id)).remix.id, from);

  await ok('DELETE', `/builds/${from}`, undefined, 2);
  assert.deepEqual((await see(id)).remix, { gone: true });
  const page = await (await mf.dispatchFetch(`https://api.test/b/${id}/my-take`)).text();
  assert.match(page, /The original is no longer available/);
  // Nothing left to compare with, so the author can do what they like
  await ok('PUT', `/builds/${id}`, build(), 3);
});

test('a remix that could not be saved leaves no credit behind', async () => {
  const from = await start();
  assert.equal(
    (await remix(from, 3, { ...changed, howTo: 'https://a.xyz '.repeat(9) })).status,
    400,
  );
  await run("CREATE TRIGGER full BEFORE INSERT ON builds BEGIN SELECT RAISE(ABORT, 'no'); END");
  assert.equal((await remix(from, 3)).status, 500);
  await run('DROP TRIGGER full');
  assert.equal((await see(from)).remixes, undefined);
  const left = await (
    await mf.getD1Database('DB')
  )
    .prepare('SELECT * FROM remixes WHERE parent = ?')
    .bind(from)
    .all();
  assert.equal(left.results.length, 0);
});
