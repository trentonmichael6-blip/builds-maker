import { DimItem } from 'app/inventory/item-types';
import { DestinyCollectibleState } from 'bungie-api-ts/destiny2';
import type { D2Vendor } from './d2-vendors';
import type { VendorItem } from './vendor-item';

/** Why a vendor is worth a visit: names of what they sell, best reason first */
export interface ForYou {
  wanted: string[];
  rolls: string[];
  missing: string[];
}

/**
 * What this vendor has for one person: things on their wishlist, guns with a good roll, and guns
 * and exotics they never had. Legendary armor they never had is on the vendor's own list, but it doesn't
 * count here, and neither do shaders and bounties, or every vendor would be worth a visit.
 */
export function forYou(
  vendor: D2Vendor,
  isWanted: (item: DimItem) => boolean,
  isGoodRoll: (item: DimItem) => boolean,
  /** The menus behind a vendor's tiles, like Xûr's gear offers */
  behindTiles: { [vendorHash: number]: D2Vendor } = {},
): ForYou {
  const found: ForYou = { wanted: [], rolls: [], missing: [] };
  for (const { item, inReach, collectibleState, owned } of allItems(vendor, behindTiles)) {
    if (!item || !inReach || owned || !(item.bucket.inWeapons || item.bucket.inArmor)) {
      continue;
    }
    const list = isWanted(item)
      ? found.wanted
      : isGoodRoll(item)
        ? found.rolls
        : (item.isExotic || item.bucket.inWeapons) &&
            collectibleState !== undefined &&
            collectibleState & DestinyCollectibleState.NotAcquired
          ? found.missing
          : undefined;
    if (list && !list.includes(item.name)) {
      list.push(item.name);
    }
  }
  return found;
}

export const isUseful = (f: ForYou) => f.wanted.length + f.rolls.length + f.missing.length > 0;
/** Higher goes first */
export const worth = (f: ForYou) =>
  (f.wanted.length ? 1000 : 0) + (f.rolls.length ? 100 : 0) + Math.min(99, f.missing.length);

function allItems(
  vendor: D2Vendor,
  behindTiles: { [vendorHash: number]: D2Vendor },
  seen = new Set<D2Vendor>(),
): VendorItem[] {
  if (seen.has(vendor)) {
    return [];
  }
  seen.add(vendor);
  return vendor.items.flatMap((i) => {
    const next = i.previewVendorHash === undefined ? undefined : behindTiles[i.previewVendorHash];
    return next ? [i, ...allItems(next, behindTiles, seen)] : [i];
  });
}

const some = (names: string[]) =>
  names.length > 3
    ? `${names.slice(0, 3).join(', ')} and ${names.length - 3} more`
    : names.join(', ');
/** One line that says why. */
export const reasons = (f: ForYou) =>
  [
    f.wanted.length && `On your wishlist: ${some(f.wanted)}.`,
    f.rolls.length && `Good roll: ${some(f.rolls)}.`,
    f.missing.length && `You don't have: ${some(f.missing)}.`,
  ]
    .filter(Boolean)
    .join(' ');
