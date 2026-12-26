/* eslint css-modules/no-unused-class: off -- the challenge pages share one stylesheet */
import { DestinyAccount } from 'app/accounts/destiny-account';
import { classNames } from 'app/community/BuildsPage';
import { complain } from 'app/community/VoteBox';
import { communityOnline, useSession } from 'app/community/client';
import ShowPageLoading from 'app/dim-ui/ShowPageLoading';
import useConfirm from 'app/dim-ui/useConfirm';
import { t } from 'app/i18next-t';
import { usePageReady } from 'app/sign-in/page-ready';
import { askToSignIn$ } from 'app/sign-in/sign-in';
import { play } from 'app/sounds/sounds';
import { lazyWithRetry as lazy } from 'app/utils/chunk-load';
import { errorMessage } from 'app/utils/errors';
import { usePageTitle } from 'app/utils/hooks';
import clsx from 'clsx';
import { Suspense, useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import * as styles from './Challenge.m.scss';
import EntryPicker from './EntryPicker';
import Needs from './Needs';
import {
  ChallengeInfo,
  Entry,
  PastChallenge,
  forgetHub,
  getChallenge,
  getPast,
  leave,
  takeOut,
} from './client';
import { countdown, howItWorks } from './rules';
import { useNow } from './useNow';

// Only the owner needs this, and it brings the whole build engine
const OwnerPanel = lazy(() => import(/* webpackChunkName: "plan-challenge" */ './OwnerPanel'));

const day = (at: number) =>
  new Date(at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const points = (e: { up: number; fun: number }) =>
  `${plural(e.up + e.fun, 'point')} (${plural(e.up, 'upvote')}, ${e.fun} Fun)`;

/** The weekly challenge: this week's rules and entries, then every past winner. */
export default function ChallengePage({ account }: { account?: DestinyAccount }) {
  usePageTitle('Weekly Challenge');
  const session = useSession();
  const now = useNow();
  const [params, setParams] = useSearchParams();
  const fresh = params.get('enter') ?? undefined;
  const [info, setInfo] = useState<ChallengeInfo>();
  const defs = usePageReady(
    account,
    'cards',
    (info?.current?.items ?? []).flatMap((i) => i.hashes),
  );
  const [error, setError] = useState('');
  const [picking, setPicking] = useState(Boolean(fresh));
  const [dialog, confirm] = useConfirm();
  const user = session?.user.id;

  const load = useCallback(
    () =>
      communityOnline
        ? getChallenge()
            .then((i) => {
              setInfo(i);
              setError('');
            })
            .catch((e) => setError(errorMessage(e)))
        : setError("The weekly challenge isn't on yet."),
    [],
  );
  // Again after signing in, and when the clock runs out
  const ends = info?.current?.ends;
  const over = ends !== undefined && now >= ends;
  // Every minute once it is over, in case this device's clock runs ahead
  const again = over ? now : 0;
  useEffect(() => {
    load();
  }, [load, user, again]);

  if (!defs || (!info && !error)) {
    return <ShowPageLoading message={t('Loading.Profile')} />;
  }
  const c = info?.current;
  const mine = info?.mine;
  const admin = Boolean(account && session?.user.admin);
  const changed = async () => {
    forgetHub();
    await load();
  };
  const closePicker = () => {
    setPicking(false);
    if (fresh) {
      setParams({}, { replace: true });
    }
  };
  const drop = async () => {
    if (c && (await confirm('Take your build out? Points from this week are lost.'))) {
      try {
        await leave(c.id);
        await changed();
      } catch (e) {
        complain(e);
      }
    }
  };

  return (
    <div className={clsx('dim-page', styles.page)}>
      {dialog}
      {error && <p className={styles.notice}>{error}</p>}
      {info && !c && (
        <>
          <h1>Weekly Challenge</h1>
          <p className={styles.lead}>
            {info.next
              ? `Nothing is running right now. The next challenge starts in ${countdown(info.next - now)}.`
              : 'Nothing is running right now, and the next one has not been picked yet.'}
          </p>
          <p>
            Each challenge names a gun or exotic. You post a build that uses it, people vote, and
            the build with the most points at the weekly reset wins.
          </p>
        </>
      )}
      {c && (
        <>
          <header className={styles.head}>
            <div>
              <h1>{c.title}</h1>
              <p className={styles.left}>
                {over ? 'Counting the votes' : `Ends in ${countdown(c.ends - now)}`}
                <span className={styles.dim}>
                  , at the weekly reset on{' '}
                  {new Date(c.ends).toLocaleString(undefined, {
                    weekday: 'long',
                    hour: 'numeric',
                    minute: '2-digit',
                  })}
                </span>
              </p>
            </div>
            {!over && !mine && (
              <button
                type="button"
                data-sound="open"
                className={clsx('dim-button', styles.primary)}
                onClick={() =>
                  account ? setPicking(true) : askToSignIn$.next('enter the challenge')
                }
              >
                Enter a build
              </button>
            )}
            {!over && mine && !mine.out && (
              <div className={styles.row}>
                <Link className="dim-button" to={`../builds/${mine.build}`}>
                  My entry
                </Link>
                <button type="button" className="dim-button" onClick={() => setPicking(true)}>
                  Swap it
                </button>
                <button type="button" className="dim-button" onClick={drop}>
                  Leave
                </button>
              </div>
            )}
          </header>
          {mine?.out && (
            <p className={styles.notice}>Your entry was taken out of this challenge: {mine.why}</p>
          )}
          <Needs challenge={c} />
          {c.rules && <p className={styles.rules}>{c.rules}</p>}
          <details className={styles.how}>
            <summary>How the winner is picked</summary>
            <p>{howItWorks} The site owner can enter but can&apos;t win.</p>
          </details>
          {picking && account && !over && !mine?.out && (
            <EntryPicker
              challenge={c}
              fresh={fresh}
              current={mine?.build}
              onClose={closePicker}
              onEntered={async () => {
                play('success');
                closePicker();
                await changed();
              }}
            />
          )}
          <section>
            <h2>{c.entries.length ? plural(c.entries.length, 'entry', 'entries') : 'Entries'}</h2>
            {c.entries.length === 0 ? (
              <p>No entries yet. The first one is open.</p>
            ) : (
              <>
                {c.entries.length === 1 && (
                  <p className={styles.dim}>Only one entry so far. It still needs a vote to win.</p>
                )}
                <Entries
                  id={c.id}
                  entries={c.entries}
                  mine={mine?.build}
                  admin={admin}
                  onChange={changed}
                />
                <p className={styles.dim}>
                  Open a build to vote for it. You can vote for as many as you like.
                </p>
              </>
            )}
          </section>
        </>
      )}
      {admin && info && (
        <Suspense fallback={null}>
          <OwnerPanel info={info} onChange={changed} />
        </Suspense>
      )}
      {info && info.past.length > 0 && (
        <section>
          <h2>Past challenges</h2>
          <div className={styles.past}>
            {info.past.map((p) => (
              <Past key={p.id} challenge={p} admin={admin} onChange={changed} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function Entries({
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
              {e.place === 1 && <span className={styles.won}>Winner: </span>}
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
            <form
              className={styles.why}
              onSubmit={(ev) => {
                ev.preventDefault();
                out(e.author.id, true, why.text);
              }}
            >
              <input
                aria-label="Reason"
                placeholder="Reason. They will see it."
                required
                maxLength={200}
                value={why.text}
                onChange={(ev) => setWhy({ ...why, text: ev.target.value })}
              />
              <button type="submit" className="dim-button">
                Take it out
              </button>
            </form>
          )}
        </li>
      ))}
    </ol>
  );
}

function Past({
  challenge: c,
  admin,
  onChange,
}: {
  challenge: PastChallenge;
  admin: boolean;
  onChange: () => Promise<void>;
}) {
  const [entries, setEntries] = useState<Entry[]>();
  const show = () =>
    getPast(c.id)
      .then((r) => setEntries(r.entries))
      .catch(complain);
  return (
    <article className={styles.pastRow}>
      <div>
        <h3>{c.title}</h3>
        <p className={styles.dim}>
          {day(c.starts)} to {day(c.ends)}, {c.items.map((i) => i.name).join(' and ')},{' '}
          {plural(c.entries, 'entry', 'entries')}
        </p>
      </div>
      <p>
        {c.winner ? (
          <>
            <span className={styles.won}>Won by </span>
            <Link to={`../creators/${c.winner.author.id}`}>{c.winner.author.name}</Link> with{' '}
            <Link to={`../builds/${c.winner.build.id}`}>{c.winner.build.title}</Link>
            <span className={styles.dim}>, {points(c.winner)}</span>
          </>
        ) : c.won ? (
          "The winning build isn't on the site anymore."
        ) : c.entries ? (
          'No votes came in, so nobody won.'
        ) : (
          'Nobody entered.'
        )}
      </p>
      {c.entries > 0 && !entries && (
        <button type="button" className={styles.linkButton} onClick={show}>
          Show all entries
        </button>
      )}
      {entries && (
        <Entries
          id={c.id}
          entries={entries}
          admin={admin}
          onChange={async () => {
            await onChange();
            await show();
          }}
        />
      )}
    </article>
  );
}
