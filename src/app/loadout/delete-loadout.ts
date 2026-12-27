import { showUndo } from 'app/notifications/undo';
import { ThunkResult } from 'app/store/types';
import { deleteLoadout, updateLoadout } from './actions';
import { Loadout } from './loadout-types';

/** Deletes a saved loadout right away, and offers to put it back. */
export function deleteWithUndo(loadout: Loadout): ThunkResult {
  return async (dispatch) => {
    dispatch(deleteLoadout(loadout.id));
    showUndo(`${loadout.name} was deleted`, () => dispatch(updateLoadout(loadout)));
  };
}
