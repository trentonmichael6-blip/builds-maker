/** A made-up person does a bit of everything, then takes their data and leaves. */
import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { call, db, mf, ok, post, run, vote } from './world.js';

const tables = async () =>
  (await db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all()).results
    .map((t) => t.name)
    .filter((n) => !/^(sqlite|_cf)/.test(n));
beforeEach(async () => {
  for (const t of await tables()) {
    if (!['users', 'sessions'].includes(t)) {
      await run(`DELETE FROM ${t}`);
    }
  }
});

/** Every table where this text shows up anywhere, even inside JSON. */
async function traces(...words) {
  const found = [];
  for (const t of await tables()) {
    const { results } = await db.prepare(`SELECT * FROM ${t}`).all();
    const hit = results.filter((r) =>
      Object.values(r).some((v) => words.some((w) => String(v).includes(w))),
    );
    if (hit.length) {
      found.push(t);
    }
  }
  return found;
}
/** IDs in tests are short numbers, so give this person one that can't match by accident. */
const ID = '987654321';
const NAME = 'LeavingSoon#4242';
async function arrive() {
  // Person 9 keeps their session and gets the long ID
  await run('UPDATE users SET id = ?, name = ? WHERE id = ?', ID, NAME, '9');
  await run('UPDATE sessions SET user = ? WHERE user = ?', ID, '9');
}

async function live() {
  const theirs = await post(9, 'Leaving build');
  const other = await post(2, 'Staying build');
  await ok('POST', `/creators/${ID}`, { on: true }, 1);
  await ok('PUT', '/me', { bio: 'Hello from the leaver', youtube: '' }, 9);
  await vote(other, 9, { v: 1, fun: true });
  await vote(theirs, 2);
  const said = (await ok('POST', `/builds/${other}/comments`, { text: 'Leaver was here' }, 9)).id;
  const reply = (await ok('POST', `/builds/${other}/comments`, { text: 'Mine' }, 2)).id;
  const onTheirs = (await ok('POST', `/builds/${theirs}/comments`, { text: 'Nice' }, 3)).id;
  await ok('POST', `/comments/${reply}/vote`, { v: 1 }, 9);
  await ok('POST', `/comments/${said}/vote`, { v: 1 }, 2);
  await ok('POST', `/comments/${onTheirs}/vote`, { v: 1 }, 4);
  await ok('POST', '/users/2/follow', { on: true }, 9);
  await ok('POST', `/users/${ID}/follow`, { on: true }, 3);
  await ok('POST', '/reports', { kind: 'build', target: other, reason: 'From leaver' }, 9);
  await ok('POST', '/reports', { kind: 'build', target: theirs, reason: 'About leaver' }, 4);
  await ok('POST', '/ideas', { title: 'Leaver idea' }, 9);
  const idea = (await ok('POST', '/ideas', { title: 'Staying idea' }, 2)).id;
  await ok('POST', `/ideas/${idea}/vote`, { on: true }, 9);
  await ok('POST', '/sync', { since: 0, changes: [{ kind: 'score', key: 'x', value: '5' }] }, 9);
  await run(
    `INSERT INTO setups (id, author, platform, input, aim, body, search, created, updated)
     VALUES ('s9', ?, 'pc', 'mouse', 'wrist', '{}', '', 1, 1), ('s2', '2', 'pc', 'mouse', 'wrist', '{}', '', 1, 1)`,
    ID,
  );
  await ok('POST', '/setups/s2/helpful', { on: true }, 9);
  await run('INSERT INTO players VALUES (?, ?, 1)', ID, '["46110000000000000"]');
  await run(
    `INSERT INTO build_matches VALUES (?, '77', ?, '1.0', 'pvp', 1, 1, 9, 3, 1, 1)`,
    ID,
    other,
  );
  await run(`INSERT INTO overlays VALUES (?, 'overlay-key', '{}', 1)`, ID);
  await run(`INSERT INTO build_versions VALUES (?, '0.9', '{}', 'Leaver note', 1)`, theirs);
  await run(
    `INSERT INTO remixes VALUES ('kept', ?, '1.0', '{}', 1), (?, ?, '1.0', '{}', 1)`,
    theirs,
    theirs,
    other,
  );
  await run(`INSERT INTO badges VALUES (?, 'remixer', 1)`, ID);
  await run(
    `INSERT INTO badge_state (user, title) VALUES (?, 'remixer') ON CONFLICT (user) DO UPDATE SET title = 'remixer'`,
    ID,
  );
  await run(`INSERT INTO beat_scores VALUES (?, ?, '78', 20, 20, 4, 1, 1, 1)`, other, ID);
  await run(`INSERT INTO channels VALUES (?, 'UCx', 1)`, ID);
  await run(`INSERT INTO page_links VALUES (?, '[]')`, ID);
  await run(`INSERT INTO videos VALUES (?, 'abcdefghijk', 'Leaver film', 1, 0, 0, 0, 0)`, ID);
  await run(
    `INSERT INTO challenge_entries (challenge, user, build, created) VALUES ('old', ?, ?, 1)`,
    ID,
    theirs,
  );
  return { theirs, other, reply };
}

