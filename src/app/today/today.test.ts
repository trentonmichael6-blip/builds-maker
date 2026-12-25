import { D2ManifestDefinitions } from 'app/destiny2/d2-definitions';
import { DestinyActivity, DestinyVendorsResponse } from 'bungie-api-ts/destiny2';
import {
  LiveActivity,
  Offer,
  armorIsUpgrade,
  eventLive,
  farmToday,
  liveActivities,
  nearRankUp,
  nextDailyReset,
  nextWeeklyReset,
  vendorOffers,
  weekend,
  weekendStatus,
} from './today';

const iso = (n: number) => new Date(n).toISOString();
const at = (s: string) => Date.parse(s);
const table = (rows: Record<number, unknown>) => ({ getOptional: (h: number) => rows[h] });

describe('resets', () => {
  test('daily is 17:00 UTC, and rolls over at the reset itself', () => {
    expect(iso(nextDailyReset(at('2026-12-25T16:59:59Z')))).toBe('2026-12-25T17:00:00.000Z');
    expect(iso(nextDailyReset(at('2026-12-25T17:00:00Z')))).toBe('2026-12-26T17:00:00.000Z');
    expect(iso(nextDailyReset(at('2026-12-31T20:00:00Z')))).toBe('2027-01-01T17:00:00.000Z');
  });
  test('weekly is Tuesday', () => {
    expect(iso(nextWeeklyReset(at('2026-12-25T10:00:00Z')))).toBe('2026-12-29T17:00:00.000Z');
    expect(iso(nextWeeklyReset(at('2026-12-29T17:00:00Z')))).toBe('2027-01-05T17:00:00.000Z');
  });
  test('the weekend runs Friday reset to Tuesday reset', () => {
    expect(weekend(at('2026-12-25T16:00:00Z'))).toEqual({
      open: false,
      changes: at('2026-12-25T17:00:00Z'),
    });
    expect(weekend(at('2026-12-25T18:00:00Z'))).toEqual({
      open: true,
      changes: at('2026-12-29T17:00:00Z'),
    });
    expect(weekend(at('2026-12-29T17:00:00Z')).open).toBe(false);
  });
  test('never claims something is on without live data', () => {
    expect(weekendStatus(true, undefined)).toBe('unknown');
    expect(weekendStatus(true, false)).toBe('unknown');
    expect(weekendStatus(true, true)).toBe('on');
    expect(weekendStatus(false, true)).toBe('off');
  });
});

const act = (
  name: string,
  version: string,
  modes: number[],
  extra: Record<string, unknown> = {},
) => ({
  displayProperties: { name: `${name}: ${version}`, description: 'The Glassway' },
  originalDisplayProperties: { name },
  selectionScreenDisplayProperties: { name: version },
  activityModeTypes: modes,
  destinationHash: 1,
  ...extra,
});
const defs = {
  Activity: table({
    1: act('Last Wish', 'Standard', [4]),
    2: act('Last Wish', 'Master', [4]),
    3: act('Nightfall', 'Expert', [46]),
    4: act('Quickplay: Master', 'Master', []),
    5: act('Trials of Osiris', 'Matchmade', [5, 84]),
    6: act('Control', 'Matchmade', [5], { activityTypeHash: 2371050408 }),
  }),
  Destination: table({ 1: { displayProperties: { name: 'Solo Ops' } } }),
  ActivityModifier: table({
    9: { displayInActivitySelection: true, displayProperties: { name: 'Void Surge' } },
    8: { displayInActivitySelection: false, displayProperties: { name: 'Hidden' } },
  }),
  InventoryItem: table({
    50: { hash: 50, itemType: 3, displayProperties: { name: 'Python' } },
    51: { hash: 51, itemType: 20, displayProperties: { name: 'Raid Gear' } },
    52: { hash: 52, itemType: 2, displayProperties: { name: 'Vest' } },
    60: { hash: 60, itemType: 0, preview: { previewVendorHash: 200 } },
    61: { hash: 61, itemType: 0, displayProperties: { name: 'Focus Vest' } },
  }),
  Vendor: table({
    100: { displayProperties: { name: 'Lord Shaxx' }, vendorIdentifier: 'SHAXX' },
    200: { displayProperties: { name: 'Legacy Gear' }, vendorIdentifier: 'SHAXX_LEGACY' },
    300: { displayProperties: { name: 'Lost Lights' }, vendorIdentifier: 'TOWER_EXOTIC_ARCHIVE' },
  }),
} as unknown as D2ManifestDefinitions;
const live = (activityHash: number, extra: Record<string, unknown> = {}) =>
  ({ activityHash, isVisible: true, canLead: true, ...extra }) as unknown as DestinyActivity;
const reward = (...hashes: number[]) => [
  { rewardItems: hashes.map((itemHash) => ({ itemQuantity: { itemHash } })) },
];

test('folds difficulties together and splits gear from other rewards', () => {
  const list = liveActivities(
    defs,
    [
      live(1, { visibleRewards: reward(51, 50), modifierHashes: [8, 9] }),
      live(2),
      live(3),
      live(4, { isFocusedActivity: true }),
      live(5, { isVisible: false }),
      live(999),
    ],
    // finished on this character, still up on another one
    [live(2, { challenges: [{ objective: { visible: true } }] })],
  );
  expect(list.map((a) => [a.kind, a.name])).toEqual([
    ['Raids', 'Last Wish'],
    ['Nightfall', 'Nightfall'],
    ['Other', 'Solo Ops Quickplay'],
  ]);
  expect(list[0]).toMatchObject({
    versions: ['Standard', 'Master'],
    challenge: true,
    gear: [50],
    rewards: [51],
    modifiers: [9],
  });
  expect(list[1]).toMatchObject({ detail: 'The Glassway', challenge: false });
  expect(list[2].focused).toBe(true);
});

