import { D2ManifestDefinitions } from 'app/destiny2/d2-definitions';
import { WishlistEntry } from 'app/wishlist-tab/wishlist';
import {
  DestinyActivity,
  DestinyProfileResponse,
  DestinyVendorsResponse,
} from 'bungie-api-ts/destiny2';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const RESET_HOUR = 17; // UTC, all year

// DestinyActivityModeType values
const PVP = 5;
const RAID = 4;
const DUNGEON = 82;
const NIGHTFALL = 46;
const TRIALS = 84;
/** Activity type "Iron Banner" */
const IRON_BANNER_TYPE = 2371050408;

export function nextDailyReset(now: number) {
  const d = new Date(now);
  const today = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), RESET_HOUR);
  return today > now ? today : today + DAY;
}

/** The next reset that falls on a UTC weekday. Sunday is 0. */
function nextResetOn(weekday: number, now: number) {
  let at = nextDailyReset(now);
  while (new Date(at).getUTCDay() !== weekday) {
    at += DAY;
  }
  return at;
}
export const nextWeeklyReset = (now: number) => nextResetOn(2, now);

/** Xûr and Trials run from Friday's reset to Tuesday's reset. */
export function weekend(now: number) {
  const starts = nextResetOn(5, now);
  const ends = nextWeeklyReset(now);
  return ends < starts ? { open: true, changes: ends } : { open: false, changes: starts };
}

/** Xûr's shelves are vendors of their own with other names */
export const vendorName = (name: string | undefined) =>
  name && /^Strange Gear|^More Strange/.test(name) ? 'Xûr' : name;

export type Status = 'on' | 'off' | 'unknown';

/**
 * Whether something is on. The calendar alone never says "on": the live data has
 * to agree. `live` is undefined while that data is missing.
 */
export function weekendStatus(open: boolean, live: boolean | undefined): Status {
  if (!open) {
    return 'off';
  }
  return live ? 'on' : 'unknown';
}

export type Kind = 'Raids' | 'Dungeons' | 'Nightfall' | 'Crucible' | 'Other';

export interface LiveActivity {
  /** The name without its difficulty */
  name: string;
  kind: Kind;
  hash: number;
  /** Bungie marks this one as a focus in the Portal */
  focused: boolean;
  /** There is still a weekly challenge on it */
  challenge: boolean;
  /** Difficulty names */
  versions: string[];
  /** Actual weapons and armor on the reward list right now */
  gear: number[];
  /** Everything else on the reward list */
  rewards: number[];
  modifiers: number[];
  /** Which map or strike it is, for nightfalls */
  detail?: string;
  icon?: string;
}

type Defs = Pick<
  D2ManifestDefinitions,
  'Activity' | 'ActivityModifier' | 'Destination' | 'InventoryItem'
>;

function kindOf(modes: readonly number[]): Kind {
  if (modes.includes(RAID)) {
    return 'Raids';
  }
  if (modes.includes(DUNGEON)) {
    return 'Dungeons';
  }
  if (modes.includes(NIGHTFALL)) {
    return 'Nightfall';
  }
  return modes.includes(PVP) ? 'Crucible' : 'Other';
}

const pushNew = <T>(list: T[], add: T[]) => {
  for (const a of add) {
    if (!list.includes(a)) {
      list.push(a);
    }
  }
};

/**
 * Fold every difficulty of an activity into one entry. Challenges are looked for on
 * all characters, since Bungie drops them from a character that finished them.
 */
