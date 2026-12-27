/* eslint css-modules/no-unused-class: off -- the challenge pages share one stylesheet */
import * as community from 'app/community/Community.m.scss';
import { Build } from 'app/community/types';
import { BeginnerTags } from 'app/learn/BeginnerBox';
import { Link } from 'react-router';
import * as styles from './Challenge.m.scss';
import { ordinal } from './places';

/** Two tags at most: tested in a video, its best place in a weekly challenge, or featured. */
export function Marks({ build }: { build: Build }) {
  const { tested, top, featured } = build;
  const best = top?.[0];
  return (
    <>
      <BeginnerTags build={build} className={community.wishTag} />
      {tested && (
        <span className={community.exotic}>
          <Link className={styles.mark} to={`../challenge/${tested.challenge}`}>
            Featured in a video
          </Link>
        </span>
      )}
      {best && (
        <span className={community.exotic}>
          <Link className={styles.mark} to={`../challenge/${best.challenge}`}>
            {ordinal(best.place)} in {best.title}
          </Link>
        </span>
      )}
      {featured && !(tested && best) && <span className={community.wishTag}>Featured</span>}
    </>
  );
}
