/**
 * Everything saved in the browser and loaded from outside. The Privacy page shows this list, and
 * list.test.ts fails when the code saves something that isn't on it.
 */
export interface Kept {
  what: string;
  why: string;
  /** Names in localStorage. A name that ends in - stands for all that start with it. */
  keys: string[];
}

/** The site needs these to do what someone asked it to do. */
export const kept: Kept[] = [
  {
    what: 'Your sign-in',
    why: 'Your Bungie sign-in, your sign-in here, which account you use, and where to go after signing in.',
    keys: [
      'authorization',
      'authorizationState',
      'returnPath',
      'bm-session',
      'dim-last-membership-id',
      'dim-last-destiny-version',
    ],
  },
  {
    what: 'Your gear and the item list',
    why: 'Your inventory, loadouts and tags, Bungie’s item list, wish lists and perk notes, so pages load faster.',
    keys: [
      'd1-manifest-version',
      'd2-manifest-version',
      'd2-manifest-auto-reload',
      'clarityDescriptionVersion',
    ],
  },
  {
    what: 'Things you make here',
    why: 'Your wishlist, goals, first week checklist, loadout scores, match log, build drafts, wheel spins and video notes.',
    keys: [
      'bm-wishlist',
      'bm-first-week',
      'bm-goals',
      'bm-goal-session',
      'bm-loadout-scores',
      'bm-match-log',
      'bm-build-drafts',
      'bm-build-form',
      'bm-wheel',
      'bm-episode-text-',
      'bm-episode-time-',
    ],
  },
  {
    what: 'Words you haven’t sent yet',
    why: 'What you typed in a form, so a refresh or a lost connection doesn’t erase it. Gone when you send it or close the tab.',
    keys: ['bm-typed-'],
  },
  {
    what: 'Your settings',
    why: 'Language, sounds, layout, sorting, aim, armor picker, thumbnail options and the picture you add there.',
    keys: [
      'dimLanguage',
      'bm-sounds',
      'bm-classic-inventory',
      'bm-sort-by-score',
      'bm-aim',
      'bm-armor-picker',
      'bm-thumbnail',
      'bm-thumbnail-face',
      'maxParallelCores',
    ],
  },
  {
    what: 'Keeping features working',
    why: 'Sync status, unread notifications, your match results, progress toward badges, and overlay updates that haven’t been sent yet.',
    keys: [
      'bm-sync',
      'bm-sync-shadow',
      'bm-notes',
      'bm-results',
      'bm-overlay-unsent',
      'bm-extras',
      'dim-api-enabled',
      'dimApiToken',
    ],
  },
  {
    what: 'What you’ve already seen',
    why: 'The day you first visited, the last layout of the home page, and notices you’ve read or hid, so they don’t repeat.',
    keys: [
      'bm-first-day',
      'bm-home-top',
      'bm-hide-start',
      'warned-no-sync',
      'dim-changelog-viewed-version',
    ],
  },
  {
    what: 'That you run this site',
    why: 'Only in the site owner’s browser, so their own visits aren’t counted.',
    keys: ['bm-owner'],
  },
  {
    what: 'Stream Deck',
    why: 'Whether it’s on and its pairing key. Only if you turn it on.',
    keys: ['stream-deck-enabled', 'stream-deck-auth'],
  },
  {
    what: 'Your cookie settings',
    why: 'What you said about YouTube, for 6 months.',
    keys: ['bm-consent'],
  },
  {
    what: 'A copy of the site',
    why: 'Its files and lettering, so it opens faster and works with a bad connection.',
    keys: [],
  },
];
