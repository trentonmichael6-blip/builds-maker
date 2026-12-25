/**
 * The rules behind the Build Finder. Plain data in, plain data out, so it can be
 * tested without the game or the page.
 *
 * It reads the game's own item text and looks for things that work with each
 * other: an element, a verb like Scorch or Jolt, a weapon type, an ability. It
 * does not know how strong anything is, so nothing here claims to be the best.
 */

export type BuildMode = 'PvP' | 'PvE';
export const weaponSlots = ['kinetic', 'energy', 'power'] as const;
export const armorSlots = ['helmet', 'arms', 'chest', 'legs', 'classItem'] as const;
export type WeaponSlot = (typeof weaponSlots)[number];
export type ArmorSlot = (typeof armorSlots)[number];
export type Slot = WeaponSlot | ArmorSlot | 'subclass';
export const statNames = ['weapons', 'health', 'class', 'grenade', 'super', 'melee'] as const;
export type StatName = (typeof statNames)[number];
export type Stats = Record<StatName, number>;
export const STAT_CAP = 200;

/** Something with rules text: an item, an aspect, an ability. */
export interface Thing {
  name: string;
  text: string;
  /** What sort of ability this is, since a melee's own text often never says "melee" */
  role?: 'super' | 'melee' | 'grenade' | 'classAbility';
}
export interface Weapon extends Thing {
  id: string;
  hash: number;
  slot: WeaponSlot;
  exotic: boolean;
  /** 'arc', 'solar', 'kinetic' and so on */
  element: string;
  ammo: 'primary' | 'special' | 'heavy';
  /** Lower case English type, such as 'hand cannon' */
  type: string;
  perks: string[];
  /** 0 to 1, against the strongest thing you own */
  power: number;
  tier: number;
}
export interface Armor extends Thing {
  id: string;
  hash: number;
  slot: ArmorSlot;
  exotic: boolean;
  stats: Stats;
  set?: { hash: number; name: string; bonuses: (Thing & { count: number })[] };
}
export type PlugKind =
  'super' | 'melee' | 'grenade' | 'classAbility' | 'jump' | 'aspect' | 'fragment';
export interface Plug extends Thing {
  hash: number;
  stats?: Partial<Stats>;
  /** Aspects: how many fragments it allows */
  capacity?: number;
}
export interface Subclass {
  id: string;
  hash: number;
  name: string;
  /** 'prismatic' for Prismatic */
  element: string;
  sockets: { index: number; kind: PlugKind; options: Plug[] }[];
}
export interface SubclassPick {
  subclass: Subclass;
  /** By socket index */
  plugs: { [socketIndex: number]: Plug };
}
export interface Pool {
  weapons: Weapon[];
  armor: Armor[];
  subclasses: Subclass[];
}
export interface Picks {
  weapons: Partial<Record<WeaponSlot, Weapon>>;
  armor: Partial<Record<ArmorSlot, Armor>>;
  subclass?: SubclassPick;
}
export interface Request {
  mode: BuildMode;
  /** Item hash of the weapon or exotic armor to build around */
  anchor?: number;
  /** Slots to leave exactly as they are */
  locked?: Picks;
  /** Item ids (or subclass ids) already shown for a slot, so a re-roll gives something new */
  skip?: Partial<Record<Slot, readonly string[]>>;
  /** Adds variety. Leave out to always get the same answer. */
  random?: () => number;
  /** Ignore what works together and pick at random */
  chaos?: boolean;
}

// ---- Reading the text -------------------------------------------------------

interface Keyword {
  key: string;
  label: string;
  match: RegExp;
  weight: number;
  likes?: Partial<Record<BuildMode, number>>;
}
const word = (
  key: string,
  match: RegExp,
  weight: number,
  likes?: Keyword['likes'],
  label = key,
): Keyword => ({ key, label, match, weight, likes });

