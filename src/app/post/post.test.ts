import { Armor, Picks, Plug, Weapon, noStats } from 'app/build-finder/engine';
import { Build } from 'app/community/types';
import { autofill, guessMode, guessTags, noteSteps } from './autofill';
import { blankForm, editField, hasOwnWords, problemsIn } from './form';
import { newer, nextVersion, sameBuild, sameGear, splitVersion, versionAfter } from './version';

const gun = (o: Partial<Weapon>): Weapon => ({
  id: '1',
  hash: 1,
  name: 'Gun',
  text: '',
  slot: 'kinetic',
  exotic: false,
  element: 'kinetic',
  ammo: 'primary',
  type: 'pulse rifle',
  perks: [],
  power: 0,
  tier: 0,
  ...o,
});
const plug = (hash: number, name: string, text: string, role?: Plug['role']): Plug => ({
  hash,
  name,
  text,
  role,
});
const chest: Armor = {
  id: '9',
  hash: 9,
  name: 'Gwisin Vest',
  text: 'Casting your Super makes you invisible.',
  slot: 'chest',
  exotic: true,
  stats: noStats(),
};
const picks: Picks = {
  weapons: {
    kinetic: gun({ name: 'Bygones' }),
    energy: gun({ name: "Felwinter's Lie", slot: 'energy', ammo: 'special', type: 'shotgun' }),
    power: gun({ name: 'Cynosure', slot: 'power', ammo: 'heavy', type: 'rocket launcher' }),
  },
  armor: { chest },
  subclass: {
    subclass: { id: 's', hash: 5, name: 'Gunslinger', element: 'solar', sockets: [] },
    plugs: {
      0: plug(10, 'Golden Gun', 'A super.', 'super'),
      1: plug(11, "Marksman's Dodge", 'Dodging makes you Radiant.', 'classAbility'),
      2: plug(12, 'Healing Grenade', 'Grants cure.', 'grenade'),
      3: plug(13, 'Ember of Torches', 'Powered melee makes you radiant.'),
    },
  },
};
const own =
  'DB-P31 #PvP Dodge behind cover for Radiant. Peek with Bygones. #BadJuju Heal and rotate.';

test('versions come out of loadout names', () => {
  expect(splitVersion('Daybreak 4.1')).toEqual({ title: 'Daybreak', version: '4.1' });
  expect(splitVersion('High Noon P-001 v2.1')).toEqual({
    title: 'High Noon P-001',
    version: '2.1',
  });
  expect(splitVersion('Loadout 2')).toEqual({ title: 'Loadout 2' });
  expect(splitVersion('Daybreak 3.2 Radar')).toEqual({ title: 'Daybreak 3.2 Radar' });
  expect(splitVersion('4.1')).toEqual({ title: '4.1' });
  expect(splitVersion('')).toEqual({ title: '' });
});

test('the next version goes up by one step', () => {
  expect(nextVersion('4.1')).toBe('4.2');
  expect(nextVersion('4.9')).toBe('4.10');
  expect(nextVersion('2')).toBe('2.1');
  expect(nextVersion('beta')).toBe('1.1');
  expect(newer('4.10', '4.9')).toBe(true);
  expect(newer('4.1', '4.1.0')).toBe(false);
  expect(versionAfter('4.1', '4.2')).toBe('4.2');
  expect(versionAfter('4.1', '3.0')).toBe('4.2');
});

test('finds the newest post of the same build', () => {
  const posts = [
    { title: 'Daybreak', version: '4.1', classType: 1 },
    { title: 'daybreak', version: '4.10', classType: 1 },
    { title: 'Daybreak', version: '9.0', classType: 2 },
  ] as Build[];
  expect(sameBuild('Daybreak!', 1, posts)?.version).toBe('4.10');
  expect(sameBuild('Sunline', 1, posts)).toBeUndefined();
  expect(sameBuild('', 1, posts)).toBeUndefined();
});

