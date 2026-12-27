/* eslint css-modules/no-unused-class: off -- the challenge pages share one stylesheet */
import { classNames } from 'app/community/BuildsPage';
import { complain } from 'app/community/VoteBox';
import { voteBuild } from 'app/community/client';
import Form, { Send } from 'app/forms/Form';
import clsx from 'clsx';
import { useState } from 'react';
import { Link } from 'react-router';
import * as styles from './Challenge.m.scss';
import { Entry, takeOut } from './client';
import { mostlyNew, ordinal, plural, points } from './places';

/** Everyone in a challenge, with the owner's buttons to take entries out. */
export default function Entries({
  id,
  entries,
  mine,
  admin,
  open,
  onChange,
}: {
  id: string;
  entries: Entry[];
  mine?: string;
  admin: boolean;
  /** Still taking votes */
  open: boolean;
  onChange: () => Promise<void>;
}) {
  const [why, setWhy] = useState<{ user: string; text: string }>();
  const [busy, setBusy] = useState(false);
  const vote = async (e: Entry, v: { v?: number; fun?: boolean }) => {
    setBusy(true);
    try {
      await voteBuild(e.build.id, v);
      await onChange();
    } catch (err) {
      complain(err);
    } finally {
      setBusy(false);
    }
  };
  const voteButton = (label: string, on: boolean, run: () => void) => (
    <button
      type="button"
      data-sound="vote"
      disabled={busy}
      aria-pressed={on}
      className={clsx('dim-button', { selected: on })}
      onClick={run}
    >
      {label}
    </button>
  );
  const out = async (user: string, on: boolean, text: string) => {
    try {
      await takeOut(id, user, on, text);
      setWhy(undefined);
      await onChange();
    } catch (e) {
      complain(e);
    }
  };
  return (
    <ol className={styles.entries}>
      {entries.map((e) => (
        <li
          key={e.author.id}
          className={clsx({ [styles.mine]: mine === e.build.id, [styles.gone]: e.out || e.hidden })}
        >
          <Link to={`../builds/${e.build.id}`} className={styles.entry}>
            <b>
              {e.place !== null && e.place <= 5 && (
                <span className={styles.won}>{ordinal(e.place)}: </span>
              )}
              {e.build.title}
            </b>
            <span className={styles.dim}>
              by {e.author.name}, {classNames[e.build.classType]}, {e.build.mode}
              {e.judge && ', not in the running'}
              {e.hidden && ', hidden'}
              {e.out && `, taken out: ${e.why}`}
            </span>
          </Link>
          {open && mine !== e.build.id && !e.out && !e.hidden && (
            <span className={styles.row} role="group" aria-label={`Vote on ${e.build.title}`}>
              {voteButton('Upvote', e.myVote === 1, () => vote(e, { v: e.myVote === 1 ? 0 : 1 }))}
              {voteButton('Fun', Boolean(e.myFun), () => vote(e, { fun: !e.myFun }))}
            </span>
          )}
          <span className={styles.points}>{points(e)}</span>
          {admin && mostlyNew(e) && (
            <span className={styles.warn}>
              {e.newPoints} of {plural(e.up + e.fun, 'point')} came from accounts made after this
              challenge started. Only you see this.
            </span>
          )}
          {admin &&
            (e.out ? (
              <button
                type="button"
                className="dim-button"
                onClick={() => out(e.author.id, false, '')}
              >
                Put back
              </button>
            ) : (
              <button
                type="button"
                className="dim-button"
                aria-expanded={why?.user === e.author.id}
                onClick={() =>
                  setWhy(why?.user === e.author.id ? undefined : { user: e.author.id, text: '' })
                }
              >
                Disqualify
              </button>
            ))}
          {why?.user === e.author.id && (
            <Form className={styles.why} onSend={() => out(e.author.id, true, why.text)}>
              <label>
                <input
                  name="why"
                  aria-label="Reason"
                  placeholder="Reason. They will see it."
                  data-missing="Say why. They will see it."
                  required
                  maxLength={200}
                  value={why.text}
                  onChange={(ev) => setWhy({ ...why, text: ev.target.value })}
                />
              </label>
              <Send>Take it out</Send>
            </Form>
          )}
        </li>
      ))}
    </ol>
  );
}
