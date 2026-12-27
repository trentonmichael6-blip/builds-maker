import { DestinyVersion } from '@destinyitemmanager/dim-api-types';
import SelectAccount from 'app/accounts/SelectAccount';
import { getPlatforms, setActivePlatform } from 'app/accounts/platforms';
import {
  accountsLoadedSelector,
  accountsSelector,
  currentAccountSelector,
} from 'app/accounts/selectors';
import ArmoryPage from 'app/armory/ArmoryPage';
import CompareContainer from 'app/compare/CompareContainer';
import { settingSelector } from 'app/dim-api/selectors';
import ErrorBoundary from 'app/dim-ui/ErrorBoundary';
import ShowPageLoading from 'app/dim-ui/ShowPageLoading';
import Farming from 'app/farming/Farming';
import { useHotkey, useHotkeys } from 'app/hotkeys/useHotkey';
import { t } from 'app/i18next-t';
import InfusionFinder from 'app/infuse/InfusionFinder';
import { ItemDragPreview } from 'app/inventory/ItemDragPreview';
import SyncTagLock from 'app/inventory/SyncTagLock';
import { blockingProfileErrorSelector, storesSelector } from 'app/inventory/selectors';
import { getCurrentStore } from 'app/inventory/stores-helpers';
import ItemFeedPage from 'app/item-feed/ItemFeedPage';
import LoadoutDrawerContainer from 'app/loadout-drawer/LoadoutDrawerContainer';
import { totalPostmasterItems } from 'app/loadout-drawer/postmaster';
import { AutoResults } from 'app/results/useResults';
import { useThunkDispatch } from 'app/store/thunk-dispatch';
import { RootState } from 'app/store/types';
import StripSockets from 'app/strip-sockets/StripSockets';
import { setAppBadge } from 'app/utils/app-badge';
import { lazyWithRetry as lazy } from 'app/utils/chunk-load';
import { noop } from 'app/utils/functions';
import SingleVendorSheetContainer from 'app/vendors/single-vendor/SingleVendorSheetContainer';
import { fetchWishList } from 'app/wishlists/wishlist-fetch';
import { useEffect, useMemo } from 'react';
import { useSelector } from 'react-redux';
import { Navigate, Route, Routes, useLocation, useParams } from 'react-router';
import { Hotkey } from '../hotkeys/hotkeys';
import { itemTagList } from '../inventory/dim-item-info';
import ItemPickerContainer from '../item-picker/ItemPickerContainer';
import ItemPopupContainer from '../item-popup/ItemPopupContainer';
import * as styles from './Destiny.m.scss';
import ErrorPanel from './ErrorPanel';
import NotFound from './NotFound';

// TODO: Could be slightly better to group these a bit, but for now we break them each into a separate chunk.
const Inventory = lazy(
  () => import(/* webpackChunkName: "inventory" */ 'app/inventory-page/Inventory'),
);
const Progress = lazy(() => import(/* webpackChunkName: "progress" */ 'app/progress/Progress'));
const LoadoutBuilderContainer = lazy(
  () =>
    import(/* webpackChunkName: "loadoutBuilder" */ 'app/loadout-builder/LoadoutBuilderContainer'),
);
const D1LoadoutBuilder = lazy(
  () =>
    import(
      /* webpackChunkName: "d1LoadoutBuilder" */ 'app/destiny1/loadout-builder/D1LoadoutBuilder'
    ),
);
const Vendors = lazy(async () => import(/* webpackChunkName: "vendors" */ 'app/vendors/Vendors'));
const SingleVendorPage = lazy(
  async () =>
    import(/* webpackChunkName: "vendors" */ 'app/vendors/single-vendor/SingleVendorPage'),
);
const D1Vendors = lazy(
  () => import(/* webpackChunkName: "d1vendors" */ 'app/destiny1/vendors/D1Vendors'),
);
const RecordBooks = lazy(
  () => import(/* webpackChunkName: "recordbooks" */ 'app/destiny1/record-books/RecordBooks'),
);
const Organizer = lazy(() => import(/* webpackChunkName: "organizer" */ 'app/organizer/Organizer'));
const Activities = lazy(
  () => import(/* webpackChunkName: "activities" */ 'app/destiny1/activities/Activities'),
);
const GunsPage = lazy(() => import(/* webpackChunkName: "guns" */ 'app/guns/GunsPage'));
const GunPage = lazy(() => import(/* webpackChunkName: "guns" */ 'app/guns/GunPage'));
const GoalsPage = lazy(() => import(/* webpackChunkName: "goals" */ 'app/goals/GoalsPage'));
const Records = lazy(() => import(/* webpackChunkName: "records" */ 'app/records/Records'));
const Loadouts = lazy(() => import(/* webpackChunkName: "loadouts" */ 'app/loadout/Loadouts'));

