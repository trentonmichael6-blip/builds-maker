import { ConfirmButton } from 'app/dim-ui/ConfirmButton';
import { t } from 'app/i18next-t';
import { DimStore } from 'app/inventory/store-types';
import { applyLoadout } from 'app/loadout-drawer/loadout-apply';
import { copyAndEditLoadout, editLoadout } from 'app/loadout-drawer/loadout-events';
import { Loadout } from 'app/loadout/loadout-types';
import { PostState } from 'app/post/source';
import { AppIcon, deleteIcon } from 'app/shell/icons';
import { useThunkDispatch } from 'app/store/thunk-dispatch';
import { useStreamDeckSelection } from 'app/stream-deck/stream-deck';
import { ReactNode, memo, useMemo } from 'react';
import { Link } from 'react-router';
import LoadoutView from './LoadoutView';
import * as styles from './LoadoutsRow.m.scss';
import ModePicker from './ModePicker';
import { deleteWithUndo } from './delete-loadout';
import { setLoadoutModes } from './mode-actions';
import { LoadoutMode, isMade } from './modes';

/**
 * A single row in the Loadouts page.
 */
export default memo(function LoadoutRow({
  loadout,
  store,
  saved,
  equippable,
  onShare,
  onSnapshotInGameLoadout,
  modes,
  picked,
  onPicked,
}: {
  loadout: Loadout;
  store: DimStore;
  saved: boolean;
  equippable: boolean;
  onShare: (loadout: Loadout) => void;
  onSnapshotInGameLoadout: () => void;
  /** What a saved loadout is for: "PvP", "PvE", "PvP,PvE" or nothing yet. Text, so memo works. */
  modes?: string;
  /** Set while picking several */
  picked?: boolean;
  onPicked: (id: string) => void;
}) {
  const dispatch = useThunkDispatch();

  const streamDeckDeepLink = $featureFlags.elgatoStreamDeck
    ? // eslint-disable-next-line
      useStreamDeckSelection({
        options: { type: 'loadout' as const, loadout, store },
        equippable,
      })
    : undefined;

  const actionButtons = useMemo(() => {
    const handleDeleteClick = () => dispatch(deleteWithUndo(loadout));

    const handleApply = () =>
      dispatch(applyLoadout(store, loadout, { allowUndo: true, onlyMatchingClass: true }));

    const handleEdit = () => editLoadout(loadout, store.id);
    const handleShare = () => onShare(loadout);
    const handleCopyAndEdit = () => copyAndEditLoadout(loadout, store.id);

    const actionButtons: ReactNode[] = [];

    if (equippable) {
      actionButtons.push(
        <button key="apply" type="button" className="dim-button" onClick={handleApply}>
          {t('Loadouts.Apply')}
        </button>,
      );
    }

    actionButtons.push(
      <button key="edit" type="button" className="dim-button" onClick={handleEdit}>
        {saved ? t('Loadouts.EditBrief') : t('Loadouts.SaveLoadout')}
      </button>,
    );

    if (equippable) {
      // add button here to copy and edit the loadout
      actionButtons.push(
        <button key="copyAndEdit" type="button" className="dim-button" onClick={handleCopyAndEdit}>
          {t('Loadouts.CopyAndEdit')}
        </button>,
      );
    }

    actionButtons.push(
      <button key="share" type="button" className="dim-button" onClick={handleShare}>
        {t('Loadouts.ShareLoadout')}
      </button>,
    );

    actionButtons.push(
      <Link
        key="post"
        className="dim-button"
        to={saved ? `../builds/new?from=${encodeURIComponent(loadout.id)}` : '../builds/new'}
        state={saved ? undefined : ({ post: { ...loadout, name: '' } } satisfies PostState)}
      >
        Post this
      </Link>,
    );

    if (streamDeckDeepLink) {
      actionButtons.push(
        <a href={streamDeckDeepLink} target="_blank">
          <button key="open-on-stream-deck" type="button" className="dim-button">
            {t('Loadouts.OpenOnStreamDeck')}
          </button>
        </a>,
      );
    }

    if (saved) {
      actionButtons.push(
        <ConfirmButton key="delete" danger onClick={handleDeleteClick}>
          <AppIcon icon={deleteIcon} title={t('Loadouts.Delete')} />
        </ConfirmButton>,
      );
    } else {
      actionButtons.push(
        <button
          key="snapshot"
          type="button"
          className="dim-button"
          onClick={onSnapshotInGameLoadout}
        >
          {t('Loadouts.Snapshot')}
        </button>,
      );
    }

    return actionButtons;
  }, [
    dispatch,
    equippable,
    loadout,
    onShare,
    onSnapshotInGameLoadout,
    saved,
    store,
    streamDeckDeepLink,
  ]);

  return (
    <LoadoutView
      loadout={loadout}
      store={store}
      actionButtons={actionButtons}
      labels={
        saved && (
          <div className={styles.labels}>
            {picked !== undefined && (
              <label className={styles.pick}>
                <input type="checkbox" checked={picked} onChange={() => onPicked(loadout.id)} />
                Pick<span className={styles.unseen}> {loadout.name}</span>
              </label>
            )}
            <ModePicker
              label={`What is ${loadout.name} for?`}
              modes={(modes ? modes.split(',') : []) as LoadoutMode[]}
              onPick={(m) => dispatch(setLoadoutModes([loadout], m))}
            />
            {isMade(loadout) && <span className={styles.made}>Made for me</span>}
          </div>
        )
      }
      hideShowModPlacements={!equippable}
    />
  );
});