/** Things items can have in common. Heavier ones are rarer and mean more. */
export const keywords: Keyword[] = [
  word('Radiant', /\bradiant\b/i, 3, { PvP: 2, PvE: 1 }),
  word('Scorch', /\bscorch/i, 3, { PvE: 1 }),
  word('Ignition', /\bignit(?:e|es|ion|ions)\b/i, 3, { PvE: 1.5 }),
  word('Restoration', /\brestoration\b|\bcures?\b/i, 3, { PvP: 1, PvE: 2 }, 'Restoration and Cure'),
  word('Volatile', /\bvolatile\b/i, 3, { PvE: 1.5 }),
  word('Weaken', /\bweaken/i, 3, { PvE: 1 }),
  word('Suppress', /\bsuppress/i, 3),
  word('Invisibility', /\binvisib/i, 3, { PvP: 1, PvE: 1 }),
  word('Overshield', /\bovershield/i, 3, { PvP: 1 }),
  word('Jolt', /\bjolt/i, 3, { PvE: 1.5 }),
  word('Amplified', /\bamplified\b|\bamplifies\b/i, 3, { PvP: 1 }),
  word('Bolt Charge', /\bbolt charge/i, 3, { PvE: 1 }),
  word('Blind', /\bblind/i, 3),
  word('Ionic Traces', /\bionic trace/i, 3),
  word('Slow', /\bslow(?:s|ing|ed)?\b(?! speed)/i, 2.5),
  word('Freeze', /\bfreez|\bfrozen\b/i, 3),
  word('Shatter', /\bshatter/i, 3),
  word('Frost Armor', /\bfrost armor/i, 3),
  word('Suspend', /\bsuspend/i, 3),
  word('Unravel', /\bunravel/i, 3, { PvE: 1 }),
  word('Sever', /\bsever(?:s|ed|ing)?\b/i, 3),
  word('Tangles', /\btangles?\b/i, 3),
  word('Threadlings', /\bthreadling/i, 3),
  word('Woven Mail', /\bwoven mail/i, 3),
  word('Firesprites', /\bfiresprite/i, 3),
  word('Transcendence', /\btranscend/i, 2),
  word('Orbs of Power', /\borbs? of power/i, 1.2),
  word('radar', /\bradar\b/i, 1, { PvP: 0.5 }),
  word('sliding', /\bslid(?:e|es|ing)\b/i, 1.5),
  word('dodging', /\bdodg/i, 1.5),
  word('finishers', /\bfinishers?\b/i, 1, { PvP: -3 }),
  word('precision hits', /\bprecision (?:hit|final|damage|kill)/i, 0.8),
  word('grenades', /\bgrenades?\b(?! launcher)/i, 1.5),
  word('melee', /\bmelee/i, 1.5),
  word('your class ability', /\bclass abilit/i, 1.2),
  word('your Super', /\bsupers?\b/i, 1),
];
const byKey = new Map(keywords.map((k) => [k.key, k]));

export const weaponTypes = [
  'auto rifle',
  'hand cannon',
  'pulse rifle',
  'scout rifle',
  'submachine gun',
  'sidearm',
  'bow',
  'shotgun',
  'sniper rifle',
  'fusion rifle',
  'trace rifle',
  'glaive',
  'grenade launcher',
  'rocket launcher',
  'machine gun',
  'sword',
];
const elements = ['arc', 'solar', 'void', 'stasis', 'strand'];

interface Read {
  keys: Set<string>;
  elements: Set<string>;
  types: Set<string>;
}
const readCache = new Map<string, Read>();

/** What a piece of rules text talks about. */
export function readText(text: string): Read {
  let r = readCache.get(text);
  if (!r) {
    const lower = text.toLowerCase();
    const named = elements.filter((e) => new RegExp(`\\b${e}\\b`).test(lower));
    r = {
      // A long list of elements means "whichever you use", so neither the elements
      // nor the effects that go with them say what this wants
      keys: new Set(
        keywords
          .filter((k) => (named.length < 3 || k.weight < 2) && k.match.test(text))
          .map((k) => k.key),
      ),
      elements: new Set(named.length > 2 ? [] : named),
      types: new Set(weaponTypes.filter((t) => new RegExp(`\\b${t}s?\\b`).test(lower))),
    };
    readCache.set(text, r);
  }
  return r;
}

const roleKeys = {
  super: 'your Super',
  melee: 'melee',
  grenade: 'grenades',
  classAbility: 'your class ability',
};
export function keysOf(t: Thing) {
  const { keys } = readText(t.text);
  return t.role ? new Set([...keys, roleKeys[t.role]]) : keys;
}

/** What two things have in common, most telling first. */
export function shared(a: Thing, b: Thing) {
  const kb = keysOf(b);
  return [...keysOf(a)]
    .filter((k) => kb.has(k))
    .map((k) => byKey.get(k)!)
    .sort((x, y) => y.weight - x.weight);
}
const link = (a: Thing, b: Thing) => shared(a, b).reduce((sum, k) => sum + k.weight, 0);
/** Leaves out words nearly everything mentions, such as "melee" */
const strongLinks = (a: Thing, others: readonly Thing[]) =>
  others.reduce(
    (sum, o) =>
      sum +
      Math.min(
        shared(a, o).reduce((n, k) => n + (k.weight >= 2 ? k.weight : k.weight * 0.2), 0),
        4,
      ),
    0,
  );
const linkAll = (a: Thing, others: readonly Thing[]) =>
  others.reduce((sum, o) => sum + Math.min(link(a, o), 5), 0);

