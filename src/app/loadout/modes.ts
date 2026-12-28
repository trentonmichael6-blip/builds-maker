import { Build, Mode } from 'app/community/types';
import { Loadout } from './loadout-types';

/** Which halves of My Loadouts a loadout shows up in. */
export type LoadoutMode = 'PvP' | 'PvE';
export const loadoutModes: readonly LoadoutMode[] = ['PvP', 'PvE'];

/** Notes can't be longer than this, here or in DIM. */
const longestNotes = 2048;

/** Shows as "Made for me" in the filters. */
export const madeTag = '#Made_for_me';

// The end of a hashtag, so that #PvPvE isn't read as #PvP. See note-hashtags.ts.
const ends = String.raw`(?![\p{L}\p{N}\p{Private_Use}\p{Other_Symbol}_:-])`;
const tagged = (tag: string) => new RegExp(String.raw`(^|[\s,])${tag}${ends}( ?)`, 'giu');

const has = (notes: string | undefined, tag: string) => tagged(tag).test(notes ?? '');

/** The modes in the notes. The choice lives there so it goes wherever the loadout goes, DIM too. */
export const modesInNotes = (notes: string | undefined) =>
  loadoutModes.filter((m) => has(notes, `#${m}`));

export const isMade = (loadout: Loadout) => has(loadout.notes, madeTag);

/** The same notes with only these modes in them. Undefined when there is no room left for the tag. */
export function withModes(notes: string | undefined, modes: readonly LoadoutMode[]) {
  let next = notes ?? '';
  for (const m of loadoutModes) {
    // More than once, because two in a row share the space between them
    while (!modes.includes(m) && has(next, `#${m}`)) {
      next = next.replaceAll(tagged(`#${m}`), '$1');
    }
  }
  const missing = loadoutModes
    .filter((m) => modes.includes(m) && !has(next, `#${m}`))
    .map((m) => `#${m}`);
  if (missing.length) {
    next = [next.trimEnd(), ...missing].filter(Boolean).join(' ');
  } else if (next !== notes) {
    next = next.trimEnd();
  }
  return next.length > longestNotes ? undefined : next;
}

/** Gambit is a bit of both, so a Gambit build doesn't say which one it is. */
const byPostMode: Record<Mode, readonly LoadoutMode[]> = {
  PvP: ['PvP'],
  PvE: ['PvE'],
  Raid: ['PvE'],
  Dungeon: ['PvE'],
  Gambit: [],
  Any: ['PvP', 'PvE'],
};
export const modesOfPost = (mode: Mode) => byPostMode[mode];

/** The modes of posted builds with exactly this gear. */
export function modesFromPosts(loadout: Loadout, posts: readonly Build[]): readonly LoadoutMode[] {
  const gear = new Set(loadout.items.filter((i) => i.equip).map((i) => i.hash));
  const found = posts
    .filter(
      ({ classType, loadout: posted }) =>
        classType === loadout.classType &&
        posted.equipped.length > 2 &&
        posted.equipped.every((i) => gear.has(i.hash)),
    )
    .flatMap((b) => modesOfPost(b.mode));
  return loadoutModes.filter((m) => found.includes(m));
}

/** The tags decide. Without one, a posted build with the same gear does. Never a guess. */
export function modesOf(loadout: Loadout, posts: readonly Build[]) {
  const tags = modesInNotes(loadout.notes);
  return tags.length ? tags : modesFromPosts(loadout, posts);
}

const wishlist = /\bwish ?list\b/i;
const version = /\s*\bv?(\d+(?:\.\d+)*)$/i;

/** "Daybreak 4.2" and "Daybreak Wishlist" are both "daybreak". */
function familyOf(name: string) {
  const plain = name
    .replace(wishlist, ' ')
    .replaceAll(/[()[\]]/g, ' ')
    .replaceAll(/\s+/g, ' ')
    .trim();
  const number = version.exec(plain)?.[1] ?? '';
  return {
    base: plain
      .replace(version, '')
      .replace(/[\s:-]+$/, '')
      .toLowerCase(),
    number: number.split('.').map(Number),
  };
}

function newer(a: number[], b: number[]) {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const d = (a[i] ?? 0) - (b[i] ?? 0);
    if (d) {
      return d > 0;
    }
  }
  return false;
}

export interface LoadoutGroup {
  main: Loadout;
  /** Versions to grind for, shown under the one that works today */
  wishlists: Loadout[];
}

/** Put each Wishlist version under the newest usable version of the same build. Keeps the order. */
export function groupWishlists(loadouts: readonly Loadout[]): LoadoutGroup[] {
  const newest = new Map<string, { group: LoadoutGroup; number: number[] }>();
  const keyOf = (l: Loadout) => {
    const { base, number } = familyOf(l.name);
    return { key: base && `${l.classType} ${base}`, number };
  };
  const groups = new Map<Loadout, LoadoutGroup>();
  for (const main of loadouts) {
    if (!wishlist.test(main.name)) {
      const group = { main, wishlists: [] };
      groups.set(main, group);
      const { key, number } = keyOf(main);
      const best = newest.get(key);
      if (!best || newer(number, best.number)) {
        newest.set(key, { group, number });
      }
    }
  }
  for (const l of loadouts) {
    if (wishlist.test(l.name)) {
      const family = newest.get(keyOf(l).key);
      if (family) {
        family.group.wishlists.push(l);
      } else {
        groups.set(l, { main: l, wishlists: [] });
      }
    }
  }
  return loadouts.flatMap((l) => groups.get(l) ?? []);
}
