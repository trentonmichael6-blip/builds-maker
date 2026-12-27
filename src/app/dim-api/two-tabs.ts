import { deepEqual } from 'fast-equals';
import type { ProfileIndexedDBState } from './basic-actions';

interface Things { [key: string]: unknown }
type Profile = ProfileIndexedDBState['profiles'][string];

/** Take what another tab saved, except the entries this tab changed since they last agreed. */
function mergeThings<T extends object>(base: T | undefined, mine: T | undefined, theirs?: T): T {
  const [b, m, t] = [base ?? {}, mine ?? {}, theirs ?? {}] as Things[];
  const out: Things = { ...t };
  for (const key of new Set([...Object.keys(b), ...Object.keys(m)])) {
    if (!deepEqual(m[key], b[key])) {
      if (m[key] === undefined) {
        delete out[key];
      } else {
        out[key] = m[key];
      }
    }
  }
  return out as T;
}

/**
 * Every tab saves loadouts, tags and settings as one lump, so without this the last tab to save would
 * throw away what the others did. `base` is what this tab last read or saved.
 */
export function mergeSaved(
  base: ProfileIndexedDBState | undefined,
  mine: ProfileIndexedDBState,
  theirs: ProfileIndexedDBState,
): ProfileIndexedDBState {
  const out = mergeThings(base, mine, theirs);
  const profiles: ProfileIndexedDBState['profiles'] = {};
  for (const key of new Set([
    ...Object.keys(mine.profiles),
    ...Object.keys(theirs.profiles ?? {}),
  ])) {
    const [b, m, t]: (Profile | undefined)[] = [
      base?.profiles?.[key],
      mine.profiles[key],
      theirs.profiles?.[key],
    ];
    profiles[key] = {
      ...mergeThings(b, m, t),
      loadouts: mergeThings(b?.loadouts, m?.loadouts, t?.loadouts),
      tags: mergeThings(b?.tags, m?.tags, t?.tags),
    };
  }
  return {
    ...out,
    profiles,
    settings: mergeThings(base?.settings, mine.settings, theirs.settings),
    itemHashTags: mergeThings(base?.itemHashTags, mine.itemHashTags, theirs.itemHashTags),
    searches: mergeThings(base?.searches, mine.searches, theirs.searches),
  };
}
