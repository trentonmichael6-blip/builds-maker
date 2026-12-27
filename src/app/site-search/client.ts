import { communityOnline } from 'app/community/client';
import { loadGuns } from 'app/guns/gun-data';
import { getFile } from 'app/sign-in/lite-defs';
import { plain } from './fuzzy';

export interface Hit {
  /** Where it goes */
  to: string;
  title: string;
  about: string;
  name: string;
  more: string;
  icon?: string;
}
export interface Everything {
  builds: Hit[];
  people: Hit[];
  exotics: Hit[];
  guns: Hit[];
  /** Parts that didn't load */
  missing: string[];
}

interface Found {
  builds: { id: string; title: string; version: string; kind: string; by: string; words: string }[];
  people: { id: string; name: string; creator: boolean; builds: number }[];
}
interface ExoticRow {
  name: string;
  hashes: number[];
  kind: string;
  type: string;
  icon: string;
}

/** Bungie names end in a number nobody searches for. */
const short = (name: string) => name.replace(/#\d{1,4}$/, '');

async function community(): Promise<Found> {
  const r = await fetch(`${$BUILDS_API_URL}/search`);
  if (!r.ok) {
    throw new Error(`Search answered ${r.status}`);
  }
  return (await r.json()) as Found;
}

let everything: { at: number; list: Promise<Everything> } | undefined;

/** The lists to search in. Matching happens in the browser, so what people type stays there. */
export function loadEverything() {
  // Builds from a few minutes ago are fine
  if (!everything || Date.now() - everything.at > 5 * 60_000) {
    const list = load();
    everything = { at: Date.now(), list };
    list.then(
      (e) => e.missing.length && (everything = undefined),
      () => (everything = undefined),
    );
  }
  return everything.list;
}

async function load(): Promise<Everything> {
  const missing: string[] = [];
  const or = <T>(what: string, p: Promise<T>, instead: T) =>
    p.catch(() => {
      missing.push(what);
      return instead;
    });
  const [found, guns, exotics] = await Promise.all([
    or(
      'builds and creators',
      communityOnline ? community() : Promise.resolve({ builds: [], people: [] }),
      { builds: [], people: [] },
    ),
    or('guns', loadGuns(), []),
    or('exotics', getFile<{ list: ExoticRow[] }>('exotics'), { list: [] }),
  ]);
  const page = new Map(guns.map((g) => [g.hash, g.slug]));
  const isExotic = new Set(exotics.list.map((x) => x.name));
  return {
    missing,
    builds: found.builds.map((b) => ({
      to: `/builds/${b.id}`,
      title: `${b.title} ${b.version}`,
      about: `${b.kind}, by ${short(b.by)}`,
      name: plain(b.title),
      more: plain(`${b.words} ${short(b.by)} ${b.kind}`),
    })),
    people: found.people.map((p) => ({
      to: `/creators/${p.id}`,
      title: short(p.name),
      about: `${p.creator ? 'Creator, ' : ''}${p.builds} ${p.builds === 1 ? 'build' : 'builds'}`,
      name: plain(short(p.name)),
      more: '',
    })),
    exotics: exotics.list.map((x) => {
      const slug = x.hashes.map((h) => page.get(h)).find(Boolean);
      return {
        // Armor has no page of its own, so it opens the builds that use it
        to: slug ? `/guns/${slug}` : `/builds?q=${encodeURIComponent(x.name)}`,
        title: x.name,
        about: slug
          ? `Exotic ${x.type.toLowerCase()}`
          : `Exotic ${x.type.toLowerCase()}, builds with it`,
        name: plain(x.name),
        more: plain(`exotic ${x.type}`),
        icon: x.icon,
      };
    }),
    guns: guns
      .filter((g) => !isExotic.has(g.name))
      .map((g) => ({
        to: `/guns/${g.slug}`,
        title: g.name,
        about: `${g.element} ${g.type.toLowerCase()}`,
        name: plain(g.name),
        more: plain(`${g.element} ${g.type}`),
        icon: g.icon,
      })),
  };
}
