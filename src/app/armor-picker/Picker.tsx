/* eslint css-modules/no-unused-class: off -- the armor picker files share one stylesheet */
import { AssumeArmorMasterwork } from '@destinyitemmanager/dim-api-types';
import BungieImage from 'app/dim-ui/BungieImage';
import ConnectedInventoryItem from 'app/inventory/ConnectedInventoryItem';
import ItemPopupTrigger from 'app/inventory/ItemPopupTrigger';
import { DimItem, PluggableInventoryItemDefinition } from 'app/inventory/item-types';
import { allItemsSelector } from 'app/inventory/selectors';
import { DimStore } from 'app/inventory/store-types';
import { filterItems } from 'app/loadout-builder/item-filter';
import { ProcessArmorSet } from 'app/loadout-builder/process-worker/types';
import { useProcess } from 'app/loadout-builder/process/useProcess';
import {
  ArmorEnergyRules,
  ArmorStatHashes,
  DesiredStatRange,
  LOCKED_EXOTIC_ANY_EXOTIC,
  LOCKED_EXOTIC_NO_EXOTIC,
  loDefaultArmorEnergyRules,
} from 'app/loadout-builder/types';
import { applyLoadout } from 'app/loadout-drawer/loadout-apply';
import { editLoadout } from 'app/loadout-drawer/loadout-events';
import {
  calculateAssumedMasterworkStats,
  convertToLoadoutItem,
  newLoadout,
  newLoadoutFromEquipped,
} from 'app/loadout-drawer/loadout-utils';
import { isLoadoutBuilderItem } from 'app/loadout/loadout-item-utils';
import { Loadout } from 'app/loadout/loadout-types';
import { ModMap } from 'app/loadout/mod-assignment-utils';
import { getTotalModStatChanges } from 'app/loadout/stats';
import { useD2Definitions } from 'app/manifest/selectors';
import { useThunkDispatch } from 'app/store/thunk-dispatch';
import { emptyArray } from 'app/utils/empty';
import { isClassCompatible } from 'app/utils/item-utils';
import { useLocalSetting } from 'app/utils/local-setting';
import { warnLog } from 'app/utils/log';
import { getArmor3TuningSocket } from 'app/utils/socket-utils';
import clsx from 'clsx';
import { BucketHashes, PlugCategoryHashes, StatHashes } from 'data/d2/generated-enums';
import { stubTrue } from 'es-toolkit/compat';
import { useMemo, useState } from 'react';
import { useSelector } from 'react-redux';
import * as styles from './ArmorPage.m.scss';
import {
  PickerSettings,
  STAT_CAP,
  addUp,
  countUp,
  defaultSettings,
  setCounts,
  statPriority,
} from './picker';

const PAGE = 8;

/** Same order as the character screen in the game */
const gameOrder: ArmorStatHashes[] = [
  StatHashes.Weapons,
  StatHashes.Health,
  StatHashes.Class,
  StatHashes.Grenade,
  StatHashes.Super,
  StatHashes.Melee,
];

/** Fills a stat mod slot so the search leaves it alone. Costs nothing and gives nothing. */
const blockedSlot = {
  hash: 0,
  investmentStats: [],
  plug: { plugCategoryHash: PlugCategoryHashes.EnhancementsV2General },
} as unknown as PluggableInventoryItemDefinition;

/** The same item with its tuning slot hidden, so the search won't use it. */
const withoutTuning = (item: DimItem): DimItem => {
  const slot = getArmor3TuningSocket(item);
  return slot && item.sockets
    ? {
        ...item,
        sockets: {
          ...item.sockets,
          allSockets: item.sockets.allSockets.filter((s) => s !== slot),
        },
      }
    : item;
};

