import { copyScore, rankCopy, rankText } from './compare';
import { Gun, Picks } from './gun-data';

const pvp: Picks = {
  n: 4,
  pairs: [
    ['Slideshot', 'Opening Shot', 3],
    ['Lone Wolf', 'Opening Shot', 1],
  ],
  perks: { Slideshot: 3, 'Opening Shot': 4, 'Lone Wolf': 1 },
};

test('finds the best listed pair a copy can use, enhanced or not', () => {
  expect(rankCopy(['Lone Wolf', 'Slideshot', 'Enhanced Opening Shot'], pvp)).toEqual({ pair: 0 });
  expect(rankCopy(['Lone Wolf', 'Opening Shot'], pvp)).toEqual({ pair: 1 });
});

test('falls back to the most recommended single perk', () => {
  expect(rankCopy(['Rampage', 'Opening Shot'], pvp)).toEqual({ perk: 'Opening Shot' });
  expect(rankCopy(['Rampage'], pvp)).toEqual({ perk: undefined });
  expect(rankCopy(['Rampage'], undefined)).toEqual({});
});

test('sorts copies and explains them', () => {
  const gun = { pvp } as Gun;
  const s = (o: string[]) => copyScore(o, gun);
  expect(s(['Slideshot', 'Opening Shot'])).toBeGreaterThan(s(['Lone Wolf', 'Opening Shot']));
  expect(s(['Lone Wolf', 'Opening Shot'])).toBeGreaterThan(s(['Opening Shot']));
  expect(rankText('PvP', { pair: 0 }, pvp)).toBe('PvP: the top pair, Slideshot and Opening Shot');
});
