// Runs the community server locally with a stand-in for Bungie.net sign-in.
import { Miniflare } from 'miniflare';
import fs from 'node:fs';
import http from 'node:http';
const port = Number(process.env.PORT ?? 8445);
const people = { a: ['1', 'Admin#0001'], b: ['2', 'Tester#0002'] };
// Optional: a JSON file of item definitions by hash, to try challenge twists
const items = process.env.ITEM_DEFS
  ? JSON.parse(fs.readFileSync(process.env.ITEM_DEFS, 'utf8'))
  : {};
// Optional: a JSON file of match reports by id
const reports = process.env.REPORTS ? JSON.parse(fs.readFileSync(process.env.REPORTS, 'utf8')) : {};
const bungie = http
  .createServer((q, r) => {
    const p = people[/Bearer (\w+)/.exec(q.headers.authorization ?? '')?.[1]];
    r.setHeader('content-type', 'application/json');
    const item = /InventoryItemDefinition\/(\d+)\//.exec(q.url)?.[1];
    if (item) {
      r.end(JSON.stringify({ ErrorCode: 1, Response: items[item] }));
      return;
    }
    const match = /CarnageReport\/(\d+)\//.exec(q.url)?.[1];
    if (match) {
      r.end(JSON.stringify({ ErrorCode: reports[match] ? 1 : 1653, Response: reports[match] }));
      return;
    }
    // Stands in for YouTube: a channel feed, and a channel page to find the ID on
    if (q.url.startsWith('/feeds/videos.xml')) {
      r.setHeader('content-type', 'text/xml');
      r.end(process.env.FEED ? fs.readFileSync(process.env.FEED, 'utf8') : '<feed></feed>');
      return;
    }
    if (q.url.startsWith('/@')) {
      r.end('<meta itemprop="identifier" content="UCaaaaaaaaaaaaaaaaaaaaaa">');
      return;
    }
    if (q.url.includes('GetMembershipsById')) {
      const destinyMemberships = [{ membershipId: '4611686018000000001' }];
      r.end(JSON.stringify({ ErrorCode: 1, Response: { destinyMemberships } }));
      return;
    }
    r.end(
      JSON.stringify(
        p
          ? { ErrorCode: 1, Response: { bungieNetUser: { membershipId: p[0], uniqueName: p[1] } } }
          : { ErrorCode: 99 },
      ),
    );
  })
  .listen(port + 1);
const mf = new Miniflare({
  modules: true,
  modulesRoot: 'src',
  scriptPath: 'src/worker.js',
  modulesRules: [{ type: 'ESModule', include: ['**/*.js'] }],
  compatibilityDate: '2026-01-01',
  d1Databases: ['DB'],
  port,
  https: true,
  bindings: {
    WEB_API_KEY: 'x',
    ADMIN_ID: '1',
    SITE_ORIGIN: process.env.SITE_ORIGIN ?? 'https://localhost:8444',
    SITE_URL: `${process.env.SITE_ORIGIN ?? 'https://localhost:8444'}/builds-maker/`,
    BUNGIE_ORIGIN: `http://127.0.0.1:${port + 1}`,
    YOUTUBE_ORIGIN: `http://127.0.0.1:${port + 1}`,
    ...(process.env.LITE_URL && { LITE_URL: process.env.LITE_URL }),
  },
});
const db = await mf.getD1Database('DB');
for (const x of fs.readFileSync('schema.sql', 'utf8').split(';'))
  if (x.trim()) await db.prepare(x).run();
// Optional: a file with one JSON [sql, ...values] per line, to start with some data
if (process.env.SEED) {
  for (const line of fs.readFileSync(process.env.SEED, 'utf8').split('\n').filter(Boolean)) {
    const [sql, ...values] = JSON.parse(line);
    await db
      .prepare(sql)
      .bind(...values)
      .run();
  }
}
await mf.ready;
console.log('ready');
