/* eslint css-modules/no-unused-class: off -- these files share one stylesheet */
import { useEffect, useState } from 'react';
import { serverNow } from './clock';
import { MatchLog, TestSession, recordOf, sessionMatches, tally } from './match-stats';
import * as styles from './Matches.m.scss';
import { clock, lasted } from './session-words';

const forgotten = 8 * 60 * 60 * 1000;

function Clock({ start }: { start: number }) {
  const [now, setNow] = useState(serverNow);
  useEffect(() => {
    const timer = setInterval(() => setNow(serverNow()), 1000);
    return () => clearInterval(timer);
  }, []);
  return (
    <>
      <span className={styles.clock} role="timer" aria-label="Time testing">
        {clock(now - start)}
      </span>
      {now - start > forgotten && (
        <p className={styles.dim}>This has been on for {lasted(now - start)}. Still testing?</p>
      )}
    </>
  );
}

/** What is being tested right now: the clock, the score so far, and Stop. */
export default function SessionPanel({
  log,
  session,
  checked,
  error,
  onStop,
}: {
  log: MatchLog;
  session: TestSession;
  checked?: number;
  error: string;
  onStop: () => void;
}) {
  const t = tally(sessionMatches(log, session));
  return (
    <section className={styles.live} aria-label="Test session">
      <div className={styles.liveTop}>
        <div>
          <h2>
            Testing <bdi>{session.build.name}</bdi> {session.build.version}
          </h2>
          <Clock key={session.start} start={session.start} />
        </div>
        <button type="button" className={styles.stop} onClick={onStop}>
          Stop
        </button>
      </div>
      <dl className={styles.numbers} aria-live="polite">
        <div>
          <dt>Matches</dt>
          <dd>{t.matches}</dd>
        </div>
        {recordOf(t).map((r) => (
          <div key={r.label}>
            <dt>{r.label}</dt>
            <dd aria-label={r.spoken}>{r.value}</dd>
          </div>
        ))}
        <div>
          <dt>K/D</dt>
          <dd>{t.matches ? t.kd.toFixed(2) : '-'}</dd>
        </div>
      </dl>
      <p className={styles.dim}>
        {error
          ? `Couldn't check for matches. ${error}`
          : `Every match you load into before you press Stop counts for this build. They show up here a few minutes after they end.${
              checked
                ? ` Checked at ${new Date(checked).toLocaleTimeString([], { timeStyle: 'short' })}.`
                : ''
            }`}
      </p>
    </section>
  );
}
