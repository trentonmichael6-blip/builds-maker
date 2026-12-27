/*
 * Makes the small item database that people see before they sign in, so a first visit doesn't have
 * to download all of Bungie's (27 MB zipped).
 *
 *   node scripts/lite-manifest.mjs [--from folder] [--out dist/lite] [--previous https://site/lite/] [--picks file]
 *
 * --from reads Destiny<Table>Definition.json files (or _part1, _part2... pieces) from a folder
 * instead of Bungie. If anything goes wrong, this copies what is on the live site (--previous), or
 * writes nothing, in which case the pages fall back to the full database. It never fails the deploy.
 *
 * Published files. The addresses are stable, and the contents change when Bungie's data does:
 *
 *   index.json             { manifest, made, shards: { cards, items, how }, constants, stats }
 *                          constants: overlay pictures. stats: hash -> { name, icon }
 *   cards/<hash % 16>.json hash -> item. Weapons and exotic armor only, without desc and shot.
 *   items/<hash % 256>.json hash -> item. Weapons, armor, subclasses and everything that plugs into
 *                          them (perks, mods, aspects, fragments, abilities), no shaders or ornaments.
 *   how/<hash % 64>.json   hash -> { title, steps, gameText?, vendors, unsure? }. Where a weapon or
 *                          armor piece drops, worked out by src/app/wishlist-tab/sources.ts.
 *   guns.json and guns/<hash % 128>.json: every gun's page. scripts/lite-guns.mjs describes them.
 *   basics.json            fingerprints for the beginner pages. scripts/basics.mjs describes them.
 *   exotics.json           every exotic, for the Exotic Wheel. scripts/lite-exotics.mjs describes it.
 *
 * item = {
 *   name, desc,
 *   type      "Pulse Rifle"
 *   itemType  2 armor, 3 weapon, 16 subclass, 19 perk or mod
 *   tier      5 legendary, 6 exotic
 *   bucket    inventory slot hash
 *   cls       0 Titan, 1 Hunter, 2 Warlock. Left out when any class can use it
 *   icon      flat picture
 *   fg bg mark  the same picture in layers: front, rarity color, season corner
 *   shot      big screenshot
 *   plug      plug category name, like "hunter.solar.supers"
 *   holo      true for holofoil weapons
 *   feat      true for "new gear"
 * }
 * Empty fields are left out. Pictures are paths on https://www.bungie.net.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { basics } from './basics.mjs';
import { makeExotics } from './lite-exotics.mjs';
import { makeGuns, readPicks } from './lite-guns.mjs';

// src/app/sign-in/lite-defs.ts has the same numbers
const shards = { cards: 16, items: 256, how: 64, guns: 128 };

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i < 0 ? fallback : process.argv[i + 1];
};
const root = path.resolve(import.meta.dirname, '..');
const out = path.resolve(arg('out', path.join(root, 'dist/lite')));
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'lite-'));

async function getJson(url, headers) {
  for (let attempt = 1; ; attempt++) {
    try {
      const r = await fetch(url, { headers, signal: AbortSignal.timeout(180_000) });
      if (!r.ok) {
        throw new Error(`${r.status} from ${url}`);
      }
      return await r.json();
    } catch (e) {
      if (attempt === 3) {
        throw e;
      }
      await new Promise((done) => setTimeout(done, attempt * 5000));
    }
  }
}

async function tableReader() {
  const from = arg('from');
  if (from) {
    return {
      manifest: 'local',
      read: (table) => {
        const files = fs
          .readdirSync(from)
          .filter((f) => new RegExp(`^Destiny${table}Definition(_part\\d+)?\\.json$`).test(f));
        if (!files.length) {
          throw new Error(`No ${table} file in ${from}`);
        }
        return Object.assign(
          {},
          ...files.map((f) => JSON.parse(fs.readFileSync(path.join(from, f), 'utf8'))),
        );
      },
    };
  }
  const { Response } = await getJson('https://www.bungie.net/Platform/Destiny2/Manifest/', {
    'X-API-Key': process.env.WEB_API_KEY ?? '',
  });
  const paths = Response.jsonWorldComponentContentPaths.en;
  return {
    manifest: Response.version,
    read: (table) => getJson(`https://www.bungie.net${paths[`Destiny${table}Definition`]}`),
  };
}

/** The community's recommended rolls. The gun pages work without them. */
async function loadPicks() {
  try {
    const file = arg('picks');
    if (file) {
      return readPicks(fs.readFileSync(file, 'utf8'));
    }
    const r = await fetch(
      'https://raw.githubusercontent.com/48klocs/dim-wish-list-sources/master/voltron.txt',
      { signal: AbortSignal.timeout(120_000) },
    );
    if (!r.ok) {
      throw new Error(`${r.status}`);
    }
    return readPicks(await r.text());
  } catch (e) {
    console.log(`::warning::Couldn't load the community rolls. ${e.message ?? e}`);
    return new Map();
  }
}

