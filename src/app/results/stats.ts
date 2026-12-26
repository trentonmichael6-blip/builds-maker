import { Build, BuildStats, Mode } from 'app/community/types';
import { Match, MatchLog, buildFor } from 'app/matches/match-stats';
import { DestinyClass } from 'bungie-api-ts/destiny2';

/** A build this browser adds matches to. */
export interface Joined {
  id: string;
  mode: Mode;
  classType: DestinyClass;
}

export interface ResultsState {
  /** Newest first */
  builds: Joined[];
  /** Build ID -> matches that got an answer. Nothing to ask twice. */
  seen: { [buildId: string]: string[] };
  /** Match ID -> the build it counted for */
  counted: { [matchId: string]: string };
  /** When matches were last checked */
  last: number;
}
export const noResults: ResultsState = { builds: [], seen: {}, counted: {}, last: 0 };

/** What was saved in the browser, or an empty one when it can't be read. */
export function cleanResults(saved: unknown): ResultsState {
  const s = saved as Partial<ResultsState> | null | undefined;
  if (!s || !Array.isArray(s.builds)) {
    return noResults;
  }
  const ok = s.seen && typeof s.seen === 'object' && s.counted && typeof s.counted === 'object';
  return ok ? (s as ResultsState) : { ...noResults, builds: s.builds };
}

/** Matches worth asking the server about. It checks all of this again. */
export function candidates(
  build: Joined,
  matches: readonly (Match & { classType: DestinyClass })[],
  state: ResultsState,
  log: MatchLog,
): string[] {
  const seen = new Set(state.seen[build.id]);
  const joined = new Set(state.builds.map((b) => b.id));
  return matches
    .filter((m) => {
      if (seen.has(m.id) || state.counted[m.id] || !m.k) {
        return false;
      }
      const versus = m.won !== undefined;
      const rightMode =
        build.mode === 'Any' ||
        (build.mode === 'PvP' ? m.pvp : build.mode === 'Gambit' ? versus && !m.pvp : !versus);
      const rightClass =
        build.classType === DestinyClass.Unknown || m.classType === build.classType;
      if (!rightMode || !rightClass) {
        return false;
      }
      // Being tested as another build in the match log, which gets it instead
      const tested = log.builds.find((b) => b.id === buildFor(m, log))?.buildId;
      return !tested || tested === build.id || !joined.has(tested);
    })
    .map((m) => m.id);
}

/** Forget answers about matches too old to come up again, so this never grows. */
export function prune(state: ResultsState, ids: ReadonlySet<string>): ResultsState {
  const joined = new Set(state.builds.map((b) => b.id));
  return {
    ...state,
    seen: Object.fromEntries(
      Object.entries(state.seen)
        .filter(([id]) => joined.has(id))
        .map(([id, list]) => [id, list.filter((m) => ids.has(m))]),
    ),
    counted: Object.fromEntries(Object.entries(state.counted).filter(([m]) => ids.has(m))),
  };
}

/** Decided matches before a win rate says much */
export const enoughDecided = 10;
const percent = (n: number, of: number) => `${Math.round((n / of) * 100)}%`;
export const kd = (s: { k: number; d: number }) => (s.k / Math.max(s.d, 1)).toFixed(2);
const count = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 'es'}`;

/** The big numbers on a build's page. */
export function headline(s: BuildStats): { label: string; value: string; note?: string }[] {
  const out = [];
  if (s.decided) {
    out.push({
      label: 'Won',
      value: s.decided < enoughDecided ? `${s.wins} of ${s.decided}` : percent(s.wins, s.decided),
      note: s.decided < enoughDecided ? undefined : `${s.wins} of ${s.decided}`,
    });
  }
  if (s.runs) {
    out.push({
      label: 'Runs finished',
      value: s.runs < enoughDecided ? `${s.clears} of ${s.runs}` : percent(s.clears, s.runs),
      note: s.runs < enoughDecided ? undefined : `${s.clears} of ${s.runs}`,
    });
  }
  if (s.decided) {
    out.push({ label: 'K/D', value: kd(s) });
    out.push({ label: 'KDA', value: kd({ k: s.k + s.a, d: s.d }) });
  } else {
    out.push({ label: 'Kills a run', value: String(Math.round(s.k / s.matches)) });
    out.push({ label: 'Deaths a run', value: (s.d / s.matches).toFixed(1) });
  }
  return out;
}

/** One short line for a card. */
export function shortStats(b: Pick<Build, 'stats'>): string | undefined {
  const s = b.stats;
  if (!s?.matches) {
    return undefined;
  }
  if (!s.decided) {
    return s.runs < enoughDecided
      ? `${s.clears} of ${s.runs} runs finished`
      : `${percent(s.clears, s.runs)} of ${s.runs} runs finished`;
  }
  const wins = s.decided < enoughDecided ? '' : `${percent(s.wins, s.decided)} wins, `;
  return `${wins}${kd(s)} K/D in ${count(s.matches, 'match')}`;
}
