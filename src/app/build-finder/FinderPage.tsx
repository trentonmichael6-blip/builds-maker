import { DestinyAccount } from 'app/accounts/destiny-account';
import { RollText } from 'app/community/ItemCard';
import { D2ManifestDefinitions } from 'app/destiny2/d2-definitions';
import BungieImage from 'app/dim-ui/BungieImage';
import ShowPageLoading from 'app/dim-ui/ShowPageLoading';
import { t } from 'app/i18next-t';
import ItemIcon from 'app/inventory/ItemIcon';
import { DimItem, PluggableInventoryItemDefinition } from 'app/inventory/item-types';
import {
  allItemsSelector,
  currentStoreSelector,
  unlockedPlugSetItemsSelector,
} from 'app/inventory/selectors';
import { useLoadStores } from 'app/inventory/store/hooks';
import { editLoadout } from 'app/loadout-drawer/loadout-events';
import { convertToLoadoutItem, newLoadout } from 'app/loadout-drawer/loadout-utils';
import { Loadout } from 'app/loadout/loadout-types';
import { useD2Definitions } from 'app/manifest/selectors';
import { PostState } from 'app/post/source';
import { usePageTitle } from 'app/utils/hooks';
import { DestinyClass } from 'bungie-api-ts/destiny2';
import clsx from 'clsx';
import { useMemo, useState } from 'react';
import { useSelector } from 'react-redux';
import { useNavigate } from 'react-router';
import * as styles from './Finder.m.scss';
import {
  Armor,
  ArmorSlot,
  BuildMode,
  Picks,
  STAT_CAP,
  Slot,
  Weapon,
  WeaponSlot,
  activeSets,
  addStats,
  armorSlots,
  explain,
  makeBuild,
  statNames,
  subclassStats,
  weaponSlots,
} from './engine';
import { readPool, statHashes } from './facts';
import { loadoutModHashes, pickMods, statMod } from './mods';

type Skip = Partial<Record<Slot, string[]>>;
interface Result {
  picks: Picks;
  mode: BuildMode;
  /** What the build is made around */
  anchor?: number;
  chaos: boolean;
}

const slotNames: Record<Slot, string> = {
  kinetic: 'Kinetic slot',
  energy: 'Energy slot',
  power: 'Power slot',
  helmet: 'Helmet',
  arms: 'Arms',
  chest: 'Chest',
  legs: 'Legs',
  classItem: 'Class item',
  subclass: 'Subclass',
};
const isWeaponSlot = (s: Slot): s is WeaponSlot => (weaponSlots as readonly string[]).includes(s);

const idIn = (picks: Picks, slot: Slot) =>
  slot === 'subclass'
    ? picks.subclass?.subclass.id
    : isWeaponSlot(slot)
      ? picks.weapons[slot]?.id
      : picks.armor[slot]?.id;

/** Just the slots that should not change. */
function keep(picks: Picks, slots: Iterable<Slot>): Picks {
  const out: Picks = { weapons: {}, armor: {} };
  for (const s of slots) {
    if (s === 'subclass') {
      out.subclass = picks.subclass;
    } else if (isWeaponSlot(s)) {
      if (picks.weapons[s]) {
        out.weapons[s] = picks.weapons[s];
      }
    } else if (picks.armor[s]) {
      out.armor[s] = picks.armor[s];
    }
  }
  return out;
}
const allSlots: Slot[] = [...weaponSlots, ...armorSlots, 'subclass'];

const anchorId = ({ picks, anchor }: Result) =>
  [...Object.values(picks.weapons), ...Object.values(picks.armor)].find((x) => x.hash === anchor)
    ?.id;
const countFor = (pool: ReturnType<typeof readPool>, slot: Slot) =>
  slot === 'subclass'
    ? pool.subclasses.length
    : isWeaponSlot(slot)
      ? pool.weapons.filter((w) => w.slot === slot).length
      : pool.armor.filter((a) => a.slot === slot).length;

/** Pick one thing you own and get a full build around it, from your own gear. */
export default function FinderPage({ account }: { account: DestinyAccount }) {
  usePageTitle('Build Finder');
  const loaded = useLoadStores(account);
  const defs = useD2Definitions();
  const store = useSelector(currentStoreSelector);
  if (!loaded || !defs || !store) {
    return <ShowPageLoading message={t('Loading.Profile')} />;
  }
  // Start over when you switch characters
  return <Finder key={store.id} defs={defs} storeId={store.id} classType={store.classType} />;
}

