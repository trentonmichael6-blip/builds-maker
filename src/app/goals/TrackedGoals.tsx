/* eslint css-modules/no-unused-class: off -- Goals and its small parts share one stylesheet */
import { Link } from 'react-router';
import { StepLine } from './GoalCard';
import * as styles from './Goals.m.scss';
import { closest, stepDone } from './goals';
import { useGoals, usePins } from './useGoals';

/** The short version for the Today page. */
export default function TrackedGoals() {
  const { goals, session } = useGoals();
  const [pins] = usePins();
  const pinned = goals.filter((g) => pins.includes(g.id));
  const list = pinned.length ? pinned : closest(goals).slice(0, 2);
  if (!list.length) {
    return null;
  }
  return (
    <section>
      <h2>{pinned.length ? 'Your goals' : 'Closest to done'}</h2>
      <div className={styles.cards}>
        {list.map((g) => (
          <Link key={g.id} to="../goals" className={styles.card}>
            <h3>{g.name}</h3>
            {(g.steps.some((s) => !stepDone(s)) ? g.steps.filter((s) => !stepDone(s)) : g.steps)
              .slice(0, 3)
              .map((s) => (
                <StepLine key={s.id} step={s} goal={g} session={session} small />
              ))}
          </Link>
        ))}
      </div>
    </section>
  );
}
