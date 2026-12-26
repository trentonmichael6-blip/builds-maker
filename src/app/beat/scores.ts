import { Mode } from 'app/community/types';
import { Match } from 'app/matches/match-stats';
import { DestinyActivityModeType, DestinyClass } from 'bungie-api-ts/destiny2';

export type Metric = 'kills' | 'kd';
interface Person {
  id: string;
  name: string;
}
interface Score {
  score: number;
  k: number;
  d: number;
  a: number;
  /** When the match started */
  at: number;
}
export interface Target extends Score {
  user: Person;
  metric: Metric;
  /** Bungie's number for the kind of match, like Control */
  mode: number;
  /** The build's version when it was set */
  version: string;
  created: number;
}
export interface Beat {
  target: Target | null;
  /** The person looking may set a score, or change it */
  canSet: boolean;
  canRemove?: boolean;
  /** The best 20 */
  top: (Score & { user: Person })[];
  tried: number;
  beaten: number;
  mine: (Score & { place: number }) | null;
  /** The site owner took yours off */
  off?: boolean;
  /** Only for the site owner: the ones they took off */
  taken?: { user: Person; score: number }[];
}
/** Match ID -> "counted", or why not */
export interface Checked {
  results: { [matchId: string]: string };
  best: { score: number; k: number; d: number; a: number } | null;
  /** It is their new best */
  saved: boolean;
  state: Beat;
}

/** Kills needed before a K/D counts. The server checks the same number. */
export const minKills = 10;

/** The server's rounding, so both sides agree on what is better. */
export const scoreOf = (metric: Metric, m: { k: number; d: number }) =>
  metric === 'kd' ? Math.round((m.k / Math.max(m.d, 1)) * 100) / 100 : m.k;
export const showScore = (metric: Metric, score: number) =>
  metric === 'kd' ? score.toFixed(2) : String(score);
export const unit = (metric: Metric, score: number) =>
  metric === 'kd' ? 'K/D' : score === 1 ? 'kill' : 'kills';

const names: { [mode: number]: string } = {
  [DestinyActivityModeType.Control]: 'Control',
  [DestinyActivityModeType.ControlQuickplay]: 'Control',
  [DestinyActivityModeType.ControlCompetitive]: 'competitive Control',
  [DestinyActivityModeType.Clash]: 'Clash',
  [DestinyActivityModeType.ClashQuickplay]: 'Clash',
  [DestinyActivityModeType.ClashCompetitive]: 'competitive Clash',
  [DestinyActivityModeType.CrimsonDoubles]: 'Crimson Doubles',
  [DestinyActivityModeType.Doubles]: 'Doubles',
  [DestinyActivityModeType.AllMayhem]: 'Mayhem',
  [DestinyActivityModeType.Supremacy]: 'Supremacy',
  [DestinyActivityModeType.Survival]: 'Survival',
  [DestinyActivityModeType.Countdown]: 'Countdown',
  [DestinyActivityModeType.Rumble]: 'Rumble',
  [DestinyActivityModeType.Showdown]: 'Showdown',
  [DestinyActivityModeType.Lockdown]: 'Lockdown',
  [DestinyActivityModeType.Scorched]: 'Scorched',
  [DestinyActivityModeType.ScorchedTeam]: 'Team Scorched',
  [DestinyActivityModeType.Breakthrough]: 'Breakthrough',
  [DestinyActivityModeType.Salvage]: 'Salvage',
  [DestinyActivityModeType.Elimination]: 'Elimination',
  [DestinyActivityModeType.Momentum]: 'Momentum Control',
  [DestinyActivityModeType.Rift]: 'Rift',
  [DestinyActivityModeType.ZoneControl]: 'Zone Control',
  [DestinyActivityModeType.Relic]: 'Relic',
  [DestinyActivityModeType.TrialsOfOsiris]: 'Trials of Osiris',
  [DestinyActivityModeType.IronBanner]: 'Iron Banner',
  [DestinyActivityModeType.IronBannerControl]: 'Iron Banner Control',
  [DestinyActivityModeType.IronBannerClash]: 'Iron Banner Clash',
  [DestinyActivityModeType.IronBannerRift]: 'Iron Banner Rift',
  [DestinyActivityModeType.IronBannerZoneControl]: 'Iron Banner Zone Control',
  [DestinyActivityModeType.Gambit]: 'Gambit',
  [DestinyActivityModeType.GambitPrime]: 'Gambit Prime',
  [DestinyActivityModeType.Strike]: 'Strike',
  [DestinyActivityModeType.AllStrikes]: 'Strike',
  [DestinyActivityModeType.Raid]: 'Raid',
  [DestinyActivityModeType.Dungeon]: 'Dungeon',
  [DestinyActivityModeType.Nightfall]: 'Nightfall',
  [DestinyActivityModeType.ScoredNightfall]: 'Nightfall',
  [DestinyActivityModeType.ScoredHeroicNightfall]: 'Nightfall',
  [DestinyActivityModeType.LostSector]: 'Lost Sector',
  [DestinyActivityModeType.Dares]: 'Dares of Eternity',
  [DestinyActivityModeType.Offensive]: 'Offensive',
};
/** People who aren't signed in don't have Bungie's list of names, so the usual ones are here. */
export const modeName = (mode: number): string | undefined => names[mode];

