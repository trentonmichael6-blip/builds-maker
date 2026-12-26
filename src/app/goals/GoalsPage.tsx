/* eslint css-modules/no-unused-class: off -- Goals and its small parts share one stylesheet */
import { DestinyAccount } from 'app/accounts/destiny-account';
import ShowPageLoading from 'app/dim-ui/ShowPageLoading';
import { t } from 'app/i18next-t';
import { currentStoreSelector } from 'app/inventory/selectors';
import { useLoadStores } from 'app/inventory/store/hooks';
import { useD2Definitions } from 'app/manifest/selectors';
import { refresh } from 'app/shell/refresh-events';
import { usePageTitle } from 'app/utils/hooks';
import clsx from 'clsx';
import { useState } from 'react';
import { useSelector } from 'react-redux';
import { GoalCard, GoalRow } from './GoalCard';
import * as styles from './Goals.m.scss';
import PopOut, { canPopOut } from './PopOut';
import { Goal, closest, goalDone } from './goals';
import { useGoals, usePins } from './useGoals';

const kinds = { all: 'All', Quest: 'Quests', Catalyst: 'Catalysts', Bounty: 'Bounties' } as const;
const timeOnly = { hour: 'numeric', minute: '2-digit' } as const;
const time = (at: number) => new Date(at).toLocaleTimeString([], timeOnly);
const PAGE = 20;

/** Live progress on quests, bounties and catalysts, with the ones you picked up front. */
export default function GoalsPage({ account }: { account: DestinyAccount }) {
  usePageTitle('Goals');
  const loaded = useLoadStores(account);
  const defs = useD2Definitions();
  const store = useSelector(currentStoreSelector);
  const { goals, session, minted, reset } = useGoals();
  const [pins, setPins] = usePins();
  const [kind, setKind] = useState<keyof typeof kinds>('all');
  const [q, setQ] = useState('');
  const [show, setShow] = useState(PAGE);
  const [floating, setFloating] = useState(false);

  if (!loaded || !defs || !store) {
    return <ShowPageLoading message={t('Loading.Profile')} />;
  }

  const pinned = pins.map((id) => goals.find((g) => g.id === id)).filter((g) => g !== undefined);
  const near = closest(goals).filter((g) => !pins.includes(g.id));
  const front = pinned.length ? pinned : near.slice(0, 2);
  const list = near.filter(
    (g) =>
      (kind === 'all' || g.kind === kind) &&
      `${g.name} ${g.steps.map((s) => s.text).join(' ')}`.toLowerCase().includes(q.toLowerCase()),
  );
  const toggle = (g: Goal) =>
    setPins(pins.includes(g.id) ? pins.filter((p) => p !== g.id) : [...pins, g.id]);

  return (
    <div className={clsx('dim-page', styles.page)}>
      <div className={styles.titleRow}>
        <div>
          <h1>Goals</h1>
          <p className={styles.dim}>
            {minted > 0 && `Checked ${time(minted)}. `}
            {session && `Counting this session since ${time(session.start)}.`}
          </p>
        </div>
        <div className={styles.row}>
          {canPopOut && (
            <button
              type="button"
              data-sound="open"
              aria-pressed={floating}
              className={clsx('dim-button', styles.primary)}
              onClick={() => setFloating(!floating)}
            >
              {floating ? 'Close small window' : 'Float over my game'}
            </button>
          )}
          <button type="button" className="dim-button" onClick={() => refresh()}>
            Check now
          </button>
          <button type="button" className="dim-button" onClick={reset}>
            Restart session
          </button>
        </div>
      </div>
      {floating && (
        <>
          <p className={styles.notice}>
            The small window stays on top and checks every minute. Keep this page open. Your game
            has to be in borderless or windowed mode to see it.
          </p>
          <PopOut goals={front} session={session} onClose={() => setFloating(false)} />
        </>
      )}

      <section>
        <h2>{pinned.length ? 'Tracking' : 'Closest to done'}</h2>
        {front.length ? (
          <div className={styles.cards}>
            {front.map((g) => (
              <GoalCard
                key={g.id}
                goal={g}
                session={session}
                pinned={pins.includes(g.id)}
                onPin={() => toggle(g)}
              />
            ))}
          </div>
        ) : (
          <p>
            Nothing is in progress on this character. Pick up a quest or bounty, then come back.
          </p>
        )}
      </section>

      {goals.length > 0 && (
        <section>
          <h2>Everything in progress</h2>
          <div className={styles.filters}>
            <input
              type="search"
              aria-label="Search goals"
              placeholder="Search a quest, gun or step"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setShow(PAGE);
              }}
            />
            <div className={styles.row} role="group" aria-label="Kind">
              {(Object.keys(kinds) as (keyof typeof kinds)[]).map((k) => (
                <button
                  key={k}
                  type="button"
                  aria-pressed={kind === k}
                  className={clsx('dim-button', { selected: kind === k })}
                  onClick={() => {
                    setKind(k);
                    setShow(PAGE);
                  }}
                >
                  {kinds[k]}
                </button>
              ))}
            </div>
          </div>
          <div className={styles.list}>
            {list.slice(0, show).map((g) => (
              <GoalRow key={g.id} goal={g} session={session} onPin={() => toggle(g)} />
            ))}
          </div>
          {!list.length && <p>Nothing matches.</p>}
          {list.length > show && (
            <button type="button" className="dim-button" onClick={() => setShow(show + PAGE)}>
              Show more ({list.length - show})
            </button>
          )}
          {goals.some(goalDone) && (
            <p className={styles.dim}>
              Ready to turn in:{' '}
              {goals
                .filter(goalDone)
                .map((g) => g.name)
                .join(', ')}
            </p>
          )}
        </section>
      )}
    </div>
  );
}
