import {
  Armor,
  ArmorSlot,
  Plug,
  Pool,
  Stats,
  Subclass,
  Weapon,
  activeSets,
  armorSlots,
  explain,
  makeBuild,
  namesAbility,
  noStats,
  readText,
  shared,
  statValue,
  weaponSlots,
} from './engine';
import { statMod, wantedMods } from './mods';

let n = 0;
const gun = (o: Partial<Weapon>): Weapon => ({
  id: `w${++n}`,
  hash: n,
  name: `Gun ${n}`,
  text: '',
  slot: 'kinetic',
  exotic: false,
  element: 'kinetic',
  ammo: 'primary',
  type: 'hand cannon',
  perks: [],
  power: 1,
  tier: 1,
  ...o,
});
const piece = (slot: ArmorSlot, stats: Partial<Stats>, o: Partial<Armor> = {}): Armor => ({
  id: `a${++n}`,
  hash: n,
  name: `Piece ${n}`,
  text: '',
  slot,
  exotic: false,
  stats: { ...noStats(), ...stats },
  ...o,
});
const plug = (name: string, text = '', o: Partial<Plug> = {}): Plug => ({
  hash: ++n,
  name,
  text,
  ...o,
});
const sub = (element: string, superName: string, melee: Plug, aspects: Plug[]): Subclass => ({
  id: element,
  hash: ++n,
  name: element,
  element,
  sockets: [
    { index: 0, kind: 'super', options: [plug(superName)] },
    { index: 1, kind: 'melee', options: [plug('Punch'), melee] },
    { index: 2, kind: 'aspect', options: aspects },
    { index: 3, kind: 'aspect', options: aspects },
    ...[4, 5, 6].map((index) => ({
      index,
      kind: 'fragment' as const,
      options: ['a', 'b', 'c', 'd'].map((x) => plug(`${element} ${x}`)),
    })),
  ],
});

const aspects = (verb: string) => [
  plug('One', `Makes targets ${verb}`, { capacity: 2 }),
  plug('Two', `Defeating ${verb} targets heals you`, { capacity: 1 }),
  plug('Three', 'Nothing special', { capacity: 1 }),
];
const triumph = {
  hash: 99,
  name: 'Test Set',
  bonuses: [{ count: 2, name: 'Pair', text: 'Sliding is faster' }],
};
const pool: Pool = {
  weapons: [
    gun({ name: 'Primary A' }),
    gun({ name: 'Primary B', slot: 'energy', element: 'solar', type: 'scout rifle' }),
    gun({ name: 'Shotty', slot: 'energy', element: 'solar', type: 'shotgun', ammo: 'special' }),
    gun({ name: 'Snipe', ammo: 'special', type: 'sniper rifle' }),
    gun({ name: 'Exotic K', exotic: true, text: 'Defeating jolted targets' }),
    gun({ name: 'Exotic E', exotic: true, slot: 'energy', element: 'arc' }),
    gun({ name: 'Big', slot: 'power', ammo: 'heavy', type: 'machine gun', element: 'void' }),
    gun({ name: 'Exotic P', slot: 'power', ammo: 'heavy', type: 'sword', exotic: true }),
  ],
  armor: [
    ...armorSlots.flatMap((s) => [
      piece(s, { weapons: 30 }),
      piece(s, { melee: 30 }),
      piece(s, { weapons: 28 }, { set: triumph }),
    ]),
    piece('helmet', { health: 20 }, { name: 'Hawk', exotic: true, text: 'Improves Golden Gun.' }),
    piece('chest', { health: 20 }, { name: 'Flux', exotic: true, text: 'Arc Staff jolts more.' }),
  ],
  subclasses: [
    sub('solar', 'Golden Gun: Big Shot', plug('Hot Knife', 'Applies scorch'), aspects('scorched')),
    sub('arc', 'Arc Staff', plug('Zap', 'Jolts targets'), aspects('jolted')),
  ],
};
const byName = (name: string) => [...pool.weapons, ...pool.armor].find((x) => x.name === name)!;

test('reads keywords, weapon types and elements', () => {
  const r = readText('Scorched targets ignite. Your Solar shotguns reload.');
  expect([...r.keys]).toEqual(['Scorch', 'Ignition']);
  expect([...r.types]).toEqual(['shotgun']);
  expect([...r.elements]).toEqual(['solar']);
  // A list of every element is not a preference, and a launcher is not a grenade
  expect(readText('Arc, Solar and Void grenade launchers').elements.size).toBe(0);
  expect(readText('A grenade launcher').keys.size).toBe(0);
  expect(shared({ name: 'a', text: 'jolts' }, { name: 'b', text: 'jolted' })[0].key).toBe('Jolt');
});

