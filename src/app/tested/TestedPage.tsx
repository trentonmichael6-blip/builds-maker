/* eslint css-modules/no-unused-class: off -- the results pages share one stylesheet */
import { DestinyAccount } from 'app/accounts/destiny-account';
import { day, ordinal, plural } from 'app/challenge/places';
import VideoEmbed from 'app/community/VideoEmbed';
import { communityOnline } from 'app/community/client';
import { youtube } from 'app/community/video';
import ShowPageLoading from 'app/dim-ui/ShowPageLoading';
import { Empty, Problem } from 'app/dim-ui/State';
import { t } from 'app/i18next-t';
import { usePageReady } from 'app/sign-in/page-ready';
import { errorMessage } from 'app/utils/errors';
import { usePageTitle } from 'app/utils/hooks';
import clsx from 'clsx';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import BuildRow from './BuildRow';
import { Finding, Score } from './Finding';
import * as styles from './Tested.m.scss';
import { Season, TestedWeek, Tester, getSeason, getWeeks } from './client';
import { positions, shortName, testedOnly } from './words';

/** Every tested week, and the season leaderboard. */
export default function TestedPage({ account }: { account?: DestinyAccount }) {
  const [by, setBy] = useState<Tester>(null);
  const [weeks, setWeeks] = useState<TestedWeek[]>();
  const [more, setMore] = useState(false);
  const [page, setPage] = useState(0);
  const [error, setError] = useState('');
  const title = by ? `Tested by ${shortName(by.name)}` : 'Tested builds';
  usePageTitle(title);
  const defs = usePageReady(
    account,
    'cards',
    (weeks ?? []).flatMap((w) => w.builds.flatMap((b) => b.look?.equipped ?? [])),
  );

  const load = useCallback(async (n: number) => {
    if (!communityOnline) {
      setError("The weekly challenge isn't on yet.");
      return;
    }
    try {
      const r = await getWeeks(n);
      setBy(r.by);
      setWeeks((old) => (n ? [...(old ?? []), ...r.weeks] : r.weeks));
      setMore(r.more);
      setPage(n);
      setError('');
    } catch (e) {
      setError(errorMessage(e));
    }
  }, []);
  useEffect(() => {
    load(0);
  }, [load]);

  if (!defs || (!weeks && !error)) {
    return <ShowPageLoading message={t('Loading.Profile')} />;
  }
  const [first, ...older] = weeks ?? [];
  return (
    <div className={clsx('dim-page', styles.page)}>
      <h1>{title}</h1>
      <p>
        Every week people build around one exotic or gun in the{' '}
        <Link to="../challenge">Weekly Challenge</Link>. The top 5 get tested in a video.
      </p>
      {error && <Problem onRetry={() => load(weeks ? page : 0)}>{error}</Problem>}
      <div className={styles.layout}>
        <div>
          {first ? <Week week={first} /> : !error && <Empty>Nothing has been tested yet.</Empty>}
        </div>
        <Leaderboard />
        <div className={styles.older}>
          {older.map((w) => (
            <Week key={w.challenge.id} week={w} />
          ))}
          {more && (
            <button type="button" className="dim-button" onClick={() => load(page + 1)}>
              Show older weeks
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function Week({ week: { challenge: c, video, builds } }: { week: TestedWeek }) {
  const film = youtube(video);
  return (
    <section className={styles.week}>
      <h2>
        <Link to={`../challenge/${c.id}`}>{c.title}</Link>
      </h2>
      <p className={styles.kicker}>
        {day(c.starts)} to {day(c.ends)}, {c.items.map((i) => i.name).join(' and ')}
      </p>
      {film && <VideoEmbed video={film} title={c.title} />}
      {builds.length ? (
        <ol className={styles.list}>
          {testedOnly(builds).map((b) => (
            <BuildRow
              key={b.build.id}
              build={b.build}
              author={b.author}
              look={b.look}
              label={b.pick ? 'Pick' : ordinal(b.place!)}
              corner={b.score !== null && <Score score={b.score} />}
              flat
            >
              <Finding tested={b} video={video} />
            </BuildRow>
          ))}
        </ol>
      ) : (
        <p>The builds from this week aren&apos;t on the site anymore.</p>
      )}
    </section>
  );
}

function Leaderboard() {
  const [number, setNumber] = useState<number>();
  const [season, setSeason] = useState<Season>();
  useEffect(() => {
    let canceled = false;
    if (communityOnline) {
      // The tested builds are worth reading without it
      getSeason(number).then(
        (s) => !canceled && setSeason(s),
        () => undefined,
      );
    }
    return () => {
      canceled = true;
    };
  }, [number]);
  if (!season) {
    return <aside className={styles.season} />;
  }
  const places = positions(season.rows);
  return (
    <aside className={styles.season}>
      <div className={styles.titleRow}>
        <h2>Season {season.number}</h2>
        {season.latest > 1 && (
          <select
            aria-label="Season"
            value={season.number}
            onChange={(e) => setNumber(Number(e.target.value))}
          >
            {Array.from({ length: season.latest }, (_n, i) => (
              <option key={i} value={i + 1}>
                Season {i + 1}
              </option>
            ))}
          </select>
        )}
      </div>
      <p className={styles.dim}>
        {day(season.starts)} to {day(season.ends)}. 1st gets 5 points, 2nd 4, 3rd 3, 4th 2 and 5th
        1.
      </p>
      {season.rows.length ? (
        <ol>
          {season.rows.map((r, i) => (
            <li key={r.person.id}>
              <span className={styles.position}>{places[i]}</span>
              <span>
                <Link to={`../creators/${r.person.id}`}>{r.person.name}</Link>
                <small>
                  {plural(r.tops, 'time')} in the top 5
                  {r.videos > 0 && `, featured in ${plural(r.videos, 'video')}`}
                </small>
              </span>
              <b>{r.points}</b>
            </li>
          ))}
        </ol>
      ) : (
        <p>
          Nobody has points yet. <Link to="../challenge">Enter a build</Link>
        </p>
      )}
    </aside>
  );
}
