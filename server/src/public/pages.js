import {
  CLASSES,
  MODES,
  countPerks,
  enoughText,
  getBuild,
  getCatalog,
  getCreator,
  getSetups,
  isPerk,
  rollOf,
} from './data.js';
import {
  gunChips,
  gunDetail,
  gunIndex,
  perkSection,
  rollSection,
  statSection,
  typePath,
  worthFinding,
} from './guns.js';
import { day, html, jsonLd, plural, raw, shorten, slugify, youtubeId } from './html.js';
import { lookup } from './items.js';
import { PAGES as LEARN } from './learn-pages.js';
import { mainPicture, previewFor, thisWeek, topFive } from './previews.js';
import { CSS, LOGO } from './style.js';

const BUNGIE = 'https://www.bungie.net';
const PAGE = 24;
const FRONT = 12;

export const buildPath = (b) => `/b/${b.id}${slugify(b.title) && `/${slugify(b.title)}`}`;
export const itemPath = (slug, item) => `/${item.weapon ? 'gun' : 'exotic'}/${slug}`;
const listPath = (mode, cls) => `/${[mode, cls].filter(Boolean).join('/').toLowerCase()}`;

/** Leave the number off Bungie names. The rest of a name is all a page needs. */
const authorName = (a) => a.name.replace(/#\d{1,4}$/, '');

/** p: title, description, path (the one true address), crumbs, body, and optionally image, imageAlt, data, noindex, open */
export function page(site, p) {
  const url = site.origin + (p.canonical ?? p.path ?? '/');
  const crumbs = p.crumbs?.length ? [['Builds Maker', '/'], ...p.crumbs] : [];
  const data = [
    ...(p.data ? [p.data] : []),
    ...(crumbs.length
      ? [
          {
            '@type': 'BreadcrumbList',
            itemListElement: crumbs.map(([name, path], i) => ({
              '@type': 'ListItem',
              position: i + 1,
              name,
              ...(path && { item: site.origin + path }),
            })),
          },
        ]
      : []),
  ];
  // Any page without its own picture gets the main one
  const picture = p.image ? p : mainPicture(site);
  return html`<!doctype html>
    <html lang="en">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="theme-color" content="#0b0f14" />
        <title>${p.title}</title>
        <meta name="description" content="${p.description}" />
        ${p.noindex ? raw('<meta name="robots" content="noindex">') : html`<link rel="canonical" href="${url}" />`}
        <link rel="icon" href="/icon-2.ico" sizes="32x32" />
        <link rel="icon" type="image/svg+xml" href="/icon-2.svg" sizes="any" />
        <link rel="apple-touch-icon" href="/icon-2-180.png" />
        <link rel="alternate" type="application/atom+xml" title="New builds" href="/feed.xml" />
        <meta property="og:site_name" content="Builds Maker" />
        <meta property="og:type" content="${p.article ? 'article' : 'website'}" />
        <meta property="og:url" content="${url}" />
        <meta property="og:title" content="${p.ogTitle ?? p.title}" />
        <meta property="og:description" content="${p.description}" />
        <meta property="og:image" content="${picture.image}" />
        ${
          (picture.imageSize || picture !== p) &&
          raw(
            '<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">',
          )
        }
        <meta property="og:image:alt" content="${picture.imageAlt}" />
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:image" content="${picture.image}" />
        <meta name="twitter:image:alt" content="${picture.imageAlt}" />
        ${p.head} ${data.length > 0 && jsonLd({ '@context': 'https://schema.org', '@graph': data })}
        ${raw(`<style>${CSS}</style>`)}
      </head>
      <body>
        <header class="top">
          <div>
            <a class="logo" href="/" aria-label="Builds Maker home">${raw(LOGO)}Builds Maker</a>
            <nav aria-label="Main">
              <a href="/">Builds</a><a href="/guns">Guns</a><a href="/new-to-destiny">New?</a
              ><a href="${site.home}setups">Setups</a
              ><a href="${p.open ?? `${site.home}builds`}">Open the app</a>
            </nav>
          </div>
        </header>
        <main>
          ${
            crumbs.length > 0 &&
            html`<nav aria-label="Breadcrumb">
              <ol class="crumbs">
                ${crumbs.map(([name, path], i) =>
                  i < crumbs.length - 1
                    ? html`<li><a href="${path}">${name}</a></li>`
                    : html`<li aria-current="page">${name}</li>`,
                )}
              </ol>
            </nav>`
          }
          ${p.body}
        </main>
        <footer>
          <div>
            <a href="/">Builds</a><a href="${site.home}">Builds Maker app</a
            ><a href="/feed.xml">New builds feed</a><a href="${site.home}terms">Terms</a
            ><a href="${site.home}privacy">Privacy</a>
            <p>
              Builds Maker is a fan site. It is not made or endorsed by Bungie. Item names and
              pictures belong to Bungie.
            </p>
          </div>
        </footer>
      </body>
    </html>`;
}

const openButton = (href, label = 'Open in Builds Maker') =>
  html`<div class="actions"><a class="go" href="${href}">${label}</a></div>`;

const buildCard = (b) =>
  html`<li class="card">
    ${b.preview && html`<img class="shot" src="${BUNGIE + b.preview}" alt="" loading="lazy" width="480" height="240" />`}
    <div class="in">
      <h3><a href="${buildPath(b)}">${b.title} ${b.version}</a></h3>
      <p>${b.summary}</p>
      <p class="muted">
        ${[
          b.mode === 'Any' ? 'Any activity' : b.mode,
          CLASSES[b.classType],
          `by ${authorName(b.author)}`,
          b.up > 1 && plural(b.up, 'upvote'),
        ]
          .filter(Boolean)
          .join(', ')}
      </p>
    </div>
  </li>`;

const buildGrid = (list) =>
  html`<ul class="grid">
    ${list.map(buildCard)}
  </ul>`;

const itemChips = (items) =>
  html`<ul class="chips">
    ${items.map(
      ([slug, i]) =>
        html`<li>
          <a href="${itemPath(slug, i)}"
            >${i.icon && html`<img src="${BUNGIE + i.icon}" alt="" loading="lazy" width="28" height="28" />`}<span
              class="${i.exotic ? 'gold' : ''}"
              >${i.name}</span
            >
            <small>${plural(i.builds.length, 'build')}</small></a
          >
        </li>`,
    )}
  </ul>`;

const mostUsed = (items) =>
  Object.entries(items).sort(
    ([, a], [, b]) => b.builds.length - a.builds.length || a.name.localeCompare(b.name),
  );

const itemListData = (site, name, path, list) => ({
  '@type': 'CollectionPage',
  name,
  url: site.origin + path,
  mainEntity: {
    '@type': 'ItemList',
    numberOfItems: list.length,
    itemListElement: list.map((b, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: `${b.title} ${b.version}`,
      url: site.origin + buildPath(b),
    })),
  },
});

