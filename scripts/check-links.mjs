/**
 * Finds links that go nowhere.
 *
 * node scripts/check-links.mjs             Links between our own pages. A broken one stops the publish.
 * node scripts/check-links.mjs --outside   Also asks other sites if their pages are still there. Those
 *                                          only give a warning, since any site can be down for a while.
 * node scripts/check-links.mjs --live <server address>
 *                                          After a publish: opens the server's pages and their links.
 */
import fs from 'node:fs';
import path from 'node:path';

const walk = (dir, ext) =>
  fs
    .readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .filter((f) => ext.test(f) && !/\.test\.|\.d\.ts$/.test(f))
    .map((f) => path.join(dir, f));
const read = (f) =>
  fs
    .readFileSync(f, 'utf8')
    .replace(/(?<![\w'"*])\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' '))
    .replace(/^\s*\/\/.*$/gm, '');

/** Every address the site has, from the routes themselves. */
export function routes() {
  const app = read('src/app/App.tsx');
  const inside = read('src/app/shell/Destiny.tsx');
  const open = read('src/app/sign-in/PublicPages.tsx');
  const found = (text) => [...text.matchAll(/\bpath="([^"]+)"/g)].map((m) => m[1]);
  const all = new Set(['', ...found(app), ...found(inside), ...found(open)]);
  all.delete('*');
  return { all: [...all].filter((p) => !p.startsWith(':')), inside: found(inside), open };
}
const shape = (route) =>
  new RegExp(`^${route.replace(/\/\*$/, '(?:/.*)?').replace(/:\w+/g, '[^/]+')}$`);

/** What each file links to, with X in place of the parts that change. */
export function links(text) {
  const out = [];
  const add = (m, raw) => {
    // Only what surely starts at the top or one level up. The rest is put together elsewhere.
    const to = raw
      .replace(/^\$\{(?:accountRoute\([^)]*\)|path|base)\}/, '')
      .replace(/\$\{(?:[^{}]|\{[^{}]*\}|`[^`]*`)*\}/g, 'X');
    if (/^(?:\/|\.\.\/)/.test(to)) {
      out.push({ to, line: text.slice(0, m.index).split('\n').length });
    }
  };
  for (const m of text.matchAll(
    /(?:\bto=\{?|\bto: |\bnavigate\(\s*|\bpage\(|\bgo\()(?:"([^"]*)"|'([^']*)'|`((?:[^`$]|\$(?!\{)|\$\{(?:[^{}`]|`[^`]*`|\{[^{}]*\})*\})*)`)/g,
  )) {
    add(m, m[1] ?? m[2] ?? m[3]);
  }
  return out;
}

export function brokenInside() {
  const { all, inside, open } = routes();
  const shapes = all.map(shape);
  const files = walk('src/app', /\.tsx?$/);
  const ids = new Set();
  for (const f of files) {
    for (const m of read(f).matchAll(/\bid(?:="|: ')([\w-]+)["']/g)) {
      ids.add(m[1]);
    }
  }
  const broken = [];
  let count = 0;
  for (const f of files) {
    for (const { to, line } of links(read(f))) {
      count++;
      const [, address, hash] = /^(?:\/|(?:\.\.\/)+)([^?#]*)(?:\?[^#]*)?(?:#(.*))?$/.exec(to);
      const clean = address.replace(/^X\/dX\//, '').replace(/\/$/, '');
      if (!shapes.some((s) => s.test(clean)) && clean !== 'X') {
        broken.push(`${f}:${line} goes to ${to}, and there is no such page`);
      } else if (hash && !hash.includes('X') && !ids.has(hash)) {
        broken.push(`${f}:${line} goes to ${to}, and nothing on that page is called ${hash}`);
      }
    }
  }
  // Signed out, a page is either open to everyone or asks for a sign-in. It is never "not found".
  const known = [...open.matchAll(/(?:path="|^\s+')([a-z][\w:/*-]*)["']/gm)].map((m) => m[1]);
  for (const p of inside.filter(
    (x) => !['*', '/'].includes(x) && !/^builds\/(?:new|:buildId\/edit)$/.test(x),
  )) {
    if (!known.some((k) => k === p || (k.endsWith('/*') && p.startsWith(k.slice(0, -2))))) {
      broken.push(`src/app/sign-in/PublicPages.tsx doesn't know the page ${p}`);
    }
  }
  return { broken, count };
}

/** Links to other sites that are written in the code. */
export function outside() {
  const found = new Map();
  const skip = /^https:\/\/(?:www\.bungie\.net\/en\/OAuth|localhost|[^/]*\.test\b|schema\.org)/;
  for (const f of [
    ...walk('src/app/shell', /\.tsx?$/),
    ...walk('src/app/clarity', /about\.ts$/),
    ...walk('src/app/report-player', /links\.ts$/),
    ...walk('src/app/community', /\.tsx?$/),
    ...walk('src/app/guns', /\.tsx?$/),
    ...walk('src/app/login', /\.tsx?$/),
    ...walk('src/app/settings', /\.tsx?$/),
  ]) {
    for (const m of read(f).matchAll(/https:\/\/[^\s"'`<>)\\]+/g)) {
      if (!m[0].includes('${') && !skip.test(m[0]) && /\w\.\w/.test(m[0])) {
        found.set(m[0], f);
      }
    }
  }
  return found;
}

const ask = (url, init) =>
  fetch(url, {
    signal: AbortSignal.timeout(15_000),
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; BuildsMakerLinkCheck)' },
    ...init,
  });

async function each(list, fn, atOnce = 6) {
  const queue = [...list];
  await Promise.all(
    Array.from({ length: atOnce }, async () => {
      while (queue.length) {
        await fn(queue.shift());
      }
    }),
  );
}

async function checkOutside() {
  const all = outside();
  let bad = 0;
  await each(all, async ([url, f]) => {
    let said;
    try {
      const r = await ask(url);
      // Many sites turn programs away with these. The page is there.
      said =
        r.ok || [401, 403, 405, 406, 429, 503, 999].includes(r.status) ? '' : `answers ${r.status}`;
    } catch (e) {
      said = e.name === 'TimeoutError' ? 'takes too long to answer' : "doesn't answer";
    }
    if (said) {
      bad++;
      console.log(`::warning file=${f}::${url} ${said}`);
    }
  });
  console.log(`Asked ${all.size} other sites. ${bad} may be broken.`);
}

/** A sample of the server's pages, and every link on them to another of its pages. */
async function checkLive(server) {
  const map = await (await ask(`${server}/sitemap.xml`)).text();
  const pages = [...map.matchAll(/<loc>([^<]+)/g)].map((m) => m[1]);
  const step = Math.max(1, Math.floor(pages.length / 30));
  const seen = new Map();
  await each(
    pages.filter((_, i) => i % step === 0).slice(0, 30),
    async (page) => {
      const r = await ask(page).catch(() => undefined);
      if (!r?.ok) {
        console.log(`::warning::${page} is in the sitemap and answers ${r?.status ?? 'nothing'}`);
        return;
      }
      for (const m of (await r.text()).matchAll(/href="(\/[^"#]*)/g)) {
        seen.set(m[1].replaceAll('&amp;', '&'), page);
      }
    },
    4,
  );
  let bad = 0;
  await each(
    [...seen].slice(0, 150),
    async ([to, page]) => {
      const r = await ask(server + to).catch(() => undefined);
      if (!r?.ok) {
        bad++;
        console.log(`::warning::${page} links to ${to}, which answers ${r?.status ?? 'nothing'}`);
      }
    },
    4,
  );
  console.log(
    `Followed ${Math.min(seen.size, 150)} links on the server's pages. ${bad} are broken.`,
  );
}

if (process.argv[1]?.endsWith('check-links.mjs')) {
  const live = process.argv.indexOf('--live');
  if (live > 0) {
    await checkLive(process.argv[live + 1].replace(/\/$/, ''));
  } else {
    const { broken, count } = brokenInside();
    for (const b of broken) {
      console.log(`::error::${b}`);
    }
    console.log(`Checked ${count} links between our pages. ${broken.length} are broken.`);
    if (process.argv.includes('--outside')) {
      await checkOutside();
    }
    process.exitCode = broken.length ? 1 : 0;
  }
}
