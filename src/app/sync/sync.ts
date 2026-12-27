import { Loadout } from '@destinyitemmanager/dim-api-types';
import { accountsSelector } from 'app/accounts/selectors';
import { communityOnline, ensureSession, pushSync } from 'app/community/client';
import { Build } from 'app/community/types';
import { readOtherTabs } from 'app/dim-api/actions';
import { profilesSynced } from 'app/dim-api/basic-actions';
import { DimApiState } from 'app/dim-api/reducer';
import { MatchLog, emptyLog } from 'app/matches/match-stats';
import { RootState, ThunkResult } from 'app/store/types';
import { errorMessage } from 'app/utils/errors';
import { useLocalSetting, writeLocalSetting } from 'app/utils/local-setting';
import { WishlistEntry } from 'app/wishlist-tab/wishlist';
import { Change, Entries, Shadow, chunk, findChanges, lostData, settle } from './merge';

/** `on` is undefined until the person has answered. */
export interface SyncStatus {
  on?: boolean;
  /** Who the saved copy belongs to */
  user?: string;
  rev?: number;
  last?: number;
  error?: string;
}
const statusKey = 'bm-sync';
const shadowKey = 'bm-sync-shadow';
const noStatus: SyncStatus = {};
export const useSyncStatus = () => useLocalSetting<SyncStatus>(statusKey, noStatus);

const keys = {
  wishlist: 'bm-wishlist',
  score: 'bm-loadout-scores',
  match: 'bm-match-log',
  draft: 'bm-build-drafts',
};

function readLocal<T>(key: string, fallback: T): T {
  try {
    return (JSON.parse(localStorage.getItem(key) ?? 'null') as T) ?? fallback;
  } catch {
    return fallback;
  }
}
const setStatus = (change: Partial<SyncStatus>) =>
  writeLocalSetting(statusKey, { ...readLocal(statusKey, noStatus), ...change });

type Profile = DimApiState['profiles'][string];

/** Everything worth syncing, as one entry each. */
function collect(state: RootState, shadow: Shadow): Entries {
  const entries: Entries = new Map();
  const add = (kind: string, key: string | number, value: unknown) => {
    const json = JSON.stringify(value);
    if (/^[\w:./-]{1,120}$/.test(String(key)) && json.length < 60_000) {
      entries.set(`${kind}|${key}`, json);
    }
  };
  const mine = new Set(accountsSelector(state).map((a) => a.membershipId));
  for (const [profile, data] of Object.entries(state.dimApi.profiles)) {
    // Someone else may have used this browser
    const known = mine.has(profile.replace(/-d\d$/, ''));
    for (const [kind, things] of [
      ['loadout', data.loadouts],
      ['tag', data.tags],
    ] as const) {
      for (const [id, thing] of Object.entries(things ?? {})) {
        if (known || shadow[`${kind}|${profile}/${id}`]) {
          add(kind, `${profile}/${id}`, thing);
        }
      }
    }
  }
  for (const w of readLocal<WishlistEntry[]>(keys.wishlist, [])) {
    add('wishlist', w.hash, w);
  }
  for (const [id, score] of Object.entries(readLocal<Record<string, number>>(keys.score, {}))) {
    add('score', id, score);
  }
  for (const d of readLocal<Build[]>(keys.draft, [])) {
    add('draft', d.id, d);
  }
  const log = readLocal<MatchLog>(keys.match, emptyLog);
  for (const b of log.builds ?? []) {
    add('match', `b/${b.id}`, b);
  }
  for (const [id, m] of Object.entries(log.matches ?? {})) {
    add('match', `m/${id}`, m);
  }
  for (const [id, n] of Object.entries(log.notes ?? {})) {
    add('match', `n/${id}`, n);
  }
  return entries;
}

function updateList<T>(list: T[], changes: [string, unknown][], idOf: (x: T) => string) {
  const byId = new Map(list.map((x) => [idOf(x), x]));
  for (const [id, value] of changes) {
    if (value === null) {
      byId.delete(id);
    } else {
      byId.set(id, value as T);
    }
  }
  return [...byId.values()];
}
function updateRecord<T>(record: Record<string, T>, changes: [string, unknown][]) {
  const next = { ...record };
  for (const [id, value] of changes) {
    if (value === null) {
      delete next[id];
    } else {
      next[id] = value as T;
    }
  }
  return next;
}

