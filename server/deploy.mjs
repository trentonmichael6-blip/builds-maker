/**
 * Publishes the community server: makes the database if it isn't there, applies
 * the schema, uploads the Worker and turns on its workers.dev address.
 * Safe to run again. It never deletes anything.
 */
import fs from 'node:fs';
import { FLAGS, PAINTER, painterParts } from './painter/parts.mjs';
import { hookOf } from './src/discord.js';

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
    const why = (data.errors ?? []).map((e) => `${e.message} (${e.code})`).join(', ');
    if (optional) {
      console.log(`Couldn't ${what}: ${why || `HTTP ${r.status}`}`);
      return undefined;
    }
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

/**
 * The painter draws preview pictures. It goes first, because the server is tied to it. Without it
 * the server still works, and links show the main picture.
 */
async function publishPainter() {
  const scripts = await cf('list the servers', 'GET', '/workers/scripts', undefined, true);
  const form = new FormData();
  const metadata = {
    main_module: 'painter.js',
    compatibility_date: FLAGS.compatibilityDate,
    compatibility_flags: FLAGS.compatibilityFlags,
    bindings: [],
    // Only the first time. Cloudflare refuses the same step twice.
    ...(!scripts?.find((s) => s.id === PAINTER)?.migration_tag && {
      migrations: { new_tag: 'v1', new_sqlite_classes: ['Painter'] },
    }),
  };
  form.set('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
  const types = {
    js: 'application/javascript+module',
    wasm: 'application/wasm',
    data: 'application/octet-stream',
  };
  for (const { name, type, contents } of painterParts()) {
    form.set(name, new File([contents], name, { type: types[type] }));
  }
  const done = await cf('upload the painter', 'PUT', `/workers/scripts/${PAINTER}`, form, true);
  if (!done) {
    console.log("::warning::Couldn't publish the painter. Links show the main picture for now.");
  }
  return Boolean(done);
}
const painter = await publishPainter();

const webhooks = ['DISCORD_NEWS_WEBHOOK', 'DISCORD_BUGS_WEBHOOK'].filter((name) => {
  if (!env[name]?.trim()) {
    console.log(`Discord: ${name} isn't saved, so nothing is posted there`);
    return false;
  }
  if (!hookOf(env, name === 'DISCORD_BUGS_WEBHOOK' ? 'bugs' : 'news')) {
    // Never print it
    console.log(`::warning::${name} isn't a Discord webhook address. Copy it again from Discord.`);
    return false;
  }
  return true;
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
          ...(painter
            ? [
                {
                  type: 'durable_object_namespace',
                  name: 'PAINTER',
                  class_name: 'Painter',
                  script_name: PAINTER,
                },
              ]
            : []),
          { type: 'secret_text', name: 'WEB_API_KEY', text: env.WEB_API_KEY },
          { type: 'plain_text', name: 'WEB_OAUTH_CLIENT_ID', text: env.WEB_OAUTH_CLIENT_ID.trim() },
          // Stored encrypted. Nobody can read it back, not even in the Cloudflare dashboard.
          {
            type: 'secret_text',
            name: 'WEB_OAUTH_CLIENT_SECRET',
            text: env.WEB_OAUTH_CLIENT_SECRET.trim(),
          },
          // Sign-ins and refreshes from one address, per minute
          {
            type: 'ratelimit',
            name: 'SIGNIN_LIMIT',
            namespace_id: '1001',
            simple: { limit: 30, period: 60 },
          },
          // Optional. Where to post on Discord. Anyone who has one of these can post there.
          ...webhooks.map((name) => ({ type: 'secret_text', name, text: env[name].trim() })),
          { type: 'plain_text', name: 'DEPLOYED', text: String(Date.now()) },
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
  'signin.js',
  'https.js',
  'guard.js',
  'search.js',
  'stats.js',
  'discord.js',
  'beginner.js',
  'accuse.js',
  'updates.js',
  'sync.js',
  'setups.js',
  'notify.js',
  'results.js',
  'wheel.js',
  'tested.js',
  'traffic.js',
  'overlay.js',
  'badge-list.js',
  'badges.js',
  'remix.js',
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
// The clock for Discord and for finishing a week on time. The site works without it.
const clock = await cf(
  'turn on the clock',
  'PUT',
  `/workers/scripts/${NAME}/schedules`,
  [{ cron: '*/10 * * * *' }],
  true,
);
if (!clock) {
  console.log('::warning::Discord posts wait until the clock can be turned on.');
}

// New accounts have no workers.dev name yet
let sub = (await cf('read the address', 'GET', '/workers/subdomain', undefined, true))?.subdomain;
if (!sub) {
  const pick = `builds-maker-${Math.random().toString(36).slice(2, 8)}`;
  sub = (await cf('pick an address', 'PUT', '/workers/subdomain', { subdomain: pick })).subdomain;
}
await cf('turn on the address', 'POST', `/workers/scripts/${NAME}/subdomain`, { enabled: true });

const url = `https://${NAME}.${sub}.workers.dev`;
console.log(`Community server: ${url}`);

// Ask it to refresh a made-up sign-in. Bungie turning that down is right. Bungie turning our secret
// down means nobody could sign in, so stop before the site goes out.
for (let left = 6; left > 0; left--) {
  const r = await fetch(`${url}/signin/refresh`, {
    method: 'POST',
    headers: { Origin: env.SITE_ORIGIN.toLowerCase(), 'Content-Type': 'application/json' },
    body: JSON.stringify({ refreshToken: 'made-up' }),
  }).catch(() => undefined);
  const said = await r?.json().catch(() => undefined);
  // A new secret can take a few seconds to reach every copy of the server
  if (said?.error_description !== undefined) {
    console.log('Sign-in: Bungie accepts the client secret');
    break;
  }
  if (left > 1) {
    await new Promise((done) => setTimeout(done, Number(env.WAIT_MS ?? 5000)));
  } else if (said?.setup) {
    console.log(
      "::error::Bungie doesn't accept WEB_OAUTH_CLIENT_SECRET. Copy it again from your app on Bungie.net.",
    );
    process.exit(1);
  } else {
    console.log("::warning::Couldn't check sign-in. Bungie.net may be down.");
  }
}
if (env.GITHUB_OUTPUT) {
  fs.appendFileSync(env.GITHUB_OUTPUT, `url=${url}\n`);
}
