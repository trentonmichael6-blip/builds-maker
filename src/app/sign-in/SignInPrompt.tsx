import Sheet from 'app/dim-ui/Sheet';
import { useEventBusListener } from 'app/utils/hooks';
import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router';
import * as styles from './SignIn.m.scss';
import { askToSignIn$ } from './sign-in';

/** A link to sign in that brings people back to the page they were on. */
export function SignInLink({
  children = 'Sign in with Bungie',
  className,
  to,
}: {
  children?: React.ReactNode;
  className?: string;
  /** Where to go after, if not this page */
  to?: string;
}) {
  const { pathname, search } = useLocation();
  return (
    <Link
      className={className ?? styles.button}
      to="/login"
      state={{ path: to ?? `${pathname}${search}` }}
    >
      {children}
    </Link>
  );
}

/** Slides up when someone who is signed out tries to vote, comment, post, save or equip. */
export default function SignInPrompt() {
  const [reason, setReason] = useState<string>();
  const { pathname } = useLocation();
  useEventBusListener(
    askToSignIn$,
    useCallback((r) => setReason(r), []),
  );
  useEffect(() => setReason(undefined), [pathname]);
  if (reason === undefined) {
    return null;
  }
  return (
    <Sheet
      onClose={() => setReason(undefined)}
      header={<h1 className={styles.title}>Sign in to {reason}</h1>}
    >
      <div className={styles.body}>
        <p>
          You sign in on Bungie.net, so this site never sees your password. After that you can vote,
          comment, post builds, and save and equip them on your own characters.
        </p>
        <SignInLink />
        <p>
          By signing in, you agree to the <Link to="/terms">Terms and Rules</Link>. The{' '}
          <Link to="/privacy">Privacy</Link> page says what we store.
        </p>
      </div>
    </Sheet>
  );
}
