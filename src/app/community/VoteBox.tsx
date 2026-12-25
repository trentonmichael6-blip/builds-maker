/* eslint css-modules/no-unused-class: off -- the community pages share one stylesheet */
import { showNotification } from 'app/notifications/notifications';
import { SignInNeeded } from 'app/sign-in/sign-in';
import { errorMessage } from 'app/utils/errors';
import clsx from 'clsx';
import { useState } from 'react';
import * as styles from './Community.m.scss';
import { communityOnline, voteBuild } from './client';
import { Build, Votes } from './types';

export const complain = (e: unknown) => {
  // The sign-in sheet is already open for this one
  if (!(e instanceof SignInNeeded)) {
    showNotification({ type: 'error', title: "That didn't work", body: errorMessage(e) });
  }
};

/** Up and down arrows with the score between them, plus a separate "fun" vote. */
export default function VoteBox({
  build,
  onChange,
  wide,
}: {
  build: Build;
  onChange: (votes: Votes) => void;
  wide?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  if (build.starter || build.draft || !communityOnline) {
    return (
      <div className={styles.votes}>
        <span className={styles.dim}>{build.draft ? 'Draft' : 'Starter'}</span>
      </div>
    );
  }
  const vote = async (v: { v?: number; fun?: boolean }) => {
    setBusy(true);
    try {
      onChange(await voteBuild(build.id, v));
    } catch (e) {
      complain(e);
    } finally {
      setBusy(false);
    }
  };
  const arrow = (v: 1 | -1) => (
    <button
      type="button"
      disabled={busy}
      data-sound="vote"
      aria-label={v === 1 ? 'Upvote' : 'Downvote'}
      aria-pressed={build.myVote === v}
      className={clsx(styles.arrow, build.myVote === v && (v === 1 ? styles.up : styles.down))}
      onClick={() => vote({ v: build.myVote === v ? 0 : v })}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d={v === 1 ? 'M12 4 22 18H2z' : 'M12 20 2 6h20z'} />
      </svg>
    </button>
  );
  return (
    <div className={clsx(styles.votes, wide && styles.wideVotes)}>
      {arrow(1)}
      <strong>{build.up - build.down}</strong>
      {arrow(-1)}
      <button
        type="button"
        disabled={busy}
        data-sound="vote"
        aria-pressed={build.myFun}
        className={clsx(styles.fun, build.myFun && styles.up)}
        onClick={() => vote({ fun: !build.myFun })}
      >
        Fun {build.fun}
      </button>
    </div>
  );
}
