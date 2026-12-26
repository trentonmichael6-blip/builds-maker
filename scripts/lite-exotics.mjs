/*
 * The exotics part of the small item database, for the Exotic Wheel (src/app/wheel).
 * scripts/lite-manifest.mjs publishes what this makes as exotics.json:
 *
 *   { list: [exotic] }, by name
 *
 * exotic = {
 *   name
 *   hashes   every version (reissues), the newest one people can collect first
 *   kind     "weapon" or "armor"
 *   cls      0 Titan, 1 Hunter, 2 Warlock. Left out when any class can use it
 *   type     "Hand Cannon", "Helmet"
 *   slot     kinetic, energy, power, helmet, arms, chest, legs or class
 *   element  "Solar". Weapons only
 *   ammo     "primary", "special" or "heavy". Weapons only
 *   slug     its page under /guns/. Weapons only
 *   icon     picture, and shot is the big screenshot
 *   needs    what its perk is about, like ["super"], so the wheel never pairs it with "no super"
 * }
 */
import { elements, slugify } from './lite-guns.mjs';

const slots = {
  1498876634: 'kinetic',
  2465295065: 'energy',
  953998645: 'power',
  3448274439: 'helmet',
  3551918588: 'arms',
  14239492: 'chest',
  20886954: 'legs',
  1585787867: 'class',
};

/**
 * What a perk is about, by the words in it. Perks often name an ability and not its element, so
 * the abilities are here too. src/app/wheel/pool.ts looks for these topics in the owner's rules.
 */
const topics = {
  super:
    /\b(supers?|golden gun|blade barrage|arc staff|gathering storm|spectral blades|deadfall|moebius quiver|silkstrike|thundercrash|fists? of havoc|burning maul|hammer of sol|sentinel shield|ward of dawn|glacial quake|bladefury|well of radiance|daybreak|nova bomb|stormtrance|chaos reach|winter's wrath|needlestorm)\b/i,
  grenade: /\bgrenades?\b/i,
  melee:
    /\b(melees?|smoke bomb|weighted knife|proximity knife|throwing (knife|hammer)|shield throws?|threaded spike|withering blade|shiver strike|arcane needles?|frenzied blade|shoulder charge)\b/i,
  jump: /\b(jump|airborne|in the air|mid-?air|jetpack)\b/i,
  class: /\b(class abilit|dodg|barricade|rifts?\b|thruster)/i,
  sprint: /\bsprint/i,
  slide: /\bslid(e|ing)\b/i,
  aim: /\b(aim(ing)? down|aiming weapons|while aiming)/i,
  crouch: /\bcrouch/i,
  finisher: /\bfinisher/i,
  arc: /\b(arc|arcbolt|jolt\w*|bolt charge|ionic|amplified|tempest strike|gathering storm|thundercrash|fists? of havoc|stormtrance|chaos reach|thunderclap)\b/i,
  solar:
    /\b(solar|scorch\w*|ignit\w+|firesprite|fusion grenades?|golden gun|blade barrage|weighted knife|proximity knife|burning (maul|fists)|consecration|throwing hammer|sunspot|sol invictus|daybreak|well of radiance|hellion|tripmine|healing grenades?)\b/i,
  void: /\b(void|spectral blades|deadfall|moebius quiver|smoke bomb|sentinel shield|ward of dawn|shield throws?|nova bomb|scatter grenades?|soul siphon)\b/i,
  stasis:
    /\b(stasis|frost armor|duskfield|coldsnap|withering blade|shiver strike|bleak watcher|winter's wrath|glacial quake)\b/i,
  strand:
    /\b(strand|threadlings?|threaded (spike|specter)|tangles?|grapple|woven mail|suspend(ed|ing|s)?|drengr's lash|arcane needles?|needlestorm|frenzied blade|banner of war|silkstrike|bladefury)\b/i,
};

/** The words on the perk that makes this item exotic. */
function perkText(d, all) {
  return (d.sockets?.socketEntries ?? [])
    .map((s) => all[s.singleInitialItemHash])
    .filter((p) => p?.plug?.plugCategoryIdentifier === 'intrinsics')
    .map((p) => p.displayProperties.description)
    .join(' ')
    .replace(/airborne effectiveness/gi, '');
}

export function makeExotics(all) {
  const groups = new Map();
  for (const [hash, d] of Object.entries(all)) {
    const { name, icon } = d.displayProperties ?? {};
    const slot = slots[d.inventory?.bucketTypeHash];
    if (
      (d.itemType !== 2 && d.itemType !== 3) ||
      d.inventory.tierType !== 6 ||
      !name?.trim() ||
      !icon ||
      !slot ||
      !d.equippable ||
      d.redacted
    ) {
      continue;
    }
    // Some names are used by a different item for each class
    const key = [name, d.itemTypeDisplayName, d.classType].join('|');
    (groups.get(key) ?? groups.set(key, []).get(key)).push([Number(hash), d, slot]);
  }
  const list = [];
  for (const versions of groups.values()) {
    // Only what is in the game's Collections can really be earned. Test copies aren't.
    if (!versions.some(([, d]) => d.collectibleHash)) {
      continue;
    }
    const rank = ([, d]) => (d.collectibleHash ? 1e6 : 0) + (d.index ?? 0);
    versions.sort((a, b) => rank(b) - rank(a));
    const [, d, slot] = versions[0];
    const weapon = d.itemType === 3;
    // Exotic class items roll their perks, so there is nothing to know in advance
    const text = slot === 'class' ? '' : perkText(d, all);
    const needs = Object.keys(topics).filter((t) => topics[t].test(text));
    if (/^(Sword|Glaive)$/.test(d.itemTypeDisplayName) && !needs.includes('melee')) {
      needs.push('melee');
    }
    list.push({
      name: d.displayProperties.name.trim(),
      hashes: versions.map(([h]) => h),
      kind: weapon ? 'weapon' : 'armor',
      ...(d.classType < 3 && { cls: d.classType }),
      type: d.itemTypeDisplayName,
      slot,
      ...(weapon && {
        element: elements[d.defaultDamageType] ?? 'Kinetic',
        ammo: { 1: 'primary', 2: 'special', 3: 'heavy' }[d.equippingBlock?.ammoType],
        slug: slugify(d.displayProperties.name),
      }),
      icon: d.displayProperties.icon,
      ...(d.screenshot && { shot: d.screenshot }),
      ...(needs.length && { needs }),
    });
  }
  return { list: list.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0)) };
}