/** Every activity and class page that has at least one build, with its builds. */
export function lists(catalog) {
  const out = new Map();
  for (const mode of ['', ...MODES]) {
    for (const cls of ['', ...CLASSES.slice(0, 3)]) {
      if (!mode && !cls) {
        continue;
      }
      const builds = catalog.builds.filter(
        (b) =>
          (!mode || b.mode === mode) &&
          (!cls || b.classType === CLASSES.indexOf(cls) || b.classType === 3),
      );
      // A class page needs a build made for that class
      if (builds.some((b) => !cls || b.classType !== 3)) {
        out.set(listPath(mode, cls), { mode, cls, builds });
      }
    }
  }
  // Two pages with the very same builds are one page to a search engine. The most exact one wins.
  const same = (l) => l.builds.map((b) => b.id).join();
  for (const [path, l] of out) {
    const twin = [...out].find(
      ([p, o]) => p !== path && o.mode && o.cls && !(l.mode && l.cls) && same(o) === same(l),
    );
    l.canonical = twin?.[0] ?? path;
  }
  return out;
}

const chipLinks = (links) =>
  html`<ul class="chips">
    ${links.map(([name, path, n]) => html`<li><a href="${path}">${name}${n !== undefined && html` <small>${plural(n, 'build')}</small>`}</a></li>`)}
  </ul>`;

const newest = (a, b) => b.created - a.created;

function creatorsIn(catalog) {
  const people = new Map();
  for (const b of catalog.builds) {
    if (b.author?.creator) {
      const p = people.get(b.author.id) ?? { ...b.author, n: 0, updated: 0 };
      p.n++;
      p.updated = Math.max(p.updated, b.updated);
      people.set(b.author.id, p);
    }
  }
  return [...people.values()].sort((a, b) => b.n - a.n);
}

/** The day the site opened, for pages with no builds on them yet */
const START = Date.UTC(2026, 11, 25);
/** When the gun pages were last changed for everyone */
const GUNS = Date.UTC(2026, 11, 26);

async function homePage(site) {
  const [catalog, setups] = await Promise.all([getCatalog(site.env), getSetups(site.env)]);
  const builds = [...catalog.builds].sort(newest);
  const front = builds.slice(0, FRONT);
  const top = [...builds].sort((a, b) => b.best - a.best).filter((b) => b.up > 1);
  const items = mostUsed(catalog.items);
  const guns = items.filter(([, i]) => i.weapon);
  const exotics = items.filter(([, i]) => !i.weapon);
  const people = creatorsIn(catalog);
  const pages = [...lists(catalog)].filter(([path, l]) => l.canonical === path);
  return page(site, {
    path: '/',
    title: 'Destiny 2 builds with gear, perks and how to play them | Builds Maker',
    ogTitle: 'Builds Maker: Destiny 2 builds',
    description:
      'Destiny 2 builds for Titan, Hunter and Warlock. Each one lists the weapons, perks, armor and mods, and says how to play it.',
    open: `${site.home}builds`,
    head: site.verify,
    data: {
      '@type': 'WebSite',
      name: 'Builds Maker',
      url: `${site.origin}/`,
      description: 'Destiny 2 builds with gear, perks and how to play them.',
    },
    body: html`<h1>Destiny 2 builds</h1>
      <p class="lead">
        Every build here lists the weapons, perks, armor and mods, and says how to play it. Open one
        in Builds Maker to match it to the gear you own.
      </p>
      ${openButton(`${site.home}builds`)}
      <h2>New builds</h2>
      ${builds.length > 0 ? buildGrid(front) : html`<p>No builds yet. Open Builds Maker to post the first one.</p>`}
      ${builds.length > FRONT && html`<div class="actions"><a href="/all-builds">See all ${builds.length} builds</a></div>`}
      ${
        builds.length > FRONT &&
        top.length > 2 &&
        html`<h2>Highest rated</h2>
          ${buildGrid(top.slice(0, 6))}`
      }
      ${
        pages.length > 0 &&
        html`<h2>By activity and class</h2>
          ${chipLinks(pages.map(([path, l]) => [[l.cls, l.mode].filter(Boolean).join(' '), path, l.builds.length]))}`
      }
      ${
        guns.length > 0 &&
        html`<h2>Guns in these builds</h2>
          ${itemChips(guns.slice(0, 24))}`
      }
      ${
        exotics.length > 0 &&
        html`<h2>Exotic armor in these builds</h2>
          ${itemChips(exotics.slice(0, 24))}`
      }
      ${
        people.length > 0 &&
        html`<h2>Creators</h2>
          ${chipLinks(people.slice(0, 24).map((c) => [authorName(c), `/creator/${c.id}`, c.n]))}`
      }
      ${
        setups.length > 0 &&
        html`<h2>PC and console setups</h2>
          <p>Settings, frame rates and sensitivity from people who play.</p>
          ${chipLinks([['See the setups', '/game-setups']])}`
      }`,
  });
}

async function allBuildsPage(site, n) {
  const catalog = await getCatalog(site.env);
  const builds = [...catalog.builds].sort(newest);
  const last = Math.ceil(builds.length / PAGE);
  if (!Number.isInteger(n) || n < 1 || n > last) {
    return undefined;
  }
  const path = n > 1 ? `/all-builds?page=${n}` : '/all-builds';
  const list = builds.slice((n - 1) * PAGE, n * PAGE);
  const at = (i) => (i > 1 ? `/all-builds?page=${i}` : '/all-builds');
  return page(site, {
    path,
    // The front page already shows them all
    canonical: builds.length <= FRONT ? '/' : path,
    title: `All Destiny 2 builds${n > 1 ? `, page ${n}` : ''} | Builds Maker`,
    description: `${plural(builds.length, 'Destiny 2 build')}, newest first, with weapons, perks, armor and how to play them.`,
    crumbs: [['All builds', path]],
    data: itemListData(site, 'All Destiny 2 builds', path, list),
    body: html`<h1>All builds</h1>
      <p class="lead">${plural(builds.length, 'build')}, newest first.</p>
      ${openButton(`${site.home}builds`)}
      <h2>${n > 1 ? `Page ${n}` : 'Newest'}</h2>
      ${buildGrid(list)}
      <div class="actions">
        ${n > 1 && html`<a href="${at(n - 1)}">Newer builds</a>`}${n < last && html`<a href="${at(n + 1)}">Older builds</a>`}
      </div>`,
  });
}

