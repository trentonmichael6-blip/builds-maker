/* eslint css-modules/no-unused-class: off -- the forms for videos and links share one stylesheet */
import { ChallengeInfo } from 'app/challenge/client';
import { complain } from 'app/community/VoteBox';
import { Build } from 'app/community/types';
import { youtube } from 'app/community/video';
import { showNotification } from 'app/notifications/notifications';
import { siteOrigin } from 'app/utils/site-origin';
import clsx from 'clsx';
import { useState } from 'react';
import * as styles from './Manage.m.scss';
import { ShortLink, SiteVideo, saveLink } from './client';
import { readTarget, slugRule } from './links';

const other = 'other';
export const siteUrl = () => siteOrigin() + $PUBLIC_PATH;

/** Make or change one short link. */
export default function LinkForm({
  link,
  taken,
  suggested,
  challenges,
  builds,
  videos,
  onDone,
  onCancel,
}: {
  /** The one being changed, or undefined for a new one */
  link?: ShortLink;
  taken: string[];
  suggested: string;
  challenges?: ChallengeInfo;
  builds: Build[];
  videos: SiteVideo[];
  onDone: () => Promise<void>;
  onCancel: () => void;
}) {
  const current = challenges?.current;
  const past = challenges?.past ?? [];
  const known = [
    'builds',
    'tested',
    'wheel',
    ...(current ? [`challenge/${current.id}`] : []),
    ...past.map((c) => `challenge/${c.id}`),
    ...builds.map((b) => `builds/${b.id}`),
  ];
  const start = link?.target ?? (current ? `challenge/${current.id}` : 'builds');
  const [slug, setSlug] = useState(link?.slug ?? suggested);
  const [target, setTarget] = useState(known.includes(start) ? start : other);
  const [typed, setTyped] = useState(known.includes(start) ? '' : start);
  const listed = !link?.video || videos.some((v) => v.id === link.video);
  const [video, setVideo] = useState(listed ? (link?.video ?? '') : other);
  const [videoLink, setVideoLink] = useState(listed ? '' : `https://youtu.be/${link.video}`);
  const [label, setLabel] = useState(link?.label ?? '');
  const [busy, setBusy] = useState(false);

  const page = target === other ? readTarget(typed, siteUrl()) : target;
  const videoId = video === other ? youtube(videoLink.trim())?.id : video;
  const problem = !slugRule.test(slug)
    ? 'Use small letters and then a number, like ep12.'
    : !link && taken.includes(slug)
      ? `/${slug} is taken. Pick another number, or change that one.`
      : target === other && typed && !page
        ? 'That page is not on this site. Paste the address of a build, a challenge or a gun.'
        : video === other && videoLink && !videoId
          ? "That isn't a link to a YouTube video."
          : '';
  const save = async () => {
    setBusy(true);
    try {
      await saveLink({ slug, target: page!, video: videoId ?? '', label: label.trim() });
      showNotification({ type: 'success', title: `/${slug} is saved` });
      await onDone();
    } catch (e) {
      complain(e);
      setBusy(false);
    }
  };

  return (
    <form
      className={styles.form}
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <div className={styles.pair}>
        <label>
          <span>Short link</span>
          <input
            required
            maxLength={24}
            autoCapitalize="none"
            spellCheck={false}
            disabled={Boolean(link)}
            value={slug}
            onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[\s/]/g, ''))}
          />
        </label>
        <label>
          <span>Note, only for you</span>
          <input
            maxLength={80}
            placeholder="What the video is about"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
          />
        </label>
      </div>
      <div className={styles.pair}>
        <label>
          <span>Opens</span>
          <select value={target} onChange={(e) => setTarget(e.target.value)}>
            {current && (
              <option value={`challenge/${current.id}`}>This week: {current.title}</option>
            )}
            <option value="builds">All builds</option>
            <option value="tested">Tested builds</option>
            <option value="wheel">Exotic Wheel</option>
            {past.length > 0 && (
              <optgroup label="Past challenges">
                {past.map((c) => (
                  <option key={c.id} value={`challenge/${c.id}`}>
                    {c.title}
                  </option>
                ))}
              </optgroup>
            )}
            {builds.length > 0 && (
              <optgroup label="Your builds">
                {builds.map((b) => (
                  <option key={b.id} value={`builds/${b.id}`}>
                    {b.title} {b.version}
                  </option>
                ))}
              </optgroup>
            )}
            <option value={other}>Another page</option>
          </select>
          {target === other && (
            <input
              required
              aria-label="The page to open"
              maxLength={300}
              placeholder={`${siteUrl()}builds/...`}
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
            />
          )}
        </label>
        <label>
          <span>The video it goes with, to count its clicks</span>
          <select value={video} onChange={(e) => setVideo(e.target.value)}>
            <option value="">None yet</option>
            {videos.map((v) => (
              <option key={v.id} value={v.id}>
                {v.title}
              </option>
            ))}
            <option value={other}>Paste a link</option>
          </select>
          {video === other && (
            <input
              required
              aria-label="Link to the video"
              maxLength={300}
              placeholder="https://youtu.be/..."
              value={videoLink}
              onChange={(e) => setVideoLink(e.target.value)}
            />
          )}
        </label>
      </div>
      {problem && (
        <p role="alert" className={styles.gold}>
          {problem}
        </p>
      )}
      <div className={styles.row}>
        <button
          type="submit"
          disabled={busy || Boolean(problem) || !page}
          className={clsx('dim-button', styles.primary)}
        >
          Save link
        </button>
        <button type="button" className="dim-button" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}