test('events come from what can be launched', () => {
  expect(eventLive(defs, [live(5)], 'trials')).toBe(true);
  expect(eventLive(defs, [live(6)], 'trials')).toBe(false);
  expect(eventLive(defs, [live(6)], 'ironBanner')).toBe(true);
});

const sales = (o: Record<number, [number, number][]>) =>
  Object.fromEntries(
    Object.entries(o).map(([v, items]) => [
      v,
      {
        saleItems: Object.fromEntries(
          items.map(([itemHash, saleStatus], i) => [i, { itemHash, saleStatus }]),
        ),
      },
    ]),
  ) as unknown as DestinyVendorsResponse['sales']['data'];

test('reads vendor shelves, naming the person who owns them', () => {
  const offers = vendorOffers(
    defs,
    sales({
      100: [
        [60, 0],
        [50, 3],
      ],
      200: [[61, 0]],
      300: [[50, 8]],
    }),
    { 61: 52 },
  );
  expect(offers).toEqual([
    {
      hash: 50,
      vendorHash: 100,
      seller: 'Lord Shaxx',
      focusing: false,
      locked: false,
      permanent: false,
    },
    {
      hash: 52,
      vendorHash: 200,
      seller: 'Lord Shaxx',
      focusing: true,
      locked: false,
      permanent: false,
    },
    {
      hash: 50,
      vendorHash: 300,
      seller: 'Lost Lights',
      focusing: false,
      locked: true,
      permanent: true,
    },
  ]);
  expect(vendorOffers(defs, undefined, {})).toEqual([]);
});

describe('farmToday', () => {
  const offer = (hash: number, o: Partial<Offer> = {}): Offer => ({
    hash,
    vendorHash: 100,
    seller: 'Lord Shaxx',
    focusing: false,
    locked: false,
    permanent: false,
    ...o,
  });
  const activity = (o: Partial<LiveActivity>): LiveActivity => ({
    name: 'X',
    kind: 'Other',
    hash: 1,
    focused: false,
    challenge: false,
    versions: [],
    gear: [],
    rewards: [],
    modifiers: [],
    ...o,
  });
  const run = (o: Partial<Parameters<typeof farmToday>[0]>) =>
    farmToday({
      wanted: [1, 2, 3, 4, 5].map((hash) => ({ hash, added: 0 })),
      offers: [],
      activities: [],
      itemName: (h) => `Item ${h % 10}`,
      planTitle: () => 'Play Gambit',
      rollOnSale: () => undefined,
      events: { trials: false, ironBanner: false },
      ...o,
    });

  test('puts the surest thing first and leaves out ordinary days', () => {
    const list = run({
      offers: [offer(4, { focusing: true }), offer(3), offer(5, { locked: true })],
      activities: [
        activity({ name: 'The Insight Terminus', gear: [12] }),
        activity({ name: 'Last Wish', challenge: true }),
      ],
      planTitle: (h) => (h === 1 ? 'Play the Last Wish raid' : 'Play Gambit'),
      rollOnSale: () => true,
    });
    expect(list.map((a) => [a.entry.hash, a.text])).toEqual([
      [3, 'Buy it from Lord Shaxx'],
      [2, 'Play The Insight Terminus'],
      [1, 'Play the Last Wish raid'],
      [4, 'Focus it at Lord Shaxx'],
    ]);
  });
  test('ignores a copy on sale with the wrong roll, and says when it cannot tell', () => {
    expect(run({ offers: [offer(1)], rollOnSale: () => false })).toEqual([]);
    expect(run({ offers: [offer(1)] })[0].note).toMatch(/Check the roll/);
  });
  test('only sends you to Trials when it is open', () => {
    const planTitle = () => 'Play Trials of Osiris';
    expect(run({ planTitle })).toEqual([]);
    expect(run({ planTitle, events: { trials: true, ironBanner: false } })).toHaveLength(5);
  });
});

test('armor has to beat what you own with the same main stat', () => {
  const a = (x: number, y: number, z: number) => ({ stats: { 1: x, 2: y, 3: z } });
  expect(armorIsUpgrade(a(30, 25, 10), [a(30, 20, 10), a(10, 30, 25)])).toBe(true);
  expect(armorIsUpgrade(a(30, 20, 10), [a(30, 25, 10)])).toBe(false);
  expect(armorIsUpgrade(a(20, 5, 5), [a(10, 30, 25)])).toBe(false);
  expect(armorIsUpgrade({ stats: {} }, [])).toBe(false);
});

test('near a rank up means 80% there', () => {
  expect(nearRankUp({ progressToNextLevel: 40, nextLevelAt: 50 })).toBe(true);
  expect(nearRankUp({ progressToNextLevel: 39, nextLevelAt: 50 })).toBe(false);
  expect(nearRankUp({ progressToNextLevel: 0, nextLevelAt: 0 })).toBe(false);
});

test("Xûr's stock only counts while he is here", () => {
  const defs = {
    InventoryItem: { getOptional: () => ({ itemType: 3 }) },
    Vendor: {
      getOptional: () => ({ displayProperties: { name: 'Xûr' }, vendorIdentifier: 'XUR' }),
    },
  } as unknown as Parameters<typeof vendorOffers>[0];
  const sales = {
    1: { saleItems: { 0: { itemHash: 5, saleStatus: 0 } } },
  } as unknown as Parameters<typeof vendorOffers>[1];
  expect(vendorOffers(defs, sales, {}, Date.UTC(2026, 11, 25, 10))).toHaveLength(0);
  expect(vendorOffers(defs, sales, {}, Date.UTC(2026, 11, 26, 10))).toHaveLength(1);
});
