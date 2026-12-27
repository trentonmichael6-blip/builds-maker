/** The rules for short links. The server checks the same ones in server/src/traffic.js. */
export const slugRule = /^[a-z][a-z-]{0,18}\d{1,4}$/;
const pageRule =
  /^(?:builds|challenge|tested|wheel|ideas|setups|guns|scroll|start|learn|(?:builds|challenge)\/[\w-]{1,40}|creators\/\d{1,20}|guns\/[a-z\d-]{1,80})$/;

/** The page behind something typed or pasted: "builds/abc", or a full address on this site. */
export function readTarget(typed: string, site: string): string | undefined {
  let path = typed.trim();
  if (path.startsWith(site)) {
    path = path.slice(site.length);
  }
  path = path
    .replace(/[?#].*$/, '')
    .replace(/^\//, '')
    .replace(/^\d+\/d2\//, '') // someone's own signed-in address
    .replace(/\/$/, '');
  return pageRule.test(path) ? path : undefined;
}

/** ep12 when the last one was ep11. */
export function nextSlug(slugs: readonly string[]) {
  const last = Math.max(0, ...slugs.map((s) => Number(/^ep(\d{1,4})$/.exec(s)?.[1] ?? 0)));
  return `ep${last + 1}`;
}

/** Bungie names end in a number, which nobody says out loud. */
export const shortName = (name: string) => name.replace(/#\d{1,4}$/, '');

/** Where a post goes, and the tags that go with it. Same names as in server/src/stats.js. */
export const places = {
  youtube: { name: 'YouTube video', source: 'youtube', medium: 'video' },
  shorts: { name: 'YouTube Shorts', source: 'youtube', medium: 'shorts' },
  tiktok: { name: 'TikTok', source: 'tiktok', medium: 'social' },
  discord: { name: 'Discord', source: 'discord', medium: 'chat' },
  x: { name: 'X', source: 'x', medium: 'social' },
} as const;
export type Place = keyof typeof places;

/** "Cayde tribute!" on TikTok is cayde-tribute-tiktok, or -2 when that is taken. */
export function postName(label: string, place: Place, taken: readonly string[]) {
  const words = label
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^a-z\d]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 26)
    .replace(/-$/, '');
  const name = words ? `${words}-${place}` : place;
  let n = 1;
  while (taken.includes(n > 1 ? `${name}-${n}` : name)) {
    n++;
  }
  return n > 1 ? `${name}-${n}` : name;
}

/**
 * The address to post. Builds use the server's page, since chat apps show its picture.
 * `api` is empty when there is no server.
 */
export function postUrl(
  post: { name: string; source: string; target: string },
  site: string,
  api: string,
) {
  const place = Object.hasOwn(places, post.source) ? places[post.source as Place] : undefined;
  const build = /^builds\/([\w-]+)$/.exec(post.target)?.[1];
  const page = api && build && build !== 'new' ? `${api}/b/${build}` : site + post.target;
  const tags = new URLSearchParams({
    utm_source: place?.source ?? post.source,
    utm_medium: place?.medium ?? 'social',
    utm_campaign: post.name,
  });
  return `${page}?${tags}`;
}