export type Played = Match & { classType: DestinyClass };

/** Could this match be on this build at all? The server looks at the guns. */
export function fits(build: { mode: Mode; classType: DestinyClass }, m: Played) {
  const versus = m.won !== undefined;
  return (
    m.k > 0 &&
    m.finished !== false &&
    (build.classType === DestinyClass.Unknown || m.classType === build.classType) &&
    (build.mode === 'Any' ||
      (build.mode === 'PvP' ? m.pvp : build.mode === 'Gambit' ? versus && !m.pvp : !versus))
  );
}

export interface Tries {
  /** Played since the score was set, in the same mode, on the right class */
  played: number;
  /** The ones that would be a new best, best first */
  better: { id: string; score: number }[];
}
/** Your matches worth sending in. */
export function findTries(
  build: { mode: Mode; classType: DestinyClass },
  { target, mine }: { target: Target; mine: Beat['mine'] },
  matches: readonly Played[],
  /** Already checked, and they didn't count */
  no: ReadonlySet<string>,
): Tries {
  const played = matches.filter(
    (m) => m.mode === target.mode && m.time >= target.created && fits(build, m),
  );
  const better = played
    .filter((m) => !no.has(m.id) && (target.metric === 'kills' || m.k >= minKills))
    .map((m) => ({ id: m.id, score: scoreOf(target.metric, m), time: m.time }))
    .filter((m) => m.score > (mine?.score ?? 0))
    .sort((a, b) => b.score - a.score || a.time - b.time)
    .map(({ id, score }) => ({ id, score }));
  return { played: played.length, better };
}

const whys: { [why: string]: string } = {
  guns: "this build's guns got less than 60% of your gun kills",
  part: "you weren't there from start to finish",
  private: 'it was a private match',
  mode: "it isn't the kind of activity this build is for",
  playlist: 'it was a different mode',
  before: 'you played it before this score was set',
  class: "you weren't on this build's class",
  player: "Bungie.net doesn't show you in it yet",
  kills: `you had fewer than ${minKills} kills`,
  used: 'it already counts on another build',
};
const matchesIn = (n: number) => `${n} ${n === 1 ? 'match' : 'matches'}`;

/** Why nothing counted, the most common reason first. */
export function explain(results: Checked['results']): string {
  const counts = new Map<string, number>();
  for (const why of Object.values(results)) {
    if (whys[why]) {
      counts.set(why, (counts.get(why) ?? 0) + 1);
    }
  }
  return [...counts]
    .sort((a, b) => b[1] - a[1])
    .map(([why, n]) => `${matchesIn(n)} didn't count: ${whys[why]}.`)
    .join(' ');
}

/** What to say when there was nothing to send, or null when there was. */
export function nothingToSend(
  { played, better }: Tries,
  { target, mine }: { target: Target; mine: Beat['mine'] },
  no: number,
): string | null {
  if (better.length) {
    return null;
  }
  const mode = modeName(target.mode);
  if (!played) {
    return `No finished ${mode ? `${mode} ` : ''}matches on the right class since this score was set. Bungie's data can be a few minutes behind, so wait a little after a match.`;
  }
  if (mine) {
    return `Nothing new beats your ${showScore(target.metric, mine.score)}. Bungie's data can be a few minutes behind.`;
  }
  return no
    ? "No new matches to check. The last ones didn't count. Bungie's data can be a few minutes behind."
    : `None of your ${matchesIn(played)} had ${minKills} kills yet.`;
}

export interface Outcome {
  kind: 'beat' | 'saved' | 'nothing';
  title: string;
  body: string;
  state?: Beat;
}

/** What happened to the best match that was sent in. */
export function outcome({ best, saved, state }: Checked, target: Target): Outcome {
  const { metric } = target;
  const mine = `${showScore(metric, best!.score)} ${unit(metric, best!.score)}`;
  const gap = best!.score - target.score;
  if (!saved) {
    return { kind: 'nothing', title: `Your best is still ahead of that ${mine}`, body: '', state };
  }
  const place = state.mine ? `You're number ${state.mine.place} of ${state.tried}.` : '';
  return gap > 0
    ? { kind: 'beat', title: `You beat it with ${mine}`, body: place, state }
    : {
        kind: 'saved',
        title: gap === 0 ? `You tied it with ${mine}` : `Your ${mine} is on the list`,
        body: `${gap === 0 ? 'You need more than that to beat it.' : `${showScore(metric, -gap)} short of beating it.`} ${place}`,
        state,
      };
}
