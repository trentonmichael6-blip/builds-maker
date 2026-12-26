import { Match, MatchLog, latestSession, sessionMatches, takenOut } from 'app/matches/match-stats';

export type Kinds = 'all' | 'pvp' | 'gambit' | 'pve';
export type Part = 'version' | 'record' | 'kd' | 'last' | 'delay';

export interface Look {
  /** How much of the source it fills */
  size: 'l' | 'm' | 's';
  layout: 'bar' | 'box';
  side: 'left' | 'right';
  /** What to show when nothing is being tested */
  idle: 'last' | 'hide';
  hide: Part[];
}
export interface OverlaySession {
  name: string;
  version: string;
  build?: string;
  start: number;
  end?: number;
  /** Matches taken off the build by hand */
  out: string[];
}
export interface OverlayData {
  session: OverlaySession | null;
  kinds: Kinds;
  look: Look;
  account: { type: number; id: string; characters: string[] };
}

const choices = {
  size: ['l', 'm', 's'],
  layout: ['bar', 'box'],
  side: ['left', 'right'],
  idle: ['last', 'hide'],
} as const;
const kindList: readonly Kinds[] = ['all', 'pvp', 'gambit', 'pve'];
const parts: readonly Part[] = ['version', 'record', 'kd', 'last', 'delay'];

/** The size to give the source in OBS. Everything grows and shrinks with it. */
export const sourceSize = { bar: { width: 1200, height: 160 }, box: { width: 480, height: 420 } };

const isObject = (x: unknown): x is Record<string, unknown> =>
  typeof x === 'object' && x !== null && !Array.isArray(x);

export function cleanLook(x: unknown): Look {
  const from = isObject(x) ? x : {};
  const one = <T extends string>(key: string, all: readonly T[]) =>
    all.find((v) => v === from[key]) ?? all[0];
  return {
    size: one('size', choices.size),
    layout: one('layout', choices.layout),
    side: one('side', choices.side),
    idle: one('idle', choices.idle),
    hide: Array.isArray(from.hide) ? parts.filter((h) => (from.hide as unknown[]).includes(h)) : [],
  };
}

/** Anything in the address wins over what was saved, like ?layout=box&hide=delay,last */
export function lookFrom(saved: Look, params: URLSearchParams): Look {
  const asked = Object.fromEntries(
    Object.keys(choices).flatMap((k) => (params.has(k) ? [[k, params.get(k)]] : [])),
  );
  const hide = params.get('hide');
  return cleanLook({ ...saved, ...asked, ...(hide !== null && { hide: hide.split(',') }) });
}

/** Check what the server sent. Undefined when it isn't an overlay at all. */
export function cleanData(x: unknown): OverlayData | undefined {
  if (!isObject(x) || !isObject(x.account) || !Array.isArray(x.account.characters)) {
    return undefined;
  }
  const { session: s, account } = x;
  return {
    session:
      isObject(s) && typeof s.name === 'string' && Number.isFinite(s.start)
        ? {
            name: s.name,
            version: typeof s.version === 'string' ? s.version : '',
            start: s.start as number,
            end: Number.isFinite(s.end) ? (s.end as number) : undefined,
            out: Array.isArray(s.out) ? (s.out as string[]) : [],
          }
        : null,
    kinds: kindList.find((k) => k === x.kinds) ?? 'all',
    look: cleanLook(x.look),
    account: {
      type: Number(account.type),
      id: String(account.id),
      characters: (account.characters as unknown[]).map(String),
    },
  };
}

const ofKind = (m: Match, kinds: Kinds) =>
  kinds === 'all' ||
  (kinds === 'pvp'
    ? m.pvp
    : kinds === 'gambit'
      ? m.won !== undefined && !m.pvp
      : !m.pvp && m.won === undefined);

/** The matches the overlay counts, newest first. */
export const counted = (matches: readonly Match[], s: OverlaySession, kinds: Kinds): Match[] =>
  matches
    .filter(
      (m) =>
        m.time >= s.start &&
        (!s.end || m.time < s.end) &&
        !s.out.includes(m.id) &&
        ofKind(m, kinds),
    )
    .sort((a, b) => b.time - a.time);

/** Cut text without leaving half of an emoji. */
function cut(s: string, max: number) {
  let out = '';
  for (const c of s.trim()) {
    if (out.length + c.length > max) {
      break;
    }
    out += c;
  }
  return out;
}

/** What to send for the match log as it is now. Null when nothing was ever tested. */
export function sessionToSend(log: MatchLog): OverlaySession | null {
  const s = latestSession(log);
  return s
    ? {
        name: cut(s.build.name, 60) || 'Build',
        version: cut(s.build.version, 10),
        ...(s.build.buildId && /^[\w-]{1,40}$/.test(s.build.buildId) && { build: s.build.buildId }),
        start: Math.round(s.start),
        ...(s.end && { end: Math.round(s.end) }),
        out: takenOut(log, s)
          .slice(0, 200)
          .map((m) => m.id),
      }
    : null;
}

/** Does the overlay show the same session as this browser's log? */
export function sameSession(a: OverlaySession | null, b: OverlaySession | null) {
  return a === b || (a?.start === b?.start && a?.end === b?.end && a?.name === b?.name);
}

/** The matches this browser knows of, for the preview. */
export const previewMatches = (log: MatchLog): Match[] => {
  const s = latestSession(log);
  return s ? sessionMatches(log, s) : [];
};
