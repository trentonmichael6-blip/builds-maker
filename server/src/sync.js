/**
 * Sync: each thing a person saved is one row, and every push gets a new revision
 * number. A browser sends what changed since the revision it last saw, and gets back
 * what other browsers changed.
 */
export const KINDS = ['loadout', 'tag', 'wishlist', 'match', 'score', 'draft'];
const MAX_VALUE = 60_000;
const MAX_CHANGES = 400;
export const MAX_ROWS = 6000;
export const MAX_BYTES = 6_000_000;

/** Returns the clean list of changes, or a message saying what is wrong. */
export function readChanges(list) {
  if (!Array.isArray(list) || list.length > MAX_CHANGES) {
    return 'That is too much to sync at once.';
  }
  const out = [];
  for (const c of list) {
    if (
      !KINDS.includes(c?.kind) ||
      typeof c.key !== 'string' ||
      !/^[\w:./-]{1,120}$/.test(c.key) ||
      !(c.value === null || (typeof c.value === 'string' && c.value.length > 0))
    ) {
      return 'That sync was not readable.';
    }
    if (c.value !== null && c.value.length > MAX_VALUE) {
      return 'One of your saved items is too big to sync.';
    }
    out.push([c.kind, c.key, c.value ?? '']);
  }
  return out;
}

/**
 * The write rules, in one statement so two browsers can't interleave:
 * - nobody else changed the row since this browser last looked: accept
 * - somebody did, and this is an edit: the edit wins
 * - somebody did, and this is a delete: keep their edit
 * - a browser joining for the first time never replaces what is saved, but it does
 *   bring back things it still has
 */
export const PUSH = `INSERT INTO sync (user, kind, key, value, rev)
  SELECT ?1, json_extract(j.value, '$[0]'), json_extract(j.value, '$[1]'), json_extract(j.value, '$[2]'),
    (SELECT rev FROM sync_state WHERE user = ?1)
  FROM json_each(?2) j WHERE true
  ON CONFLICT (user, kind, key) DO UPDATE SET value = excluded.value, rev = excluded.rev
  WHERE sync.value <> excluded.value AND (
    (?4 = 0 AND (sync.rev <= ?3 OR excluded.value <> '')) OR (?4 = 1 AND sync.value = ''))`;
