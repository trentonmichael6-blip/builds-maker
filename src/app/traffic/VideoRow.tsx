/* eslint css-modules/no-unused-class: off -- the home block and short links share one stylesheet */
import { VideoFrame } from 'app/community/VideoEmbed';
import ExternalLink from 'app/dim-ui/ExternalLink';
import clsx from 'clsx';
import { useState } from 'react';
import * as styles from './Traffic.m.scss';
import { SiteVideo, counted, watchUrl } from './client';

/** Someone's videos in one row. Nothing but the pictures loads until one is played. */
export default function VideoRow({ videos, count }: { videos: SiteVideo[]; count?: boolean }) {
  const [playing, setPlaying] = useState<SiteVideo>();
  return (
    <div className={styles.clips}>
      {playing && (
        <div className={styles.player}>
          <div className={clsx(styles.frame, playing.tall && styles.tall)}>
            <VideoFrame key={playing.id} video={playing} title={playing.title} start />
          </div>
          <div className={styles.buttons}>
            <button type="button" className="dim-button" onClick={() => setPlaying(undefined)}>
              Close the video
            </button>
          </div>
        </div>
      )}
      <ul className={styles.row}>
        {videos.map((v) => (
          <li key={v.id} className={styles.clip}>
            <button
              type="button"
              className={styles.thumb}
              data-sound="none"
              aria-label={`Play the video: ${v.title}`}
              onClick={() => setPlaying(v)}
            >
              <img
                src={`https://i.ytimg.com/vi/${v.id}/mqdefault.jpg`}
                alt=""
                width={320}
                height={180}
                loading="lazy"
              />
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M7 3v18l15-9z" />
              </svg>
            </button>
            <ExternalLink href={watchUrl(v.id)} {...(count && counted(v.id))}>
              {v.title}
            </ExternalLink>
          </li>
        ))}
      </ul>
    </div>
  );
}
