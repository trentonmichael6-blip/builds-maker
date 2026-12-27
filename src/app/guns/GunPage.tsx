/* eslint css-modules/no-unused-class: off -- the gun pages share one stylesheet */
import { DestinyAccount } from 'app/accounts/destiny-account';
import { BuildCard } from 'app/community/BuildsPage';
import * as community from 'app/community/Community.m.scss';
import { communityOnline, listBuilds } from 'app/community/client';
import { Build } from 'app/community/types';
import BungieImage from 'app/dim-ui/BungieImage';
import ExternalLink from 'app/dim-ui/ExternalLink';
import ShowPageLoading from 'app/dim-ui/ShowPageLoading';
import RichDestinyText from 'app/dim-ui/destiny-symbols/RichDestinyText';
import { t } from 'app/i18next-t';
import ConnectedInventoryItem from 'app/inventory/ConnectedInventoryItem';
import ItemPopupTrigger from 'app/inventory/ItemPopupTrigger';
import { DimItem } from 'app/inventory/item-types';
import { allItemsSelector } from 'app/inventory/selectors';
import { showNotification } from 'app/notifications/notifications';
import { gearIn, usePageReady } from 'app/sign-in/page-ready';
import { usePageTitle } from 'app/utils/hooks';
import { getSocketsByIndexes, getWeaponSockets } from 'app/utils/socket-utils';
import { HowTo } from 'app/wishlist-tab/sources';
import { mergeWishlist, useWishlist } from 'app/wishlist-tab/wishlist';
import clsx from 'clsx';
import { useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import { Link, useParams } from 'react-router';
import * as styles from './Guns.m.scss';
import { copyScore, rankCopy, rankText } from './compare';
import {
  Gun,
  GunPerk,
  Picks,
  ammoNames,
  elementColors,
  loadGun,
  slotNames,
  whereToGet,
} from './gun-data';

const LISTS = 'https://github.com/48klocs/dim-wish-list-sources';
const barStats = new Set([
  'Impact',
  'Range',
  'Blast Radius',
  'Velocity',
  'Accuracy',
  'Stability',
  'Handling',
  'Reload Speed',
  'Aim Assistance',
  'Airborne',
  'Recoil Direction',
  'Swing Speed',
  'Guard Efficiency',
  'Guard Resistance',
  'Guard Endurance',
]);

/** Everything about one gun: rolls, your copies, builds, where to get it, and its numbers. */
export default function GunPage({ account }: { account?: DestinyAccount }) {
  const { gunId = '' } = useParams();
  const [gun, setGun] = useState<Gun | null>();
  const [failed, setFailed] = useState(false);
  const [builds, setBuilds] = useState<Build[]>([]);
  const [how, setHow] = useState<HowTo>();
  const defs = usePageReady(account, 'cards', gearIn(builds));
  const allItems = useSelector(allItemsSelector);
  usePageTitle(gun?.name ?? 'Gun');

  useEffect(() => {
    let gone = false;
    setGun(undefined);
    setFailed(false);
    setBuilds([]);
    setHow(undefined);
    loadGun(gunId)
      .then((g) => {
        if (gone) {
          return;
        }
        setGun(g ?? null);
        if (g) {
          // Both of these are extras. The page is fine without them.
          whereToGet(g).then(
            (h) => !gone && setHow(h),
            () => undefined,
          );
          if (communityOnline) {
            listBuilds({ sort: 'best', mode: '', classType: '', q: g.name, page: 0 }).then(
              (r) =>
                !gone &&
                setBuilds(
                  r.builds.filter((b) => b.loadout.equipped.some((i) => g.hashes.includes(i.hash))),
                ),
              () => undefined,
            );
          }
        }
      })
      .catch(() => !gone && setFailed(true));
    return () => {
      gone = true;
    };
  }, [gunId]);

  if (failed || gun === null) {
    return (
      <div className={clsx('dim-page', styles.page)}>
        <h1>{failed ? "This gun's page didn't load" : "That gun isn't here"}</h1>
        <p>{failed && 'Refresh to try again.'}</p>
        <Link to="../guns">All guns</Link>
      </div>
    );
  }
  if (!defs || !gun) {
    return <ShowPageLoading message={t('Loading.Profile')} />;
  }

  const fixed = gun.columns.every((c) => c.perks.length === 1);
  const copies = allItems
    .filter((i) => gun.hashes.includes(i.hash))
    .map((item) => ({ item, options: perkOptions(item) }))
    .sort((a, b) => copyScore(b.options, gun) - copyScore(a.options, gun));
  const picks = gun.pvp ?? gun.pve;

  return (
    <div
      className={clsx('dim-page', styles.page)}
      style={{ '--gun': elementColors[gun.element ?? ''] } as React.CSSProperties}
    >
      <Link to="../guns">All guns</Link>
      <header className={styles.hero}>
        <div className={styles.art}>
          {gun.shot && (
            <BungieImage
              src={gun.shot}
              alt=""
              width={1920}
              height={1080}
              loading="eager"
              fetchPriority="high"
            />
          )}
        </div>
        <div>
          <span className={styles.kicker}>
            {gun.element} {gun.type}
          </span>
          <h1 className={clsx(gun.tier === 6 && styles.exotic)}>{gun.name}</h1>
          <p>
            {slotNames[gun.slot]} slot, {ammoNames[gun.ammo ?? 0]?.toLowerCase() ?? 'unknown'} ammo
            {gun.frame && `, ${gun.frame.name}`}
          </p>
          {gun.frame?.desc && (
            <p className={styles.frame}>
              <RichDestinyText text={gun.frame.desc} />
            </p>
          )}
        </div>
      </header>

      {account && (
        <section>
          <h2>Your copies</h2>
          {copies.length ? (
            <div className={styles.copies}>
              {copies.map(({ item, options }, i) => (
                <Copy
                  key={item.id}
                  item={item}
                  options={options}
                  gun={gun}
                  best={i === 0 && copies.length > 1 && copyScore(options, gun) > 0}
                />
              ))}
            </div>
          ) : (
            <p>You don&apos;t have one yet.</p>
          )}
        </section>
      )}

      {picks && <Rolls key={gun.slug} gun={gun} account={account} />}

      {builds.length > 0 && (
        <section>
          <h2>Builds with {gun.name}</h2>
          <div className={community.list}>
            {builds.slice(0, 6).map((b) => (
              <BuildCard
                key={b.id}
                build={b}
                onVote={(v) =>
                  setBuilds((old) => old.map((x) => (x.id === b.id ? { ...x, ...v } : x)))
                }
              />
            ))}
          </div>
        </section>
      )}

      {how && (
        <section className={styles.text}>
          <h2>Where to get it</h2>
          <p>
            <b>{how.title}</b>
          </p>
          {how.steps.length > 0 && (
            <ol>
              {how.steps.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ol>
          )}
          {how.vendors.length > 0 && <p>Vendors that can carry it: {how.vendors.join(', ')}</p>}
          {how.gameText && <p className={styles.dim}>In game it says: {how.gameText}</p>}
        </section>
      )}

      {gun.columns.length > 0 && (
        <section>
          <h2>{fixed ? 'Perks' : 'Every perk it can roll'}</h2>
          {fixed ? (
            <div className={styles.fixed}>
              {gun.columns.map(({ perks: [p] }) => (
                <div key={p.h}>
                  {p.icon && <BungieImage src={p.icon} width={40} height={40} alt="" />}
                  <div>
                    <b>{p.name}</b>
                    <p>
                      <RichDestinyText text={p.desc} />
                    </p>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <PerkPool gun={gun} />
          )}
        </section>
      )}

      {gun.stats.length > 0 && (
        <section className={styles.text}>
          <h2>Stats</h2>
          <dl className={styles.stats}>
            {gun.stats.map(([name, value]) => (
              <div key={name}>
                <dt>{name}</dt>
                <dd>
                  {barStats.has(name) && (
                    <span className={styles.statBar}>
                      <span style={{ width: `${Math.min(100, value)}%` }} />
                    </span>
                  )}
                  <b>{value}</b>
                </dd>
              </div>
            ))}
          </dl>
          <p className={styles.dim}>A plain copy, before barrels, magazines and mods.</p>
        </section>
      )}
      {gun.flavor && <p className={styles.flavor}>{gun.flavor}</p>}
    </div>
  );
}

/** Every perk this copy has, picked or not. */
function perkOptions(item: DimItem) {
  const perks = getWeaponSockets(item, {})?.perks;
  const sockets = perks ? getSocketsByIndexes(item.sockets!, perks.socketIndexes) : [];
  return sockets.flatMap((s) => s.plugOptions.map((p) => p.plugDef.displayProperties.name));
}

function Copy({
  item,
  options,
  gun,
  best,
}: {
  item: DimItem;
  options: string[];
  gun: Gun;
  best: boolean;
}) {
  const traits = new Set(
    gun.columns.filter((c) => c.type === 'Trait').flatMap((c) => c.perks.map((p) => p.name)),
  );
  const shown = [...new Set(options.map((o) => o.replace(/^Enhanced /, '')))].filter((o) =>
    traits.has(o),
  );
  return (
    <article className={clsx(styles.copy, best && styles.best)}>
      <ItemPopupTrigger item={item}>
        {(ref, onClick) => <ConnectedInventoryItem item={item} ref={ref} onClick={onClick} />}
      </ItemPopupTrigger>
      <div>
        {best && <span className={styles.good}>Your best one</span>}
        <b>{shown.length ? shown.join(', ') : options.slice(0, 5).join(', ')}</b>
        {gun.pvp && (
          <span className={styles.dim}>{rankText('PvP', rankCopy(options, gun.pvp), gun.pvp)}</span>
        )}
        {gun.pve && (
          <span className={styles.dim}>{rankText('PvE', rankCopy(options, gun.pve), gun.pve)}</span>
        )}
      </div>
    </article>
  );
}

function Rolls({ gun, account }: { gun: Gun; account?: DestinyAccount }) {
  const [mode, setMode] = useState<'pvp' | 'pve'>(gun.pvp ? 'pvp' : 'pve');
  const [wishlist, setWishlist] = useWishlist();
  const picks: Picks = gun[mode]!;
  const perk = (name: string): GunPerk | undefined =>
    gun.columns.flatMap((c) => c.perks).find((p) => p.name === name);
  // The barrel and magazine named most often
  const extras = gun.columns
    .filter((c) => c.type !== 'Trait' && c.perks.length > 1)
    .map((c) => ({
      type: c.type,
      names: c.perks
        .filter((p) => picks.perks[p.name])
        .toSorted((a, b) => picks.perks[b.name] - picks.perks[a.name])
        .slice(0, 3)
        .map((p) => p.name),
    }))
    .filter((c) => c.names.length);
  const want = (a: string, b: string) => {
    setWishlist(
      mergeWishlist(wishlist, [
        {
          hash: gun.main,
          perks: [perk(a), perk(b)].filter((p) => p !== undefined).map((p) => p.h),
          added: Date.now(),
        },
      ]),
    );
    showNotification({
      type: 'success',
      title: `Added ${gun.name} to your wishlist`,
      body: `With ${a} and ${b}`,
    });
  };
  return (
    <section>
      <div className={styles.titleRow}>
        <h2>Rolls to look for</h2>
        {gun.pvp && gun.pve && (
          <div className={styles.row} role="group" aria-label="Mode">
            {(['pvp', 'pve'] as const).map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={mode === m}
                className={clsx('dim-button', { selected: mode === m })}
                onClick={() => setMode(m)}
              >
                {m === 'pvp' ? 'PvP' : 'PvE'}
              </button>
            ))}
          </div>
        )}
      </div>
      {picks.pairs.length > 0 ? (
        <ol className={styles.pairs}>
          {picks.pairs.map(([a, b, n]) => (
            <li key={`${a}|${b}`}>
              <div className={styles.pair}>
                {[a, b].map((name) => {
                  const p = perk(name);
                  return (
                    <span key={name} title={p?.desc}>
                      {p?.icon && <BungieImage src={p.icon} width={36} height={36} alt="" />}
                      <b>{name}</b>
                    </span>
                  );
                })}
              </div>
              <span className={styles.dim}>
                In {n} of {picks.n} {picks.n === 1 ? 'write-up' : 'write-ups'}
              </span>
              {account && (
                <button type="button" className="dim-button" onClick={() => want(a, b)}>
                  I want this
                </button>
              )}
            </li>
          ))}
        </ol>
      ) : (
        <p>People recommend it, but no two main perks come up together.</p>
      )}
      {extras.map((c) => (
        <p key={c.type}>
          <b>{c.type}:</b> {c.names.join(', ')}
        </p>
      ))}
      <p className={styles.dim}>
        Counted from the community roll lists that{' '}
        <ExternalLink href={LISTS}>48klocs and others</ExternalLink> put together
        {picks.n < 3 && '. Only a few people have written about this gun, so take it as a hint'}.
      </p>
    </section>
  );
}

function PerkPool({ gun }: { gun: Gun }) {
  const [open, setOpen] = useState<string>();
  const liked = new Set(
    [...(gun.pvp?.pairs ?? []), ...(gun.pve?.pairs ?? [])].flatMap(([a, b]) => [a, b]),
  );
  return (
    <div className={styles.pool}>
      {gun.columns.map((c, i) => (
        // Two columns can have the same type
        // eslint-disable-next-line @eslint-react/no-array-index-key
        <div key={i}>
          <h3>{c.type}</h3>
          {c.perks.map((p) => (
            <div key={p.h}>
              <button
                type="button"
                aria-expanded={open === `${i}${p.name}`}
                className={clsx(styles.perk, liked.has(p.name) && styles.liked)}
                onClick={() => setOpen(open === `${i}${p.name}` ? undefined : `${i}${p.name}`)}
              >
                {p.icon && <BungieImage src={p.icon} width={28} height={28} alt="" />}
                {p.name}
              </button>
              {open === `${i}${p.name}` && (
                <p className={styles.perkText}>
                  <RichDestinyText text={p.desc} />
                </p>
              )}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
