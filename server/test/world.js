/** A server with 14 people and helpers to run weekly challenges in tests. */
import { Miniflare } from 'miniflare';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import { after, before, beforeEach } from 'node:test';
import { weekStart } from '../src/challenge.js';
import { grown, noBadges } from './grown.js';

export let mf;
let bungie;
export let db;
const s = {};
export const GUN = 11;
const PEOPLE = 14;

export async function call(method, path, body, who) {
  const r = await mf.dispatchFetch(`https://api.test${path}`, {
    method,
    headers: {
      'CF-Connecting-IP': crypto.randomUUID(),
      ...(who ? { Authorization: `Bearer ${s[who]}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: r.status, ...(await r.json()) };
}
export const ok = async (...args) => {
  const r = await call(...args);
  assert.equal(r.status, 200, `${args[0]} ${args[1]}: ${r.error}`);
  return r;
};
export const run = (sql, ...a) =>
  db
    .prepare(sql)
    .bind(...a)
    .run();
export const signIn = async (n) => {
  s[n] = (await call('POST', '/auth', { token: `user${n}` })).session;
};
export const post = async (who, title = `Build by ${who}`) =>
  (
    await ok(
      'POST',
      '/builds',
      {
        title,
        mode: 'PvP',
        classType: 1,
        summary: 'Slide and shoot.',
        howTo: 'x',
        tags: ['Solar'],
        loadout: { equipped: [{ hash: GUN }, { hash: 12 }] },
      },
      who,
    )
  ).id;
export const plan = async () =>
  (
    await ok(
      'POST',
      '/challenge',
      {
        title: 'Gun week',
        rules: '',
        items: [{ name: 'Gun', hashes: [GUN] }],
        twists: [],
        starts: weekStart(Date.now()),
      },
      1,
    )
  ).id;
export const finish = (id) =>
  run('UPDATE challenges SET ends = ? WHERE id = ?', Date.now() - 1, id);
export const vote = (build, who, v = { v: 1 }) => ok('POST', `/builds/${build}/vote`, v, who);
/** Points by person. Entered in that order, one minute apart. */
export async function enterAll(id, points) {
  const b = {};
  for (const [i, [who, n]] of Object.entries(points).entries()) {
    b[who] = await post(who);
    await ok('POST', `/challenge/${id}/enter`, { build: b[who] }, who);
    await run(
      'UPDATE challenge_entries SET created = ? WHERE challenge = ? AND user = ?',
      1000 + i,
      id,
      who,
    );
    let left = n;
    for (let v = PEOPLE; left > 0; v--) {
      if (String(v) !== who) {
        await vote(b[who], v);
        left--;
      }
    }
  }
  return b;
}
export const get = (id, who) => ok('GET', `/challenge/${id}`, undefined, who);
export const placesIn = async (id, who) =>
  Object.fromEntries((await get(id, who)).entries.map((e) => [e.author.id, e.place]));
export const won = async (who) =>
  (await ok('GET', '/notes', undefined, who)).notes.filter((n) => n.kind === 'won');
/** Unread notifications about places, after checking that the saved count is right */
export const unread = async (who) => {
  const r = await db
    .prepare(
      `SELECT COALESCE(SUM(read = 0), 0) AS n, COALESCE(SUM(read = 0 AND kind = 'won'), 0) AS won,
         (SELECT unread FROM note_state WHERE user = ?1) AS saved FROM notes WHERE user = ?1`,
    )
    .bind(String(who))
    .first();
  assert.equal(r.saved ?? 0, r.n);
  return r.won;
};
export const out = (id, user, on) =>
  ok('POST', `/challenge/${id}/out`, { user, on, why: 'Rules' }, 1);

before(async () => {
  bungie = http
    .createServer((q, r) => {
      const n = /Bearer user(\d+)/.exec(q.headers.authorization ?? '')?.[1];
      r.setHeader('content-type', 'application/json');
      r.end(
        JSON.stringify({
          ErrorCode: 1,
          Response: { bungieNetUser: { membershipId: n, uniqueName: `Guardian${n}` } },
        }),
      );
    })
    .listen(0);
  await new Promise((r) => bungie.once('listening', r));
  mf = new Miniflare({
    modules: true,
    modulesRoot: 'src',
    scriptPath: 'src/worker.js',
    modulesRules: [{ type: 'ESModule', include: ['**/*.js'] }],
    compatibilityDate: '2026-01-01',
    d1Databases: ['DB'],
    bindings: {
      WEB_API_KEY: 'x',
      ADMIN_ID: '1',
      SITE_ORIGIN: 'https://site.test',
      BUNGIE_ORIGIN: `http://127.0.0.1:${bungie.address().port}`,
    },
  });
  db = await mf.getD1Database('DB');
  for (const sql of fs.readFileSync('schema.sql', 'utf8').split(';')) {
    if (sql.trim()) {
      await db.prepare(sql).run();
    }
  }
  await grown(db);
});
beforeEach(async () => {
  for (const t of [
    'notes',
    'note_state',
    'builds',
    'votes',
    'challenges',
    'challenge_entries',
    'episodes',
    'tested',
    'build_matches',
    'featured',
  ]) {
    await run(`DELETE FROM ${t}`);
  }
  await run('DELETE FROM users');
  for (let n = 1; n <= PEOPLE; n++) {
    await signIn(n);
  }
  // Everyone was here before the challenge
  await run('UPDATE users SET created = 1');
  await noBadges(run);
});
after(async () => {
  await mf.dispose();
  bungie.close();
});
