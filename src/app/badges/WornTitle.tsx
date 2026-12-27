/* eslint css-modules/no-unused-class: off -- the badge parts share one stylesheet */
import * as styles from './Badges.m.scss';

/** The title someone picked, beside their name. */
export default function WornTitle({ title }: { title?: string }) {
  return title ? <span className={styles.title}>{title}</span> : null;
}
