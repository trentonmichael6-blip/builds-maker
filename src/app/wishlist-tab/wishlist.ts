import { Roll } from 'app/community/types';
import { DimItem } from 'app/inventory/item-types';
import { useLocalSetting } from 'app/utils/local-setting';

export interface WishlistEntry extends Roll {
  hash: number;
  added: number;
  /** The build this came from */
  from?: { id: string; title: string };
  /** Marked as done by hand */
  got?: boolean;
}

const none: WishlistEntry[] = [];
export const useWishlist = () => useLocalSetting<WishlistEntry[]>('bm-wishlist', none);

const plain = (name: string) => name.replace(/^Enhanced /, '').toLowerCase();

/** Does this copy have the wanted perks (enhanced or not) and at least the wanted stats? */
export function matchesRoll(item: DimItem, roll: Roll, perkName: (hash: number) => string) {
  if (roll.perks?.length) {
    const has = new Set(
      (item.sockets?.allSockets ?? []).flatMap((s) =>
        s.plugOptions.map((p) => plain(p.plugDef.displayProperties.name)),
      ),
    );
    if (!roll.perks.every((p) => has.has(plain(perkName(p))))) {
      return false;
    }
  }
  return Object.entries(roll.stats ?? {}).every(
    ([hash, value]) => (item.stats?.find((s) => String(s.statHash) === hash)?.base ?? 0) >= value,
  );
}

export type OwnState = 'none' | 'other-roll' | 'have';

export function ownState(
  hash: number,
  roll: Roll,
  allItems: DimItem[],
  perkName: (hash: number) => string,
): OwnState {
  const copies = allItems.filter((i) => i.hash === hash);
  return copies.some((i) => matchesRoll(i, roll, perkName))
    ? 'have'
    : copies.length
      ? 'other-roll'
      : 'none';
}

/** Add entries, updating any that are already there instead of listing an item twice. */
export function mergeWishlist(list: readonly WishlistEntry[], add: readonly WishlistEntry[]) {
  const byHash = new Map(list.map((e) => [e.hash, e]));
  for (const e of add) {
    byHash.set(e.hash, { ...e, added: byHash.get(e.hash)?.added ?? e.added });
  }
  return [...byHash.values()];
}
