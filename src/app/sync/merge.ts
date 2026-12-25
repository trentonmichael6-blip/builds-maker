/** The pure part of sync: what changed here, and what to do with what comes back. */
export type Entries = Map<string, string>;
/** What the server had last time, as entry to fingerprint */
export type Shadow = Record<string, string>;

export interface Change {
  id: string;
  value: string | null;
}

/** A short fingerprint, so the last synced copy doesn't have to be kept twice. */
export function fingerprint(s: string) {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

const kindOf = (id: string) => id.slice(0, id.indexOf('|'));

/**
 * Did this browser lose its data instead of the person deleting it? Browsers can clear
 * storage on their own, and that must never empty the saved copy.
 */
export function lostData(entries: Entries, shadow: Shadow) {
  const had = Object.groupBy(Object.keys(shadow), kindOf);
  const have = new Set([...entries.keys()].map(kindOf));
  return Object.entries(had).some(([kind, ids]) => ids.length >= 3 && !have.has(kind));
}

export function findChanges(entries: Entries, shadow: Shadow): Change[] {
  const changes: Change[] = [];
  for (const [id, value] of entries) {
    if (shadow[id] !== fingerprint(value)) {
      changes.push({ id, value });
    }
  }
  for (const id of Object.keys(shadow)) {
    if (!entries.has(id)) {
      changes.push({ id, value: null });
    }
  }
  return changes;
}

/** Split into requests the server will take. */
export function chunk(changes: Change[], maxItems = 300, maxChars = 900_000) {
  const out: Change[][] = [[]];
  let size = 0;
  for (const c of changes) {
    const n = (c.value?.length ?? 0) + c.id.length + 40;
    if (out.at(-1)!.length && (out.at(-1)!.length >= maxItems || size + n > maxChars)) {
      out.push([]);
      size = 0;
    }
    out.at(-1)!.push(c);
    size += n;
  }
  return out;
}

const editedAt = (value: string | undefined) => {
  try {
    return (JSON.parse(value ?? '{}') as { lastUpdatedAt?: number }).lastUpdatedAt ?? 0;
  } catch {
    return 0;
  }
};

/**
 * Work out what to change here and what to remember. `sent` is how things were when the
 * push started, `current` is how they are now, since someone may have kept editing.
 */
export function settle({
  shadow,
  sent,
  current,
  pushed,
  rows,
  first,
}: {
  shadow: Shadow;
  sent: Entries;
  current: Entries;
  pushed: Change[];
  rows: Change[];
  first: boolean;
}) {
  const next: Shadow = { ...shadow };
  const remember = (id: string, value: string | null) => {
    if (value === null) {
      delete next[id];
    } else {
      next[id] = fingerprint(value);
    }
  };
  for (const c of pushed) {
    remember(c.id, c.value);
  }
  const apply: Change[] = [];
  for (const row of rows) {
    remember(row.id, row.value);
    const here = current.get(row.id);
    if (here === (row.value ?? undefined) || here !== sent.get(row.id)) {
      continue; // already the same, or edited a moment ago and about to be sent
    }
    // Joining with a newer copy of a loadout: keep it, and send it next time
    if (first && row.id.startsWith('loadout|') && editedAt(here) > editedAt(row.value ?? '{}')) {
      continue;
    }
    apply.push(row);
  }
  return { shadow: next, apply };
}
