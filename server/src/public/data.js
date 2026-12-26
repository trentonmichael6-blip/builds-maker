/**
 * What the public pages read. One small copy of every visible build (the catalog) is kept in
 * public_cache and rebuilt at most every 5 minutes, so a busy day of page views costs a row or
 * two each instead of reading every build again.
 */
import { slugify } from './html.js';
import { lookup } from './items.js';
import { STARTERS } from './starters.js';

export const CLASSES = ['Titan', 'Hunter', 'Warlock', 'Any class'];
export const MODES = ['PvP', 'PvE', 'Raid', 'Dungeon', 'Gambit'];
/** Newest builds in lists, gun pages and the sitemap. Older ones keep their own page. */
const MOST = 1000;
const KEEP = 5 * 60_000;
const memory = new Map();

/**
 * Call after anything that can hide, remove or change what these pages show.
 * The next visitor gets a rebuilt catalog.
 */
export const publicChanged = (env) =>
  env.DB.prepare(
    `INSERT INTO public_cache (key, value, epoch) VALUES ('epoch', '', 1)
     ON CONFLICT (key) DO UPDATE SET epoch = epoch + 1`,
  ).run();

/** Does this API call change them? Votes and comments can wait for the 5 minutes. */
export const changesPages = (method, path) =>
  method !== 'GET' &&
  /^\/(?:builds(?:\/\w+)?|setups(?:\/\w+)?|creators\/\w+|ban\/\w+|reports|me)\/?$/.test(path);

async function cached(env, key, make) {
  const now = Date.now();
  const state = await env.DB.prepare(
    "SELECT key, epoch, expires FROM public_cache WHERE key IN ('epoch', ?)",
  )
    .bind(key)
    .all();
  const row = (k) => state.results.find((r) => r.key === k);
  const epoch = row('epoch')?.epoch ?? 0;
  const saved = row(key);
  if (saved && saved.epoch === epoch && saved.expires > now) {
    const held = memory.get(key);
    if (held?.epoch === epoch && held.expires === saved.expires) {
      return held.value;
    }
    const text = await env.DB.prepare(
      'SELECT value, epoch, expires FROM public_cache WHERE key = ?',
    )
      .bind(key)
      .first();
    if (text?.epoch === epoch) {
      const value = JSON.parse(text.value);
      memory.set(key, { value, epoch, expires: text.expires });
      return value;
    }
  }
  const { value, soon } = await make();
  // Names still loading: try for the rest on the next visit
  const expires = now + (soon ? 5000 : KEEP);
  // "epoch" was read before the data, so a change made while we worked is never missed
  await env.DB.prepare(
    `INSERT INTO public_cache (key, value, epoch, expires) VALUES (?, ?, ?, ?)
     ON CONFLICT (key) DO UPDATE SET value = excluded.value, epoch = excluded.epoch, expires = excluded.expires`,
  )
    .bind(key, JSON.stringify(value), epoch, expires)
    .run();
  memory.set(key, { value, epoch, expires });
  return value;
}

/** Enough words to be worth a search result? */
export const enoughText = (b) =>
  [...`${b.summary ?? ''}${b.howTo ?? ''}${b.why ?? ''}`].length >= 80;

const equippedHashes = (l) => (l?.equipped ?? []).map((i) => i.hash);

const starterEntry = (b) => ({
  id: b.id,
  title: b.title,
  version: b.version,
  mode: b.mode,
  classType: b.classType,
  summary: b.summary,
  preview: b.preview,
  created: b.created,
  updated: b.updated,
  up: 0,
  best: 0,
  comments: 0,
  gear: b.gear,
  hashes: equippedHashes(b.loadout),
  good: true,
  starter: true,
});

async function makeCatalog(env) {
  const rows = await env.DB.prepare(
    `SELECT b.id, b.title, b.version, b.mode, b.class, b.created, b.updated, b.up, b.best, b.comments,
       b.author, u.name, (b.author = ?1 OR EXISTS (SELECT 1 FROM creators WHERE id = b.author)) AS creator,
       b.body ->> '$.summary' AS summary, b.body ->> '$.preview' AS preview, b.body -> '$.gear' AS gear,
       LENGTH(b.body ->> '$.summary') + LENGTH(COALESCE(b.body ->> '$.howTo', '')) +
         LENGTH(COALESCE(b.body ->> '$.why', '')) AS size,
       (SELECT json_group_array(value ->> '$.hash') FROM json_each(b.body, '$.loadout.equipped')) AS hashes
     FROM builds b JOIN users u ON u.id = b.author
     WHERE b.hidden = 0 AND u.banned = 0 ORDER BY b.created DESC LIMIT ${MOST}`,
  )
    .bind(env.ADMIN_ID ?? '')
    .all();
  const builds = [
    ...rows.results.map((r) => ({
      id: r.id,
      title: r.title,
      version: r.version,
      mode: r.mode,
      classType: r.class,
      summary: r.summary,
      preview: r.preview ?? undefined,
      created: r.created,
      updated: r.updated,
      up: r.up,
      best: r.best,
      comments: r.comments,
      author: { id: r.author, name: r.name, creator: Boolean(r.creator) },
      gear: JSON.parse(r.gear ?? '[]'),
      hashes: JSON.parse(r.hashes),
      good: r.size >= 80,
    })),
    ...STARTERS.map(starterEntry),
  ];
  const all = [...new Set(builds.flatMap((b) => b.hashes))];
  const cards = await lookup(env, 'cards', all);
  return { value: { builds, items: gunsAndExotics(builds, cards) }, soon: cards.size < all.length };
}

