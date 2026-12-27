/**
 * Reads a shared loadout behind a dim.gg link, because browsers aren't allowed to.
 * It only ever contacts dim.gg, and only sends back item, mod and perk numbers plus
 * the name and notes. Item instance IDs are dropped here.
 */
const APP_HOSTS = ['app.destinyitemmanager.com', 'beta.destinyitemmanager.com'];
const MAX_HOPS = 3;
const MAX_BYTES = 500_000;
const MAX_JSON = 60_000;
const TIMEOUT = 6000;
const PER_MINUTE = 20;
const MINUTE = 60_000;

/** Counts per address. Lives in memory, so it is per server instance and never stored. */
const seen = new Map();
export function tooMany(who, now = Date.now(), max = PER_MINUTE) {
  // The oldest come first, so this stops early. Someone with endless addresses can't fill it up.
  for (const [k, v] of seen) {
    if (v.until > now && seen.size < 20_000) {
      break;
    }
    seen.delete(k);
  }
  const had = seen.get(who);
  const mine = (had?.until > now && had) || { n: 0, until: now + MINUTE };
  mine.n++;
  if (mine !== had) {
    seen.delete(who);
    seen.set(who, mine);
  }
  return mine.n > max;
}

/** The only address we'd fetch for this link, or undefined. */
export function shortLink(raw) {
  const id =
    typeof raw === 'string' && raw.length <= 300
      ? /^(?:https?:\/\/)?dim\.gg\/([a-z\d]{5,16})(?:[/?#].*)?$/i.exec(raw.trim())?.[1]
      : undefined;
  return id && `https://dim.gg/${id.toLowerCase()}`;
}

/** The loadout inside a full DIM link. */
export function fromFullLink(raw) {
  try {
    const url = new URL(raw);
    if (url.protocol !== 'https:' || !APP_HOSTS.includes(url.hostname)) {
      return undefined;
    }
    const json = url.searchParams.get('loadout');
    return json && json.length <= MAX_JSON ? JSON.parse(json) : undefined;
  } catch {
    return undefined;
  }
}

const unescapeHtml = (s) =>
  s
    .replace(/&quot;|&#34;|&#x22;/gi, '"')
    .replace(/&#39;|&#x27;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&amp;|&#38;|&#x26;/gi, '&');

/** The loadout in a dim.gg page, which has a full link behind its "Open in DIM" button. */
export function fromPage(html) {
  for (const [, , href] of html.matchAll(/href=(["'])(.*?)\1/gi)) {
    const found = href.includes('loadout=') && fromFullLink(unescapeHtml(href));
    if (found) {
      return found;
    }
  }
  return undefined;
}

const num = (n) => Number.isInteger(n) && n > 0 && n <= 0xffffffff;
const words = (s, max) =>
  typeof s === 'string'
    ? // eslint-disable-next-line no-control-regex
      s.replace(/[\u0000-\u0009\u000b-\u001f\u007f\u202a-\u202e]/g, '').slice(0, max)
    : '';

/** Only the parts a build needs. */
export function cleanShared(l) {
  if (!l || typeof l !== 'object') {
    return undefined;
  }
  const equipped = (Array.isArray(l.equipped) ? l.equipped : [])
    .map((i) => ({ ...i, hash: Number(i?.hash) }))
    .filter((i) => num(i.hash))
    .slice(0, 20)
    .map((i) => {
      const plugs = Object.entries(i.socketOverrides ?? {})
        .filter(([k, v]) => /^\d{1,2}$/.test(k) && num(v))
        .slice(0, 20);
      return {
        hash: i.hash,
        ...(plugs.length && { socketOverrides: Object.fromEntries(plugs) }),
      };
    });
  if (!equipped.length) {
    return undefined;
  }
  const p = l.parameters ?? {};
  return {
    name: words(l.name, 120),
    notes: words(l.notes, 2000),
    classType: [0, 1, 2].includes(l.classType) ? l.classType : 3,
    equipped,
    parameters: {
      mods: (Array.isArray(p.mods) ? p.mods : []).filter(num).slice(0, 60),
      ...(num(p.exoticArmorHash) && { exoticArmorHash: p.exoticArmorHash }),
    },
  };
}

async function readSome(response) {
  const reader = response.body?.getReader();
  const decoder = new TextDecoder();
  let out = '';
  let size = 0;
  while (reader) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }
    size += value.byteLength;
    if (size > MAX_BYTES) {
      await reader.cancel();
      return undefined;
    }
    out += decoder.decode(value, { stream: true });
  }
  return out;
}

/** GET /dimlink?url=. `Fail` is the server's own error type. */
export async function dimLink(raw, who, Fail, get = fetch) {
  if (tooMany(who)) {
    throw new Fail(429, 'That is a lot of links at once. Wait a minute and try again.');
  }
  const direct = cleanShared(fromFullLink(raw));
  if (direct) {
    return direct;
  }
  let next = shortLink(raw);
  if (!next) {
    throw new Fail(400, "That isn't a DIM loadout link. It should start with dim.gg.");
  }
  const signal = AbortSignal.timeout(TIMEOUT);
  let found;
  try {
    for (let hop = 0; next && hop <= MAX_HOPS; hop++) {
      const r = await get(next, {
        redirect: 'manual',
        signal,
        headers: { Accept: 'text/html', 'User-Agent': 'BuildsMaker (loadout link reader)' },
      });
      if (r.status >= 300 && r.status < 400) {
        const to = new URL(r.headers.get('Location') ?? '', next).href;
        // A full link has the loadout in it, so there is no need to open it
        found = fromFullLink(to);
        next = found ? undefined : shortLink(to);
        await r.body?.cancel();
        continue;
      }
      if (r.status === 404) {
        await r.body?.cancel();
        throw new Fail(404, "That loadout isn't on dim.gg. Check the link.");
      }
      if (r.ok) {
        found = fromPage((await readSome(r)) ?? '');
      } else {
        await r.body?.cancel();
      }
      break;
    }
  } catch (e) {
    if (e instanceof Fail) {
      throw e;
    }
    throw new Fail(502, "dim.gg didn't answer. Try again in a minute.");
  }
  const clean = cleanShared(found);
  if (!clean) {
    throw new Fail(422, "Couldn't find a loadout behind that link.");
  }
  return clean;
}
