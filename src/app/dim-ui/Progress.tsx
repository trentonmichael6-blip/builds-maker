import * as styles from './Progress.m.scss';

/** A bar for something that is really being counted. Never use it for a guess. */
export default function Progress({
  now,
  max,
  label,
}: {
  now: number;
  max: number;
  /** What it says above the bar, numbers included */
  label: string;
}) {
  return (
    <div className={styles.progress}>
      <span>{label}</span>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={now}
      >
        <span style={{ width: `${max ? Math.min(100, (100 * now) / max) : 0}%` }} />
      </div>
    </div>
  );
}
