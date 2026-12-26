import { act, communityOnline, read } from 'app/community/client';
import { Build } from 'app/community/types';

export interface SiteVideo {
  /** YouTube's 11 character ID */
  id: string;
  title: string;
  published: number;
  /** A Short */
  tall: boolean;
  pinned: boolean;
  /** Only sent to the person whose videos they are */
  hidden?: boolean;
  manual?: boolean;
}
export interface Channel {
  /** Starts with UC */
  id: string;
}
/** What goes on top of Builds and Today. */
export interface Home {
  owner: { id: string; name: string } | null;
  channel: Channel | null;
  latest: SiteVideo | null;
  /** The owner's own builds that have a video, newest first */
  builds: Build[];
}
export interface ShortLink {
  slug: string;
  /** A page on this site, without the first slash: "challenge/abc" or "builds/abc" */
  target: string;
  video: string;
  label: string;
  created: number;
  visits: number;
  /** In the last 7 days */
  visitsWeek: number;
  /** Clicks to this link's video from anywhere on the site */
  clicks: number;
  clicksWeek: number;
}

let home: { at: number; data: Promise<Home> } | undefined;
/** Kept for five minutes, since people go back to these pages a lot. */
export function getHome() {
  if (!home || Date.now() - home.at > 5 * 60_000) {
    const mine = { at: Date.now(), data: read<Home>('/home') };
    mine.data.catch(() => {
      if (home === mine) {
        home = undefined;
      }
    });
    home = mine;
  }
  return home.data;
}
export const forgetHome = () => {
  home = undefined;
};

export const watchUrl = (id: string, start?: number | null) =>
  `https://www.youtube.com/watch?v=${id}${start ? `&t=${start}s` : ''}`;
export const subscribeUrl = (c: Channel) =>
  `https://www.youtube.com/channel/${c.id}?sub_confirmation=1`;

/** Add one to a click total. The key is a video ID, or "subscribe" for the subscribe buttons. */
export function countClick(key: string) {
  let admin = false;
  try {
    admin = Boolean(
      (JSON.parse(localStorage.getItem('bm-session') ?? 'null') as { user?: { admin?: boolean } })
        ?.user?.admin,
    );
  } catch {}
  // The owner's own clicks would only blur the numbers
  if (communityOnline && !admin) {
    navigator.sendBeacon?.(`${$BUILDS_API_URL}/count`, JSON.stringify({ key }));
  }
}

/** For a link that leaves for YouTube. The wheel button opens links too. */
export const counted = (key: string) => ({
  onClick: () => countClick(key),
  onAuxClick: (e: { button: number }) => {
    if (e.button === 1) {
      countClick(key);
    }
  },
});

/**
 * Opens a short link: counts the visit and says where it goes. Undefined when there isn't one, and
 * an error when the server can't be reached.
 */
export const openLink = (slug: string) =>
  read<{ target: string }>(`/links/${encodeURIComponent(slug)}`).then(
    (r) => r.target,
    (e) => {
      if ((e as { status?: number }).status === 404) {
        return undefined;
      }
      throw e;
    },
  );
export interface LinkTotals {
  links: ShortLink[];
  /** Clicks on the subscribe buttons */
  subscribe: { clicks: number; clicksWeek: number };
}
export const getTotals = () => act<LinkTotals>('GET', '/links');
export const listLinks = () => getTotals().then((r) => r.links);
export const saveLink = (l: Pick<ShortLink, 'slug' | 'target' | 'video' | 'label'>) =>
  act('PUT', `/links/${encodeURIComponent(l.slug)}`, l);
export const deleteLink = (slug: string) => act('DELETE', `/links/${encodeURIComponent(slug)}`);

/** A creator's own link. The server only takes well-known places. */
export interface PageLink {
  label: string;
  url: string;
}
export interface PageVideos {
  channel: Channel | null;
  /** The one to lead with comes first */
  videos: SiteVideo[];
  links: PageLink[];
  /** This is the site owner's page */
  owner: boolean;
}
export const getVideos = (user: string) => read<PageVideos>(`/videos/${encodeURIComponent(user)}`);
/** Your own channel. An empty link takes it off. */
export const saveChannel = (url: string) => act<PageVideos>('PUT', '/videos', { url });
export const addVideo = (url: string, title: string) => act('POST', '/videos', { url, title });
export const changeVideo = (id: string, change: { hidden?: boolean; pinned?: boolean }) =>
  act('PATCH', `/videos/${id}`, change);
/** Only for ones added by hand. The channel's own videos can be hidden. */
export const removeVideo = (id: string) => act('DELETE', `/videos/${id}`);
export const savePageLinks = (links: PageLink[]) => act('PUT', '/videos/links', { links });