export function liveActivities(
  defs: Defs,
  mine: readonly DestinyActivity[],
  everyone: readonly DestinyActivity[],
): LiveActivity[] {
  const challenged = new Set(
    everyone
      .filter((a) => a.challenges?.some((c) => c.objective.visible))
      .map((a) => a.activityHash),
  );
  const byName = new Map<string, LiveActivity>();
  for (const a of mine) {
    const def = defs.Activity.getOptional(a.activityHash);
    if (!def || !a.isVisible || (!a.canLead && !a.canJoin)) {
      continue;
    }
    let name = def.originalDisplayProperties?.name || def.displayProperties.name;
    const place = defs.Destination.getOptional(def.destinationHash)?.displayProperties.name;
    // "Quickplay" exists once per playlist, and only the playlist tells them apart
    if (name.startsWith('Quickplay') && place) {
      name = `${place} Quickplay`;
    }
    const kind = kindOf(def.activityModeTypes ?? []);
    const key = `${kind}|${name}`;
    let entry = byName.get(key);
    if (!entry) {
      entry = {
        name,
        kind,
        hash: a.activityHash,
        focused: false,
        challenge: false,
        versions: [],
        gear: [],
        rewards: [],
        modifiers: [],
        detail: kind === 'Nightfall' ? def.displayProperties.description : undefined,
        icon: def.displayProperties.hasIcon ? def.displayProperties.icon : undefined,
      };
      byName.set(key, entry);
    }
    entry.focused ||= Boolean(a.isFocusedActivity);
    entry.challenge ||= challenged.has(a.activityHash);
    const version = def.selectionScreenDisplayProperties?.name;
    if (version && version !== name) {
      pushNew(entry.versions, [version]);
    }
    for (const { rewardItems } of a.visibleRewards ?? []) {
      for (const { itemQuantity } of rewardItems) {
        const item = defs.InventoryItem.getOptional(itemQuantity.itemHash);
        if (item?.displayProperties.name) {
          pushNew(item.itemType === 2 || item.itemType === 3 ? entry.gear : entry.rewards, [
            item.hash,
          ]);
        }
      }
    }
    pushNew(
      entry.modifiers,
      (a.modifierHashes ?? []).filter((m) => {
        const mod = defs.ActivityModifier.getOptional(m);
        return Boolean(mod?.displayInActivitySelection && mod.displayProperties.name);
      }),
    );
  }
  return [...byName.values()];
}

/** Is Trials or Iron Banner on the list of things you can launch? */
export function eventLive(defs: Defs, activities: readonly DestinyActivity[], event: string) {
  return activities.some((a) => {
    const def = defs.Activity.getOptional(a.activityHash);
    return Boolean(
      a.isVisible &&
      (event === 'trials'
        ? def?.activityModeTypes?.includes(TRIALS)
        : def?.activityTypeHash === IRON_BANNER_TYPE),
    );
  });
}

export function characterActivities(profile: DestinyProfileResponse | undefined, storeId: string) {
  const all = profile?.characterActivities?.data;
  return {
    mine: all?.[storeId]?.availableActivities,
    everyone: Object.values(all ?? {}).flatMap((c) => c.availableActivities ?? []),
  };
}

export interface Offer {
  hash: number;
  vendorHash: number;
  /** The person to go talk to. Many shelves are their own nameless vendor. */
  seller: string;
  focusing: boolean;
  /** Something other than money or space stops you */
  locked: boolean;
  /** Always for sale, like the exotic kiosk */
  permanent: boolean;
}

// Being broke, having a full inventory or owning one already doesn't mean it isn't on sale
const PERSONAL = 1 | 2 | 128;

/** Everything vendors sell or can focus today, straight from the sale lists. */
export function vendorOffers(
  defs: Pick<D2ManifestDefinitions, 'InventoryItem' | 'Vendor'>,
  sales: DestinyVendorsResponse['sales']['data'] | undefined,
  focusing: Record<string, number>,
  now = Date.now(),
): Offer[] {
  if (!sales) {
    return [];
  }
  const xurIsHere = weekend(now).open;
  const parents = new Map<number, number>();
  for (const [vendor, { saleItems }] of Object.entries(sales)) {
    for (const s of Object.values(saleItems)) {
      const preview = defs.InventoryItem.getOptional(s.itemHash)?.preview?.previewVendorHash;
      if (preview && preview !== Number(vendor) && !parents.has(preview)) {
        parents.set(preview, Number(vendor));
      }
    }
  }
  const root = (vendor: number) => {
    const seen = new Set<number>();
    while (parents.has(vendor) && !seen.has(vendor)) {
      seen.add(vendor);
      vendor = parents.get(vendor)!;
    }
    return vendor;
  };
  return Object.entries(sales).flatMap(([key, { saleItems }]) => {
    const vendorHash = Number(key);
    const top = root(vendorHash);
    const seller = vendorName(defs.Vendor.getOptional(top)?.displayProperties?.name);
    const permanent = [vendorHash, top].some((v) =>
      /EXOTIC_ARCHIVE|SEASONS/.test(defs.Vendor.getOptional(v)?.vendorIdentifier ?? ''),
    );
    return Object.values(saleItems).flatMap((s): Offer[] => {
      const output = focusing[s.itemHash];
      const type = defs.InventoryItem.getOptional(s.itemHash)?.itemType;
      // Bungie keeps sending Xûr's old stock after he leaves
      if (!seller || (seller === 'Xûr' && !xurIsHere) || (!output && type !== 2 && type !== 3)) {
        return [];
      }
      return [
        {
          hash: output ?? s.itemHash,
          vendorHash,
          seller,
          focusing: Boolean(output),
          locked: (s.saleStatus & ~PERSONAL) !== 0,
          permanent,
        },
      ];
    });
  });
}

