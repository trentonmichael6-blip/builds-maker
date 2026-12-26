import { Build, BuildStats } from 'app/community/types';
import { Saved, readSaved } from './changes';

export interface SavedVersion {
  /** What to ask for when removing it. Not always the same as the version. */
  id: string;
  version: string;
  note: string;
  /** When it began */
  created: number;
  body?: string;
  /** Another version had the same name after this one */
  earlier?: boolean;
}
export type VersionStats = BuildStats & { version: string; latest?: number };

/** One line in the history. */
export interface Entry {
  key: string;
  version: string;
  note: string;
  at?: number;
  current?: boolean;
  earlier?: boolean;
  /** Missing when only its matches are known */
  saved?: Saved;
  stats?: VersionStats;
  /** For removing it */
  id?: string;
}

/** Every version, newest first: the ones that were saved, and ones that only have matches. */
export function historyOf(build: Build, saved: SavedVersion[], results: VersionStats[]): Entry[] {
  const left = new Map(results.map((r) => [r.version, r]));
  const list = saved.map((v, i): Entry => {
    const current = i === 0;
    // Matches only know the name, so they go with the newest version that had it
    const stats = v.earlier ? undefined : left.get(v.version);
    if (stats) {
      left.delete(v.version);
    }
    return {
      key: v.id,
      version: v.version,
      note: v.note,
      at: v.created,
      stats,
      ...(current
        ? { current, saved: build }
        : { earlier: v.earlier, saved: readSaved(v.body), id: v.id }),
    };
  });
  const rest = [...left.values()].map((stats): Entry => ({
    key: `matches ${stats.version}`,
    version: stats.version,
    note: '',
    at: stats.latest,
    stats,
  }));
  const [now, ...older] = list;
  return now ? [now, ...[...older, ...rest].sort((a, b) => (b.at ?? 0) - (a.at ?? 0))] : [];
}
