/* eslint css-modules/no-unused-class: off -- the setups pages share one stylesheet */
import { DestinyAccount } from 'app/accounts/destiny-account';
import { complain } from 'app/community/VoteBox';
import {
  communityOnline,
  deleteSetup,
  helpfulSetup,
  listSetups,
  report,
  useSession,
} from 'app/community/client';
import { Empty, Problem, Waiting } from 'app/dim-ui/State';
import useConfirm from 'app/dim-ui/useConfirm';
import { showNotification } from 'app/notifications/notifications';
import { SignInLink } from 'app/sign-in/SignInPrompt';
import { errorMessage } from 'app/utils/errors';
import { usePageTitle } from 'app/utils/hooks';
import clsx from 'clsx';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import AimHelper from './AimHelper';
import SetupForm from './SetupForm';
import * as styles from './Setups.m.scss';
import { turnDistance } from './aim';
import { Setup, aims, inputs, mostPicked, platforms, videoFor } from './options';

const tabs = { all: 'Setups', aim: 'Aim helper', mine: 'My setup' } as const;
const sorts = { helpful: 'Most helpful', fps: 'Highest FPS', new: 'New' };

/** What people play on, how it runs and the settings they use. */
export default function SetupsPage({ account }: { account?: DestinyAccount }) {
  usePageTitle('Setups');
  const [tab, setTab] = useState<keyof typeof tabs>('all');
  return (
    <div className={clsx('dim-page', styles.page)}>
      <h1>Setups</h1>
      <p>See what people play on, how it runs, and the settings they use.</p>
      <div className={styles.row} role="group" aria-label="Section">
        {(Object.keys(tabs) as (keyof typeof tabs)[]).map((k) => (
          <button
            key={k}
            type="button"
            aria-pressed={tab === k}
            className={clsx('dim-button', { selected: tab === k })}
            onClick={() => setTab(k)}
          >
            {tabs[k]}
          </button>
        ))}
      </div>
      {tab === 'aim' ? (
        <AimHelper />
      ) : !communityOnline ? (
        <p className={styles.notice}>Setups open when the community server is turned on.</p>
      ) : tab === 'mine' && !account ? (
        <p>
          Sign in to add your own setup. <SignInLink />
        </p>
      ) : tab === 'mine' ? (
        <SetupForm onSaved={() => setTab('all')} />
      ) : (
        <Browse onAdd={() => setTab('mine')} />
      )}
    </div>
  );
}

function Browse({ onAdd }: { onAdd: () => void }) {
  const [filter, setFilter] = useState({ platform: '', input: '', aim: '', sort: 'helpful' });
  const [typed, setTyped] = useState('');
  const [q, setQ] = useState('');
  const [setups, setSetups] = useState<Setup[]>();
  const [error, setError] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => setQ(typed.trim()), 300);
    return () => clearTimeout(timer);
  }, [typed]);

  const load = useCallback(() => {
    let canceled = false;
    setError('');
    listSetups({ ...filter, q })
      .then((s) => !canceled && setSetups(s))
      .catch((e) => {
        if (!canceled) {
          setError(errorMessage(e));
          setSetups((old) => old ?? []);
        }
      });
    return () => {
      canceled = true;
    };
  }, [filter, q]);
  useEffect(load, [load]);

  const pick = (key: 'platform' | 'input' | 'aim', label: string, options: readonly string[]) => (
    <select
      aria-label={label}
      value={filter[key]}
      onChange={(e) => setFilter({ ...filter, [key]: e.target.value })}
    >
      <option value="">{label}</option>
      {options.map((o) => (
        <option key={o}>{o}</option>
      ))}
    </select>
  );
  const popular = filter.platform ? mostPicked(setups ?? [], filter.platform) : [];
  const fps = (setups ?? []).flatMap((s) => (s.fpsPvp ? [s.fpsPvp] : []));

  return (
    <>
      <div className={styles.filters}>
        <input
          type="search"
          aria-label="Search setups"
          placeholder="Search a graphics card, CPU, console or mouse"
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
        />
        {pick('platform', 'Any platform', platforms)}
        {pick('input', 'Any input', inputs)}
        {pick('aim', 'Any aim style', aims)}
        <select
          aria-label="Sort"
          value={filter.sort}
          onChange={(e) => setFilter({ ...filter, sort: e.target.value })}
        >
          {Object.entries(sorts).map(([k, name]) => (
            <option key={k} value={k}>
              {name}
            </option>
          ))}
        </select>
      </div>
      {error && <Problem onRetry={load}>{error}</Problem>}
      {popular.length > 0 && (
        <section className={styles.popular}>
          <h2>What most of these {setups!.length} use</h2>
          {fps.length >= 3 && (
            <p>Typical Crucible FPS: {fps.sort((a, b) => a - b)[Math.floor(fps.length / 2)]}</p>
          )}
          <dl>
            {popular.map((p) => (
              <div key={p.name}>
                <dt>{p.name}</dt>
                <dd>
                  {p.choice} <small>{`${p.n} of ${p.answered}`}</small>
                </dd>
              </div>
            ))}
          </dl>
        </section>
      )}
      {!setups && <Waiting>Loading setups</Waiting>}
      {setups?.length === 0 && !error && (
        <Empty
          action={
            <button type="button" className="dim-button" onClick={onAdd}>
              Add yours
            </button>
          }
        >
          {typed || filter.platform || filter.input || filter.aim
            ? 'No setups match. Clear a filter, or add yours.'
            : 'No setups yet. Add the first one.'}
        </Empty>
      )}
      <div className={styles.list}>
        {setups?.map((s) => (
          <SetupCard key={s.id} setup={s} onChange={load} />
        ))}
      </div>
    </>
  );
}

