/* eslint css-modules/no-unused-class: off -- the bell and the page share one stylesheet */
import { complain } from 'app/community/VoteBox';
import { communityOnline, useSession } from 'app/community/client';
import { Empty, Problem, Waiting } from 'app/dim-ui/State';
import { errorMessage } from 'app/utils/errors';
import { usePageTitle } from 'app/utils/hooks';
import clsx from 'clsx';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import * as styles from './Notify.m.scss';
import { Kind, Note, canHaveNotes, getNotes, kinds, markRead, saveOff } from './client';
import { setUnread } from './unread';
import { ago, sentence, target } from './words';

export default function NotificationsPage() {
  usePageTitle('Notifications');
  const session = useSession();
  const user = session?.user.id;
  const [notes, setNotes] = useState<Note[]>();
  const [off, setOff] = useState<Kind[]>([]);
  const [error, setError] = useState('');

  const [tries, setTries] = useState(0);
  useEffect(() => {
    if (!communityOnline || !user || !canHaveNotes()) {
      setNotes([]);
      return;
    }
    let canceled = false;
    setError('');
    getNotes()
      .then((r) => {
        if (!canceled) {
          setNotes(r.notes);
          setOff(r.off);
        }
      })
      .catch((e) => !canceled && setError(errorMessage(e)));
    return () => {
      canceled = true;
    };
  }, [user, tries]);

  const read = async (note?: Note) => {
    if (!user || note?.read) {
      return;
    }
    // Challenge news is read up to a moment, so older news goes with it
    const isNow = (n: Note) =>
      !note || n === note || (!note.ids.length && !n.ids.length && n.at <= note.at);
    setNotes((all) => all?.map((n) => (isNow(n) ? { ...n, read: true } : n)));
    try {
      setUnread(user, (await markRead(note)).unread);
    } catch (e) {
      complain(e);
    }
  };
  const toggle = async (kind: Kind) => {
    const next = off.includes(kind) ? off.filter((k) => k !== kind) : [...off, kind];
    setOff(next);
    try {
      await saveOff(next);
    } catch (e) {
      setOff(off);
      complain(e);
    }
  };

  return (
    <div className={clsx('dim-page', styles.page)}>
      <div className={styles.titleRow}>
        <h1>Notifications</h1>
        {notes?.some((n) => !n.read) && (
          <button type="button" className="dim-button" onClick={() => read()}>
            Mark all as read
          </button>
        )}
      </div>
      {error && <Problem onRetry={() => setTries(tries + 1)}>{error}</Problem>}
      {!notes && !error && <Waiting>Loading notifications</Waiting>}
      {notes?.length === 0 && (
        <Empty
          action={
            <Link className="dim-button" to="../builds">
              See builds
            </Link>
          }
        >
          Nothing yet. This is where you hear about comments, replies and new followers.
        </Empty>
      )}
      <ul className={styles.list}>
        {notes?.map((n) => (
          <li key={n.ids[0] ?? `${n.challenge?.id}${n.what}`}>
            <Link
              to={target(n)}
              className={clsx(styles.note, !n.read && styles.unread)}
              onClick={() => read(n)}
            >
              <span className={styles.what}>{sentence(n)}</span>
              {n.text && <span className={styles.quote}>{n.text}</span>}
              <span className={styles.when}>
                {!n.read && 'New, '}
                {ago(n.at)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {user && communityOnline && notes && (
        <fieldset className={styles.kinds}>
          <legend>Tell me about</legend>
          {(Object.keys(kinds) as Kind[]).map((k) => (
            <label key={k}>
              <input type="checkbox" checked={!off.includes(k)} onChange={() => toggle(k)} />
              {kinds[k]}
            </label>
          ))}
        </fieldset>
      )}
    </div>
  );
}
