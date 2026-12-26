/*
 * The gun part of the small item database. scripts/lite-manifest.mjs publishes what this makes:
 *
 *   guns.json              { types, list: [slug, name, type index, tier, slot, element, icon, picks] }
 *                          One row per gun name, newest first. slot 0 kinetic, 1 energy, 2 power.
 *                          picks: 1 when the community lists have picks for it.
 *   guns/<hash % 128>.json hash -> gun, for every version of every gun. `main` is the version to show.
 *
 * gun = {
 *   slug, name, main
 *   type, tier, slot, element, ammo, icon, shot, flavor
 *   hashes   every version with this name, the main one first
 *   stats    [[name, value]], the way the game shows them on a plain copy
 *   frame    { name, desc }
 *   columns  [{ type, perks: [{ h, name, icon, desc }] }], what each slot can roll
 *   pve pvp  { n, pairs: [[perk, perk, times]], perks: { name: times } }, from the community lists
 * }
 */
const PERKS = 4241085061; // socket category: weapon perks
const INTRINSIC = 3956125808;
const slots = { 1498876634: 0, 2465295065: 1, 953998645: 2 };
export const elements = { 1: 'Kinetic', 2: 'Arc', 3: 'Solar', 4: 'Void', 6: 'Stasis', 7: 'Strand' };

// In the order people care about. The rest of what the game lists is internal.
const statNames = [
  [4043523819, 'Impact'],
  [3614673599, 'Blast Radius'],
  [2523465841, 'Velocity'],
  [1240592695, 'Range'],
  [1591432999, 'Accuracy'],
  [155624089, 'Stability'],
  [943549884, 'Handling'],
  [4188031367, 'Reload Speed'],
  [1345609583, 'Aim Assistance'],
  [2714457168, 'Airborne'],
  [2715839340, 'Recoil Direction'],
  [3555269338, 'Zoom'],
  [2837207746, 'Swing Speed'],
  [2762071195, 'Guard Efficiency'],
  [209426660, 'Guard Resistance'],
  [3736848092, 'Guard Endurance'],
  [2961396640, 'Charge Time'],
  [447667954, 'Draw Time'],
  [4284893193, 'Rounds Per Minute'],
  [3871231066, 'Magazine'],
  [925767036, 'Ammo Capacity'],
];