/** Lines that only matter against computer enemies do nothing in the Crucible. */
const pveOnly = (text: string) =>
  /\bcombatants?\b|\bchampions?\b/i.test(text) && !/\bguardians?\b|\btargets?\b/i.test(text);

function modeLikes(t: Thing, mode: BuildMode) {
  let n = mode === 'PvP' && pveOnly(t.text) ? -2 : 0;
  for (const k of readText(t.text).keys) {
    n += byKey.get(k)!.likes?.[mode] ?? 0;
  }
  return n;
}

/** Ability names an exotic calls out, such as "Golden Gun". */
function abilityNames(p: Plug) {
  const n = p.name.toLowerCase();
  const names = n.split(':').map((x) => x.trim());
  for (const short of ['throwing knife', 'smoke bomb']) {
    if (n.includes(short) || (short === 'throwing knife' && n.endsWith(' knife'))) {
      names.push(short);
    }
  }
  return names.filter((x) => x.length > 4);
}
const nameKinds: PlugKind[] = ['super', 'melee', 'grenade'];

/** Does the text of an exotic name this ability? */
export function namesAbility(text: string, p: Plug) {
  const lower = text.toLowerCase();
  return abilityNames(p).some((n) => lower.includes(n));
}

// ---- Weapons ------------------------------------------------------------------

const reach: Record<string, 'close' | 'mid' | 'long'> = {
  shotgun: 'close',
  'submachine gun': 'close',
  sidearm: 'close',
  'fusion rifle': 'close',
  glaive: 'close',
  sword: 'close',
  'auto rifle': 'mid',
  'hand cannon': 'mid',
  'pulse rifle': 'mid',
  'trace rifle': 'mid',
  'grenade launcher': 'mid',
  'machine gun': 'mid',
  'rocket launcher': 'mid',
  'scout rifle': 'long',
  bow: 'long',
  'sniper rifle': 'long',
};
export const reachOf = (w: Weapon) =>
  w.type === 'fusion rifle' && w.ammo === 'heavy' ? 'long' : (reach[w.type] ?? 'mid');

/** Perks that directly help you win a gunfight, or clear a room. */
const usefulPerks: Record<BuildMode, Set<string>> = {
  PvP: new Set(
    'Kill Clip,Opening Shot,Slideshot,Rapid Hit,Zen Moment,Rangefinder,Explosive Payload,Headseeker,Threat Detector,Snapshot Sights,Quickdraw,Keep Away,Eye of the Storm,Dynamic Sway Reduction,Tap the Trigger,Killing Wind,Swashbuckler,Encore,Fragile Focus,Closing Time,Lone Wolf,Precision Instrument,Stopping Power,Sword Logic,To the Pain,Moving Target,Target Lock,Desperado,Under Pressure,Perpetual Motion,Tunnel Vision,Iron Gaze,Under-Over,Elemental Honing'.split(
      ',',
    ),
  ),
  PvE: new Set(
    "Incandescent,Voltshot,Destabilizing Rounds,Dragonfly,Firefly,Frenzy,Kill Clip,Rampage,Demolitionist,Adrenaline Junkie,One for All,Kinetic Tremors,Headstone,Chill Clip,Hatchling,Slice,Subsistence,Feeding Frenzy,Outlaw,Reconstruction,Vorpal Weapon,Bait and Switch,Explosive Light,Surrounded,Auto-Loading Holster,Killing Tally,Jolting Feedback,Attrition Orbs,Repulsor Brace,Golden Tricorn,Cascade Point,Fourth Time's the Charm,Triple Tap,Master of Arms,Sword Logic,Rapid Hit,Burning Ambition,Envious Arsenal,Precision Instrument,Collective Action,Pugilist,Wellspring".split(
      ',',
    ),
  ),
};
export const plainPerk = (name: string) => name.replace(/^Enhanced /, '').replace(/ Enhanced$/, '');
export const goodPerks = (w: Weapon, mode: BuildMode) =>
  w.perks.map(plainPerk).filter((p) => usefulPerks[mode].has(p));

const typeBias: Record<BuildMode, Record<string, number>> = {
  PvP: { shotgun: 1.5, 'fusion rifle': 1, 'sniper rifle': 1, 'grenade launcher': -1, sword: -6 },
  PvE: { 'grenade launcher': 0.5, shotgun: -0.5, 'sniper rifle': -0.5 },
};

function weaponScore(w: Weapon, ctx: Context) {
  const { mode, element, around } = ctx;
  let n = Math.min(strongLinks(w, around) * 0.5, 6) + (typeBias[mode][w.type] ?? 0);
  if (mode === 'PvP' && pveOnly(w.text)) {
    n -= 1;
  }
  n += Math.min(goodPerks(w, mode).length, 3) * 1.2 + w.tier * 0.15;
  n += w.power * (mode === 'PvE' ? 4 : 1);
  if (w.element === element) {
    n += 1.5;
  } else if (element === 'prismatic' && w.element !== 'kinetic') {
    n += 0.7;
  }
  for (const t of around) {
    const r = readText(t.text);
    if (r.types.has(w.type)) {
      n += 9;
    }
    if (r.elements.has(w.element) && /weapon/i.test(t.text)) {
      n += 4;
    }
  }
  return n;
}

