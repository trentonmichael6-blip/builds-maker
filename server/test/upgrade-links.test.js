import assert from 'node:assert/strict';
import { test } from 'node:test';
import { migrate, upgrade } from '../upgrade-links.mjs';

test('old links require direct HTTPS success on a supported host', async () => {
  const source = 'http://www.youtube.com/watch?v=handmade001';
  const ok = async (url, init) => {
    assert.equal(url, source.replace('http:', 'https:'));
    assert.equal(init.redirect, 'error');
    assert.equal(init.method, 'HEAD');
    return { status: 200 };
  };
  assert.equal(await upgrade(source, ok), source.replace('http:', 'https:'));
  for (const result of [{ status: 404 }, { status: 200, redirected: true }, { status: 503 }]) {
    assert.equal(await upgrade(source, async () => result), source);
  }
  let calls = 0;
  for (const url of [
    'http://localhost/',
    'http://youtube.com.invalid/',
    source + '&token=test',
    'http://name@youtube.com/',
  ]) {
    assert.equal(
      await upgrade(url, async () => {
        calls++;
      }),
      url,
    );
  }
  assert.equal(calls, 0);
});

test('migration defaults to dry-run and preserves other fields', async () => {
  const old = JSON.stringify({ video: 'http://youtu.be/handmade001', title: 'Same' });
  let writes = 0;
  const query = async (sql, args) => {
    if (sql.startsWith('SELECT'))
      return { results: sql.includes('FROM builds ') && !args[0] ? [{ k: 'abc', val: old }] : [] };
    assert.deepEqual(args, [old.replace('http:', 'https:'), 'abc', old]);
    writes++;
    return { meta: { changes: 1 } };
  };
  const ok = async () => ({ status: 200 });
  assert.deepEqual(await migrate(query, undefined, ok), { checked: 1, verified: 1, changed: 0 });
  assert.equal(writes, 0);
  assert.equal((await migrate(query, true, ok)).changed, 1);
  assert.equal(writes, 1);
});