async function listPage(site, path) {
  const catalog = await getCatalog(site.env);
  const all = lists(catalog);
  const l = all.get(path);
  if (!l) {
    return undefined;
  }
  const what = [l.cls, l.mode].filter(Boolean).join(' ');
  const builds = [...l.builds].sort((a, b) => b.best - a.best || newest(a, b)).slice(0, 60);
  const ids = new Set(l.builds.map((b) => b.id));
  const used = mostUsed(
    Object.fromEntries(
      Object.entries(catalog.items)
        .map(([slug, i]) => [slug, { ...i, builds: i.builds.filter((id) => ids.has(id)) }])
        .filter(([, i]) => i.builds.length),
    ),
  );
  const near = [...all].filter(
    ([p, o]) =>
      p !== path &&
      o.canonical === p &&
      ((l.mode && o.mode === l.mode) || (l.cls && o.cls === l.cls)),
  );
  return page(site, {
    path,
    canonical: l.canonical,
    title: `${what} builds for Destiny 2 | Builds Maker`,
    description: shorten(
      `${plural(l.builds.length, `${what} build`)} for Destiny 2, like ${builds
        .slice(0, 3)
        .map((b) => b.title)
        .join(', ')}. With weapons, perks, armor and how to play them.`,
      200,
    ),
    crumbs: [
      ...(l.mode && l.cls ? [[l.mode, listPath(l.mode)]] : []),
      [`${l.mode && l.cls ? l.cls : what}`, path],
    ],
    data: itemListData(site, `${what} builds`, path, builds),
    body: html`<h1>${what} builds</h1>
      <p class="lead">
        ${plural(l.builds.length, 'build')}${l.builds.length > builds.length ? `. These are the ${builds.length} highest rated` : ''}.
      </p>
      ${openButton(`${site.home}builds`)}
      <h2>Builds</h2>
      ${buildGrid(builds)}
      ${
        used.length > 0 &&
        html`<h2>What these builds use</h2>
          ${itemChips(used.slice(0, 20))}`
      }
      ${
        near.length > 0 &&
        html`<h2>More builds</h2>
          ${chipLinks(near.map(([p, o]) => [[o.cls, o.mode].filter(Boolean).join(' '), p, o.builds.length]))}`
      }`,
  });
}

/** "1. Do this" lines become a real list */
function prose(text) {
  const lines = String(text)
    .split('\n')
    .filter((l) => l.trim());
  if (lines.length > 1 && lines.every((l, i) => l.trim().startsWith(`${i + 1}. `))) {
    return html`<ol>
      ${lines.map((l) => html`<li>${l.trim().replace(/^\d+\. /, '')}</li>`)}
    </ol>`;
  }
  return html`<p class="pre">${text}</p>`;
}

const plugList = (hashes, names) => {
  const counts = new Map();
  for (const h of hashes) {
    const i = names.get(h);
    if (i?.plug && !/shader|skins/.test(i.plug)) {
      const c = counts.get(i.name) ?? { ...i, n: 0 };
      c.n++;
      counts.set(i.name, c);
    }
  }
  return [...counts.values()];
};
const plugChips = (plugs) =>
  html`<ul class="chips">
    ${plugs.map(
      (p) =>
        html`<li>
          <span
            >${p.icon && html`<img src="${BUNGIE + p.icon}" alt="" loading="lazy" width="28" height="28" />`}${p.name}${p.n > 1 && ` x${p.n}`}</span
          >
        </li>`,
    )}
  </ul>`;

