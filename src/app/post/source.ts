import { Loadout as ApiLoadout } from '@destinyitemmanager/dim-api-types';
import { shareLoadout } from 'app/community/share-loadout';
import { Mode, Rolls, SharedLoadout } from 'app/community/types';
import { D2ManifestDefinitions } from 'app/destiny2/d2-definitions';
import { DimItem } from 'app/inventory/item-types';
import { decodeShareUrl } from 'app/loadout/loadout-share/loadout-import';
import { convertDimApiLoadoutToLoadout } from 'app/loadout/loadout-type-converters';
import { Loadout } from 'app/loadout/loadout-types';
import { DestinyClass } from 'bungie-api-ts/destiny2';
import { rollsFrom } from './read-gear';

/** The gear a post is about, wherever it came from. Safe to save and share: no instance IDs. */
export interface Source {
  key: string;
  from: 'saved' | 'finder' | 'dim';
  name: string;
  notes: string;
  classType: DestinyClass;
  mode?: Mode;
  loadout: SharedLoadout;
  details: Rolls;
}

/** What a "Post this" button hands over when the loadout isn't saved. */
export interface PostState {
  post?: Loadout;
  mode?: Mode;
  /** Already turned into something to share, for putting new gear in an old post */
  source?: Source;
}

export function toSource(
  defs: D2ManifestDefinitions,
  loadout: Loadout,
  allItems: DimItem[],
  from: Source['from'],
  mode?: Mode,
): Source {
  const { loadout: shared, details } = shareLoadout(defs, loadout, allItems);
  if (!shared.equipped.length) {
    throw new Error('That loadout has no weapons, armor or subclass in it.');
  }
  return {
    key:
      from === 'saved'
        ? `saved:${loadout.id}`
        : `${from}:${shared.equipped.map((i) => i.hash).join('.')}`,
    from,
    name: loadout.name,
    notes: loadout.notes ?? '',
    classType: loadout.classType,
    mode,
    loadout: shared,
    details: { ...rollsFrom(defs, shared), ...details },
  };
}

/** Read a DIM link. Long links have the loadout in them. Short ones need our server. */
export async function readDimLink(link: string): Promise<Loadout> {
  const text = link.trim();
  let found;
  try {
    found = decodeShareUrl(text);
  } catch {}
  if (found?.tag === 'urlLoadout') {
    return found.loadout;
  }
  if (found?.tag !== 'dimGGShare') {
    throw new Error("That isn't a DIM loadout link. It should start with dim.gg.");
  }
  if (!$BUILDS_API_URL) {
    throw new Error('Short dim.gg links need the community server, which is off here.');
  }
  let response;
  try {
    response = await fetch(
      `${$BUILDS_API_URL}/dimlink?${new URLSearchParams({ url: `https://dim.gg/${found.shareId}` }).toString()}`,
    );
  } catch {
    throw new Error("Can't reach the community server. Check your connection and try again.");
  }
  const data = (await response.json().catch(() => ({}))) as Partial<ApiLoadout> & {
    error?: string;
  };
  if (!response.ok || !data.equipped) {
    throw new Error(data.error ?? "Couldn't read that link. Try again.");
  }
  return convertDimApiLoadoutToLoadout({
    id: globalThis.crypto.randomUUID(),
    clearSpace: false,
    unequipped: [],
    name: data.name ?? '',
    notes: data.notes,
    classType: data.classType ?? DestinyClass.Unknown,
    equipped: data.equipped,
    parameters: data.parameters,
  });
}
