import { cardItems } from 'app/community/share-loadout';
import { Build } from 'app/community/types';
import { BucketHashes } from 'data/d2/generated-enums';
import { liteDefs, loadLite } from './lite-defs';
import { itemsIn } from './page-ready';

const gun = { name: 'Gun', type: 'Pulse Rifle', itemType: 3, tier: 5 };
const build = {
  loadout: { equipped: [{ hash: 17, socketOverrides: { 1: 40 } }, { hash: 33 }], mods: [50, 50] },
  details: { 17: { perks: [60] } },
} as unknown as Build;

test('lists every item a build shows once', () => {
  expect(itemsIn(build)).toEqual([17, 40, 33, 50, 60]);
});

describe('loadLite', () => {
  const asked: string[] = [];

  beforeEach(() => {
    asked.length = 0;
    Object.assign(globalThis, { $PUBLIC_PATH: '/' });
    globalThis.fetch = (async (url: string) => {
      const name = url.split('lite/')[1];
      asked.push(name);
      const body = {
        'index.json': { constants: {}, stats: { 1: { name: 'Weapons' } } },
        'cards/1.json': {
          17: { ...gun, bucket: BucketHashes.KineticWeapons, fg: '/front.png', mark: '/s.png' },
        },
      }[name];
      return { ok: Boolean(body), status: body ? 200 : 404, json: async () => body };
    }) as unknown as typeof fetch;
  });

  test('gets one small file for items that share it, and shows empty spots until then', async () => {
    expect(cardItems(liteDefs(), build)).toEqual([undefined, undefined, undefined, undefined]);
    await loadLite('cards', [17, 33]);
    expect(asked.sort()).toEqual(['cards/1.json', 'index.json']);
    // 33 isn't a weapon or an exotic, so it isn't in the file and isn't waited for
    expect(cardItems(liteDefs(), build).map((d) => d?.displayProperties.name)).toEqual(['Gun']);
    expect(liteDefs().Icon.get(17).secondaryBackground).toBe('/s.png');
    expect(liteDefs().Stat.get(1).displayProperties.name).toBe('Weapons');
  });

  test('fails when the files are missing, so the full database can take over', async () => {
    await expect(loadLite('items', [18])).rejects.toThrow('404');
    expect(liteDefs().isLoading?.(18)).toBe(true);
  });
});
