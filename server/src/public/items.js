/**
 * Item names, pictures and "where to get it" from the site's lite item database
 * (scripts/lite-manifest.mjs publishes it at <site>/lite/).
 *
 * Each item is read once from its file, then kept in our own database for a week.
 * Cloudflare's Cache API does nothing on workers.dev addresses, so it isn't used.
 */

const WEEK = 7 * 86_400_000;
const SHARDS = { cards: 16, items: 256, how: 64, guns: 128 };
/** A free Worker can make 50 outside requests per visit */
const MAX_FILES = 30;
const memory = new Map();
let restUntil = 0;

const picture = (p) =>
  typeof p === 'string' && /^\/common\/destiny2_content\/[\w./-]+$/.test(p) && !p.includes('..')
    ? p
    : undefined;
const words = (s, max) => (typeof s === 'string' && s ? s.slice(0, max) : undefined);

/** Bungie marks small pictures in its text like "[Disruption] Overload" */
const clean = (s, max) =>
  words(typeof s === 'string' ? s.replace(/\[[^\]]{1,24}\]\s*/g, '') : s, max);
const list = (v, max) => (Array.isArray(v) ? v.slice(0, max) : []);
const picksOf = (p) =>
  p?.n > 0
    ? {
        n: Number(p.n),
        pairs: list(p.pairs, 3).map(([a, b, n]) => [words(a, 60), words(b, 60), Number(n)]),
      }
    : undefined;

/** Keep the few fields these pages show */
export const slim = {
  cards: (v) =>
    words(v?.name, 80) && {
      name: words(v.name, 80),
      type: words(v.type, 60),
      itemType: v.itemType,
      tier: v.tier,
      cls: v.cls,
      icon: picture(v.icon),
    },
  items: (v) =>
    words(v?.name, 80) && {
      name: words(v.name, 80),
      type: words(v.type, 60),
      itemType: v.itemType,
      tier: v.tier,
      icon: picture(v.icon),
      shot: picture(v.shot),
      plug: words(v.plug, 80),
    },
  guns: (v) =>
    words(v?.name, 80) && {
      name: words(v.name, 80),
      frame: v.frame && { name: words(v.frame.name, 60), desc: clean(v.frame.desc, 400) },
      shot: picture(v.shot),
      flavor: words(v.flavor, 300),
      hashes: list(v.hashes, 8).map(Number),
      stats: list(v.stats, 24).map(([name, value]) => [words(name, 40), Number(value)]),
      columns: list(v.columns, 6).map((c) => ({
        type: words(c.type, 40),
        perks: list(c.perks, 40).map((p) => ({
          name: words(p.name, 60),
          icon: picture(p.icon),
          desc: clean(p.desc, 220),
        })),
      })),
      pve: picksOf(v.pve),
      pvp: picksOf(v.pvp),
    },
  how: (v) =>
    words(v?.title, 160) && {
      title: words(v.title, 160),
      steps: (Array.isArray(v.steps) ? v.steps : []).map((s) => words(s, 300)).filter(Boolean),
      gameText: words(v.gameText, 300),
      unsure: Boolean(v.unsure),
    },
};

/**
 * Returns a Map. A hash with nothing behind it maps to null. A hash we couldn't look up is left out.
 * @param {'cards' | 'items' | 'how' | 'guns'} kind
 */
export async function lookup(env, kind, hashes) {
  const now = Date.now();
  const out = new Map();
  let need = [];
  for (const h of new Set(hashes)) {
    const held = memory.get(`${kind}:${h}`);
    if (held && held.expires > now) {
      out.set(h, held.value);
    } else {
      need.push(h);
    }
  }
  if (!need.length) {
    return out;
  }
  const rows = await env.DB.prepare(
    'SELECT key, value, expires FROM public_items WHERE key IN (SELECT value FROM json_each(?))',
  )
    .bind(JSON.stringify(need.map((h) => `${kind}:${h}`)))
    .all();
  const fresh = new Set();
  for (const r of rows.results) {
    const h = Number(r.key.split(':')[1]);
    const value = r.value ? JSON.parse(r.value) : null;
    out.set(h, value); // an old answer beats none
    if (r.expires > now) {
      fresh.add(h);
      remember(r.key, value, r.expires);
    }
  }
  need = need.filter((h) => !fresh.has(h));
  if (!need.length || restUntil > now) {
    return out;
  }

  const base = env.LITE_URL ?? (env.SITE_URL && `${env.SITE_URL}lite/`);
  if (!base) {
    return out;
  }
  // Missing ones first, then ones that are only old
  need.sort((a, b) => Number(out.has(a)) - Number(out.has(b)));
  const files = [...new Set(need.map((h) => h % SHARDS[kind]))].slice(0, MAX_FILES);
  const save = [];
  await Promise.all(
    files.map(async (n) => {
      try {
        const r = await fetch(`${base}${kind}/${n}.json`, { signal: AbortSignal.timeout(4000) });
        const data = r.ok ? await r.json() : undefined;
        if (!data || typeof data !== 'object') {
          throw new Error(`${r.status}`);
        }
        for (const h of need.filter((x) => x % SHARDS[kind] === n)) {
          const value = slim[kind](Object.hasOwn(data, h) ? data[h] : undefined) || null;
          out.set(h, value);
          const key = `${kind}:${h}`;
          // Something missing may just be new, so look again tomorrow
          const expires = now + (value ? WEEK : WEEK / 7);
          remember(key, value, expires);
          save.push([key, value ? JSON.stringify(value) : '', expires]);
        }
      } catch {
        restUntil = now + 60_000;
      }
    }),
  );
  if (save.length) {
    await env.DB.prepare(
      `INSERT INTO public_items (key, value, expires)
       SELECT value ->> 0, value ->> 1, value ->> 2 FROM json_each(?) WHERE true
       ON CONFLICT (key) DO UPDATE SET value = excluded.value, expires = excluded.expires`,
    )
      .bind(JSON.stringify(save))
      .run();
  }
  return out;
}

function remember(key, value, expires) {
  if (memory.size > 6000) {
    memory.clear();
  }
  memory.set(key, { value, expires });
}
