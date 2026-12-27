/* eslint css-modules/no-unused-class: off -- the home block and short links share one stylesheet */
import { VideoFrame } from 'app/community/VideoEmbed';
import { communityOnline } from 'app/community/client';
import { Video, youtube } from 'app/community/video';
import ExternalLink from 'app/dim-ui/ExternalLink';
import { useLocalSetting, writeLocalSetting } from 'app/utils/local-setting';
import clsx from 'clsx';
import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router';
import * as styles from './Traffic.m.scss';
import { Home, counted, getHome, subscribeUrl, watchUrl } from './client';
import { shortName } from './links';

/** What was here last time, so its space can be kept free while it loads: "video", "both"... */
const lastKey = 'bm-home-top';
type Shape = 'video' | 'builds' | 'both';
const shapeOf = (h: Home, small: boolean): Shape | undefined => {
  const builds = h.builds.length > 0 && !small;
  return h.latest ? (builds ? 'both' : 'video') : builds ? 'builds' : undefined;
};

/** The owner's latest video and builds, on top of Builds and Today. Nothing until there is one. */
export default function HomeTop({
  only,
}: {
  /** For someone new, who gets the top builds right below it */
  only?: 'video';
}) {
  // Today has a lot of its own to show, so it only gets the video
  const today = useLocation().pathname.endsWith('/today');
  const small = today || only === 'video';
  const [home, setHome] = useState<Home>();
  const [failed, setFailed] = useState(false);
  const [last] = useLocalSetting<Shape | undefined>(lastKey, undefined);
  const [playing, setPlaying] = useState<{ video: Video; title: string }>();

  useEffect(() => {
    if (communityOnline) {
      getHome().then(
        (h) => {
          setHome(h);
          try {
            writeLocalSetting(lastKey, shapeOf(h, false));
          } catch {
            // This browser doesn't save anything, so there is no space to keep next time
          }
        },
        // The page works fine without this
        () => setFailed(true),
      );
    }
  }, []);

  if (!home) {
    const shape = only ?? (small && last === 'both' ? 'video' : last);
    return !communityOnline || failed || !shape || (small && shape === 'builds') ? null : (
      <div className={clsx(styles.top, today && styles.small)} aria-hidden="true">
        {shape !== 'builds' && (
          <div className={styles.latest}>
            <span className={styles.thumb} />
            <div className={styles.words}>
              <span className={styles.kicker}>&nbsp;</span>
              <span className={styles.title}>&nbsp;</span>
            </div>
            <div className={styles.buttons} />
          </div>
        )}
        {shape !== 'video' && (
          <div className={styles.builds}>
            <h2>&nbsp;</h2>
            <div className={styles.row}>
              <span className={styles.build}>
                <span className={styles.thumb} />
              </span>
            </div>
          </div>
        )}
      </div>
    );
  }

  const shape = shapeOf(home, small);
  if (!home.owner || !shape) {
    return null;
  }
  const { latest, channel } = home;
  // It is already playing above, so its picture would be there twice
  const latestOn = playing !== undefined && playing.video.id === latest?.id;
  const name = shortName(home.owner.name);
  const subscribe = channel && (
    <ExternalLink className="dim-button" href={subscribeUrl(channel)} {...counted('subscribe')}>
      Subscribe
    </ExternalLink>
  );
  const play = (video: Video, title: string) => (
    <button
      type="button"
      className={styles.thumb}
      data-sound="none"
      aria-label={`Play the video: ${title}`}
      onClick={() => setPlaying({ video, title })}
    >
      <img
        src={`https://i.ytimg.com/vi/${video.id}/mqdefault.jpg`}
        alt=""
        width={320}
        height={180}
        decoding="async"
      />
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M7 3v18l15-9z" />
      </svg>
    </button>
  );

  return (
    <div className={clsx(styles.top, today && styles.small, styles[shape])}>
      {playing && (
        <div className={styles.player}>
          <div className={clsx(styles.frame, playing.video.tall && styles.tall)}>
            <VideoFrame key={playing.video.id} video={playing.video} title={playing.title} start />
          </div>
          <div className={styles.buttons}>
            {!latestOn && (
              <ExternalLink
                className="dim-button"
                href={watchUrl(playing.video.id)}
                {...counted(playing.video.id)}
              >
                Watch on YouTube
              </ExternalLink>
            )}
            <button type="button" className="dim-button" onClick={() => setPlaying(undefined)}>
              Close the video
            </button>
          </div>
        </div>
      )}
      {latest && (
        <div className={clsx(styles.latest, latestOn && styles.open)}>
          {!latestOn && play(latest, latest.title)}
          <div className={styles.words}>
            <span className={styles.kicker}>
              {latest.pinned ? 'Video from' : 'Latest video from'} {name}
            </span>
            <h2 className={styles.title}>{latest.title}</h2>
          </div>
          <div className={styles.buttons}>
            <ExternalLink
              className={clsx('dim-button', styles.primary)}
              href={watchUrl(latest.id)}
              {...counted(latest.id)}
            >
              Watch on YouTube
            </ExternalLink>
            {subscribe}
          </div>
        </div>
      )}
      {shape !== 'video' && (
        <div className={styles.builds}>
          <div className={styles.buildsHead}>
            <h2>
              <Link to={`../creators/${home.owner.id}`}>{name}&apos;s builds</Link>
            </h2>
            {!latest && subscribe}
          </div>
          <ul className={styles.row}>
            {home.builds.map((b) => {
              const video = youtube(b.video);
              return (
                <li key={b.id} className={styles.build}>
                  {video && play(video, b.title)}
                  <Link to={`../builds/${b.id}`}>
                    <b>{b.title}</b>
                    <span>{b.mode === 'Any' ? 'Any activity' : b.mode}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
