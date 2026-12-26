/** What the episode page keeps in this browser, without anything that can't be right. */
const isObject = (x: unknown): x is Record<string, unknown> =>
  typeof x === 'object' && x !== null && !Array.isArray(x);

export interface Timer {
  /** When the clock was last started, or null while it stands still */
  since: number | null;
  /** Milliseconds from before that */
  before: number;
  /** He counts down from 5 */
  down: boolean;
  /** Times the server doesn't have yet */
  unsaved: Record<string, number | null>;
}

export function readTimer(stored: unknown): Timer {
  const s = isObject(stored) ? stored : {};
  return {
    since: typeof s.since === 'number' ? s.since : null,
    before: typeof s.before === 'number' && s.before > 0 ? s.before : 0,
    down: s.down !== false,
    unsaved: Object.fromEntries(
      Object.entries(isObject(s.unsaved) ? s.unsaved : {}).filter(
        (e): e is [string, number | null] => e[1] === null || typeof e[1] === 'number',
      ),
    ),
  };
}

/** A text changed by hand, and what it was made from. */
export type Edits = Partial<Record<string, { text: string; from: string }>>;

export const readEdits = (stored: unknown): Edits =>
  Object.fromEntries(
    Object.entries(isObject(stored) ? stored : {}).filter(
      (e): e is [string, { text: string; from: string }] =>
        isObject(e[1]) && typeof e[1].text === 'string' && typeof e[1].from === 'string',
    ),
  );
