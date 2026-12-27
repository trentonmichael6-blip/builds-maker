import { Has, getHub } from 'app/challenge/client';
import { communityOnline } from 'app/community/client';
import { useEffect, useState } from 'react';
import { useLocation } from 'react-router';

export interface MenuPage {
  to: string;
  text: string;
  /** Only for someone who is signed in */
  mine?: boolean;
  /** Stays out of the menus until there is something on it */
  needs?: keyof Has;
}

const builds = { to: '/builds', text: 'Builds' };
const wheel = { to: '/wheel', text: 'Exotic Wheel' };
const guns = { to: '/guns', text: 'Guns' };
const loadouts = { to: '/loadouts', text: 'My Loadouts' };
const start = { to: '/start', text: 'New to Destiny' };
const inventory = { to: '/inventory', text: 'Inventory', mine: true };
const today = { to: '/today', text: 'Today', mine: true };
export const setups: MenuPage = { to: '/setups', text: 'Setups', needs: 'setups' };

/** The main menu. Everything else is behind More. */
export const mainPages: MenuPage[] = [builds, wheel, guns, loadouts, start];
/** The first things under More for someone who is signed in */
export const gearPages: MenuPage[] = [inventory, today];

/**
 * Pages that belong together share a row of tabs, and only the first one is in a menu.
 */
export const families: MenuPage[][] = [
  [
    builds,
    { to: '/scroll', text: 'Scroll Builds' },
    { to: '/finder', text: 'Build Finder', mine: true },
  ],
  [
    wheel,
    { to: '/challenge', text: 'Weekly Challenge', needs: 'challenge' },
    { to: '/tested', text: 'Tested Builds', needs: 'tested' },
    { to: '/ideas', text: 'Build Ideas', needs: 'ideas' },
  ],
  [
    { ...loadouts, mine: true },
    { to: '/armor', text: 'Armor Picker', mine: true },
    { to: '/wishlist', text: 'Wishlist', mine: true },
    { to: '/matches', text: 'Match Log', mine: true },
    { to: '/tiers', text: 'Tier List', mine: true },
  ],
  [
    inventory,
    { to: '/drops', text: 'New Drops', mine: true },
    { to: '/organizer', text: 'Organizer', mine: true },
    { to: '/item-feed', text: 'Item Feed', mine: true },
  ],
  [
    today,
    { to: '/goals', text: 'Goals', mine: true },
    { to: '/vendors', text: 'Vendors', mine: true },
    { to: '/progress', text: 'Progress', mine: true },
    { to: '/records', text: 'Records', mine: true },
  ],
];

/** Every page that can be waiting for its first content, for the owner */
export const waitingPages = [...families.flat(), setups].filter((p) => p.needs);

/** The address without the account in front of it */
export const placeOf = (pathname: string) =>
  pathname.replace(/^\/\d+\/d[12](?=\/|$)/, '').replace(/\/$/, '') || '/';

/** The tabs a page has: its family, without what is empty or needs a sign-in. */
export function tabsFor(place: string, has: Has | undefined, signedIn: boolean) {
  const family = families.find((f) => f.some((p) => p.to === place));
  const shown = family?.filter(
    (p) => p.to === place || ((signedIn || !p.mine) && (!p.needs || Boolean(has?.[p.needs]))),
  );
  return shown && shown.length > 1 ? shown : [];
}

/** Which pages have something on them. Nothing until the server has answered. */
export function useHas() {
  const [has, setHas] = useState<Has>();
  // The answer is kept for a while, so asking again on each page costs nothing
  const { pathname } = useLocation();
  useEffect(() => {
    if (communityOnline) {
      // Without an answer those pages just stay out of the menu
      getHub().then(
        (h) => setHas(h.has),
        () => undefined,
      );
    }
  }, [pathname]);
  return has;
}