/** The server's slugify in server/src/public/html.js has to agree with this. */
export const slugify = (s) =>
  s
    .normalize('NFKD')
    .replace(/[\u0300-\u036F'\u2019]/g, '')
    .toLowerCase()
    .replace(/[^\da-z]+/g, '-')
    .slice(0, 60)
    .replace(/^-|-$/g, '');

const plain = (name) => name.replace(/^Enhanced /, '');
const cut = (s, n) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
const words = (s, n) => cut((s ?? '').replace(/\s+/g, ' ').trim(), n) || undefined;

/**
 * Community picks as item hash -> [{ pve, pvp, perks }]. One entry per write-up: the lists spell out
 * every barrel and magazine as its own line, and those must not count as more votes.
 */
export function readPicks(text) {
  const picks = new Map();
  let title = '';
  let notes = '';
  let block = 0;
  for (const line of text.split('\n')) {
    if (line.startsWith('dimwishlist:item=')) {
      const m = /^dimwishlist:item=(-?\d+)&perks=([\d,]+)(?:#notes:(.*))?/.exec(line);
      if (!m || m[1].startsWith('-')) {
        continue; // "avoid this" rolls
      }
      const about = `${title} ${m[3] ?? notes}`;
      const pvp = /pvp|crucible/i.test(about);
      const pve = /pve|raid|boss/i.test(about);
      const list = picks.get(m[1]) ?? picks.set(m[1], []).get(m[1]);
      let entry = list.at(-1);
      if (entry?.block !== block || entry.pvp !== pvp || entry.pve !== pve) {
        entry = { block, pvp, pve, rolls: [] };
        list.push(entry);
      }
      entry.rolls.push(m[2].split(','));
    } else if (line.startsWith('title:')) {
      title = line.slice(6);
      notes = '';
      block++;
    } else if (line.startsWith('//notes:')) {
      notes = line.slice(8);
      block++;
    } else if (!line.trim()) {
      notes = '';
      block++;
    }
  }
  return picks;
}

/** Count the write-ups that name each perk, and each pair of main perks. */
function count(entries, traitSets, all, nameOf) {
  const perks = {};
  const pairs = {};
  let n = 0;
  for (const e of entries) {
    const seen = new Set();
    const seenPairs = new Set();
    for (const roll of e.rolls) {
      const names = roll.map(nameOf).filter((x) => all.has(x));
      for (const x of names) {
        seen.add(x);
      }
      const [a, b] = traitSets.map((s) => names.find((x) => s.has(x)));
      if (a && b && a !== b) {
        seenPairs.add(`${a}|${b}`);
      }
    }
    n += seen.size ? 1 : 0;
    for (const x of seen) {
      perks[x] = (perks[x] ?? 0) + 1;
    }
    for (const x of seenPairs) {
      pairs[x] = (pairs[x] ?? 0) + 1;
    }
  }
  return n
    ? {
        n,
        perks,
        pairs: Object.entries(pairs)
          .sort((x, y) => y[1] - x[1])
          .slice(0, 5)
          .map(([k, v]) => [...k.split('|'), v]),
      }
    : undefined;
}

export function makeGuns(all, plugSets, picks) {
  const nameOf = (h) => plain(all[h]?.displayProperties?.name ?? '');
  const byName = new Map();
  for (const [hash, d] of Object.entries(all)) {
    const { name } = d.displayProperties ?? {};
    if (d.itemType !== 3 || !name || !d.equippable || !(d.inventory?.tierType >= 5)) {
      continue;
    }
    const slug = slugify(name);
    if (slug && d.inventory.bucketTypeHash in slots) {
      (byName.get(slug) ?? byName.set(slug, []).get(slug)).push([hash, d]);
    }
  }

  const socketsOf = (d, category) =>
    (d.sockets?.socketCategories ?? [])
      .filter((c) => c.socketCategoryHash === category)
      .flatMap((c) => c.socketIndexes)
      .map((i) => d.sockets.socketEntries[i])
      .filter(Boolean);

  const columnsOf = (d) =>
    socketsOf(d, PERKS)
      .map((s) => {
        const set = plugSets[s.randomizedPlugSetHash ?? s.reusablePlugSetHash];
        const hashes = set?.reusablePlugItems?.length
          ? set.reusablePlugItems.filter((p) => p.currentlyCanRoll).map((p) => p.plugItemHash)
          : [s.singleInitialItemHash, ...(s.reusablePlugItems ?? []).map((p) => p.plugItemHash)];
        const perks = new Map();
        for (const h of hashes) {
          const p = all[h];
          const name = nameOf(h);
          if (
            name &&
            !perks.has(name) &&
            p.plug &&
            !/tracker|skins|shader|empty/.test(p.plug.plugCategoryIdentifier)
          ) {
            perks.set(name, {
              h: Number(h),
              name,
              icon: p.displayProperties.icon,
              desc: words(p.displayProperties.description, 220),
              type: plain(p.itemTypeDisplayName ?? ''),
            });
          }
        }
        return [...perks.values()];
      })
      .filter((c) => c.length)
      .map((c) => ({ type: c[0].type || 'Perk', perks: c.map(({ type: _, ...p }) => p) }));

  const guns = {};
  const list = [];
  for (const [slug, versions] of byName) {
    // The newest version that isn't a holofoil copy, and has perks to show
    const rank = ([, d]) =>
      (d.collectibleHash ? 2e6 : 0) + (d.isHolofoil ? 0 : 1e6) + (d.index ?? 0);
    versions.sort((a, b) => rank(b) - rank(a));
    const [main, d] = versions[0];
    const columns = columnsOf(d);
    const everything = new Set(columns.flatMap((c) => c.perks.map((p) => p.name)));
    const traits = columns.filter((c) => c.type === 'Trait').slice(0, 2);
    const traitSets = traits.map((c) => new Set(c.perks.map((p) => p.name)));
    // Few people have written about the newest versions, so older ones help out. Only perks the new
    // one can still roll are counted.
    const own = picks.get(main) ?? [];
    const entries = own.length >= 3 ? own : versions.flatMap(([h]) => picks.get(h) ?? []);
    const mode = (key) =>
      d.inventory.tierType === 5 && traits.length === 2
        ? count(
            entries.filter((e) => e[key]),
            traitSets,
            everything,
            nameOf,
          )
        : undefined;
    const frame = all[socketsOf(d, INTRINSIC)[0]?.singleInitialItemHash]?.displayProperties;
    const show = d.displayProperties;
    const base = {
      slug,
      name: show.name,
      type: d.itemTypeDisplayName,
      tier: d.inventory.tierType,
      slot: slots[d.inventory.bucketTypeHash],
      element: elements[d.defaultDamageType],
      ammo: d.equippingBlock?.ammoType,
      icon: show.icon,
    };
    guns[main] = {
      ...base,
      main: Number(main),
      shot: d.screenshot,
      flavor: words(d.flavorText, 300),
      hashes: versions.map(([h]) => Number(h)),
      stats: statNames
        .map(([h, name]) => [name, d.stats?.stats?.[h]?.value ?? 0])
        .filter(([, v]) => v > 0),
      frame: frame?.name ? { name: frame.name, desc: words(frame.description, 400) } : undefined,
      columns,
      pve: mode('pve'),
      pvp: mode('pvp'),
    };
    for (const [h] of versions.slice(1)) {
      guns[h] = { slug, main: Number(main) };
    }
    list.push({
      ...base,
      main,
      index: d.index ?? 0,
      picks: guns[main].pve || guns[main].pvp ? 1 : 0,
    });
  }
  list.sort((a, b) => b.index - a.index);
  const types = [...new Set(list.map((g) => g.type))].sort();
  return {
    guns,
    index: {
      types,
      list: list.map((g) => [
        g.slug,
        g.name,
        types.indexOf(g.type),
        g.tier,
        g.slot,
        g.element,
        g.icon,
        g.picks,
        Number(g.main),
      ]),
    },
  };
}
