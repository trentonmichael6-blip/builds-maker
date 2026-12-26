import { Build } from 'app/community/types';

/** "Daybreak 4.2" is the build Daybreak, version 4.2. A plain "Loadout 2" is just a name. */
export function splitVersion(name: string): { title: string; version?: string } {
  const clean = name.replace(/\s+/g, ' ').trim();
  const m = /[\s_-](?:v(\d+(?:\.\d+){0,2})|(\d+(?:\.\d+){1,2}))$/i.exec(clean);
  const version = m?.[1] ?? m?.[2];
  const title = clean.slice(0, m?.index).replace(/[\s_-]+$/, '');
  return title && version && version.length <= 10 ? { title, version } : { title: clean };
}

const parts = (v: string) => (v.match(/\d+/g) ?? []).map(Number);

/** Is version a newer than b? */
export function newer(a: string, b: string) {
  const [x, y] = [parts(a), parts(b)];
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] ?? 0) - (y[i] ?? 0);
    if (d) {
      return d > 0;
    }
  }
  return false;
}

/** 4.1 becomes 4.2, and 1.0.3 becomes 1.0.4. */
export function nextVersion(v: string) {
  const n = parts(v);
  if (!n.length) {
    return '1.1';
  }
  if (n.length === 1) {
    n.push(0);
  }
  n[n.length - 1]++;
  return n.join('.').slice(0, 10);
}

const plain = (s: string) =>
  splitVersion(s)
    .title.toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, '');

/** The newest build already posted under this name. */
export function sameBuild<T extends { title: string; version: string; classType: number }>(
  title: string,
  classType: number,
  posted: T[],
) {
  const name = plain(title);
  return posted
    .filter((b) => name && plain(b.title) === name && b.classType === classType)
    .reduce<T | undefined>(
      (top, b) => (!top || newer(b.version, top.version) ? b : top),
      undefined,
    );
}

/** What to call the next one: what the loadout says if that is newer, or one step up. */
export const versionAfter = (posted: string, mine: string) =>
  newer(mine, posted) ? mine : nextVersion(posted);

/** The same gear and rolls, whatever order they were saved in? */
export function sameGear(
  a: Pick<Build, 'loadout' | 'details'>,
  b: Pick<Build, 'loadout' | 'details'>,
) {
  const flat = ({ loadout, details }: typeof a) =>
    JSON.stringify([
      loadout.equipped
        .map((i) => [
          i.hash,
          Object.entries(i.socketOverrides ?? {}).sort(),
          details?.[i.hash]?.perks ?? [],
          Object.entries(details?.[i.hash]?.stats ?? {}).sort(),
        ])
        .sort((x, y) => Number(x[0]) - Number(y[0])),
      loadout.mods.toSorted((x, y) => x - y),
    ]);
  return flat(a) === flat(b);
}
