/* eslint css-modules/no-unused-class: off -- the owner page's parts share one stylesheet */
import OwnerBadges from 'app/badges/OwnerBadges';
import { featureBuild, forgetHub } from 'app/challenge/client';
import { complain } from 'app/community/VoteBox';
import { ensureSession, listBuilds, setCreator, useSession } from 'app/community/client';
import { Build } from 'app/community/types';
import { Empty, Problem, Waiting } from 'app/dim-ui/State';
import useConfirm from 'app/dim-ui/useConfirm';
import OwnerBeginner from 'app/learn/OwnerBeginner';
import { ago } from 'app/notify/words';
import { useHas, waitingPages } from 'app/shell/menu';
import VideosAndLinks from 'app/traffic/VideosAndLinks';
import WhatWorks from 'app/traffic/WhatWorks';
import { errorMessage } from 'app/utils/errors';
import { usePageTitle } from 'app/utils/hooks';
import clsx from 'clsx';
import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import BugList from './BugList';
import Discord from './Discord';
import IdeasToFilm from './IdeasToFilm';
import * as styles from './Owner.m.scss';
import { Overview, Report, ban, getOverview, getReports, hide } from './client';

const countNames: [keyof Overview['counts'], string, (keyof Overview['counts'])?][] = [
  ['people', 'people', 'newPeople'],
  ['builds', 'builds', 'newBuilds'],
  ['comments', 'comments', 'newComments'],
  ['setups', 'setups'],
  ['hidden', 'hidden builds'],
];
const kindNames = { builds: 'Build', comments: 'Comment', setups: 'Setup', ideas: 'Idea' };

const tabNames = {
  look: 'Needs a look',
  numbers: 'Numbers',
  content: 'Videos and content',
  people: 'People',
};
type Tab = keyof typeof tabNames;

/** Reports for the same thing belong together. */
const queue = (reports: Report[]) =>
  [...Map.groupBy(reports, (r) => r.target).values()].toSorted(
    (a, b) => b.length - a.length || b[0].created - a[0].created,
  );

