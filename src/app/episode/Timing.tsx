/* eslint css-modules/no-unused-class: off -- shares its stylesheet with EpisodePage */
import { showUndo } from 'app/notifications/undo';
import { TestedBuild, TestedWeek, saveWeek } from 'app/tested/client';
import { errorMessage } from 'app/utils/errors';
import { useLocalSetting } from 'app/utils/local-setting';
import clsx from 'clsx';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as styles from './Episode.m.scss';
import { Timer, readTimer } from './saved';
import { clock, readClock } from './text';

const fresh = readTimer(null);
/** As far into a video as the server takes */
const LONGEST = 43_200;

/** A clock to run next to the video. It stamps where each build starts and survives a reload. */
export default function Timing({
  id,
  week,
  onWeek,
}: {
  id: string;
  week: TestedWeek;
  onWeek: (w: TestedWeek) => void;
}) {
  const [stored, setSaved] = useLocalSetting<unknown>(`bm-episode-time-${id}`, fresh);
  const saved = useMemo(() => readTimer(stored), [stored]);
  const latest = useRef(saved);
  useEffect(() => {
    latest.current = saved;
  }, [saved]);
  const update = useCallback(
    (change: Partial<Timer>) => {
      latest.current = { ...latest.current, ...change };
      setSaved(latest.current);
    },
    [setSaved],
  );
  const [now, setNow] = useState(Date.now);
  const [error, setError] = useState('');
  const sending = useRef(false);
  const running = saved.since !== null;

  useEffect(() => {
    if (running) {
      const timer = setInterval(() => setNow(Date.now()), 250);
      return () => clearInterval(timer);
    }
  }, [running]);

  // One save at a time, so an old answer never lands on top of a newer time
  const inWeek = useRef(week.builds);
  useEffect(() => {
    inWeek.current = week.builds;
  }, [week.builds]);
  const send = useCallback(async () => {
    if (sending.current) {
      return;
    }
    sending.current = true;
    setError('');
    try {
      // A build can leave the week while its time waits here. The server would refuse the rest too.
      const here = new Set(inWeek.current.map((b) => b.build.id));
      const waiting = Object.entries(latest.current.unsaved);
      if (waiting.some(([b]) => !here.has(b))) {
        update({ unsaved: Object.fromEntries(waiting.filter(([b]) => here.has(b))) });
      }
      while (Object.keys(latest.current.unsaved).length) {
        const sent = latest.current.unsaved;
        const answer = await saveWeek(id, {
          builds: Object.entries(sent).map(([build, start]) => ({ build, start })),
        });
        onWeek(answer);
        update({
          unsaved: Object.fromEntries(
            Object.entries(latest.current.unsaved).filter(([b, start]) => sent[b] !== start),
          ),
        });
      }
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      sending.current = false;
    }
  }, [id, onWeek, update]);
  // Anything left from before a reload
  useEffect(() => {
    if (Object.keys(latest.current.unsaved).length) {
      send();
    }
  }, [send]);

  const setStarts = (starts: Record<string, number | null>) => {
    // Show it right away, here and in the chapters
    onWeek({
      ...week,
      builds: week.builds.map((b) =>
        b.build.id in starts ? { ...b, start: starts[b.build.id] } : b,
      ),
    });
    update({ unsaved: { ...latest.current.unsaved, ...starts } });
    send();
  };
  const startOf = (b: TestedBuild) =>
    b.build.id in saved.unsaved ? saved.unsaved[b.build.id] : b.start;

  const passed = (at: number) =>
    saved.before + (saved.since === null ? 0 : Math.max(0, at - saved.since));
  const stamp = (b: TestedBuild) =>
    setStarts({ [b.build.id]: Math.min(LONGEST, Math.floor(passed(Date.now()) / 1000)) });
  const order = saved.down ? week.builds.toReversed() : week.builds;
  const next = order.find((b) => startOf(b) === null);
  const started = running || saved.before > 0;

  const restart = () => {
    const some = week.builds.some((b) => startOf(b) !== null);
    if (some) {
      const old = Object.fromEntries(week.builds.map((b) => [b.build.id, startOf(b)]));
      showUndo('Started over. The old times are cleared', () => setStarts(old));
      setStarts(Object.fromEntries(week.builds.map((b) => [b.build.id, null])));
    }
    setNow(Date.now());
    update({ since: Date.now(), before: 0 });
  };

  return (
    <section>
      <h2>Times</h2>
      <p className={styles.dim}>
        Play the finished video and press Start at the same moment. Press the next build&apos;s
        button when its part begins. You can also type a time, like 4:35.
      </p>
      <div className={styles.timer}>
        <span className={styles.clock} role="timer" aria-label="Clock">
          {clock(passed(now) / 1000)}
        </span>
        {running && next && (
          <button
            type="button"
            className={clsx('dim-button', styles.primary, styles.next)}
            onClick={() => stamp(next)}
          >
            Next build: {next.build.title}
          </button>
        )}
        {!started && (
          <button
            type="button"
            className={clsx('dim-button', styles.primary, styles.next)}
            onClick={restart}
          >
            Start
          </button>
        )}
        {started && (
          <>
            <button
              type="button"
              className="dim-button"
              onClick={() => {
                const at = Date.now();
                setNow(at);
                update(running ? { since: null, before: passed(at) } : { since: at });
              }}
            >
              {running ? 'Pause' : 'Go on'}
            </button>
            <button type="button" className="dim-button" onClick={restart}>
              Start over
            </button>
          </>
        )}
        <label className={styles.check}>
          <input
            type="checkbox"
            checked={saved.down}
            onChange={(e) => update({ down: e.target.checked })}
          />
          Last place first
        </label>
      </div>
      {error && (
        <p className={styles.notice}>
          The times aren&apos;t saved yet. They&apos;re kept in this browser. {error}{' '}
          <button type="button" className={styles.linkButton} onClick={send}>
            Save again
          </button>
        </p>
      )}
      <ol className={styles.times}>
        {order.map((b) => (
          <li key={b.build.id} className={clsx(running && b === next && styles.current)}>
            <b>{b.pick ? 'My pick' : `#${b.place}`}</b>
            <span className={styles.what}>
              {b.build.title} <span className={styles.dim}>by {b.author.name}</span>
            </span>
            <TimeField
              name={b.build.title}
              value={startOf(b)}
              onChange={(start) => setStarts({ [b.build.id]: start })}
            />
            <button
              type="button"
              className="dim-button"
              disabled={!started}
              aria-label={`${b.build.title} starts now`}
              onClick={() => stamp(b)}
            >
              Now
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}

function TimeField({
  name,
  value,
  onChange,
}: {
  name: string;
  value: number | null;
  onChange: (start: number | null) => void;
}) {
  const [typed, setTyped] = useState<string>();
  const text = value === null ? '' : clock(value);
  const shown = typed ?? text;
  const wrong = shown.trim() !== '' && (readClock(shown) ?? Infinity) > LONGEST;
  return (
    <input
      type="text"
      inputMode="text"
      placeholder="m:ss"
      maxLength={8}
      aria-label={`Start of ${name}`}
      aria-invalid={wrong}
      title={wrong ? 'Type a time like 4:35' : undefined}
      value={shown}
      onChange={(e) => setTyped(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.currentTarget.blur();
        }
      }}
      onBlur={() => {
        if (typed === undefined || wrong) {
          return;
        }
        const start = typed.trim() ? readClock(typed)! : null;
        setTyped(undefined);
        if (start !== value) {
          onChange(start);
        }
      }}
    />
  );
}