/** Put changes from another browser in place. */
function applyChanges(changes: Change[]): ThunkResult {
  return async (dispatch, getState) => {
    const of = (kind: string, prefix = ''): [string, unknown][] =>
      changes
        .filter((c) => c.id.startsWith(`${kind}|${prefix}`))
        .map((c) => [
          c.id.slice(kind.length + 1 + prefix.length),
          c.value === null ? null : (JSON.parse(c.value) as unknown),
        ]);

    const profiles: DimApiState['profiles'] = {};
    const { dimApi } = getState();
    for (const [kind, field] of [
      ['loadout', 'loadouts'],
      ['tag', 'tags'],
    ] as const) {
      const byProfile = Map.groupBy(of(kind), ([key]) => key.slice(0, key.indexOf('/')));
      for (const [profile, list] of byProfile) {
        const old: Profile = profiles[profile] ??
          dimApi.profiles[profile] ?? {
            profileLastLoaded: 0,
            loadouts: {},
            tags: {},
            triumphs: [],
          };
        const local = list.map(([k, v]): [string, unknown] => [k.slice(profile.length + 1), v]);
        profiles[profile] = {
          ...old,
          [field]: updateRecord<Loadout | Profile['tags'][string]>(old[field], local),
        };
      }
    }
    if (Object.keys(profiles).length) {
      dispatch(profilesSynced(profiles));
    }

    const wishlist = of('wishlist');
    if (wishlist.length) {
      writeLocalSetting(
        keys.wishlist,
        updateList(readLocal<WishlistEntry[]>(keys.wishlist, []), wishlist, (w) => String(w.hash)),
      );
    }
    const scores = of('score');
    if (scores.length) {
      writeLocalSetting(keys.score, updateRecord(readLocal(keys.score, {}), scores));
    }
    const drafts = of('draft');
    if (drafts.length) {
      writeLocalSetting(
        keys.draft,
        updateList(readLocal<Build[]>(keys.draft, []), drafts, (d) => d.id),
      );
    }
    if (of('match').length) {
      const log = readLocal<MatchLog>(keys.match, emptyLog);
      writeLocalSetting(keys.match, {
        builds: updateList(log.builds ?? [], of('match', 'b/'), (b) => b.id),
        matches: updateRecord(log.matches ?? {}, of('match', 'm/')),
        notes: updateRecord(log.notes ?? {}, of('match', 'n/')),
      });
    }
  };
}

const row = (c: Change) => {
  const at = c.id.indexOf('|');
  return { kind: c.id.slice(0, at), key: c.id.slice(at + 1), value: c.value };
};

/** Tabs share the note of what was synced last, so they take turns. */
const oneTab = async (work: () => Promise<void>) =>
  'locks' in navigator ? navigator.locks.request('bm-sync', work) : work();

let running: Promise<void> | undefined;
let lastPull = 0;

/** Send what changed here and take what changed elsewhere. Safe to call often. */
export function syncNow(force = false): ThunkResult {
  return async (dispatch, getState) => {
    if (running) {
      return running;
    }
    running = oneTab(async () => {
      if (!communityOnline || !readLocal(statusKey, noStatus).on) {
        return;
      }
      // What another tab saved would look deleted here
      await dispatch(readOtherTabs());
      const state = getState();
      // Before this the loadouts just look missing
      if (!state.dimApi.profileLoadedFromIndexedDb || !accountsSelector(state).length) {
        return;
      }
      let status = readLocal(statusKey, noStatus);
      let shadow = readLocal<Shadow>(shadowKey, {});
      if (
        !force &&
        status.rev &&
        Date.now() - lastPull < 45_000 &&
        !findChanges(collect(state, shadow), shadow).length
      ) {
        return;
      }
      const { user } = await ensureSession();
      if (status.user && status.user !== user.id) {
        // A different person signed in here. Their lists replace the last person's.
        for (const key of Object.values(keys)) {
          writeLocalSetting(key, undefined);
        }
        status = { on: true };
        shadow = {};
      }

      for (let attempt = 0; attempt < 2; attempt++) {
        let sent = collect(getState(), shadow);
        if (lostData(sent, shadow)) {
          status = { ...status, rev: 0 };
          shadow = {};
          sent = collect(getState(), shadow);
        }
        const first = !status.rev;
        const pushed = findChanges(sent, shadow);
        // There is always at least one part, even with nothing to send
        const [head, ...rest] = chunk(pushed);
        const since = status.rev ?? 0;
        let result = await pushSync(since, first, head.map(row));
        for (const part of rest) {
          if (result.reset) {
            break;
          }
          result = await pushSync(since, first, part.map(row));
        }
        if (result.reset) {
          status = { ...status, rev: 0 };
          shadow = {};
          continue;
        }
        const settled = settle({
          shadow,
          sent,
          current: collect(getState(), shadow),
          pushed,
          rows: result.rows.map((r) => ({ id: `${r.kind}|${r.key}`, value: r.value })),
          first,
        });
        // Turned off while this was running
        if (!readLocal(statusKey, noStatus).on) {
          return;
        }
        await dispatch(applyChanges(settled.apply));
        writeLocalSetting(shadowKey, settled.shadow);
        lastPull = Date.now();
        setStatus({ user: user.id, rev: result.rev, last: lastPull, error: undefined });
        return;
      }
    })
      .catch((e) => setStatus({ error: errorMessage(e) }))
      .finally(() => {
        running = undefined;
      });
    return running;
  };
}

export function turnOnSync(): ThunkResult {
  return async (dispatch) => {
    setStatus({ on: true, error: undefined });
    await dispatch(syncNow(true));
  };
}

/** Stop here. The saved copy and everything in this browser stay. */
export function turnOffSync() {
  writeLocalSetting(statusKey, { on: false });
  writeLocalSetting(shadowKey, undefined);
}
