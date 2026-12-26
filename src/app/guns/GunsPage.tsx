/* eslint css-modules/no-unused-class: off -- the gun pages share one stylesheet */
import { DestinyAccount } from 'app/accounts/destiny-account';
import { useOwned } from 'app/community/BuildsPage';
import BungieImage from 'app/dim-ui/BungieImage';
import ShowPageLoading from 'app/dim-ui/ShowPageLoading';
import { t } from 'app/i18next-t';
import { usePageReady } from 'app/sign-in/page-ready';
import { usePageTitle } from 'app/utils/hooks';
import clsx from 'clsx';
import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import * as styles from './Guns.m.scss';
import { GunRow, elementColors, loadGuns, slotNames } from './gun-data';

const PAGE = 90;
const none: number[] = [];

/** Every gun in the game, to search and filter. */
export default function GunsPage({ account }: { account?: DestinyAccount }) {
  usePageTitle('Guns');
  const defs = usePageReady(account, 'cards', none);
  const have = useOwned();
  const [guns, setGuns] = useState<GunRow[]>();
  const [failed, setFailed] = useState(false);
  const [params, setParams] = useSearchParams();
  const [show, setShow] = useState(PAGE);
  const q = params.get('q') ?? '';
  const type = params.get('type') ?? '';
  const element = params.get('element') ?? '';
  const slot = params.get('slot') ?? '';
  const tier = params.get('tier') ?? '';
  const mine = params.has('mine') && Boolean(have);
  useEffect(() => {
    loadGuns().then(setGuns, () => setFailed(true));
  }, []);

  // The filters live in the address, so Back returns to the same list
  const change = (key: string, value: string) => {
    setShow(PAGE);
    setParams(
      (p) => {
        if (value) {
          p.set(key, value);
        } else {
          p.delete(key);
        }
        return p;
      },
      { replace: true },
    );
  };
  const types = useMemo(() => [...new Set((guns ?? []).map((g) => g.type))].sort(), [guns]);

  if (!defs || (!guns && !failed)) {
    return <ShowPageLoading message={t('Loading.Profile')} />;
  }
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const list = (guns ?? []).filter(
    (g) =>
      (!type || g.type === type) &&
      (!element || g.element === element) &&
      (!slot || slotNames[g.slot] === slot) &&
      (!tier || (tier === 'exotic') === (g.tier === 6)) &&
      (!mine || have!.has(g.hash)) &&
      words.every((w) => `${g.name} ${g.type} ${g.element}`.toLowerCase().includes(w)),
  );
  const pick = (label: string, key: string, value: string, options: string[], all: string) => (
    <select aria-label={label} value={value} onChange={(e) => change(key, e.target.value)}>
      <option value="">{all}</option>
      {options.map((o) => (
        <option key={o}>{o}</option>
      ))}
    </select>
  );

  return (
    <div className={clsx('dim-page', styles.page)}>
      <h1>Guns</h1>
      <p className={styles.dim}>
        Every gun has a page with its best rolls, where to get it and the builds that use it.
      </p>
      <div className={styles.filters}>
        <input
          type="search"
          aria-label="Search guns"
          placeholder="Search a gun"
          value={q}
          onChange={(e) => change('q', e.target.value)}
        />
        {pick('Type', 'type', type, types, 'All types')}
        {pick('Element', 'element', element, Object.keys(elementColors), 'All elements')}
        {pick('Slot', 'slot', slot, slotNames, 'All slots')}
        <button
          type="button"
          aria-pressed={tier === 'exotic'}
          className={clsx('dim-button', { selected: tier === 'exotic' })}
          onClick={() => change('tier', tier ? '' : 'exotic')}
        >
          Exotics
        </button>
        {have && (
          <button
            type="button"
            aria-pressed={mine}
            className={clsx('dim-button', { selected: mine })}
            onClick={() => change('mine', mine ? '' : '1')}
          >
            Mine
          </button>
        )}
      </div>
      {failed && <p>The gun list didn&apos;t load. Refresh the page to try again.</p>}
      {guns && (
        <p className={styles.dim}>
          {list.length} {list.length === 1 ? 'gun' : 'guns'}
        </p>
      )}
      <div className={styles.grid}>
        {list.slice(0, show).map((g) => (
          <Link
            key={g.slug}
            to={`../guns/${g.slug}`}
            className={styles.tile}
            style={{ '--gun': elementColors[g.element] } as React.CSSProperties}
          >
            <BungieImage src={g.icon} width={64} height={64} alt="" />
            <span>
              <b className={clsx(g.tier === 6 && styles.exotic)}>{g.name}</b>
              <span className={styles.dim}>
                {g.element} {g.type}
              </span>
            </span>
          </Link>
        ))}
      </div>
      {list.length > show && (
        <button type="button" className="dim-button" onClick={() => setShow(show + PAGE)}>
          Show more
        </button>
      )}
    </div>
  );
}
