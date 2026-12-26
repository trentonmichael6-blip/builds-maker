import { Match, enoughMatches } from './match-stats';

/** "1:04:09", and never less than zero */
export function clock(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const two = (n: number) => String(n).padStart(2, '0');
  const hours = Math.floor(s / 3600);
  return `${hours ? `${hours}:` : ''}${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`;
}

/** "1 h 20 min" */
export function lasted(ms: number) {
  const min = Math.max(1, Math.round(ms / 60_000));
  const [h, m] = [Math.floor(min / 60), min % 60];
  return [h && `${h} h`, (m || !h) && `${m} min`].filter(Boolean).join(' ');
}

export const matchCount = (n: number) => `${n} ${n === 1 ? 'match' : 'matches'}`;

export const day = (time: number) =>
  new Date(time).toLocaleDateString(undefined, { dateStyle: 'medium' });

/** Said on every result, so a lucky evening isn't sold as proof. */
export const caution = (n: number) =>
  n < enoughMatches
    ? `Only ${matchCount(n)}. Too few to prove anything.`
    : `${matchCount(n)} from one session. A good or bad day can still change this a lot.`;

export const matchResult = (m: Match) =>
  m.won === undefined ? (m.finished ? 'Finished' : 'Left early') : m.won ? 'Win' : 'Loss';
