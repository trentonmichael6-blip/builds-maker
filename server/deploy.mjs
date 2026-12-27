/**
 * Publishes the community server: makes the database if it isn't there, applies
 * the schema, uploads the Worker and turns on its workers.dev address.
 * Safe to run again. It never deletes anything.
 */
import fs from 'node:fs';

const env = process.env;
for (const value of [env.SITE_URL, env.PUBLIC_URL, ...(env.SITE_ORIGIN ?? '').split(',')]) {
  if (value && new URL(value).protocol !== 'https:') {
    throw new Error('Production site addresses must use HTTPS.');
  }
}
const NAME = 'builds-maker-api';
const base = `${env.CLOUDFLARE_API_BASE ?? 'https://api.cloudflare.com/client/v4'}/accounts/${env.CLOUDFLARE_ACCOUNT_ID.trim()}`;
const here = new URL('.', import.meta.url);

async function cf(what, method, path, body, optional = false) {
  const form = body instanceof FormData;
  const r = await fetch(base + path, {
    method,
    headers: {
      Authorization: `Bearer ${env.CLOUDFLARE_API_TOKEN.trim()}`,
      ...(body && !form && { 'Content-Type': 'application/json' }),
    },
    body: form ? body : body && JSON.stringify(body),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok || !data.success) {
    if (optional) {
      return undefined;
    }
    const why = (data.errors ?? []).map((e) => `${e.message} (${e.code})`).join(', ');
    console.log(`::error::Couldn't ${what}: ${why || `HTTP ${r.status}`}`);
    process.exit(1);
  }
  return data.result;
}

const found = await cf('open the database list', 'GET', `/d1/database?name=${NAME}`);
const db =
  found.find((d) => d.name === NAME) ??
  (await cf('create the database', 'POST', '/d1/database', { name: NAME }));
await cf('set up the database', 'POST', `/d1/database/${db.uuid}/query`, {
  sql: fs.readFileSync(new URL('schema.sql', here), 'utf8'),
});

const form = new FormData();
form.set(
  'metadata',
  new Blob(
    [
      JSON.stringify({
        main_module: 'worker.js',
        compatibility_date: '2026-01-01',
        bindings: [
          { type: 'd1', name: 'DB', id: db.uuid },
          { type: 'secret_text', name: 'WEB_API_KEY', text: env.WEB_API_KEY },
          { type: 'plain_text', name: 'ADMIN_ID', text: env.ADMIN_ID ?? '' },
          { type: 'plain_text', name: 'SITE_ORIGIN', text: env.SITE_ORIGIN.toLowerCase() },
          { type: 'plain_text', name: 'SITE_URL', text: env.SITE_URL },
          // Optional. Proves to Google and Bing that this site is yours.
          ...['GOOGLE_SITE_VERIFICATION', 'BING_SITE_VERIFICATION', 'PUBLIC_URL']
            .filter((name) => env[name])
            .map((name) => ({ type: 'plain_text', name, text: env[name] })),
        ],
      }),
    ],
    { type: 'application/json' },
  ),
);
const modules = [
  'worker.js',
  'rank.js',
  'account.js',
  'sync.js',
  'setups.js',
  'notify.js',
  'results.js',
  'wheel.js',
  'tested.js',
  'traffic.js',
  'overlay.js',
  'versions.js',
  'ideas.js',
  'beat.js',
  'bugs.js',
  'challenge.js',
  'dimlink.js',
  // Every file in here is part of the server, so a new one can't be forgotten
  ...fs
    .readdirSync(new URL('src/public/', here))
    .filter((f) => f.endsWith('.js'))
    .map((f) => `public/${f}`),
];
for (const f of modules) {
  form.set(
    f,
    new File([fs.readFileSync(new URL(`src/${f}`, here))], f, {
      type: 'application/javascript+module',
    }),
  );
}
await cf('upload the server', 'PUT', `/workers/scripts/${NAME}`, form);

// New accounts have no workers.dev name yet
let sub = (await cf('read the address', 'GET', '/workers/subdomain', undefined, true))?.subdomain;
if (!sub) {
  const pick = `builds-maker-${Math.random().toString(36).slice(2, 8)}`;
  sub = (await cf('pick an address', 'PUT', '/workers/subdomain', { subdomain: pick })).subdomain;
}
await cf('turn on the address', 'POST', `/workers/scripts/${NAME}/subdomain`, { enabled: true });

const url = `https://${NAME}.${sub}.workers.dev`;
console.log(`Community server: ${url}`);
if (env.GITHUB_OUTPUT) {
  fs.appendFileSync(env.GITHUB_OUTPUT, `url=${url}\n`);
}
