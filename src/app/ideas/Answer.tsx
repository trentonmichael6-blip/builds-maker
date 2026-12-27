/* eslint css-modules/no-unused-class: off -- the idea parts share one stylesheet */
import { complain } from 'app/community/VoteBox';
import { youtube } from 'app/community/video';
import Form, { Send } from 'app/forms/Form';
import { useState } from 'react';
import * as styles from './Ideas.m.scss';
import { Idea, Status, hideIdea, markIdea } from './client';

/** Only the site owner sees this: say what happens with an idea. */
export default function Answer({ idea, onDone }: { idea: Idea; onDone: () => unknown }) {
  const [filming, setFilming] = useState(false);
  const [video, setVideo] = useState(idea.video);
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await fn();
      setFilming(false);
      await onDone();
    } catch (e) {
      complain(e);
    } finally {
      setBusy(false);
    }
  };
  const button = (label: string, onClick: () => void) => (
    <button type="button" className="dim-button" disabled={busy} onClick={onClick}>
      {label}
    </button>
  );
  const to = (label: string, status: Status) =>
    idea.status !== status && button(label, () => run(() => markIdea(idea.id, status)));

  if (idea.hidden) {
    return (
      <div className={styles.row}>
        {button('Show it', () => run(() => hideIdea(idea.id, false)))}
      </div>
    );
  }
  if (filming) {
    return (
      <Form
        className={styles.film}
        check={() => ({
          video:
            video.trim() && !youtube(video.trim()) && "That isn't a link to one YouTube video.",
        })}
        onSend={async () => {
          await markIdea(idea.id, 'filmed', video.trim());
          setFilming(false);
          await onDone();
        }}
      >
        <label>
          YouTube link of the video
          <input
            type="url"
            name="video"
            autoFocus
            required
            maxLength={200}
            placeholder="https://youtu.be/"
            value={video}
            onChange={(e) => setVideo(e.target.value)}
          />
        </label>
        <div className={styles.row}>
          <Send>Save</Send>
          {button('Cancel', () => setFilming(false))}
        </div>
      </Form>
    );
  }
  return (
    <div className={styles.row}>
      {to('Pick it', 'picked')}
      {button(idea.status === 'filmed' ? 'Change the video' : 'Filmed it', () => setFilming(true))}
      {to('Back to open', 'open')}
      {to('Not this one', 'no')}
    </div>
  );
}
