import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import zlib from 'node:zlib';

const script = path.resolve('../scripts/check-secrets.mjs');
const env = {
  WEB_OAUTH_CLIENT_SECRET: 'Ab.c-dEf/gh+1234567890',
  CLOUDFLARE_API_TOKEN: 'cf_token_0987654321_zyx',
};
function check(files, keys = env) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'site-'));
  for (const [name, data] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), data);
  }
  const r = spawnSync('node', [script, dir], { env: { PATH: process.env.PATH, ...keys } });
  fs.rmSync(dir, { recursive: true });
  const said = `${r.stdout}${r.stderr}`;
  for (const key of Object.values(env)) {
    assert.ok(!said.includes(key), 'it printed a key');
  }
  return { ok: r.status === 0, said };
}
const { WEB_OAUTH_CLIENT_SECRET: secret, CLOUDFLARE_API_TOKEN: token } = env;

test('a clean site passes', () => {
  assert.ok(check({ 'index.html': '<p>hi</p>', 'a/b.js': 'let a = 1' }).ok);
});

test('a key anywhere, in any form, stops the publish', () => {
  for (const [name, data] of [
    ['main.js', `x="${secret}"`],
    ['main.js', `x="${token}"`],
    ['deep/er/data.json', JSON.stringify({ a: secret })],
    ['link.html', `?s=${encodeURIComponent(secret)}`],
    ['main.js.br', zlib.brotliCompressSync(`x="${secret}"`)],
    ['data.gz', zlib.gzipSync(`x="${token}"`)],
    ['pic.png', Buffer.concat([Buffer.from([0, 255, 254]), Buffer.from(token)])],
    ...['', 'a', 'ab'].map((p) => ['b.js', Buffer.from(`${p}${secret} more`).toString('base64')]),
  ]) {
    const r = check({ 'index.html': 'hi', [name]: data });
    assert.ok(!r.ok, name);
    assert.match(r.said, new RegExp(`(CLIENT_SECRET|API_TOKEN) is inside ${name}`));
  }
});

test('it never passes without really checking', () => {
  assert.ok(!check({ 'a.js': 'x' }, { ...env, CLOUDFLARE_API_TOKEN: '' }).ok);
  assert.ok(!check({ 'a.js': 'x' }, { CLOUDFLARE_API_TOKEN: token }).ok);
  assert.ok(!check({}).ok);
  assert.ok(!check({ 'a.js.br': 'not really packed' }).ok);
});

test('Discord webhooks are looked for once they are set', () => {
  const hook = 'https://discord.com/api/webhooks/123456789012345678/abcdefghijklmnopqrstuvwxyz';
  const r = check({ 'a.js': `x="${hook}"` }, { ...env, DISCORD_BUGS_WEBHOOK: hook });
  assert.ok(!r.ok);
  assert.ok(!r.said.includes(hook));
  assert.ok(check({ 'a.js': 'x' }, { ...env, DISCORD_BUGS_WEBHOOK: '' }).ok);
});