const top = <T>(list: T[], n: number, score: (t: T) => number) =>
  list
    .map((t) => ({ t, s: score(t) }))
    .sort((a, b) => b.s - a.s)
    .slice(0, n);

function pickWeapons(pool: Pool, req: Request, ctx: Context): Picks['weapons'] {
  const locked = req.locked?.weapons ?? {};
  const options = weaponSlots.map((slot) => {
    if (locked[slot]) {
      return [{ t: locked[slot], s: 0 }];
    }
    let list = pool.weapons.filter((w) => w.slot === slot);
    const mustBe = list.filter((w) => w.hash === req.anchor);
    if (mustBe.length) {
      list = mustBe;
    }
    list = fresh(list, req.skip?.[slot]);
    const score = (w: Weapon) => weaponScore(w, ctx) + ctx.jitter(3);
    // Keep some of each kind, so there is always a legal mix
    const groups = Map.groupBy(list, (w) => `${w.ammo}${w.exotic}${reachOf(w)}`);
    return [...groups.values()].flatMap((g) => top(g, 5, score));
  });
  let best: { w: Weapon[]; s: number } | undefined;
  for (const k of options[0].length ? options[0] : [undefined]) {
    for (const e of options[1].length ? options[1] : [undefined]) {
      for (const p of options[2].length ? options[2] : [undefined]) {
        const chosen = [k, e, p].filter((x) => x !== undefined);
        const w = chosen.map((x) => x.t);
        const exotics = w.filter((x) => x.exotic).length;
        if (exotics > 1) {
          continue;
        }
        let s = chosen.reduce((sum, x) => sum + x.s, 0);
        const small = w.filter((x) => x.slot !== 'power');
        const primaries = small.filter((x) => x.ammo === 'primary');
        // One gun that never runs out, one that hits hard
        s += primaries.length === 1 ? 20 : primaries.length === 2 ? 3 : 0;
        if (small.length === 2 && reachOf(small[0]) !== reachOf(small[1])) {
          s += 3;
        }
        if (!best || s > best.s) {
          best = { w, s };
        }
      }
    }
  }
  return Object.fromEntries((best?.w ?? []).map((w) => [w.slot, w]));
}

// ---- Armor --------------------------------------------------------------------

const baseWeights: Record<BuildMode, Stats> = {
  PvP: { weapons: 1.2, health: 0.8, class: 0.6, grenade: 0.5, super: 0.3, melee: 0.4 },
  PvE: { weapons: 0.9, health: 0.7, class: 0.6, grenade: 0.8, super: 0.6, melee: 0.6 },
};
const statWords: [StatName, string][] = [
  ['grenade', 'grenades'],
  ['melee', 'melee'],
  ['class', 'your class ability'],
  ['class', 'dodging'],
  ['super', 'your Super'],
];

/** How much this build cares about each stat. */
export function statWeights(mode: BuildMode, things: readonly Thing[]): Stats {
  const w = { ...baseWeights[mode] };
  for (const [stat, key] of statWords) {
    const n = things.filter((t) => keysOf(t).has(key)).length;
    // Every build has one melee and one grenade, so start counting after that
    w[stat] += Math.min(Math.max(0, n - 1) * 0.07, 0.35);
  }
  return w;
}

/** The first points matter most, past 100 they help less, and past 200 they do nothing. */
export const statValue = (n: number, weight: number) =>
  weight *
  (Math.min(n, 100) + 0.3 * Math.min(n, 60) + 0.7 * Math.max(0, Math.min(n, STAT_CAP) - 100));
export const totalValue = (s: Stats, w: Stats) =>
  statNames.reduce((sum, k) => sum + statValue(s[k], w[k]), 0);
export const noStats = (): Stats => ({
  weapons: 0,
  health: 0,
  class: 0,
  grenade: 0,
  super: 0,
  melee: 0,
});
export function addStats(a: Stats, b: Partial<Stats> | undefined) {
  const out = { ...a };
  for (const k of statNames) {
    out[k] += b?.[k] ?? 0;
  }
  return out;
}

/** False for a bonus that needs something this build never does. */
export function setHelps(b: Thing, around: readonly Thing[]) {
  const { keys, types } = readText(b.text);
  const needs = [...keys].filter((k) => byKey.get(k)!.weight >= 2);
  const guns = around.filter((t): t is Weapon => 'ammo' in t);
  return (
    (!needs.length || needs.some((k) => around.some((t) => keysOf(t).has(k)))) &&
    (!types.size || guns.some((w) => types.has(w.type)))
  );
}

