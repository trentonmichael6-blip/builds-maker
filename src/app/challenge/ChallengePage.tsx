/* eslint css-modules/no-unused-class: off -- the challenge pages share one stylesheet */
import { DestinyAccount } from 'app/accounts/destiny-account';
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
import Entries from './Entries';
import EntryPicker from './EntryPicker';
import Needs from './Needs';
import { ChallengeInfo, PastChallenge, forgetHub, getChallenge, leave } from './client';
import { day, plural, points } from './places';
import { countdown, howItWorks } from './rules';
import { useNow } from './useNow';

// Only the owner needs this, and it brings the whole build engine
const OwnerPanel = lazy(() => import(/* webpackChunkName: "plan-challenge" */ './OwnerPanel'));

/** The weekly challenge: this week's rules and entries, then the past ones. */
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
            Each challenge names a gun or exotic. You post a build that uses it, and people vote.
            The 5 builds with the most points at the weekly reset get tested.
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
          <p>
            <Link to="../wheel">Spin the Exotic Wheel</Link>{' '}
            <span className={styles.dim}>for a random exotic to build around.</span>
          </p>
          {c.rules && <p className={styles.rules}>{c.rules}</p>}
          <details className={styles.how}>
            <summary>How the top 5 is picked</summary>
            <p>{howItWorks} The site owner can enter but can&apos;t place.</p>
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
                  <p className={styles.dim}>
                    Only one entry so far. It still needs a vote to place.
                  </p>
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
          <div className={styles.head}>
            <h2>Past challenges</h2>
            <Link to="../tested">Tested builds and season points</Link>
          </div>
          <div className={styles.past}>
            {info.past.map((p) => (
              <Past key={p.id} challenge={p} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function Past({ challenge: c }: { challenge: PastChallenge }) {
  return (
    <article className={styles.pastRow}>
      <div>
        <h3>
          <Link to={`../challenge/${c.id}`}>{c.title}</Link>
        </h3>
        <p className={styles.dim}>
          {day(c.starts)} to {day(c.ends)}, {c.items.map((i) => i.name).join(' and ')},{' '}
          {plural(c.entries, 'entry', 'entries')}
        </p>
      </div>
      <p>
        {c.winner ? (
          <>
            <span className={styles.won}>First place: </span>
            <Link to={`../builds/${c.winner.build.id}`}>{c.winner.build.title}</Link> by{' '}
            <Link to={`../creators/${c.winner.author.id}`}>{c.winner.author.name}</Link>
            <span className={styles.dim}>, {points(c.winner)}</span>
          </>
        ) : c.won ? (
          "The build in first place isn't on the site anymore."
        ) : c.entries ? (
          'No votes came in, so nothing placed.'
        ) : (
          'Nobody entered.'
        )}
      </p>
      {c.entries > 0 && (
        <Link to={`../challenge/${c.id}`}>
          {c.placed > 1 ? `See the top ${c.placed}` : 'See the results'}
        </Link>
      )}
    </article>
  );
}
