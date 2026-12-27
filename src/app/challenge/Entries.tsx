/* eslint css-modules/no-unused-class: off -- the challenge pages share one stylesheet */
import { classNames } from 'app/community/BuildsPage';
import { complain } from 'app/community/VoteBox';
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
  onChange,
}: {
  id: string;
  entries: Entry[];
  mine?: string;
  admin: boolean;
  onChange: () => Promise<void>;
}) {
  const [why, setWhy] = useState<{ user: string; text: string }>();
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