const joined = (...parts: (string | false | undefined)[]) => parts.filter(Boolean).join(', ');

function SetupCard({ setup, onChange }: { setup: Setup; onChange: () => void }) {
  const session = useSession();
  const [vote, setVote] = useState<{ helpful: number; myHelpful: boolean }>();
  const [open, setOpen] = useState(false);
  const [dialog, confirm] = useConfirm();
  const s = { ...setup, ...vote };
  const run = (fn: () => Promise<unknown>) => async () => {
    try {
      await fn();
    } catch (e) {
      complain(e);
    }
  };
  const video = videoFor(s.platform).filter((o) => s.video[o.key]);
  const facts: [string, string][] = [
    [
      'System',
      joined(s.model, s.gpu, s.cpu, s.ram !== undefined && `${s.ram} GB RAM`) || s.platform,
    ],
    ['Screen', joined(s.resolution, s.hz !== undefined && `${s.hz} Hz`)],
    [
      'Runs at',
      joined(
        s.fpsPvp !== undefined && `${s.fpsPvp} FPS in Crucible`,
        s.fpsPve !== undefined && `${s.fpsPve} FPS in PvE`,
      ),
    ],
    [
      'Aim',
      joined(
        s.aim && `${s.aim === 'Both' ? 'Wrist and arm' : s.aim} player`,
        s.dpi !== undefined && `${s.dpi} DPI`,
        s.sens !== undefined && `${s.sens} sens`,
        s.ads !== undefined && `${s.ads} ADS`,
        s.dpi !== undefined &&
          s.sens !== undefined &&
          s.input !== 'Controller' &&
          `${turnDistance(s.dpi, s.sens).toFixed(1)} cm per full turn`,
      ),
    ],
    ['Gear', joined(s.device, s.pad)],
    [
      'View',
      joined(
        s.fov !== undefined && `${s.fov} FOV`,
        s.renderRes !== undefined && `${s.renderRes}% render resolution`,
      ),
    ],
  ];
  return (
    <article className={styles.card}>
      {dialog}
      <div className={styles.cardHead}>
        <h2>
          {s.gpu || s.model || s.platform} <small>{joined(s.platform, s.input)}</small>
        </h2>
        <span className={styles.dim}>
          by <Link to={`../creators/${s.author.id}`}>{s.author.name}</Link>
          {s.hidden && ' (hidden)'}
        </span>
      </div>
      <dl>
        {facts
          .filter(([, v]) => v)
          .map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        {open &&
          video.map((o) => (
            <div key={o.key}>
              <dt>{o.name}</dt>
              <dd>{s.video[o.key]}</dd>
            </div>
          ))}
      </dl>
      {s.notes && <p className={styles.notes}>{s.notes}</p>}
      <div className={styles.row}>
        {!s.mine && (
          <button
            type="button"
            data-sound="vote"
            aria-pressed={s.myHelpful}
            className={clsx('dim-button', { selected: s.myHelpful })}
            onClick={run(async () => setVote(await helpfulSetup(s.id, !s.myHelpful)))}
          >
            Helpful {s.helpful}
          </button>
        )}
        {s.mine && <span>{s.helpful} found this helpful</span>}
        {video.length > 0 && (
          <button
            type="button"
            className="dim-button"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            {open ? 'Hide video settings' : `Video settings (${video.length})`}
          </button>
        )}
        {(s.mine || session?.user.admin) && (
          <button
            type="button"
            className={styles.linkButton}
            onClick={run(async () => {
              if (await confirm('Delete this setup?')) {
                await deleteSetup(s.id);
                onChange();
              }
            })}
          >
            Delete
          </button>
        )}
        {!s.mine && (
          <button
            type="button"
            className={styles.linkButton}
            onClick={run(async () => {
              if (await confirm('Report this setup as spam or rude?')) {
                await report('setup', s.id, 'Reported from the setups page');
                showNotification({ type: 'success', title: 'Thanks. It was reported.' });
              }
            })}
          >
            Report
          </button>
        )}
      </div>
    </article>
  );
}