test('spots an ability an exotic names', () => {
  expect(namesAbility('Modifies Golden Gun', plug('Golden Gun: Marksman'))).toBe(true);
  expect(namesAbility('Throwing Knife final blows', plug('Lightweight Knife'))).toBe(true);
  expect(namesAbility('Modifies Golden Gun', plug('Blade Barrage'))).toBe(false);
});

test.each(['PvP', 'PvE'] as const)('%s: every starting point gives a legal build', (mode) => {
  for (const x of [...pool.weapons, ...pool.armor.filter((a) => a.exotic)]) {
    const b = makeBuild(pool, { mode, anchor: x.hash });
    const guns = Object.values(b.weapons);
    const armor = Object.values(b.armor);
    expect(guns).toHaveLength(weaponSlots.length);
    expect(armor).toHaveLength(armorSlots.length);
    expect(guns.filter((w) => w.exotic).length).toBeLessThanOrEqual(1);
    expect(armor.filter((a) => a.exotic)).toHaveLength(1);
    expect([...guns, ...armor].map((i) => i.hash)).toContain(x.hash);
    expect(guns.some((w) => w.ammo === 'primary')).toBe(true);
    // Fragments never go past what the aspects allow
    const plugs = Object.entries(b.subclass!.plugs);
    const room = plugs.reduce((s, [, p]) => s + (p.capacity ?? 0), 0);
    expect(plugs.filter(([i]) => Number(i) > 3).length).toBeLessThanOrEqual(room);
    expect(new Set(plugs.map(([, p]) => p.hash)).size).toBe(plugs.length);
    const why = explain(b, x.hash);
    expect(why.length).toBeGreaterThan(0);
    expect(why.length).toBeLessThan(5);
  }
});

test('an exotic gets the subclass it needs', () => {
  const hawk = makeBuild(pool, { mode: 'PvE', anchor: byName('Hawk').hash });
  expect(hawk.subclass?.subclass.element).toBe('solar');
  expect(explain(hawk, byName('Hawk').hash)[0]).toContain('Golden Gun');
  const flux = makeBuild(pool, { mode: 'PvE', anchor: byName('Flux').hash });
  expect(flux.subclass?.subclass.element).toBe('arc');
  expect(Object.values(flux.subclass!.plugs).map((p) => p.name)).toContain('Zap');
});

test('mixes one primary with one special', () => {
  const b = makeBuild(pool, { mode: 'PvP', anchor: byName('Shotty').hash });
  expect(b.weapons.kinetic?.ammo).toBe('primary');
  expect(b.weapons.energy?.name).toBe('Shotty');
});

test('takes a set bonus over two points of stats', () => {
  const b = makeBuild(pool, { mode: 'PvP', anchor: byName('Hawk').hash });
  expect(activeSets(b.armor).map((s) => s.name)).toEqual(['Pair']);
});

test('re-rolling a slot changes it and nothing else', () => {
  const first = makeBuild(pool, { mode: 'PvP', anchor: byName('Hawk').hash });
  const { kinetic, ...weapons } = first.weapons;
  const next = makeBuild(pool, {
    mode: 'PvP',
    locked: { ...first, weapons },
    skip: { kinetic: [kinetic!.id] },
  });
  expect(next.weapons.kinetic?.id).not.toBe(kinetic!.id);
  expect({ ...next.weapons, kinetic }).toEqual(first.weapons);
  expect(next.armor).toEqual(first.armor);
  expect(next.subclass).toEqual(first.subclass);
});

test('chaos is still a loadout the game allows', () => {
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 200; i++) {
    const b = makeBuild(pool, { mode: 'PvP', chaos: true, random });
    expect(Object.values(b.weapons)).toHaveLength(3);
    expect(Object.values(b.armor)).toHaveLength(5);
    expect(Object.values(b.weapons).filter((w) => w.exotic).length).toBeLessThan(2);
    expect(Object.values(b.armor).filter((w) => w.exotic).length).toBeLessThan(2);
  }
});

test('stat points over the cap are worth nothing', () => {
  expect(statValue(200, 1)).toBe(statValue(260, 1));
  expect(statValue(150, 1)).toBeGreaterThan(statValue(100, 1));
});

test('stat mods and wanted mods', () => {
  expect(statMod('Weapons Mod')?.weapons).toBe(10);
  expect(statMod('Minor Class Mod')?.class).toBe(5);
  expect(statMod('Empty Mod Socket')).toBeUndefined();
  const b = makeBuild(pool, { mode: 'PvP', anchor: byName('Shotty').hash });
  const solar = { ...b, subclass: { subclass: pool.subclasses[0], plugs: {} } };
  expect(wantedMods(solar, 'PvP').helmet[1]).toEqual(['Harmonic Targeting', 'Solar Targeting']);
});

test('works with nothing at all', () => {
  const b = makeBuild({ weapons: [], armor: [], subclasses: [] }, { mode: 'PvP' });
  expect(b.weapons).toEqual({});
  expect(explain(b)).toEqual([]);
});
