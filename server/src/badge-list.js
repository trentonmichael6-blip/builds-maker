/** Every badge, and how the rest of the server reads the title someone wears. */

/** `count` is one of the numbers `counts` reads */
export const BADGES = [
  {
    id: 'first-light',
    name: 'First Light',
    how: 'Post your first build',
    count: 'builds',
    need: 1,
  },
  { id: 'mad-scientist', name: 'Mad Scientist', how: 'Post 10 builds', count: 'builds', need: 10 },
  {
    id: 'remixer',
    name: 'Remixer',
    how: "Post 3 remixes of other people's builds",
    count: 'remixed',
    need: 3,
  },
  {
    id: 'copied-homework',
    name: 'Copied Homework',
    how: 'Get your builds remixed by 5 people',
    count: 'copied',
    need: 5,
  },
  {
    id: 'wheel-survivor',
    name: 'Wheel Survivor',
    how: 'Enter 5 Exotic Wheel weeks',
    count: 'weeks',
    need: 5,
  },
  {
    id: 'certified-menace',
    name: 'Certified Menace',
    how: 'Place in the top 5 of a week',
    count: 'placed',
    need: 1,
  },
  {
    id: 'guardian-approved',
    name: 'Guardian Approved',
    how: 'Get 50 upvotes from other people',
    count: 'upvotes',
    need: 50,
  },
  {
    id: 'as-seen',
    name: 'As Seen on GhostGrip',
    how: 'Get a build tested in a video',
    count: 'videos',
    need: 1,
  },
  {
    id: 'day-one',
    name: 'Day One',
    how: 'Join while the site is being tested',
    count: 'early',
    need: 1,
  },
  {
    id: 'x',
    name: 'Touched Grass? No.',
    how: 'Find all 3 secrets',
    count: 'found',
    need: 3,
    secret: true,
  },
];
/** What `found` can hold */
export const FINDS = ['a', 'b', 'c'];
export const known = new Map(BADGES.map((b) => [b.id, b]));
export const badgeName = (id) => known.get(id)?.name;
/** For any query that has the author as `u` */
export const WORN = '(SELECT title FROM badge_state WHERE user = u.id) AS worn';
