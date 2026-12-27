/** Paid parts of the game, with the same names as server/src/beginner.js. */
export const expansions = {
  'witch-queen': 'The Witch Queen',
  lightfall: 'Lightfall',
  'final-shape': 'The Final Shape',
  'edge-of-fate': 'The Edge of Fate',
  renegades: 'Renegades',
  'other-pack': 'An older pack or a dungeon key',
} as const;
export type Expansion = keyof typeof expansions;
export const expansionKeys = Object.keys(expansions) as Expansion[];
