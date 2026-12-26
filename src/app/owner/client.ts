import { act, read } from 'app/community/client';

export interface Report {
  target: string;
  kind: 'builds' | 'comments' | 'setups';
  reason: string;
  created: number;
  title: string | null;
  text: string | null;
  platform: string | null;
  /** A reported setup, as JSON text */
  setup: string | null;
  /** The build a comment is on, or the build itself */
  build: string | null;
  hidden: number | null;
  author: string | null;
  name: string | null;
  creator: number;
}
export interface Person {
  id: string;
  name: string;
}
export interface Overview {
  counts: Record<
    | 'people'
    | 'newPeople'
    | 'builds'
    | 'newBuilds'
    | 'hidden'
    | 'comments'
    | 'newComments'
    | 'setups'
    | 'reported',
    number
  >;
  banned: Person[];
  creators: Person[];
  comments: {
    id: string;
    text: string;
    created: number;
    hidden: boolean;
    build: string;
    title: string;
    author: string;
    name: string;
  }[];
}

export const getOverview = () => read<Overview>('/owner');
export const getReports = () => read<{ reports: Report[] }>('/reports').then((r) => r.reports);
/** Hiding or showing something also clears its reports. */
export const hide = (kind: Report['kind'], id: string, hidden: boolean) =>
  act('PATCH', `/${kind}/${id}`, { hidden });
export const ban = (id: string, on: boolean) => act('POST', `/ban/${id}`, { on });
