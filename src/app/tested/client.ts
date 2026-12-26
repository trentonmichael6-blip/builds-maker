import { Entry } from 'app/challenge/client';
import { act, read } from 'app/community/client';

/** One build the owner tested, or will test. Numbers are null until they are filled in. */
export interface TestedBuild {
  build: { id: string; title: string; version: string; classType: number; mode: string };
  author: { id: string; name: string };
  /** 1 to 5, or null when the owner picked it */
  place: number | null;
  /** The owner's own pick, when fewer than 5 builds got votes */
  pick: boolean;
  /** 1 to 10, halves allowed */
  score: number | null;
  verdict: string;
  /** Where its part starts in the video, in seconds */
  start: number | null;
  matches: number | null;
  wins: number | null;
  k: number | null;
  d: number | null;
  a: number | null;
}
/** One finished week. */
export interface TestedWeek {
  challenge: {
    id: string;
    title: string;
    rules: string;
    items: { name: string; hashes: number[] }[];
    twists: string[];
    starts: number;
    ends: number;
  };
  /** YouTube link, or empty until there is one */
  video: string;
  title: string;
  notes: string;
  /** In place order, the owner's picks last */
  builds: TestedBuild[];
}
export interface TestedChange {
  video?: string;
  title?: string;
  notes?: string;
  /** Only the fields sent change. `pick: true` adds a build, `pick: false` takes that pick out. */
  builds?: (Partial<
    Pick<TestedBuild, 'score' | 'verdict' | 'start' | 'matches' | 'wins' | 'k' | 'd' | 'a' | 'pick'>
  > & { build: string })[];
}
export interface SeasonRow {
  person: { id: string; name: string };
  points: number;
  /** Times in the top 5 */
  tops: number;
  wins: number;
}
export interface Season {
  /** 1, 2, 3... */
  number: number;
  starts: number;
  ends: number;
  rows: SeasonRow[];
}

/** Finished weeks, newest first. */
export const getWeeks = (page = 0) =>
  read<{ weeks: TestedWeek[]; more: boolean }>(`/tested?page=${page}`);
export const getWeek = (challenge: string) => read<TestedWeek>(`/tested/${challenge}`);
/** Owner only */
export const saveWeek = (challenge: string, change: TestedChange) =>
  act<TestedWeek>('PUT', `/tested/${challenge}`, change);
export const getSeason = (number?: number) =>
  read<Season>(`/season${number === undefined ? '' : `/${number}`}`);

/** Entries that made the top 5 of a finished challenge. */
export const topFive = (entries: readonly Entry[]) =>
  entries.filter((e) => e.place !== null && e.place <= 5 && !e.out && !e.hidden);
