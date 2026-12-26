import { Look } from 'app/challenge/client';
import { act, read } from 'app/community/client';

export type Status = 'open' | 'picked' | 'filmed' | 'no';
export type ListName = 'top' | 'new' | 'picked' | 'filmed' | 'mine' | 'no' | 'hidden';

export interface Idea {
  id: string;
  title: string;
  text: string;
  status: Status;
  /** The YouTube link, once it is filmed */
  video: string;
  created: number;
  votes: number;
  myVote: boolean;
  /** Only sent to its author and the site owner */
  hidden: boolean;
  author: { id: string; name: string };
  build?: { id: string; title: string; look?: Look };
}
export interface Title {
  id: string;
  title: string;
  votes: number;
  status: Status;
}

export const getIdeas = (list: ListName, page = 0) =>
  read<{ ideas: Idea[]; more: boolean }>(`/ideas?list=${list}&page=${page}`);
export const getIdea = (id: string) =>
  read<{ idea: Idea }>(`/ideas/${encodeURIComponent(id)}`).then((r) => r.idea);
/** Open and picked ones, to spot a repeat while typing */
export const getTitles = () => read<{ titles: Title[] }>('/ideas/titles').then((r) => r.titles);
export const postIdea = (idea: { title: string; text: string; build: string }) =>
  act<{ id: string }>('POST', '/ideas', idea);
export const voteIdea = (id: string, on: boolean) =>
  act<{ votes: number; myVote: boolean }>('POST', `/ideas/${id}/vote`, { on });
export const markIdea = (id: string, status: Status, video?: string) =>
  act('PATCH', `/ideas/${id}`, { status, video });
export const hideIdea = (id: string, hidden: boolean) => act('PATCH', `/ideas/${id}`, { hidden });
export const deleteIdea = (id: string) => act('DELETE', `/ideas/${id}`);