function Finder({
  defs,
  storeId,
  classType,
}: {
  defs: D2ManifestDefinitions;
  storeId: string;
  classType: DestinyClass;
}) {
  const allItems = useSelector(allItemsSelector);
  const unlocked = useSelector(unlockedPlugSetItemsSelector(storeId));
  const pool = useMemo(
    () => readPool(defs, allItems, storeId, classType, unlocked),
    [defs, allItems, storeId, classType, unlocked],
  );
  const itemById = useMemo(() => new Map(allItems.map((i) => [i.id, i])), [allItems]);

  const [mode, setMode] = useState<BuildMode>('PvP');
  const [chaos, setChaos] = useState(false);
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState<'exotics' | 'weapons'>('exotics');
  const [result, setResult] = useState<Result>();
  const [locks, setLocks] = useState<ReadonlySet<Slot>>(new Set());
  const [skip, setSkip] = useState<Skip>({});

  // One entry per item, newest copies don't matter here
  const choices = useMemo(() => {
    const things: (Weapon | Armor)[] = [...pool.weapons, ...pool.armor.filter((a) => a.exotic)];
    return [...new Map(things.map((x) => [x.hash, x])).values()].sort((a, b) =>
      a.name.localeCompare(b.name),
    );
  }, [pool]);
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = choices.filter((c) => {
    const about = `${c.name} ${'type' in c ? `${c.type} ${c.element}` : slotNames[c.slot]}`;
    return words.length
      ? words.every((w) => about.toLowerCase().includes(w))
      : kind === 'exotics'
        ? c.exotic
        : !c.exotic;
  });

  const start = (anchor: number | undefined, isChaos: boolean, random?: () => number) => {
    setLocks(new Set());
    setSkip({});
    setResult({
      picks: makeBuild(pool, { mode, anchor, chaos: isChaos, random }),
      mode,
      anchor,
      chaos: isChaos,
    });
  };
  const randomBuild = () => {
    const anchor = choices.length
      ? choices[Math.floor(Math.random() * choices.length)].hash
      : undefined;
    start(chaos ? undefined : anchor, chaos, Math.random);
  };
  const changeMode = (m: BuildMode) => {
    setMode(m);
    if (result && !result.chaos) {
      setSkip({});
      setResult({
        ...result,
        mode: m,
        picks: makeBuild(pool, {
          mode: m,
          anchor: result.anchor,
          locked: keep(result.picks, locks),
        }),
      });
    }
  };
  /** Change one slot and leave the rest alone */
  const reroll = (slot: Slot) => {
    if (!result) {
      return;
    }
    const id = idIn(result.picks, slot);
    const total = countFor(pool, slot);
    // Another copy of the same gun doesn't feel like a re-roll, so skip them all
    const now = [...pool.weapons, ...pool.armor].find((x) => x.id === id);
    const copies =
      now && ('ammo' in now || now.exotic)
        ? [...pool.weapons, ...pool.armor].filter((x) => x.hash === now.hash).map((x) => x.id)
        : id
          ? [id]
          : [];
    let seen = [...(skip[slot] ?? []), ...copies];
    if (seen.length >= total) {
      seen = copies; // been through them all, go round again
    }
    const nextSkip = { ...skip, [slot]: seen };
    setSkip(nextSkip);
    setResult({
      ...result,
      picks: makeBuild(pool, {
        mode: result.mode,
        chaos: result.chaos,
        random: result.chaos ? Math.random : undefined,
        locked: keep(
          result.picks,
          allSlots.filter((s) => s !== slot),
        ),
        skip: nextSkip,
      }),
    });
  };
  const rerollRest = () => {
    if (!result) {
      return;
    }
    const nextSkip: Skip = {};
    for (const s of allSlots) {
      const id = idIn(result.picks, s);
      if (!locks.has(s) && id && id !== anchorId(result)) {
        nextSkip[s] = [...(skip[s] ?? []), id];
      }
    }
    setSkip(nextSkip);
    setResult({
      ...result,
      picks: makeBuild(pool, {
        mode: result.mode,
        anchor: result.anchor,
        chaos: result.chaos,
        random: Math.random,
        locked: keep(result.picks, locks),
        skip: nextSkip,
      }),
    });
  };
  const toggleLock = (slot: Slot) => {
    const next = new Set(locks);
    if (!next.delete(slot)) {
      next.add(slot);
    }
    setLocks(next);
  };

  return (
    <div className={clsx('dim-page', styles.page)}>
      <h1>Build Finder</h1>
      <p>Pick something you own and get a full build around it, made from your own gear.</p>
      <div className={styles.controls}>
        <span className={styles.row} role="group" aria-label="Activity">
          {(['PvP', 'PvE'] as const).map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={mode === m}
              className={clsx('dim-button', { selected: mode === m })}
              onClick={() => changeMode(m)}
            >
              {m}
            </button>
          ))}
        </span>
        <button
          type="button"
          className={clsx('dim-button', styles.primary, styles.big)}
          data-sound="roll"
          onClick={randomBuild}
        >
          Random build
        </button>
        <label className={styles.check}>
          <input type="checkbox" checked={chaos} onChange={(e) => setChaos(e.target.checked)} />
          Chaos: pick everything at random
        </label>
      </div>
      {result && (
        <BuildView
          key={result.anchor}
          defs={defs}
          result={result}
          itemById={itemById}
          allItems={allItems}
          unlocked={unlocked}
          locks={locks}
          onLock={toggleLock}
          onReroll={reroll}
          onRerollRest={rerollRest}
          storeId={storeId}
          classType={classType}
        />
      )}
      <section>
        <h2>Build around</h2>
        <div className={styles.filters}>
          <input
            type="search"
            aria-label="Search your gear"
            placeholder="Search a gun, exotic, type or element"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {(['exotics', 'weapons'] as const).map((k) => (
            <button
              key={k}
              type="button"
              aria-pressed={!words.length && kind === k}
              className={clsx('dim-button', { selected: !words.length && kind === k })}
              onClick={() => {
                setKind(k);
                setQuery('');
              }}
            >
              {k === 'exotics' ? 'Exotics' : 'Legendary weapons'}
            </button>
          ))}
        </div>
        <div className={styles.grid}>
          {shown.map((c) => {
            const item = itemById.get(c.id);
            return (
              item && (
                <button
                  key={c.hash}
                  type="button"
                  title={c.name}
                  className={clsx(styles.choice, result?.anchor === c.hash && styles.chosen)}
                  onClick={() => {
                    start(c.hash, false);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                >
                  <span className="item">
                    <ItemIcon alt="" item={item} />
                  </span>
                  <span>{c.name}</span>
                </button>
              )
            );
          })}
        </div>
        {!shown.length && <p>You don&apos;t own anything that matches.</p>}
      </section>
    </div>
  );
}

