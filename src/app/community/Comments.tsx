/* eslint css-modules/no-unused-class: off -- the community pages share one stylesheet */
import { showNotification } from 'app/notifications/notifications';
import { SignInLink } from 'app/sign-in/SignInPrompt';
import { askToSignIn$ } from 'app/sign-in/sign-in';
import { errorMessage } from 'app/utils/errors';
import clsx from 'clsx';
import { useCallback, useEffect, useState } from 'react';
import * as styles from './Community.m.scss';
import Trap from './Trap';
import { complain } from './VoteBox';
import {
  deleteComment,
  getComments,
  postComment,
  report,
  signedOut,
  useSession,
  voteComment,
} from './client';
import { Build, Comment } from './types';

export default function Comments({
  build,
  onCount,
}: {
  build: Build;
  onCount: (n: number) => void;
}) {
  const [comments, setComments] = useState<Comment[]>();
  const [error, setError] = useState('');
  const [sort, setSort] = useState<'top' | 'new'>('top');
  const [replyTo, setReplyTo] = useState<string>();
  const session = useSession();

  const load = useCallback(
    () =>
      getComments(build.id)
        .then(setComments)
        .catch((e) => setError(errorMessage(e))),
    [build.id],
  );
  useEffect(() => {
    load();
  }, [load]);

  const order = (a: Comment, b: Comment) =>
    (sort === 'top' ? b.up - b.down - (a.up - a.down) : 0) || b.created - a.created;
  const send = async (text: string, parent?: string) => {
    await postComment(build.id, text, parent);
    setReplyTo(undefined);
    await load();
    onCount(build.comments + 1);
  };
  const run = (fn: () => Promise<unknown>) => async () => {
    try {
      await fn();
      await load();
    } catch (e) {
      complain(e);
    }
  };
  const replies = (id: string) =>
    (comments ?? [])
      .filter((c) => c.parent === id && !c.gone)
      .sort((a, b) => a.created - b.created);

  const show = (c: Comment) => {
    const kids = c.parent ? [] : replies(c.id);
    if (c.gone && !kids.length) {
      return null;
    }
    const my = (v: number) => run(() => voteComment(c.id, c.myVote === v ? 0 : v));
    return (
      <div key={c.id} className={clsx(styles.comment, c.parent && styles.reply)}>
        <p className={styles.dim}>
          {c.author ? `${c.author.name}, ${new Date(c.created).toLocaleString()}` : 'Removed'}
          {c.hidden && ' (hidden)'}
        </p>
        {!c.gone && (
          <>
            <p className={styles.prose}>{c.text}</p>
            <div className={styles.commentActions}>
              <button
                type="button"
                aria-pressed={c.myVote === 1}
                className={clsx(styles.linkButton, c.myVote === 1 && styles.up)}
                onClick={my(1)}
              >
                Upvote
              </button>
              <b>{c.up - c.down}</b>
              <button
                type="button"
                aria-pressed={c.myVote === -1}
                className={clsx(styles.linkButton, c.myVote === -1 && styles.down)}
                onClick={my(-1)}
              >
                Downvote
              </button>
              <button
                type="button"
                className={styles.linkButton}
                onClick={() =>
                  signedOut()
                    ? askToSignIn$.next('reply')
                    : setReplyTo(replyTo === c.id ? undefined : c.id)
                }
              >
                Reply
              </button>
              {(session?.user.admin || session?.user.id === c.author?.id) && (
                <button
                  type="button"
                  className={styles.linkButton}
                  onClick={run(() => deleteComment(c.id))}
                >
                  Delete
                </button>
              )}
              {session?.user.id !== c.author?.id && (
                <button
                  type="button"
                  className={styles.linkButton}
                  onClick={run(async () => {
                    await report('comment', c.id, 'Reported from the comments');
                    showNotification({ type: 'success', title: 'Thanks. It was reported.' });
                  })}
                >
                  Report
                </button>
              )}
            </div>
            {replyTo === c.id && <Box label="Reply" onSend={(text) => send(text, c.id)} />}
          </>
        )}
        {kids.map(show)}
      </div>
    );
  };

  return (
    <section>
      <div className={styles.titleRow}>
        <h2>Comments ({build.comments})</h2>
        <select
          aria-label="Sort comments"
          value={sort}
          onChange={(e) => setSort(e.target.value as 'top' | 'new')}
        >
          <option value="top">Top</option>
          <option value="new">Newest</option>
        </select>
      </div>
      {signedOut() ? (
        <p>
          <SignInLink>Sign in to comment</SignInLink>
        </p>
      ) : (
        <Box label="Comment" onSend={(text) => send(text)} />
      )}
      {error && <p className={styles.notice}>{error}</p>}
      {comments
        ?.filter((c) => !c.parent)
        .sort(order)
        .map(show)}
      {comments?.length === 0 && <p>No comments yet.</p>}
    </section>
  );
}

function Box({ label, onSend }: { label: string; onSend: (text: string) => Promise<void> }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <form
      className={styles.box}
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        try {
          await onSend(text);
          setText('');
        } catch (err) {
          complain(err);
        } finally {
          setBusy(false);
        }
      }}
    >
      <textarea
        aria-label={label}
        placeholder={label === 'Reply' ? 'Write a reply' : 'Tried it? Say how it went'}
        rows={3}
        maxLength={1500}
        required
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      <Trap />
      <button type="submit" className="dim-button" disabled={busy || !text.trim()}>
        {label === 'Reply' ? 'Post reply' : 'Post comment'}
      </button>
    </form>
  );
}
