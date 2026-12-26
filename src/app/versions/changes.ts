import { bucketOf } from 'app/community/share-loadout';
import { Build, Rolls, SharedLoadout } from 'app/community/types';
import { PublicDefs } from 'app/sign-in/lite-defs';
import { BucketHashes } from 'data/d2/generated-enums';

/** What the server keeps of a version. */
export type Saved = Pick<
  Build,
  'title' | 'mode' | 'classType' | 'loadout' | 'wishlist' | 'details' | 'wishlistDetails'
>;

export interface Thing {
  name: string;
  icon?: string;
}
export interface Change {
  label: string;
  out: Thing[];
  in: Thing[];
  /** `in` says it all, without "added" in front */
  plain?: boolean;
}
export interface Changes {
  main: Change[];
  wishlist: Change[];
}

const slots: [number, string][] = [
  [BucketHashes.KineticWeapons, 'Kinetic'],
  [BucketHashes.EnergyWeapons, 'Energy'],
  [BucketHashes.PowerWeapons, 'Power'],
  [BucketHashes.Helmet, 'Helmet'],
  [BucketHashes.Gauntlets, 'Arms'],
  [BucketHashes.ChestArmor, 'Chest'],
  [BucketHashes.LegArmor, 'Legs'],
  [BucketHashes.ClassArmor, 'Class item'],
];
const subclassSlots: [string, string][] = [
  ['.supers', 'Super'],
  ['.class_abilities', 'Class ability'],
  ['.movement', 'Jump'],
  ['.melee', 'Melee'],
  ['.grenades', 'Grenade'],
  ['.aspects', 'Aspects'],
  ['.fragments', 'Fragments'],
];
const classes = ['Titan', 'Hunter', 'Warlock', 'Any class'];

/** Read a saved copy. Undefined when it isn't one. */
export function readSaved(body: string | undefined): Saved | undefined {
  try {
    const b = JSON.parse(body ?? 'null') as Saved | null;
    return b && Array.isArray(b.loadout?.equipped) ? b : undefined;
  } catch {
    return undefined;
  }
}

/** Everything a saved copy needs names for. */
export function hashesIn(b: Saved): number[] {
  return [b.loadout, b.wishlist]
    .flatMap((l) => [
      ...(l?.equipped ?? []).flatMap((i) => [i.hash, ...Object.values(i.socketOverrides ?? {})]),
      ...(l?.mods ?? []),
    ])
    .concat(
      [b.details, b.wishlistDetails].flatMap((d) =>
        Object.values(d ?? {}).flatMap((r) => r.perks ?? []),
      ),
    );
}

/** Take away what both lists have. Copies count, so two against three leaves one. */
function leftOver(a: Thing[], b: Thing[]): Thing[] {
  const names = b.map((t) => t.name);
  return a.filter((t) => {
    const at = names.indexOf(t.name);
    if (at >= 0) {
      names.splice(at, 1);
    }
    return at < 0;
  });
}

