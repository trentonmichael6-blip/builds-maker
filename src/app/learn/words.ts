/**
 * Destiny words in one plain line each. Checked against Bungie's own descriptions (the Trait table),
 * and scripts/basics.mjs notices when those change.
 */
const list: [words: string, meaning: string][] = [
  // Things you wear and use
  ['Exotic|Exotics', 'The gold items. You can wear one Exotic gun and one Exotic armor piece.'],
  ['Legendary|Legendaries', 'Purple gear. Most of what you wear is Legendary.'],
  ['Super|Supers', 'Your biggest move. It charges up while you fight.'],
  ['Aspect|Aspects', 'A big upgrade to your subclass. You can use two.'],
  ['Fragment|Fragments', 'A small bonus for your subclass. Your Aspects decide how many you get.'],
  ['subclass|subclasses', 'Your set of powers, like fire or ice. You can switch between them.'],
  ['class ability', 'The power your class has: dodge, barricade or rift.'],
  ['mod|mods', 'A small upgrade you plug into a gun or armor. You can swap it any time.'],
  ['catalyst|catalysts', 'An extra upgrade for some Exotic guns. You earn it, then turn it on.'],
  ['Artifact', 'A set of extra mods that everyone unlocks by playing.'],
  ['Orb of Power|Orbs of Power|Orbs', 'Glowing balls from kills. Pick them up for a boost.'],
  ['set bonus|set bonuses', 'What you get for wearing two or four pieces of the same armor set.'],
  // Ammo
  ['Primary', 'Ammo that never runs out. White.'],
  ['Special', 'Stronger ammo that you have less of. Green.'],
  ['Heavy|Power ammo', 'The strongest ammo, and the rarest. Purple. Save it for bosses.'],
  // Play
  ['PvE', 'You against the game.'],
  ['PvP', 'You against other players.'],
  ['Crucible', 'The part of the game where you fight other players.'],
  ['Gambit', 'Two teams race to beat a boss, and can bother each other.'],
  ['Fireteam', 'The group you play with.'],
  ['Champion|Champions', 'Tough enemies that heal or shield themselves until you stun them.'],
  ['ad clear|add clear|ad-clear|add-clear', 'Killing lots of small enemies fast.'],
  ['DPS', 'Damage per second. How fast you can hurt a boss.'],
  ['CC', 'Crowd control: freezing, slowing or lifting enemies so they can’t fight back.'],
  ['TTK', 'Time to kill. How fast a gun beats another player.'],
  ['peek|peeking', 'Stepping out of cover for a moment to shoot, then going back.'],
  ['flinch', 'How much your aim jumps when someone shoots you.'],
  ['handling', 'How fast you can pull out a gun and aim it.'],
  ['stability', 'How steady a gun is while you shoot.'],
  ['ADS|aim down sights', 'Looking through the scope of your gun.'],
  // Solar
  ['Solar', 'Fire powers. Burns enemies, and can heal you.'],
  [
    'Scorch|Scorched|scorching',
    'Burning. It hurts over time, and enough of it causes an explosion.',
  ],
  ['Ignition|Ignitions|Ignite', 'A big fire explosion.'],
  ['Radiant', 'Your guns hit harder for a short time.'],
  ['Restoration', 'You keep healing for a while, even while you get hit.'],
  ['Cure', 'Heals you a bit, right away.'],
  ['Firesprite|Firesprites', 'A small flame to pick up. It gives grenade energy.'],
  // Arc
  ['Arc', 'Lightning powers. Fast, and damage jumps between enemies.'],
  ['Amplified', 'You move faster and swap guns faster.'],
  ['Jolt|Jolted', 'Lightning on an enemy. It jumps to others when they get hurt.'],
  ['Blind|Blinded', 'Enemies can’t see or shoot for a moment.'],
  ['Bolt Charge', 'Lightning you build up by shooting. Your next ability sets it off.'],
  ['Ionic Trace|Ionic Traces', 'A spark that runs to you and gives ability energy.'],
  // Void
  ['Void', 'Purple powers. Weakens enemies, and can hide or shield you.'],
  ['Devour', 'Kills heal you and give grenade energy.'],
  ['Invisible|Invisibility|Invis', 'Enemies lose sight of you until you attack.'],
  ['Overshield', 'An extra layer of protection on top of your health.'],
  ['Weaken|Weakened', 'The enemy takes more damage and moves slower.'],
  ['Volatile', 'The enemy blows up when you keep hurting them.'],
  ['Suppress|Suppression|Suppressed', 'The enemy can’t use abilities.'],
  ['Void Breach|Void Breaches', 'Something to pick up that gives class ability energy.'],
  // Stasis
  ['Stasis', 'Ice powers. Slows and freezes enemies.'],
  ['Slow|Slowed', 'The enemy moves slower. Slow them enough and they freeze.'],
  ['Freeze|Frozen', 'The enemy is stuck in ice and can’t move.'],
  ['Shatter|Shattered', 'Breaking the ice around a frozen enemy. It hurts everyone near.'],
  ['Frost Armor', 'A layer of ice on you, so you take less damage.'],
  ['Stasis Shard|Stasis Shards', 'A bit of ice to pick up. It gives melee energy.'],
  // Strand
  ['Strand', 'Green thread powers. Lifts enemies up and pulls things apart.'],
  ['Suspend|Suspended', 'The enemy hangs in the air and can’t move freely.'],
  ['Unravel|Unraveled', 'Hurting the enemy sends out threads that hit others too.'],
  ['Sever|Severed', 'The enemy does much less damage.'],
  ['Woven Mail', 'Threads around you, so hits do less damage.'],
  ['Threadling|Threadlings', 'Little green creatures that chase enemies and blow up.'],
  ['Tangle|Tangles', 'A ball of thread. Shoot it or throw it, and it explodes.'],
  // Prismatic
  ['Prismatic', 'A subclass that mixes powers from all the others.'],
  [
    'Transcendence|Transcendent',
    'A Prismatic boost: more damage, and your abilities come back faster.',
  ],
];

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const meanings = new Map(
  list.flatMap(([words, meaning]) =>
    words.split('|').map((w) => [w.toLowerCase(), { word: words.split('|')[0], meaning }] as const),
  ),
);
/** These are ordinary English too, so they only count with a capital */
const capital = new Set(
  'primary special heavy blind slow cure sever orbs strand arc void artifact amplified radiant exotic legendary freeze frozen shatter shattered'.split(
    ' ',
  ),
);
const finder = new RegExp(
  `(?<![\\w-])(${[...meanings.keys()]
    .toSorted((a, b) => b.length - a.length)
    .map(escape)
    .join('|')})(?![\\w-])`,
  'gi',
);

export const meaningOf = (word: string) => meanings.get(word.toLowerCase());

/** Cuts a text into plain parts and Destiny words. Each word is only marked the first time. */
export function split(text: string): (string | { text: string; word: string; meaning: string })[] {
  const out: ReturnType<typeof split> = [];
  const seen = new Set<string>();
  let at = 0;
  for (const m of text.matchAll(finder)) {
    const found = meanings.get(m[0].toLowerCase())!;
    const small = m[0] === m[0].toLowerCase();
    if (seen.has(found.word) || (small && capital.has(m[0]))) {
      continue;
    }
    seen.add(found.word);
    if (m.index > at) {
      out.push(text.slice(at, m.index));
    }
    out.push({ text: m[0], ...found });
    at = m.index + m[0].length;
  }
  if (at < text.length) {
    out.push(text.slice(at));
  }
  return out;
}