/** slug -> { name, type, icon, weapon, exotic, hashes, builds }. Only things a build really uses. */
function gunsAndExotics(builds, cards) {
  const items = {};
  for (const b of builds) {
    for (const h of b.hashes) {
      const c = cards.get(h);
      // Weapons, and armor only when it's exotic
      if (!c || (c.itemType !== 3 && !(c.itemType === 2 && c.tier === 6))) {
        continue;
      }
      const slug = slugify(c.name);
      if (!slug) {
        continue;
      }
      const item = (items[slug] ??= {
        name: c.name,
        type: c.type,
        icon: c.icon,
        cls: c.cls,
        weapon: c.itemType === 3,
        exotic: c.tier === 6,
        hashes: [],
        builds: [],
      });
      if (!item.hashes.includes(h)) {
        item.hashes.push(h);
      }
      if (!item.builds.includes(b.id)) {
        item.builds.push(b.id);
      }
    }
  }
  return items;
}

export const getCatalog = (env) => cached(env, 'catalog', () => makeCatalog(env));

/** Returns the build, 'hidden' when it was taken down, or undefined when it never was here. */
export async function getBuild(env, id) {
  const starter = STARTERS.find((b) => b.id === id);
  if (starter) {
    return { ...starter, author: undefined, starter: true };
  }
  const r = await env.DB.prepare(
    `SELECT b.*, u.name, u.banned, (b.author = ?2 OR EXISTS (SELECT 1 FROM creators WHERE id = b.author)) AS creator
     FROM builds b JOIN users u ON u.id = b.author WHERE b.id = ?1`,
  )
    .bind(id, env.ADMIN_ID ?? '')
    .first();
  if (!r) {
    return undefined;
  }
  if (r.hidden || r.banned) {
    return 'hidden';
  }
  return {
    ...JSON.parse(r.body),
    id: r.id,
    title: r.title,
    version: r.version,
    mode: r.mode,
    classType: r.class,
    tags: JSON.parse(r.tags),
    created: r.created,
    updated: r.updated,
    up: r.up,
    comments: r.comments,
    author: { id: r.author, name: r.name, creator: Boolean(r.creator) },
  };
}

/** How many of these builds use each perk on this item. Counted from the builds themselves. */
export async function countPerks(env, item) {
  const rolls = STARTERS.filter((b) => item.builds.includes(b.id)).map((b) => [
    b.details,
    b.loadout.equipped,
  ]);
  const posted = item.builds.filter((id) => !STARTERS.some((s) => s.id === id)).slice(0, 200);
  if (posted.length) {
    const rows = await env.DB.prepare(
      `SELECT body -> '$.details' AS details, body -> '$.loadout.equipped' AS equipped FROM builds
       WHERE hidden = 0 AND id IN (SELECT value FROM json_each(?))`,
    )
      .bind(JSON.stringify(posted))
      .all();
    rolls.push(
      ...rows.results.map((r) => [JSON.parse(r.details ?? '{}'), JSON.parse(r.equipped ?? '[]')]),
    );
  }
  const perks = rolls.map(([details, equipped]) =>
    rollOf(
      details,
      equipped.find((i) => item.hashes.includes(i.hash)),
    ),
  );
  const names = await lookup(env, 'items', perks.flat());
  const groups = {};
  let counted = 0;
  for (const roll of perks) {
    const seen = new Set();
    for (const h of roll) {
      const p = names.get(h);
      if (!isPerk(p) || seen.has(p.name)) {
        continue;
      }
      seen.add(p.name);
      const type = (p.type ?? 'Perk').replace(/^Enhanced /, '');
      const perk = ((groups[type] ??= {})[p.name] ??= { name: p.name, icon: p.icon, n: 0 });
      perk.n++;
    }
    counted += seen.size ? 1 : 0;
  }
  return {
    counted,
    groups: Object.entries(groups).map(([type, list]) => ({
      type,
      perks: Object.values(list)
        .sort((a, b) => b.n - a.n)
        .slice(0, 6),
    })),
  };
}

/** The perks on one weapon in one build */
export const rollOf = (details, item) =>
  item ? (details?.[item.hash]?.perks ?? Object.values(item.socketOverrides ?? {})) : [];

/** Leave out weapon mods, shaders and masterworks */
export const isPerk = (p) =>
  Boolean(p?.plug) && !/shader|skins|masterwork|enhancements|catalyst|tracker/.test(p.plug);

export async function getCreator(env, id) {
  return env.DB.prepare(
    `SELECT u.id, u.name, p.bio, p.youtube, (SELECT COUNT(*) FROM follows WHERE creator = u.id) AS followers,
       (u.id = ?2 OR EXISTS (SELECT 1 FROM creators WHERE id = u.id)) AS creator
     FROM users u LEFT JOIN profiles p ON p.id = u.id WHERE u.id = ?1 AND u.banned = 0`,
  )
    .bind(id, env.ADMIN_ID ?? '')
    .first();
}

export const getSetups = (env) =>
  cached(env, 'setups', async () => {
    const rows = await env.DB.prepare(
      `SELECT s.platform, s.input, s.aim, s.body, s.updated, s.helpful, u.name
       FROM setups s JOIN users u ON u.id = s.author
       WHERE s.hidden = 0 AND u.banned = 0 ORDER BY s.helpful DESC, s.updated DESC LIMIT 60`,
    ).all();
    return {
      value: rows.results.map(({ body, ...r }) => ({ ...JSON.parse(body), ...r })),
    };
  });
