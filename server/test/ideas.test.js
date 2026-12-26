/** Build ideas: who can post, vote, report and answer, and what is left after a delete or a ban. */
import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { buildIn, sameAs } from '../src/ideas.js';
import { call, db, ok, post, run, signIn, unread } from './world.js';

const idea = async (who, title, more) => (await ok('POST', '/ideas', { title, ...more }, who)).id;
const list = async (name, who, page = 0) =>
  (await ok('GET', `/ideas?list=${name}&page=${page}`, undefined, who)).ideas;
const names = async (...a) => (await list(...a)).map((i) => i.title);
const one = async (id, who) => (await ok('GET', `/ideas/${id}`, undefined, who)).idea;
const vote = (id, who, on = true) => call('POST', `/ideas/${id}/vote`, { on }, who);
const mark = (id, status, video) => ok('PATCH', `/ideas/${id}`, { status, video }, 1);
const news = async (who) => {
  await unread(who); // checks that the saved count is right
  return (await ok('GET', '/notes', undefined, who)).notes.filter((n) => n.kind === 'idea');
};
const count = async (who) => (await ok('GET', '/notes/count', undefined, who)).unread;
const FILM = 'https://youtu.be/abcdefghijk';

beforeEach(async () => {
  for (const t of ['ideas', 'idea_votes', 'reports']) {
    await run(`DELETE FROM ${t}`);
  }
});

test('build links and repeats', () => {
  assert.equal(buildIn('https://site.test/x/builds/abc123?x=1#y'), 'abc123');
  assert.equal(buildIn('https://site.test/x/461/d2/builds/abc123/'), 'abc123');
  assert.equal(buildIn('abc123'), 'abc123');
  assert.equal(buildIn('https://site.test/x'), undefined);
  assert.equal(buildIn('hello there'), undefined);
  assert.equal(sameAs('  Shotguns  ONLY!! '), sameAs('shotguns only'));
  assert.equal(sameAs('🔥🔥'), '');
  assert.notEqual(sameAs('سيف فقط'), '');
});

test('lists, votes and paging', async () => {
  assert.deepEqual(await ok('GET', '/ideas'), { status: 200, ideas: [], more: false });
  const a = await idea(2, 'Only swords');
  const b = await idea(3, 'No jumping', { text: 'Not even once.' });
  assert.equal((await vote(b, 4)).votes, 1);
  assert.equal((await vote(b, 4)).votes, 1);
  assert.equal((await vote(a, 4)).votes, 1);
  assert.equal((await vote(a, 5)).votes, 2);
  assert.deepEqual(await names('top'), ['Only swords', 'No jumping']);
  assert.deepEqual(await names('new'), ['No jumping', 'Only swords']);
  assert.equal((await list('top', 5))[0].myVote, true);
  assert.equal((await list('top'))[0].myVote, false);
  assert.deepEqual(await vote(a, 5, false), { status: 200, votes: 1, myVote: false });
  assert.equal((await vote(a, 2)).status, 400);
  assert.equal((await vote('gone', 2)).status, 404);
  assert.deepEqual(await names('mine', 2), ['Only swords']);
  for (let i = 0; i < 100; i++) {
    await run(
      'INSERT INTO ideas (id, author, title, created, changed, votes) VALUES (?, ?, ?, ?, ?, ?)',
      `x${i}`,
      '6',
      `Idea ${i}`,
      i,
      i,
      i % 3,
    );
  }
  const seen = new Set();
  for (let page = 0; ; page++) {
    const r = await ok('GET', `/ideas?list=top&page=${page}`);
    r.ideas.forEach((i) => seen.add(i.id));
    if (!r.more) {
      assert.equal(page, 5);
      break;
    }
    assert.equal(r.ideas.length, 20);
  }
  assert.equal(seen.size, 102);
  assert.equal((await call('GET', '/ideas?list=top&page=-4')).ideas.length, 20);
  assert.equal((await ok('GET', '/ideas/titles')).titles.length, 102);
});

test('the lists start from an index', async () => {
  for (const order of ['i.votes DESC, i.created', 'i.created DESC']) {
    const { results } = await db
      .prepare(
        `EXPLAIN QUERY PLAN SELECT i.*, u.name FROM ideas i CROSS JOIN users u ON u.id = i.author
         LEFT JOIN idea_votes v ON v.idea = i.id AND v.user = '1'
         LEFT JOIN builds b ON b.id = i.build AND +b.hidden = 0
         WHERE i.status = 'open' AND i.hidden = 0 ORDER BY ${order} LIMIT 21`,
      )
      .all();
    const steps = results.map((r) => r.detail).join('\n');
    assert.match(steps, /SEARCH i USING INDEX ideas_/);
    assert.doesNotMatch(steps, /SCAN|TEMP B-TREE/);
  }
});

