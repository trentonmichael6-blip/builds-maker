/**
 * Copies the site's starter builds into the server, with item names and pictures.
 * Run it again whenever src/app/community/starters.json changes:
 *
 *   node server/make-starters.mjs <folder made by scripts/lite-manifest.mjs, like dist/lite>
 */
import fs from 'node:fs';
import path from 'node:path';

const lite = process.argv[2];
if (!lite) {
  console.log('Say where the lite item database is, like: node server/make-starters.mjs dist/lite');
  process.exit(1);
}
const here = import.meta.dirname;
const builds = JSON.parse(
  fs.readFileSync(path.join(here, '../src/app/community/starters.json'), 'utf8'),
);
const out = path.join(here, 'src/public/starters.js');
if (!fs.existsSync(out)) {
  fs.writeFileSync(out, 'export const STARTER_ITEMS = { cards: {}, items: {}, how: {} };');
}
const { slim } = await import('./src/public/items.js');

const index = JSON.parse(fs.readFileSync(path.join(lite, 'index.json'), 'utf8'));
const files = {};
const get = (kind, hash) => {
  const f = path.join(lite, kind, `${hash % index.shards[kind]}.json`);
  files[f] ??= JSON.parse(fs.readFileSync(f, 'utf8'));
  return slim[kind](files[f][hash]);
};

const items = { cards: {}, items: {}, how: {} };
for (const b of builds) {
  const gear = [b.loadout, b.wishlist].flatMap((l) => l?.equipped ?? []);
  const hashes = [
    ...gear.flatMap((i) => [i.hash, ...Object.values(i.socketOverrides ?? {})]),
    ...[b.loadout, b.wishlist].flatMap((l) => l?.mods ?? []),
    ...[b.details, b.wishlistDetails].flatMap((d) =>
      Object.values(d ?? {}).flatMap((x) => x.perks ?? []),
    ),
  ];
  for (const h of hashes) {
    items.items[h] = get('items', h) || null;
  }
  for (const { hash } of gear) {
    items.cards[hash] = get('cards', hash) || null;
    items.how[hash] = get('how', hash) || null;
  }
  const named = b.loadout.equipped.map((i) => items.items[i.hash]).filter((i) => i);
  b.gear = named.filter((i) => i.itemType === 2 || i.itemType === 3).map((i) => i.name);
  b.preview = named.find((i) => i.itemType === 3 && i.shot)?.shot;
}
fs.writeFileSync(
  out,
  `// Made by server/make-starters.mjs. Don't edit it by hand.
export const STARTERS = ${JSON.stringify(builds)};
export const STARTER_ITEMS = ${JSON.stringify(items)};
`,
);
console.log(`${builds.length} starter builds, ${Object.keys(items.items).length} items`);
