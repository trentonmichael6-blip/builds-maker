/* eslint css-modules/no-unused-class: off -- the wheel's parts share one stylesheet */
import { ChallengeInfo, Plan, forgetHub, getChallenge, planChallenge } from 'app/challenge/client';
import { WEEK, openWeeks, thisWeek, twistText, weekName } from 'app/challenge/rules';
import { errorMessage } from 'app/utils/errors';
import clsx from 'clsx';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import * as styles from './Wheel.m.scss';
import { WheelRule } from './client';
import { about } from './data';
import { Exotic, planRule, wordsLeft } from './pool';

/** Owner only: turn a spin into a weekly challenge. Nothing is saved until the last button. */
export default function MakeChallenge({
  exotic,
  rule,
  onMade,
}: {
  exotic: Exotic;
  rule?: WheelRule;
  onMade: () => void;
}) {
  const [info, setInfo] = useState<ChallengeInfo>();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState(`${exotic.name} week`.slice(0, 60));
  const [words, setWords] = useState('');
  const [starts, setStarts] = useState<number>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [made, setMade] = useState<number>();

  const load = async () => {
    const i = await getChallenge();
    const now = thisWeek(i.now);
    const weeks = openWeeks(i);
    setInfo(i);
    // The next free week, not the one that is half gone
    setStarts(weeks.find((w) => w > now) ?? weeks[0]);
  };
  useEffect(() => {
    if (open) {
      load().catch((e) => setError(errorMessage(e)));
    }
  }, [open]);

  if (made !== undefined) {
    return (
      <section className={styles.panel}>
        <h2>{title} is planned</h2>
        <p>
          It runs {weekName(made)} to {weekName(made + WEEK)}.{' '}
          <Link to="../challenge">See or change it on the challenge page</Link>
        </p>
      </section>
    );
  }
  if (!open) {
    return (
      <section className={styles.panel}>
        <button
          type="button"
          className={clsx('dim-button', styles.primary)}
          onClick={() => setOpen(true)}
        >
          Make this the challenge
        </button>
        <p className={styles.dim}>Only you can see this. You choose the week and words first.</p>
      </section>
    );
  }

  const weeks = info ? openWeeks(info) : [];
  const now = info && thisWeek(info.now);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (starts === undefined) {
      return;
    }
    const plan: Plan = {
      title,
      items: [{ name: exotic.name, hashes: exotic.hashes.slice(0, 20) }],
      starts,
      ...planRule(rule, words),
    };
    setBusy(true);
    setError('');
    try {
      await planChallenge(plan);
      forgetHub();
      setMade(starts);
      onMade();
    } catch (err) {
      if ((err as { status?: number }).status === 409) {
        // Someone, or another tab, got there first. Show what is free now.
        await load().catch(() => undefined);
        setError(
          'That week already has a challenge, so nothing was saved. The next free week is picked below.',
        );
      } else {
        setError(errorMessage(err));
      }
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className={styles.panel}>
      <h2>Make this the challenge</h2>
      <form className={styles.form} onSubmit={save}>
        <dl>
          <div>
            <dt>Everyone has to use</dt>
            <dd>
              <b>{exotic.name}</b> <span className={styles.dim}>{about(exotic)}</span>
            </dd>
          </div>
          <div>
            <dt>Rule</dt>
            <dd>
              <b>{rule ? rule.text : 'None'}</b>{' '}
              {rule && (
                <span className={styles.dim}>
                  {rule.twist
                    ? `The site checks this: ${twistText(rule.twist)}.`
                    : "On trust. It goes in the challenge's text."}
                </span>
              )}
            </dd>
          </div>
        </dl>
        <label>
          <span>Title</span>
          <input required maxLength={60} value={title} onChange={(e) => setTitle(e.target.value)} />
        </label>
        <label>
          <span>Your own words (optional)</span>
          <textarea
            rows={3}
            maxLength={wordsLeft(rule)}
            placeholder="What makes this one fun, or anything people should know"
            value={words}
            onChange={(e) => setWords(e.target.value)}
          />
        </label>
        {info && (
          <label>
            <span>Week</span>
            <select
              value={starts}
              onChange={(e) => {
                setStarts(Number(e.target.value));
                setError('');
              }}
            >
              {weeks.map((w) => (
                <option key={w} value={w}>
                  {w === now
                    ? `This week, starts right away and ends ${weekName(w + WEEK)}`
                    : `${weekName(w)} to ${weekName(w + WEEK)}`}
                </option>
              ))}
            </select>
          </label>
        )}
        {info?.current && (
          <p className={styles.dim}>{info.current.title} is running and stays as it is.</p>
        )}
        {error && (
          <p className={styles.notice} role="alert">
            {error}
          </p>
        )}
        <div className={styles.row}>
          <button
            type="submit"
            disabled={busy || starts === undefined}
            className={clsx('dim-button', styles.primary)}
          >
            {starts !== undefined && starts === now ? 'Start it now' : 'Schedule it'}
          </button>
          <button type="button" className="dim-button" onClick={() => setOpen(false)}>
            Cancel
          </button>
        </div>
      </form>
    </section>
  );
}
