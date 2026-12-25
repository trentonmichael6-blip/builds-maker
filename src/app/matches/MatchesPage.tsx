/* eslint css-modules/no-unused-class: off -- these files share one stylesheet */
import { DestinyAccount } from 'app/accounts/destiny-account';
import { communityOnline, getBuild, starterBuilds, useDrafts } from 'app/community/client';
import { Build } from 'app/community/types';
import FileUpload from 'app/dim-ui/FileUpload';
import ShowPageLoading from 'app/dim-ui/ShowPageLoading';
import useConfirm from 'app/dim-ui/useConfirm';
import { t } from 'app/i18next-t';
import { sortedStoresSelector } from 'app/inventory/selectors';
import { useLoadStores } from 'app/inventory/store/hooks';
import { loadoutsSelector } from 'app/loadout/loadouts-selector';
import { useD2Definitions } from 'app/manifest/selectors';
import { showNotification } from 'app/notifications/notifications';
import { errorMessage } from 'app/utils/errors';
import { usePageTitle } from 'app/utils/hooks';
import { useLocalSetting } from 'app/utils/local-setting';
import clsx from 'clsx';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSelector } from 'react-redux';
import { useSearchParams } from 'react-router';
import { ModeFilter, explainError, loadMatches } from './api';
import {
  Match,
  MatchLog,
  MatchNote,
  TrackedBuild,
  activeBuild,
  buildFor,
  compareMatches,
  emptyLog,
  importLog,
  saveMatches,
  splitVersion,
  startTesting,
  stopTesting,
  summarize,
} from './match-stats';
import * as styles from './Matches.m.scss';
import MatchRow from './MatchRow';

const filters: { key: ModeFilter; name: string }[] = [
  { key: 'pvp', name: 'PvP' },
  { key: 'pve', name: 'PvE' },
  { key: 'all', name: 'All' },
];
const refreshEvery = 5 * 60 * 1000;
const pageRows = 25;

const inFilter = (m: Match, f: ModeFilter) => f === 'all' || m.pvp === (f === 'pvp');
const percent = (n: number) => `${Math.round(n * 100)}%`;
const label = (b: TrackedBuild) => `${b.name} ${b.version}`;

