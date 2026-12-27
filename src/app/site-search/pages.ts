import { communityOnline } from 'app/community/client';
import { guides } from 'app/learn/guides';
import { plain } from './fuzzy';

const page = (to: string, title: string, about: string, more = '') => ({
  to,
  title,
  about,
  name: plain(title),
  more: plain(more),
});

/** Every page worth finding, with other words people use for it. */
export const pages = [
  page('/builds', 'Builds', 'Builds people posted, with votes', 'top popular community loadouts'),
  page(
    '/start',
    'New to Destiny',
    '3 questions, then an easy build and what to do first',
    'beginner new player light starter guide help first week checklist',
  ),
  page('/builds?beginner', 'Beginner builds', 'Easy to get, easy to play', 'starter free f2p'),
  ...guides.map((g) => page(`/learn/${g.id}`, g.title, g.description, 'basics beginner guide')),
  page('/guns', 'Guns', 'Every gun, its best rolls and where to get it', 'weapons god rolls perks'),
  page('/scroll', 'Scroll Builds', 'Builds one at a time, like a feed', 'feed tiktok swipe videos'),
  page('/challenge', 'Weekly Challenge', "This week's exotic and the top 5", 'contest vote week'),
  page('/wheel', 'Exotic Wheel', 'Spin for a random exotic', 'random spin roulette'),
  page('/tested', 'Tested Builds', 'Builds tested on video, with scores', 'results season reviews'),
  page('/ideas', 'Build Ideas', 'Vote on what gets built next', 'suggest request'),
  page('/badges', 'Titles and Badges', 'What you can earn here', 'badge title reward achievement'),
  page(
    '/setups',
    'Setups',
    'PC and console settings people play with',
    'sensitivity dpi fov specs',
  ),
  page('/inventory', 'Inventory', 'Your gear. Needs a sign-in.', 'vault items characters'),
  page('/loadouts', 'My Loadouts', 'Your saved loadouts. Needs a sign-in.', 'equip dim'),
  page('/finder', 'Build Finder', 'Builds from what you own. Needs a sign-in.', 'generate'),
  page(
    '/armor',
    'Armor Picker',
    'Armor for the stats you want. Needs a sign-in.',
    'optimizer stats',
  ),
  page('/goals', 'Goals', 'Quests, bounties and catalysts. Needs a sign-in.', 'catalyst progress'),
  page('/today', 'Today', 'What is on right now. Needs a sign-in.', 'reset nightfall xur'),
  page('/wishlist', 'Wishlist', 'Gear you still want. Needs a sign-in.', 'farm'),
  page(
    '/matches',
    'Match Log',
    'Your record with a build. Needs a sign-in.',
    'kd stats overlay obs',
  ),
  page(
    '/faq',
    'FAQ',
    'What this is, if it is safe, and how things work',
    'help questions safe how',
  ),
  page('/contact', 'Contact', 'How to reach the owner', 'email help business'),
  ...(communityOnline
    ? [page('/bug', 'Report a bug', 'Tell us what broke', 'problem broken')]
    : []),
  page('/privacy', 'Privacy', 'What is saved, and how to delete it', 'delete account data'),
  page('/terms', 'Terms', 'The rules for using the site', 'rules legal'),
  page('/cookies', 'Cookie settings', 'What YouTube may load', 'youtube'),
  page('/settings', 'Settings', 'Language, sounds and layout', 'theme language options'),
  page('/about', 'About', 'Who made what', 'credits dim'),
];
