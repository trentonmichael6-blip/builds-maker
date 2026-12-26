import { DestinyAccount } from 'app/accounts/destiny-account';
import { complain } from 'app/community/VoteBox';
import { ensureSession } from 'app/community/client';
import { Build, BuildStats } from 'app/community/types';
import useConfirm from 'app/dim-ui/useConfirm';
import { explainError } from 'app/matches/api';
import { showNotification } from 'app/notifications/notifications';
import { SignInNeeded, askToSignIn$ } from 'app/sign-in/sign-in';
import { DimError } from 'app/utils/dim-error';
import clsx from 'clsx';
import { useCallback, useEffect, useState } from 'react';
import * as styles from './Results.m.scss';
import {
  BuildResults as Results,
  addMatches,
  changeResults,
  getResults,
  removeResults,
} from './results';
import { enoughDecided, headline, kd } from './stats';
import { useCharacters, useMatchLog, useResults } from './useResults';

/** Minus the author's matches */
function others(r: Results): BuildStats {
  const keys = Object.keys(r.total) as (keyof BuildStats)[];
  return Object.fromEntries(
    keys.map((k) => [k, r.total[k] - r.author[k]]),
  ) as unknown as BuildStats;
}

/** How a build does in real matches, and the button to add yours. */
export default function BuildResults({
  build,
  account,
}: {
  build: Build;
  account?: DestinyAccount;
}) {
  const [data, setData] = useState<Results>();
  const [busy, setBusy] = useState('');
  const state = useResults();
  const log = useMatchLog();
  const characters = useCharacters();
  const [dialog, confirm] = useConfirm();

  const refresh = useCallback(() => {
    // The rest of the page is worth reading without it
    getResults(build.id).then(setData, () => undefined);
  }, [build.id]);
  useEffect(refresh, [refresh]);

  if (!data) {
    return null;
  }
  const joined = state.builds.some((b) => b.id === build.id);
  const { total, author, versions, recent } = data;
  const rest = others(data);

  const add = async () => {
    if (!account) {
      askToSignIn$.next('add your matches');
      return;
    }
    setBusy('Looking at your matches…');
    try {
      await ensureSession();
      const me = { id: build.id, mode: build.mode, classType: build.classType };
      changeResults((s) => ({ ...s, builds: [me, ...s.builds.filter((b) => b.id !== me.id)] }));
      const r = await addMatches(account, characters, log, build.id, (done, of) =>
        setBusy(`Checked ${done} of ${of} matches…`),
      );
      showNotification({
        type: r?.added ? 'success' : 'info',
        title: !r
          ? 'Your matches are being checked already'
          : r.added
            ? `Added ${r.added} ${r.added === 1 ? 'match' : 'matches'}`
            : 'No new matches with this build',
        body: r?.later
          ? "Bungie.net didn't answer for some of them. They will be tried again later."
          : 'New ones are added by themselves while Builds Maker is open.',
      });
      refresh();
    } catch (e) {
      if (e instanceof DimError) {
        showNotification({
          type: 'error',
          title: "Couldn't get your matches",
          body: explainError(e),
        });
      } else if (!(e instanceof SignInNeeded)) {
        complain(e);
      }
    } finally {
      setBusy('');
    }
  };
  const remove = async () => {
    if (!(await confirm(`Take your matches off ${build.title}?`))) {
      return;
    }
    try {
      await removeResults(build.id);
      changeResults(({ seen: { [build.id]: _, ...seen }, ...s }) => ({
        ...s,
        builds: s.builds.filter((b) => b.id !== build.id),
        seen,
        counted: Object.fromEntries(Object.entries(s.counted).filter(([, b]) => b !== build.id)),
      }));
      refresh();
    } catch (e) {
      complain(e);
    }
  };

  const oldFirst = recent.toReversed();
  const won = recent.filter((r) => r.win).length;
  const pve = recent.every((r) => r.kind === 'pve');
  return (
    <section>
      {dialog}
      <h2>In real matches</h2>
      {total.matches > 0 ? (
        <>
          <dl className={styles.numbers}>
            {headline(total).map((h) => (
              <div key={h.label}>
                <dt>{h.label}</dt>
                <dd>
                  {h.value}
                  {h.note && <small>{h.note}</small>}
                </dd>
              </div>
            ))}
          </dl>
          <p>
            {total.matches} {total.matches === 1 ? 'match' : 'matches'} from {total.players}{' '}
            {total.players === 1 ? 'player' : 'players'}.
            {total.matches < enoughDecided && ' Too few to say much yet.'}
          </p>
          {recent.length > 1 && (
            <div className={styles.form}>
              <span
                role="img"
                aria-label={`Last ${recent.length}: ${won} ${pve ? 'finished' : 'won'}`}
              >
                {oldFirst.map((r, i) => (
                  <i
                    key={i}
                    className={clsx(r.win && styles.win)}
                    title={`${r.win ? (r.kind === 'pve' ? 'Finished' : 'Won') : r.kind === 'pve' ? 'Not finished' : 'Lost'}, ${r.k} kills, ${r.d} deaths, ${new Date(r.at).toLocaleDateString()}`}
                  />
                ))}
              </span>
              Last {recent.length}, newest on the right. Tall means {pve ? 'finished' : 'won'}.
            </div>
          )}
          {(versions.length > 1 || (author.matches > 0 && rest.matches > 0)) && (
            <table className={styles.table}>
              <thead>
                <tr>
                  <td />
                  <th scope="col">Matches</th>
                  <th scope="col">{total.decided ? 'Won' : 'Finished'}</th>
                  <th scope="col">K/D</th>
                </tr>
              </thead>
              <tbody>
                {author.matches > 0 && rest.matches > 0 && (
                  <>
                    <Row name={build.author.name} s={author} />
                    <Row name="Everyone else" s={rest} />
                  </>
                )}
                {versions.length > 1 &&
                  versions.map((v) => <Row key={v.version} name={`Version ${v.version}`} s={v} />)}
              </tbody>
            </table>
          )}
        </>
      ) : (
        <p>No matches yet. If you run this build, add yours.</p>
      )}
      <div className={styles.actions}>
        <button type="button" className="dim-button" disabled={Boolean(busy)} onClick={add}>
          {busy || (joined || data.mine ? 'Check for new matches' : 'Add my matches')}
        </button>
        {(joined || data.mine > 0) && !busy && (
          <button type="button" className={styles.link} onClick={remove}>
            Take mine off{data.mine > 0 && ` (${data.mine})`}
          </button>
        )}
      </div>
      <p className={styles.dim}>
        Every match is checked with Bungie.net. It counts when this build&apos;s guns got at least
        60% of the gun kills.
      </p>
    </section>
  );
}

function Row({ name, s }: { name: string; s: BuildStats }) {
  const [good, of] = s.decided ? [s.wins, s.decided] : [s.clears, s.runs];
  return (
    <tr>
      <th scope="row">{name}</th>
      <td>{s.matches}</td>
      <td>
        {good} of {of}
      </td>
      <td>{kd(s)}</td>
    </tr>
  );
}
