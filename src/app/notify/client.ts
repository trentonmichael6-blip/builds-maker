import { act, signedOut } from 'app/community/client';

export const kinds = {
  comment: 'Comments on your builds',
  reply: 'Replies to your comments',
  follow: 'New followers',
  post: 'Builds from people you follow',
  votes: 'Upvote milestones',
  featured: 'Your build was featured',
  challenge: 'The weekly challenge',
  tested: 'Your build was tested in a video',
  idea: 'Your idea was picked or filmed',
  remix: 'Remixes of your builds',
  badge: 'New badges',
} as const;
export type Kind = keyof typeof kinds;

export interface Note {
  /** Rows in this group. Challenge news has none. */
  ids: number[];
  kind: Kind | 'won';
  what?: 'start' | 'ending' | 'results' | 'picked' | 'filmed';
  build?: { id: string; title: string };
  challenge?: { id: string; title: string };
  /** The build idea this is about */
  idea?: { id: string; title: string };
  /** Names of the badges they got */
  badges?: string[];
  /** Up to three of the people involved */
  people: { id: string; name: string }[];
  /** How many different people */
  names: number;
  /** The upvote milestone, or the place in a challenge */
  n: number;
  count: number;
  text?: string;
  at: number;
  read: boolean;
}

/** Only people who already use the community have anything waiting. */
export const canHaveNotes = () => !signedOut() && localStorage.getItem('bm-session') !== null;

export const getUnread = () => act<{ unread: number }>('GET', '/notes/count');
export const getNotes = () => act<{ notes: Note[]; off: Kind[] }>('GET', '/notes');
/** No note means all of them */
export const markRead = (note?: Note) =>
  act<{ unread: number }>(
    'POST',
    '/notes/read',
    note ? { ids: note.ids, seen: note.ids.length ? undefined : note.at } : {},
  );
export const saveOff = (off: Kind[]) => act('PUT', '/notes/settings', { off });
