import { D2ManifestDefinitions } from 'app/destiny2/d2-definitions';
import { DimItem } from 'app/inventory/item-types';
import {
  allItemsSelector,
  currentStoreSelector,
  profileMintedSelector,
} from 'app/inventory/selectors';
import { DimStore } from 'app/inventory/store-types';
import { useD2Definitions } from 'app/manifest/selectors';
import { showNotification } from 'app/notifications/notifications';
import { play } from 'app/sounds/sounds';
import { useLocalSetting } from 'app/utils/local-setting';
import { DestinyObjectiveProgress } from 'bungie-api-ts/destiny2';
import { BucketHashes, ItemCategoryHashes } from 'data/d2/generated-enums';
import { useEffect, useMemo } from 'react';
import { useSelector } from 'react-redux';
import { Goal, Session, Step, advance } from './goals';

const noPins: string[] = [];
export const usePins = () => useLocalSetting<string[]>('bm-goals', noPins);
export const useGoalSession = () => useLocalSetting<Session | null>('bm-goal-session', null);

function toSteps(defs: D2ManifestDefinitions, objectives: DestinyObjectiveProgress[]): Step[] {
  return objectives
    .filter((o) => o.visible && o.completionValue > 0)
    .map((o) => ({
      id: o.objectiveHash,
      text: defs.Objective.getOptional(o.objectiveHash)?.progressDescription || 'Progress',
      now: o.complete ? o.completionValue : Math.min(o.progress ?? 0, o.completionValue),
      goal: o.completionValue,
    }));
}

function findGoals(defs: D2ManifestDefinitions, store: DimStore, allItems: DimItem[]): Goal[] {
  const goals = new Map<string, Goal>();
  for (const i of allItems) {
    if (i.bucket.hash === BucketHashes.Quests && i.objectives?.length && !i.sockets) {
      if (i.owner !== store.id && !i.location.accountWide) {
        continue;
      }
      const line = defs.InventoryItem.getOptional(i.hash)?.objectives?.questlineItemHash;
      const quest = Boolean(line) || i.itemCategoryHashes.includes(ItemCategoryHashes.QuestStep);
      const steps = toSteps(defs, i.objectives);
      const { questLine } = i.pursuit ?? {};
      const id = `q:${line || i.hash}`;
      if (steps.length) {
        goals.set(id, {
          id,
          kind: quest ? 'Quest' : 'Bounty',
          name: i.name,
          icon: i.icon,
          steps,
          part:
            questLine && questLine.questStepsTotal > 1
              ? `Step ${questLine.questStepNum} of ${questLine.questStepsTotal}`
              : undefined,
        });
      }
    } else if (i.catalystInfo?.unlocked && !i.catalystInfo.complete) {
      const steps = toSteps(defs, i.catalystInfo.objectives ?? []);
      if (steps.length) {
        goals.set(`c:${i.hash}`, {
          id: `c:${i.hash}`,
          kind: 'Catalyst',
          name: `${i.name} catalyst`,
          icon: i.icon,
          steps,
          weapon: i.name,
        });
      }
    }
  }
  return [...goals.values()];
}

/** Everything in progress for the current character, plus how this session is going. */
export function useGoals() {
  const defs = useD2Definitions();
  const store = useSelector(currentStoreSelector);
  const allItems = useSelector(allItemsSelector);
  const minted = useSelector(profileMintedSelector).getTime();
  const [session, setSession] = useGoalSession();
  const goals = useMemo(
    () => (defs && store ? findGoals(defs, store, allItems) : []),
    [defs, store, allItems],
  );

  useEffect(() => {
    // Once per fresh answer from Bungie, even with two of these on screen
    if (!goals.length || !minted || (session && session.seen >= minted)) {
      return;
    }
    const next = advance(session, goals, minted);
    setSession(next.session);
    if (next.finished.length) {
      play('success');
      for (const { goal, step } of next.finished.slice(0, 3)) {
        showNotification({
          type: 'success',
          title: `Done: ${step.text}`,
          body: goal.name,
        });
      }
    }
  }, [goals, minted, session, setSession]);

  return { goals, session, minted, reset: () => setSession(null) };
}
