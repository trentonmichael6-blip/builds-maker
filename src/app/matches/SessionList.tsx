/* eslint css-modules/no-unused-class: off -- these files share one stylesheet */
import { useMemo, useState } from 'react';
import {
  MatchLog,
  TestSession,
  listSessions,
  recordOf,
  sessionMatches,
  tally,
} from './match-stats';
import * as styles from './Matches.m.scss';
import { day, lasted, matchCount } from './session-words';

const few = 5;

/** Sessions that are over. One without matches only shows while it is the last one. */
export default function SessionList({
  log,
  onOpen,
}: {
  log: MatchLog;
  onOpen: (s: TestSession) => void;
}) {
  const [all, setAll] = useState(false);
  const sessions = useMemo(
    () =>
      listSessions(log)
        .filter((s) => s.end)
        .map((s) => ({ s, t: tally(sessionMatches(log, s)) }))
        .filter(({ t }, i) => t.matches || !i),
    [log],
  );
  if (!sessions.length) {
    return null;
  }
  return (
    <section>
      <h2>Test sessions</h2>
      <ul className={styles.sessions}>
        {sessions.slice(0, all ? undefined : few).map(({ s, t }) => (
          <li key={`${s.build.id} ${s.start}`}>
            <button type="button" onClick={() => onOpen(s)}>
              <b>
                <bdi>{s.build.name}</bdi> {s.build.version}
              </b>
              <span>
                {day(s.start)}, {lasted(s.end! - s.start)}
              </span>
              <span>
                {t.matches
                  ? `${matchCount(t.matches)}, ${recordOf(t)
                      .map((r) => r.spoken)
                      .join(', ')}, ${t.kd.toFixed(2)} K/D`
                  : 'No matches yet'}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {sessions.length > few && !all && (
        <button type="button" className="dim-button" onClick={() => setAll(true)}>
          Show all {sessions.length}
        </button>
      )}
    </section>
  );
}
