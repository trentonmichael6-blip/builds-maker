import { Challenge } from 'app/challenge/client';
import { plural } from 'app/challenge/places';

/** What came out of a challenge, in one line. `placed` is how many builds are in the top 5. */
export function headline(
  c: Pick<Challenge, 'over' | 'won'> & { entries: readonly unknown[] },
  placed: number,
) {
  if (!c.over) {
    return placed ? 'Standings right now' : c.entries.length ? 'No votes yet' : 'No entries yet';
  }
  if (!placed) {
    return c.won
      ? "The builds that placed aren't on the site anymore"
      : c.entries.length
        ? 'No votes came in, so nothing placed'
        : 'Nobody entered this one';
  }
  return placed < 5
    ? `${plural(placed, 'build')} placed, so ${placed} ${placed === 1 ? 'is' : 'are'} being tested`
    : c.entries.length > 5
      ? `The top 5 out of ${c.entries.length} entries`
      : 'The top 5';
}
