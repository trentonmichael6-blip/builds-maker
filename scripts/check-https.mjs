/**
 * Asks the live site and server for their plain http addresses, right after a publish.
 * A browser can't check this: it switches these addresses to https by itself before asking.
 *
 * Usage: node scripts/check-https.mjs <site address> <server address>
 */
const [site, api] = process.argv.slice(2).map((a) => a.replace(/\/$/, ''));
const http = (a) => a.replace(/^https:/, 'http:');
const ask = (url, init) =>
  fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(15_000), ...init });

async function moves(from, to) {
  const r = await ask(from);
  const where = r.headers.get('Location');
  if (r.status !== 301 || where !== to) {
    throw new Error(`answered ${r.status} ${where ?? ''}`);
  }
}
async function refuses(path, init) {
  const r = await ask(http(api) + path, init);
  if (r.status !== 403 || r.headers.get('Location')) {
    throw new Error(`answered ${r.status}`);
  }
}

const checks = [
  [
    'The site moves http to https. If this fails, turn on "Enforce HTTPS" in the repo\'s Settings, Pages',
    () => moves(`${http(site)}/`, `${site}/`),
  ],
  [
    'The server moves http pages to https',
    () => moves(`${http(api)}/all-builds`, `${api}/all-builds`),
  ],
  [
    'The server refuses an http sign-in',
    () => refuses('/signin/refresh', { method: 'POST', body: '{"refreshToken":"made-up"}' }),
  ],
  ['The server refuses an http post', () => refuses('/builds', { method: 'POST', body: '{}' })],
  [
    'The server refuses http private data',
    () => refuses('/me/data', { headers: { Authorization: 'Bearer made-up' } }),
  ],
  [
    'The server tells browsers to stay on https',
    async () => {
      for (const path of ['/', '/home']) {
        const said = (await ask(api + path)).headers.get('Strict-Transport-Security');
        if (!/^max-age=[1-9]\d*$/.test(said ?? '')) {
          throw new Error(`${path} said ${said}`);
        }
      }
    },
  ],
  [
    'Every address in the sitemap is https',
    async () => {
      const all = [...(await (await ask(`${api}/sitemap.xml`)).text()).matchAll(/<loc>([^<]*)/g)];
      if (!all.length || !all.every(([, a]) => a.startsWith('https://'))) {
        throw new Error('one is not, or it is empty');
      }
    },
  ],
];

let bad = 0;
for (const [name, check] of checks) {
  // A new version can take a little while to reach everywhere
  for (let left = 4; left > 0; left--) {
    try {
      await check();
      console.log(`OK  ${name}`);
      break;
    } catch (e) {
      if (left > 1) {
        await new Promise((done) => setTimeout(done, Number(process.env.WAIT_MS ?? 10_000)));
      } else {
        bad++;
        console.log(`::error::${name}: ${e.message}`);
      }
    }
  }
}
process.exit(bad ? 1 : 0);
