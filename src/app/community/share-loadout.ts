import { D2ManifestDefinitions } from 'app/destiny2/d2-definitions';
import { DimItem } from 'app/inventory/item-types';
import {
  convertDimApiLoadoutToLoadout,
  convertDimLoadoutToApiLoadout,
} from 'app/loadout/loadout-type-converters';
import { Loadout } from 'app/loadout/loadout-types';
import { modesInNotes, modesOfPost, withModes } from 'app/loadout/modes';
import { PublicDefs } from 'app/sign-in/lite-defs';
import { isKillTrackerSocket } from 'app/utils/item-utils';
import { getSocketsByIndexes, getWeaponSockets } from 'app/utils/socket-utils';
import { TierType } from 'bungie-api-ts/destiny2';
import { BucketHashes } from 'data/d2/generated-enums';
import { Build, Rolls, SharedLoadout } from './types';

export const weaponBuckets: number[] = [
  BucketHashes.KineticWeapons,
  BucketHashes.EnergyWeapons,
  BucketHashes.PowerWeapons,
];
export const armorBuckets: number[] = [
  BucketHashes.Helmet,
  BucketHashes.Gauntlets,
  BucketHashes.ChestArmor,
  BucketHashes.LegArmor,
  BucketHashes.ClassArmor,
];
const buildBuckets = [...weaponBuckets, ...armorBuckets, BucketHashes.Subclass as number];

export function bucketOf(defs: PublicDefs, hash: number) {
  return defs.InventoryItem.getOptional(hash)?.inventory?.bucketTypeHash ?? 0;
}

/**
 * The weapons and exotic armor in a build, in slot order. While they load, it's empty spots, so
 * the page doesn't jump when the pictures arrive.
 */
export function cardItems(defs: PublicDefs, build: Build) {
  const { equipped } = build.loadout;
  if (equipped.some((i) => defs.isLoading?.(i.hash))) {
    return [undefined, undefined, undefined, undefined];
  }
  return [...weaponBuckets, ...armorBuckets]
    .map((bucket) => equipped.find((i) => bucketOf(defs, i.hash) === bucket))
    .filter((i) => i !== undefined)
    .map((i) => defs.InventoryItem.get(i.hash))
    .filter((d) => d.itemType === 3 || d.inventory?.tierType === TierType.Exotic);
}

/** Turn someone's own loadout into one that is safe and useful to share. */
export function shareLoadout(
  defs: D2ManifestDefinitions,
  loadout: Loadout,
  allItems: DimItem[],
): { loadout: SharedLoadout; details: Rolls } {
  const api = convertDimLoadoutToApiLoadout(loadout);
  const details: Rolls = {};
  const equipped: SharedLoadout['equipped'] = [];
  for (const i of api.equipped) {
    const bucket = bucketOf(defs, i.hash);
    if (!buildBuckets.includes(bucket)) {
      continue; // skip ghosts, ships and so on
    }
    equipped.push({
      hash: i.hash,
      ...(i.socketOverrides && { socketOverrides: i.socketOverrides }),
    });
    const mine = allItems.find((x) => x.id === i.id);
    if (weaponBuckets.includes(bucket)) {
      const category = mine && getWeaponSockets(mine, {})?.perks;
      const perks = (category ? getSocketsByIndexes(mine.sockets!, category.socketIndexes) : [])
        .filter((x) => !isKillTrackerSocket(x))
        .map((x) => i.socketOverrides?.[x.socketIndex] ?? x.plugged?.plugDef.hash)
        .filter((h) => h !== undefined);
      if (perks.length) {
        details[i.hash] = { perks: perks.slice(0, 6) };
      }
    } else if (armorBuckets.includes(bucket) && mine?.stats) {
      const stats = Object.fromEntries(
        mine.stats.filter((s) => s.statHash > 0 && s.base >= 10).map((s) => [s.statHash, s.base]),
      );
      details[i.hash] = { stats };
    }
  }
  return {
    loadout: {
      equipped,
      mods: api.parameters?.mods ?? [],
      exoticArmorHash: api.parameters?.exoticArmorHash,
    },
    details,
  };
}

/** Turn a shared build back into a loadout the loadout editor can match to your own gear. */
export function toLoadout(build: Build, shared: SharedLoadout, name: string): Loadout {
  return convertDimApiLoadoutToLoadout({
    id: globalThis.crypto.randomUUID(),
    name,
    // Already say what it is for, so saving it doesn't ask again
    notes:
      withModes(build.summary, [...modesInNotes(build.summary), ...modesOfPost(build.mode)]) ??
      build.summary,
    classType: build.classType,
    clearSpace: false,
    equipped: shared.equipped,
    unequipped: [],
    parameters: { mods: shared.mods, exoticArmorHash: shared.exoticArmorHash },
  });
}

/** What a link preview needs: item names, and one of Bungie's own pictures of a weapon. */
export function previewOf(defs: D2ManifestDefinitions, shared: SharedLoadout) {
  const def = (bucket: number) =>
    defs.InventoryItem.getOptional(
      shared.equipped.find((i) => bucketOf(defs, i.hash) === bucket)?.hash ?? 0,
    );
  const items = [...weaponBuckets, ...armorBuckets].map(def).filter((d) => d !== undefined);
  return {
    gear: items.map((d) => d.displayProperties.name),
    preview: items.find((d) => d.itemType === 3 && d.screenshot)?.screenshot,
  };
}