function pickArmor(pool: Pool, req: Request, ctx: Context, exoticHash?: number): Picks['armor'] {
  const locked = req.locked?.armor ?? {};
  const weights = ctx.weights;
  const linear = (a: Armor) => statNames.reduce((sum, k) => sum + a.stats[k] * weights[k], 0);
  const exoticSlot = pool.armor.find((a) => a.hash === exoticHash && a.exotic)?.slot;
  const setValue = new Map<string, number>();
  const bonus = (a: Armor, count: number) => {
    const key = `${a.set!.hash}/${count}`;
    let v = setValue.get(key);
    if (v === undefined) {
      v = a
        .set!.bonuses.filter((b) => b.count <= count)
        .reduce(
          (sum, b) =>
            sum +
            (setHelps(b, ctx.around)
              ? Math.max(
                  0,
                  14 + Math.min(strongLinks(b, ctx.around), 6) * 2 + modeLikes(b, ctx.mode) * 5,
                )
              : 0),
          0,
        );
      setValue.set(key, v);
    }
    return v;
  };
  const options = armorSlots.map((slot) => {
    if (locked[slot]) {
      return [locked[slot]];
    }
    const all = pool.armor.filter((a) => a.slot === slot);
    if (slot === exoticSlot) {
      const copies = all.filter((a) => a.hash === exoticHash);
      return top(fresh(copies, req.skip?.[slot]), 4, linear).map((x) => x.t);
    }
    const plain = fresh(
      all.filter((a) => !a.exotic),
      req.skip?.[slot],
    );
    const list = new Set(top(plain, exoticSlot ? 11 : 6, linear).map((x) => x.t));
    for (const g of Map.groupBy(
      plain.filter((a) => a.set),
      (a) => a.set!.hash,
    ).values()) {
      list.add(top(g, 1, linear)[0].t);
    }
    return top([...list], exoticSlot ? 18 : 9, (a) => linear(a) + ctx.jitter(8)).map((x) => x.t);
  });
  let best: { a: Armor[]; s: number } | undefined;
  const walk = (i: number, a: Armor[], stats: Stats) => {
    if (i === options.length) {
      let s = totalValue(stats, weights);
      const sets = new Map<number, number>();
      for (const x of a) {
        if (x.set) {
          sets.set(x.set.hash, (sets.get(x.set.hash) ?? 0) + 1);
        }
      }
      for (const [h, n] of sets) {
        if (n > 1) {
          s += bonus(
            a.find((x) => x.set?.hash === h)!,
            n,
          );
        }
      }
      if (!best || s > best.s) {
        best = { a, s };
      }
      return;
    }
    if (!options[i].length) {
      walk(i + 1, a, stats);
    }
    for (const x of options[i]) {
      if (!x.exotic || !a.some((y) => y.exotic)) {
        walk(i + 1, [...a, x], addStats(stats, x.stats));
      }
    }
  };
  walk(0, [], ctx.subclassStats);
  return Object.fromEntries((best?.a ?? []).map((x) => [x.slot, x]));
}

/** Set bonuses these pieces turn on. */
export function activeSets(armor: Picks['armor']) {
  const pieces = Object.values(armor);
  return [...Map.groupBy(pieces, (a) => a.set?.hash ?? 0)]
    .filter(([h]) => h)
    .flatMap(([, list]) =>
      list[0]
        .set!.bonuses.filter((b) => b.count <= list.length)
        .map((b) => ({ ...b, set: list[0].set!.name, pieces: list.length })),
    );
}

// ---- Subclass -----------------------------------------------------------------

/** How well a subclass fits an exotic or weapon, before choosing its parts. */
function subclassFit(sub: Subclass, t: Thing & { element?: string }) {
  const r = readText(t.text);
  const plugs = sub.sockets.flatMap((s) => s.options);
  let n = 0;
  const wanted = new Set([
    ...r.elements,
    ...(t.element && t.element !== 'kinetic' ? [t.element] : []),
  ]);
  if (wanted.has(sub.element)) {
    n += 4;
  } else if (wanted.size) {
    n += sub.element === 'prismatic' ? 1.5 : -2;
  }
  for (const k of r.keys) {
    const using = plugs.filter((p) => readText(p.text).keys.has(k)).length;
    n += Math.min(using, 3) * byKey.get(k)!.weight * 0.25;
  }
  return n;
}