/** The site's own "how to get it" code, bundled so node can run it. */
async function loadHowToGet() {
  const { rspack } = await import('@rspack/core');
  await new Promise((resolve, reject) => {
    rspack(
      {
        mode: 'development',
        devtool: false,
        target: 'node',
        context: root,
        entry: './src/app/wishlist-tab/sources.ts',
        experiments: { outputModule: true },
        output: {
          path: work,
          filename: 'sources.mjs',
          library: { type: 'module' },
          chunkFormat: 'module',
        },
        resolve: {
          extensions: ['.ts', '.tsx', '.js', '.json'],
          tsConfig: path.join(root, 'tsconfig.json'),
        },
        module: {
          rules: [
            {
              test: /\.tsx?$/,
              loader: 'builtin:swc-loader',
              options: { jsc: { parser: { syntax: 'typescript', tsx: true } } },
              type: 'javascript/auto',
            },
          ],
        },
      },
      (err, stats) => {
        if (err || stats.hasErrors()) {
          reject(err ?? new Error(stats.toString({ all: false, errors: true })));
        } else {
          resolve();
        }
      },
    );
  });
  return (await import(pathToFileURL(path.join(work, 'sources.mjs')))).howToGet;
}

const trim = (o) =>
  Object.fromEntries(
    Object.entries(o).filter(([, v]) => v !== undefined && v !== '' && v !== false && v !== null),
  );

// Item categories: shaders, ornaments (weapon, armor, all)
const looksOnly = new Set([41, 3124752623, 1742617626, 56]);