async function buildPage(site, id, slug) {
  const b = await getBuild(site.env, id);
  if (!b || b === 'hidden') {
    return { status: b ? 410 : 404 };
  }
  const path = buildPath(b);
  // The short link keeps answering by itself. Any other spelling moves to the real address.
  if (slug !== undefined && `/b/${b.id}/${slug}` !== path) {
    return { redirect: path };
  }
  const equipped = b.loadout?.equipped ?? [];
  const wished = (b.wishlist?.equipped ?? []).filter(
    (w) => !equipped.some((e) => e.hash === w.hash),
  );
  const weaponRolls = equipped.flatMap((i) => b.details?.[i.hash]?.perks ?? []);
  const sockets = equipped.flatMap((i) => Object.values(i.socketOverrides ?? {}));
  const [names, catalog] = await Promise.all([
    lookup(site.env, 'items', [
      // Gear first, in case there are more files than we can open at once
      ...equipped.map((i) => i.hash),
      ...wished.map((i) => i.hash),
      ...weaponRolls,
      ...sockets,
      ...(b.loadout?.mods ?? []),
    ]),
    getCatalog(site.env),
  ]);
  const known = equipped.map((i) => ({ ...i, def: names.get(i.hash) })).filter((i) => i.def);
  const weapons = known.filter((i) => i.def.itemType === 3);
  const armor = known.filter((i) => i.def.itemType === 2);
  const subclass = known.find((i) => i.def.itemType === 16);
  const extras = wished.map((i) => names.get(i.hash)).filter((d) => d && d.itemType !== 16);
  const link = (def) => {
    const s = slugify(def.name);
    return Object.hasOwn(catalog.items, s) && itemPath(s, catalog.items[s]);
  };
  const itemCard = (i, perks = []) => {
    const to = link(i.def);
    const name = html`<span class="${i.def.tier === 6 ? 'gold' : ''}">${i.def.name}</span>`;
    return html`<li class="item${i.def.tier === 6 ? ' exotic' : ''}">
      ${i.def.icon && html`<img src="${BUNGIE + i.def.icon}" alt="" loading="lazy" width="56" height="56" />`}
      <div>
        <h3>${to ? html`<a href="${to}">${name}</a>` : name}</h3>
        <p class="muted">${i.def.type}</p>
        ${
          perks.length > 0 &&
          html`<ul>
            ${perks.map((p) => html`<li>${p}</li>`)}
          </ul>`
        }
      </div>
    </li>`;
  };
  const perkNames = (i) =>
    rollOf(b.details, i)
      .map((h) => names.get(h))
      .filter(isPerk)
      .map((p) => p.name);
  const mods = plugList(b.loadout?.mods ?? [], names);

  const yt = youtubeId(b.video);
  const image = yt ? `https://i.ytimg.com/vi/${yt}/hqdefault.jpg` : b.preview && BUNGIE + b.preview;
  const cls = CLASSES[b.classType] ?? CLASSES[3];
  const mode = b.mode === 'Any' ? 'any activity' : b.mode;
  const gun = weapons[0]?.def.name ?? b.gear?.[0];
  const kind = [b.classType < 3 && cls, b.mode !== 'Any' && b.mode].filter(Boolean).join(' ');
  const more = catalog.builds
    .filter((o) => o.id !== b.id && (o.classType === b.classType || o.mode === b.mode))
    .sort(
      (x, y) =>
        Number(y.classType === b.classType) +
          Number(y.mode === b.mode) -
          Number(x.classType === b.classType) -
          Number(x.mode === b.mode) || y.best - x.best,
    )
    .slice(0, 3);
  const listed = lists(catalog);
  const up = [listPath(b.mode === 'Any' ? '' : b.mode, b.classType < 3 ? cls : '')]
    .filter((p) => listed.has(p))
    .map((p) => [`${kind} builds`, p]);

  const preview = await previewFor(site, 'b', b.id);
  return page(site, {
    path,
    article: true,
    noindex: !enoughText(b),
    title: `${shorten(`${b.title} ${b.version}`, 70)}: ${kind ? `${kind} build` : 'Destiny 2 build'}${gun ? ` with ${gun}` : ''} | Builds Maker`,
    ogTitle: `${b.title} ${b.version} (${mode}, ${cls}${b.author ? `, by ${authorName(b.author)}` : ''})`,
    ...preview,
    description: shorten(
      [b.summary, (b.gear ?? []).slice(0, 4).join(', ')].filter(Boolean).join(' '),
      220,
    ),
    open: `${site.home}builds/${b.id}`,
    crumbs: [...up, [b.title, path]],
    data: {
      '@type': 'Article',
      headline: shorten(`${b.title} ${b.version}`, 110),
      description: b.summary,
      url: site.origin + path,
      datePublished: new Date(b.created).toISOString(),
      dateModified: new Date(b.updated).toISOString(),
      ...(image && { image }),
      author: {
        '@type': 'Person',
        name: authorName(b.author),
        url: `${site.origin}/creator/${b.author.id}`,
      },
    },
    body: html`<h1>${b.title} ${b.version}</h1>
      <p class="lead">${b.summary}</p>
      <ul class="tags">
        <li>${mode === 'any activity' ? 'Any activity' : mode}</li>
        <li>${cls}</li>
        ${(b.tags ?? []).map((t) => html`<li>${t}</li>`)}
      </ul>
      <p class="muted">
        by <a href="/creator/${b.author.id}">${authorName(b.author)}</a>, updated
        <time datetime="${new Date(b.updated).toISOString()}">${day(b.updated)}</time
        >${b.up > 1 && `, ${plural(b.up, 'upvote')}`}${b.comments > 0 && `, ${plural(b.comments, 'comment')}`}
      </p>
      ${
        b.remix &&
        html`<p>
          Remixed from
          ${
            b.remix.gone
              ? 'a build. The original is no longer available.'
              : html`<a href="${buildPath(b.remix)}">${b.remix.title}</a> by
                  <a href="/creator/${b.remix.author.id}">${authorName(b.remix.author)}</a>`
          }
        </p>`
      }
      ${
        b.stats &&
        html`<p>
          In ${b.stats.matches} real matches it won
          ${Math.round((b.stats.wins / b.stats.decided) * 100)}% with a
          ${(b.stats.k / Math.max(b.stats.d, 1)).toFixed(2)} K/D.
        </p>`
      }
      ${openButton(`${site.home}builds/${b.id}`)}
      ${image && html`<img class="wide" src="${image}" alt="${yt ? `Video for ${b.title}` : gun}" width="720" height="405" />`}
      ${b.video?.startsWith('https://') && html`<p><a href="${b.video}" rel="nofollow ugc noopener">Watch the video</a></p>`}
      <h2>How to play it</h2>
      ${prose(b.howTo)}
      ${
        b.why &&
        html`<h2>Why it works</h2>
          ${prose(b.why)}`
      }
      ${
        weapons.length > 0 &&
        html`<h2>Weapons</h2>
          <ul class="grid">
            ${weapons.map((i) => itemCard(i, perkNames(i)))}
          </ul>`
      }
      ${
        armor.length > 0 &&
        html`<h2>Armor</h2>
          <ul class="grid">
            ${armor.map((i) => itemCard(i))}
          </ul>`
      }
      ${
        !weapons.length &&
        !armor.length &&
        b.gear?.length > 0 &&
        html`<h2>Gear</h2>
          <ul class="chips">
            ${b.gear.map((g) => html`<li><span>${g}</span></li>`)}
          </ul>`
      }
      ${
        subclass &&
        html`<h2>${subclass.def.name}</h2>
          ${plugChips(plugList(Object.values(subclass.socketOverrides ?? {}), names))}`
      }
      ${
        mods.length > 0 &&
        html`<h2>Mods</h2>
          ${plugChips(mods)}`
      }
      ${
        extras.length > 0 &&
        html`<h2>On the wishlist</h2>
          <p>The finished version of this build swaps these in.</p>
          ${plugWish(extras, link)}`
      }
      ${
        (b.strengths || b.weaknesses) &&
        html`<div class="two">
          ${
            b.strengths &&
            html`<section>
              <h2>Strengths</h2>
              ${prose(b.strengths)}
            </section>`
          }${
            b.weaknesses &&
            html`<section>
              <h2>Weaknesses</h2>
              ${prose(b.weaknesses)}
            </section>`
          }
        </div>`
      }
      ${
        b.swaps &&
        html`<h2>Swaps</h2>
          ${prose(b.swaps)}`
      }
      ${
        more.length > 0 &&
        html`<h2>More builds</h2>
          ${buildGrid(more)}`
      }`,
  });
}

