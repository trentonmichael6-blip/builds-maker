/* eslint css-modules/no-unused-class: off -- the community pages share one stylesheet */
import clsx from 'clsx';
import * as styles from './Community.m.scss';

/** One mark per item, filled for the ones you have. */
export default function OwnMeter({
  have,
  of,
  otherRolls,
}: {
  have: number;
  of: number;
  /** How many of those they have with other perks */
  otherRolls?: number;
}) {
  if (!of) {
    return null;
  }
  const all = have === of;
  return (
    <span className={clsx(styles.meter, all && styles.meterFull)}>
      <span className={styles.pips} aria-hidden="true">
        {Array.from({ length: of }, (_, i) => (
          <i key={i} className={clsx(i < have && styles.pipOn)} />
        ))}
      </span>
      {all ? 'You have all of it' : `You have ${have} of ${of}`}
      {Boolean(otherRolls) && `, ${otherRolls} with other perks`}
    </span>
  );
}
