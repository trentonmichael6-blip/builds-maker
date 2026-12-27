import clsx from 'clsx';
import React from 'react';
import * as styles from './State.m.scss';

/** Something is on its way. Says what, so a slow connection doesn't look broken. */
export function Waiting({ children }: { children: React.ReactNode }) {
  return (
    <p className={clsx(styles.state, styles.waiting)} role="status">
      {children}…
    </p>
  );
}

/** There is nothing to show yet, and what to do about it. */
export function Empty({
  children,
  action,
}: {
  children: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className={styles.state}>
      <p>{children}</p>
      {action}
    </div>
  );
}

/** It didn't load. Says why, and lets them try again without losing the page. */
export function Problem({
  children,
  onRetry,
}: {
  children: React.ReactNode;
  onRetry?: () => void;
}) {
  return (
    <div className={clsx(styles.state, styles.problem)} role="alert">
      <p>{children}</p>
      {onRetry && (
        <button type="button" className="dim-button" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  );
}
