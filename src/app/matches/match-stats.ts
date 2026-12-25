import { DestinyActivityModeType, DestinyHistoricalStatsPeriodGroup } from 'bungie-api-ts/destiny2';

/** One match, cut down to what is worth keeping in the browser. */
export interface Match {
  id: string;
  /** When it started, in milliseconds */
  time: number;
  /** Activity definition hash, which is the map */
  map: number;
  mode: number;
  pvp: boolean;
  k: number;
  d: number;
  a: number;
  /** Length in seconds */
  length: number;
  /** Only for PvP and Gambit */
  won?: boolean;
  /** Only for PvE */
  finished?: boolean;
}

export interface WeaponKills {
  hash: number;
  kills: number;
  precise: number;
}

/** A build version being tracked. */
export interface TrackedBuild {
  id: string;
  name: string;
  version: string;
  buildId?: string;
  loadoutId?: string;
  /** Start and end times of each testing session. No end means it is running now. */
  sessions: { start: number; end?: number }[];
}

/** What the player added to a match by hand. */
export interface MatchNote {
  /** Overrides the build picked by time. An empty string means no build. */
  build?: string;
  note?: string;
  /** How it felt, 1 to 5 */
  feel?: number;
}

export interface MatchLog {
  builds: TrackedBuild[];
  /** Matches that belong to a build or have a note. Bungie only hands out recent ones. */
  matches: { [id: string]: Match };
  notes: { [id: string]: MatchNote };
}

export const emptyLog: MatchLog = { builds: [], matches: {}, notes: {} };
/** About 200 bytes each, so this stays well inside what a browser allows */
const maxSaved = 3000;

export function toMatch(g: DestinyHistoricalStatsPeriodGroup): Match {
  const v = (key: string) => g.values[key]?.basic.value ?? 0;
  const modes: number[] = g.activityDetails.modes ?? [];
  const pvp = modes.includes(DestinyActivityModeType.AllPvP);
  const versus =
    pvp ||
    modes.includes(DestinyActivityModeType.Gambit) ||
    modes.includes(DestinyActivityModeType.GambitPrime);
  return {
    id: g.activityDetails.instanceId,
    time: Date.parse(g.period),
    map: g.activityDetails.referenceId,
    mode: g.activityDetails.mode,
    pvp,
    k: v('kills'),
    d: v('deaths'),
    a: v('assists'),
    length: v('activityDurationSeconds'),
    ...(versus
      ? { won: g.values.standing !== undefined && v('standing') === 0 }
      : { finished: v('completed') === 1 && v('completionReason') === 0 }),
  };
}

/** Which build a match counts for: the one picked by hand, or whichever was being tested then. */
export function buildFor(match: Match, log: MatchLog): string | undefined {
  const picked = log.notes[match.id]?.build;
  if (picked !== undefined) {
    return log.builds.some((b) => b.id === picked) ? picked : undefined;
  }
  return log.builds.find((b) =>
    b.sessions.some((s) => match.time >= s.start && (!s.end || match.time < s.end)),
  )?.id;
}

export const activeBuild = (log: MatchLog) =>
  log.builds.find((b) => b.sessions.some((s) => !s.end));