export interface FarmAction {
  entry: WishlistEntry;
  /** What to do, starting with a verb */
  text: string;
  note?: string;
}

/**
 * Wishlist items with a real reason to go get them today, best reason first. An item
 * with nothing special going on is left out.
 */
export function farmToday({
  wanted,
  offers,
  activities,
  itemName,
  planTitle,
  rollOnSale,
  events,
}: {
  wanted: readonly WishlistEntry[];
  offers: readonly Offer[];
  activities: readonly LiveActivity[];
  itemName: (hash: number) => string;
  /** The usual way to get an item, like "Play the Vault of Glass raid" */
  planTitle: (hash: number) => string;
  /** Does the copy on sale have the wanted roll? undefined when Bungie didn't send its perks. */
  rollOnSale: (entry: WishlistEntry, offer: Offer) => boolean | undefined;
  events: { trials: boolean; ironBanner: boolean };
}): FarmAction[] {
  const actions: (FarmAction & { rank: number })[] = [];
  for (const entry of wanted) {
    const mine = offers.filter((o) => o.hash === entry.hash && !o.locked);
    const sales = mine
      .filter((o) => !o.focusing)
      .map((offer) => ({ offer, match: rollOnSale(entry, offer) }));
    const sale = sales.find((s) => s.match) ?? sales.find((s) => s.match === undefined);
    if (sale) {
      actions.push({
        entry,
        rank: sale.match ? 0 : 1,
        text: `Buy it from ${sale.offer.seller}`,
        note: sale.match ? 'It has the roll you want.' : 'Check the roll before you buy.',
      });
      continue;
    }
    const name = itemName(entry.hash);
    // The same gun is often reissued under a new hash, so match by name
    const drop = activities.find((a) => a.gear.some((h) => itemName(h) === name));
    if (drop) {
      actions.push({
        entry,
        rank: 2,
        text: `Play ${drop.name}`,
        note: 'It is on the reward list right now.',
      });
      continue;
    }
    const title = planTitle(entry.hash);
    const featured = activities.find(
      (a) => a.challenge && a.name.length > 4 && title.includes(a.name),
    );
    if (featured) {
      actions.push({
        entry,
        rank: 3,
        text: title,
        note: 'It has a weekly challenge up, so it pays more this week.',
      });
      continue;
    }
    if (
      (title.includes('Trials') && events.trials) ||
      (title.includes('Iron Banner') && events.ironBanner)
    ) {
      actions.push({ entry, rank: 3, text: title, note: 'It is open right now.' });
      continue;
    }
    const focus = mine.find((o) => o.focusing);
    if (focus) {
      actions.push({
        entry,
        rank: 4,
        text: `Focus it at ${focus.seller}`,
        note: 'You need the engrams or currency for it.',
      });
    }
  }
  return actions
    .sort((a, b) => a.rank - b.rank)
    .map(({ entry, text, note }) => ({ entry, text, note }));
}

export interface ArmorStats {
  /** Base stats by stat hash */
  stats: { [statHash: string]: number };
}

const total = (a: ArmorStats) => Object.values(a.stats).reduce((x, y) => x + y, 0);
const topStat = (a: ArmorStats) =>
  Object.entries(a.stats).reduce((best, s) => (s[1] > best[1] ? s : best), ['', -1])[0];

/**
 * Is a vendor's armor better than what you own in that slot? It has to beat every piece
 * you own with the same main stat, and not be far behind your best piece overall.
 */
export function armorIsUpgrade(sold: ArmorStats, owned: readonly ArmorStats[]) {
  const t = total(sold);
  if (!t) {
    return false;
  }
  const main = topStat(sold);
  return (
    owned.every((o) => topStat(o) !== main || total(o) < t) &&
    t >= 0.9 * Math.max(0, ...owned.map(total))
  );
}

/** Close to the next rank: at least 80% there. */
export const nearRankUp = (p: { progressToNextLevel: number; nextLevelAt: number }) =>
  p.nextLevelAt > 0 &&
  p.progressToNextLevel < p.nextLevelAt &&
  p.progressToNextLevel / p.nextLevelAt >= 0.8;
