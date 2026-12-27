import { Build } from 'app/community/types';
import { Expansion, expansionKeys } from './expansions';

export type Likes = 'solo' | 'friends' | 'pvp';
export interface Answers {
  /** 0 Titan, 1 Hunter, 2 Warlock */
  classType: number;
  likes: Likes;
  /** Empty for none, and for "not sure": then nothing we show needs one */
  own: Expansion[];
}

const slugs = ['titan', 'hunter', 'warlock'];
const likes: Likes[] = ['solo', 'friends', 'pvp'];

/** The answers live in the address, so the back button works and nothing is saved. */
export function readAnswers(p: URLSearchParams): Partial<Answers> {
  const own = p.get('own');
  return {
    classType: slugs.includes(p.get('class') ?? '') ? slugs.indexOf(p.get('class')!) : undefined,
    likes: likes.find((l) => l === p.get('likes')),
    own: own === null ? undefined : expansionKeys.filter((k) => own.split(',').includes(k)),
  };
}
export const classSlug = (classType: number) => slugs[classType];

const isPvp = (b: Build) => b.mode === 'PvP';
/** Better first: free to play, then a video to learn from, then votes. */
const better = (a: Build, b: Build) =>
  Number(b.beginner!.free) - Number(a.beginner!.free) ||
  Number(Boolean(b.video)) - Number(Boolean(a.video)) ||
  b.up - b.down - (a.up - a.down);

/** One starter build for these answers, or undefined when nobody has posted one yet. */
export const starter = (builds: Build[], a: Answers) =>
  builds
    .filter(
      (b) =>
        b.beginner &&
        [a.classType, 3].includes(b.classType) &&
        isPvp(b) === (a.likes === 'pvp') &&
        b.beginner.needs.every((n) => a.own.includes(n)),
    )
    .toSorted(better)[0];

/** The closest build to this one that doesn't use what they're missing. */
export function closest(build: Build, builds: Build[], missing: ReadonlySet<number>) {
  const uses = (b: Build) => b.loadout.equipped.map((i) => i.hash);
  const mine = new Set(uses(build).filter((h) => !missing.has(h)));
  const alike = (b: Build) =>
    (isPvp(b) === isPvp(build) ? 10 : 0) + uses(b).filter((h) => mine.has(h)).length;
  return builds
    .filter(
      (b) =>
        b.id !== build.id &&
        b.beginner &&
        [build.classType, 3].includes(b.classType) &&
        b.beginner.needs.every((n) => build.beginner?.needs.includes(n)) &&
        !uses(b).some((h) => missing.has(h)),
    )
    .toSorted((a, b) => alike(b) - alike(a) || better(a, b))[0];
}

/** One of the owner's videos, only when its name says it is about this. */
export const fitting = <T extends { title: string; hidden?: boolean }>(videos: T[], a: Answers) => {
  const about = /\b(?:beginner|new player|starter|new light|first week)/i;
  const cls = new RegExp(`\\b${slugs[a.classType]}`, 'i');
  const build = /\bbuild/i;
  const pvp = /\b(?:pvp|crucible)/i;
  return (
    videos.find((v) => !v.hidden && about.test(v.title)) ??
    videos.find(
      (v) =>
        !v.hidden &&
        cls.test(v.title) &&
        build.test(v.title) &&
        pvp.test(v.title) === (a.likes === 'pvp'),
    )
  );
};

/** What to do first. Everything in here is free. */
export const firstSteps: Record<Likes, string[]> = {
  solo: [
    'Finish the New Light quest. Your Ghost shows you the way.',
    'Talk to Ikora Rey in the Tower for a few ready-made builds.',
    'Play the free Shadowkeep or Beyond Light story.',
    'Then try Solo Ops in the Portal. They are short, and made for one person.',
  ],
  friends: [
    'Finish the New Light quest, so everyone has the basics.',
    'Meet your friends in the Tower and talk to Ikora Rey for ready-made builds.',
    'Try Fireteam Ops in the Portal. They are made for three.',
    'With more than three? Arena Ops and Dares of Eternity take six.',
  ],
  pvp: [
    'Finish the New Light quest first. It gives you guns to start with.',
    'Talk to Ikora Rey in the Tower for a few ready-made builds.',
    'Play Control in Crucible Ops. Stay near your team.',
    'Visit Lord Shaxx in the Tower for Crucible rewards.',
  ],
};
