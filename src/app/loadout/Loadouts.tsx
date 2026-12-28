import { LoadoutSort } from '@destinyitemmanager/dim-api-types';
import { DestinyAccount } from 'app/accounts/destiny-account';
import { apiPermissionGrantedSelector, languageSelector } from 'app/dim-api/selectors';
import { AlertIcon } from 'app/dim-ui/AlertIcon';
import BungieImage from 'app/dim-ui/BungieImage';
import CharacterSelect from 'app/dim-ui/CharacterSelect';
import PageWithMenu from 'app/dim-ui/PageWithMenu';
import ShowPageLoading from 'app/dim-ui/ShowPageLoading';
import { Empty } from 'app/dim-ui/State';
import { VirtualListRef, WindowVirtualList } from 'app/dim-ui/VirtualList';
import ColorDestinySymbols from 'app/dim-ui/destiny-symbols/ColorDestinySymbols';
import { t, tl } from 'app/i18next-t';
import { sortedStoresSelector } from 'app/inventory/selectors';
import { useLoadStores } from 'app/inventory/store/hooks';
import {
  MakeLoadoutAnalysisAvailable,
  useUpdateLoadoutAnalysisContext,
} from 'app/loadout-analyzer/hooks';
import { editLoadout } from 'app/loadout-drawer/loadout-events';
import {
  getLoadoutSeason,
  newLoadout,
  newLoadoutFromEquipped,
} from 'app/loadout-drawer/loadout-utils';
import { InGameLoadout, Loadout } from 'app/loadout/loadout-types';
import { loadoutsForClassTypeSelector } from 'app/loadout/loadouts-selector';
import { selectedLoadoutStoreSelector } from 'app/loadout/selectors';
import { useD2Definitions } from 'app/manifest/selectors';
import { loadoutFilterFactorySelector } from 'app/search/loadouts/loadout-search-filter';
import { useSetting } from 'app/settings/hooks';
import {
  AppIcon,
  addIcon,
  collapseIcon,
  expandIcon,
  faCalculator,
  uploadIcon,
} from 'app/shell/icons';
import { querySelector, useIsPhonePortrait } from 'app/shell/selectors';
import { useThunkDispatch } from 'app/store/thunk-dispatch';
import { useScores, useSortByScore } from 'app/tiers/scores';
import { usePageTitle } from 'app/utils/hooks';
import { DestinySeasonDefinition } from 'bungie-api-ts/destiny2';
import clsx from 'clsx';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSelector } from 'react-redux';
import { Link, useLocation } from 'react-router';
import * as styles from './Loadouts.m.scss';
import LoadoutRow from './LoadoutsRow';
import ModePicker from './ModePicker';
import { updateLoadoutStore } from './actions';
import EditInGameLoadout from './ingame/EditInGameLoadout';
import { InGameLoadoutDetails } from './ingame/InGameLoadoutDetailsSheet';
import { InGameLoadoutStrip } from './ingame/InGameLoadoutStrip';
import LoadoutImportSheet from './loadout-share/LoadoutImportSheet';
import LoadoutShareSheet from './loadout-share/LoadoutShareSheet';
import { searchAndSortLoadoutsByQuery, useLoadoutFilterPills } from './loadout-ui/menu-hooks';
import { Tab, setLoadoutModes, useLoadoutTab, useMyPosts } from './mode-actions';
import { LoadoutGroup, groupWishlists, loadoutModes, modesOf } from './modes';

/** These have their own buttons, so they aren't filters too */
const modeTags = loadoutModes.map((m) => m.toLowerCase());

const sortOptions = [
  {
    key: 'time',
    content: tl('Loadouts.SortByEditTime'),
    value: LoadoutSort.ByEditTime,
  },
  {
    key: 'name',
    content: tl('Loadouts.SortByName'),
    value: LoadoutSort.ByName,
  },
];

/**
 * The Loadouts page is a toplevel page for loadout management. It also provides access to the Loadout Optimizer.
 *
 * This container just shows a loading page while stores are loading.
 */
export default function LoadoutsContainer({ account }: { account: DestinyAccount }) {
  const storesLoaded = useLoadStores(account);
  usePageTitle(t('Loadouts.Loadouts'));

  if (!storesLoaded) {
    return <ShowPageLoading message={t('Loading.Profile')} />;
  }

  // TODO: how high in our tree do we want this analyzer?
  return (
    <MakeLoadoutAnalysisAvailable>
      <Loadouts account={account} />
    </MakeLoadoutAnalysisAvailable>
  );
}

