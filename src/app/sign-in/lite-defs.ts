import { D2ManifestDefinitions, setItemConstants } from 'app/destiny2/d2-definitions';
import { useD2Definitions } from 'app/manifest/selectors';
import type { HowTo } from 'app/wishlist-tab/sources';
import {
  DestinyClass,
  DestinyIconDefinition,
  DestinyInventoryItemConstantsDefinition,
  DestinyInventoryItemDefinition,
  DestinyStatDefinition,
} from 'bungie-api-ts/destiny2';
import { useSyncExternalStore } from 'react';

/**
 * The small item database that scripts/lite-manifest.mjs publishes under /lite/. People who aren't
 * signed in get their names and pictures from it, a few small files at a time, so they don't have
 * to download the whole game database first. That script describes the format.
 */
interface LiteItem {
  name: string;
  desc?: string;
  type?: string;
  itemType?: number;
  tier?: number;
  bucket?: number;
  cls?: number;
  icon?: string;
  fg?: string;
  bg?: string;
  mark?: string;
  shot?: string;
  plug?: string;
  holo?: boolean;
  feat?: boolean;
}

/** What the public pages may use. The full database fits it too. */
export type PublicDefs = Pick<D2ManifestDefinitions, 'InventoryItem' | 'Icon' | 'Stat'> & {
  /** Only on the lite database: this item's file hasn't arrived yet */
  isLoading?: (hash: number) => boolean;
};

// scripts/lite-manifest.mjs has the same numbers
const shards = { cards: 16, items: 256, how: 64 };

export const howShards = shards.how;

const items: Record<number, DestinyInventoryItemDefinition> = {};
const icons: Record<number, DestinyIconDefinition> = {};
let stats: Record<number, DestinyStatDefinition> = {};
/** Which items/ files are in, since a card has no description */
const loadedItems = new Set<number>();
/** Items whose file has arrived, whether or not they were in it */
const looked = new Set<number>();

const table = <T>(rows: () => Record<number, T>) => ({
  get: (hash: number) => rows()[hash],
  getOptional: (hash: number) => rows()[hash] as T | undefined,
  getAll: rows,
});

const makeDefs = (): PublicDefs => ({
  InventoryItem: table(() => items),
  Icon: table(() => icons),
  Stat: table(() => stats),
  isLoading: (hash) => !items[hash] && !looked.has(hash),
});

let current = makeDefs();
/** What has loaded so far, for code outside of a component */
export const liteDefs = () => current;
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setTimeout> | undefined;

/** Files arrive in bursts, so redraw once per burst. */
function changed() {
  timer ??= setTimeout(() => {
    timer = undefined;
    current = makeDefs(); // a new object, so memos see the change
    for (const l of listeners) {
      l();
    }
  }, 30);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Item names and pictures, from the full database when it is there and the lite one until then. */
export function useItemDefs(): PublicDefs {
  const full = useD2Definitions();
  const lite = useSyncExternalStore(subscribe, liteDefs);
  return full ?? lite;
}

const files = new Map<string, Promise<unknown>>();

/** One of the published files, fetched once per visit. */
export function getFile<T>(name: string): Promise<T> {
  let file = files.get(name) as Promise<T> | undefined;
  if (!file) {
    file = (async () => {
      const r = await fetch(`${$PUBLIC_PATH}lite/${name}.json`);
      if (!r.ok) {
        throw new Error(`Couldn't load lite/${name} (${r.status})`);
      }
      return (await r.json()) as T;
    })();
    files.set(name, file);
    // Let the next page that needs it try again
    file.catch(() => files.delete(name));
  }
  return file;
}

/** Fill in just enough of Bungie's shape for the public pages. */
export function toDef(hash: number, i: LiteItem) {
  return {
    hash,
    displayProperties: {
      name: i.name,
      description: i.desc ?? '',
      icon: i.icon ?? '',
      hasIcon: Boolean(i.icon),
      iconHash: i.fg ? hash : 0,
    },
    itemType: i.itemType ?? 0,
    itemTypeDisplayName: i.type ?? '',
    classType: i.cls ?? DestinyClass.Unknown,
    inventory: { tierType: i.tier ?? 0, bucketTypeHash: i.bucket ?? 0 },
    screenshot: i.shot ?? '',
    isHolofoil: Boolean(i.holo),
    isFeaturedItem: Boolean(i.feat),
    ...(i.plug && { plug: { plugCategoryIdentifier: i.plug } }),
  } as DestinyInventoryItemDefinition;
}

async function loadIndex() {
  const index = await getFile<{
    constants: DestinyInventoryItemConstantsDefinition;
    stats: Record<number, { name: string; icon?: string }>;
  }>('index');
  if (!Object.keys(stats).length) {
    setItemConstants(index.constants);
    stats = Object.fromEntries(
      Object.entries(index.stats).map(([hash, s]) => [
        hash,
        { hash: Number(hash), displayProperties: s } as DestinyStatDefinition,
      ]),
    );
    changed();
  }
}

/**
 * Load the items a page shows. "cards" has weapons and exotics only, for lists of builds. Fails
 * when the lite database isn't published, so the caller can load the full one.
 */
export async function loadLite(kind: 'cards' | 'items', hashes: number[]) {
  const missing = hashes.filter(
    (h) => !loadedItems.has(h % shards.items) && !(kind === 'cards' && items[h]),
  );
  for (const h of missing) {
    // Cards leave most armor out, so an item can be looked up and still need its items/ file
    if (looked.delete(h)) {
      changed();
    }
  }
  await Promise.all([
    loadIndex(),
    ...[...new Set(missing.map((h) => h % shards[kind]))].map(async (n) => {
      const found = await getFile<Record<number, LiteItem>>(`${kind}/${n}`);
      for (const h of missing.filter((x) => x % shards[kind] === n)) {
        looked.add(h);
      }
      for (const [key, i] of Object.entries(found)) {
        const h = Number(key);
        items[h] = toDef(h, i);
        icons[h] = {
          foreground: i.fg ?? '',
          background: i.bg ?? '',
          secondaryBackground: i.mark ?? '',
        } as DestinyIconDefinition;
      }
      if (kind === 'items') {
        loadedItems.add(n);
      }
      changed();
    }),
  ]);
}

/** Where one weapon or armor piece drops. */
export async function loadHowTo(hash: number): Promise<HowTo | undefined> {
  return (await getFile<Record<number, HowTo>>(`how/${hash % shards.how}`))[hash];
}
