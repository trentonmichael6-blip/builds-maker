import { Build } from 'app/community/types';
import { Change, Saved, readSaved } from 'app/versions/changes';

/** Where a remix came from. The server writes it when the remix is posted, and nobody can change it. */
export interface RemixOf {
  id: string;
  title: string;
  version: string;
  author: { id: string; name: string };
  /** The original's gear on the day it was remixed, as text */
  was?: string;
}
export interface Remixes {
  /** How many there are. `top` has the first few. */
  n: number;
  top: { id: string; title: string; version: string; up: number; author: RemixOf['author'] }[];
}

/** Someone else's build as a draft of yours. Nothing is posted until they press Post. */
export function remixDraft(b: Build, me: Build['author'], now = Date.now()): Build {
  const { title, version, mode, classType, tags, summary, howTo, why, strengths, weaknesses } = b;
  return {
    id: `draft-${now}`,
    draft: true,
    title: `${title.slice(0, 54).trim()} Remix`,
    version: '1.0',
    mode,
    classType,
    tags,
    summary,
    howTo,
    why,
    strengths,
    weaknesses,
    swaps: b.swaps,
    loadout: b.loadout,
    details: b.details,
    wishlist: b.wishlist,
    wishlistDetails: b.wishlistDetails,
    gear: b.gear,
    preview: b.preview,
    // These are still the other person's words, so they get read before posting
    auto: ['howTo'],
    author: me,
    created: now,
    updated: now,
    up: 0,
    down: 0,
    fun: 0,
    comments: 0,
    myVote: 0,
    myFun: false,
    remix: {
      id: b.id,
      title,
      version,
      author: { id: b.author.id, name: b.author.name },
      was: JSON.stringify({ loadout: b.loadout, details: b.details }),
    },
  };
}

/** The original's gear, with what it doesn't say taken from the remix so that never shows as a change. */
export function originalOf(remix: RemixOf, is: Saved): Saved | undefined {
  const was = readSaved(remix.was);
  return (
    was && {
      ...was,
      title: is.title,
      mode: is.mode,
      classType: is.classType,
      wishlist: is.wishlist,
      wishlistDetails: is.wishlistDetails,
    }
  );
}

/** Armor stats alone only mean they have other armor pieces, so they don't make it a new build. */
export const realChanges = (changes: Change[]) => changes.filter((c) => c.label !== 'Armor stats');
