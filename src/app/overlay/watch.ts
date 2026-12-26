import { API_KEY } from 'app/bungie-api/bungie-api-utils';
import { BungieError, createHttpClient } from 'app/bungie-api/http-client';
import { Match, toMatch } from 'app/matches/match-stats';
import { convertToError } from 'app/utils/errors';
import {
  DestinyActivityModeType,
  PlatformErrorCodes,
  getActivityHistory,
} from 'bungie-api-ts/destiny2';
import { OverlayData } from './overlay-data';

export const minute = 60_000;
const giveUp = 20_000;

/** A fetch that can't hang, since this page may stay open all day. */
export const boundedFetch: typeof fetch = async (input, init) => {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), giveUp);
  try {
    const response = await fetch(input, { ...init, signal: stop.signal, cache: 'no-store' });
    // Read it here, so a body that never ends is given up on too
    const body = await response.arrayBuffer();
    return new Response(body.byteLength ? body : null, {
      status: response.status,
      statusText: response.statusText,
      headers: response.headers,
    });
  } finally {
    clearTimeout(timer);
  }
};
const client = createHttpClient(boundedFetch, API_KEY);

export const isPrivate = (e: unknown) =>
  e instanceof BungieError && e.code === PlatformErrorCodes.DestinyPrivacyRestriction;

/** One page of a character's matches, newest first, the way anyone can see them. */
export async function publicHistory(
  account: OverlayData['account'],
  characterId: string,
  count: number,
  page = 0,
): Promise<Match[]> {
  const { Response } = await getActivityHistory(client, {
    characterId,
    destinyMembershipId: account.id,
    membershipType: account.type,
    mode: DestinyActivityModeType.None,
    count,
    page,
  });
  return (Response?.activities ?? []).map(toMatch).filter((m) => Number.isFinite(m.time));
}

export interface Watched {
  /** Which session `matches` is for */
  start: number;
  matches: { [id: string]: Match };
  /** `ids` were in the last answer, and `back` is the session it once went all the way back for */
  characters: { [id: string]: { ids: string[]; at: number; back: number } };
  /** The newest match of all, whether or not it counts */
  newest?: Match;
  /** How long after its end the newest match showed up, when this page saw it arrive */
  took?: number;
  /** When Bungie.net last answered */
  checked?: number;
  private?: boolean;
}
export const nothingYet: Watched = { start: 0, matches: {}, characters: {} };

export const endOf = (m: Match) => m.time + m.length * 1000;

/** Longer than this between two answers and nobody can say when a match showed up */
const watching = 3 * minute;
/** After a gap like this, matches may have gone by unseen */
const longGap = 30 * minute;
const firstPages = 8;
const firstCount = 25;
const laterCount = 10;

/** Put one character's answer in. */
export function addAnswer(
  w: Watched,
  characterId: string,
  list: readonly Match[],
  now: number,
): Watched {
  const before = w.characters[characterId];
  const next: Watched = {
    ...w,
    characters: {
      ...w.characters,
      [characterId]: { ids: list.map((m) => m.id), at: now, back: w.start },
    },
    matches: {
      ...w.matches,
      ...Object.fromEntries(list.filter((m) => m.time >= w.start).map((m) => [m.id, m])),
    },
    checked: now,
    private: false,
  };
  for (const m of list) {
    if (!next.newest || m.time > next.newest.time) {
      const sawIt = before && now - before.at <= watching && !before.ids.includes(m.id);
      next.newest = m;
      next.took = sawIt ? Math.max(0, now - endOf(m)) : undefined;
    }
  }
  return next;
}

/**
 * Ask Bungie.net for what is new. Goes back to the start of the session the first time, and only
 * looks at the last few matches after that. Throws when no character gave an answer.
 */
export async function look(
  before: Watched,
  data: OverlayData,
  clock: () => number,
  get = publicHistory,
): Promise<Watched> {
  const start = data.session?.start ?? 0;
  let w: Watched = before.start === start ? before : { ...before, start, matches: {} };
  let failed: unknown;
  let answers = 0;
  // One after the other keeps this gentle on the PC that is running the game
  for (const id of data.account.characters) {
    const last = w.characters[id];
    const all = last?.back !== start || clock() - last.at > longGap;
    try {
      const list: Match[] = [];
      for (let page = 0; page < (all ? firstPages : 1); page++) {
        const count = all ? firstCount : laterCount;
        const some = await get(data.account, id, count, page);
        list.push(...some);
        if (some.length < count || some[some.length - 1].time < start) {
          break;
        }
      }
      w = addAnswer(w, id, list, clock());
      answers++;
    } catch (e) {
      failed = e;
      if (isPrivate(e)) {
        break;
      }
    }
  }
  if (isPrivate(failed)) {
    return { ...w, private: true };
  }
  if (failed && !answers) {
    throw convertToError(failed);
  }
  return w;
}

/** Runs a job again and again, `wait` apart, and never twice at once. */
export function loop(job: () => Promise<number>) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let busy = false;
  let again = false;
  let stopped = false;
  const run = async () => {
    clearTimeout(timer);
    if (stopped) {
      return;
    }
    if (busy) {
      again = true;
      return;
    }
    busy = true;
    let wait = minute;
    try {
      wait = await job();
    } catch {
      // Jobs count their own failures
    }
    busy = false;
    if (!stopped) {
      timer = setTimeout(run, again ? 0 : wait);
      again = false;
    }
  };
  return {
    run,
    stop: () => {
      stopped = true;
      clearTimeout(timer);
    },
  };
}

/** Longer waits while something keeps failing, up to five minutes. */
export const backOff = (fails: number) => Math.min(5 * minute, minute * 2 ** Math.min(fails, 4));

/** How often to ask our own server, given how long nothing has changed there. */
export const serverWait = (unchanged: number) =>
  unchanged < 30 * minute ? minute : unchanged < 12 * 60 * minute ? 2 * minute : 5 * minute;

/** How often to ask Bungie.net. Matches can show up for a while after the end. */
export const bungieWait = (session: OverlayData['session'], now: number) =>
  session && (!session.end || now - session.end < 30 * minute) ? minute : 5 * minute;

const length = (ms: number) => {
  const min = Math.floor(ms / minute);
  return min < 1
    ? 'under a min'
    : min < 90
      ? `${min} min`
      : min < 48 * 60
        ? `${Math.round(min / 60)} h`
        : `${Math.round(min / 60 / 24)} days`;
};
const since = (at: number, now: number) =>
  now - at < minute ? 'just now' : `${length(now - at)} ago`;

/** The honest part: how old these numbers are. */
export function delayWords(
  w: Pick<Watched, 'newest' | 'took' | 'checked' | 'private'>,
  now: number,
) {
  if (w.private) {
    return ["Can't see matches: this Destiny history is private"];
  }
  return [
    ...(w.newest ? [`Last match ended ${since(endOf(w.newest), now)}`] : []),
    w.took === undefined
      ? 'Matches show up a few minutes after they end'
      : `Took ${length(w.took)} to show up`,
    w.checked ? `Checked ${since(w.checked, now)}` : 'Checking now',
  ];
}
