/**
 * The public website search engines and link previews read: plain HTML made on the server, no
 * scripts. worker.js hands every GET and HEAD here first. Anything that isn't one of our pages
 * returns undefined and goes on to the JSON API, untouched.
 */
import { SAFE } from '../guard.js';
import { FONT } from './font.js';
import { esc, html } from './html.js';
import { ICON_APPLE, ICON_ICO, ICON_SVG, ICON_VERSION } from './icons.js';
import { feed, indexable, missingPage, route } from './pages.js';
import { previewImage } from './previews.js';
import { CSS } from './style.js';

/** First part of every address the API answers. Pages must never use one of these. */
export const API = [
  'auth',
  'me',
  'builds',
  'comments',
  'reports',
  'ban',
  'creators',
  'users',
  'sync',
  'setups',
  'results',
  'wheel',
  'tested',
  'season',
  'home',
  'videos',
  'links',
  'count',
  'signin',
  'notes',
  'challenge',
  'hub',
  'feature',
  'owner',
  'overlay',
  'versions',
  'ideas',
  'beat',
  'bugs',
  'dimlink',
  'search',
  'stats',
  'discord',
  'beginner',
  'posts',
];
const PAGES =
  /^\/(?:$|(?:b|gun|guns|exotic|creator|top-5|i)(?:\/|$)|learn(?:\/[a-z-]{1,30})?$|(?:all-builds|game-setups|exotic-wheel|new-to-destiny)$|(?:pvp|pve|raid|dungeon|gambit)(?:\/|$)|(?:titan|hunter|warlock)$)/i;
const bytes = (base64) => Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
/** The names without a number are for programs that only ask for those. */
const ICONS = new Map(
  [
    ['.svg', 'favicon.svg', 'image/svg+xml', ICON_SVG],
    ['.ico', 'favicon.ico', 'image/x-icon', ICON_ICO],
    ['-180.png', 'apple-touch-icon.png', 'image/png', ICON_APPLE],
  ].flatMap(([end, plain, type, data]) => [
    [`/icon-${ICON_VERSION}${end}`, { type, data, keep: 31_536_000 }],
    [`/${plain}`, { type, data, keep: 86_400 }],
  ]),
);
const FILES = new Set([
  ...ICONS.keys(),
  '/robots.txt',
  '/sitemap.xml',
  '/feed.xml',
  '/archivo-narrow-700.woff2',
  '/BingSiteAuth.xml',
]);

// Only anonymous public navigation may be repeated over HTTPS.
export function publicVisit(req, url) {
  const path = url.pathname;
  return (
    (FILES.has(path) ||
      /^\/google[\da-f]{8,32}\.html$/.test(path) ||
      (PAGES.test(path) && /^\/[\w/-]*(?:\.jpg)?$/.test(path))) &&
    ['GET', 'HEAD'].includes(req.method) &&
    !req.body &&
    !url.username &&
    !url.password &&
    (!url.search || (path === '/all-builds' && /^\?page=\d{1,8}$/.test(url.search))) &&
    ![...req.headers.keys()].some((key) =>
      /authorization|cookie|token|secret|session|api[-_]?key|credential|password|signature|^content-(length|type)|^transfer-encoding/i.test(
        key,
      ),
    )
  );
}

let styleHash;
const hashOfStyle = async () => {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(CSS));
  return `sha256-${btoa(String.fromCharCode(...new Uint8Array(d)))}`;
};