/** What the site owner needs in one place. The server checks who is asking. */
export default function OwnerPage() {
  usePageTitle('Owner Page');
  const session = useSession();
  const has = useHas();
  const [params, setParams] = useSearchParams();
  const asked = params.get('tab') ?? '';
  const tab = asked in tabNames ? (asked as Tab) : 'look';
  const admin = Boolean(session?.user.admin);
  const [overview, setOverview] = useState<Overview>();
  const [reports, setReports] = useState<Report[]>([]);
  const [builds, setBuilds] = useState<Build[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [dialog, confirm] = useConfirm();

  const load = useCallback(async () => {
    try {
      const [o, r, b] = await Promise.all([
        getOverview(),
        getReports(),
        listBuilds({ sort: 'new', mode: '', classType: '', q: '', page: 0 }),
      ]);
      setOverview(o);
      setReports(r);
      setBuilds(b.builds.slice(0, 15));
      setError('');
    } catch (e) {
      setError(errorMessage(e));
    }
  }, []);
  useEffect(() => {
    if (admin) {
      load();
    }
  }, [admin, load]);

  if (!admin) {
    return (
      <div className={clsx('dim-page', styles.page)}>
        <h1>Owner Page</h1>
        {session ? (
          <p>Only the site owner can use this page.</p>
        ) : (
          <>
            <p>
              Only the site owner can use this page. The site checks who you are with your Bungie
              sign-in.
            </p>
            <p>
              <button
                type="button"
                className="dim-button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await ensureSession();
                  } catch (e) {
                    complain(e);
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                Check that it&apos;s me
              </button>
            </p>
          </>
        )}
      </div>
    );
  }

  const run = async (fn: () => Promise<unknown>, question?: string) => {
    if (question && !(await confirm(question))) {
      return;
    }
    setBusy(true);
    try {
      await fn();
      forgetHub();
      await load();
    } catch (e) {
      complain(e);
    } finally {
      setBusy(false);
    }
  };
  const button = (label: string, fn: () => Promise<unknown>, question?: string) => (
    <button type="button" className="dim-button" disabled={busy} onClick={() => run(fn, question)}>
      {label}
    </button>
  );
  const me = session?.user.id;
  const banButton = (id: string | null, name: string | null) =>
    id &&
    id !== me &&
    button('Ban', () => ban(id, true), `Ban ${name} and hide everything they posted?`);
  const person = (id: string | null, name: string | null) =>
    id && name ? <Link to={`../creators/${id}`}>{name}</Link> : 'someone who left';
  const items = queue(reports);

  return (
    <div className={clsx('dim-page', styles.page)}>
      {dialog}
      <h1>Owner Page</h1>
      <div className={styles.tabs} role="group" aria-label="Part of the page">
        {(Object.keys(tabNames) as Tab[]).map((k) => (
          <button
            key={k}
            type="button"
            aria-pressed={k === tab}
            className={clsx('dim-button', { selected: k === tab })}
            onClick={() => setParams(k === 'look' ? {} : { tab: k }, { replace: true })}
          >
            {tabNames[k]}
            {k === 'look' && items.length > 0 && ` (${items.length})`}
          </button>
        ))}
      </div>
      {error && <Problem onRetry={load}>{error}</Problem>}
      {tab === 'numbers' && <WhatWorks />}
      {tab === 'content' && (
        <>
          <VideosAndLinks me={session!.user.id} />
          <IdeasToFilm />
          <OwnerBeginner />
          <OwnerBadges />
          <section>
            <h2>Pages out of the menu</h2>
            <p className={styles.dim}>
              These have nothing on them yet. Each one joins the menu by itself once it does. You
              can still open them here.
            </p>
            <div className={styles.actions}>
              {waitingPages
                .filter((p) => !has?.[p.needs!])
                .map((p) => (
                  <Link key={p.to} className="dim-button" to={`..${p.to}`}>
                    {p.text}
                  </Link>
                ))}
            </div>
          </section>
          <Discord />
        </>
      )}
      {!overview && !error && tab !== 'numbers' && <Waiting>Loading</Waiting>}
      {overview && tab === 'look' && (
        <>
          <dl className={styles.counts}>
            {countNames.map(([key, name, fresh]) => (
              <div key={key}>
                <dt>{name}</dt>
                <dd>{overview.counts[key].toLocaleString()}</dd>
                {fresh && <span>{overview.counts[fresh].toLocaleString()} in the last 7 days</span>}
              </div>
            ))}
          </dl>
          <section>
            <h2>Reports{items.length > 0 && ` (${items.length})`}</h2>
            {!items.length && <Empty>Nothing is reported.</Empty>}
            <ul className={styles.list}>
              {items.map((group) => {
                const [r] = group;
                return (
                  <li key={r.target}>
                    <div className={styles.what}>
                      <b>
                        {kindNames[r.kind]}
                        {r.title && `: ${r.title}`}
                        {r.platform && ` for ${r.platform}`}
                      </b>{' '}
                      by {person(r.author, r.name)}
                      {Boolean(r.hidden) && <span className={styles.hidden}> Hidden</span>}
                      {r.text && <p className={styles.quote}>{r.text}</p>}
                      {r.setup && <p className={styles.quote}>{setupText(r.setup)}</p>}
                      <ul className={styles.reasons}>
                        {group.map((x, i) => (
                          <li key={i}>
                            {x.reason} <span className={styles.dim}>{ago(x.created)}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div className={styles.actions}>
                      {r.build && (
                        <Link className="dim-button" to={`../builds/${r.build}`}>
                          Open
                        </Link>
                      )}
                      {r.kind === 'ideas' && (
                        <Link className="dim-button" to={`../ideas?idea=${r.target}`}>
                          Open
                        </Link>
                      )}
                      {button('Keep it up', () => hide(r.kind, r.target, false))}
                      {button('Hide it', () => hide(r.kind, r.target, true))}
                      {banButton(r.author, r.name)}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
          <BugList />
          <section>
            <h2>Newest builds</h2>
            {!builds.length && <Empty>No builds yet.</Empty>}
            <ul className={styles.list}>
              {builds.map((b) => (
                <li key={b.id}>
                  <div className={styles.what}>
                    <Link to={`../builds/${b.id}`}>{b.title}</Link> by{' '}
                    {person(b.author.id, b.author.name)}{' '}
                    <span className={styles.dim}>{ago(b.created)}</span>
                    {b.hidden && <span className={styles.hidden}> Hidden</span>}
                  </div>
                  <div className={styles.actions}>
                    {!b.hidden &&
                      button(b.featured ? 'Stop featuring' : 'Feature', () =>
                        featureBuild(b.id, !b.featured),
                      )}
                    {button(b.hidden ? 'Unhide' : 'Hide', () => hide('builds', b.id, !b.hidden))}
                    {b.author.id !== me &&
                      button(b.author.creator ? 'Remove creator' : 'Make creator', () =>
                        setCreator(b.author.id, !b.author.creator),
                      )}
                    {banButton(b.author.id, b.author.name)}
                  </div>
                </li>
              ))}
            </ul>
          </section>
          <section>
            <h2>Newest comments</h2>
            {!overview.comments.length && <Empty>No comments yet.</Empty>}
            <ul className={styles.list}>
              {overview.comments.map((c) => (
                <li key={c.id}>
                  <div className={styles.what}>
                    {person(c.author, c.name)} on <Link to={`../builds/${c.build}`}>{c.title}</Link>{' '}
                    <span className={styles.dim}>{ago(c.created)}</span>
                    {c.hidden && <span className={styles.hidden}> Hidden</span>}
                    <p className={styles.quote}>{c.text}</p>
                  </div>
                  <div className={styles.actions}>
                    {button(c.hidden ? 'Unhide' : 'Hide', () => hide('comments', c.id, !c.hidden))}
                    {banButton(c.author, c.name)}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
      {overview && tab === 'people' && (
        <>
          <section>
            <h2>Creators</h2>
            <p className={styles.dim}>Creators can add videos and fill in their own page.</p>
            {!overview.creators.length && <Empty>You are the only one so far.</Empty>}
            <ul className={styles.list}>
              {overview.creators.map((p) => (
                <li key={p.id}>
                  <div className={styles.what}>{person(p.id, p.name)}</div>
                  <div className={styles.actions}>
                    {button('Remove creator', () => setCreator(p.id, false))}
                  </div>
                </li>
              ))}
            </ul>
          </section>
          {overview.banned.length > 0 && (
            <section>
              <h2>Banned</h2>
              <p className={styles.dim}>
                Lifting a ban lets them sign in and post again. What they posted before stays hidden
                until you unhide it.
              </p>
              <ul className={styles.list}>
                {overview.banned.map((p) => (
                  <li key={p.id}>
                    <div className={styles.what}>{p.name}</div>
                    <div className={styles.actions}>
                      {button('Lift ban', () => ban(p.id, false), `Let ${p.name} post again?`)}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}

/** The words in a setup, without its field names. */
function setupText(json: string) {
  try {
    return Object.values(JSON.parse(json) as Record<string, unknown>)
      .filter((v) => (typeof v === 'string' && v) || typeof v === 'number')
      .join(', ');
  } catch {
    return '';
  }
}
