import YouTubeChoice from 'app/cookies/YouTubeChoice';
import { useConsent } from 'app/cookies/consent';
import clsx from 'clsx';
import { useState } from 'react';
import * as styles from './VideoEmbed.m.scss';
import { Video, embedUrl } from './video';

const focusOn = (e: HTMLElement | null) => e?.focus();

/** A video in its own frame, with its picture first. */
export default function VideoEmbed({ video, title }: { video: Video; title: string }) {
  return (
    <div className={clsx(styles.frame, video.tall && styles.tall)}>
      <VideoFrame video={video} title={title} />
    </div>
  );
}

/**
 * Fills the box it is in. This is the only place that may load YouTube's player, and it only does
 * so after someone presses play on a picture that says YouTube may use cookies, or has chosen to
 * always allow YouTube.
 */
export function VideoFrame({
  video,
  title,
  start,
}: {
  video: Video;
  title: string;
  /** They already pressed play on a smaller picture, so don't make them press it twice */
  start?: boolean;
}) {
  const { allowed, offSince } = useConsent('youtube');
  // Stays while this video is on the page, so the choice doesn't vanish as soon as it is ticked
  const [notice] = useState(!allowed);
  /** When they pressed play here. 0 when they haven't. */
  const [pressed, setPressed] = useState(() => (start && allowed ? Date.now() : 0));

  // Turning YouTube off also stops a video that is already playing
  const playing = allowed ? pressed > 0 : pressed > offSince;
  if (!playing && pressed) {
    setPressed(0);
  }
  if (playing) {
    return <Player video={video} title={title} />;
  }
  return (
    <div className={styles.preview}>
      <img
        src={`https://i.ytimg.com/vi/${video.id}/hqdefault.jpg`}
        alt={title}
        width={480}
        height={360}
        loading="lazy"
      />
      <button
        type="button"
        ref={start ? focusOn : undefined}
        className={styles.play}
        data-sound="none"
        aria-label={notice ? undefined : 'Play video'}
        onClick={() => setPressed(Date.now())}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M7 3v18l15-9z" />
        </svg>
        {notice && <span>Play video. YouTube may use cookies</span>}
      </button>
      {notice && <YouTubeChoice className={styles.always} />}
    </div>
  );
}

function Player({ video, title }: { video: Video; title: string }) {
  return (
    // The page policy only lets this load youtube-nocookie.com, and a sandbox breaks its player
    // eslint-disable-next-line react/iframe-missing-sandbox
    <iframe
      // The play button is gone, so a keyboard carries on from the player
      ref={focusOn}
      src={embedUrl(video, true)}
      title={`Video for ${title}`}
      allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
      referrerPolicy="strict-origin-when-cross-origin"
    />
  );
}