test('the download has everything about the person, and nothing about others', async () => {
  await arrive();
  await live();
  const d = await ok('GET', '/me/data', undefined, 9);
  const empty = Object.entries(d).filter(([, v]) => Array.isArray(v) && !v.length);
  assert.deepEqual(
    empty.map(([k]) => k),
    ['scoresSet'],
  );
  assert.equal(d.account[0].name, NAME);
  assert.ok(!JSON.stringify(d).includes('Guardian'));
  assert.ok(!JSON.stringify(d).includes('overlay-key'));
  assert.equal(Object.keys(d.signIns[0]).join(), 'expires');
  assert.equal((await call('GET', '/me/data')).status, 401);
});

test('deleting the account leaves nothing of it in any table', async () => {
  await arrive();
  const { theirs, other, reply } = await live();
  assert.ok((await traces(ID, NAME, theirs)).length > 15);
  await ok('DELETE', '/me', undefined, 9);
  assert.deepEqual(await traces(ID, NAME, theirs, 'eaver', '46110000000000000'), []);
  assert.equal((await call('GET', '/me', undefined, 9)).status, 401);

  // Other people's things are still there, with totals that add up
  const b = await ok('GET', `/builds/${other}`);
  assert.deepEqual([b.up, b.down, b.fun, b.comments, b.stats], [1, 0, 0, 1, undefined]);
  const c = await db.prepare('SELECT up FROM comments WHERE id = ?').bind(reply).first();
  assert.equal(c.up, 0);
  const s = await db.prepare("SELECT helpful FROM setups WHERE id = 's2'").first();
  assert.equal(s.helpful, 0);
  assert.equal((await ok('GET', '/ideas')).ideas[0].votes, 0);
});

test('a banned person can take and erase their data, and stays banned', async () => {
  await arrive();
  await live();
  await ok('POST', `/ban/${ID}`, {}, 1);
  await run(
    `INSERT INTO sessions SELECT hash || 'x', ?, expires FROM sessions WHERE user = '2'`,
    ID,
  );
  // Their sign-in is gone, so reuse person 2's
  await run("DELETE FROM sessions WHERE user = '2'");
  await run('UPDATE sessions SET hash = substr(hash, 1, length(hash) - 1) WHERE user = ?', ID);
  assert.equal((await call('POST', '/ideas', { title: 'Hello there' }, 2)).status, 403);
  await ok('GET', '/me/data', undefined, 2);
  await ok('DELETE', '/me', undefined, 2);
  assert.deepEqual(await traces(ID), ['users']);
  assert.deepEqual(await traces(NAME, 'eaver'), []);
  const u = await db.prepare('SELECT name, banned FROM users WHERE id = ?').bind(ID).first();
  assert.deepEqual([u.name, u.banned], ['', 1]);
});

test('the pages for search engines link to both legal pages', async () => {
  const r = await mf.dispatchFetch('https://api.test/');
  const page = await r.text();
  assert.match(page, /href="[^"]*\/terms"/);
  assert.match(page, /href="[^"]*\/privacy"/);
});
