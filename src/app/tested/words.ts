import { Challenge } from 'app/challenge/client';
import { plural } from 'app/challenge/places';
import { Count, TestedBuild, TestedChange } from './client';

/** What came out of a challenge, in one line. `placed` is how many builds are in the top 5. */
export function headline(
  c: Pick<Challenge, 'over' | 'won'> & { entries: readonly unknown[] },
  placed: number,
  filmed = false,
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
  const were = placed === 1 ? (filmed ? 'was' : 'is being') : filmed ? 'were' : 'are being';
  return placed < 5
    ? `${plural(placed, 'build')} got votes, so ${placed} ${were} tested`
    : c.entries.length > 5
      ? `The top 5 out of ${c.entries.length} entries`
      : 'The top 5';
}

/** Bungie names end in a number that doesn't belong in a title. */
export const shortName = (name: string) => name.replace(/#\d{1,4}$/, '');

/** 75 is 1:15, 3675 is 1:01:15 */
export function clock(seconds: number) {
  const [h, m, s] = [Math.floor(seconds / 3600), Math.floor((seconds % 3600) / 60), seconds % 60];
  const two = (n: number) => String(n).padStart(2, '0');
  return h ? `${h}:${two(m)}:${two(s)}` : `${m}:${two(s)}`;
}
/** The other way around. Undefined when it isn't a time. */
export function seconds(typed: string) {
  const parts = /^(?:(\d{1,2}):)?(\d{1,3}):([0-5]\d)$/.exec(typed.trim());
  if (!parts || (parts[1] && Number(parts[2]) > 59)) {
    return undefined;
  }
  return Number(parts[1] ?? 0) * 3600 + Number(parts[2]) * 60 + Number(parts[3]);
}

/** "12 matches, 8 wins, 1.64 K/D". Only the parts that are filled in. */
export function record(b: Pick<TestedBuild, Count>) {
  return [
    b.matches !== null && plural(b.matches, 'match', 'matches'),
    b.wins !== null && plural(b.wins, 'win'),
    b.k !== null && b.d !== null
      ? `${(b.k / Math.max(b.d, 1)).toFixed(2)} K/D`
      : b.k !== null && plural(b.k, 'kill'),
    b.a !== null && plural(b.a, 'assist'),
  ]
    .filter(Boolean)
    .join(', ');
}

/** Builds with the same points share a position: 1, 2, 2, 4. */
export const positions = (rows: readonly { points: number }[]) =>
  rows.map((r) => rows.findIndex((x) => x.points === r.points) + 1);

/** A build's ID out of its link, or the ID itself. */
export function buildId(typed: string) {
  const id = /\/builds\/(\w+)\/?(?:[?#].*)?$/.exec(typed.trim())?.[1] ?? typed.trim();
  return /^\w{4,40}$/.test(id) ? id : undefined;
}

/** What to show of a tested week: once some builds have a score, the rest isn't there to see yet. */
export function testedOnly(builds: TestedBuild[]) {
  const done = builds.filter((b) => b.score !== null || b.verdict);
  return done.length ? done : builds;
}

// ---- The owner's form: everything is typed as text --------------------------------

export const counts: Count[] = ['matches', 'wins', 'k', 'd', 'a'];
export type Field = 'score' | 'verdict' | 'start' | Count;
export interface Edits {
  [build: string]: Partial<Record<Field, string>>;
}

export function typed(b: TestedBuild, field: Field) {
  const value = b[field];
  return value === null ? '' : field === 'start' ? clock(value as number) : String(value);
}

/** Only what differs from what is saved, or a message about what can't be read. */
export function changes(
  builds: readonly TestedBuild[],
  edits: Edits,
): string | NonNullable<TestedChange['builds']> {
  const out: NonNullable<TestedChange['builds']> = [];
  for (const b of builds) {
    const set: Partial<Record<Field, string | number | null>> = {};
    for (const [key, raw] of Object.entries(edits[b.build.id] ?? {})) {
      const field = key as Field;
      const text = raw.trim();
      if (text === typed(b, field)) {
        continue;
      }
      const value =
        field === 'verdict'
          ? text
          : text === ''
            ? null
            : field === 'start'
              ? seconds(text)
              : Number(text.replace(',', '.'));
      if (value === undefined || Number.isNaN(value)) {
        return field === 'start'
          ? `Type the start time of ${b.build.title} like 4:05.`
          : `"${text}" isn't a number. Check ${b.build.title}.`;
      }
      set[field] = value;
    }
    if (Object.keys(set).length) {
      out.push({ build: b.build.id, ...set } as (typeof out)[number]);
    }
  }
  return out;
}