/** Every super and ability named in the text, if this subclass has none of them it can't work. */
function missingAbility(sub: Subclass, t: Thing, everyone: readonly Subclass[]) {
  const has = (s: Subclass) =>
    s.sockets.some(
      (x) => nameKinds.includes(x.kind) && x.options.some((p) => namesAbility(t.text, p)),
    );
  if (has(sub)) {
    return 0;
  }
  return everyone.some(has) ? 1 : 0;
}

function configure(sub: Subclass, ctx: Omit<Context, 'weights'>): SubclassPick {
  const plugs: SubclassPick['plugs'] = {};
  const { mode, around } = ctx;
  const chosen: Thing[] = [...around];
  const fit = (p: Plug) =>
    linkAll(p, chosen) +
    modeLikes(p, mode) +
    ctx.jitter(3) +
    around.filter((t) => namesAbility(t.text, p)).length * 12;
  const aspects = sub.sockets.filter((s) => s.kind === 'aspect');
  if (aspects.length) {
    // Aspects first, as a pair, since they shape everything else
    const list = aspects[0].options;
    let best: { p: Plug[]; s: number } | undefined;
    for (const [i, a] of list.entries()) {
      for (const b of aspects.length > 1 ? list.slice(i + 1) : [undefined]) {
        const s =
          fit(a) +
          (b ? fit(b) + Math.min(link(a, b), 4) : 0) +
          ((a.capacity ?? 0) + (b?.capacity ?? 0)) * 0.8;
        if (!best || s > best.s) {
          best = { p: b ? [a, b] : [a], s };
        }
      }
    }
    for (const [i, p] of (best?.p ?? []).entries()) {
      plugs[aspects[i].index] = p;
      chosen.push(p);
    }
  }
  for (const kind of ['super', 'melee', 'grenade', 'classAbility', 'jump'] as const) {
    const socket = sub.sockets.find((s) => s.kind === kind);
    if (socket?.options.length) {
      // Jumps come down to taste, so keep the one you use
      const [{ t }] = kind === 'jump' ? [{ t: socket.options[0] }] : top(socket.options, 1, fit);
      plugs[socket.index] = t;
      if (kind !== 'jump') {
        chosen.push(t);
      }
    }
  }
  const fragments = sub.sockets.filter((s) => s.kind === 'fragment');
  const room = Object.values(plugs).reduce((sum, p) => sum + (p.capacity ?? 0), 0);
  const weights = statWeights(mode, chosen);
  const about = new Set(chosen.flatMap((t) => [...keysOf(t)]));
  const used = new Set<number>();
  for (const socket of fragments.slice(0, room)) {
    const left = socket.options.filter((p) => !used.has(p.hash));
    if (!left.length) {
      break;
    }
    const [{ t }] = top(left, 1, (p) => {
      // Needing something the build never does is worse than sharing nothing
      const idle = [...keysOf(p)].filter((k) => !about.has(k) && byKey.get(k)!.weight >= 2).length;
      const stats = statNames.reduce((sum, k) => sum + (p.stats?.[k] ?? 0) * weights[k], 0);
      return Math.min(linkAll(p, chosen), 12) + modeLikes(p, mode) - idle * 3 + stats * 0.3;
    });
    plugs[socket.index] = t;
    used.add(t.hash);
  }
  return { subclass: sub, plugs };
}

export const subclassStats = (p: SubclassPick | undefined) =>
  Object.values(p?.plugs ?? {}).reduce((sum, x) => addStats(sum, x.stats), noStats());

/** The parts of a build that do things, for finding links and stat needs. */
export function moving(picks: Picks): Thing[] {
  const plugs = Object.values(picks.subclass?.plugs ?? {});
  const jumps = new Set(
    picks.subclass?.subclass.sockets
      .filter((s) => s.kind === 'jump')
      .flatMap((s) => s.options.map((o) => o.hash)),
  );
  return [
    ...Object.values(picks.weapons),
    ...Object.values(picks.armor).filter((a) => a.exotic),
    ...plugs.filter((p) => !jumps.has(p.hash)),
  ];
}

// ---- Putting it together ------------------------------------------------------

interface Context {
  mode: BuildMode;
  element: string;
  /** What the rest of the build should work with */
  around: Thing[];
  weights: Stats;
  subclassStats: Stats;
  jitter: (size: number) => number;
}

/** Leave out what was already shown, unless that leaves nothing. */
function fresh<T extends { id: string }>(list: T[], skip: readonly string[] = []) {
  const left = list.filter((x) => !skip.includes(x.id));
  return left.length ? left : list;
}
const sample = <T>(list: readonly T[], random: () => number) =>
  list.length ? list[Math.floor(random() * list.length) % list.length] : undefined;

function seeded(seed: number) {
  let n = (seed % 2147483646) + 1;
  return () => (n = (n * 16807) % 2147483647) / 2147483647;
}

