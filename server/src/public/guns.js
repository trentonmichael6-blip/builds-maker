/**
 * Every gun in the game, from the files scripts/lite-guns.mjs publishes on the site. That script
 * describes the fields.
 */
import { html, plural, slugify } from './html.js';
import { lookup } from './items.js';

const BUNGIE = 'https://www.bungie.net';
const HOURS = 3_600_000;
let list;
let expires = 0;

/** slug -> { slug, name, type, tier, element, icon, picks, hash }, newest first. Empty when it can't load. */
export async function gunIndex(env) {
  const now = Date.now();
  if (list && expires > now) {
    return list;
  }
  const base = env.LITE_URL ?? (env.SITE_URL && `${env.SITE_URL}lite/`);
  try {
    const r = await fetch(`${base}guns.json`, { signal: AbortSignal.timeout(4000) });
    const { types, list: rows } = await r.json();
    list = new Map(
      rows.map(([slug, name, type, tier, , element, icon, picks, hash]) => [
        slug,
        { slug, name, type: types[type], tier, element, icon, picks: Boolean(picks), hash },
      ]),
    );
    expires = now + 6 * HOURS;
  } catch {
    list ??= new Map();
    expires = now + 60_000;
  }
  return list;
}

export const gunDetail = async (env, gun) =>
  gun && ((await lookup(env, 'guns', [gun.hash])).get(gun.hash) ?? undefined);

/** Enough of our own to say about it to be worth a search result */
export const worthFinding = (gun) => gun.picks || gun.tier === 6;

export const typePath = (type) => `/guns/${slugify(type)}`;

export const gunChips = (guns) =>
  html`<ul class="chips">
    ${guns.map(
      (g) =>
        html`<li>
          <a href="/gun/${g.slug}"
            >${g.icon && html`<img src="${BUNGIE + g.icon}" alt="" loading="lazy" width="28" height="28" />`}<span
              class="${g.tier === 6 ? 'gold' : ''}"
              >${g.name}</span
            ></a
          >
        </li>`,
    )}
  </ul>`;

const perkChip = (p) =>
  html`<li>
    <span
      >${p.icon && html`<img src="${BUNGIE + p.icon}" alt="" loading="lazy" width="28" height="28" />`}${p.name}</span
    >
  </li>`;

const rolls = (gun, name, picks, perk) =>
  picks?.pairs.length > 0 &&
  html`<section>
    <h3>${name}</h3>
    <ol class="rolls">
      ${picks.pairs.map(
        ([a, b, n]) =>
          html`<li>
            <strong>${a}</strong> and <strong>${b}</strong>
            <span class="muted">in ${n} of ${plural(picks.n, 'write-up')}</span>
          </li>`,
      )}
    </ol>
    ${[picks.pairs[0][0], picks.pairs[0][1]].map((x) => perk(x)?.desc && html`<p class="muted">${x}: ${perk(x).desc}</p>`)}
  </section>`;

/** What the lists recommend */
export function rollSection(gun) {
  const perk = (name) => gun.columns.flatMap((c) => c.perks).find((p) => p.name === name);
  const pvp = rolls(gun, 'PvP', gun.pvp, perk);
  const pve = rolls(gun, 'PvE', gun.pve, perk);
  return (
    (pvp || pve) &&
    html`<h2>Best ${gun.name} rolls</h2>
      <div class="two">${pvp}${pve}</div>
      <p class="muted">
        Counted from the community roll lists that
        <a href="https://github.com/48klocs/dim-wish-list-sources">48klocs and others</a> put
        together.
      </p>`
  );
}

export function perkSection(gun) {
  if (!gun.columns.length) {
    return undefined;
  }
  const fixed = gun.columns.every((c) => c.perks.length === 1);
  return fixed
    ? html`<h2>${gun.name} perks</h2>
        ${gun.columns.map(({ perks: [p] }) => html`<p><strong>${p.name}.</strong> ${p.desc}</p>`)}`
    : html`<h2>Every perk ${gun.name} can roll</h2>
        ${gun.columns.map(
          (c) =>
            html`<h3 class="gap">${c.type}</h3>
              <ul class="chips">
                ${c.perks.map(perkChip)}
              </ul>`,
        )}`;
}

export const statSection = (gun) =>
  gun.stats.length > 0 &&
  html`<h2>${gun.name} stats</h2>
    <dl class="stats">
      ${gun.stats.map(
        ([name, value]) =>
          html`<div>
            <dt>${name}</dt>
            <dd>${value}</dd>
          </div>`,
      )}
    </dl>`;
