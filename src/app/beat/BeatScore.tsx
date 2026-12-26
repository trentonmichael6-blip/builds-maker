/* eslint css-modules/no-unused-class: off -- SetTarget shares this stylesheet */
import { DestinyAccount } from 'app/accounts/destiny-account';
import { complain } from 'app/community/VoteBox';
import { ensureSession, useSession } from 'app/community/client';
import { Build } from 'app/community/types';
import useConfirm from 'app/dim-ui/useConfirm';
import { explainError } from 'app/matches/api';
import { useCharacters } from 'app/results/useResults';
import { SignInNeeded, askToSignIn$ } from 'app/sign-in/sign-in';
import { play } from 'app/sounds/sounds';
import { shortName } from 'app/traffic/links';
import { lazyWithRetry as lazy } from 'app/utils/chunk-load';
import { DimError } from 'app/utils/dim-error';
import { errorMessage } from 'app/utils/errors';
import clsx from 'clsx';
import { Suspense, useEffect, useRef, useState } from 'react';
import * as styles from './Beat.m.scss';
import { Beat, Outcome, minKills, modeName, showScore, unit } from './scores';
import { getBeat, putBack, sendBest, takeOff } from './send';

// Only for the owner and creators
const SetTarget = lazy(() => import(/* webpackChunkName: "set-target" */ './SetTarget'));

const firstFew = 5;
const day = (time: number) =>
  new Date(time).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

