/**
 * Keeps everything on https. A page someone opens over http moves to https. Anything that could
 * carry a sign-in or private data is refused, not moved: it was already sent in the open, and a
 * redirect would hide that and let it keep happening.
 */

/**
 * How long browsers remember to only use https here, in seconds.
 * Start with 5 minutes. Raise it to a year (31536000) once the live checks have passed.
 * No includeSubDomains or preload yet: those are hard to undo.
 */
export const HSTS = 'max-age=300';

/** Local testing. Nothing outside can reach the live server under these names. */
const isLocal = (url) => ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);

/** The answer to a plain http request, or undefined when the request is fine. */
export function refuseHttp(req, publicVisit) {
  const url = new URL(req.url);
  if (url.protocol === 'https:' || isLocal(url)) {
    return undefined;
  }
  if (publicVisit) {
    return new Response(null, {
      status: 301,
      headers: {
        'Cache-Control': 'no-store',
        Location: `https://${url.hostname}${url.pathname}${url.search}`,
      },
    });
  }
  return new Response(JSON.stringify({ error: 'This only works over https://.' }), {
    status: 403,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

/** Tells browsers to stick to https. Only means something on an https answer. */
export function stayOnHttps(req, response) {
  const url = new URL(req.url);
  if (url.protocol === 'https:' && !isLocal(url)) {
    response.headers.set('Strict-Transport-Security', HSTS);
  }
  return response;
}

/** For links people post. */
export function onlyHttps(link, fail) {
  if (/^\s*http:/i.test(link ?? '')) {
    fail(400, 'Links have to start with https://, not http://.');
  }
}
