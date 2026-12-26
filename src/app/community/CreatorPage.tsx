/* eslint css-modules/no-unused-class: off -- the community pages share one stylesheet */
import { DestinyAccount } from 'app/accounts/destiny-account';
import ExternalLink from 'app/dim-ui/ExternalLink';
import ShowPageLoading from 'app/dim-ui/ShowPageLoading';
import { t } from 'app/i18next-t';
import { showNotification } from 'app/notifications/notifications';
import { gearIn, usePageReady } from 'app/sign-in/page-ready';
import { errorMessage } from 'app/utils/errors';
import { usePageTitle } from 'app/utils/hooks';
import clsx from 'clsx';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { BuildCard } from './BuildsPage';
import * as styles from './Community.m.scss';
import { complain } from './VoteBox';
import {
  Person,
  communityOnline,
  followPerson,
  getPerson,
  listBuilds,
  saveMyPage,
  useSession,
} from './client';
import { Build } from './types';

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
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState<{ bio: string; youtube: string }>();
  usePageTitle(person?.name ?? 'Creator');

  useEffect(() => {
    setPerson(undefined);
    setBuilds([]);
    setPage(0);
    setError('');
    if (!communityOnline) {
      setError("Creator pages aren't on yet.");
      return;
    }
    getPerson(personId)
      .then(setPerson)
      .catch((e) => setError(errorMessage(e)));
  }, [personId]);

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
  }, [personId, page]);

  if (error && !person) {
    return (
      <div className={clsx('dim-page', styles.page)}>
        <h1>{error}</h1>
        <p>
          <Link to="../builds">Back to builds</Link>
        </p>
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

  return (
    <div className={clsx('dim-page', styles.page)}>
      <Link to="../builds">All builds</Link>
      <div className={styles.creatorHead}>
        <div>
          <h1>{person.name}</h1>
          <p className={styles.dim}>
            {person.creator && 'Creator, '}
            {count(person.builds, 'build')}, {count(person.up, 'upvote')},{' '}
            {count(person.followers, 'follower')}
            {Boolean(person.wins) && `, ${count(person.wins!, 'challenge win')}`}
          </p>
          {person.bio && <p className={styles.prose}>{person.bio}</p>}
        </div>
        <div className={styles.row}>
          {!mine && (
            <button
              type="button"
              disabled={busy}
              aria-pressed={person.following}
              data-sound="vote"
              className={clsx('dim-button', !person.following && styles.primary)}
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
          {person.youtube && (
            <ExternalLink className="dim-button" href={person.youtube}>
              YouTube channel
            </ExternalLink>
          )}
          {mine && person.creator && !draft && (
            <button
              type="button"
              className="dim-button"
              onClick={() => setDraft({ bio: person.bio, youtube: person.youtube })}
            >
              Edit my page
            </button>
          )}
        </div>
      </div>
      {draft && (
        <form
          className={styles.form}
          onSubmit={(e) => {
            e.preventDefault();
            run(async () => {
              await saveMyPage(draft);
              setPerson({ ...person, bio: draft.bio.trim(), youtube: draft.youtube.trim() });
              setDraft(undefined);
              showNotification({ type: 'success', title: 'Your page is saved' });
            });
          }}
        >
          <label>
            <span>About you</span>
            <textarea
              rows={3}
              maxLength={300}
              value={draft.bio}
              onChange={(e) => setDraft({ ...draft, bio: e.target.value })}
            />
          </label>
          <label>
            <span>YouTube channel link</span>
            <input
              type="url"
              maxLength={120}
              placeholder="https://youtube.com/@name"
              value={draft.youtube}
              onChange={(e) => setDraft({ ...draft, youtube: e.target.value })}
            />
          </label>
          <div className={styles.row}>
            <button type="submit" disabled={busy} className={clsx('dim-button', styles.primary)}>
              Save
            </button>
            <button type="button" className="dim-button" onClick={() => setDraft(undefined)}>
              Cancel
            </button>
          </div>
        </form>
      )}
      {error && <p className={styles.notice}>{error}</p>}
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
        {!builds.length && !person.builds && <p>No builds yet.</p>}
        {more && (
          <button type="button" className="dim-button" onClick={() => setPage(page + 1)}>
            Show more
          </button>
        )}
      </section>
    </div>
  );
}
