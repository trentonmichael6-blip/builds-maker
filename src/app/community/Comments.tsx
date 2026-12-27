/* eslint css-modules/no-unused-class: off -- the community pages share one stylesheet */
import WornTitle from 'app/badges/WornTitle';
import { Empty, Problem, Waiting } from 'app/dim-ui/State';
import useConfirm from 'app/dim-ui/useConfirm';
import Form, { Send } from 'app/forms/Form';
import { useKept } from 'app/forms/kept';
import { showNotification } from 'app/notifications/notifications';
import { showDone } from 'app/notifications/undo';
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
  const [dialog, confirm] = useConfirm();

  const load = useCallback(
    () =>
      getComments(build.id)
        .then((c) => {
          setComments(c);
          setError('');
        })
        .catch((e) => setError(errorMessage(e))),
    [build.id],
  );
  useEffect(() => {
    load();
  }, [load]);

  const order = (a: Comment, b: Comment) =>
    (sort === 'top' ? b.up - b.down - (a.up - a.down) : 0) || b.created - a.created;
  const send = async (text: string, parent?: string) => {
    const { id } = await postComment(build.id, text, parent);
    setReplyTo(undefined);
    onCount(build.comments + 1);
    // It is posted either way, so a list that doesn't load must not look like a failure
    await load();
    showDone(parent ? 'Your reply is up' : 'Your comment is up', {
      label: 'View',
      go: () => document.getElementById(`comment-${id}`)?.scrollIntoView({ block: 'center' }),
    });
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
      <div
        key={c.id}
        id={`comment-${c.id}`}
        className={clsx(styles.comment, c.parent && styles.reply)}
      >
        <p className={styles.dim}>
          {c.author ? (
            <>
              {c.author.name} <WornTitle title={c.author.title} />{' '}
              {new Date(c.created).toLocaleString()}
            </>
          ) : (
            'Removed'
          )}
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
                  onClick={run(async () => {
                    if (await confirm("Delete this comment? This can't be undone.")) {
                      await deleteComment(c.id);
                    }
                  })}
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
            {replyTo === c.id && (
              <Box label="Reply" name={`reply-${c.id}`} onSend={(text) => send(text, c.id)} />
            )}
          </>
        )}
        {kids.map(show)}
      </div>
    );
  };

  return (
    <section data-print="no">
      {dialog}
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
        <Box label="Comment" name={`comment-${build.id}`} onSend={(text) => send(text)} />
      )}
      {error && <Problem onRetry={load}>{error}</Problem>}
      {comments
        ?.filter((c) => !c.parent)
        .sort(order)
        .map(show)}
      {!comments && !error && <Waiting>Loading comments</Waiting>}
      {comments?.length === 0 && <Empty>No comments yet.</Empty>}
    </section>
  );
}

function Box({
  label,
  name,
  onSend,
}: {
  label: string;
  /** What this box is for, so the words survive a refresh */
  name: string;
  onSend: (text: string) => Promise<void>;
}) {
  const [text, setText, clear] = useKept(name, '');
  return (
    <Form
      className={styles.box}
      onSend={async () => {
        await onSend(text);
        clear();
      }}
    >
      <label className={styles.wideLabel}>
        <textarea
          name="text"
          aria-label={label}
          data-missing={`Write your ${label.toLowerCase()} first.`}
          placeholder={label === 'Reply' ? 'Write a reply' : 'Tried it? Say how it went'}
          rows={3}
          maxLength={1500}
          required
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
      </label>
      <Trap />
      <Send busy="Posting…">{label === 'Reply' ? 'Post reply' : 'Post comment'}</Send>
    </Form>
  );
}
