import { DestinyAccount } from 'app/accounts/destiny-account';
import { act, read } from 'app/community/client';
import { Build } from 'app/community/types';
import { loadMatches } from 'app/matches/api';
import { DestinyClass } from 'bungie-api-ts/destiny2';
import {
  Beat,
  Checked,
  Metric,
  Outcome,
  Played,
  Target,
  explain,
  findTries,
  nothingToSend,
  outcome,
} from './scores';

const at = (build: string) => `/beat/${encodeURIComponent(build)}`;
export const getBeat = (build: string) => read<Beat>(at(build));
export const sendTries = (build: string, matches: string[]) =>
  act<Checked>('POST', at(build), { matches });
export const setTarget = (build: string, match: string, metric: Metric, clear: boolean) =>
  act<Beat>('PUT', at(build), { match, metric, clear });
/** "target" takes the score off with every try, "me" your own try, and a person's ID theirs. */
export const takeOff = (build: string, what: string) => act<Beat>('DELETE', `${at(build)}/${what}`);
export const putBack = (build: string, person: string) =>
  act<Beat>('PUT', `${at(build)}/${person}`, {});

/** The server asks Bungie.net about each one, so it only takes a few at a time */
const batchSize = 5;
/** Matches to check per press */
const most = 15;

interface Character {
  id: string;
  classType: DestinyClass;
}
/** Your history on the characters this build is for, newest first. */
export async function history(
  account: DestinyAccount,
  characters: readonly Character[],
  build: Build,
  since?: number,
): Promise<Played[]> {
  const lists = await Promise.all(
    characters
      .filter((c) => build.classType === DestinyClass.Unknown || c.classType === build.classType)
      .map(async (c) =>
        (await loadMatches(account, [c.id], 'all', since)).map((m) => ({
          ...m,
          classType: c.classType,
        })),
      ),
  );
  return lists.flat().sort((a, b) => b.time - a.time);
}

/** Look through your recent matches and send in the best one that counts. */
export async function sendBest(
  account: DestinyAccount,
  characters: readonly Character[],
  build: Build,
  beat: { target: Target; mine: Beat['mine'] },
  /** Matches that didn't count, so the next press looks at others. Added to. */
  no: Set<string>,
  onProgress: (text: string) => void,
): Promise<Outcome> {
  const { target } = beat;
  onProgress('Looking at your matches…');
  const matches = await history(account, characters, build, target.created);
  const tries = findTries(build, beat, matches, no);
  const none = nothingToSend(tries, beat, no.size);
  if (none) {
    return { kind: 'nothing', title: 'Nothing to send in', body: none };
  }
  const ids = tries.better.slice(0, most).map((t) => t.id);
  const results: Checked['results'] = {};
  let state: Beat | undefined;
  for (let i = 0; i < ids.length; i += batchSize) {
    onProgress(`Checking your best ${ids.length === 1 ? 'match' : 'matches'} with Bungie.net…`);
    const checked = await sendTries(build.id, ids.slice(i, i + batchSize));
    state = checked.state;
    for (const [id, why] of Object.entries(checked.results)) {
      results[id] = why;
      if (why !== 'later') {
        no.add(id);
      }
    }
    // They go in from best to worst, so the first that counts is the best one
    if (checked.best) {
      const later = Object.values(results).filter((r) => r === 'later').length;
      const o = outcome(checked, target);
      return later
        ? { ...o, body: `${o.body} Bungie.net didn't answer for ${later} more, so try again soon.` }
        : o;
    }
  }
  const later = Object.values(results).filter((r) => r === 'later').length;
  const left = tries.better.length - ids.length;
  return {
    kind: 'nothing',
    title: later === ids.length ? "Bungie.net didn't answer" : 'None of them counted',
    body: [
      explain(results),
      later &&
        `Try again in a minute${later < ids.length ? `, ${later} couldn't be checked` : ''}.`,
      left > 0 && `Press it again to check ${left} more.`,
    ]
      .filter(Boolean)
      .join(' '),
    state,
  };
}
