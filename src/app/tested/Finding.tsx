/* eslint css-modules/no-unused-class: off -- the results pages share one stylesheet */
import { youtube } from 'app/community/video';
import ExternalLink from 'app/dim-ui/ExternalLink';
import { watchUrl } from 'app/traffic/client';
import { countClick } from 'app/traffic/visit';
import * as styles from './Tested.m.scss';
import { TestedBuild } from './client';
import { clock, record } from './words';

export function Score({ score }: { score: number }) {
  return (
    <span className={styles.score}>
      <b>{score}</b>/10
    </span>
  );
}

/** What came out of testing one build, and where to see it in the video. */
export function Finding({ tested: t, video }: { tested: TestedBuild; video: string }) {
  const film = youtube(video);
  // A number never stands alone at the end of a line
  const stats = record(t).replace(/(\d) /g, '$1\u00a0');
  return (
    <>
      {t.verdict && <p className={styles.verdict}>{t.verdict}</p>}
      {stats && <p className={styles.stats}>{stats}</p>}
      {film && t.start !== null && (
        <p>
          <ExternalLink
            className={styles.watch}
            href={watchUrl(film.id, t.start)}
            onClick={() => countClick(film.id)}
          >
            Watch from {clock(t.start)}
          </ExternalLink>
        </p>
      )}
    </>
  );
}
