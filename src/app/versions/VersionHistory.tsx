/* eslint css-modules/no-unused-class: off -- shares its stylesheet with OldGear */
import { complain } from 'app/community/VoteBox';
import { signedOut, useSession } from 'app/community/client';
import { Build } from 'app/community/types';
import BungieImage from 'app/dim-ui/BungieImage';
import useConfirm from 'app/dim-ui/useConfirm';
import { useD2Definitions } from 'app/manifest/selectors';
import { getResults } from 'app/results/results';
import { enoughDecided, headline } from 'app/results/stats';
import { loadLite, useItemDefs } from 'app/sign-in/lite-defs';
import { lazyWithRetry as lazy } from 'app/utils/chunk-load';
import { noop } from 'app/utils/functions';
import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import * as styles from './Versions.m.scss';
import { Change, changesBetween, hashesIn, parts } from './changes';
import { getVersions, removeVersion } from './client';
import { Entry, SavedVersion, VersionStats, historyOf } from './history';

const OldGear = lazy(() => import(/* webpackChunkName: "old-gear" */ './OldGear'));

/** How many show before "Show all" */
const FIRST = 3;

/** What changed between versions of a build, and how each one did. */
export default function VersionHistory({ build }: { build: Build }) {
  const [data, setData] = useState<{ saved: SavedVersion[]; results: VersionStats[] }>();
  const [all, setAll] = useState(false);
  const [dialog, confirm] = useConfirm();
  const session = useSession();
  const mine = !signedOut() && Boolean(session) && session?.user.id === build.author.id;
  const played = Boolean(build.stats?.matches);

  const refresh = useCallback(() => {
    // The rest of the page is worth reading without it
    Promise.all([
      getVersions(build.id),
      played ? getResults(build.id).then((r) => r.versions) : Promise.resolve([]),
    ]).then(([saved, results]) => setData({ saved, results }), noop);
  }, [build.id, played]);
  useEffect(refresh, [refresh]);

  const list = useMemo(
    () => (data ? historyOf(build, data.saved, data.results) : []),
    // Votes change the build object, but not its gear
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data, build.id, build.updated],
  );
  const ready = useNames(list);

  if (list.length < 2) {
    return list.length && mine ? (
      <section>
        <h2>Versions</h2>
        <p className={styles.dim}>
          Changes show here from the next version on. Only you can see this note.
        </p>
      </section>
    ) : null;
  }

  const remove = async (e: Entry) => {
    if (
      await confirm(
        `Remove ${e.version} from the history? This can't be undone. Matches played on it still count.`,
      )
    ) {
      try {
        await removeVersion(build.id, e.id!);
        refresh();
      } catch (err) {
        complain(err);
      }
    }
  };

  return (
    <section>
      {dialog}
      <h2>Versions</h2>
      <ol className={styles.list}>
        {list.slice(0, all ? undefined : FIRST).map((e, i) => (
          <li key={e.key}>
            <h3>
              {e.version}
              {e.current && <span>Now</span>}
              {e.earlier && <span>Earlier use of this number</span>}
              {e.at !== undefined && (
                <time dateTime={new Date(e.at).toISOString()}>
                  {!e.saved && 'last match '}
                  {new Date(e.at).toLocaleDateString()}
                </time>
              )}
            </h3>
            {e.note && <p className={styles.note}>{e.note}</p>}
            <WhatChanged entry={e} before={list[i + 1]} build={build} ready={ready} />
            <Record entry={e} />
            {e.id !== undefined && e.saved && (
              <OldVersion build={build} entry={e} onRemove={mine ? () => remove(e) : undefined} />
            )}
          </li>
        ))}
      </ol>
      {!all && list.length > FIRST && (
        <button type="button" className="dim-button" onClick={() => setAll(true)}>
          Show all {list.length} versions
        </button>
      )}
    </section>
  );
}

/** Loads the names of items only older versions have. True once they are here or won't come. */
function useNames(list: Entry[]) {
  const full = useD2Definitions();
  const defs = useItemDefs();
  const [failed, setFailed] = useState(false);
  const hashes = useMemo(
    () =>
      list.length < 2 ? [] : [...new Set(list.flatMap((e) => (e.saved ? hashesIn(e.saved) : [])))],
    [list],
  );
  const lite = !full;
  useEffect(() => {
    if (lite && hashes.length) {
      loadLite('items', hashes).catch(() => setFailed(true));
    }
  }, [hashes, lite]);
  return failed || !hashes.some((h) => defs.isLoading?.(h));
}

function Lines({ list }: { list: Change[] }) {
  return (
    list.length > 0 && (
      <ul className={styles.changes}>
        {list.map((c, n) => (
          <li key={n}>
            {parts(c).map((p, i) =>
              typeof p === 'string' ? (
                <span key={i} className={i ? styles.dim : styles.label}>
                  {p}{' '}
                </span>
              ) : (
                <span key={i} className={styles.thing}>
                  {p.icon && <BungieImage src={p.icon} alt="" width={20} height={20} />}
                  {p.name}{' '}
                </span>
              ),
            )}
          </li>
        ))}
      </ul>
    )
  );
}

function WhatChanged({
  entry,
  before,
  build,
  ready,
}: {
  entry: Entry;
  before?: Entry;
  build: Build;
  ready: boolean;
}) {
  const defs = useItemDefs();
  const [was, is] = [before?.saved, entry.saved];
  const changes = useMemo(
    () => (ready && was && is ? changesBetween(defs, was, is) : undefined),
    [defs, is, ready, was],
  );
  const say = (words: string) => <p className={styles.dim}>{words}</p>;
  if (!is) {
    return say("What it looked like wasn't saved.");
  }
  if (!before) {
    return say(
      entry.at === build.created ? 'The first version.' : 'The oldest version saved here.',
    );
  }
  if (!was) {
    return say(`${before.version} wasn't saved, so there is nothing to compare this with.`);
  }
  if (!changes) {
    return say('Loading what changed');
  }
  const { main, wishlist } = changes;
  return main.length || wishlist.length ? (
    <>
      <Lines list={main} />
      {wishlist.length > 0 && (
        <>
          {/* A line about the Wishlist itself doesn't need a heading */}
          {!wishlist[0].plain && <h4>Wishlist version</h4>}
          <Lines list={wishlist} />
        </>
      )}
    </>
  ) : (
    say('Same gear as the version before.')
  );
}

function Record({ entry: { stats, earlier, version } }: { entry: Entry }) {
  if (earlier) {
    return (
      <p className={styles.dim}>
        Its matches count with the newer {version}, since the number is the same.
      </p>
    );
  }
  if (!stats) {
    return <p className={styles.dim}>No matches yet.</p>;
  }
  return (
    <p className={styles.record}>
      {headline(stats).map((h) => (
        <span key={h.label}>
          {h.label} <b>{h.value}</b>
        </span>
      ))}
      <span className={styles.dim}>
        {stats.matches} {stats.matches === 1 ? 'match' : 'matches'}
        {stats.matches < enoughDecided && ', too few to say much'}
      </span>
    </p>
  );
}

function OldVersion({
  build,
  entry,
  onRemove,
}: {
  build: Build;
  entry: Entry;
  onRemove?: () => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <div className={styles.actions}>
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? 'Hide its gear' : 'See its gear'}
        </button>
        {onRemove && (
          <button type="button" onClick={onRemove}>
            Remove {entry.version}
          </button>
        )}
      </div>
      {open && (
        <Suspense fallback={<p className={styles.dim}>Loading</p>}>
          <OldGear build={build} saved={entry.saved!} />
        </Suspense>
      )}
    </>
  );
}
