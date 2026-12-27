/* eslint css-modules/no-unused-class: off -- the forms for videos and links share one stylesheet */
import { complain } from 'app/community/VoteBox';
import { youtube } from 'app/community/video';
import ExternalLink from 'app/dim-ui/ExternalLink';
import Form, { Send } from 'app/forms/Form';
import clsx from 'clsx';
import { useState } from 'react';
import * as styles from './Manage.m.scss';
import { SiteVideo, addVideo, changeVideo, removeVideo, watchUrl } from './client';

const FEW = 3;

/** Your own videos: pin one, hide some, add one by hand. */
export default function VideoList({
  videos,
  onChange,
}: {
  videos: SiteVideo[];
  /** Reads the list again */
  onChange: () => Promise<void>;
}) {
  const [all, setAll] = useState(false);
  const [adding, setAdding] = useState<{ url: string; title: string }>();
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await fn();
      await onChange();
      return true;
    } catch (e) {
      complain(e);
      return false;
    } finally {
      setBusy(false);
    }
  };
  const button = (label: string, title: string, fn: () => Promise<unknown>) => (
    <button
      type="button"
      className="dim-button"
      disabled={busy}
      aria-label={`${label}: ${title}`}
      onClick={() => run(fn)}
    >
      {label}
    </button>
  );
  return (
    <>
      {!videos.length && <p>No videos yet.</p>}
      <ul className={styles.list}>
        {(all ? videos : videos.slice(0, FEW)).map((v) => (
          <li key={v.id} className={clsx(v.hidden && styles.off)}>
            <img
              src={`https://i.ytimg.com/vi/${v.id}/mqdefault.jpg`}
              alt=""
              width={320}
              height={180}
              loading="lazy"
            />
            <div className={styles.what}>
              <ExternalLink href={watchUrl(v.id)}>{v.title}</ExternalLink>
              <span className={styles.dim}>
                {v.manual ? 'Added by hand' : new Date(v.published).toLocaleDateString()}
                {v.tall && ', Short'}
                {v.pinned && <b className={styles.on}> Pinned</b>}
                {v.hidden && <b className={styles.gold}> Hidden</b>}
              </span>
            </div>
            <div className={styles.actions}>
              {!v.hidden &&
                button(v.pinned ? 'Unpin' : 'Pin', v.title, () =>
                  changeVideo(v.id, { pinned: !v.pinned }),
                )}
              {button(v.hidden ? 'Show' : 'Hide', v.title, () =>
                changeVideo(v.id, { hidden: !v.hidden }),
              )}
              {v.manual && button('Remove', v.title, () => removeVideo(v.id))}
            </div>
          </li>
        ))}
      </ul>
      <div className={styles.row}>
        {videos.length > FEW && (
          <button type="button" className="dim-button" onClick={() => setAll(!all)}>
            {all ? 'Show fewer' : `Show all ${videos.length}`}
          </button>
        )}
        {!adding && (
          <button
            type="button"
            className="dim-button"
            onClick={() => setAdding({ url: '', title: '' })}
          >
            Add a video by hand
          </button>
        )}
      </div>
      {adding && (
        <Form
          className={styles.form}
          check={() => ({
            url: !youtube(adding.url.trim()) && 'Paste a link to one YouTube video.',
          })}
          onSend={async () => {
            await addVideo(adding.url.trim(), adding.title.trim());
            setAdding(undefined);
            await onChange();
          }}
        >
          <label>
            <span>YouTube link</span>
            <input
              required
              name="url"
              maxLength={300}
              placeholder="https://youtu.be/..."
              value={adding.url}
              onChange={(e) => setAdding({ ...adding, url: e.target.value })}
            />
          </label>
          <label>
            <span>Title (leave empty to use YouTube&apos;s)</span>
            <input
              name="title"
              maxLength={120}
              value={adding.title}
              onChange={(e) => setAdding({ ...adding, title: e.target.value })}
            />
          </label>
          <div className={styles.row}>
            <Send className={styles.primary} busy="Adding…">
              Add video
            </Send>
            <button type="button" className="dim-button" onClick={() => setAdding(undefined)}>
              Cancel
            </button>
          </div>
        </Form>
      )}
    </>
  );
}