function Loadouts({ account }: { account: DestinyAccount }) {
  const dispatch = useThunkDispatch();

  const stores = useSelector(sortedStoresSelector);
  const selectedStore = useSelector(selectedLoadoutStoreSelector);

  const setSelectedStoreId = useCallback(
    (storeId: string) => {
      dispatch(updateLoadoutStore({ storeId }));
    },
    [dispatch],
  );

  useEffect(
    () => () => {
      // Unset selected loadout on unmount so that the selection is not
      // remembered across page navigations.
      dispatch(updateLoadoutStore({ storeId: undefined }));
    },
    [dispatch],
  );

  const [sharedLoadout, setSharedLoadout] = useState<Loadout>();
  const [loadoutImportOpen, setLoadoutImportOpen] = useState<boolean>(false);
  const classType = selectedStore.classType;
  const isPhonePortrait = useIsPhonePortrait();
  const query = useSelector(querySelector);
  const [loadoutSort, setLoadoutSort] = useSetting('loadoutSort');
  const [byScore, setByScore] = useSortByScore();
  const [scores] = useScores();
  const language = useSelector(languageSelector);
  const apiPermissionGranted = useSelector(apiPermissionGrantedSelector);

  const savedLoadouts = useSelector(loadoutsForClassTypeSelector(classType));
  const savedLoadoutIds = new Set(savedLoadouts.map((l) => l.id));

  const currentLoadout = useMemo(
    () => newLoadoutFromEquipped(t('Loadouts.FromEquipped'), selectedStore),
    [selectedStore],
  );

  useUpdateLoadoutAnalysisContext(selectedStore.id);

  const [showSnapshot, setShowSnapshot] = useState(false);
  const handleSnapshot = useCallback(() => setShowSnapshot(true), [setShowSnapshot]);
  const handleSnapshotSheetClose = useCallback(() => setShowSnapshot(false), []);

  const [editingInGameLoadout, setEditingInGameLoadout] = useState<InGameLoadout>();
  const handleEditSheetClose = useCallback(() => setEditingInGameLoadout(undefined), []);

  const location = useLocation();
  const locationState = location.state as
    | {
        inGameLoadout: InGameLoadout;
      }
    | undefined;

  const [viewingInGameLoadout, setViewingInGameLoadout] = useState(locationState?.inGameLoadout);
  const handleViewingSheetClose = useCallback(() => setViewingInGameLoadout(undefined), []);

  const [filteredLoadouts, filterPills, hasSelectedFilters] = useLoadoutFilterPills(
    savedLoadouts,
    selectedStore,
    {
      includeWarningPills: true,
      hideTags: modeTags,
      extra: <span className={styles.hashtagTip}>{t('Loadouts.HashtagTip')}</span>,
    },
  );

  const filteringLoadouts = Boolean(query || hasSelectedFilters);

  const loadoutFilterFactory = useSelector(loadoutFilterFactorySelector);
  const matching = searchAndSortLoadoutsByQuery(
    filteredLoadouts,
    loadoutFilterFactory,
    query,
    language,
    loadoutSort,
  );
  if (byScore) {
    matching.sort((a, b) => (scores[b.id] ?? 0) - (scores[a.id] ?? 0));
  }

  const posts = useMyPosts();
  const modesById = new Map(savedLoadouts.map((l) => [l.id, modesOf(l, posts)]));
  const inTab = (l: Loadout, t: Tab) => {
    const modes = modesById.get(l.id) ?? [];
    return t === 'Unsorted' ? !modes.length : modes.includes(t);
  };
  const [lastTab, setTab] = useLoadoutTab();
  const unsorted = savedLoadouts.some((l) => inTab(l, 'Unsorted'));
  const tabs: Tab[] = unsorted ? [...loadoutModes, 'Unsorted'] : [...loadoutModes];
  const tab = tabs.includes(lastTab) ? lastTab : 'PvP';
  const shown = matching.filter((l) => inTab(l, tab));
  const emptyTab = !savedLoadouts.some((l) => inTab(l, tab));

  const groups = groupWishlists(shown);
  if (!filteringLoadouts) {
    groups.unshift({ main: currentLoadout, wishlists: [] });
  }
  const [openWishlists, setOpenWishlists] = useState<readonly string[]>([]);

  /** Loadouts picked to sort together. Undefined when not picking. */
  const [picked, setPicked] = useState<ReadonlySet<string>>();
  const togglePicked = useCallback(
    (id: string) =>
      setPicked((old) => {
        const next = new Set(old);
        if (!next.delete(id)) {
          next.add(id);
        }
        return next;
      }),
    [],
  );
  // Only what is on this tab and in this search, so nothing out of sight changes
  const pickedLoadouts = shown.filter((l) => picked?.has(l.id));

  const handleNewLoadout = () => {
    const loadout = newLoadout('', [], selectedStore.classType);
    editLoadout(loadout, selectedStore.id);
  };

  // Insert season headers if we're sorting by edit time
  const loadoutRows = useAddSeasonHeaders(groups, byScore ? LoadoutSort.ByName : loadoutSort);

  const virtualListRef = useRef<VirtualListRef>(null);
  const scrollToLoadout = useCallback(
    (id: string) => {
      const index = loadoutRows.findIndex(
        (r) => 'main' in r && (r.main.id === id || r.wishlists.some((w) => w.id === id)),
      );
      if (index >= 0) {
        virtualListRef.current?.scrollToIndex(index, { align: 'start' });
      }
    },
    [loadoutRows],
  );

  const row = (loadout: Loadout) => (
    <LoadoutRow
      loadout={loadout}
      store={selectedStore}
      saved={savedLoadoutIds.has(loadout.id)}
      equippable={loadout !== currentLoadout}
      onShare={setSharedLoadout}
      onSnapshotInGameLoadout={handleSnapshot}
      modes={modesById.get(loadout.id)?.join()}
      picked={picked?.has(loadout.id)}
      onPicked={togglePicked}
    />
  );

  const tabRow = (
    <div className={styles.tabs} role="group" aria-label="Loadouts for">
      {tabs.map((name) => (
        <button
          key={name}
          type="button"
          aria-pressed={name === tab}
          className={clsx(styles.tab, {
            [styles.active]: name === tab,
            [styles.small]: name === 'Unsorted',
          })}
          onClick={() => {
            setTab(name);
            setPicked((p) => p && new Set());
          }}
        >
          {name} <span>{matching.filter((l) => inTab(l, name)).length}</span>
        </button>
      ))}
    </div>
  );

  return (
    <PageWithMenu>
      <PageWithMenu.Menu className={styles.menu}>
        <h1 className={styles.title}>My Loadouts</h1>
        <CharacterSelect
          stores={stores}
          selectedStore={selectedStore}
          onCharacterChanged={setSelectedStoreId}
        />
        {isPhonePortrait && tabRow}
        <div className={styles.menuButtons}>
          <select
            aria-label="Sort loadouts"
            value={byScore ? 'score' : loadoutSort}
            onChange={(e) => {
              setByScore(e.target.value === 'score');
              if (e.target.value !== 'score') {
                setLoadoutSort(parseInt(e.target.value, 10));
              }
            }}
          >
            {sortOptions.map((option) => (
              <option key={option.key} value={option.value}>
                {t(option.content)}
              </option>
            ))}
            <option value="score">Sort by my ranking</option>
          </select>
          <button type="button" className={styles.menuButton} onClick={handleNewLoadout}>
            <AppIcon icon={addIcon} /> <span>{t('Loadouts.Create')}</span>
          </button>
          <button
            type="button"
            className={styles.menuButton}
            onClick={() => setLoadoutImportOpen(true)}
          >
            <AppIcon icon={uploadIcon} /> <span>{t('Loadouts.ImportLoadout')}</span>
          </button>
          <Link
            className={styles.menuButton}
            to="../optimizer"
            state={{ storeId: selectedStore.id }}
          >
            <AppIcon icon={faCalculator} /> {t('LB.LB')}
          </Link>
        </div>
        {!isPhonePortrait &&
          groups
            .flatMap((g) => [g.main, ...g.wishlists])
            .map((loadout) => (
              <PageWithMenu.MenuButton
                onClick={() => scrollToLoadout(loadout.id)}
                key={loadout.id}
                className={styles.menuLoadout}
              >
                <ColorDestinySymbols text={loadout.name} />
              </PageWithMenu.MenuButton>
            ))}
      </PageWithMenu.Menu>
      <PageWithMenu.Contents>
        {!isPhonePortrait && tabRow}
        {$featureFlags.warnNoSync && !apiPermissionGranted && (
          <p>
            <AlertIcon /> {t('Storage.DimSyncNotEnabled')}
          </p>
        )}
        <InGameLoadoutStrip
          store={selectedStore}
          onEdit={setEditingInGameLoadout}
          onShare={setSharedLoadout}
          onShowDetails={setViewingInGameLoadout}
        />
        <h2>{t('Loadouts.DimLoadouts')}</h2>
        {tab === 'Unsorted' && (
          <p>These don’t say what they are for. Tap PvP, PvE or Both on each one.</p>
        )}
        {filterPills}
        {!emptyTab && (
          <button
            type="button"
            aria-pressed={Boolean(picked)}
            className={clsx('dim-button', styles.pickSeveral, { selected: picked })}
            onClick={() => setPicked(picked ? undefined : new Set())}
          >
            Pick several
          </button>
        )}
        {emptyTab && (
          <Empty
            action={
              <Link className="dim-button" to="../finder">
                Make a build
              </Link>
            }
          >
            No {tab} loadouts yet.
          </Empty>
        )}
        <WindowVirtualList
          ref={virtualListRef}
          numElements={loadoutRows.length}
          itemContainerClassName={styles.loadoutRow}
          estimatedSize={(index) =>
            'main' in loadoutRows[index] ? (isPhonePortrait ? 1450 : 300) : 51
          }
          getItemKey={(index) => {
            const groupOrSeason = loadoutRows[index];
            return 'main' in groupOrSeason ? groupOrSeason.main.id : groupOrSeason.startDate!;
          }}
        >
          {(index) => {
            const groupOrSeason = loadoutRows[index];
            if ('main' in groupOrSeason) {
              const { main, wishlists } = groupOrSeason;
              const open = openWishlists.includes(main.id);
              return (
                <>
                  {row(main)}
                  {wishlists.length > 0 && (
                    <div className={styles.wishlists}>
                      <button
                        type="button"
                        className="dim-button"
                        aria-expanded={open}
                        onClick={() =>
                          setOpenWishlists(
                            open
                              ? openWishlists.filter((id) => id !== main.id)
                              : [...openWishlists, main.id],
                          )
                        }
                      >
                        <AppIcon icon={open ? collapseIcon : expandIcon} />{' '}
                        {wishlists.map((w) => w.name).join(', ')}
                      </button>
                      {open && wishlists.map((w) => <div key={w.id}>{row(w)}</div>)}
                    </div>
                  )}
                </>
              );
            } else {
              const season = groupOrSeason;
              return (
                <h3 className={styles.seasonHeader}>
                  {season.displayProperties.hasIcon && (
                    <BungieImage
                      alt=""
                      height={24}
                      width={24}
                      src={season.displayProperties.icon}
                    />
                  )}{' '}
                  {season.displayProperties.name} -{' '}
                  {t('Loadouts.Season', {
                    season: season.seasonNumber,
                  })}
                </h3>
              );
            }
          }}
        </WindowVirtualList>
        {shown.length === 0 && !emptyTab && <p>{t('Loadouts.NoneMatch', { query })}</p>}
        {picked && (
          <div className={styles.bar} role="region" aria-label="Sort the picked loadouts">
            <span>{pickedLoadouts.length} picked</span>
            <ModePicker
              label="What are they for?"
              disabled={!pickedLoadouts.length}
              onPick={(m) => {
                dispatch(setLoadoutModes(pickedLoadouts, m));
                setPicked(new Set());
              }}
            />
            <button
              type="button"
              className="dim-button"
              onClick={() => setPicked(new Set(shown.map((l) => l.id)))}
            >
              Pick all
            </button>
            <button type="button" className="dim-button" onClick={() => setPicked(undefined)}>
              Done
            </button>
          </div>
        )}
      </PageWithMenu.Contents>
      {sharedLoadout && (
        <LoadoutShareSheet
          account={account}
          loadout={sharedLoadout}
          onClose={() => setSharedLoadout(undefined)}
        />
      )}
      {loadoutImportOpen && (
        <LoadoutImportSheet
          currentStoreId={selectedStore.id}
          onClose={() => setLoadoutImportOpen(false)}
        />
      )}
      {viewingInGameLoadout && (
        <InGameLoadoutDetails
          store={selectedStore}
          loadout={viewingInGameLoadout}
          onEdit={setEditingInGameLoadout}
          onShare={setSharedLoadout}
          onClose={handleViewingSheetClose}
        />
      )}
      {showSnapshot && (
        <EditInGameLoadout
          key="snapshot"
          characterId={selectedStore.id}
          onClose={handleSnapshotSheetClose}
        />
      )}
      {editingInGameLoadout && (
        <EditInGameLoadout
          key="editsheet"
          loadout={editingInGameLoadout}
          onClose={handleEditSheetClose}
        />
      )}
    </PageWithMenu>
  );
}

function useAddSeasonHeaders(groups: LoadoutGroup[], loadoutSort: LoadoutSort) {
  const defs = useD2Definitions()!;
  let loadoutRows: (LoadoutGroup | DestinySeasonDefinition)[] = groups;
  if (loadoutSort === LoadoutSort.ByEditTime) {
    const seasons = Object.values(defs.Season.getAll())
      .sort((a, b) => b.seasonNumber - a.seasonNumber)
      .filter((s) => s.startDate);

    const grouped = Map.groupBy(groups, (g) => getLoadoutSeason(g.main, seasons)!);

    loadoutRows = [...grouped.entries()].flatMap(([season, inSeason]) => [season, ...inSeason]);
  }
  return loadoutRows;
}