export function makeBuild(pool: Pool, req: Request): Picks {
  if (req.chaos) {
    return chaosBuild(pool, req);
  }
  const { mode, locked = { weapons: {}, armor: {} }, skip = {} } = req;
  // Even without a random source, each starting point leans a slightly different
  // way. Otherwise the same two guns would fill in every build.
  const random = req.random ?? seeded(req.anchor ?? 1);
  const jitter = (size: number) => random() * size * (req.random ? 1 : 0.4);
  const anchorWeapon = pool.weapons.find((w) => w.hash === req.anchor);
  const anchorArmor = pool.armor.find((a) => a.hash === req.anchor && a.exotic);
  const fixed: (Thing & { element?: string })[] = [
    ...Object.values(locked.weapons),
    ...Object.values(locked.armor).filter((a) => a.exotic),
  ];
  const anchor = anchorWeapon ?? anchorArmor;
  if (anchor && !fixed.some((f) => f.name === anchor.name)) {
    fixed.unshift(anchor);
  }

  // Subclass and exotic armor are chosen as a pair, because most exotics lean on one
  const lockedExotic = Object.values(locked.armor).find((a) => a.exotic);
  const freeExotics = [
    ...new Map(
      pool.armor
        .filter((a) => a.exotic && !locked.armor[a.slot] && !skip[a.slot]?.includes(a.id))
        .map((a) => [a.hash, a]),
    ).values(),
  ];
  const exotics: (Armor | undefined)[] = lockedExotic
    ? [lockedExotic]
    : anchorArmor && !locked.armor[anchorArmor.slot]
      ? [anchorArmor]
      : freeExotics.length
        ? freeExotics
        : [undefined];
  const subs = locked.subclass ? [locked.subclass.subclass] : fresh(pool.subclasses, skip.subclass);
  let pair: { sub?: Subclass; exotic?: Armor; s: number } = { exotic: exotics[0], s: -Infinity };
  for (const sub of subs) {
    const base = fixed.reduce((sum, f) => sum + subclassFit(sub, f), 0) * 1.5;
    for (const exotic of exotics) {
      let s = base + jitter(4);
      if (exotic) {
        s += subclassFit(sub, exotic) - missingAbility(sub, exotic, pool.subclasses) * 12;
        s += Math.max(-4, Math.min(modeLikes(exotic, mode), 2));
        const { types, elements: named } = readText(exotic.text);
        for (const f of fixed) {
          s += Math.min(link(exotic, f), 4) * 0.5;
        }
        if (types.size && anchorWeapon) {
          s += types.has(anchorWeapon.type) ? 6 : -4;
        }
        if (named.size && anchorWeapon && /weapon/i.test(exotic.text)) {
          s += named.has(anchorWeapon.element) ? 4 : -4;
        }
      }
      if (s > pair.s) {
        pair = { sub, exotic, s };
      }
    }
  }

  const around: Thing[] = [...fixed];
  if (pair.exotic && !around.some((t) => t.name === pair.exotic!.name)) {
    around.push(pair.exotic);
  }
  const element = pair.sub?.element ?? '';
  const early = { mode, element, around, subclassStats: noStats(), jitter };
  const subclass = locked.subclass ?? (pair.sub && configure(pair.sub, early));
  const withSubclass = moving({ weapons: {}, armor: {}, subclass });
  const ctx: Context = {
    ...early,
    around: [...around, ...withSubclass],
    subclassStats: subclassStats(subclass),
    weights: statWeights(mode, [...around, ...withSubclass]),
  };
  const weapons = pickWeapons(pool, req, ctx);
  const withGuns = { ...ctx, around: [...ctx.around, ...Object.values(weapons)] };
  const armor = pickArmor(pool, req, withGuns, lockedExotic ? undefined : pair.exotic?.hash);
  return { weapons, armor, subclass };
}

