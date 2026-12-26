/* eslint css-modules/no-unused-class: off -- the community pages share one stylesheet */
import * as styles from 'app/community/Community.m.scss';
import { Build } from 'app/community/types';

/** Tags for a build that came first in a weekly challenge or was featured. */
export function Marks({ build }: { build: Build }) {
  return (
    <>
      {build.wins?.map((title) => (
        <span key={title} className={styles.exotic}>
          1st in {title}
        </span>
      ))}
      {build.featured && <span className={styles.wishTag}>Featured</span>}
    </>
  );
}
