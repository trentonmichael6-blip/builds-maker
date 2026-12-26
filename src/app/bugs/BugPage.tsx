import { communityOnline } from 'app/community/client';
import { errorMessage } from 'app/utils/errors';
import { usePageTitle } from 'app/utils/hooks';
import clsx from 'clsx';
import { useState } from 'react';
import { Link, useLocation } from 'react-router';
import * as styles from './Bugs.m.scss';
import { cleanPage, cleanText } from './clean';
import { deviceLine, sendReport } from './client';

/** The page they came from: the menu passes it along, and the crash screen puts it in the address. */
function usePageBefore() {
  const { state, search } = useLocation() as { state: unknown; search: string };
  const from = (state as { from?: unknown } | null)?.from;
  const page = cleanPage(
    typeof from === 'string' ? from : (new URLSearchParams(search).get('page') ?? ''),
  );
  return page === '/bug' ? '' : page;
}

/** Report a bug. Works signed out too, since signing in may be what is broken. */
export default function BugPage() {
  usePageTitle('Report a bug');
  const before = usePageBefore();
  const [message, setMessage] = useState('');
  const [page, setPage] = useState(before);
  const [website, setWebsite] = useState('');
  const [device] = useState(deviceLine);
  const [state, setState] = useState<'writing' | 'sending' | 'sent'>('writing');
  const [error, setError] = useState('');

  const report = {
    message: cleanText(message.trim()).trim(),
    page: cleanPage(page),
    device,
    site: $DIM_VERSION,
  };
  const removed = report.message !== message.trim();

  const send = async () => {
    setState('sending');
    setError('');
    try {
      await sendReport({ ...report, website });
      setState('sent');
    } catch (e) {
      setError(errorMessage(e));
      setState('writing');
    }
  };

  return (
    <div className={clsx('dim-page', styles.page)}>
      <h1>Report a bug</h1>
      {!communityOnline ? (
        <p>Bug reports open when the community server is turned on.</p>
      ) : state === 'sent' ? (
        <div role="status">
          <p>Thanks. Your report was sent.</p>
          <p className={styles.row}>
            <button
              type="button"
              className="dim-button"
              onClick={() => {
                setMessage('');
                setState('writing');
              }}
            >
              Report something else
            </button>
            <Link className="dim-button" to="/builds">
              Go to Builds
            </Link>
          </p>
        </div>
      ) : (
        <form
          className={styles.form}
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
        >
          <p>
            Say what you did and what happened. You don&apos;t need to sign in. Nobody can see who
            sent it, so nobody can write back.
          </p>
          <label>
            What went wrong
            <textarea
              dir="auto"
              rows={6}
              required
              maxLength={1000}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
            />
            <small>
              {message.length} of 1000. Leave out names, emails, passwords and account numbers.
            </small>
          </label>
          <label>
            The page
            <input
              type="text"
              maxLength={200}
              autoComplete="off"
              placeholder="/builds"
              value={page}
              onChange={(e) => setPage(e.target.value)}
            />
          </label>
          {/* People can't see this. Programs that fill in every box give themselves away. */}
          <label className={styles.extra} aria-hidden="true">
            Website
            <input
              type="text"
              name="website"
              tabIndex={-1}
              autoComplete="off"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
            />
          </label>
          <section className={styles.sent}>
            <h2>This is everything that gets sent</h2>
            <dl>
              <div>
                <dt>What went wrong</dt>
                <dd dir="auto">{report.message || 'Nothing yet'}</dd>
              </div>
              <div>
                <dt>Page</dt>
                <dd>{report.page || 'Not filled in'}</dd>
              </div>
              <div>
                <dt>Device</dt>
                <dd>{report.device}</dd>
              </div>
              <div>
                <dt>Site version</dt>
                <dd>{report.site}</dd>
              </div>
            </dl>
            {removed && <p>Parts that looked personal were taken out.</p>}
          </section>
          {error && (
            <p className={styles.error} role="alert">
              {error}
            </p>
          )}
          <div className={styles.row}>
            <button
              type="submit"
              className={clsx('dim-button', styles.primary)}
              disabled={state === 'sending' || !report.message}
            >
              {state === 'sending' ? 'Sending…' : 'Send report'}
            </button>
            <Link to="/privacy">What is saved</Link>
          </div>
        </form>
      )}
    </div>
  );
}
