import { act } from 'app/community/client';
import { Beginner } from 'app/community/types';

/** What Bungie's data says about a build's gear */
export interface Found {
  hard: string[];
  unsure: string[];
  needs: string[];
}
export interface Asked {
  sheet: Beginner | null;
  /** The owner said yes */
  ok: boolean;
  found: Found;
}
export interface BeginnerList {
  /** What nobody has made yet */
  missing: { classType: number; kind: 'PvE' | 'PvP'; free: boolean }[];
  asked: {
    build: string;
    title: string;
    version: string;
    class: number;
    name: string;
    ok: boolean;
    sheet: Beginner;
    found: Found;
  }[];
}
export const getAsked = (build: string) => act<Asked>('GET', `/beginner/${build}`);
export const askBeginner = (
  build: string,
  sheet: {
    why: string;
    needs: string[];
    free: boolean;
    simple: boolean;
    swaps: Record<number, string>;
  },
) => act<{ live: boolean }>('PUT', `/beginner/${build}`, sheet);
export const dropBeginner = (build: string) => act('DELETE', `/beginner/${build}`);
export const listBeginner = () => act<BeginnerList>('GET', '/beginner');
export const judgeBeginner = (build: string, on: boolean) =>
  act('POST', `/beginner/${build}`, { on });