function chaosBuild(pool: Pool, req: Request): Picks {
  const random = req.random ?? Math.random;
  const { locked = { weapons: {}, armor: {} }, skip = {} } = req;
  const roll = <S extends string, T extends { id: string; slot: S; exotic: boolean }>(
    slots: readonly S[],
    list: T[],
    keep: Partial<Record<S, T>>,
  ) => {
    const out: Partial<Record<S, T>> = { ...keep };
    // Any slot can be the one that gets the exotic
    const order = slots.filter((s) => !keep[s]).sort(() => random() - 0.5);
    for (const slot of order) {
      const hasExotic = (Object.values(out) as T[]).some((x) => x.exotic);
      const inSlot = fresh(
        list.filter((x) => x.slot === slot && !(x.exotic && hasExotic)),
        skip[slot as unknown as Slot],
      );
      // Pick by name first, so ten copies of one gun don't crowd out the rest
      const names = Map.groupBy(inSlot, (x) => (x as unknown as Thing).name);
      const x = sample(names.get(sample([...names.keys()], random) ?? '') ?? [], random);
      if (x) {
        out[slot] = x;
      }
    }
    return out;
  };
  let subclass = locked.subclass;
  if (!subclass) {
    const sub = sample(fresh(pool.subclasses, skip.subclass), random);
    if (sub) {
      const plugs: SubclassPick['plugs'] = {};
      const used = new Set<number>();
      let room = 0;
      for (const kind of [
        'super',
        'melee',
        'grenade',
        'classAbility',
        'jump',
        'aspect',
        'fragment',
      ] as const) {
        let sockets = sub.sockets.filter((s) => s.kind === kind);
        if (kind === 'fragment') {
          sockets = sockets.slice(0, room);
        }
        for (const s of sockets) {
          const p = sample(
            s.options.filter((o) => !used.has(o.hash)),
            random,
          );
          if (p) {
            plugs[s.index] = p;
            used.add(p.hash);
            room += p.capacity ?? 0;
          }
        }
      }
      subclass = { subclass: sub, plugs };
    }
  }
  return {
    weapons: roll(weaponSlots, pool.weapons, locked.weapons),
    armor: roll(armorSlots, pool.armor, locked.armor),
    subclass,
  };
}

// ---- Saying why ---------------------------------------------------------------

const reachText = { close: 'up close', mid: 'at mid range', long: 'at long range' };
const statLabel: Record<StatName, string> = {
  weapons: 'Weapons',
  health: 'Health',
  class: 'Class',
  grenade: 'Grenade',
  super: 'Super',
  melee: 'Melee',
};

/** Two to four plain lines, each one true of the pieces on screen. */
export function explain(picks: Picks, anchor?: number): string[] {
  const lines: string[] = [];
  const things = moving(picks);
  const weapons = Object.values(picks.weapons);
  const exoticArmor = Object.values(picks.armor).find((a) => a.exotic);
  const main = [...weapons, ...Object.values(picks.armor)].find((x) => x.hash === anchor);

  const plugs = Object.values(picks.subclass?.plugs ?? {});
  const named = exoticArmor && plugs.find((p) => namesAbility(exoticArmor.text, p));
  if (named) {
    lines.push(`${exoticArmor.name} improves ${named.name}, so you run them together.`);
  }

  const element = picks.subclass?.subclass.element;
  if (main && 'ammo' in main && main.element === element) {
    lines.push(
      `${main.name} deals ${main.element.charAt(0).toUpperCase()}${main.element.slice(1)} damage, the same as your ${picks.subclass!.subclass.name} subclass.`,
    );
  }

  // The strongest links, starting from the piece the build is made around
  const pairs = things
    .flatMap((a, i) => things.slice(i + 1).map((b) => ({ a, b, k: shared(a, b)[0] })))
    .filter(
      ({ a, b, k }) => k && k.weight >= 1.2 && (k.weight >= 2 || !('ammo' in a || 'ammo' in b)),
    )
    .sort((x, y) => {
      const near = (p: typeof x) =>
        p.k.weight +
        (main && (p.a.name === main.name || p.b.name === main.name) ? 3 : 0) +
        (exoticArmor && (p.a.name === exoticArmor.name || p.b.name === exoticArmor.name) ? 1 : 0);
      return near(y) - near(x);
    });
  const said = new Set<string>();
  for (const { a, b, k } of pairs) {
    if (lines.length >= 2) {
      break;
    }
    if (!said.has(k.key) && !(named && [a.name, b.name].includes(named.name))) {
      said.add(k.key);
      lines.push(`${a.name} and ${b.name} both work with ${k.label}.`);
    }
  }

  const small = weapons.filter((w) => w.slot !== 'power');
  const primary = small.find((w) => w.ammo === 'primary');
  const special = small.find((w) => w.ammo === 'special');
  if (primary && special) {
    const [p, s] = [reachOf(primary), reachOf(special)];
    lines.push(
      p === s
        ? `${primary.name} is your main gun and ${special.name} finishes fights, both ${reachText[p]}.`
        : `${primary.name} fights ${reachText[p]} and ${special.name} covers you ${reachText[s]}.`,
    );
  }
  const set = activeSets(picks.armor).at(-1);
  if (set && lines.length < 4) {
    lines.push(`${set.pieces} pieces of ${set.set} turn on ${set.name}.`);
  }
  if (lines.length < 2) {
    const total = Object.values(picks.armor).reduce((s, a) => addStats(s, a.stats), noStats());
    const big = statNames.toSorted((a, b) => total[b] - total[a])[0];
    if (total[big]) {
      lines.push(`The armor you own adds the most to ${statLabel[big]}.`);
    }
  }
  return lines.slice(0, 4);
}