function gearChanges(
  defs: PublicDefs,
  [was, wasRolls]: [SharedLoadout, Rolls],
  [is, isRolls]: [SharedLoadout, Rolls],
): Change[] {
  const def = (hash: number) => defs.InventoryItem.getOptional(hash);
  const things = (hashes: number[]): Thing[] =>
    hashes
      .map((h) => {
        const d = def(h);
        const { name = '', icon } = d?.displayProperties ?? {};
        const better =
          d?.itemTypeDisplayName?.startsWith('Enhanced') && !name.startsWith('Enhanced');
        return { name: better ? `Enhanced ${name}` : name, icon: icon || undefined };
      })
      .filter((t) => t.name && !t.name.startsWith('Empty '));
  const list: Change[] = [];
  const compare = (label: string, a: number[], b: number[]) => {
    const [x, y] = [things(a), things(b)];
    const change = { label, out: leftOver(x, y), in: leftOver(y, x) };
    if (change.out.length || change.in.length) {
      list.push(change);
    }
  };
  const inSlot = (l: SharedLoadout, bucket: number) =>
    l.equipped.find((i) => bucketOf(defs, i.hash) === bucket);

  for (const [bucket, label] of slots) {
    const [a, b] = [inSlot(was, bucket), inSlot(is, bucket)];
    if (a?.hash === b?.hash) {
      const [x, y] = [a && wasRolls[a.hash]?.perks, b && isRolls[b.hash]?.perks];
      // A roll nobody saved isn't a change
      if (x?.length && y?.length) {
        compare(`${def(b!.hash)?.displayProperties.name ?? label} roll`, x, y);
      }
      continue;
    }
    const [x, y] = [things(a ? [a.hash] : []), things(b ? [b.hash] : [])];
    if (x[0]?.name && x[0].name === y[0]?.name) {
      list.push({ label, out: [], in: [{ ...y[0], name: `another ${y[0].name}` }], plain: true });
    } else {
      compare(label, a ? [a.hash] : [], b ? [b.hash] : []);
    }
  }

  // Added up, since every piece of armor would be a line of its own otherwise
  const total = (l: SharedLoadout, rolls: Rolls) => {
    const sums = new Map<string, number>();
    for (const [bucket] of slots.slice(3)) {
      const item = inSlot(l, bucket);
      const stats = item && rolls[item.hash]?.stats;
      if (item && !Object.keys(stats ?? {}).length) {
        return undefined;
      }
      for (const [stat, n] of Object.entries(stats ?? {})) {
        sums.set(stat, (sums.get(stat) ?? 0) + n);
      }
    }
    return sums;
  };
  const [x, y] = [total(was, wasRolls), total(is, isRolls)];
  if (x?.size && y?.size) {
    const stats = [...new Set([...x.keys(), ...y.keys()])]
      .map((s) => ({
        name: defs.Stat.getOptional(Number(s))?.displayProperties.name,
        by: (y.get(s) ?? 0) - (x.get(s) ?? 0),
      }))
      .filter((s) => s.name && s.by)
      .sort((a, b) => b.by - a.by)
      .map((s) => ({ name: `${s.name} ${s.by > 0 ? '+' : ''}${s.by}` }));
    if (stats.length) {
      list.push({ label: 'Armor stats', out: [], in: stats, plain: true });
    }
  }

  const [a, b] = [was, is].map((l) => inSlot(l, BucketHashes.Subclass));
  compare('Subclass', a ? [a.hash] : [], b ? [b.hash] : []);
  if (a && b) {
    const plugs = (item: typeof a, end: string) =>
      Object.values(item.socketOverrides ?? {}).filter((h) =>
        def(h)?.plug?.plugCategoryIdentifier?.endsWith(end),
      );
    for (const [end, label] of subclassSlots) {
      // Nearly everything is different after a new subclass, so only its Super gets a line
      if (a.hash === b.hash || end === '.supers') {
        const [p, r] = [plugs(a, end), plugs(b, end)];
        if (p.length || a.hash !== b.hash || r.length) {
          compare(label, p, r);
        }
      }
    }
  }
  compare('Mods', was.mods ?? [], is.mods ?? []);
  return list;
}

/** What is different between a version and the one before it. */
export function changesBetween(defs: PublicDefs, was: Saved, is: Saved): Changes {
  const main: Change[] = [];
  const plain = (label: string, a: string, b: string) => {
    if (a !== b) {
      main.push({ label, out: [{ name: a }], in: [{ name: b }] });
    }
  };
  plain('Name', was.title, is.title);
  plain('Activity', was.mode, is.mode);
  plain('Class', classes[was.classType] ?? classes[3], classes[is.classType] ?? classes[3]);
  main.push(...gearChanges(defs, [was.loadout, was.details ?? {}], [is.loadout, is.details ?? {}]));

  const [a, b] = [was.wishlist, is.wishlist];
  return {
    main,
    wishlist:
      a && b
        ? gearChanges(defs, [a, was.wishlistDetails ?? {}], [b, is.wishlistDetails ?? {}])
        : a || b
          ? [
              {
                label: 'Wishlist version',
                out: [],
                in: [{ name: b ? 'added' : 'removed' }],
                plain: true,
              },
            ]
          : [],
  };
}

/** Copies counted together: "Kinetic Targeting x2" */
export function counted(things: Thing[]): Thing[] {
  const found = new Map<string, Thing & { n: number }>();
  for (const t of things) {
    const old = found.get(t.name);
    if (old) {
      old.n++;
    } else {
      found.set(t.name, { ...t, n: 1 });
    }
  }
  return [...found.values()].map(({ n, ...t }) => ({
    ...t,
    name: n > 1 ? `${t.name} x${n}` : t.name,
  }));
}

/** The words and items of one line, in order: "Kinetic:", Bygones, "to", Vigil. */
export function parts(c: Change): (string | Thing)[] {
  if (c.plain) {
    return [`${c.label}:`, ...c.in];
  }
  if (c.out.length === 1 && c.in.length === 1) {
    return [`${c.label}:`, c.out[0], 'to', c.in[0]];
  }
  return [
    `${c.label}:`,
    ...(c.in.length ? ['added', ...counted(c.in)] : []),
    ...(c.out.length ? ['removed', ...counted(c.out)] : []),
  ];
}
