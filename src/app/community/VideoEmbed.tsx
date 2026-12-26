import clsx from 'clsx';
import { useState } from 'react';
import * as styles from './VideoEmbed.m.scss';
import { Video, embedUrl } from './video';

/** Shows the thumbnail first. YouTube only loads once someone presses play. */
export default function VideoEmbed({ video, title }: { video: Video; title: string }) {
  const [playing, setPlaying] = useState(false);
  const className = clsx(styles.frame, video.tall && styles.tall);
  if (playing) {
    return (
      <div className={className}>
        <VideoFrame video={video} title={title} />
      </div>
    );
  }
  return (
    <button
      type="button"
      className={className}
      data-sound="none"
      aria-label={`Play the video for ${title}`}
      onClick={() => setPlaying(true)}
    >
      <img src={`https://i.ytimg.com/vi/${video.id}/hqdefault.jpg`} alt="" loading="lazy" />
      <span className={styles.play}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M7 3v18l15-9z" />
        </svg>
      </span>
    </button>
  );
}

/** YouTube's player. Only show it after someone pressed play, which the Privacy page promises. */
export function VideoFrame({ video, title }: { video: Video; title: string }) {
  return (
    // The page policy only lets this load youtube-nocookie.com, and a sandbox breaks its player
    // eslint-disable-next-line react/iframe-missing-sandbox
    <iframe
      src={embedUrl(video, true)}
      title={`Video for ${title}`}
      allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
      referrerPolicy="strict-origin-when-cross-origin"
    />
  );
}
