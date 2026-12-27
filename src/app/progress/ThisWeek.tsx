/* eslint css-modules/no-unused-class: off -- the goal cards share one stylesheet */
import { Empty } from 'app/dim-ui/State';
import { GoalCard, GoalRow } from 'app/goals/GoalCard';
import * as styles from 'app/goals/Goals.m.scss';
import { closest, fraction } from 'app/goals/goals';
import { useGoals, usePins } from 'app/goals/useGoals';
import { InventoryBuckets } from 'app/inventory/inventory-buckets';
import { DimStore } from 'app/inventory/store-types';
import { DestinyProfileResponse } from 'bungie-api-ts/destiny2';
import { Link } from 'react-router';
import Milestones from './Milestones';
import Pursuit from './Pursuit';
import PursuitGrid from './PursuitGrid';

/** Half way there is close enough to finish it this week */
const NEARLY = 0.5;
const FEW = 4;

/** What's worth doing now: what you track, what's nearly finished, and this week's rewards. */
export default function ThisWeek({
  store,
  profileInfo,
  buckets,
}: {
  store: DimStore;
  profileInfo: DestinyProfileResponse;
  buckets: InventoryBuckets;
}) {
  const { goals, session } = useGoals();
  const [pins, setPins] = usePins();
  const toggle = (id: string) =>
    setPins(pins.includes(id) ? pins.filter((p) => p !== id) : [...pins, id]);
  const pinned = goals.filter((g) => pins.includes(g.id));
  const inGame = store.items.filter((i) => i.tracked && i.pursuit && !i.complete);
  // Goals are counted for the character you're playing, so other characters only show what you picked
  const nearly = closest((store.current ? goals : []).filter((g) => !pins.includes(g.id)))
    .filter((g) => fraction(g) >= NEARLY)
    .slice(0, FEW);

  return (
    <>
      <section>
        <h2>Tracked</h2>
        {pinned.length > 0 && (
          <div className={styles.cards}>
            {pinned.map((g) => (
              <GoalCard key={g.id} goal={g} session={session} pinned onPin={() => toggle(g.id)} />
            ))}
          </div>
        )}
        {inGame.length > 0 && (
          <PursuitGrid>
            {inGame.map((i) => (
              <Pursuit key={i.index} item={i} />
            ))}
          </PursuitGrid>
        )}
        {!pinned.length && !inGame.length && (
          <Empty
            action={
              <Link className="dim-button" to="../goals">
                Pick a goal
              </Link>
            }
          >
            You aren&apos;t tracking anything. Track a quest or bounty and it shows here.
          </Empty>
        )}
      </section>
      {nearly.length > 0 && (
        <section>
          <h2>Almost finished</h2>
          <div className={styles.list}>
            {nearly.map((g) => (
              <GoalRow key={g.id} goal={g} session={session} onPin={() => toggle(g.id)} />
            ))}
          </div>
        </section>
      )}
      <section>
        <h2>This week&apos;s rewards</h2>
        <Milestones
          buckets={buckets}
          profileInfo={profileInfo}
          store={store}
          weeklyOnly
          empty={
            <Empty>
              Nothing left to claim this week, or Bungie hasn&apos;t sent it. Refresh to check
              again.
            </Empty>
          }
        />
      </section>
    </>
  );
}
