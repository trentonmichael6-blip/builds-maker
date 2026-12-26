import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dimLink, fromPage, shortLink, tooMany } from '../src/dimlink.js';

class Fail extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
const loadout = {
  id: '5wg7qzq',
  name: 'Daybreak 3.1',
  classType: 1,
  equipped: [
    { id: '6917530212615578299', hash: 767170345, socketOverrides: { 1: 1124871858, x: 4 } },
    { id: '6917530212615578300', hash: '218787950' },
    { hash: 'nope' },
  ],
  unequipped: [{ id: '1', hash: 5 }],
  notes: "Dodge & peek. It's #PvP",
  parameters: { mods: [4183296050, 'x'], query: 'secret' },
};
const full = `https://app.destinyitemmanager.com/loadouts?${new URLSearchParams({ loadout: JSON.stringify(loadout) })}`;
const page = `<html><a href="https://example.com/?loadout=1">x</a><a href="${full.replaceAll('&', '&amp;').replaceAll("'", '&#39;')}">Open Loadout in DIM</a></html>`;
let who = 0;
const run = (url, get) => dimLink(url, `t${++who}`, Fail, get);
const never = () => assert.fail('should not go online');

test('only dim.gg share links are ever fetched', () => {
  assert.equal(shortLink('dim.gg/5wg7qzq/Daybreak-3.1'), 'https://dim.gg/5wg7qzq');
  assert.equal(shortLink(' https://dim.gg/5wg7qzq?a=1 '), 'https://dim.gg/5wg7qzq');
  for (const bad of [
    null,
    '',
    'https://dim.gg/',
    'https://dim.gg.evil.com/5wg7qzq',
    'https://dim.gg@evil.com/5wg7qzq',
    'https://evil.com/dim.gg/5wg7qzq',
    'http://127.0.0.1/5wg7qzq',
    'file:///etc/passwd',
    'https://dim.gg/../../x',
  ]) {
    assert.equal(shortLink(bad), undefined, String(bad));
  }
});

test('reads the page behind a dim.gg link and drops instance ids', async () => {
  const asked = [];
  const r = await run('https://dim.gg/5wg7qzq/Daybreak-3.1', async (u, o) => {
    asked.push([u, o.redirect]);
    return new Response(page);
  });
  assert.deepEqual(asked, [['https://dim.gg/5wg7qzq', 'manual']]);
  assert.deepEqual(r, {
    name: 'Daybreak 3.1',
    notes: "Dodge & peek. It's #PvP",
    classType: 1,
    equipped: [{ hash: 767170345, socketOverrides: { 1: 1124871858 } }, { hash: 218787950 }],
    parameters: { mods: [4183296050] },
  });
  assert.ok(!JSON.stringify(r).includes('69175'));
});

test('a full link is read without going online', async () => {
  assert.equal((await run(full, never)).name, 'Daybreak 3.1');
  await assert.rejects(run(full.replace('app.', 'app.evil.'), never), { status: 400 });
});

test('redirects stay on DIM and stop', async () => {
  const to = (location) => async () =>
    new Response(null, { status: 302, headers: { Location: location } });
  assert.equal((await run('dim.gg/5wg7qzq', to(full))).classType, 1);
  await assert.rejects(run('dim.gg/5wg7qzq', to('http://169.254.169.254/latest')), { status: 422 });
  let n = 0;
  await assert.rejects(
    run('dim.gg/5wg7qzq', (u) => (n++, to('https://dim.gg/5wg7qzq')(u))),
    { status: 422 },
  );
  assert.equal(n, 4);
});

test('bad answers give a plain message', async () => {
  await assert.rejects(
    run('dim.gg/5wg7qzq', async () => new Response('', { status: 404 })),
    {
      status: 404,
    },
  );
  await assert.rejects(
    run('dim.gg/5wg7qzq', async () => new Response('<p>hi</p>')),
    {
      status: 422,
    },
  );
  await assert.rejects(
    run('dim.gg/5wg7qzq', async () => new Response(page + 'x'.repeat(600_000))),
    { status: 422 },
  );
  await assert.rejects(
    run('dim.gg/5wg7qzq', () => Promise.reject(new Error('down'))),
    { status: 502 },
  );
  assert.equal(
    fromPage('<a href="https://app.destinyitemmanager.com/loadouts?loadout=%7Bbad">'),
    undefined,
  );
});

test('one address can only ask so often', async () => {
  const now = 1e12;
  for (let i = 0; i < 20; i++) {
    assert.equal(tooMany('same', now), false);
  }
  assert.equal(tooMany('same', now), true);
  assert.equal(tooMany('other', now), false);
  assert.equal(tooMany('same', now + 60_001), false);
});
