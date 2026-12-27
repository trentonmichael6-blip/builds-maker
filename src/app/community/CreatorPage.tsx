/* eslint css-modules/no-unused-class: off -- the community pages share one stylesheet */
import { DestinyAccount } from 'app/accounts/destiny-account';
import PageBadges from 'app/badges/PageBadges';
import WornTitle from 'app/badges/WornTitle';
import ExternalLink from 'app/dim-ui/ExternalLink';
import ShowPageLoading from 'app/dim-ui/ShowPageLoading';
import { Empty, Problem } from 'app/dim-ui/State';
import { t } from 'app/i18next-t';
import { gearIn, usePageReady } from 'app/sign-in/page-ready';
import PageForm from 'app/traffic/PageForm';
import VideoRow from 'app/traffic/VideoRow';
import {
  PageVideos,
  counted,
  forgetHome,
  getVideos,
  subscribeUrl,
  watchUrl,
} from 'app/traffic/client';
import { shortName } from 'app/traffic/links';
import { errorMessage } from 'app/utils/errors';
import { usePageTitle } from 'app/utils/hooks';
import clsx from 'clsx';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { BuildCard } from './BuildsPage';
import * as styles from './Community.m.scss';
import * as own from './Creator.m.scss';
import VideoEmbed from './VideoEmbed';
import { complain } from './VoteBox';
import { Person, communityOnline, followPerson, getPerson, listBuilds, useSession } from './client';
import { Build } from './types';

const noVideos: PageVideos = { channel: null, videos: [], links: [], owner: false };
const times = (n: number) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);
const count = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

