/* eslint css-modules/no-unused-class: off -- shared with OverlayPage */
import { Match, recordOf, tally } from 'app/matches/match-stats';
import clsx from 'clsx';
import * as styles from './Overlay.m.scss';
import { Look, OverlayData, Part, counted } from './overlay-data';
import { Watched, delayWords } from './watch';

const resultOf = (m: Match) =>
  m.won === undefined ? (m.finished ? 'Finished' : 'Left') : m.won ? 'Win' : 'Loss';

/**
 * What people see on stream. It fills whatever box it is in, so the source in OBS, or the preview
 * on the Match Log, sets how big it is.
 */
export default function OverlayPlate({
  data,
  look,
  matches,
  delay,
  now,
  fresh,
}: {
  data: Pick<OverlayData, 'session' | 'kinds'>;
  look: Look;
  matches: readonly Match[];
  delay: Pick<Watched, 'newest' | 'took' | 'checked' | 'private'>;
  now: number;
  /** A match just landed */
  fresh?: boolean;
}) {
  const { session } = data;
  if (!session || (session.end && look.idle === 'hide')) {
    return null;
  }
  const show = (p: Part) => !look.hide.includes(p);
  const list = counted(matches, session, data.kinds);
  const t = tally(list);
  // Until Bungie.net has answered, 0-0 would be a guess
  const known = Boolean(delay.checked) && !delay.private;
  const last = list.at(0);
  const good = last && (last.won ?? last.finished);
  const cell = (label: string, value: string, className?: string) => (
    <div key={label} className={clsx(styles.cell, className)}>
      <span>{label}</span>
      <b>{value}</b>
    </div>
  );
  return (
    <div
      className={clsx(styles.room, styles[look.size], {
        [styles.box]: look.layout === 'box',
        [styles.right]: look.side === 'right',
        [styles.fresh]: fresh,
      })}
    >
      <div className={styles.plate}>
        <div className={styles.top}>
          <div className={styles.build}>
            <span>{session.end ? 'Last session' : 'Now testing'}</span>
            <b>
              <bdi className={styles.name}>{session.name}</bdi>
              {show('version') && session.version && <i>{session.version}</i>}
            </b>
          </div>
          <div className={styles.cells}>
            {show('record') && recordOf(t).map((r) => cell(r.label, known ? r.value : '-'))}
            {show('kd') && cell('K/D', known && t.matches ? t.kd.toFixed(2) : '-')}
            {show('last') &&
              last &&
              cell(
                'Last match',
                `${resultOf(last)} ${last.k}/${last.d}/${last.a}`,
                good ? styles.win : styles.loss,
              )}
          </div>
        </div>
        {(show('delay') || delay.private) && (
          <div className={styles.delay}>
            {delayWords(delay, now).map((w) => (
              <span key={w}>{w}</span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
