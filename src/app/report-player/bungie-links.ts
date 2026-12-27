/**
 * Every address for reporting someone in the game. All of them are Bungie's own, and this is the
 * only place to change them. scripts/check-links.mjs checks that they still answer.
 */
export const bungieLinks = {
  history: 'https://www.bungie.net/en/Profile/GameHistory',
  evidence: 'https://safety.bungie.net/hc/requests/new?ticket_form_id=360000648352',
  guide:
    'https://safety.bungie.net/hc/en-us/articles/42347863077268-Report-Suspected-Cheating-and-Poor-Behavior',
};
const matchPage = 'https://www.bungie.net/en/PGCR/';

/** Bungie's page for one match, or undefined when that isn't a match number. */
export const matchLink = (id?: string) =>
  id !== undefined && /^\d{1,20}$/.test(id) ? matchPage + id : undefined;
