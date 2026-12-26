import { getFile } from 'app/sign-in/lite-defs';
import type { Exotic } from './pool';

/** Every exotic. Fails when the file isn't there, like for a minute after an update. */
export const loadExotics = () => getFile<{ list: Exotic[] }>('exotics').then((f) => f.list);

export const slotNames: Record<string, string> = {
  kinetic: 'Kinetic slot',
  energy: 'Energy slot',
  power: 'Power slot',
};
export const classNames = ['Titan', 'Hunter', 'Warlock'];
export const elementColors: Record<string, string> = {
  Kinetic: '#c4ccd3',
  Solar: '#f0631e',
  Arc: '#79d4ea',
  Void: '#a578d6',
  Stasis: '#4f86ee',
  Strand: '#36cf66',
};
/** The colors people know the classes by */
const classColors = ['#d0463b', '#3f8fc4', '#e0b43c'];

export const colorOf = (x: Exotic) =>
  x.kind === 'weapon' ? elementColors[x.element ?? 'Kinetic'] : classColors[x.cls ?? 0];

/** "Solar Hand Cannon" or "Hunter Helmet" */
export const about = (x: Exotic) =>
  x.kind === 'weapon'
    ? `${x.element} ${x.type}`
    : x.cls === undefined || x.type.startsWith(classNames[x.cls])
      ? x.type
      : `${classNames[x.cls]} ${x.type}`;