const plugWish = (defs, link) =>
  html`<ul class="chips">
    ${defs.map((d) => {
      const to = link(d);
      const inside = html`${d.icon && html`<img src="${BUNGIE + d.icon}" alt="" loading="lazy" width="28" height="28" />`}<span
          class="${d.tier === 6 ? 'gold' : ''}"
          >${d.name}</span
        >`;
      return html`<li>
        ${to ? html`<a href="${to}">${inside}</a>` : html`<span>${inside}</span>`}
      </li>`;
    })}
  </ul>`;

/** All types, then every gun of one type */
async function gunsPage(site, typeSlug) {
  const guns = [...(await gunIndex(site.env)).values()];
  const byType = Map.groupBy(guns, (g) => g.type);
  if (!guns.length) {
    return undefined;
  }
  if (typeSlug === undefined) {
    return page(site, {
      path: '/guns',
      title: 'Every Destiny 2 gun: best rolls, perks and builds | Builds Maker',
      description: `All ${guns.length} legendary and exotic guns in Destiny 2, with recommended PvP and PvE rolls, perks, stats and where to get them.`,
      open: `${site.home}guns`,
      crumbs: [['Guns', '/guns']],
      body: html`<h1>Destiny 2 guns</h1>
        <p class="lead">
          ${guns.length} guns. Each page has the rolls people recommend, every perk it can roll, its
          stats and where to get it.
        </p>
        <ul class="chips">
          ${[...byType]
            .sort(([a], [b]) => a.localeCompare(b))
            .map(
              ([type, list]) =>
                html`<li>
                  <a href="${typePath(type)}">${type} <small>${list.length}</small></a>
                </li>`,
            )}
        </ul>
        <h2>Newest guns</h2>
        ${gunChips(guns.slice(0, 40))}`,
    });
  }
  const found = [...byType].find(([type]) => typePath(type) === `/guns/${typeSlug}`);
  if (!found) {
    return undefined;
  }
  const [type, list] = found;
  const part = (name, some) =>
    some.length > 0 &&
    html`<h2>${name}</h2>
      ${gunChips(some)}`;
  return page(site, {
    path: typePath(type),
    title: `Destiny 2 ${type} list: best rolls and perks | Builds Maker`,
    description: `Every ${type} in Destiny 2, newest first. ${list.length} guns with recommended rolls, perks, stats and where to get them.`,
    open: `${site.home}guns?type=${encodeURIComponent(type)}`,
    crumbs: [
      ['Guns', '/guns'],
      [type, typePath(type)],
    ],
    body: html`<h1>${type} list</h1>
      <p class="lead">${list.length} guns, newest first.</p>
      ${part(
        'Exotic',
        list.filter((g) => g.tier === 6),
      )}
      ${part(
        'Legendary',
        list.filter((g) => g.tier !== 6),
      )}`,
  });
}

/** One line for the search result: the top rolls first, since that is what people look up. */
function gunSummary(item, about, gun, builds, where) {
  const top = (mode, p) =>
    p?.pairs[0] && `Best ${mode} roll: ${p.pairs[0][0]} and ${p.pairs[0][1]}.`;
  return [
    `${item.name}${about && ` (${about})`}.`,
    top('PvP', gun.pvp),
    top('PvE', gun.pve),
    !gun.pvp && !gun.pve && gun.frame?.desc,
    builds > 0 && `${plural(builds, 'build')} that ${builds === 1 ? 'uses' : 'use'} it.`,
    where && `${where.title}.`,
  ]
    .filter(Boolean)
    .join(' ');
}