export default function Picker({ store }: { store: DimStore }) {
  const defs = useD2Definitions()!;
  const dispatch = useThunkDispatch();
  const allItems = useSelector(allItemsSelector);
  const { classType } = store;
  const [saved, setSaved] = useLocalSetting<Partial<PickerSettings>>(
    'bm-armor-picker',
    defaultSettings,
  );
  const settings = useMemo(() => ({ ...defaultSettings, ...saved }), [saved]);
  const change = (c: Partial<PickerSettings>) => setSaved({ ...settings, ...c });
  const [exotic, setExotic] = useState<number>(LOCKED_EXOTIC_ANY_EXOTIC);
  const [show, setShow] = useState(PAGE);
  const { targets, sets, maxMods, masterwork, vault, tuning, fragments } = settings;

  const armor = useMemo(
    () =>
      allItems.filter(
        (i) =>
          isClassCompatible(i.classType, classType) &&
          isLoadoutBuilderItem(i) &&
          (vault || i.owner !== 'vault'),
      ),
    [allItems, classType, vault],
  );
  const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name);
  const exotics = useMemo(
    () =>
      [...new Map(armor.filter((i) => i.isExotic).map((i) => [i.hash, i])).values()].sort(byName),
    [armor],
  );
  const setBonuses = useMemo(() => {
    const found = new Map<number, { hash: number; name: string; slots: Set<number> }>();
    for (const i of armor) {
      if (i.setBonus) {
        const { hash, displayProperties } = i.setBonus;
        const s = found.get(hash) ?? { hash, name: displayProperties.name, slots: new Set() };
        s.slots.add(i.bucket.hash);
        found.set(hash, s);
      }
    }
    return [...found.values()].filter((s) => s.slots.size > 1).sort(byName);
  }, [armor]);

  const rules = useMemo<ArmorEnergyRules>(
    () => ({
      ...loDefaultArmorEnergyRules,
      assumeArmorMasterwork: masterwork ? AssumeArmorMasterwork.All : AssumeArmorMasterwork.None,
    }),
    [masterwork],
  );
  const modMap = useMemo<ModMap>(
    () => ({
      allMods: [],
      bucketSpecificMods: {},
      generalMods: new Array<PluggableInventoryItemDefinition>(5 - maxMods).fill(blockedSlot),
      activityMods: [],
      artificeMods: [],
      tuningMods: [],
    }),
    [maxMods],
  );
  // Only ask for sets this class owns pieces of, since the choices are kept between characters
  const wantedSets = useMemo(
    () => setCounts(sets.filter((s) => setBonuses.some((b) => b.hash === s.hash))),
    [sets, setBonuses],
  );
  const filtered = useMemo(
    () =>
      filterItems({
        defs,
        items: tuning ? armor : armor.map(withoutTuning),
        pinnedItems: {},
        excludedItems: {},
        lockedModMap: modMap,
        unassignedMods: [],
        lockedExoticHash: exotic,
        armorEnergyRules: rules,
        searchFilter: stubTrue,
        setBonuses: wantedSets,
      })[0],
    [defs, armor, tuning, modMap, exotic, rules, wantedSets],
  );

  const equippedLoadout = useMemo(() => newLoadoutFromEquipped('', store), [store]);
  const subclass = useMemo(() => {
    const item = store.items.find((i) => i.equipped && i.bucket.hash === BucketHashes.Subclass);
    const loadoutItem = equippedLoadout.items.find((i) => i.id === item?.id);
    return item && loadoutItem ? { item, loadoutItem } : undefined;
  }, [store, equippedLoadout]);
  const extra = useMemo(
    () => getTotalModStatChanges(defs, [], fragments ? subclass : undefined, classType, true),
    [defs, fragments, subclass, classType],
  );
  const ranges = useMemo<DesiredStatRange[]>(
    () =>
      statPriority(gameOrder, targets).map((statHash) => ({
        statHash,
        minStat: targets[statHash] ?? 0,
        maxStat: STAT_CAP,
      })),
    [targets],
  );

  const { result, processing } = useProcess({
    selectedStore: store,
    filteredItems: filtered,
    lockedModMap: modMap,
    setBonuses: wantedSets,
    perks: emptyArray(),
    modStatChanges: extra,
    armorEnergyRules: rules,
    desiredStatRanges: ranges,
    anyExotic: exotic === LOCKED_EXOTIC_ANY_EXOTIC,
    autoStatMods: true,
    strictUpgrades: false,
  });

  const found = result?.sets ?? [];
  const items = useMemo(() => new Map(armor.map((i) => [i.id, i])), [armor]);
  const setTarget = (hash: number, value: number) => {
    setShow(PAGE);
    change({ targets: { ...targets, [hash]: value } });
  };
  const setSet = (index: number, value: string) => {
    const [hash, count] = value.split(':').map(Number);
    const next = [0, 1].map((i) => sets[i] ?? { hash: 0, count: 2 });
    next[index] = { hash, count: count || 2 };
    change({ sets: next[0].count === 4 ? [next[0]] : next });
  };
  const setValue = (i: number) => {
    const s = sets[i];
    return s && wantedSets[s.hash] ? `${s.hash}:${s.count}` : '';
  };

  return (
    <>
      <div className={styles.options}>
        <label>
          <span>Exotic</span>
          <select value={exotic} onChange={(e) => setExotic(Number(e.target.value))}>
            <option value={LOCKED_EXOTIC_ANY_EXOTIC}>Any exotic</option>
            <option value={LOCKED_EXOTIC_NO_EXOTIC}>No exotic</option>
            {exotics.map((i) => (
              <option key={i.hash} value={i.hash}>
                {i.name}
              </option>
            ))}
          </select>
        </label>
        {[0, 1].map(
          (i) =>
            (i === 0 || (setValue(0) && sets[0]?.count === 2)) && (
              <label key={i}>
                <span>{i === 0 ? 'Set bonus' : 'Second set bonus'}</span>
                <select value={setValue(i)} onChange={(e) => setSet(i, e.target.value)}>
                  <option value="">None</option>
                  {setBonuses.flatMap((b) =>
                    (i === 0 && b.slots.size > 3 ? [2, 4] : [2]).map((n) => (
                      <option key={`${b.hash}:${n}`} value={`${b.hash}:${n}`}>
                        {n} {b.name}
                      </option>
                    )),
                  )}
                </select>
              </label>
            ),
        )}
        <label>
          <span>Stat mods</span>
          <select value={maxMods} onChange={(e) => change({ maxMods: Number(e.target.value) })}>
            {[5, 4, 3, 2, 1, 0].map((n) => (
              <option key={n} value={n}>
                {n ? `Up to ${n}` : 'None'}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className={styles.checks}>
        {(
          [
            ['masterwork', 'Count everything as masterworked'],
            ['tuning', 'Use tuning mods'],
            ['vault', 'Include my vault'],
            ['fragments', 'Count the fragments I have on'],
          ] as const
        ).map(([key, label]) => (
          <label key={key}>
            <input
              type="checkbox"
              checked={settings[key]}
              onChange={(e) => change({ [key]: e.target.checked })}
            />
            {label}
          </label>
        ))}
      </div>

      <p className={styles.dim}>
        Drag a bar to the least you want. The shaded part is what you can still reach, and the
        yellow line is what you have on now.
      </p>
      <div className={styles.stats}>
        {gameOrder.map((h) => (
          <StatRow
            key={h}
            name={defs.Stat.get(h).displayProperties.name}
            icon={defs.Stat.get(h).displayProperties.icon}
            now={store.stats[h]?.value ?? 0}
            target={targets[h] ?? 0}
            max={found.length ? result?.statRangesFiltered?.[h]?.maxStat : undefined}
            onChange={(v) => setTarget(h, v)}
          />
        ))}
        <div className={styles.row}>
          <button type="button" className="dim-button" onClick={() => change({ targets: {} })}>
            Clear targets
          </button>
          <span className={styles.dim} role="status">
            {processing
              ? 'Checking sets…'
              : result
                ? `Checked ${result.combos.toLocaleString()} sets in ${(result.processTime / 1000).toFixed(1)}s`
                : ''}
          </span>
        </div>
      </div>

      {result && !processing && !found.length && (
        <p className={styles.notice}>
          No set you own reaches all of that. Lower a target, or change the exotic or set bonus.
        </p>
      )}
      <div className={clsx(styles.results, processing && styles.stale)}>
        {found.slice(0, show).map((s) => (
          <SetCard
            key={s.armor.join() + s.statMods.join()}
            set={s}
            items={items}
            rules={result!.armorEnergyRules}
            extra={result!.modStatChanges}
            onUse={(how, armorItems) => {
              const loadout: Loadout = {
                ...newLoadout(
                  'Armor Picker set',
                  armorItems.map((i) => convertToLoadoutItem(i, true)),
                  classType,
                ),
                parameters: { mods: s.statMods },
              };
              if (how === 'equip') {
                dispatch(applyLoadout(store, loadout, { allowUndo: true }));
              } else {
                editLoadout(loadout, store.id);
              }
            }}
          />
        ))}
      </div>
      {found.length > show && (
        <button type="button" className="dim-button" onClick={() => setShow(show + PAGE)}>
          Show more
        </button>
      )}
    </>
  );
}

function StatRow({
  name,
  icon,
  now,
  target,
  max,
  onChange,
}: {
  name: string;
  icon: string;
  now: number;
  target: number;
  /** Highest value still possible, or undefined when we don't know yet */
  max: number | undefined;
  onChange: (value: number) => void;
}) {
  // While dragging, only the label moves. The search starts on release.
  const [drag, setDrag] = useState<number>();
  const value = drag ?? target;
  const commit = () => {
    if (drag !== undefined) {
      onChange(max === undefined ? drag : Math.min(drag, Math.max(max, 0)));
      setDrag(undefined);
    }
  };
  const pct = (n: number) => `${(Math.min(n, STAT_CAP) / STAT_CAP) * 100}%`;
  return (
    <div className={styles.stat}>
      <span className={styles.statName}>
        <BungieImage src={icon} height={22} width={22} alt="" />
        {name}
      </span>
      <div className={styles.bar}>
        <span className={styles.reach} style={{ width: pct(max ?? 0) }} />
        <span className={styles.fill} style={{ width: pct(value) }} />
        <span className={styles.now} style={{ left: pct(now) }} title={`You have ${now} now`} />
        <input
          type="range"
          aria-label={`${name} target`}
          aria-valuetext={`${value}, up to ${max ?? 'unknown'}`}
          min={0}
          max={STAT_CAP}
          step={5}
          value={value}
          onChange={(e) => setDrag(Number(e.target.value))}
          onPointerUp={commit}
          onKeyUp={commit}
          onBlur={commit}
        />
      </div>
      <b className={styles.target}>{value}</b>
      <button
        type="button"
        className={styles.linkButton}
        disabled={max === undefined}
        aria-label={`Set ${name} to the most possible`}
        onClick={() => max !== undefined && onChange(max)}
      >
        max {max ?? '…'}
      </button>
    </div>
  );
}

function SetCard({
  set,
  items,
  rules,
  extra,
  onUse,
}: {
  set: ProcessArmorSet;
  items: Map<string, DimItem>;
  rules: ArmorEnergyRules;
  extra: { [stat: number]: { value: number } };
  onUse: (how: 'equip' | 'save', items: DimItem[]) => void;
}) {
  const defs = useD2Definitions()!;
  const armor = set.armor.map((id) => items.get(id)).filter((i) => i !== undefined);
  if (armor.length !== 5) {
    return null; // the inventory changed since the search ran
  }
  // Balanced Tuning only raises the three lowest stats of the piece it is in,
  // so take tuning from the search's own armor numbers and add the rest here.
  const plain = armor.map((i) => calculateAssumedMasterworkStats(i, rules));
  const statMods = set.statMods.map((h) => defs.InventoryItem.get(h));
  const isTuning = (d: (typeof statMods)[number]) =>
    d.plug?.plugCategoryHash === PlugCategoryHashes.CoreGearSystemsArmorTieringPlugsTuningMods;
  const modStats = statMods
    .filter((d) => !isTuning(d))
    .map((d) => Object.fromEntries(d.investmentStats.map((s) => [s.statTypeHash, s.value])));
  const extraValues = Object.fromEntries(Object.entries(extra).map(([h, s]) => [h, s.value]));
  const hasTuning = statMods.some(isTuning);
  const sums = addUp(gameOrder, hasTuning ? [set.armorStats] : plain, modStats, extraValues);
  if (gameOrder.some((h, i) => Math.min(STAT_CAP, Math.max(0, set.stats[h])) !== sums.stats[i])) {
    warnLog('armor picker', 'totals disagree', set.stats, sums.stats);
  }
  const wrongMw = armor.filter((i) => (i.energy?.energyCapacity ?? 0) < 10).length;

  return (
    <article className={styles.card}>
      <div className={styles.cardStats}>
        {gameOrder.map((h, i) => (
          <span key={h} title={defs.Stat.get(h).displayProperties.name}>
            <BungieImage
              src={defs.Stat.get(h).displayProperties.icon}
              height={18}
              width={18}
              alt={defs.Stat.get(h).displayProperties.name}
            />
            {sums.stats[i]}
          </span>
        ))}
        <span className={styles.dim}>Total {sums.total}</span>
        {sums.waste > 0 && <span className={styles.warn}>{sums.waste} wasted past 200</span>}
      </div>
      <div className={styles.icons}>
        {armor.map((i) => (
          <ItemPopupTrigger item={i} key={i.id}>
            {(ref, onClick) => <ConnectedInventoryItem item={i} ref={ref} onClick={onClick} />}
          </ItemPopupTrigger>
        ))}
      </div>
      <p className={styles.dim}>
        {statMods.length
          ? `Mods: ${countUp(statMods.map((d) => d.displayProperties.name))
              .map((m) => (m.count > 1 ? `${m.name} x${m.count}` : m.name))
              .join(', ')}`
          : 'No stat mods needed'}
        {wrongMw > 0 && `. ${wrongMw} ${wrongMw === 1 ? 'piece needs' : 'pieces need'} upgrading`}
      </p>
      <div className={styles.row}>
        <button type="button" className="dim-button" onClick={() => onUse('equip', armor)}>
          Equip
        </button>
        <button type="button" className="dim-button" onClick={() => onUse('save', armor)}>
          Save as loadout
        </button>
      </div>
    </article>
  );
}