test('posting has limits, and a repeat is turned away', async () => {
  const a = await idea(2, 'Only swords');
  const again = await call('POST', '/ideas', { title: ' ONLY   swords! ' }, 3);
  assert.equal(again.status, 409);
  assert.match(again.error, /Only swords/);
  await idea(2, 'Two');
  await idea(2, 'Three');
  assert.equal((await call('POST', '/ideas', { title: 'Four' }, 2)).status, 429);
  await run('UPDATE ideas SET created = 1');
  for (let i = 0; i < 7; i++) {
    await idea(2, `Later ${i}`);
    await run('UPDATE ideas SET created = 1');
  }
  assert.match((await call('POST', '/ideas', { title: 'Eleven' }, 2)).error, /10 open/);
  await ok('DELETE', `/ideas/${a}`, undefined, 2);
  await idea(2, 'Eleven');
  // Turned down, so it can be asked for again
  const b = await idea(4, 'Fists');
  await mark(b, 'no');
  await idea(5, 'Fists');
});

test('two quick presses save one idea', async () => {
  const both = await Promise.all([1, 2].map(() => call('POST', '/ideas', { title: 'Twice' }, 7)));
  assert.deepEqual(both.map((r) => r.status).sort(), [200, 409]);
  assert.equal((await list('new')).length, 1);
});

test('bad requests never break it', async () => {
  const a = await idea(2, 'Only swords');
  for (const body of [[], [1], { title: 5 }, { title: null }, { title: '' }, { title: '🔥' }]) {
    assert.equal((await call('POST', '/ideas', body, 3)).status, 400, JSON.stringify(body));
  }
  for (const more of [
    { title: 'x'.repeat(81) },
    { title: '\u200b\u2066 ' },
    { text: 'x'.repeat(501) },
    { text: {} },
    { build: 7 },
    { build: 'nothing here' },
    { build: 'https://site.test/builds/new' },
  ]) {
    const r = await call('POST', '/ideas', { title: 'Fine', ...more }, 3);
    assert.equal(r.status, 400, JSON.stringify(more));
  }
  for (const body of [[], { on: 1 }, { on: 'yes' }, {}]) {
    assert.equal((await call('POST', `/ideas/${a}/vote`, body, 3)).status, 400);
  }
  for (const body of [[], { status: 'won' }, { status: ['open'] }, { hidden: 'yes' }]) {
    assert.equal((await call('PATCH', `/ideas/${a}`, body, 1)).status, 400);
  }
  for (const video of [undefined, '', 5, 'https://evil.test/abcdefghijk', 'javascript:alert(1)']) {
    assert.equal((await call('PATCH', `/ideas/${a}`, { status: 'filmed', video }, 1)).status, 400);
  }
  assert.equal((await call('GET', '/ideas?list=constructor')).status, 404);
  assert.equal((await call('GET', '/ideas?list=hidden', undefined, 2)).status, 404);
  assert.equal((await call('GET', '/ideas/nope')).status, 404);
  assert.equal((await call('PUT', `/ideas/${a}`, {}, 1)).status, 404);
  const id = await idea(3, 'سيف فقط 🔥\nnow', { text: '<b>hi</b>\n\u202eevil' });
  const got = await one(id);
  assert.equal(got.title, 'سيف فقط 🔥 now');
  assert.equal(got.text, '<b>hi</b>\nevil');
});

test('signed out, or not the owner', async () => {
  const a = await idea(2, 'Only swords');
  assert.equal((await call('POST', '/ideas', { title: 'x' })).status, 401);
  assert.equal((await call('GET', '/ideas?list=mine')).status, 401);
  for (const [m, path, body] of [
    ['POST', `/ideas/${a}/vote`, { on: true }],
    ['PATCH', `/ideas/${a}`, { status: 'picked' }],
    ['PATCH', `/ideas/${a}`, { hidden: true }],
    ['DELETE', `/ideas/${a}`, undefined],
  ]) {
    assert.equal((await call(m, path, body)).status, 401);
    if (!path.endsWith('vote')) {
      assert.equal((await call(m, path, body, 3)).status, 403);
    }
  }
  assert.equal((await call('PATCH', `/ideas/${a}`, { status: 'picked' }, 2)).status, 403);
  assert.deepEqual(await names('top'), ['Only swords']);
});

test('the build behind an idea', async () => {
  const b = await post(3, 'Sunline');
  const a = await idea(2, 'Play Sunline', { build: `https://site.test/s/builds/${b}` });
  const [shown] = await list('top');
  assert.equal(shown.build.title, 'Sunline');
  assert.equal(shown.build.look.equipped.length, 2);
  await ok('PATCH', `/builds/${b}`, { hidden: true }, 1);
  assert.equal((await list('top'))[0].build, undefined);
  assert.equal((await call('POST', '/ideas', { title: 'Hidden', build: b }, 4)).status, 400);
  await ok('PATCH', `/builds/${b}`, { hidden: false }, 1);
  await ok('DELETE', `/builds/${b}`, undefined, 3);
  assert.equal((await one(a)).build, undefined);
});

