/* eslint css-modules/no-unused-class: off -- the results pages share one stylesheet */
import { DestinyAccount } from 'app/accounts/destiny-account';
import Entries from 'app/challenge/Entries';
import { Challenge, Entry, forgetHub, getPast } from 'app/challenge/client';
import { day, ordinal, plural, points, split, standing, ties, total } from 'app/challenge/places';
import { countdown, twistText } from 'app/challenge/rules';
import { useNow } from 'app/challenge/useNow';
import VideoEmbed from 'app/community/VideoEmbed';
import { communityOnline, useSession } from 'app/community/client';
import { youtube } from 'app/community/video';
import ShowPageLoading from 'app/dim-ui/ShowPageLoading';
import { Problem } from 'app/dim-ui/State';
import { t } from 'app/i18next-t';
import { DefItemIcon } from 'app/inventory/ItemIcon';
import CopyLink from 'app/share-card/CopyLink';
import { useItemDefs } from 'app/sign-in/lite-defs';
import { usePageReady } from 'app/sign-in/page-ready';
import { WatchButton } from 'app/traffic/Watch';
import { lazyWithRetry as lazy } from 'app/utils/chunk-load';
import { errorMessage } from 'app/utils/errors';
import { usePageTitle } from 'app/utils/hooks';
import clsx from 'clsx';
import { Suspense, useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import BuildRow from './BuildRow';
import { Finding, Score } from './Finding';
import * as styles from './Tested.m.scss';
import { TestedWeek, Tester, getWeek, topFive } from './client';
import { headline, shortName } from './words';

// Only the owner needs this
const Editor = lazy(() => import(/* webpackChunkName: "test-editor" */ './Editor'));

type Results = Challenge & { entries: Entry[] };

/** One challenge: its top 5 and how they were picked, or live standings while it runs. */
export default function ResultsPage({ account }: { account?: DestinyAccount }) {
  const { challengeId = '' } = useParams();
  const session = useSession();
  const admin = Boolean(account && session?.user.admin);
  const now = useNow();
  const [data, setData] = useState<Results>();
  const [week, setWeek] = useState<TestedWeek & { by?: Tester }>();
  const [error, setError] = useState('');
  usePageTitle(data?.title ?? 'Results');
  const defs = usePageReady(account, 'cards', [
    ...(data?.items ?? []).flatMap((i) => i.hashes),
    ...[...(data?.entries ?? []), ...(week?.builds ?? [])].flatMap((e) => e.look?.equipped ?? []),
  ]);

  const load = useCallback(async () => {
    if (!communityOnline) {
      setError("The weekly challenge isn't on yet.");
      return;
    }
    try {
      const r = await getPast(challengeId);
      // The results are worth reading without the test
      setWeek(r.over ? await getWeek(challengeId).catch(() => undefined) : undefined);
      setData(r);
      setError('');
    } catch (e) {
      setError(errorMessage(e));
    }
  }, [challengeId]);
  // Again when the clock runs out, then every minute until the votes are counted
  const again = data && !data.over && now >= data.ends ? now : 0;
  const user = session?.user.id;
  useEffect(() => {
    load();
  }, [load, user, again]);

  if (error && !data) {
    return (
      <div className={clsx('dim-page', styles.page)}>
        <h1>The results didn&apos;t load</h1>
        <Problem onRetry={load}>{error}</Problem>
        <Link to="../challenge">Weekly Challenge</Link>
      </div>
    );
  }
  if (!defs || data?.id !== challengeId) {
    return <ShowPageLoading message={t('Loading.Profile')} />;
  }

  const top = data.over ? topFive(data.entries) : standing(data.entries).slice(0, 5);
  const picks = week?.builds.filter((b) => b.pick) ?? [];
  const shown = new Set([...top, ...picks].map((e) => e.build.id));
  const film = youtube(week?.video);
  const rest = data.entries.filter((e) => !shown.has(e.build.id) && !e.out && !e.hidden);
  return (
    <div className={clsx('dim-page', styles.page)}>
      <header className={styles.head}>
        <div>
          <p className={styles.kicker}>
            <Link to="../challenge">Weekly Challenge</Link>, {day(data.starts)} to {day(data.ends)}
          </p>
          <h1>{data.title}</h1>
          {!data.over && (
            <p className={styles.live}>
              {now < data.ends ? `Ends in ${countdown(data.ends - now)}` : 'Counting the votes'}
            </p>
          )}
        </div>
        <Gear challenge={data} />
      </header>
      {data.rules && <p className={styles.rules}>{data.rules}</p>}

      {film && <VideoEmbed video={film} title={data.title} />}
      {film && <WatchButton id={film.id} />}

      <section>
        <div className={styles.titleRow}>
          <h2>{headline(data, top.length, Boolean(film))}</h2>
          {data.over ? (
            top.length > 0 && <CopyLink path={`/top-5/${data.id}`} />
          ) : (
            <Link className="dim-button" to="../challenge">
              Enter or vote
            </Link>
          )}
        </div>
        {top.length > 0 && (
          <ol
            className={styles.top}
            style={{ '--beside': Math.max(top.length - 1, 1) } as React.CSSProperties}
          >
            {top.map((e, i) => {
              const tested = week?.builds.find((b) => b.build.id === e.build.id);
              return (
                <BuildRow
                  key={e.build.id}
                  build={e.build}
                  author={e.author}
                  look={e.look}
                  lead={i === 0}
                  verdict={Boolean(tested?.verdict)}
                  label={ordinal(e.place ?? i + 1)}
                  corner={
                    <>
                      {typeof tested?.score === 'number' ? (
                        <Score score={tested.score} />
                      ) : (
                        <span>
                          <b>{total(e)}</b> {total(e) === 1 ? 'point' : 'points'}
                        </span>
                      )}
                      <small>{typeof tested?.score === 'number' ? points(e) : split(e)}</small>
                    </>
                  }
                >
                  {tested && <Finding tested={tested} video={week!.video} />}
                </BuildRow>
              );
            })}
          </ol>
        )}
        {data.over && ties(data.entries).map((line) => <p key={line}>{line}</p>)}
      </section>

      {picks.length > 0 && (
        <section>
          <h2>Picked by {week?.by ? shortName(week.by.name) : 'the site owner'}</h2>
          <p>These didn&apos;t place in the votes, but they get tested too.</p>
          <ol className={styles.list}>
            {picks.map((b) => (
              <BuildRow
                key={b.build.id}
                build={b.build}
                author={b.author}
                look={b.look}
                label="Pick"
                corner={b.score !== null && <Score score={b.score} />}
                flat
              >
                <Finding tested={b} video={week!.video} />
              </BuildRow>
            ))}
          </ol>
        </section>
      )}

      {admin && week && (
        <Suspense fallback={null}>
          <Editor key={challengeId} week={week} onSaved={setWeek} />
          <p>
            <Link className="dim-button" to={`../episode/${challengeId}`}>
              Write the video text
            </Link>
          </p>
        </Suspense>
      )}

      {rest.length > 0 && (
        <details className={styles.more} open={!shown.size}>
          <summary>
            {shown.size
              ? plural(rest.length, 'more entry', 'more entries')
              : plural(rest.length, 'entry', 'entries')}
          </summary>
          <Entries id={data.id} entries={rest} admin={false} open={false} onChange={load} />
        </details>
      )}

      <section className={styles.how}>
        <h2>How it&apos;s decided</h2>
        <ul>
          <li>
            A build gets one point for each upvote and one for each Fun vote between entering and
            the end of the week. The 5 with the most points place.
          </li>
          <li>On a tie, more upvotes goes first. If that is equal too, whoever entered first.</li>
          <li>
            Builds with no points don&apos;t place. When fewer than 5 get votes, only those are
            tested, and the site owner may add other builds. Those are marked as picks.
          </li>
          <li>Everyone has one vote per build. Voting for your own build adds nothing.</li>
          <li>
            Votes from someone banned during the week are taken off. After the end the counts are
            final.
          </li>
          <li>
            When a build is disqualified or taken down, the ones below it move up. The site owner
            can enter but never places.
          </li>
        </ul>
      </section>

      {admin && data.entries.length > 0 && (
        <details className={styles.more}>
          <summary>Check or disqualify entries (only you see this)</summary>
          <Entries
            id={data.id}
            entries={data.entries}
            admin
            open={false}
            onChange={async () => {
              forgetHub();
              await load();
            }}
          />
        </details>
      )}
    </div>
  );
}

/** What every build had to use that week. */
function Gear({ challenge: c }: { challenge: Pick<Challenge, 'items' | 'twists'> }) {
  const defs = useItemDefs();
  return (
    <ul className={styles.gear}>
      {c.items.map((i) => {
        const def = i.hashes.map((h) => defs.InventoryItem.getOptional(h)).find((d) => d);
        return (
          <li key={i.name}>
            {def && (
              <div className="item">
                <DefItemIcon alt="" itemDef={def} />
              </div>
            )}
            <span>
              <b>{i.name}</b>
              {def?.itemTypeDisplayName}
            </span>
          </li>
        );
      })}
      {c.twists.map((key) => (
        <li key={key}>
          <b className={styles.twist}>{twistText(key)}</b>
        </li>
      ))}
    </ul>
  );
}
