import { communityOnline } from 'app/community/client';

/**
 * Totals for the owner: how many visits, from where, and which builds get looked at. One small
 * message per visit and per build, with no ID in it, and nothing is saved in the visitor's browser.
 */
const send = (what: object) =>
  navigator.sendBeacon?.(`${$BUILDS_API_URL}/count`, JSON.stringify(what));

const ownerKey = 'bm-owner';
/** The owner's own visits would only blur the numbers. Remembered, so it holds signed out too. */
export function isOwner() {
  try {
    const session = JSON.parse(localStorage.getItem('bm-session') ?? 'null') as {
      user?: { admin?: boolean };
    } | null;
    if (session?.user?.admin) {
      localStorage.setItem(ownerKey, 'true');
      return true;
    }
    return !session && localStorage.getItem(ownerKey) !== null;
  } catch {
    return false;
  }
}

const robot = /bot|crawl|spider|headless|preview/i;
export const counting = () => communityOnline && !robot.test(navigator.userAgent) && !isOwner();

/** Page names for totals: the kind of page, never which account it was. */
export function pageKind(path: string) {
  const [first, second] = path
    .replace(/^\/?(?:\d+\/d\d\/)?/, '')
    .split('/')
    .filter(Boolean);
  const one: Partial<Record<string, string>> = {
    builds: 'build',
    guns: 'gun',
    challenge: 'results',
  };
  return (second && first && one[first]) || first || 'builds';
}

/** Splits the tags off an address. */
export function readTags(href: string) {
  const url = new URL(href);
  const get = (name: string) => url.searchParams.get(`utm_${name}`)?.slice(0, 60) || undefined;
  const tags = { source: get('source'), medium: get('medium'), campaign: get('campaign') };
  const names = [...url.searchParams.keys()].filter((k) => k.startsWith('utm_'));
  for (const name of names) {
    url.searchParams.delete(name);
  }
  return { tags, tagged: names.length > 0, clean: url.pathname + url.search + url.hash };
}

const hostOf = (address: string) => URL.parse(address)?.hostname ?? '';

/** Builds this visit already counted */
const seen = new Set<string>();

/** Called once, before the app starts: counts the visit and tidies the address. */
export function countVisit() {
  const { tags, tagged, clean } = readTags(window.location.href);
  if (tagged) {
    window.history.replaceState(window.history.state, '', clean);
  }
  const path = window.location.pathname.slice($PUBLIC_PATH.length - 1);
  const [entry] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
  const from = hostOf(document.referrer);
  // Coming back from Bungie's sign-in or from another page of ours is still the same visit
  const shared = from !== '' && from === hostOf($BUILDS_API_URL ?? '');
  const inside = from === window.location.hostname || shared || /(?:^|\.)bungie\.net$/.test(from);
  const build = /^\/builds\/([\w-]+)/.exec(path)?.[1];
  if (shared && build) {
    seen.add(build); // the build's share page counted it
  }
  if (
    path.startsWith('/overlay/') ||
    (!tagged && (inside || (entry && entry.type !== 'navigate'))) ||
    !counting()
  ) {
    return;
  }
  const short = !tags.source && !from && /^\/[a-z][a-z-]{0,18}\d{1,4}\/?$/i.test(path);
  const open = () => send({ open: { ...tags, ...(short && { source: 'shortlink' }), from } });
  // Some browsers load a page early, before anyone looks at it
  if ((document as { prerendering?: boolean }).prerendering) {
    document.addEventListener('prerenderingchange', open, { once: true });
  } else {
    open();
  }
}

/** Someone looked at a build. Once per build until the page is loaded again. */
export function countBuildView(id: string) {
  if (!seen.has(id) && counting()) {
    seen.add(id);
    send({ build: id });
  }
}

/** Add one to a click total. The key is a video ID, or "subscribe" for the subscribe buttons. */
export function countClick(key: string) {
  if (counting()) {
    send({ key, page: pageKind(window.location.pathname.slice($PUBLIC_PATH.length - 1)) });
  }
}