async function itemPage(site, kind, slug) {
  const catalog = await getCatalog(site.env);
  const listed = kind === 'gun' ? (await gunIndex(site.env)).get(slug) : undefined;
  const gun = await gunDetail(site.env, listed);
  const item = Object.hasOwn(catalog.items, slug)
    ? catalog.items[slug]
    : gun && {
        name: listed.name,
        type: listed.type,
        icon: listed.icon,
        weapon: true,
        exotic: listed.tier === 6,
        hashes: gun.hashes,
        builds: [],
      };
  if (!item) {
    // Item names still loading: show what the builds themselves say, but keep it out of search
    const builds = catalog.builds.filter((b) => b.gear.some((g) => slugify(g) === slug));
    const name = builds[0]?.gear.find((g) => slugify(g) === slug);
    if (!name || kind !== 'gun') {
      return undefined;
    }
    return page(site, {
      noindex: true,
      path: `/gun/${slug}`,
      title: `${name} builds | Builds Maker`,
      description: `Builds that use ${name}.`,
      crumbs: [[name, `/gun/${slug}`]],
      body: html`<h1>${name} builds</h1>
        ${openButton(`${site.home}builds`)}
        <h2>Builds</h2>
        ${buildGrid(builds.slice(0, 60))}`,
    });
  }
  const path = itemPath(slug, item);
  if (path !== `/${kind}/${slug}`) {
    return { redirect: path };
  }
  const builds = catalog.builds
    .filter((b) => item.builds.includes(b.id))
    .sort((a, b) => b.best - a.best || newest(a, b));
  const [perks, how] = await Promise.all([
    item.weapon ? countPerks(site.env, item) : { counted: 0, groups: [] },
    lookup(site.env, 'how', item.hashes),
  ]);
  const where = item.hashes.map((h) => how.get(h)).find((w) => w && !/doesn't say/.test(w.title));
  const together = mostUsed(
    Object.fromEntries(
      Object.entries(catalog.items)
        .filter(([s]) => s !== slug)
        .map(([s, i]) => [s, { ...i, builds: i.builds.filter((id) => item.builds.includes(id)) }])
        .filter(([, i]) => i.builds.length),
    ),
  );
  const about = [
    item.exotic && 'Exotic',
    listed?.element,
    item.cls !== undefined && CLASSES[item.cls],
    item.type,
  ]
    .filter(Boolean)
    .join(' ');
  return page(site, {
    path,
    noindex: !builds.length && !worthFinding(listed),
    title: gun
      ? `${item.name} ${gun.pvp || gun.pve ? 'best rolls' : 'perks'}, builds${where ? ' and where to get it' : ''} | Builds Maker`
      : `${item.name} builds${perks.counted ? ', perks' : ''}${where ? ' and where to get it' : ''} | Builds Maker`,
    image: gun?.shot && BUNGIE + gun.shot,
    ...(gun && { open: `${site.home}guns/${slug}` }),
    description: shorten(
      gun
        ? gunSummary(item, about, gun, builds.length, where)
        : `${plural(builds.length, 'Destiny 2 build')} using ${item.name}${about && ` (${about})`}: ${builds
            .slice(0, 3)
            .map((b) => b.title)
            .join(
              ', ',
            )}.${item.weapon && perks.counted ? ' See the perks they use.' : ''}${where ? ` ${where.title}.` : ''}`,
      220,
    ),
    crumbs: listed
      ? [
          ['Guns', '/guns'],
          [listed.type, typePath(listed.type)],
          [item.name, path],
        ]
      : [[item.name, path]],
    data: builds.length > 0 && itemListData(site, `${item.name} builds`, path, builds.slice(0, 60)),
    body: html`<div class="head">
        ${item.icon && html`<img src="${BUNGIE + item.icon}" alt="" width="84" height="84" />`}
        <div>
          <h1 class="${item.exotic ? 'gold' : ''}">${item.name}${gun ? '' : ' builds'}</h1>
          <p class="muted">${about}${gun?.frame && `, ${gun.frame.name}`}</p>
        </div>
      </div>
      ${gun?.frame?.desc && html`<p class="lead">${gun.frame.desc}</p>`}
      ${
        builds.length > 0 &&
        html`<p class="lead">
          ${plural(builds.length, 'build')} on Builds Maker ${builds.length === 1 ? 'uses' : 'use'}
          ${item.name}.
        </p>`
      }
      ${openButton(`${site.home}${gun ? `guns/${slug}` : 'builds'}`)}
      ${gun?.shot && html`<img class="shotbig" src="${BUNGIE + gun.shot}" alt="" width="1140" height="499" />`}
      ${gun && rollSection(gun)}
      ${
        builds.length > 0 &&
        html`<h2>Builds with ${item.name}</h2>
          ${buildGrid(builds.slice(0, 60))}`
      }
      ${
        perks.counted > 0 &&
        html`<h2>${perks.counted > 1 ? 'Most used perks' : 'Perks on that build'}</h2>
          ${perks.counted > 1 && html`<p>Counted from ${perks.counted} builds here, not from the whole game.</p>`}
          <div class="two">
            ${perks.groups.map(
              (g) =>
                html`<section>
                  <h3>${g.type}</h3>
                  <ul class="chips">
                    ${g.perks.map((p) => html`<li><span>${p.icon && html`<img src="${BUNGIE + p.icon}" alt="" loading="lazy" width="28" height="28" />`}${p.name}${perks.counted > 1 && html` <small>${p.n} of ${perks.counted}</small>`}</span></li>`)}
                  </ul>
                </section>`,
            )}
          </div>`
      }
      ${
        where &&
        html`<h2>Where to get ${item.name}</h2>
          <p><strong>${where.title}</strong></p>
          ${
            where.steps.length > 0 &&
            html`<ul>
              ${where.steps.map((s) => html`<li>${s}</li>`)}
            </ul>`
          }
          ${where.gameText && html`<p class="muted">In the game: ${where.gameText}</p>`}
          ${where.unsure && html`<p class="muted">The game only says roughly where this comes from.</p>`}`
      }
      ${gun && perkSection(gun)} ${gun && statSection(gun)}
      ${
        together.length > 0 &&
        html`<h2>Used with it</h2>
          ${itemChips(together.slice(0, 12))}`
      }`,
  });
}

async function creatorPage(site, id) {
  const [person, catalog] = await Promise.all([getCreator(site.env, id), getCatalog(site.env)]);
  const builds = catalog.builds.filter((b) => b.author?.id === id).sort(newest);
  if (!person || !builds.length) {
    return undefined;
  }
  const name = authorName(person);
  const path = `/creator/${id}`;
  // Page text belongs to creators. Someone who stopped being one keeps only their builds.
  const bio = person.creator ? person.bio : '';
  const youtube =
    person.creator && /^https:\/\/(?:www\.)?youtube\.com\//.test(person.youtube ?? '')
      ? person.youtube
      : '';
  return page(site, {
    path,
    // Only people the owner made a creator asked to be found
    noindex: !person.creator,
    title: `${name}'s Destiny 2 builds | Builds Maker`,
    description: shorten(
      `${plural(builds.length, 'Destiny 2 build')} by ${name}: ${builds
        .slice(0, 3)
        .map((b) => b.title)
        .join(', ')}. ${bio ?? ''}`,
      200,
    ),
    open: `${site.home}creators/${id}`,
    crumbs: [[name, path]],
    data: {
      '@type': 'ProfilePage',
      url: site.origin + path,
      mainEntity: {
        '@type': 'Person',
        name,
        ...(bio && { description: bio }),
        ...(youtube && { sameAs: [youtube] }),
      },
    },
    body: html`<h1>${name}</h1>
      ${bio && html`<p class="lead pre">${bio}</p>`}
      <p class="muted">
        ${plural(builds.length, 'build')}${person.followers > 0 && `, ${plural(person.followers, 'follower')}`}
      </p>
      ${openButton(`${site.home}creators/${id}`)}
      ${youtube && html`<p><a href="${youtube}" rel="nofollow ugc noopener">YouTube channel</a></p>`}
      <h2>Builds</h2>
      ${buildGrid(builds.slice(0, 60))}`,
  });
}

/** The video options people fill in, in the game's own order */
const VIDEO = {
  window: 'Window mode',
  vsync: 'Vsync',
  antialiasing: 'Anti-aliasing',
  ssao: 'Ambient occlusion',
  anisotropy: 'Texture anisotropy',
  texture: 'Texture quality',
  shadow: 'Shadow quality',
  dof: 'Depth of field',
  environment: 'Environment detail distance',
  character: 'Character detail distance',
  foliage: 'Foliage detail distance',
  foliageShadows: 'Foliage shadows distance',
  lightShafts: 'Light shafts',
  windImpulse: 'Wind impulse',
  crucible120: '120Hz Crucible',
  motionBlur: 'Motion blur',
  hdr: 'HDR',
  chromatic: 'Chromatic aberration',
  filmGrain: 'Film grain',
};

function setupCard(s) {
  const rows = [
    ['Graphics card', s.gpu],
    ['Processor', s.cpu],
    ['Memory', s.ram && `${s.ram} GB`],
    ['Screen', [s.resolution, s.hz && `${s.hz} Hz`].filter(Boolean).join(', ')],
    ['PvP frame rate', s.fpsPvp && `${s.fpsPvp} fps`],
    ['PvE frame rate', s.fpsPve && `${s.fpsPve} fps`],
    ['Field of view', s.fov],
    ['Render resolution', s.renderRes && `${s.renderRes}%`],
    [s.input === 'Controller' ? 'Controller' : 'Mouse', s.device],
    ['Mouse pad', s.pad],
    ['DPI', s.dpi],
    ['Look sensitivity', s.sens],
    ['ADS sensitivity', s.ads],
    ...Object.entries(VIDEO).map(([k, name]) => [name, s.video?.[k]]),
  ].filter(([, v]) => v);
  return html`<li class="item">
    <div>
      <h3>${s.model || s.gpu || s.platform}</h3>
      <p class="muted">
        ${[s.platform, s.input, s.aim && `${s.aim === 'Both' ? 'wrist and arm' : s.aim.toLowerCase()} aim`, `by ${authorName(s)}`, s.helpful > 0 && `helped ${plural(s.helpful, 'person', 'people')}`].filter(Boolean).join(', ')}
      </p>
      <dl>
        ${rows.map(
          ([k, v]) =>
            html`<dt>${k}</dt>
              <dd>${v}</dd>`,
        )}
      </dl>
      ${s.notes && html`<p class="pre">${s.notes}</p>`}
    </div>
  </li>`;
}

async function setupsPage(site) {
  const setups = await getSetups(site.env);
  if (!setups.length) {
    return undefined;
  }
  const platforms = ['PC', 'PlayStation', 'Xbox'].filter((p) =>
    setups.some((s) => s.platform === p),
  );
  return page(site, {
    path: '/game-setups',
    title: `Destiny 2 settings and setups for ${platforms.join(', ')} | Builds Maker`,
    description: `${plural(setups.length, 'Destiny 2 setup')} from people who play: video settings, frame rates, sensitivity and hardware for ${platforms.join(', ')}.`,
    open: `${site.home}setups`,
    crumbs: [['Setups', '/game-setups']],
    data: {
      '@type': 'CollectionPage',
      name: 'Destiny 2 settings and setups',
      url: `${site.origin}/game-setups`,
    },
    body: html`<h1>Destiny 2 settings and setups</h1>
      <p class="lead">What people here play on, and the settings they use.</p>
      ${openButton(`${site.home}setups`)}
      ${platforms.map(
        (p) =>
          html`<h2>${p}</h2>
            <ul class="grid">
              ${setups.filter((s) => s.platform === p).map(setupCard)}
            </ul>`,
      )}`,
  });
}

export const missingPage = (site, gone) =>
  page(site, {
    noindex: true,
    title: 'Page not found | Builds Maker',
    description: 'This page is not here.',
    body: html`<h1>${gone ? 'This build was taken down' : "That page isn't here"}</h1>
      <p class="lead">
        ${gone ? 'It is no longer on Builds Maker.' : "It's probably in a loot pool that got sunset. Or the link has a typo."}
      </p>
      <div class="actions">
        <a class="go" href="/">See the builds</a>
        <a href="/guns">All guns</a>
        <a href="${site.home}search">Search</a>
      </div>`,
  });

/** Returns html, { redirect }, { status }, or undefined when there is nothing at that address. */
/** Where shared links to the Exotic Wheel go, so the app that shows them has a picture. */
async function wheelPage(site) {
  const week = await thisWeek(site.env);
  const name = week?.items.map((i) => i.name).join(' or ');
  return page(site, {
    path: '/exotic-wheel',
    noindex: true,
    title: name ? `Build around ${name} | Exotic Wheel` : 'Exotic Wheel | Builds Maker',
    description: name
      ? `This week's Exotic Wheel pick is ${name}. Post a build that uses it.`
      : 'Spin for a Destiny 2 exotic, then make a build around it.',
    ...(await previewFor(site, 'x', week?.id)),
    open: `${site.home}wheel`,
    body: html`<h1>Exotic Wheel</h1>
      ${
        week
          ? html`<p class="lead">This week, build around <b>${name}</b>.</p>
              ${week.rules && html`<p>${week.rules}</p>`}
              <p>Post your build by ${day(week.ends)}. Votes pick the top 5.</p>
              ${openButton(`${site.home}challenge`, 'See the challenge')}`
          : html`<p class="lead">Spin for an exotic, then make a build around it.</p>`
      }
      ${openButton(`${site.home}wheel`, 'Spin the wheel')}`,
  });
}

/** The same words as in the app: src/app/learn/content.json */
function startPage(site) {
  return page(site, {
    path: '/new-to-destiny',
    title: 'New to Destiny 2? Start here | Builds Maker',
    description:
      'Answer 3 quick questions and get an easy Destiny 2 build, what to do first, and short guides in plain English.',
    open: `${site.home}start`,
    body: html`<h1>New to Destiny 2?</h1>
      <p class="lead">Three quick questions, then an easy build and what to do first.</p>
      ${openButton(`${site.home}start`, 'Start here')}
      <h2>Learn the basics</h2>
      <ul>
        ${LEARN.map(
          (p) => html`<li><a href="/learn/${p.id}">${p.title}</a>. ${p.description}</li>`,
        )}
      </ul>`,
  });
}

function learnPage(site, id) {
  const p = LEARN.find((x) => x.id === id);
  if (!p) {
    return undefined;
  }
  return page(site, {
    path: `/learn/${p.id}`,
    title: `${p.title}: Destiny 2 for beginners | Builds Maker`,
    description: p.description,
    article: true,
    crumbs: [
      ['New to Destiny', '/new-to-destiny'],
      [p.title, ''],
    ],
    open: `${site.home}learn/${p.id}`,
    body: html`<h1>${p.title}</h1>
      <p class="muted">Updated ${day(Date.parse(`${p.updated}T12:00:00Z`))}</p>
      <p class="lead">${p.intro}</p>
      ${p.sections.map(
        (s) =>
          html`<h2>${s.h}</h2>
            ${(s.p ?? []).map((x) => html`<p>${x}</p>`)}
            ${
              s.list &&
              html`<ul>
                ${s.list.map((x) => html`<li>${x}</li>`)}
              </ul>`
            }`,
      )}
      <h2>More basics</h2>
      <ul>
        ${LEARN.filter((x) => x !== p).map(
          (x) => html`<li><a href="/learn/${x.id}">${x.title}</a></li>`,
        )}
      </ul>
      <p class="muted">
        Checked against Bungie's own guides:
        ${p.sources.map(
          ([name, url], i) => html`${i > 0 && ', '}<a href="${url}" rel="noopener">${name}</a>`,
        )}.
      </p>
      ${openButton(`${site.home}start`, 'Get a starter build')}`,
  });
}

/** Where shared links to a week's results go. */
async function topFivePage(site, id) {
  const week = await topFive(site.env, id || undefined);
  if (!week) {
    return undefined;
  }
  const open = `${site.home}challenge/${week.id}`;
  return page(site, {
    path: `/top-5/${week.id}`,
    noindex: true,
    title: `Top 5 builds: ${week.title} | Builds Maker`,
    description: week.builds.length
      ? shorten(`The top 5: ${week.builds.map((b) => `${b.title} ${b.version}`).join(', ')}.`, 220)
      : 'Nobody placed that week.',
    ...(await previewFor(site, 't', week.id)),
    open,
    body: html`<h1>Top 5 builds: ${week.title}</h1>
      <p class="lead">Built around ${week.items.map((i) => i.name).join(' or ')}.</p>
      <ol>
        ${week.builds.map(
          (b) =>
            html`<li value="${b.place}">
              <a href="${buildPath(b)}">${b.title} ${b.version}</a> by ${authorName(b)}
            </li>`,
        )}
      </ol>
      ${openButton(open, 'See the full results')}`,
  });
}

export async function route(site, path, query) {
  const [, a, b, c, ...rest] = path.split('/');
  if (rest.length) {
    return undefined;
  }
  if (path === '/') {
    return homePage(site);
  }
  if (path === '/all-builds') {
    return allBuildsPage(site, Number(query.get('page') ?? 1));
  }
  if (path === '/new-to-destiny' || path === '/learn') {
    return path === '/learn' ? { redirect: '/new-to-destiny' } : startPage(site);
  }
  if (a === 'learn' && c === undefined) {
    return learnPage(site, b);
  }
  if (path === '/exotic-wheel') {
    return wheelPage(site);
  }
  if (a === 'top-5' && c === undefined && /^[\w-]{0,32}$/.test(b ?? '')) {
    return topFivePage(site, b);
  }
  if (path === '/game-setups') {
    return setupsPage(site);
  }
  if (a === 'b' && /^[\w-]{1,32}$/.test(b ?? '')) {
    return buildPage(site, b, c);
  }
  if ((a === 'gun' || a === 'exotic') && c === undefined && /^[a-z\d-]{1,60}$/.test(b ?? '')) {
    return itemPage(site, a, b);
  }
  if (a === 'guns' && c === undefined && /^(?:[a-z\d-]{1,60})?$/.test(b ?? '')) {
    return gunsPage(site, b);
  }
  if (a === 'creator' && c === undefined && /^\d{1,20}$/.test(b ?? '')) {
    return creatorPage(site, b);
  }
  return listPage(site, path);
}

/** Every address search engines should know, and when it last changed. */
export async function indexable(site) {
  const [catalog, setups, guns] = await Promise.all([
    getCatalog(site.env),
    getSetups(site.env),
    gunIndex(site.env),
  ]);
  const latest = (list) => Math.max(START, ...list.map((b) => b.updated));
  const byId = new Map(catalog.builds.map((b) => [b.id, b]));
  return [
    ['/', latest(catalog.builds)],
    ...catalog.builds.filter((b) => b.good).map((b) => [buildPath(b), b.updated]),
    ...[...lists(catalog)]
      .filter(([path, l]) => l.canonical === path)
      .map(([path, l]) => [path, latest(l.builds)]),
    ...Object.entries(catalog.items).map(([slug, i]) => [
      itemPath(slug, i),
      latest(i.builds.map((id) => byId.get(id))),
    ]),
    ...(guns.size ? [['/guns', GUNS]] : []),
    ...[...new Set([...guns.values()].map((g) => g.type))].map((t) => [typePath(t), GUNS]),
    ...[...guns.values()]
      .filter((g) => worthFinding(g) && !Object.hasOwn(catalog.items, g.slug))
      .map((g) => [`/gun/${g.slug}`, GUNS]),
    ['/new-to-destiny', Math.max(...LEARN.map((p) => Date.parse(p.updated)))],
    ...LEARN.map((p) => [`/learn/${p.id}`, Date.parse(p.updated)]),
    ...creatorsIn(catalog).map((c) => [`/creator/${c.id}`, c.updated]),
    ...(catalog.builds.length > FRONT ? [['/all-builds', latest(catalog.builds)]] : []),
    ...(setups.length ? [['/game-setups', latest(setups)]] : []),
  ];
}

export async function feed(site) {
  const { builds } = await getCatalog(site.env);
  const list = [...builds].sort(newest).slice(0, 30);
  const time = (ms) => new Date(ms).toISOString();
  return html`<?xml version="1.0" encoding="utf-8"?>
    <feed xmlns="http://www.w3.org/2005/Atom">
      <title>New Destiny 2 builds on Builds Maker</title>
      <id>${site.origin}/</id>
      <link href="${site.origin}/" />
      <link rel="self" type="application/atom+xml" href="${site.origin}/feed.xml" />
      <updated>${time(Math.max(START, ...list.map((b) => b.updated)))}</updated>
      ${list.map(
        (b) =>
          html`<entry>
            <title>${b.title} ${b.version}</title>
            <id>${site.origin}/b/${b.id}</id>
            <link href="${site.origin + buildPath(b)}" />
            <published>${time(b.created)}</published>
            <updated>${time(b.updated)}</updated>
            <author><name>${authorName(b.author)}</name></author>
            <summary>${b.summary}</summary>
          </entry> `,
      )}</feed
    >`;
}
