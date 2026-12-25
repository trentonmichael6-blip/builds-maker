import { packRolls, unpackRolls } from './pack';
import { DimWishList, WishListRoll } from './types';

test('rolls survive being packed', () => {
  const rolls: WishListRoll[] = [
    {
      itemHash: 4294967295,
      recommendedPerks: new Set([3525010810, 2]),
      isExpertMode: true,
      isUndesirable: false,
      notes: 'PvP',
      title: undefined,
      description: undefined,
      sourceWishListIndex: 0,
    },
    {
      itemHash: DimWishList.WildcardItemId,
      recommendedPerks: new Set(),
      isExpertMode: false,
      isUndesirable: true,
      notes: 'PvP',
      title: 'List',
      description: undefined,
      sourceWishListIndex: undefined,
    },
  ];
  const packed = packRolls(rolls);
  expect(packed.texts).toEqual(['', 'PvP', 'List']);
  expect(unpackRolls(packed)).toEqual(rolls);
});
