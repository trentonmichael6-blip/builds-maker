import CharacterSelect from 'app/dim-ui/CharacterSelect';
import ShowPageLoading from 'app/dim-ui/ShowPageLoading';
import { t } from 'app/i18next-t';
import {
  bucketsSelector,
  profileResponseSelector,
  sortedStoresSelector,
} from 'app/inventory/selectors';
import { useLoadStores } from 'app/inventory/store/hooks';
import { getCurrentStore, getStore } from 'app/inventory/stores-helpers';
import { destiny2CoreSettingsSelector, useD2Definitions } from 'app/manifest/selectors';
import { DUNGEON_NODE, RAID_NODE } from 'app/search/d2-known-values';
import { querySelector } from 'app/shell/selectors';
import { usePageTitle } from 'app/utils/hooks';
import { DestinyRecordToastStyle } from 'bungie-api-ts/destiny2';
import clsx from 'clsx';
import { PanInfo, motion } from 'motion/react';
import { useState } from 'react';
import { useSelector } from 'react-redux';
import { DestinyAccount } from '../accounts/destiny-account';
import CollapsibleTitle from '../dim-ui/CollapsibleTitle';
import ErrorBoundary from '../dim-ui/ErrorBoundary';
import Dungeons from './Dungeons';
import { Event, PresentationNodeChallenges } from './Event';
import Milestones from './Milestones';
import Pathfinder from './Pathfinder';
import * as styles from './Progress.m.scss';
import Pursuits from './Pursuits';
import Raids from './Raids';
import Ranks from './Ranks';
import SeasonalChallenges from './SeasonalChallenges';
import SeasonalRank from './SeasonalRank';
import ThisWeek from './ThisWeek';
import { TrackedTriumphs } from './TrackedTriumphs';
import WellRestedPerkIcon from './WellRestedPerkIcon';