/** People paste either the code or the whole tag. Both work. */
export const codeFrom = (v) =>
  /content=["']([\w-]+)["']/.exec(v ?? '')?.[1] ?? /^\s*([\w-]+)\s*$/.exec(v ?? '')?.[1];

const GOOGLE = /^\/google[\da-f]{8,32}\.html$/;
/** Is this a visit to one of the pages or files below, and not to the API? */
export const isPage = (method, path) =>
  (method === 'GET' || method === 'HEAD') &&
  (FILES.has(path) || GOOGLE.test(path) || PAGES.test(path));

export async function publicPage(req, env) {
  const url = new URL(req.url);
  const path = url.pathname;
  if (!isPage(req.method, path)) {
    return undefined;
  }
  const google = GOOGLE.test(path);

  const googleCode = codeFrom(env.GOOGLE_SITE_VERIFICATION);
  const bingCode = codeFrom(env.BING_SITE_VERIFICATION);
  const site = {
    env,
    // One address for every page, even if someone comes in over http
    origin: (env.PUBLIC_URL ?? `https://${url.host}`)
      .replace(/^http:/i, 'https:')
      .replace(/\/$/, ''),
    home: env.SITE_URL ?? `${(env.SITE_ORIGIN ?? '').split(',')[0]}/`,
    verify: html`${googleCode && html`<meta name="google-site-verification" content="${googleCode}" />`}${bingCode && html`<meta name="msvalidate.01" content="${bingCode}" />`}`,
  };
  const send = async (body, type, status = 200, extra = {}) => {
    const headers = {
      'Content-Type': type,
      'Cache-Control': status === 200 ? 'public, max-age=300' : 'public, max-age=60',
      ...SAFE,
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      ...extra,
    };
    if (status === 200) {
      const bytes = typeof body === 'string' ? new TextEncoder().encode(body) : body;
      const d = new Uint8Array(await crypto.subtle.digest('SHA-1', bytes));
      headers.ETag = `W/"${[...d.slice(0, 10)].map((x) => x.toString(16).padStart(2, '0')).join('')}"`;
      if ((req.headers.get('If-None-Match') ?? '').split(/\s*,\s*/).includes(headers.ETag)) {
        return new Response(null, { status: 304, headers });
      }
    }
    return new Response(req.method === 'HEAD' ? null : body, { status, headers });
  };
  const move = (to) =>
    new Response(null, {
      status: 301,
      headers: { Location: site.origin + to, 'Cache-Control': 'public, max-age=300' },
    });

  if (google) {
    const name = path.slice(1);
    return googleCode === undefined && env.GOOGLE_SITE_VERIFICATION?.trim() === name
      ? send(`google-site-verification: ${name}`, 'text/html; charset=utf-8')
      : send('Not found', 'text/plain; charset=utf-8', 404);
  }
  if (path === '/BingSiteAuth.xml') {
    return bingCode
      ? send(
          `<?xml version="1.0"?>\n<users><user>${esc(bingCode)}</user></users>`,
          'application/xml; charset=utf-8',
        )
      : send('Not found', 'text/plain; charset=utf-8', 404);
  }
  if (path === '/robots.txt') {
    return send(
      `User-agent: *\n${API.map((a) => `Disallow: /${a}\n`).join('')}\nSitemap: ${site.origin}/sitemap.xml\n`,
      'text/plain; charset=utf-8',
    );
  }
  if (path === '/sitemap.xml') {
    const urls = await indexable(site);
    return send(
      `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
        .map(
          ([p, changed]) =>
            `<url><loc>${esc(site.origin + p)}</loc><lastmod>${new Date(changed).toISOString()}</lastmod></url>\n`,
        )
        .join('')}</urlset>\n`,
      'application/xml; charset=utf-8',
    );
  }
  if (path === '/feed.xml') {
    return send(String(await feed(site)), 'application/atom+xml; charset=utf-8');
  }
  const icon = ICONS.get(path);
  if (icon) {
    return send(icon.type === 'image/svg+xml' ? icon.data : bytes(icon.data), icon.type, 200, {
      'Cache-Control': `public, max-age=${icon.keep}`,
    });
  }
  if (path === '/archivo-narrow-700.woff2') {
    return send(bytes(FONT), 'font/woff2', 200, {
      'Cache-Control': 'public, max-age=31536000, immutable',
    });
  }

  if (path.startsWith('/i/')) {
    const image = await previewImage(site, path.slice(3));
    return req.method === 'HEAD' ? new Response(null, image) : image;
  }

  // One spelling per page: lower case (build ids and slugs already are) and no slash at the end
  const tidy = path === '/' ? path : path.replace(/\/+$/, '').toLowerCase();
  if (tidy !== path) {
    return move(tidy || '/');
  }
  styleHash ??= await hashOfStyle();
  const type = 'text/html; charset=utf-8';
  const secure = {
    'Content-Security-Policy': `upgrade-insecure-requests; default-src 'none'; img-src 'self' https://www.bungie.net https://i.ytimg.com; font-src 'self'; style-src '${styleHash}'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
  };
  let out;
  try {
    out = await route(site, path, url.searchParams);
  } catch (e) {
    console.error(e?.message);
    // "Try again later", so search engines keep the page they have
    return new Response('Builds Maker is having trouble right now. Try again in a minute.', {
      status: 503,
      headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Retry-After': '120' },
    });
  }
  if (out?.redirect) {
    return move(out.redirect);
  }
  return !out || out.status
    ? send(String(missingPage(site, out?.status === 410)), type, out?.status ?? 404, secure)
    : send(String(out), type, 200, secure);
}