/** End whatever is being tested. */
export function stopTesting(log: MatchLog, now: number): MatchLog {
  return {
    ...log,
    builds: log.builds.map((b) => ({
      ...b,
      sessions: b.sessions.map((s) => (s.end ? s : { ...s, end: now })),
    })),
  };
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Start testing a build version, picking it back up if it was tested before. */
export function startTesting(
  log: MatchLog,
  build: Omit<TrackedBuild, 'id' | 'sessions'>,
  now: number,
): MatchLog {
  const stopped = stopTesting(log, now);
  const old = stopped.builds.find(
    (b) => same(b.name, build.name) && same(b.version, build.version),
  );
  const session = { start: now };
  return {
    ...stopped,
    builds: old
      ? stopped.builds.map((b) => (b === old ? { ...b, sessions: [...b.sessions, session] } : b))
      : [{ ...build, id: `t${now.toString(36)}`, sessions: [session] }, ...stopped.builds],
  };
}

/** Keep matches that belong to a build or have a note. Returns the same log when nothing changed. */
export function saveMatches(log: MatchLog, loaded: readonly Match[]): MatchLog {
  const fresh = loaded.filter(
    (m) => !log.matches[m.id] && (buildFor(m, log) !== undefined || log.notes[m.id]),
  );
  if (!fresh.length) {
    return log;
  }
  const all = [...Object.values(log.matches), ...fresh]
    .sort((a, b) => b.time - a.time)
    .slice(0, maxSaved);
  return { ...log, matches: Object.fromEntries(all.map((m) => [m.id, m])) };
}

export interface Summary {
  matches: number;
  k: number;
  d: number;
  a: number;
  kd: number;
  kda: number;
  /** Share of PvP and Gambit matches won, from 0 to 1 */
  winRate?: number;
  wins: number;
  versus: number;
  feel?: number;
}

const ratio = (kills: number, deaths: number) => kills / Math.max(deaths, 1);

export function summarize(matches: readonly Match[], notes: MatchLog['notes']): Summary {
  const sum = (f: (m: Match) => number) => matches.reduce((n, m) => n + f(m), 0);
  const k = sum((m) => m.k);
  const d = sum((m) => m.d);
  const a = sum((m) => m.a);
  const versus = matches.filter((m) => m.won !== undefined);
  const wins = versus.filter((m) => m.won).length;
  const feels = matches.map((m) => notes[m.id]?.feel).filter((f) => f !== undefined);
  return {
    matches: matches.length,
    k,
    d,
    a,
    kd: ratio(k, d),
    kda: ratio(k + a, d),
    wins,
    versus: versus.length,
    winRate: versus.length ? wins / versus.length : undefined,
    feel: feels.length ? feels.reduce((x, y) => x + y, 0) / feels.length : undefined,
  };
}

export const enoughMatches = 10;

export type Verdict =
  | { kind: 'few'; needA: number; needB: number }
  | { kind: 'close' }
  | { kind: 'ahead'; who: 'a' | 'b' };

/**
 * Is one version really doing better? Matches swing a lot, so this compares the
 * gap in K/D against how much each version bounces around from match to match.
 */
export function compareMatches(a: readonly Match[], b: readonly Match[]): Verdict {
  if (a.length < enoughMatches || b.length < enoughMatches) {
    return {
      kind: 'few',
      needA: Math.max(enoughMatches - a.length, 0),
      needB: Math.max(enoughMatches - b.length, 0),
    };
  }
  const stats = (list: readonly Match[]) => {
    const x = list.map((m) => ratio(m.k, m.d));
    const mean = x.reduce((n, v) => n + v, 0) / x.length;
    const variance = x.reduce((n, v) => n + (v - mean) ** 2, 0) / (x.length - 1);
    return { mean, error: variance / x.length };
  };
  const x = stats(a);
  const y = stats(b);
  const gap = x.mean - y.mean;
  const noise = Math.sqrt(x.error + y.error);
  if (gap === 0 || Math.abs(gap) < 2 * noise) {
    return { kind: 'close' };
  }
  return { kind: 'ahead', who: gap > 0 ? 'a' : 'b' };
}

const isObject = (x: unknown): x is Record<string, unknown> =>
  typeof x === 'object' && x !== null && !Array.isArray(x);

/** Add a saved log file to the current one. Throws when the file is something else. */
export function importLog(current: MatchLog, text: string): MatchLog {
  let file: unknown;
  try {
    file = JSON.parse(text);
  } catch {}
  if (
    !isObject(file) ||
    !Array.isArray(file.builds) ||
    !isObject(file.matches) ||
    !isObject(file.notes)
  ) {
    throw new Error("That file isn't a match log.");
  }
  const builds = (file.builds as TrackedBuild[]).filter(
    (b) =>
      isObject(b) &&
      typeof b.id === 'string' &&
      typeof b.name === 'string' &&
      typeof b.version === 'string' &&
      Array.isArray(b.sessions),
  );
  const matches = Object.fromEntries(
    Object.entries(file.matches as MatchLog['matches']).filter(
      ([id, m]) =>
        isObject(m) && m.id === id && [m.time, m.map, m.mode, m.k, m.d, m.a].every(Number.isFinite),
    ),
  );
  const notes = Object.fromEntries(
    Object.entries(file.notes as MatchLog['notes']).filter(([, n]) => isObject(n)),
  );
  const mine = new Set(current.builds.map((b) => b.id));
  const now = Date.now();
  return {
    builds: [
      ...current.builds,
      // A test left running in the file must not start grabbing new matches here
      ...builds
        .filter((b) => !mine.has(b.id))
        .map((b) => ({ ...b, sessions: b.sessions.map((s) => ({ ...s, end: s.end ?? now })) })),
    ],
    matches: { ...matches, ...current.matches },
    notes: { ...notes, ...current.notes },
  };
}

/** "Daybreak 4.2" is build "Daybreak", version "4.2". */
export function splitVersion(name: string) {
  const m = /^(.*\S)\s+v?(\d+(?:\.\d+)*)$/i.exec(name.trim());
  return m ? { name: m[1], version: m[2] } : { name: name.trim(), version: '1.0' };
}
