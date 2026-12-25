import { ANY_SET_BONUS } from 'app/loadout-builder/types';

export const STAT_CAP = 200;

export interface PickerSettings {
  targets: { [statHash: string]: number };
  /** Set bonuses to include, like two pieces of one set and two of another */
  sets: { hash: number; count: number }[];
  maxMods: number;
  masterwork: boolean;
  vault: boolean;
  tuning: boolean;
  fragments: boolean;
}

export const defaultSettings: PickerSettings = {
  targets: {},
  sets: [],
  maxMods: 5,
  masterwork: true,
  vault: true,
  tuning: true,
  fragments: true,
};

/** Stats with the highest targets come first, since ties are settled in this order. */
export function statPriority<T extends number>(stats: T[], targets: PickerSettings['targets']) {
  return stats.toSorted((a, b) => (targets[b] ?? 0) - (targets[a] ?? 0));
}

/** The set bonus choices as piece counts. Ignores unfinished rows. */
export function setCounts(sets: PickerSettings['sets']) {
  const out: { [hash: number]: number } = {};
  for (const s of sets) {
    if (s.hash && s.hash !== ANY_SET_BONUS) {
      out[s.hash] = Math.max(out[s.hash] ?? 0, s.count);
    }
  }
  return out;
}

/** Add up a finished set: armor, then stat and tuning mods, then fragments. */
export function addUp(
  stats: number[],
  armor: { [stat: number]: number }[],
  mods: { [stat: number]: number }[],
  extra: { [stat: number]: number },
) {
  const raw = stats.map((h) =>
    [...armor, ...mods, extra].reduce((sum, part) => sum + (part[h] ?? 0), 0),
  );
  const shown = raw.map((v) => Math.min(STAT_CAP, Math.max(0, v)));
  return {
    stats: shown,
    total: shown.reduce((a, b) => a + b, 0),
    /** Points past the cap that do nothing */
    waste: raw.reduce((w, v) => w + Math.max(0, v - STAT_CAP), 0),
  };
}

/** Names with counts, most used first. */
export function countUp(names: string[]) {
  return [...Map.groupBy(names, (n) => n)]
    .map(([name, list]) => ({ name, count: list.length }))
    .sort((a, b) => b.count - a.count);
}
