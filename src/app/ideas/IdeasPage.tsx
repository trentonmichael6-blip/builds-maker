/* eslint css-modules/no-unused-class: off -- the idea parts share one stylesheet */
import { DestinyAccount } from 'app/accounts/destiny-account';
import { communityOnline, signedOut, useSession } from 'app/community/client';
import { usePageReady } from 'app/sign-in/page-ready';
import { askToSignIn$ } from 'app/sign-in/sign-in';
import { getHome } from 'app/traffic/client';
import { shortName } from 'app/traffic/links';
import { errorMessage } from 'app/utils/errors';
import { usePageTitle } from 'app/utils/hooks';
import clsx from 'clsx';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import IdeaCard from './IdeaCard';
import IdeaForm from './IdeaForm';
import * as styles from './Ideas.m.scss';
import { Idea, ListName, getIdea, getIdeas } from './client';

const names: Record<ListName, string> = {
  top: 'Top',
  new: 'New',
  picked: 'Picked',
  filmed: 'Filmed',
  mine: 'Mine',
  no: 'Not this one',
  hidden: 'Hidden',
};
const nothing: Record<ListName, string> = {
  top: 'No open ideas yet. Post the first one.',
  new: 'No open ideas yet. Post the first one.',
  picked: 'Nothing is picked yet. Vote for the ones you want to see.',
  filmed: 'No idea has a video yet.',
  mine: "You haven't posted an idea yet.",
  no: 'Nothing here.',
  hidden: 'Nothing is hidden.',
};

/** The owner's name for the title. Undefined until it is known, and empty when there is none. */
function useOwnerName() {
  const [name, setName] = useState<string | undefined>(communityOnline ? undefined : '');
  useEffect(() => {
    if (communityOnline) {
      getHome().then(
        (h) => setName(h.owner ? shortName(h.owner.name) : ''),
        () => setName(''),
      );
    }
  }, []);
  return name;
}

/** "Make the owner play this": build ideas with votes. */
export default function IdeasPage({ account }: { account?: DestinyAccount }) {
  const owner = useOwnerName();
  const session = useSession();
  const [params, setParams] = useSearchParams();
  const only = params.get('idea');
  const lists: ListName[] = [
    'top',
    'new',
    'picked',
    'filmed',
    ...(session ? ['mine' as const] : []),
    ...(session?.user.admin ? ['no' as const, 'hidden' as const] : []),
  ];
  const list = lists.find((l) => l === params.get('list')) ?? 'top';
  const [ideas, setIdeas] = useState<Idea[]>();
  const [more, setMore] = useState(false);
  const [page, setPage] = useState(0);
  const [error, setError] = useState('');
  const [writing, setWriting] = useState(false);
  /** Only the newest answer counts, however slow the others are */
  const asked = useRef(0);
  const title = owner ? `Make ${owner} play this` : 'Build ideas';
  usePageTitle(title);
  // The words don't wait for anyone's gear. Pictures fill in when they are ready.
  usePageReady(
    account,
    'cards',
    (ideas ?? []).flatMap((i) => i.build?.look?.equipped ?? []),
  );

  const load = useCallback(
    async (n: number) => {
      const mine = ++asked.current;
      try {
        const r = only ? { ideas: [await getIdea(only)], more: false } : await getIdeas(list, n);
        if (mine === asked.current) {
          setIdeas((old) => {
            // Votes move ideas between pages, so one can come back
            const had = n ? (old ?? []) : [];
            return [...had, ...r.ideas.filter((i) => !had.some((o) => o.id === i.id))];
          });
          setMore(r.more);
          setPage(n);
          setError('');
        }
      } catch (e) {
        if (mine === asked.current) {
          setError(errorMessage(e));
        }
      }
    },
    [list, only],
  );
  const user = session?.user.id;
  useEffect(() => {
    setIdeas(undefined);
    if (communityOnline) {
      load(0);
    }
  }, [load, user]);

  const write = () => (signedOut() ? askToSignIn$.next('post an idea') : setWriting(true));
  const show = (l: ListName) => setParams(l === 'top' ? {} : { list: l }, { replace: true });

  return (
    <div className={clsx('dim-page', styles.page)}>
      <header className={styles.head}>
        <div>
          <h1>{owner === undefined ? '\u00a0' : title}</h1>
          <p>
            Post a build you want to see played, or vote for one.{' '}
            {owner
              ? `${owner} picks from this list for videos.`
              : 'The top ones get looked at first.'}
          </p>
        </div>
        {communityOnline && !writing && (
          <button type="button" className={clsx('dim-button', styles.primary)} onClick={write}>
            Post an idea
          </button>
        )}
      </header>
      {!communityOnline && (
        <p className={styles.notice}>Ideas open when the community server is turned on.</p>
      )}
      {writing && (
        <IdeaForm
          onCancel={() => setWriting(false)}
          onPosted={() => {
            setWriting(false);
            if (list === 'mine' && !only) {
              load(0);
            } else {
              show('mine');
            }
          }}
        />
      )}
      {communityOnline && (
        <>
          {only ? (
            <p>
              <Link to="?" className="dim-button">
                See all ideas
              </Link>
            </p>
          ) : (
            <div className={styles.tabs} role="group" aria-label="Which ideas">
              {lists.map((l) => (
                <button
                  key={l}
                  type="button"
                  aria-pressed={l === list}
                  className={clsx('dim-button', { selected: l === list })}
                  onClick={() => show(l)}
                >
                  {names[l]}
                </button>
              ))}
            </div>
          )}
          {error && (
            <p className={styles.notice} role="alert">
              {error}{' '}
              {!only && (
                <button type="button" className="dim-button" onClick={() => load(ideas ? page : 0)}>
                  Try again
                </button>
              )}
            </p>
          )}
          {!ideas && !error && <p className={styles.waiting}>Loading ideas…</p>}
          {ideas?.length === 0 && <p>{only ? "That idea isn't here anymore." : nothing[list]}</p>}
          <ul className={styles.list}>
            {ideas?.map((idea) => (
              <IdeaCard
                key={idea.id}
                idea={idea}
                canPost={Boolean(account)}
                onVote={(v) =>
                  setIdeas((all) => all?.map((i) => (i.id === idea.id ? { ...i, ...v } : i)))
                }
                onDone={() => load(0)}
              />
            ))}
          </ul>
          {more && (
            <button type="button" className="dim-button" onClick={() => load(page + 1)}>
              Show more ideas
            </button>
          )}
        </>
      )}
    </div>
  );
}
