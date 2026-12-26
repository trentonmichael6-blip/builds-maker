/* eslint css-modules/no-unused-class: off -- the idea parts share one stylesheet */
import VideoEmbed from 'app/community/VideoEmbed';
import { complain } from 'app/community/VoteBox';
import { report, useSession } from 'app/community/client';
import { youtube } from 'app/community/video';
import useConfirm from 'app/dim-ui/useConfirm';
import { showNotification } from 'app/notifications/notifications';
import { ago } from 'app/notify/words';
import clsx from 'clsx';
import { useState } from 'react';
import { Link } from 'react-router';
import Answer from './Answer';
import BuildLink from './BuildLink';
import * as styles from './Ideas.m.scss';
import { Idea, deleteIdea, voteIdea } from './client';

const statusNames = { open: '', picked: 'Picked', filmed: 'Filmed', no: 'Not this one' };

export default function IdeaCard({
  idea,
  canPost,
  onVote,
  onDone,
}: {
  idea: Idea;
  /** Signed in, so they can post a build */
  canPost: boolean;
  onVote: (vote: { votes: number; myVote: boolean }) => void;
  /** It moved to another list or is gone */
  onDone: () => unknown;
}) {
  const me = useSession()?.user;
  const [busy, setBusy] = useState(false);
  const [dialog, confirm] = useConfirm();
  const mine = me?.id === idea.author.id;
  const open = idea.status === 'open';
  const film = youtube(idea.video);
  const votes = `${idea.votes.toLocaleString()} ${idea.votes === 1 ? 'vote' : 'votes'}`;

  const run = (fn: () => Promise<unknown>) => async () => {
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      complain(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <li className={styles.idea}>
      {dialog}
      {/* A vote can be taken back after voting closes */}
      {!mine && (open || idea.myVote) ? (
        <button
          type="button"
          data-sound="vote"
          className={clsx(styles.vote, idea.myVote && styles.voted)}
          aria-pressed={idea.myVote}
          aria-label={`Vote for ${idea.title}, ${votes}`}
          disabled={busy}
          onClick={run(async () => onVote(await voteIdea(idea.id, !idea.myVote)))}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 4 22 18H2z" />
          </svg>
          <b>{idea.votes.toLocaleString()}</b>
          <span>{idea.myVote ? 'Voted' : 'Vote'}</span>
        </button>
      ) : (
        <div className={clsx(styles.vote, styles.count)}>
          <b>{idea.votes.toLocaleString()}</b>
          <span>{idea.votes === 1 ? 'vote' : 'votes'}</span>
        </div>
      )}
      <div className={styles.main}>
        <h2 dir="auto">
          <Link to={`?idea=${idea.id}`}>{idea.title}</Link>
        </h2>
        <p className={styles.by}>
          {statusNames[idea.status] && (
            <span className={clsx(styles.status, idea.status === 'no' && styles.no)}>
              {statusNames[idea.status]}
            </span>
          )}
          {idea.hidden && <span className={styles.status}>Hidden</span>}
          <span>
            by <Link to={`../creators/${idea.author.id}`}>{idea.author.name}</Link>,{' '}
            {ago(idea.created)}
          </span>
        </p>
        {idea.text && (
          <p className={styles.text} dir="auto">
            {idea.text}
          </p>
        )}
        {film && <VideoEmbed video={film} title={idea.title} />}
        {idea.build && <BuildLink build={idea.build} />}
        <div className={styles.links}>
          {canPost && !idea.build && (open || idea.status === 'picked') && (
            <Link to="../builds/new">Post a build for this</Link>
          )}
          {(me?.admin || (mine && open)) && (
            <button
              type="button"
              disabled={busy}
              onClick={run(async () => {
                if (await confirm('Delete this idea and its votes?')) {
                  await deleteIdea(idea.id);
                  await onDone();
                }
              })}
            >
              Delete
            </button>
          )}
          {!mine && !me?.admin && (
            <button
              type="button"
              disabled={busy}
              onClick={run(async () => {
                if (await confirm('Report this idea as spam or rude?')) {
                  await report('idea', idea.id, 'Reported from the ideas page');
                  showNotification({ type: 'success', title: 'Thanks. It was reported.' });
                }
              })}
            >
              Report
            </button>
          )}
        </div>
        {me?.admin && <Answer key={idea.status} idea={idea} onDone={onDone} />}
      </div>
    </li>
  );
}