function BuildView({
  defs,
  result,
  itemById,
  allItems,
  unlocked,
  locks,
  onLock,
  onReroll,
  onRerollRest,
  storeId,
  classType,
}: {
  defs: D2ManifestDefinitions;
  result: Result;
  itemById: Map<string, DimItem>;
  allItems: DimItem[];
  unlocked: Set<number>;
  locks: ReadonlySet<Slot>;
  onLock: (slot: Slot) => void;
  onReroll: (slot: Slot) => void;
  onRerollRest: () => void;
  storeId: string;
  classType: DestinyClass;
}) {
  const { picks, mode, anchor, chaos } = result;
  const mods = useMemo(
    () => pickMods(defs, picks, allItems, mode, unlocked),
    [defs, picks, allItems, mode, unlocked],
  );
  const navigate = useNavigate();
  const why = explain(picks, anchor);
  const sets = activeSets(picks.armor);
  const lead = [...Object.values(picks.weapons), ...Object.values(picks.armor)].find(
    (x) => x.hash === anchor,
  );
  const exotic = Object.values(picks.armor).find((a) => a.exotic);
  const name = chaos ? 'Chaos build' : `${lead?.name ?? exotic?.name ?? 'Random'} build`;

  let stats = Object.values(picks.armor).reduce(
    (sum, a) => addStats(sum, a.stats),
    subclassStats(picks.subclass),
  );
  const modCounts = new Map<PluggableInventoryItemDefinition, number>();
  for (const m of mods) {
    const gain = statMod(m.displayProperties.name);
    if (gain) {
      stats = addStats(stats, gain);
    }
    modCounts.set(m, (modCounts.get(m) ?? 0) + 1);
  }

  const made = (): Loadout => {
    const items = Object.values({ ...picks.weapons, ...picks.armor }).flatMap((x) => {
      const item = itemById.get(x.id);
      return item ? [convertToLoadoutItem(item, true)] : [];
    });
    const sub = picks.subclass && itemById.get(picks.subclass.subclass.id);
    if (sub) {
      items.push({
        ...convertToLoadoutItem(sub, true),
        socketOverrides: Object.fromEntries(
          Object.entries(picks.subclass!.plugs).map(([i, p]) => [i, p.hash]),
        ),
      });
    }
    return {
      ...newLoadout(name, items, classType),
      parameters: { mods: loadoutModHashes(mods), exoticArmorHash: exotic?.hash },
    };
  };
  const save = () =>
    editLoadout({ ...made(), notes: why.join('\n') }, storeId, { fromExternal: true });
  const postThis = () =>
    navigate('../builds/new', { state: { post: made(), mode } satisfies PostState });

  const actions = (slot: Slot, thing: string) => (
    <span className={styles.actions}>
      <button
        type="button"
        aria-pressed={locks.has(slot)}
        aria-label={`${locks.has(slot) ? 'Unlock' : 'Lock'} ${thing}`}
        className={clsx(styles.linkButton, locks.has(slot) && styles.on)}
        onClick={() => onLock(slot)}
      >
        {locks.has(slot) ? 'Locked' : 'Lock'}
      </button>
      <button
        type="button"
        disabled={locks.has(slot)}
        aria-label={`Re-roll ${thing}`}
        className={styles.linkButton}
        onClick={() => onReroll(slot)}
      >
        Re-roll
      </button>
    </span>
  );
  const card = (slot: WeaponSlot | ArmorSlot) => {
    const x = isWeaponSlot(slot) ? picks.weapons[slot] : picks.armor[slot];
    const item = x && itemById.get(x.id);
    if (!item) {
      return (
        <div key={slot} className={styles.item}>
          <p className={styles.empty}>
            {slotNames[slot]}: nothing you own fits here with the rest.
          </p>
        </div>
      );
    }
    return (
      <div key={slot} className={clsx(styles.item, x.hash === anchor && styles.lead)}>
        <div className={styles.itemMain}>
          <span className={clsx('item', styles.icon)}>
            <ItemIcon alt="" item={item} />
          </span>
          <span className={styles.itemText}>
            <b className={clsx(x.exotic && styles.exotic)}>{x.name}</b>
            <span className={styles.dim}>
              {item.typeName}
              {'set' in x && x.set && `, ${x.set.name}`}
            </span>
            {'perks' in x ? (
              <span className={styles.dim}>{x.perks.join(', ')}</span>
            ) : (
              <RollText
                roll={{
                  stats: Object.fromEntries(
                    statNames
                      .filter((s) => x.stats[s] >= 10)
                      .map((s) => [statHashes[s], x.stats[s]]),
                  ),
                }}
              />
            )}
          </span>
        </div>
        {actions(slot, x.name)}
      </div>
    );
  };

  return (
    <div className={styles.result}>
      <div className={styles.titleRow}>
        <h2 className={styles.name}>
          {name} <span className={styles.dim}>{mode}</span>
        </h2>
        <span className={styles.row}>
          <button type="button" className="dim-button" onClick={onRerollRest}>
            Re-roll everything not locked
          </button>
          <button type="button" className={clsx('dim-button', styles.primary)} onClick={save}>
            Save as loadout
          </button>
          <button type="button" className="dim-button" onClick={postThis}>
            Post this
          </button>
        </span>
      </div>
      <div className={styles.why}>
        <h3>{chaos ? 'What you got' : 'Why this works'}</h3>
        <ul>
          {why.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      </div>
      <dl className={styles.stats}>
        {statNames.map((s) => {
          const def = defs.Stat.get(statHashes[s]).displayProperties;
          return (
            <div key={s}>
              <dt>
                {def.hasIcon && <BungieImage src={def.icon} height={18} width={18} alt="" />}
                {def.name}
              </dt>
              <dd>
                {Math.max(0, Math.min(stats[s], STAT_CAP))}
                {stats[s] > STAT_CAP && <span className={styles.dim}> (max)</span>}
              </dd>
            </div>
          );
        })}
      </dl>
      <section>
        <h3>Weapons</h3>
        <div className={styles.items}>{weaponSlots.map(card)}</div>
      </section>
      <section>
        <h3>Armor</h3>
        <div className={styles.items}>{armorSlots.map(card)}</div>
        {sets.map((s) => (
          <p key={`${s.set}${s.count}`}>
            <b>{s.name}</b> ({s.count} {s.set}): {s.text}
          </p>
        ))}
      </section>
      {picks.subclass && (
        <section>
          <div className={styles.titleRow}>
            <h3>{picks.subclass.subclass.name}</h3>
            {actions('subclass', picks.subclass.subclass.name)}
          </div>
          <div className={styles.plugs}>
            {Object.entries(picks.subclass.plugs).map(([i, p]) => (
              <PlugChip key={i} def={defs.InventoryItem.get(p.hash)} text={p.text} />
            ))}
          </div>
        </section>
      )}
      <section>
        <h3>Mods</h3>
        {mods.length ? (
          <div className={styles.plugs}>
            {[...modCounts].map(([m, n]) => (
              <PlugChip key={m.hash} def={m} count={n} />
            ))}
          </div>
        ) : (
          <p>No mods fit the energy on this armor.</p>
        )}
      </section>
    </div>
  );
}

function PlugChip({
  def,
  text,
  count = 1,
}: {
  def: { displayProperties: { name: string; icon: string; hasIcon: boolean; description: string } };
  text?: string;
  count?: number;
}) {
  const d = def.displayProperties;
  return (
    <span className={styles.plug} title={text ?? d.description}>
      {d.hasIcon && <BungieImage src={d.icon} height={36} width={36} alt="" />}
      {d.name}
      {count > 1 && ` x${count}`}
    </span>
  );
}