/** Someone's builds and videos in one place, with a follow button. */
export default function CreatorPage({ account }: { account?: DestinyAccount }) {
  const { personId = '' } = useParams();
  const session = useSession();
  const [person, setPerson] = useState<Person>();
  const [builds, setBuilds] = useState<Build[]>([]);
  const defs = usePageReady(account, 'cards', gearIn(builds));
  const [page, setPage] = useState(0);
  const [more, setMore] = useState(false);
  const [error, setError] = useState('');
  const [tries, setTries] = useState(0);
  const [busy, setBusy] = useState(false);
  const [videos, setVideos] = useState(noVideos);
  const [editing, setEditing] = useState(false);
  usePageTitle(person?.name ?? 'Creator');

  useEffect(() => {
    setPerson(undefined);
    setVideos(noVideos);
    setEditing(false);
    setBuilds([]);
    setPage(0);
    setError('');
    if (!communityOnline) {
      setError("Creator pages aren't on yet.");
      return;
    }
    let canceled = false;
    // Together, so the page doesn't move when the videos arrive. It works without them too.
    Promise.all([getPerson(personId), getVideos(personId).catch(() => noVideos)])
      .then(([p, v]) => {
        if (!canceled) {
          setVideos(v);
          setPerson(p);
        }
      })
      .catch((e) => !canceled && setError(errorMessage(e)));
    return () => {
      canceled = true;
    };
  }, [personId, tries]);

  useEffect(() => {
    if (!communityOnline) {
      return;
    }
    let canceled = false;
    listBuilds({ sort: 'new', mode: '', classType: '', q: '', page, author: personId })
      .then((r) => {
        if (!canceled) {
          setBuilds((old) => (page ? [...old, ...r.builds] : r.builds));
          setMore(r.more);
        }
      })
      .catch((e) => !canceled && setError(errorMessage(e)));
    return () => {
      canceled = true;
    };
  }, [personId, page, tries]);

  if (error && !person) {
    return (
      <div className={clsx('dim-page', styles.page)}>
        <h1>This page didn&apos;t load</h1>
        <Problem onRetry={() => setTries(tries + 1)}>{error}</Problem>
        <Link to="../builds">All builds</Link>
      </div>
    );
  }
  if (!defs || !person) {
    return <ShowPageLoading message={t('Loading.Profile')} />;
  }

  const mine = session?.user.id === person.id;
  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      complain(e);
    } finally {
      setBusy(false);
    }
  };

  const { channel, links, owner } = videos;
  const shown = videos.videos.filter((v) => !v.hidden);
  // The owner's page opens with his latest video
  const latest = owner ? shown[0] : undefined;
  const rest = latest ? shown.slice(1) : shown;
  const reload = async () => {
    const [p, v] = await Promise.all([getPerson(personId), getVideos(personId)]);
    setPerson(p);
    setVideos(v);
    forgetHome();
  };

  return (
    <div className={clsx('dim-page', styles.page)}>
      <Link to="../builds">All builds</Link>
      <div className={latest ? own.lead : styles.creatorHead}>
        {latest && (
          <div className={clsx(own.video, latest.tall && own.tall)}>
            <VideoEmbed key={latest.id} video={latest} title={latest.title} />
          </div>
        )}
        <div className={own.words}>
          <h1>{latest ? shortName(person.name) : person.name}</h1>
          {person.title && (
            <p>
              <WornTitle title={person.title} />
            </p>
          )}
          <p className={styles.dim}>
            {owner ? 'Runs this site, ' : person.creator && 'Creator, '}
            {count(person.builds, 'build')}, {count(person.up, 'upvote')},{' '}
            {count(person.followers, 'follower')}
            {Boolean(person.tops) && `, in the weekly top 5 ${times(person.tops!)}`}
          </p>
          {Boolean(person.filmed) && (
            <p className={styles.tags}>
              <span className={styles.exotic}>Featured in {count(person.filmed!, 'video')}</span>
            </p>
          )}
          <PageBadges person={person.id} mine={mine} />
          {person.bio && <p className={styles.prose}>{person.bio}</p>}
          {latest && (
            <p>
              <span className={styles.dim}>{latest.pinned ? 'Video' : 'Latest video'}</span>
              <b className={own.title}>{latest.title}</b>
            </p>
          )}
        </div>
        <div className={clsx(styles.row, own.buttons)}>
          {latest && (
            <ExternalLink
              className={clsx('dim-button', styles.primary)}
              href={watchUrl(latest.id)}
              {...counted(latest.id)}
            >
              Watch on YouTube
            </ExternalLink>
          )}
          {owner && channel ? (
            <ExternalLink
              className={clsx('dim-button', !latest && styles.primary)}
              href={subscribeUrl(channel)}
              {...counted('subscribe')}
            >
              Subscribe
            </ExternalLink>
          ) : (
            person.youtube?.startsWith('https://') && (
              <ExternalLink className="dim-button" href={person.youtube}>
                YouTube channel
              </ExternalLink>
            )
          )}
          {!mine && (
            <button
              type="button"
              disabled={busy}
              aria-pressed={person.following}
              data-sound="vote"
              className={clsx('dim-button', !person.following && !owner && styles.primary)}
              onClick={() =>
                run(async () => {
                  const r = await followPerson(person.id, !person.following);
                  setPerson({ ...person, ...r });
                })
              }
            >
              {person.following ? 'Following' : 'Follow'}
            </button>
          )}
          {links.map((l) => (
            <ExternalLink
              key={l.url}
              className="dim-button"
              href={l.url}
              rel="noopener nofollow ugc"
            >
              {l.label}
            </ExternalLink>
          ))}
          {mine && person.creator && !editing && (
            <button type="button" className="dim-button" onClick={() => setEditing(true)}>
              Edit my page
            </button>
          )}
        </div>
      </div>
      {editing && (
        <PageForm
          person={person}
          page={videos}
          onSaved={reload}
          onClose={() => setEditing(false)}
        />
      )}
      {rest.length > 0 && !editing && (
        <section>
          <h2>{latest ? 'More videos' : 'Videos'}</h2>
          <VideoRow videos={rest} count={owner} />
        </section>
      )}
      {error && <Problem onRetry={() => setTries(tries + 1)}>{error}</Problem>}
      <section>
        <h2>Builds</h2>
        <div className={styles.list}>
          {builds.map((b) => (
            <BuildCard
              key={b.id}
              build={b}
              onVote={(v) =>
                setBuilds((old) => old.map((x) => (x.id === b.id ? { ...x, ...v } : x)))
              }
            />
          ))}
        </div>
        {!builds.length && !person.builds && <Empty>No builds yet.</Empty>}
        {more && (
          <button type="button" className="dim-button" onClick={() => setPage(page + 1)}>
            Show more
          </button>
        )}
      </section>
    </div>
  );
}