function saveCopy(log: MatchLog) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(log)], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = 'builds-maker-match-log.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Recent matches, sorted by which build version was being tested. */
export default function MatchesPage({ account }: { account: DestinyAccount }) {
  usePageTitle('Match Log');
  const inventoryLoaded = useLoadStores(account);
  const defs = useD2Definitions();
  const stores = useSelector(sortedStoresSelector);
  const [log, setLog] = useLocalSetting<MatchLog>('bm-match-log', emptyLog);
  const [filter, setFilter] = useState<ModeFilter>('pvp');
  const [only, setOnly] = useState('');
  const [rows, setRows] = useState(pageRows);
  const [loaded, setLoaded] = useState<{ filter: ModeFilter; matches: Match[] }>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [dialog, confirm] = useConfirm();

  const characterIds = stores
    .filter((s) => !s.isVault)
    .map((s) => s.id)
    .join(',');
  const logRef = useRef(log);
  useEffect(() => {
    logRef.current = log;
  }, [log]);
  const latest = useRef(0);

  const refresh = useCallback(async () => {
    if (!characterIds) {
      return;
    }
    const request = ++latest.current;
    setBusy(true);
    try {
      const running = activeBuild(logRef.current)?.sessions.find((s) => !s.end);
      const matches = await loadMatches(account, characterIds.split(','), filter, running?.start);
      if (request !== latest.current) {
        return; // the filter changed while this was loading
      }
      setLoaded({ filter, matches });
      setError('');
      const next = saveMatches(logRef.current, matches);
      if (next !== logRef.current) {
        setLog(next);
      }
    } catch (e) {
      if (request === latest.current) {
        setError(explainError(e));
      }
    } finally {
      if (request === latest.current) {
        setBusy(false);
      }
    }
  }, [account, characterIds, filter, setLog]);

  useEffect(() => {
    refresh();
    const timer = setInterval(() => {
      if (!document.hidden) {
        refresh();
      }
    }, refreshEvery);
    return () => clearInterval(timer);
  }, [refresh]);

  const all = useMemo(() => {
    const byId = { ...log.matches };
    if (loaded?.filter === filter) {
      for (const m of loaded.matches) {
        byId[m.id] = m;
      }
    }
    return Object.values(byId)
      .filter((m) => inFilter(m, filter))
      .sort((a, b) => b.time - a.time);
  }, [log.matches, loaded, filter]);
  const byBuild = useMemo(() => Map.groupBy(all, (m) => buildFor(m, log)), [all, log]);

  if (!inventoryLoaded || !defs) {
    return <ShowPageLoading message={t('Loading.Profile')} />;
  }

  const active = activeBuild(log);
  const shown = only ? all.filter((m) => buildFor(m, log) === only) : all;
  const setNote = (match: Match, change: MatchNote) => {
    const notes = { ...log.notes, [match.id]: { ...log.notes[match.id], ...change } };
    setLog(saveMatches({ ...log, notes }, [match]));
  };
  const start = (b: Omit<TrackedBuild, 'id' | 'sessions'>) => {
    setLog(startTesting(log, b, Date.now()));
    showNotification({ type: 'success', title: `Testing ${b.name} ${b.version}` });
  };
  const forget = async (b: TrackedBuild) => {
    if (
      await confirm(`Stop tracking ${label(b)}? Your matches stay, but they won't count for it.`)
    ) {
      setLog({ ...log, builds: log.builds.filter((x) => x.id !== b.id) });
      setOnly('');
    }
  };
  const importFile = async (files: File[]) => {
    try {
      setLog(importLog(log, await files[0].text()));
      showNotification({ type: 'success', title: 'Match log added' });
    } catch (e) {
      showNotification({
        type: 'error',
        title: "Couldn't use that file",
        body: errorMessage(e),
      });
    }
  };

  return (
    <div className={clsx('dim-page', styles.page)}>
      {dialog}
      <h1>Match Log</h1>
      <p>See which version of a build really does better. Matches come from Bungie.net.</p>
      {active ? (
        <div className={styles.testing}>
          <div>
            <h2>Testing {label(active)}</h2>
            <p>New matches count for this build until you stop.</p>
          </div>
          <button
            type="button"
            className="dim-button"
            onClick={() => setLog(stopTesting(log, Date.now()))}
          >
            Stop testing
          </button>
        </div>
      ) : (
        <StartForm account={account} onStart={start} />
      )}

      <div className={styles.row} role="group" aria-label="Activity">
        {filters.map((f) => (
          <button
            key={f.key}
            type="button"
            aria-pressed={filter === f.key}
            className={clsx('dim-button', { selected: filter === f.key })}
            onClick={() => {
              setFilter(f.key);
              setRows(pageRows);
            }}
          >
            {f.name}
          </button>
        ))}
        <button type="button" className="dim-button" disabled={busy} onClick={refresh}>
          {busy ? 'Checking…' : 'Check for new matches'}
        </button>
      </div>
      {error && <p className={styles.notice}>{error}</p>}

      {log.builds.length > 0 && (
        <section>
          <h2>Your build versions</h2>
          <div className={styles.scroll}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Build</th>
                  <th>Matches</th>
                  <th>K/D</th>
                  <th title="Kills plus assists, divided by deaths">KDA</th>
                  <th>Wins</th>
                  <th>Feel</th>
                  <th aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {log.builds.map((b) => {
                  const s = summarize(byBuild.get(b.id) ?? [], log.notes);
                  return (
                    <tr key={b.id}>
                      <td>
                        <button
                          type="button"
                          aria-pressed={only === b.id}
                          className={clsx(styles.linkButton, only === b.id && styles.on)}
                          onClick={() => setOnly(only === b.id ? '' : b.id)}
                        >
                          {label(b)}
                        </button>
                      </td>
                      <td>{s.matches}</td>
                      <td>{s.matches ? s.kd.toFixed(2) : '-'}</td>
                      <td>{s.matches ? s.kda.toFixed(2) : '-'}</td>
                      <td>{s.winRate === undefined ? '-' : percent(s.winRate)}</td>
                      <td>{s.feel ? `${s.feel.toFixed(1)}/5` : '-'}</td>
                      <td>
                        {b !== active && (
                          <button
                            type="button"
                            className={styles.linkButton}
                            onClick={() => start(b)}
                          >
                            Test again
                          </button>
                        )}{' '}
                        <button
                          type="button"
                          className={styles.linkButton}
                          onClick={() => forget(b)}
                        >
                          Remove
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {log.builds.length > 1 && (
            <Compare log={log} matchesFor={(id) => byBuild.get(id) ?? []} />
          )}
        </section>
      )}

      <section>
        <h2>
          {only
            ? `Matches with ${label(log.builds.find((b) => b.id === only)!)}`
            : 'Recent matches'}
        </h2>
        {only && (
          <button type="button" className={styles.linkButton} onClick={() => setOnly('')}>
            Show all matches
          </button>
        )}
        {!shown.length && (
          <p>
            {busy
              ? 'Loading matches…'
              : error
                ? 'No saved matches to show.'
                : 'No matches here yet. Play one, then check again.'}
          </p>
        )}
        <div className={styles.matches}>
          {shown.slice(0, rows).map((m, i) => (
            <MatchRow
              key={m.id}
              match={m}
              membershipId={account.membershipId}
              builds={log.builds}
              buildId={buildFor(m, log)}
              note={log.notes[m.id]}
              autoLoad={i < 10}
              onChange={(change) => setNote(m, change)}
            />
          ))}
        </div>
        {shown.length > rows && (
          <button type="button" className="dim-button" onClick={() => setRows(rows + pageRows)}>
            Show more
          </button>
        )}
      </section>

      <section className={styles.backup}>
        <h2>Backup</h2>
        <p>The log lives in this browser. Save a copy if you want to move it or keep it safe.</p>
        <button type="button" className="dim-button" onClick={() => saveCopy(log)}>
          Save a copy
        </button>
        <FileUpload
          title="Add a saved copy"
          accept={{ 'application/json': ['.json'] }}
          onDrop={importFile}
        />
      </section>
    </div>
  );
}

function StartForm({
  account,
  onStart,
}: {
  account: DestinyAccount;
  onStart: (b: Omit<TrackedBuild, 'id' | 'sessions'>) => void;
}) {
  const loadouts = useSelector(loadoutsSelector);
  const [drafts] = useDrafts();
  const [params] = useSearchParams();
  const wanted = params.get('build') ?? '';
  const [linked, setLinked] = useState<Build>();
  const builds = [...starterBuilds, ...drafts];
  const known = builds.find((b) => b.id === wanted) ?? linked;
  const [form, setForm] = useState({
    source: known ? `b:${known.id}` : '',
    name: known?.title ?? '',
    version: known?.version ?? '1.0',
  });

  // Came here from a build someone posted
  const isLocal = builds.some((b) => b.id === wanted);
  useEffect(() => {
    if (wanted && !isLocal && communityOnline) {
      getBuild(wanted)
        .then((b) => {
          setLinked(b);
          setForm({ source: `b:${b.id}`, name: b.title, version: b.version });
        })
        .catch((e) =>
          showNotification({
            type: 'error',
            title: "Couldn't open that build",
            body: errorMessage(e),
          }),
        );
    }
  }, [wanted, isLocal]);

  const pick = (source: string) => {
    const id = source.slice(2);
    const build = [...builds, ...(linked ? [linked] : [])].find((b) => b.id === id);
    const loadout = loadouts.find((l) => l.id === id);
    setForm({
      source,
      ...(source.startsWith('b:') && build
        ? { name: build.title, version: build.version }
        : loadout
          ? splitVersion(loadout.name)
          : { name: form.name, version: form.version }),
    });
  };
  return (
    <form
      className={styles.start}
      aria-label={`Start testing on ${account.displayName}`}
      onSubmit={(e) => {
        e.preventDefault();
        const id = form.source.slice(2);
        onStart({
          name: form.name.trim(),
          version: form.version.trim() || '1.0',
          ...(form.source.startsWith('b:') && { buildId: id }),
          ...(form.source.startsWith('l:') && { loadoutId: id }),
        });
      }}
    >
      <label>
        <span>What are you testing?</span>
        <select value={form.source} onChange={(e) => pick(e.target.value)}>
          <option value="">Type it in</option>
          <optgroup label="Builds">
            {[...builds, ...(linked && !isLocal ? [linked] : [])].map((b) => (
              <option key={b.id} value={`b:${b.id}`}>
                {b.title} {b.version}
              </option>
            ))}
          </optgroup>
          <optgroup label="Your loadouts">
            {loadouts
              .toSorted((a, b) => a.name.localeCompare(b.name))
              .map((l) => (
                <option key={l.id} value={`l:${l.id}`}>
                  {l.name}
                </option>
              ))}
          </optgroup>
        </select>
      </label>
      <label>
        <span>Build name</span>
        <input
          required
          maxLength={60}
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
        />
      </label>
      <label>
        <span>Version</span>
        <input
          maxLength={10}
          value={form.version}
          onChange={(e) => setForm({ ...form, version: e.target.value })}
        />
      </label>
      <button type="submit" className={clsx('dim-button', styles.primary)}>
        I&apos;m testing this now
      </button>
    </form>
  );
}

function Compare({ log, matchesFor }: { log: MatchLog; matchesFor: (id: string) => Match[] }) {
  const [picked, setPicked] = useState(['', '']);
  const [first, second] = log.builds;
  // Start on two versions of the same build when there are any
  const pairOf =
    log.builds.find((b) => b !== first && b.name.toLowerCase() === first.name.toLowerCase()) ??
    second;
  const find = (id: string, fallback: TrackedBuild) =>
    log.builds.find((b) => b.id === id) ?? fallback;
  const a = find(picked[0], first);
  const b = find(picked[1], pairOf);
  const am = matchesFor(a.id);
  const bm = matchesFor(b.id);
  const x = summarize(am, log.notes);
  const y = summarize(bm, log.notes);

  let verdict;
  if (a === b) {
    verdict = 'Pick two different versions.';
  } else {
    const v = compareMatches(am, bm);
    if (v.kind === 'few') {
      const need = [
        v.needA && `${v.needA} more with ${label(a)}`,
        v.needB && `${v.needB} more with ${label(b)}`,
      ].filter(Boolean);
      verdict = `Too few matches to tell. Play ${need.join(' and ')}.`;
    } else if (v.kind === 'close') {
      verdict = 'Too close to call. The gap in K/D is no bigger than your usual ups and downs.';
    } else {
      verdict = `${label(v.who === 'a' ? a : b)} is doing better on K/D, by more than your usual ups and downs.`;
    }
  }
  const choose = (i: 0 | 1, value: string) => (
    <select
      aria-label={i ? 'Second version' : 'First version'}
      value={value}
      onChange={(e) => setPicked(i ? [a.id, e.target.value] : [e.target.value, b.id])}
    >
      {log.builds.map((o) => (
        <option key={o.id} value={o.id}>
          {label(o)}
        </option>
      ))}
    </select>
  );
  const line = (name: string, f: (s: typeof x) => string) => (
    <tr>
      <th>{name}</th>
      <td>{f(x)}</td>
      <td>{f(y)}</td>
    </tr>
  );
  return (
    <div className={styles.compare}>
      <h2>Compare</h2>
      <table className={styles.table}>
        <thead>
          <tr>
            <th aria-label="Stat" />
            <td>{choose(0, a.id)}</td>
            <td>{choose(1, b.id)}</td>
          </tr>
        </thead>
        <tbody>
          {line('Matches', (s) => String(s.matches))}
          {line('K/D', (s) => (s.matches ? s.kd.toFixed(2) : '-'))}
          {line('KDA', (s) => (s.matches ? s.kda.toFixed(2) : '-'))}
          {line('Wins', (s) => (s.winRate === undefined ? '-' : percent(s.winRate)))}
          {line('Feel', (s) => (s.feel ? `${s.feel.toFixed(1)}/5` : '-'))}
        </tbody>
      </table>
      <p className={styles.verdict}>{verdict}</p>
    </div>
  );
}
