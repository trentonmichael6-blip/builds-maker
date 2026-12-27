import { act, read } from 'app/community/client';

export interface Badge {
  id: string;
  name: string;
  how: string;
  /** How many it takes */
  need: number;
  /** Signed in only: how far along they are, and when they got it */
  now?: number;
  created?: number;
}
export interface MyBadges {
  badges: Badge[];
  title?: string;
  /** null: nothing picked, so the newest ones show */
  shown?: string[] | null;
}
export interface OwnerBadges {
  /** When testing ended. null: it hasn't. */
  ends: number | null;
  badges: { id: string; name: string }[];
  people: { id: string; name: string; badges: string[] }[];
}
export type ShownBadge = Pick<Badge, 'id' | 'name' | 'how' | 'created'>;

export const SHOWN = 3;
export const getBadges = () => read<MyBadges>('/badges');
export const getBadgesOf = (id: string) =>
  read<{ shown: ShownBadge[]; count: number }>(`/badges/${encodeURIComponent(id)}`);
export const saveBadges = (p: { title: string; shown: string[] | null }) =>
  act('PUT', '/badges', p);
export const findPeople = (q: string) =>
  act<OwnerBadges>('GET', `/badges/owner?${new URLSearchParams({ q }).toString()}`);
export const giveBadge = (user: string, badge: string, on: boolean) =>
  act('PUT', `/badges/owner/${user}`, { badge, on });
export const endTesting = (ends: number | null) => act('PUT', '/badges/owner/testing', { ends });