/** A result on this build that anyone can try to beat. Nothing when there isn't one. */
export default function BeatScore({ build, account }: { build: Build; account?: DestinyAccount }) {
  const [data, setData] = useState<Beat>();
  const [busy, setBusy] = useState('');
  const [said, setSaid] = useState<Outcome>();
  const [picking, setPicking] = useState(false);
  const [all, setAll] = useState(false);
  const session = useSession();
  const characters = useCharacters();
  const no = useRef(new Set<string>());
  const [dialog, confirm] = useConfirm();
  const me = account && session?.user.id;

  useEffect(() => {
    let canceled = false;
    // The rest of the page is worth reading without it
    getBeat(build.id).then(
      (d) => !canceled && setData(d),
      () => undefined,
    );
    return () => {
      canceled = true;
    };
  }, [build.id, me]);

  if (!data) {
    return null;
  }
  const { target, mine, top, tried, beaten, taken = [] } = data;
  const canSet = Boolean(account && data.canSet);
  const picker = picking && account && (
    <Suspense fallback={<p>Loading…</p>}>
      <SetTarget
        build={build}
        account={account}
        onSet={(d) => {
          setData(d);
          setSaid(undefined);
          setPicking(false);
          no.current.clear();
        }}
        onClose={() => setPicking(false)}
      />
    </Suspense>
  );
  if (!target) {
    return canSet ? (
      <section>
        {picking ? (
          picker
        ) : (
          <button type="button" className="dim-button" onClick={() => setPicking(true)}>
            Set a score to beat
          </button>
        )}
      </section>
    ) : null;
  }

  const { metric } = target;
  const own = me === target.user.id;
  const mode = modeName(target.mode);
  const run = async (fn: () => Promise<Beat>) => {
    try {
      setData(await fn());
      setSaid(undefined);
      no.current.clear();
    } catch (e) {
      complain(e);
    }
  };
  const submit = async () => {
    if (!account) {
      askToSignIn$.next('send in your score');
      return;
    }
    setSaid(undefined);
    setBusy('Looking at your matches…');
    try {
      await ensureSession();
      const o = await sendBest(account, characters, build, { target, mine }, no.current, setBusy);
      setSaid(o);
      if (o.state) {
        setData(o.state);
      }
      if (o.kind !== 'nothing') {
        play(o.kind === 'beat' ? 'success' : 'notice');
      }
    } catch (e) {
      if (!(e instanceof SignInNeeded)) {
        setSaid({
          kind: 'nothing',
          title: e instanceof DimError ? "Couldn't get your matches" : "That didn't work",
          body: e instanceof DimError ? explainError(e) : errorMessage(e),
        });
        // Someone may have changed or removed the score in the meantime
        if ([404, 409].includes((e as { status?: number }).status ?? 0)) {
          getBeat(build.id).then(setData, () => undefined);
        }
      }
    } finally {
      setBusy('');
    }
  };

  return (
    <section>
      {dialog}
      <h2>Beat {shortName(target.user.name)}&apos;s score</h2>
      <div className={styles.score}>
        <b>{showScore(metric, target.score)}</b>
        <span>
          <strong>{unit(metric, target.score)}</strong> in one {mode ?? 'match'}
          {mode && ' match'}
          <small>
            {metric === 'kd'
              ? `${target.k} kills, ${target.d} deaths`
              : `${target.d} ${target.d === 1 ? 'death' : 'deaths'}`}
            , {day(target.at)}
            {target.version !== build.version && `, on version ${target.version}`}
          </small>
        </span>
      </div>
      <p className={styles.rules}>
        {metric === 'kd'
          ? `Get a better K/D with at least ${minKills} kills`
          : 'Get more kills than that'}{' '}
        with this build in one full {mode ?? 'match of the same mode'}
        {mode && ' match'}, played after {day(target.created)}. Its guns need 60% of your gun kills.
      </p>

      {tried > 0 ? (
        <>
          <p>
            {beaten} of {tried} {tried === 1 ? 'person' : 'people'} beat it.
          </p>
          <ol className={styles.list}>
            {(all ? top : top.slice(0, firstFew)).map((t, i) => (
              <li key={t.user.id} className={clsx(t.user.id === me && styles.mine)}>
                <span className={styles.place}>{i + 1}</span>
                <span className={styles.name}>
                  {shortName(t.user.name)}
                  {t.user.id === me && ' (you)'}
                </span>
                {t.score > target.score && <span className={styles.won}>Beat it</span>}
                <span className={styles.number}>
                  <b>{showScore(metric, t.score)}</b>{' '}
                  {metric === 'kd' ? `${t.k} / ${t.d}` : unit(metric, t.score)}
                </span>
                {account && session?.user.admin && (
                  <button
                    type="button"
                    className={styles.link}
                    aria-label={`Take off ${shortName(t.user.name)}'s score`}
                    onClick={async () => {
                      if (
                        await confirm(
                          `Take off ${shortName(t.user.name)}'s score? They can't send another until you put it back or change the score to beat.`,
                        )
                      ) {
                        await run(() => takeOff(build.id, t.user.id));
                      }
                    }}
                  >
                    Take off
                  </button>
                )}
              </li>
            ))}
          </ol>
          {mine && mine.place > top.length && (
            <p>
              You&apos;re number {mine.place} with {showScore(metric, mine.score)}{' '}
              {unit(metric, mine.score)}.
            </p>
          )}
          {!all && top.length > firstFew && (
            <button type="button" className={styles.link} onClick={() => setAll(true)}>
              Show the top {top.length}
            </button>
          )}
        </>
      ) : (
        <p>Nobody has sent a score in yet.</p>
      )}
      {taken.map((t) => (
        <p key={t.user.id} className={styles.dim}>
          Taken off: {shortName(t.user.name)}, {showScore(metric, t.score)}{' '}
          <button
            type="button"
            className={styles.link}
            onClick={() => run(() => putBack(build.id, t.user.id))}
          >
            Put back
          </button>
        </p>
      ))}

      <div className={styles.actions}>
        {!own && !data.off && (
          <button
            type="button"
            className={clsx('dim-button', styles.primary)}
            disabled={Boolean(busy)}
            onClick={submit}
          >
            {busy || 'Submit my best match'}
          </button>
        )}
        {mine && !busy && (
          <button
            type="button"
            className={styles.link}
            onClick={async () => {
              if (await confirm('Take your score off this build?')) {
                await run(() => takeOff(build.id, 'me'));
              }
            }}
          >
            Take mine off
          </button>
        )}
        {canSet && !picking && (
          <button type="button" className="dim-button" onClick={() => setPicking(true)}>
            Change the score
          </button>
        )}
        {account && data.canRemove && (
          <button
            type="button"
            className="dim-button"
            onClick={async () => {
              if (
                await confirm(
                  tried
                    ? `Remove the score to beat? ${tried} sent in by others ${tried === 1 ? 'goes' : 'go'} with it, and can't be brought back.`
                    : 'Remove the score to beat?',
                )
              ) {
                await run(() => takeOff(build.id, 'target'));
              }
            }}
          >
            Remove the score
          </button>
        )}
      </div>
      {data.off && (
        <p>
          The site owner took your score off this one. You can try again when the score to beat
          changes.
        </p>
      )}
      <div role="status">
        {said && (
          <div className={clsx(styles.said, said.kind === 'beat' && styles.beat)}>
            <b>{said.title}</b>
            {said.body && <p>{said.body}</p>}
          </div>
        )}
      </div>
      {picker}
    </section>
  );
}