test('picked and filmed: the lists, and one notification each', async () => {
  const a = await idea(2, 'Only swords');
  await vote(a, 4);
  await mark(a, 'picked');
  assert.deepEqual(await names('top'), []);
  assert.deepEqual(await names('picked'), ['Only swords']);
  assert.equal((await vote(a, 5)).status, 400);
  assert.equal((await vote(a, 4, false)).votes, 0);
  assert.equal((await call('DELETE', `/ideas/${a}`, undefined, 2)).status, 400);
  let [n] = await news(2);
  assert.deepEqual([n.what, n.idea.id, n.idea.title, n.read], ['picked', a, 'Only swords', false]);
  assert.equal(await count(2), 1);
  await mark(a, 'open');
  assert.deepEqual(await news(2), []);
  assert.equal(await count(2), 0);
  await mark(a, 'picked');
  await mark(a, 'picked');
  assert.equal((await news(2)).length, 1);
  assert.equal(await count(2), 0);
  await mark(a, 'filmed', FILM);
  [n] = await news(2);
  assert.equal(n.what, 'filmed');
  assert.equal((await news(2)).length, 1);
  assert.equal(await count(2), 1);
  assert.equal((await list('filmed'))[0].video, FILM);
  await mark(a, 'open');
  assert.equal((await list('top'))[0].video, '');
  await mark(a, 'filmed', FILM);
  assert.equal(await count(2), 0);
  await ok('DELETE', `/ideas/${a}`, undefined, 1);
  assert.deepEqual(await news(2), []);
  // Turned off, and the owner's own
  await ok('PUT', '/notes/settings', { off: ['idea'] }, 3);
  await mark(await idea(3, 'Fists'), 'picked');
  assert.deepEqual(await news(3), []);
  await mark(await idea(1, 'My own'), 'picked');
  assert.deepEqual(await news(1), []);
});

test('reports hide it, and the owner can bring it back', async () => {
  const a = await idea(2, 'Rude words', { text: 'very' });
  await mark(a, 'picked');
  const report = (who) => ok('POST', '/reports', { kind: 'idea', target: a, reason: 'Rude' }, who);
  await report(3);
  await report(4);
  assert.equal((await list('picked')).length, 1);
  await report(5);
  assert.equal((await list('picked')).length, 0);
  assert.equal((await call('GET', `/ideas/${a}`)).status, 404);
  assert.equal((await one(a, 2)).hidden, true);
  assert.deepEqual(await news(2), []);
  const { reports } = await ok('GET', '/reports', undefined, 1);
  assert.deepEqual([reports[0].kind, reports[0].text], ['ideas', 'Rude words\nvery']);
  assert.deepEqual(await names('hidden', 1), ['Rude words']);
  await ok('PATCH', `/ideas/${a}`, { hidden: false }, 1);
  assert.equal((await list('picked')).length, 1);
  assert.equal((await ok('GET', '/reports', undefined, 1)).reports.length, 0);
  await ok('PATCH', `/ideas/${a}`, { hidden: true }, 1);
  assert.equal(await count(2), 0);
});

test('bans and deleted accounts take their votes with them', async () => {
  const a = await idea(2, 'Only swords');
  const b = await idea(3, 'Fists');
  for (const who of [4, 5, 6]) {
    await vote(a, who);
  }
  await vote(b, 4);
  await vote(b, 2);
  await ok('POST', '/ban/4', {}, 1);
  await ok('POST', '/ban/4', {}, 1);
  assert.deepEqual(
    (await list('top')).map((i) => i.votes),
    [2, 1],
  );
  assert.notEqual((await vote(a, 4)).status, 200);
  await ok('DELETE', '/me', undefined, 5);
  assert.equal((await one(a)).votes, 1);
  await ok('DELETE', '/me', undefined, 2);
  assert.deepEqual(
    (await list('top')).map((i) => [i.title, i.votes]),
    [['Fists', 0]],
  );
  await ok('POST', '/ban/3', {}, 1);
  assert.deepEqual(await list('top'), []);
  assert.deepEqual(await names('hidden', 1), ['Fists']);
  await ok('POST', '/ban/3', { on: false }, 1);
  assert.deepEqual(await list('top'), []);
  await ok('PATCH', `/ideas/${b}`, { hidden: false }, 1);
  assert.deepEqual(await names('top'), ['Fists']);
  await ok('POST', '/ban/4', { on: false }, 1);
  await signIn(4);
  assert.equal((await vote(b, 4)).votes, 1);
  const left = await db.prepare('SELECT COUNT(*) AS n FROM idea_votes').first();
  assert.equal(left.n, 1);
});
