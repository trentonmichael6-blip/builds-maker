/* eslint css-modules/no-unused-class: off -- the beginner parts share one stylesheet */
import { listBuilds } from 'app/community/client';
import { Build } from 'app/community/types';
import { DefItemIcon } from 'app/inventory/ItemIcon';
import { useItemDefs } from 'app/sign-in/lite-defs';
import { errorMessage } from 'app/utils/errors';
import { useHowTo } from 'app/wishlist-tab/HowToGet';
import clsx from 'clsx';
import { useState } from 'react';
import { Link } from 'react-router';
import * as styles from './Learn.m.scss';
import { Expansion, expansions } from './expansions';
import { closest } from './pick';

/** On a beginner build: why it is easy, how to get each item, and what to use without it. */
export default function BeginnerBox({
  build,
  gear,
  missing,
}: {
  build: Build;
  /** Weapons and armor */
  gear: number[];
  /** What they don't have. Undefined when nobody is signed in. */
  missing?: number[];
}) {
  const { why, needs, free, swaps } = build.beginner!;
  const [asking, setAsking] = useState(false);
  return (
    <section className={styles.box} aria-label="For new players">
      <h2>Beginner friendly</h2>
      <p>{why}</p>
      <p>
        {free ? (
          <b className={styles.free}>Free to play</b>
        ) : needs.length ? (
          <>
            Needs: <b>{needs.map((n) => expansions[n]).join(', ')}</b>
          </>
        ) : (
          'We haven’t confirmed that every item is free to get.'
        )}
      </p>
      <details open={asking || undefined}>
        <summary>How to get each item</summary>
        <ul className={styles.gear}>
          {gear.map((hash) => (
            <Item key={hash} hash={hash} swap={swaps[hash]} />
          ))}
        </ul>
      </details>
      {asking ? (
        <Missing build={build} gear={gear} start={missing ?? []} />
      ) : (
        <button type="button" className="dim-button" onClick={() => setAsking(true)}>
          I&apos;m missing something
        </button>
      )}
    </section>
  );
}

function Item({ hash, swap }: { hash: number; swap?: string }) {
  const defs = useItemDefs();
  const how = useHowTo(hash);
  const def = defs.InventoryItem.getOptional(hash);
  return (
    <li>
      <span className={clsx('item', styles.icon)}>
        {def && <DefItemIcon alt="" itemDef={def} />}
      </span>
      <span>
        <b>{def?.displayProperties.name ?? '…'}</b>
        <span>{how ? `${how.title}. ${how.steps[0] ?? ''}` : 'Looking…'}</span>
        {swap && (
          <span>
            <b>Don&apos;t have it?</b> {swap}
          </span>
        )}
      </span>
    </li>
  );
}

function Missing({ build, gear, start }: { build: Build; gear: number[]; start: number[] }) {
  const defs = useItemDefs();
  const [without, setWithout] = useState<ReadonlySet<number>>(new Set(start));
  const [found, setFound] = useState<{ build?: Build }>();
  const [error, setError] = useState('');
  const { swaps } = build.beginner!;
  const name = (h: number) => defs.InventoryItem.getOptional(h)?.displayProperties.name ?? '…';
  const look = async () => {
    setError('');
    try {
      const { builds } = await listBuilds({
        sort: 'best',
        mode: '',
        classType: build.classType < 3 ? String(build.classType) : '',
        q: '',
        page: 0,
        beginner: true,
      });
      setFound({ build: closest(build, builds, without) });
    } catch (e) {
      setError(errorMessage(e));
    }
  };
  const easy = [...without].filter((h) => swaps[h]);
  return (
    <div className={styles.missing}>
      <h3>What don&apos;t you have?</h3>
      <div className={styles.ticks}>
        {gear.map((h) => (
          <label key={h}>
            <input
              type="checkbox"
              checked={without.has(h)}
              onChange={(e) => {
                const next = new Set(without);
                if (e.target.checked) {
                  next.add(h);
                } else {
                  next.delete(h);
                }
                setWithout(next);
                setFound(undefined);
              }}
            />
            <span>{name(h)}</span>
          </label>
        ))}
      </div>
      <button
        type="button"
        className={clsx('dim-button', styles.primary)}
        disabled={!without.size}
        onClick={look}
      >
        What can I use?
      </button>
      <div role="status">
        {error && <p className={styles.notice}>{error}</p>}
        {found && (
          <>
            {easy.length > 0 && (
              <ul>
                {easy.map((h) => (
                  <li key={h}>
                    Instead of {name(h)}: {swaps[h]}
                  </li>
                ))}
              </ul>
            )}
            {found.build ? (
              <p>
                The closest build without {without.size === 1 ? 'it' : 'them'}:{' '}
                <Link to={`../builds/${found.build.id}`}>{found.build.title}</Link>.{' '}
                {found.build.beginner!.why}
              </p>
            ) : (
              <p>
                {easy.length > 0
                  ? 'Those swaps are your best bet for now.'
                  : 'There is no closer easy build yet.'}{' '}
                Anything of the same type works while you learn.
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );
}

/** For the short lists of tags. */
export function BeginnerTags({ build, className }: { build: Build; className: string }) {
  return (
    build.beginner && (
      <>
        <span className={className}>Beginner friendly</span>
        {build.beginner.free && <span className={className}>Free to play</span>}
      </>
    )
  );
}

export const needsText = (needs: Expansion[]) => needs.map((n) => expansions[n]).join(', ');
