import { TagValue } from 'app/inventory/dim-item-info';
import { DimItem } from 'app/inventory/item-types';
import { armorStats } from 'app/search/d2-known-values';
import { getArmor3TuningStat, getSpecialtySocketMetadata, isArtifice } from 'app/utils/item-utils';
import { getArmor3TuningSocket, getExtraIntrinsicPerkHashes } from 'app/utils/socket-utils';
import { Piece } from './compare';

/** Armor we can compare: real stats and a class. */
export const isComparable = (item: DimItem) =>
  item.bucket.inArmor &&
  item.instanced &&
  Boolean(item.energy) &&
  armorStats.every((h) => item.stats?.some((s) => s.statHash === h));

export function toPiece(item: DimItem): Piece {
  const stat = (hash: number) => item.stats?.find((s) => s.statHash === hash);
  return {
    id: item.id,
    slot: item.bucket.hash,
    classType: item.classType,
    setHash: item.setBonus?.hash,
    exotic: item.isExotic ? item.hash : undefined,
    stats: armorStats.map((h) => stat(h)?.baseMasterworked ?? stat(h)?.base ?? 0),
    tuning: getArmor3TuningSocket(item) ? (getArmor3TuningStat(item) ?? 'any') : undefined,
    artifice: isArtifice(item),
    modSlot: getSpecialtySocketMetadata(item)?.slotTag,
    perks: getExtraIntrinsicPerkHashes(item),
    tier: item.tier,
    power: item.power,
  };
}

/** Why a piece must never be suggested for deleting, or undefined if it may be. */
export function whyProtected(item: DimItem, tag: TagValue | undefined, inLoadout: boolean) {
  return item.equipped
    ? 'You have it on'
    : inLoadout
      ? 'It is in a loadout'
      : tag === 'favorite' || tag === 'keep' || tag === 'archive'
        ? 'You tagged it to keep'
        : item.locked
          ? 'You locked it'
          : undefined;
}
