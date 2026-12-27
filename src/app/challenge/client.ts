import { act, read } from 'app/community/client';

export interface Required {
  name: string;
  /** Every version of the item: reissues, Adept and so on */
  hashes: number[];
}
export interface Challenge {
  id: string;
  title: string;
  rules: string;
  items: Required[];
  twists: string[];
  starts: number;
  ends: number;
  over: boolean;
  won: boolean;
}
/** What a small card of a build shows */
export interface Look {
  summary: string;
  tags: string[];
  preview?: string;
  /** Item hashes of the main loadout */
  equipped: number[];
}
export interface Entry {
  build: { id: string; title: string; version: string; classType: number; mode: string };
  author: { id: string; name: string };
  up: number;
  fun: number;
  place: number | null;
  /** The site owner's own entry, which can't win */
  judge: boolean;
  out: boolean;
  hidden: boolean;
  why: string;
  /** Only on the results page, for the first 5 */
  look?: Look;
  /** Points from accounts made after the challenge started. Only the owner gets this. */
  newPoints?: number;
  /** Your own votes, while it runs */
  myVote?: number;
  myFun?: boolean;
}
export interface PastChallenge extends Challenge {
  entries: number;
  /** How many are in the top 5 */
  placed: number;
  winner: {
    build: { id: string; title: string };
    author: { id: string; name: string };
    up: number;
    fun: number;
  } | null;
}
export interface ChallengeInfo {
  now: number;
  current: (Challenge & { entries: Entry[] }) | null;
  mine: { build: string; out: boolean; why: string } | null;
  next: number | null;
  planned?: Challenge[];
  past: PastChallenge[];
}
/** Which pages have something to show. The rest stay out of the menus. */
export interface Has {
  challenge: boolean;
  tested: boolean;
  ideas: boolean;
  setups: boolean;
}
export interface Hub {
  now: number;
  has?: Has;
  challenge: (Challenge & { entries: number }) | null;
  featured: { id: string; title: string; name: string }[];
  /** The top 5 that just came out, until its video is up */
  last: { id: string; title: string; placed: number } | null;
}
export type Plan = Pick<Challenge, 'title' | 'rules' | 'items' | 'twists' | 'starts'>;

export const getChallenge = () => read<ChallengeInfo>('/challenge');
export const getPast = (id: string) => read<Challenge & { entries: Entry[] }>(`/challenge/${id}`);
export const enter = (id: string, build: string) =>
  act('POST', `/challenge/${id}/enter`, { build });
export const leave = (id: string) => act('DELETE', `/challenge/${id}/enter`);
export const planChallenge = (plan: Plan, id?: string) =>
  act(id ? 'PUT' : 'POST', id ? `/challenge/${id}` : '/challenge', plan);
export const dropChallenge = (id: string) => act('DELETE', `/challenge/${id}`);
export const takeOut = (id: string, user: string, on: boolean, why: string) =>
  act('POST', `/challenge/${id}/out`, { user, on, why });
export const featureBuild = (build: string, on: boolean) =>
  act('POST', `/feature/${build}`, { on });

let hub: { at: number; data: Promise<Hub> } | undefined;
/** The strip on the Builds page. Kept for five minutes, since people go back there a lot. */
export function getHub() {
  if (!hub || Date.now() - hub.at > 5 * 60_000) {
    const mine = { at: Date.now(), data: read<Hub>('/hub') };
    mine.data.catch(() => {
      if (hub === mine) {
        hub = undefined;
      }
    });
    hub = mine;
  }
  return hub.data;
}
export const forgetHub = () => {
  hub = undefined;
};
