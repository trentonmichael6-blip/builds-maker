import { getFile, howShards } from 'app/sign-in/lite-defs';
import { HowTo } from 'app/wishlist-tab/sources';

/** scripts/lite-guns.mjs makes these files and describes every field. */
export interface GunPerk {
  h: number;
  name: string;
  icon?: string;
  desc?: string;
}
export interface Picks {
  /** How many write-ups there are */
  n: number;
  /** Perk names and how many write-ups name both, most first */
  pairs: [string, string, number][];
  perks: Record<string, number>;
}
export interface Gun {
  slug: string;
  name: string;
  main: number;
  type: string;
  tier: number;
  slot: number;
  element?: string;
  ammo?: number;
  icon: string;
  shot?: string;
  flavor?: string;
  hashes: number[];
  stats: [string, number][];
  frame?: { name: string; desc?: string };
  columns: { type: string; perks: GunPerk[] }[];
  pve?: Picks;
  pvp?: Picks;
}
export interface GunRow {
  slug: string;
  name: string;
  type: string;
  tier: number;
  slot: number;
  element: string;
  icon: string;
  picks: boolean;
  hash: number;
}

const SHARDS = 128;
type Row = [string, string, number, number, number, string, string, number, number];

let rows: Promise<GunRow[]> | undefined;
export function loadGuns() {
  rows ??= getFile<{ types: string[]; list: Row[] }>('guns').then(({ types, list }) =>
    list.map(([slug, name, type, tier, slot, element, icon, picks, hash]) => ({
      slug,
      name,
      type: types[type],
      tier,
      slot,
      element,
      icon,
      picks: Boolean(picks),
      hash,
    })),
  );
  rows.catch(() => (rows = undefined));
  return rows;
}

const loadVersion = async (hash: number) =>
  (await getFile<Record<number, Gun>>(`guns/${hash % SHARDS}`))[hash];

/** A gun by its page address or by any of its item hashes. Undefined when there is no such gun. */
export async function loadGun(id: string): Promise<Gun | undefined> {
  const hash = /^\d{6,}$/.test(id)
    ? Number(id)
    : (await loadGuns()).find((g) => g.slug === id)?.hash;
  if (hash === undefined) {
    return undefined;
  }
  const found = await loadVersion(hash);
  return found && found.main !== hash ? loadVersion(found.main) : found;
}

/** Where to get the newest version that has an answer. */
export async function whereToGet(gun: Gun): Promise<HowTo | undefined> {
  for (const h of gun.hashes.slice(0, 3)) {
    const how = (await getFile<Record<number, HowTo>>(`how/${h % howShards}`))[h];
    if (how) {
      return how;
    }
  }
  return undefined;
}

export const slotNames = ['Kinetic', 'Energy', 'Power'];
export const ammoNames: Record<number, string> = { 1: 'Primary', 2: 'Special', 3: 'Heavy' };
export const elementColors: Record<string, string> = {
  Kinetic: '#c4ccd3',
  Solar: '#f0631e',
  Arc: '#79d4ea',
  Void: '#a578d6',
  Stasis: '#4f86ee',
  Strand: '#36cf66',
};
