import { DimItem } from 'app/inventory/item-types';
import { DestinyCollectibleState } from 'bungie-api-ts/destiny2';
import { D2Vendor } from './d2-vendors';
import { forYou, isUseful, reasons, worth } from './for-you';

const sale = (name: string, more: object = {}, bucket: object = { inWeapons: true }) => ({
  item: { name, bucket } as DimItem,
  inReach: true,
  owned: false,
  collectibleState: DestinyCollectibleState.None,
  ...more,
});
const vendor = (...items: object[]) => ({ items }) as unknown as D2Vendor;
const no = () => false;
const missing = { collectibleState: DestinyCollectibleState.NotAcquired };

test('each thing counts once, for its best reason', () => {
  const v = vendor(sale('A', missing), sale('A', missing), sale('B', missing), sale('C'));
  const f = forYou(
    v,
    (i) => i.name === 'A',
    (i) => i.name === 'C',
  );
  expect(f).toEqual({ wanted: ['A'], rolls: ['C'], missing: ['B'] });
  expect(reasons(f)).toBe("On your wishlist: A. Good roll: C. You don't have: B.");
});

test('looks behind tiles, and a menu that leads back does not loop', () => {
  const menu = vendor(sale('Hidden', missing), { previewVendorHash: 1 });
  const v = vendor({ previewVendorHash: 1, inReach: true });
  expect(forYou(v, no, no, { 1: menu }).missing).toEqual(['Hidden']);
});

test('what you own, cannot buy or only wear as a color does not count', () => {
  const v = vendor(
    sale('Owned', { owned: true, ...missing }),
    sale('Locked', { inReach: false, ...missing }),
    sale('Shader', missing, {}),
    sale('Had it before'),
    sale('Legendary helmet', missing, { inArmor: true }),
  );
  expect(isUseful(forYou(v, no, no))).toBe(false);
});

test('the wishlist beats any number of missing guns', () => {
  const wanted = forYou(vendor(sale('A')), () => true, no);
  const many = forYou(vendor(...'BCDEFG'.split('').map((n) => sale(n, missing))), no, no);
  expect(worth(wanted)).toBeGreaterThan(worth(many));
  expect(reasons(many)).toBe("You don't have: B, C, D and 3 more.");
});
