import { DestinyAccount } from 'app/accounts/destiny-account';
import { Build, SharedLoadout } from 'app/community/types';
import { getDefinitions } from 'app/destiny2/d2-definitions';
import { useLoadStores } from 'app/inventory/store/hooks';
import { useD2Definitions } from 'app/manifest/selectors';
import { useThunkDispatch } from 'app/store/thunk-dispatch';
import { warnLog } from 'app/utils/log';
import { useEffect } from 'react';
import { PublicDefs, loadLite, useItemDefs } from './lite-defs';

/** Every item, perk and mod a build shows. */
export function itemsIn(build: Build): number[] {
  const inLoadout = (l?: SharedLoadout) =>
    l
      ? [
          ...l.equipped.flatMap((i) => [i.hash, ...Object.values(i.socketOverrides ?? {})]),
          ...l.mods,
        ]
      : [];
  const perks = [build.details, build.wishlistDetails].flatMap((rolls) =>
    Object.values(rolls ?? {}).flatMap((r) => r.perks ?? []),
  );
  return [...new Set([...inLoadout(build.loadout), ...inLoadout(build.wishlist), ...perks])];
}

/** The weapons and armor that a list of builds shows. */
export const gearIn = (builds: Build[]) => [
  ...new Set(builds.flatMap((b) => b.loadout.equipped.map((i) => i.hash))),
];

/**
 * For pages that work signed in or out. Signed in, it loads the person's gear, and returns nothing
 * until that is done. Signed out, it returns right away and names and pictures fill in as the small
 * item files arrive. If those aren't there, it loads the full database.
 */
export function usePageReady(
  account: DestinyAccount | undefined,
  kind: 'cards' | 'items',
  hashes: number[],
): PublicDefs | undefined {
  const dispatch = useThunkDispatch();
  const loaded = useLoadStores(account);
  const full = useD2Definitions();
  const defs = useItemDefs();
  const useLite = !account && !full;
  const key = useLite ? hashes.join() : '';
  useEffect(() => {
    if (key) {
      loadLite(kind, key.split(',').map(Number)).catch((e) => {
        warnLog('lite', 'Loading the full item database instead', e);
        // The words are on screen already, so a failure here only costs pictures
        dispatch(getDefinitions()).catch(() => undefined);
      });
    }
  }, [dispatch, kind, key]);
  return account ? (loaded ? full : undefined) : defs;
}