async function make() {
  const { manifest, read } = await tableReader();
  const icons = await read('Icon');
  const all = await read('InventoryItem');
  const cards = {};
  const items = {};
  const gear = [];
  for (const [hash, d] of Object.entries(all)) {
    const show = d.displayProperties;
    const isGear = d.itemType === 2 || d.itemType === 3;
    if (
      !show?.name ||
      !(isGear || d.itemType === 16 || d.plug) ||
      d.itemCategoryHashes?.some((c) => looksOnly.has(c))
    ) {
      continue;
    }
    const layers = icons[show.iconHash];
    const card = trim({
      name: show.name,
      type: d.itemTypeDisplayName,
      itemType: d.itemType,
      tier: d.inventory?.tierType,
      bucket: d.inventory?.bucketTypeHash,
      cls: d.classType < 3 ? d.classType : undefined,
      icon: show.icon,
      fg: layers?.foreground,
      bg: layers?.background,
      mark: layers?.secondaryBackground,
      plug: d.plug?.plugCategoryIdentifier,
      holo: d.isHolofoil,
      feat: d.isFeaturedItem,
    });
    items[hash] = { ...card, ...trim({ desc: show.description, shot: d.screenshot }) };
    if (isGear) {
      gear.push(hash);
      if (d.itemType === 3 || d.inventory?.tierType === 6) {
        cards[hash] = card;
      }
    }
  }
  if (Object.keys(cards).length < 1000 || Object.keys(items).length < 8000) {
    throw new Error("Bungie's item list looks incomplete");
  }

  const table = (t) => ({ get: (h) => t[h], getOptional: (h) => t[h], getAll: () => t });
  const howToGet = await loadHowToGet();
  const defs = {
    InventoryItem: table(all),
    Collectible: table(await read('Collectible')),
    Vendor: table(await read('Vendor')),
  };
  const how = Object.fromEntries(gear.map((h) => [h, howToGet(defs, Number(h))]));

  const files = path.join(work, 'lite');
  const write = (name, data) => {
    const f = path.join(files, name);
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, JSON.stringify(data));
  };
  const { guns, index } = makeGuns(all, await read('PlugSet'), await loadPicks());
  write('guns.json', index);
  const exotics = makeExotics(all);
  write('exotics.json', exotics);
  write(
    'basics.json',
    basics({
      stats: await read('Stat'),
      traits: await read('Trait'),
      seasons: await read('Season'),
      items: all,
    }),
  );
  for (const [kind, data] of Object.entries({ cards, items, how, guns })) {
    const parts = Array.from({ length: shards[kind] }, () => ({}));
    for (const [hash, value] of Object.entries(data)) {
      parts[Number(hash) % shards[kind]][hash] = value;
    }
    parts.forEach((part, i) => write(`${kind}/${i}.json`, part));
  }
  const stats = Object.fromEntries(
    Object.entries(await read('Stat'))
      .filter(([, s]) => s.displayProperties?.name)
      .map(([h, s]) => [
        h,
        trim({ name: s.displayProperties.name, icon: s.displayProperties.icon }),
      ]),
  );
  write('index.json', {
    manifest,
    made: new Date().toISOString(),
    shards,
    constants: (await read('InventoryItemConstants'))[1],
    stats,
  });
  console.log(
    `Lite item database: ${Object.keys(items).length} items, ${index.list.length} guns, ${exotics.list.length} exotics, manifest ${manifest}`,
  );
}

/** Bungie is down for a few hours most Tuesdays. Keep what the site already has. */
async function copyLive(from) {
  const names = [
    'index.json',
    'guns.json',
    ...Object.entries(shards).flatMap(([kind, n]) =>
      Array.from({ length: n }, (_, i) => `${kind}/${i}.json`),
    ),
  ];
  const files = path.join(work, 'lite');
  fs.rmSync(files, { recursive: true, force: true });
  while (names.length) {
    await Promise.all(
      names.splice(0, 16).map(async (name) => {
        const data = await getJson(new URL(name, from));
        const f = path.join(files, name);
        fs.mkdirSync(path.dirname(f), { recursive: true });
        fs.writeFileSync(f, JSON.stringify(data));
      }),
    );
  }
  // Newer than the rest, so the live site may not have it yet
  try {
    const exotics = await getJson(new URL('exotics.json', from));
    fs.writeFileSync(path.join(files, 'exotics.json'), JSON.stringify(exotics));
  } catch (e) {
    console.log(`::warning::The live site has no list of exotics. ${e.message ?? e}`);
  }
  await getJson(new URL('basics.json', from)).then(
    (found) => fs.writeFileSync(path.join(files, 'basics.json'), JSON.stringify(found)),
    () => console.log('The live site has no fingerprints for the beginner pages'),
  );
}

try {
  try {
    await make();
  } catch (e) {
    console.log(`::warning::Couldn't make the lite item database. ${e.message ?? e}`);
    if (!arg('previous')) {
      throw e;
    }
    await copyLive(arg('previous'));
    console.log("Kept the live site's lite item database");
  }
  fs.rmSync(out, { recursive: true, force: true });
  fs.cpSync(path.join(work, 'lite'), out, { recursive: true });
} catch (e) {
  console.log(`::warning::Publishing without the lite item database. ${e.message ?? e}`);
} finally {
  fs.rmSync(work, { recursive: true, force: true });
}
