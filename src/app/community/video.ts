/** What we can play inside a build page. Only YouTube is embedded. */
export interface Video {
  id: string;
  /** Tall video, like a Short */
  tall: boolean;
}

/** Read the video out of any normal YouTube link. Anything else gives undefined. */
export function youtube(link: string | undefined): Video | undefined {
  let url;
  try {
    url = new URL(link ?? '');
  } catch {
    return undefined;
  }
  if (url.protocol !== 'https:' || url.username || url.password || url.port) {
    return undefined;
  }
  const host = url.hostname.replace(/^(?:www|m)\./, '');
  const path = url.pathname.split('/').filter(Boolean);
  let id: string | null | undefined;
  if (host === 'youtu.be') {
    id = path[0];
  } else if (host === 'youtube.com') {
    id = path[0] === 'watch' ? url.searchParams.get('v') : path[1];
    if (!['watch', 'shorts', 'live', 'embed'].includes(path[0])) {
      return undefined;
    }
  }
  return id && /^[\w-]{11}$/.test(id) ? { id, tall: path[0] === 'shorts' } : undefined;
}

export const embedUrl = (v: Video, autoplay: boolean) =>
  `https://www.youtube-nocookie.com/embed/${v.id}?rel=0&playsinline=1${autoplay ? '&autoplay=1' : ''}`;