const TierList = lazy(() => import(/* webpackChunkName: "tiers" */ 'app/tiers/TierList'));

const BuildsPage = lazy(() => import(/* webpackChunkName: "builds" */ 'app/community/BuildsPage'));
const BuildPage = lazy(() => import(/* webpackChunkName: "builds" */ 'app/community/BuildPage'));
const EditBuild = lazy(() => import(/* webpackChunkName: "builds" */ 'app/community/EditBuild'));
const WishlistPage = lazy(
  () => import(/* webpackChunkName: "wishlist" */ 'app/wishlist-tab/WishlistPage'),
);

const ScrollPage = lazy(() => import(/* webpackChunkName: "scroll" */ 'app/scroll/ScrollPage'));
const CreatorPage = lazy(
  () => import(/* webpackChunkName: "builds" */ 'app/community/CreatorPage'),
);
const ChallengePage = lazy(
  () => import(/* webpackChunkName: "challenge" */ 'app/challenge/ChallengePage'),
);
const NotificationsPage = lazy(
  () => import(/* webpackChunkName: "notifications" */ 'app/notify/NotificationsPage'),
);
const ResultsPage = lazy(
  () => import(/* webpackChunkName: "challenge" */ 'app/tested/ResultsPage'),
);
const BadgesPage = lazy(() => import(/* webpackChunkName: "badges" */ 'app/badges/BadgesPage'));
const TestedPage = lazy(() => import(/* webpackChunkName: "tested" */ 'app/tested/TestedPage'));
const WheelPage = lazy(() => import(/* webpackChunkName: "wheel" */ 'app/wheel/WheelPage'));
const EpisodePage = lazy(() => import(/* webpackChunkName: "episode" */ 'app/episode/EpisodePage'));
const StartPage = lazy(() => import(/* webpackChunkName: "learn" */ 'app/learn/StartPage'));
const IdeasPage = lazy(() => import(/* webpackChunkName: "ideas" */ 'app/ideas/IdeasPage'));
const ThumbnailPage = lazy(
  () => import(/* webpackChunkName: "thumbnail" */ 'app/thumbnail/ThumbnailPage'),
);
const ShowPage = lazy(() => import(/* webpackChunkName: "show" */ 'app/show/ShowPage'));
const OwnerPage = lazy(() => import(/* webpackChunkName: "owner" */ 'app/owner/OwnerPage'));
const SetupsPage = lazy(() => import(/* webpackChunkName: "setups" */ 'app/setups/SetupsPage'));
const TodayPage = lazy(() => import(/* webpackChunkName: "today" */ 'app/today/TodayPage'));
const FinderPage = lazy(
  () => import(/* webpackChunkName: "finder" */ 'app/build-finder/FinderPage'),
);
const ArmorPage = lazy(() => import(/* webpackChunkName: "armor" */ 'app/armor-picker/ArmorPage'));
const DropsPage = lazy(() => import(/* webpackChunkName: "drops" */ 'app/drops/DropsPage'));
const MatchesPage = lazy(() => import(/* webpackChunkName: "matches" */ 'app/matches/MatchesPage'));

