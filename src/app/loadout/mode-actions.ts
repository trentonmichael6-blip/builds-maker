import { getMe, listBuilds } from 'app/community/client';
import { Build } from 'app/community/types';
import { showNotification } from 'app/notifications/notifications';
import { showUndo } from 'app/notifications/undo';
import { ThunkResult } from 'app/store/types';
import { emptyArray } from 'app/utils/empty';
import { useLocalSetting } from 'app/utils/local-setting';
import { warnLog } from 'app/utils/log';
import { useEffect, useState } from 'react';
import { updateLoadout } from './actions';
import { Loadout } from './loadout-types';
import { loadoutsSelector } from './loadouts-selector';
import { LoadoutMode, withModes } from './modes';

export type Tab = LoadoutMode | 'Unsorted';

/** The half of My Loadouts that was open last */
export const useLoadoutTab = () => useLocalSetting<Tab>('bm-loadout-tab', 'PvP');

let mine: Promise<Build[]> | undefined;

async function loadMine() {
  const me = await getMe();
  const all: Build[] = [];
  for (let page = 0, more = Boolean(me); more && page < 5; page++) {
    const next = await listBuilds({
      sort: 'new',
      mode: '',
      classType: '',
      q: '',
      page,
      author: me!.id,
    });
    all.push(...next.builds);
    ({ more } = next);
  }
  return all;
}

/** The builds you posted, to look up what a loadout is for. Empty until they load. */
export function useMyPosts() {
  const [posts, setPosts] = useState<readonly Build[]>(emptyArray<Build>());
  useEffect(() => {
    let gone = false;
    mine ??= loadMine();
    mine.then(
      (p) => !gone && setPosts(p),
      (e) => {
        // The tags still work without them. Try again next time.
        mine = undefined;
        warnLog('modes', 'No posted builds to look up', e);
      },
    );
    return () => {
      gone = true;
    };
  }, []);
  return posts;
}

/** Say what loadouts are for. Only the tags in their notes change. */
export function setLoadoutModes(
  loadouts: readonly Loadout[],
  modes: readonly LoadoutMode[],
): ThunkResult {
  return async (dispatch, getState) => {
    const full = loadouts.filter((l) => withModes(l.notes, modes) === undefined);
    const changed = loadouts.filter(
      (l) => !full.includes(l) && withModes(l.notes, modes) !== (l.notes ?? ''),
    );
    for (const l of changed) {
      dispatch(updateLoadout({ ...l, notes: withModes(l.notes, modes) }));
    }
    if (full.length) {
      showNotification({
        type: 'warning',
        title: `The notes are full: ${full.map((l) => l.name).join(', ')}`,
        body: 'The choice is saved in the notes. Make them shorter first.',
      });
    }
    if (changed.length) {
      const what = changed.length === 1 ? changed[0].name : `${changed.length} loadouts`;
      showUndo(`${what}: ${modes.length > 1 ? 'PvP and PvE' : modes[0]}`, () => {
        for (const old of changed) {
          // It may have been edited or deleted since. Only the notes go back.
          const now = loadoutsSelector(getState()).find((l) => l.id === old.id);
          if (now) {
            dispatch(updateLoadout({ ...now, notes: old.notes }));
          }
        }
      });
    }
  };
}