export default function Progress({ account }: { account: DestinyAccount }) {
  const defs = useD2Definitions();
  const stores = useSelector(sortedStoresSelector);
  const buckets = useSelector(bucketsSelector);
  const profileInfo = useSelector(profileResponseSelector);
  const searchQuery = useSelector(querySelector);
  const coreSettings = useSelector(destiny2CoreSettingsSelector);
  usePageTitle(t('Progress.Progress'));

  const [selectedStoreId, setSelectedStoreId] = useState<string | undefined>(undefined);

  const storesLoaded = useLoadStores(account);

  if (!defs || !profileInfo || !storesLoaded) {
    return <ShowPageLoading message={t('Loading.Profile')} />;
  }

  // TODO: make milestones and pursuits look similar?
  // TODO: search/filter by activity
  // TODO: dropdowns for searches (reward, activity)

  const handleSwipe = (_e: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    // Velocity is in px/ms
    if (Math.abs(info.offset.x) < 10 || Math.abs(info.velocity.x) < 300) {
      return;
    }

    const direction = -Math.sign(info.velocity.x);

    const characters = stores.filter((s) => !s.isVault);

    const selectedStoreIndex = selectedStoreId
      ? characters.findIndex((s) => s.id === selectedStoreId)
      : characters.findIndex((s) => s.current);

    if (direction > 0 && selectedStoreIndex < characters.length - 1) {
      setSelectedStoreId(characters[selectedStoreIndex + 1].id);
    } else if (direction < 0 && selectedStoreIndex > 0) {
      setSelectedStoreId(characters[selectedStoreIndex - 1].id);
    }
  };

  const selectedStore = selectedStoreId
    ? getStore(stores, selectedStoreId)!
    : getCurrentStore(stores)!;

  if (!buckets) {
    return null;
  }

  const raidNode = defs.PresentationNode.get(RAID_NODE);
  const raidTitle = raidNode?.displayProperties.name;

  const dungeonNode = defs.PresentationNode.get(DUNGEON_NODE);
  const dungeonTitle = dungeonNode?.displayProperties.name;
  const hasCharacterActivities = Boolean(profileInfo.characterActivities?.data?.[selectedStore.id]);

  const eventCardHash = profileInfo.profile.data?.activeEventCardHash;
  const activeEventCard =
    eventCardHash !== undefined ? defs.EventCard.getOptional(eventCardHash) : undefined;

  // The rotating daily and weekly objectives are in the seasonal hub's event card.
  const seasonalHubCard = coreSettings?.seasonalHubEventCardHash
    ? defs.EventCard.getOptional(coreSettings.seasonalHubEventCardHash)
    : undefined;
  const objectivesNodeHash =
    seasonalHubCard?.weeklyChallengesPresentationNodeHash ||
    seasonalHubCard?.triumphsPresentationNodeHash ||
    undefined;

  // While an event is running its card is usually a different one, but if it *is* the
  // seasonal hub card we'd render the same node under two headings.
  const eventCard =
    activeEventCard && activeEventCard.triumphsPresentationNodeHash !== objectivesNodeHash
      ? activeEventCard
      : undefined;

  const seasonalChallengesPresentationNode =
    coreSettings?.seasonalChallengesPresentationNodeHash !== undefined &&
    defs.PresentationNode.get(coreSettings.seasonalChallengesPresentationNodeHash);

  const paleHeartPathfinderNode = defs.PresentationNode.get(1062988660);

  return (
    <div className={clsx('dim-page', styles.page)}>
      <header className={styles.head}>
        <h1>{t('Progress.Progress')}</h1>
        <CharacterSelect
          stores={stores}
          selectedStore={selectedStore}
          onCharacterChanged={setSelectedStoreId}
        />
      </header>
      <motion.div className="horizontal-swipable" onPanEnd={handleSwipe}>
        <ErrorBoundary name="ThisWeek">
          <ThisWeek store={selectedStore} profileInfo={profileInfo} buckets={buckets} />
        </ErrorBoundary>
        <div className={clsx(styles.progress, styles.rest)}>
          <h2 className={styles.restTitle}>Everything else</h2>
          <section id="ranks">
            <CollapsibleTitle
              defaultCollapsed
              title={t('Progress.CrucibleRank')}
              sectionId="profile-ranks"
            >
              <div className="progress-row">
                <Ranks profileInfo={profileInfo}>
                  <WellRestedPerkIcon profileInfo={profileInfo} />
                  <SeasonalRank store={selectedStore} profileInfo={profileInfo} />
                </Ranks>
              </div>
            </CollapsibleTitle>
          </section>

          <section id="trackedTriumphs">
            <CollapsibleTitle
              defaultCollapsed
              title={t('Progress.TrackedTriumphs')}
              sectionId="trackedTriumphs"
            >
              <div className="progress-row">
                <TrackedTriumphs searchQuery={searchQuery} />
              </div>
            </CollapsibleTitle>
          </section>

          {eventCard && (
            <section id="event">
              <CollapsibleTitle
                defaultCollapsed
                title={eventCard.displayProperties.name || t('Progress.SeasonalHub')}
                sectionId="event"
              >
                <div className="progress-row">
                  <Event card={eventCard} store={selectedStore} buckets={buckets} />
                </div>
              </CollapsibleTitle>
            </section>
          )}

          {objectivesNodeHash !== undefined && (
            <section id="objectives">
              <CollapsibleTitle
                defaultCollapsed
                title={t('Progress.Objectives')}
                sectionId="objectives"
              >
                <div className="progress-row">
                  <h3>{t('Progress.DailyObjectives')}</h3>
                  <PresentationNodeChallenges
                    rootNodeHash={objectivesNodeHash}
                    store={selectedStore}
                    buckets={buckets}
                    typeName={t('Progress.DailyObjectives')}
                    emptyMessage={t('Progress.NoDailyObjectives')}
                    exclusiveToastStyle={DestinyRecordToastStyle.SeasonDailyComplete}
                  />
                </div>
                <div className="progress-row">
                  <h3>{t('Progress.WeeklyObjectives')}</h3>
                  <PresentationNodeChallenges
                    rootNodeHash={objectivesNodeHash}
                    store={selectedStore}
                    buckets={buckets}
                    typeName={t('Progress.WeeklyObjectives')}
                    emptyMessage={t('Progress.NoWeeklyObjectives')}
                    exclusiveToastStyle={DestinyRecordToastStyle.SeasonWeeklyComplete}
                  />
                </div>
              </CollapsibleTitle>
            </section>
          )}

          <section id="milestones">
            <CollapsibleTitle
              defaultCollapsed
              title={t('Progress.Milestones')}
              sectionId="milestones"
            >
              <div className="progress-row">
                <Milestones buckets={buckets} profileInfo={profileInfo} store={selectedStore} />
              </div>
            </CollapsibleTitle>
          </section>

          {paleHeartPathfinderNode && (
            <ErrorBoundary name={t('Progress.PaleHeartPathfinder')}>
              <Pathfinder
                id="paleHeartPathfinder"
                name={t('Progress.PaleHeartPathfinder')}
                presentationNode={paleHeartPathfinderNode}
                store={selectedStore}
              />
            </ErrorBoundary>
          )}

          {seasonalChallengesPresentationNode && (
            <ErrorBoundary name="SeasonalChallenges">
              <SeasonalChallenges
                seasonalChallengesPresentationNode={seasonalChallengesPresentationNode}
                store={selectedStore}
              />
            </ErrorBoundary>
          )}

          <ErrorBoundary name="Pursuits">
            <Pursuits store={selectedStore} />
          </ErrorBoundary>

          {raidNode && (
            <section id="raids">
              <CollapsibleTitle defaultCollapsed title={raidTitle} sectionId="raids">
                <div className="progress-row">
                  <Raids store={selectedStore} profileInfo={profileInfo} />
                </div>
              </CollapsibleTitle>
            </section>
          )}

          {dungeonNode && hasCharacterActivities && (
            <section id="dungeons">
              <CollapsibleTitle defaultCollapsed title={dungeonTitle} sectionId="dungeons">
                <div className="progress-row">
                  <Dungeons store={selectedStore} profileInfo={profileInfo} />
                </div>
              </CollapsibleTitle>
            </section>
          )}
        </div>
      </motion.div>
    </div>
  );
}