test('your own notes come first', () => {
  expect(noteSteps(own)).toEqual([
    'Dodge behind cover for Radiant.',
    'Peek with Bygones.',
    'Heal and rotate.',
  ]);
  const f = autofill(picks, { name: 'Daybreak 3.1', notes: own, classType: 1 });
  expect(f).toMatchObject({ title: 'Daybreak', version: '3.1', mode: 'PvP' });
  expect(f.howTo).toBe(
    '1. Dodge behind cover for Radiant.\n2. Peek with Bygones.\n3. Heal and rotate.',
  );
  expect(f.summary).toBe("Solar Hunter PvP build with Bygones, Felwinter's Lie and Gwisin Vest.");
});

test('without notes it only says what the gear is', () => {
  const f = autofill(picks, { name: '', notes: '', classType: 1 });
  expect(f.howTo).toBe(
    [
      '1. Use Bygones at mid range.',
      "2. Swap to Felwinter's Lie up close.",
      "3. Your abilities are Healing Grenade and Marksman's Dodge.",
      '4. Golden Gun is your Super and Cynosure is your heavy.',
    ].join('\n'),
  );
  expect(f.mode).toBe('Any');
  expect(Object.values(f).join(' ')).not.toMatch(/\b(?:best|great|strong|meta|good)\b/i);
  const bare = autofill({ weapons: {}, armor: {} }, { name: '', notes: '', classType: 3 });
  expect(bare).toMatchObject({ summary: 'Build.', howTo: '', tags: '', why: '' });
});

test('tags are facts, six at most, and pass the server rules', () => {
  const tags = guessTags(picks, own);
  expect(tags).toEqual(['Solar', 'Pulse Rifle', 'Gwisin Vest', 'Radiant', 'Bad Juju']);
  expect(guessTags(picks, '#One #Two #Three #Four #Five')).toHaveLength(6);
  for (const t of tags) {
    expect(t).toMatch(/^[\w' -]{1,24}$/);
  }
});

test('activity comes from hashtags, then the name, then perks', () => {
  const none: Picks = { weapons: {}, armor: {} };
  expect(guessMode('Raid night', '#PvP', none)).toBe('PvP');
  expect(guessMode('Raid night', '', none)).toBe('Raid');
  expect(guessMode('Thing', '', none)).toBe('Any');
  expect(
    guessMode('Thing', '', {
      weapons: { kinetic: gun({ perks: ['Opening Shot', 'Slideshot'] }) },
      armor: {},
    }),
  ).toBe('PvP');
});

test('filled-in how to play has to be read or changed first', () => {
  const form = {
    ...blankForm,
    title: 'A',
    summary: 'B',
    howTo: '1. Use it.',
    auto: ['title', 'summary', 'howTo'] as (typeof blankForm)['auto'],
  };
  expect(problemsIn(form).confirmed).toMatch(/tick/);
  expect(hasOwnWords(form)).toBe(false);
  expect(Object.values(problemsIn({ ...form, confirmed: true })).filter(Boolean)).toEqual([]);
  const edited = editField(form, 'howTo', 'Mine');
  expect(Object.values(problemsIn(edited)).filter(Boolean)).toEqual([]);
  expect(hasOwnWords(edited)).toBe(true);
  expect(problemsIn(editField(form, 'howTo', ' ')).howTo).toBeTruthy();
});

test('knows when gear is the same in another order', () => {
  const gear = (o: object = {}) => ({
    loadout: {
      equipped: [{ hash: 1, socketOverrides: { 1: 5, 2: 6 } }, { hash: 2 }],
      mods: [3, 4],
    },
    details: { 1: { perks: [5, 6] }, 2: { stats: { 7: 30, 8: 10 } } },
    ...o,
  });
  const mixed = gear({
    loadout: {
      equipped: [{ hash: 2 }, { hash: 1, socketOverrides: { 2: 6, 1: 5 } }],
      mods: [4, 3],
    },
    details: { 2: { stats: { 8: 10, 7: 30 } }, 1: { perks: [5, 6] } },
  });
  expect(sameGear(gear(), mixed)).toBe(true);
  expect(sameGear(gear(), gear({ details: { 1: { perks: [5, 9] } } }))).toBe(false);
  expect(sameGear(gear(), gear({ loadout: { equipped: [{ hash: 1 }], mods: [] } }))).toBe(false);
});
