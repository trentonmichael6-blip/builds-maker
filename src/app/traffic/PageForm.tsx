/* eslint css-modules/no-unused-class: off -- the forms for videos and links share one stylesheet */
import { complain } from 'app/community/VoteBox';
import { Person, saveMyPage } from 'app/community/client';
import { showNotification } from 'app/notifications/notifications';
import clsx from 'clsx';
import { useState } from 'react';
import { Link } from 'react-router';
import * as styles from './Manage.m.scss';
import VideoList from './VideoList';
import { PageLink, PageVideos, saveChannel, savePageLinks } from './client';

const MAX_LINKS = 4;

/** "Edit my page": the words, the channel, a few links, and which videos show. */
export default function PageForm({
  person,
  page,
  onSaved,
  onClose,
}: {
  person: Person;
  page: PageVideos;
  /** Reads the page again */
  onSaved: () => Promise<void>;
  onClose: () => void;
}) {
  const [bio, setBio] = useState(person.bio);
  const [channel, setChannel] = useState(person.youtube);
  const [links, setLinks] = useState<PageLink[]>(page.links);
  const [busy, setBusy] = useState(false);
  const change = (i: number, part: Partial<PageLink>) =>
    setLinks(links.map((l, x) => (x === i ? { ...l, ...part } : l)));

  const save = async () => {
    setBusy(true);
    try {
      const youtube = channel.trim();
      await saveMyPage({ bio, youtube });
      await savePageLinks(links.filter((l) => l.label.trim() || l.url.trim()));
      // The owner's channel is set on the Owner page
      if (!page.owner && (youtube !== person.youtube || (youtube && !page.channel))) {
        await saveChannel(youtube);
      }
      await onSaved();
      onClose();
      showNotification({ type: 'success', title: 'Your page is saved' });
    } catch (e) {
      complain(e);
      setBusy(false);
    }
  };

  return (
    <div className={styles.section}>
      <form
        className={styles.form}
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <label>
          <span>About you</span>
          <textarea rows={3} maxLength={300} value={bio} onChange={(e) => setBio(e.target.value)} />
        </label>
        <label>
          <span>YouTube channel link</span>
          <input
            type="url"
            maxLength={120}
            placeholder="https://youtube.com/@name"
            value={channel}
            onChange={(e) => setChannel(e.target.value)}
          />
          {!page.owner && (
            <span className={styles.dim}>Your newest videos show on your page by themselves.</span>
          )}
        </label>
        <fieldset className={styles.links}>
          <legend>Other links, up to {MAX_LINKS}</legend>
          {links.map((l, i) => (
            <div key={i} className={styles.linkRow}>
              <input
                required
                aria-label={`Name of link ${i + 1}`}
                maxLength={30}
                placeholder="Twitch"
                value={l.label}
                onChange={(e) => change(i, { label: e.target.value })}
              />
              <input
                required
                type="url"
                aria-label={`Address of link ${i + 1}`}
                maxLength={200}
                placeholder="https://twitch.tv/name"
                value={l.url}
                onChange={(e) => change(i, { url: e.target.value })}
              />
              <button
                type="button"
                className="dim-button"
                aria-label={`Remove link ${i + 1}`}
                onClick={() => setLinks(links.filter((_, x) => x !== i))}
              >
                Remove
              </button>
            </div>
          ))}
          {links.length < MAX_LINKS && (
            <button
              type="button"
              className="dim-button"
              onClick={() => setLinks([...links, { label: '', url: '' }])}
            >
              Add a link
            </button>
          )}
          <span className={styles.dim}>
            YouTube, Twitch, X, TikTok, Instagram, Discord, Bluesky or Kick.
          </span>
        </fieldset>
        <div className={styles.row}>
          <button type="submit" disabled={busy} className={clsx('dim-button', styles.primary)}>
            Save
          </button>
          <button type="button" className="dim-button" onClick={onClose}>
            Close
          </button>
        </div>
      </form>
      <h3>Your videos</h3>
      {page.owner ? (
        <p>
          Change them on the <Link to="../owner">Owner Page</Link>.
        </p>
      ) : (
        <VideoList videos={page.videos} onChange={onSaved} />
      )}
    </div>
  );
}
