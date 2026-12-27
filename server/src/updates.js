/**
 * Big site updates, for Discord. Add one at the top when something people will care about goes live.
 * It is posted once, about 15 minutes after the publish. Ones older than a week are never posted.
 *
 *   { id: 'search', date: '2026-12-26', title: 'Search the site', text: 'One or two short lines.', path: 'search' }
 *
 * `id` is never reused. `path` is a page on the site, without the first slash.
 */
export const UPDATES = [
  {
    id: 'badges',
    date: '2026-12-27',
    title: 'Titles and badges',
    text: 'Earn badges for posting, remixing and surviving the Exotic Wheel. Wear one as a title beside your name. Day One is for everyone who joins while we are testing.',
    path: 'badges',
  },
  {
    id: 'remix',
    date: '2026-12-26',
    title: 'Remix any build',
    text: 'Press Remix on a build to make your own version. Change the gear, post it, and it credits the original with a link. The creator hears about it.',
    path: 'builds',
  },
  {
    id: 'new-to-destiny',
    date: '2026-12-26',
    title: 'New to Destiny? Start here',
    text: 'Three quick questions, then an easy build and what to do first. Plus short guides in plain English and a first-week checklist.',
    path: 'start',
  },
];
