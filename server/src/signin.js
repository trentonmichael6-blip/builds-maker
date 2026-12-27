/**
 * Bungie sign-in. The site sends a sign-in code or a refresh token, this adds the client secret,
 * which only the server has, and hands Bungie's answer back.
 *
 * Nothing sent or received here is ever stored or logged, not even in an error message.
 */
import { tooMany } from './dimlink.js';

const MAX = 4000;
const TIMEOUT = 10_000;
const KINDS = {
  '/signin/code': (sent) => ({ grant_type: 'authorization_code', code: sent.code }),
  '/signin/refresh': (sent) => ({ grant_type: 'refresh_token', refresh_token: sent.refreshToken }),
};
const KEEP = ['access_token', 'expires_in', 'refresh_token', 'refresh_expires_in', 'membership_id'];

const say = (status, error, more) => ({ status, body: { error, ...more } });
const down = () => say(502, 'Bungie.net isn’t answering right now. Try again in a few minutes.');

/** Is this address one of ours? */
export const isSignIn = (path) => Object.hasOwn(KINDS, path);

async function busy(env, path, ip) {
  // Counted twice: in this copy of the server, and by Cloudflare for everyone near this visitor
  if (tooMany(`${path} ${ip}`)) {
    return true;
  }
  try {
    return env.SIGNIN_LIMIT ? !(await env.SIGNIN_LIMIT.limit({ key: ip })).success : false;
  } catch {
    return false;
  }
}

export async function signIn(req, env, path, allowed) {
  if (!allowed.includes(req.headers.get('Origin'))) {
    return say(403, 'Sign-in only works from Builds Maker.');
  }
  if (req.method !== 'POST') {
    return say(405, 'Nothing here.');
  }
  if (await busy(env, path, req.headers.get('CF-Connecting-IP') ?? '')) {
    return say(429, 'Too many sign-ins from here. Wait a minute and try again.');
  }
  if (!env.WEB_OAUTH_CLIENT_ID || !env.WEB_OAUTH_CLIENT_SECRET) {
    return say(503, 'Sign-in isn’t set up yet.', { setup: true });
  }

  let form;
  try {
    const raw = Number(req.headers.get('Content-Length')) > MAX ? '' : await req.text();
    form = raw.length <= MAX && KINDS[path](JSON.parse(raw));
  } catch {}
  const value = form && (form.code ?? form.refresh_token);
  if (typeof value !== 'string' || !/^[\w.~+/=-]{1,3000}$/.test(value)) {
    return say(400, 'That sign-in was not readable.');
  }

  let r;
  let data;
  try {
    r = await fetch(`${env.BUNGIE_ORIGIN ?? 'https://www.bungie.net'}/platform/app/oauth/token/`, {
      method: 'POST',
      // The secret goes to Bungie and nowhere it might point us to
      redirect: 'manual',
      signal: AbortSignal.timeout(TIMEOUT),
      headers: {
        'X-API-Key': env.WEB_API_KEY,
        Origin: env.SITE_ORIGIN.split(',')[0],
        'User-Agent': 'BuildsMaker (+https://github.com/trentonmichael6-blip/builds-maker)',
      },
      body: new URLSearchParams({
        ...form,
        client_id: env.WEB_OAUTH_CLIENT_ID,
        client_secret: env.WEB_OAUTH_CLIENT_SECRET,
      }),
    });
    data = await r.json();
  } catch {
    return down();
  }

  if (r.ok && typeof data?.access_token === 'string') {
    return {
      status: 200,
      body: Object.fromEntries(KEEP.filter((k) => k in data).map((k) => [k, data[k]])),
    };
  }
  if (data?.error === 'invalid_client') {
    // Our mistake, not the visitor's, so it must not look like their sign-in ran out
    console.error('Bungie refused the client secret');
    return say(503, 'Sign-in is down while we update it. Try again in a few minutes.', {
      setup: true,
    });
  }
  // The site signs people out for some of these, so only pass on what Bungie really said
  if (!r.ok && (typeof data?.error === 'string' || Number.isInteger(data?.ErrorCode))) {
    return {
      status: r.status >= 400 && r.status < 500 && r.status !== 429 ? r.status : 502,
      body: {
        error: typeof data.error === 'string' ? data.error.slice(0, 60) : 'server_error',
        error_description: String(data.error_description ?? '').slice(0, 120),
        ...(Number.isInteger(data.ErrorCode) && { ErrorCode: data.ErrorCode }),
      },
    };
  }
  return down();
}
