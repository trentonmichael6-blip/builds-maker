/**
 * The Exotic Wheel's second wheel: a list of rules like "No super". Everyone reads it, the site
 * owner edits it. It is one row in `settings`, and until he saves one, the list below is used.
 */
import { TWISTS } from './challenge.js';

const KEY = 'wheel-rules';
const MAX = 40;
const element = (name) => ({ text: `Only ${name}`, twist: `only:${name.toLowerCase()}` });

/** A rule with a twist is checked when someone enters. The rest are on trust. */
export const DEFAULTS = [
  { text: 'No super' },
  { text: 'No exotic armor', twist: 'noExoticArmor' },
  { text: 'No grenades' },
  element('Arc'),
  { text: 'No jumping' },
  { text: 'No exotic guns', twist: 'noExoticGun' },
  element('Solar'),
  { text: 'No melee' },
  { text: 'Also bring a sidearm' },
  element('Void'),
  { text: 'No class ability' },
  { text: 'No sprinting' },
  element('Stasis'),
  { text: 'Never aim down sights' },
  element('Strand'),
  { text: 'Also bring a bow' },
];

async function saved(q) {
  const row = await q('SELECT value FROM settings WHERE key = ?', KEY).first();
  try {
    const rules = JSON.parse(row?.value ?? '[]');
    return Array.isArray(rules) && rules.length ? rules : DEFAULTS;
  } catch {
    return DEFAULTS;
  }
}

/** GET /wheel for everyone, PUT /wheel for the owner. Saving an empty list brings the first one back. */
export async function wheel({ q, me, need, body, text, fail }, key, sub, m) {
  if (key || sub || (m !== 'GET' && m !== 'PUT')) {
    fail(404, 'Nothing here.');
  }
  if (m === 'GET') {
    return { rules: await saved(q) };
  }
  need();
  if (!me.admin) {
    fail(403, 'Only the site owner can do that.');
  }
  const { rules } = (await body()) ?? {};
  if (!Array.isArray(rules)) {
    fail(400, 'That list was not readable.');
  }
  if (rules.length > MAX) {
    fail(400, `The wheel holds up to ${MAX} rules.`);
  }
  const seen = new Set();
  const list = rules.map((r) => {
    const rule = { text: text(r?.text, 80, 'A rule', true).replace(/\s+/g, ' ') };
    if (r.twist !== undefined && r.twist !== null && r.twist !== '') {
      if (!TWISTS.includes(r.twist)) {
        fail(400, "The site doesn't know how to check one of those rules.");
      }
      rule.twist = r.twist;
    }
    if (seen.has(rule.text.toLowerCase())) {
      fail(400, `"${rule.text}" is on the list twice.`);
    }
    seen.add(rule.text.toLowerCase());
    return rule;
  });
  await (
    list.length
      ? q(
          'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value',
          KEY,
          JSON.stringify(list),
        )
      : q('DELETE FROM settings WHERE key = ?', KEY)
  ).run();
  return { rules: list.length ? list : DEFAULTS };
}
