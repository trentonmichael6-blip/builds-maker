/* eslint css-modules/no-unused-class: off -- Goals and its small parts share one stylesheet */
import BungieImage from 'app/dim-ui/BungieImage';
import RichDestinyText from 'app/dim-ui/destiny-symbols/RichDestinyText';
import clsx from 'clsx';
import { Link } from 'react-router';
import * as styles from './Goals.m.scss';
import {
  Goal,
  Session,
  Step,
  duration,
  fraction,
  gained,
  gunIn,
  minutesLeft,
  stepDone,
  whereTo,
} from './goals';

export function Bar({ step, session, goal }: { step: Step; session: Session | null; goal: Goal }) {
  const pct = (n: number) => `${Math.min(100, (100 * n) / step.goal)}%`;
  const fresh = gained(session, goal, step);
  return (
    <div
      className={clsx(styles.bar, stepDone(step) && styles.done)}
      role="progressbar"
      aria-label={step.text}
      aria-valuenow={step.now}
      aria-valuemin={0}
      aria-valuemax={step.goal}
    >
      <span style={{ width: pct(step.now) }} />
      {/* What was earned this session, at the end of the bar */}
      {fresh > 0 && (
        <span className={styles.fresh} style={{ left: pct(step.now - fresh), width: pct(fresh) }} />
      )}
    </div>
  );
}

/** One step with its numbers. `small` is for the window that floats over the game. */
export function StepLine({
  step,
  goal,
  session,
  small,
}: {
  step: Step;
  goal: Goal;
  session: Session | null;
  small?: boolean;
}) {
  const fresh = gained(session, goal, step);
  const left = minutesLeft(session, goal, step, session?.seen ?? 0);
  const where = !small && !stepDone(step) && whereTo(step.text);
  return (
    <div className={styles.step}>
      <div className={styles.stepHead}>
        <span>
          <RichDestinyText text={step.text} />
        </span>
        <strong>
          {step.now.toLocaleString()}
          <small> / {step.goal.toLocaleString()}</small>
        </strong>
      </div>
      <Bar step={step} session={session} goal={goal} />
      <div className={styles.stepFoot}>
        {stepDone(step) ? (
          <span className={styles.good}>Done</span>
        ) : (
          <>
            {fresh > 0 && (
              <span className={styles.good}>+{fresh.toLocaleString()} this session</span>
            )}
            {left !== undefined && <span>About {duration(left)} left at this speed</span>}
            {where && <span className={styles.where}>{where}</span>}
          </>
        )}
      </div>
    </div>
  );
}

export function GoalCard({
  goal: g,
  session,
  pinned,
  onPin,
}: {
  goal: Goal;
  session: Session | null;
  pinned: boolean;
  onPin: () => void;
}) {
  const gun = gunIn(g);
  return (
    <article className={styles.card}>
      <header>
        <BungieImage src={g.icon} width={56} height={56} alt="" />
        <div>
          <h3>{g.name}</h3>
          <span className={styles.dim}>
            {g.kind}
            {g.part && `, ${g.part.toLowerCase()}`}
          </span>
        </div>
        <span className={styles.total}>{Math.floor(fraction(g) * 100)}%</span>
      </header>
      {g.steps.map((s) => (
        <StepLine key={s.id} step={s} goal={g} session={session} />
      ))}
      <div className={styles.row}>
        <button type="button" className="dim-button" onClick={onPin}>
          {pinned ? 'Stop tracking' : 'Track this'}
        </button>
        {gun && (
          <Link className="dim-button" to={`../builds?q=${encodeURIComponent(gun)}`}>
            Builds with {gun}
          </Link>
        )}
      </div>
    </article>
  );
}

export function GoalRow({
  goal: g,
  session,
  onPin,
}: {
  goal: Goal;
  session: Session | null;
  onPin: () => void;
}) {
  return (
    <article className={styles.goalRow}>
      <BungieImage src={g.icon} width={44} height={44} alt="" />
      <div>
        <h3>{g.name}</h3>
        {g.steps.slice(0, 3).map((s) => (
          <div key={s.id} className={styles.mini}>
            <span>
              <RichDestinyText text={s.text} />
            </span>
            <Bar step={s} goal={g} session={session} />
            <span>
              {s.now.toLocaleString()} / {s.goal.toLocaleString()}
            </span>
          </div>
        ))}
      </div>
      <button type="button" className="dim-button" onClick={onPin} aria-label={`Track ${g.name}`}>
        Track
      </button>
    </article>
  );
}