const SearchHistory = lazy(
  () => import(/* webpackChunkName: "searchHistory" */ '../search/SearchHistory'),
);

/**
 * Base view for pages that show Destiny content.
 */
export default function Destiny() {
  const dispatch = useThunkDispatch();
  const { destinyVersion: destinyVersionString, membershipId: platformMembershipId } = useParams();
  const destinyVersion = parseInt(
    (destinyVersionString || 'd2').replace('d', ''),
    10,
  ) as DestinyVersion;
  const accountsLoaded = useSelector(accountsLoadedSelector);
  const currentAccount = useSelector(currentAccountSelector);
  const account = useSelector((state: RootState) =>
    accountsSelector(state).find(
      (account) =>
        account.membershipId === platformMembershipId && account.destinyVersion === destinyVersion,
    ),
  );
  const profileError = useSelector(blockingProfileErrorSelector);
  const autoLockTagged = useSelector(settingSelector('autoLockTagged'));

  useEffect(() => {
    if (!accountsLoaded) {
      dispatch(getPlatforms);
    }
  }, [dispatch, accountsLoaded]);

  useEffect(() => {
    if (account) {
      dispatch(setActivePlatform(account));
    }
  }, [account, dispatch]);

  const isD2 = account?.destinyVersion === 2;
  useEffect(() => {
    if ($featureFlags.wishLists && isD2) {
      dispatch(fetchWishList());
    }
  }, [dispatch, isD2]);

  const { pathname, search } = useLocation();

  // Define some hotkeys without implementation, so they show up in the help
  useHotkey('c', t('Compare.ButtonHelp'), noop);
  useHotkey('l', t('Hotkey.LockUnlock'), noop);
  useHotkey('k', t('MovePopup.ToggleSidecar'), noop);
  useHotkey('v', t('Hotkey.Vault'), noop);
  useHotkey('p', t('Hotkey.Pull'), noop);
  useHotkey('i', t('MovePopup.InfuseTitle'), noop);
  useHotkey('a', t('Hotkey.Armory'), noop);
  useHotkey('shift+0', t('Tags.ClearTag'), noop);

  const hotkeys = useMemo(() => {
    const hotkeys: Hotkey[] = [];
    for (const tag of itemTagList) {
      if (tag.hotkey) {
        hotkeys.push({
          combo: tag.hotkey,
          description: t('Hotkey.MarkItemAs', {
            tag: t(tag.label),
          }),
          callback() {
            // Empty - this gets redefined in item-tag.component.ts
          },
        });
      }
    }
    return hotkeys;
  }, []);
  useHotkeys(hotkeys);

  // Any address with two parts lands here, and only real ones start with an account number
  if (!/^\d+$/.test(platformMembershipId ?? '') || !/^d[12]$/.test(destinyVersionString ?? '')) {
    return <NotFound />;
  }

  if (
    !accountsLoaded ||
    // This delays to wait for current account to be set in Redux so we don't get ahead of ourselves
    (account && !currentAccount)
  ) {
    return <ShowPageLoading message={t('Loading.Accounts')} />;
  }

  if (!account) {
    if (pathname.includes('/armory/')) {
      return <Navigate to={pathname.replace(/\/\d+\/d2/, '') + search} replace />;
    } else {
      return (
        <div className="dim-page">
          <ErrorPanel
            title={t('Accounts.MissingTitle')}
            fallbackMessage={t('Accounts.MissingDescription')}
          />
          <SelectAccount path="/" />
        </div>
      );
    }
  }

  if (profileError) {
    const isManifestError = profileError.name === 'ManifestError';
    return (
      <div className="dim-page">
        <ErrorPanel
          title={
            isManifestError
              ? t('Accounts.ErrorLoadManifest')
              : t('Accounts.ErrorLoadInventory', { version: account.destinyVersion })
          }
          error={profileError}
          showSocials
          showReload
        />
      </div>
    );
  }

  return (
    <ItemPickerContainer>
      <SingleVendorSheetContainer>
        {account.destinyVersion === 2 && <AutoResults account={account} />}
        <div className={styles.content}>
          <Routes>
            <Route
              path="inventory"
              element={
                <ErrorBoundary name="inventory" key="inventory">
                  <Inventory account={account} />
                </ErrorBoundary>
              }
            />
            {account.destinyVersion === 2 && (
              <Route
                path="progress"
                element={
                  <ErrorBoundary name="progress" key="progress">
                    <Progress account={account} />
                  </ErrorBoundary>
                }
              />
            )}
            {account.destinyVersion === 2 && (
              <Route
                path="records"
                element={
                  <ErrorBoundary name="records" key="records">
                    <Records account={account} />
                  </ErrorBoundary>
                }
              />
            )}
            <Route
              path="optimizer"
              element={
                <ErrorBoundary name="optimizer" key="optimizer">
                  {account.destinyVersion === 2 ? (
                    <LoadoutBuilderContainer account={account} />
                  ) : (
                    <D1LoadoutBuilder account={account} />
                  )}
                </ErrorBoundary>
              }
            />
            {account.destinyVersion === 2 && (
              <Route
                path="loadouts"
                element={
                  <ErrorBoundary name="loadouts" key="loadouts">
                    <Loadouts account={account} />
                  </ErrorBoundary>
                }
              />
            )}
            {account.destinyVersion === 2 && (
              <Route
                path="today"
                element={
                  <ErrorBoundary name="today" key="today">
                    <TodayPage account={account} />
                  </ErrorBoundary>
                }
              />
            )}
            {account.destinyVersion === 2 && (
              <Route
                path="guns"
                element={
                  <ErrorBoundary name="guns" key="guns">
                    <GunsPage account={account} />
                  </ErrorBoundary>
                }
              />
            )}
            {account.destinyVersion === 2 && (
              <Route
                path="guns/:gunId"
                element={
                  <ErrorBoundary name="gun" key="gun">
                    <GunPage account={account} />
                  </ErrorBoundary>
                }
              />
            )}
            {account.destinyVersion === 2 && (
              <Route
                path="goals"
                element={
                  <ErrorBoundary name="goals" key="goals">
                    <GoalsPage account={account} />
                  </ErrorBoundary>
                }
              />
            )}
            {account.destinyVersion === 2 && (
              <Route
                path="finder"
                element={
                  <ErrorBoundary name="finder" key="finder">
                    <FinderPage account={account} />
                  </ErrorBoundary>
                }
              />
            )}
            {account.destinyVersion === 2 && (
              <Route
                path="armor"
                element={
                  <ErrorBoundary name="armor" key="armor">
                    <ArmorPage account={account} />
                  </ErrorBoundary>
                }
              />
            )}
            {account.destinyVersion === 2 && (
              <Route
                path="drops"
                element={
                  <ErrorBoundary name="drops" key="drops">
                    <DropsPage account={account} />
                  </ErrorBoundary>
                }
              />
            )}
            {account.destinyVersion === 2 && (
              <Route
                path="matches"
                element={
                  <ErrorBoundary name="matches" key="matches">
                    <MatchesPage account={account} />
                  </ErrorBoundary>
                }
              />
            )}
            {account.destinyVersion === 2 && (
              <Route
                path="creators/:personId"
                element={
                  <ErrorBoundary name="creator" key="creator">
                    <CreatorPage account={account} />
                  </ErrorBoundary>
                }
              />
            )}
            {account.destinyVersion === 2 && (
              <Route
                path="challenge"
                element={
                  <ErrorBoundary name="challenge" key="challenge">
                    <ChallengePage account={account} />
                  </ErrorBoundary>
                }
              />
            )}
            {account.destinyVersion === 2 && (
              <Route
                path="challenge/:challengeId"
                element={
                  <ErrorBoundary name="results" key="results">
                    <ResultsPage account={account} />
                  </ErrorBoundary>
                }
              />
            )}
            {account.destinyVersion === 2 && (
              <Route
                path="wheel"
                element={
                  <ErrorBoundary name="wheel" key="wheel">
                    <WheelPage account={account} />
                  </ErrorBoundary>
                }
              />
            )}
            {account.destinyVersion === 2 && (
              <Route
                path="tested"
                element={
                  <ErrorBoundary name="tested" key="tested">
                    <TestedPage account={account} />
                  </ErrorBoundary>
                }
              />
            )}
            {account.destinyVersion === 2 && (
              <Route
                path="episode/:challengeId"
                element={
                  <ErrorBoundary name="episode" key="episode">
                    <EpisodePage />
                  </ErrorBoundary>
                }
              />
            )}
            {account.destinyVersion === 2 && (
              <Route
                path="show/:buildId"
                element={
                  <ErrorBoundary name="show" key="show">
                    <ShowPage account={account} />
                  </ErrorBoundary>
                }
              />
            )}
            {account.destinyVersion === 2 && (
              <Route
                path="start"
                element={
                  <ErrorBoundary name="start" key="start">
                    <StartPage account={account} />
                  </ErrorBoundary>
                }
              />
            )}
            {account.destinyVersion === 2 && (
              <Route
                path="badges"
                element={
                  <ErrorBoundary name="badges" key="badges">
                    <BadgesPage />
                  </ErrorBoundary>
                }
              />
            )}
            {account.destinyVersion === 2 && (
              <Route
                path="ideas"
                element={
                  <ErrorBoundary name="ideas" key="ideas">
                    <IdeasPage account={account} />
                  </ErrorBoundary>
                }
              />
            )}
            {account.destinyVersion === 2 && (
              <Route
                path="thumbnail/:buildId"
                element={
                  <ErrorBoundary name="thumbnail" key="thumbnail">
                    <ThumbnailPage account={account} />
                  </ErrorBoundary>
                }
              />
            )}
            {account.destinyVersion === 2 && (
              <Route
                path="notifications"
                element={
                  <ErrorBoundary name="notifications" key="notifications">
                    <NotificationsPage />
                  </ErrorBoundary>
                }
              />
            )}
            {account.destinyVersion === 2 && (
              <Route
                path="owner"
                element={
                  <ErrorBoundary name="owner" key="owner">
                    <OwnerPage />
                  </ErrorBoundary>
                }
              />
            )}
            {account.destinyVersion === 2 && (
              <Route
                path="setups"
                element={
                  <ErrorBoundary name="setups" key="setups">
                    <SetupsPage account={account} />
                  </ErrorBoundary>
                }
              />
            )}
            {account.destinyVersion === 2 && (
              <Route
                path="scroll"
                element={
                  <ErrorBoundary name="scroll" key="scroll">
                    <ScrollPage account={account} />
                  </ErrorBoundary>
                }
              />
            )}
            {account.destinyVersion === 2 && (
              <Route
                path="builds"
                element={
                  <ErrorBoundary name="builds" key="builds">
                    <BuildsPage account={account} />
                  </ErrorBoundary>
                }
              />
            )}
            {account.destinyVersion === 2 && (
              <Route
                path="builds/new"
                element={
                  <ErrorBoundary name="newBuild" key="newBuild">
                    <EditBuild account={account} />
                  </ErrorBoundary>
                }
              />
            )}
            {account.destinyVersion === 2 && (
              <Route
                path="builds/:buildId"
                element={
                  <ErrorBoundary name="build" key="build">
                    <BuildPage account={account} />
                  </ErrorBoundary>
                }
              />
            )}
            {account.destinyVersion === 2 && (
              <Route
                path="builds/:buildId/edit"
                element={
                  <ErrorBoundary name="editBuild" key="editBuild">
                    <EditBuild account={account} />
                  </ErrorBoundary>
                }
              />
            )}
            {account.destinyVersion === 2 && (
              <Route
                path="wishlist"
                element={
                  <ErrorBoundary name="wishlist" key="wishlist">
                    <WishlistPage account={account} />
                  </ErrorBoundary>
                }
              />
            )}
            {account.destinyVersion === 2 && (
              <Route
                path="tiers"
                element={
                  <ErrorBoundary name="tiers" key="tiers">
                    <TierList account={account} />
                  </ErrorBoundary>
                }
              />
            )}
            <Route
              path="organizer"
              element={
                <ErrorBoundary name="organizer" key="organizer">
                  <Organizer account={account} />
                </ErrorBoundary>
              }
            />
            {account.destinyVersion === 2 && (
              <Route
                path="vendors/:vendorHash"
                element={
                  <ErrorBoundary name="singleVendor" key="singleVendor">
                    <SingleVendorPage account={account} />
                  </ErrorBoundary>
                }
              />
            )}
            <Route
              path="vendors"
              element={
                <ErrorBoundary name="vendors" key="vendors">
                  {account.destinyVersion === 2 ? (
                    <Vendors account={account} />
                  ) : (
                    <D1Vendors account={account} />
                  )}
                </ErrorBoundary>
              }
            />
            {account.destinyVersion === 2 && (
              <Route
                path="armory/:itemHash"
                element={
                  <ErrorBoundary name="armory" key="armory">
                    <ArmoryPage account={account} />
                  </ErrorBoundary>
                }
              />
            )}
            {account.destinyVersion === 2 && (
              <Route
                path="item-feed"
                element={
                  <ErrorBoundary name="itemFeed" key="itemFeed">
                    <ItemFeedPage account={account} />
                  </ErrorBoundary>
                }
              />
            )}
            {account.destinyVersion === 1 && (
              <Route
                path="record-books"
                element={
                  <ErrorBoundary name="recordBooks" key="recordBooks">
                    <RecordBooks account={account} />
                  </ErrorBoundary>
                }
              />
            )}
            {account.destinyVersion === 1 && (
              <Route
                path="activities"
                element={
                  <ErrorBoundary name="activities" key="activities">
                    <Activities account={account} />
                  </ErrorBoundary>
                }
              />
            )}

            <Route
              path="search-history"
              element={
                <ErrorBoundary name="searchHistory" key="searchHistory">
                  <SearchHistory />
                </ErrorBoundary>
              }
            />
            <Route
              index
              element={
                <Navigate to={account.destinyVersion === 2 ? 'builds' : 'inventory'} replace />
              }
            />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </div>
        <LoadoutDrawerContainer account={account} />
        <CompareContainer destinyVersion={account.destinyVersion} />
        {account.destinyVersion === 2 && <StripSockets />}
        <Farming />
        <InfusionFinder />
        <ItemPopupContainer boundarySelector=".store-header" />
        <GlobalEffects />
        {Boolean(autoLockTagged) && <SyncTagLock />}
        <ItemDragPreview />
      </SingleVendorSheetContainer>
    </ItemPickerContainer>
  );
}

/**
 * Set some global CSS properties and such in reaction to the store.
 */
function GlobalEffects() {
  const stores = useSelector(storesSelector);

  // Set a CSS var for how many characters there are
  useEffect(() => {
    if (stores.length > 1) {
      document
        .querySelector('html')!
        .style.setProperty('--num-characters', String(stores.length - 1));
    }
  }, [stores.length]);

  const badgePostmaster = useSelector(settingSelector('badgePostmaster'));

  // Badge the app icon with the number of postmaster items
  useEffect(() => {
    if (stores.length > 0 && badgePostmaster) {
      const activeStore = getCurrentStore(stores);
      activeStore && setAppBadge(totalPostmasterItems(activeStore));
    }
  }, [badgePostmaster, stores]);

  return null;
}
