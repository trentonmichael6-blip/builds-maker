import { DestinyAccount } from 'app/accounts/destiny-account';
import { act, read } from 'app/community/client';
import { BuildStats } from 'app/community/types';
import { loadMatches } from 'app/matches/api';
import { MatchLog } from 'app/matches/match-stats';
import { writeLocalSetting } from 'app/utils/local-setting';
import { DestinyClass } from 'bungie-api-ts/destiny2';
import { ResultsState, candidates, cleanResults, noResults, prune } from './stats';

/** The server asks Bungie.net about each one, so it only takes a few at a time */
const batchSize = 5;
export const resultsKey = 'bm-results';

export interface Recent {
  kind: 'pvp' | 'pve' | 'gambit';
  win: boolean;
  k: number;
  d: number;
  a: number;
  at: number;
}
export interface BuildResults {
  total: BuildStats;
  author: BuildStats;
  versions: (BuildStats & { version: string })[];
  /** Newest first */
  recent: Recent[];
  /** How many of them are yours */
  mine: number;
}

let shared: { id: string; at: number; data: Promise<BuildResults> } | undefined;
const forgetShared = () => {
  shared = undefined;
};
/** Two parts of a build's page show these, so asking twice in a row is one request. */
export function getResults(id: string) {
  if (shared?.id !== id || Date.now() - shared.at > 5000) {
    const mine = {
      id,
      at: Date.now(),
      data: read<BuildResults>(`/results/${encodeURIComponent(id)}`),
    };
    mine.data.catch(() => shared === mine && forgetShared());
    shared = mine;
  }
  return shared.data;
}
export const removeResults = (id: string) => act('DELETE', `/results/${id}`).finally(forgetShared);

/** Read it fresh every time, since a build can be taken off while matches are being checked. */
export function readResults(): ResultsState {
  try {
    return cleanResults(JSON.parse(localStorage.getItem(resultsKey) ?? 'null'));
  } catch {
    return noResults;
  }
}
export const changeResults = (change: (s: ResultsState) => ResultsState) =>
  writeLocalSetting(resultsKey, change(readResults()));

let running = false;

/** Check recent matches against the builds that are turned on, or just one of them. */
export async function addMatches(
  account: DestinyAccount,
  characters: readonly { id: string; classType: DestinyClass }[],
  log: MatchLog,
  only?: string,
  onProgress?: (done: number, of: number) => void,
): Promise<{ added: number; later: number } | undefined> {
  if (running) {
    return undefined;
  }
  running = true;
  try {
    const lists = await Promise.all(
      characters.map(async (c) =>
        (await loadMatches(account, [c.id], 'all')).map((m) => ({ ...m, classType: c.classType })),
      ),
    );
    const matches = lists.flat().sort((a, b) => b.time - a.time);
    const known = new Set(matches.map((m) => m.id));
    changeResults((s) => prune(s, known));
    let added = 0;
    let later = 0;
    for (const build of readResults().builds.filter((b) => !only || b.id === only)) {
      const ids = candidates(build, matches, readResults(), log);
      for (let i = 0; i < ids.length; i += batchSize) {
        onProgress?.(i, ids.length);
        if (!readResults().builds.some((b) => b.id === build.id)) {
          break; // taken off in the meantime
        }
        let results;
        try {
          ({ results } = await act<{ results: { [matchId: string]: string } }>(
            'POST',
            `/results/${build.id}`,
            { matches: ids.slice(i, i + batchSize) },
          ));
        } catch (e) {
          if ((e as { status?: number }).status !== 404) {
            throw e;
          }
          // The build was deleted
          changeResults((s) => ({ ...s, builds: s.builds.filter((b) => b.id !== build.id) }));
          break;
        }
        const answered = Object.entries(results).filter(([, r]) => r !== 'later');
        const good = answered.filter(([, r]) => r === 'counted');
        added += good.length;
        later += Object.keys(results).length - answered.length;
        // Saved after every batch, so closing the page loses nothing
        changeResults((s) => ({
          ...s,
          seen: {
            ...s.seen,
            [build.id]: [...(s.seen[build.id] ?? []), ...answered.map(([id]) => id)],
          },
          counted: { ...s.counted, ...Object.fromEntries(good.map(([id]) => [id, build.id])) },
        }));
      }
    }
    return { added, later };
  } finally {
    forgetShared();
    running = false;
    if (!only) {
      changeResults((s) => ({ ...s, last: Date.now() }));
    }
  }
}
