# Builds Maker

A Destiny 2 site for making, ranking, sharing and equipping loadouts. It is a fork of Destiny Item
Manager (DIM, MIT license) with community builds added on top: people post builds, vote, comment,
and see how each build does in real matches. Setup steps and the live link are in `README.md`.

This repo is public. Never commit names, account or membership IDs, gamer tags, paths from anyone's
computer, inventory data, keys or tokens.

## Goals

- A better DIM with a build site inside it, in the spirit of MOBAFire and Reddit.
- Fast and good on a phone: feels like an app, installable, with a TikTok-style way to scroll builds.
- Useful before signing in, so new people and search engines can find builds.
- Send people to the owner's YouTube channel and give him things to film: spin an exotic, people post
  builds around it, votes pick a top 5, he tests them in a video. Other creators come second.
- On the move to a custom domain on Netlify, provision TLS and force HTTPS there. Redirect old
  public links permanently to the corresponding HTTPS pages, preserving paths and safe queries.
  Keep a redirect page on GitHub Pages for old /builds-maker/ links, including hash routes.
  Update OAuth callbacks, CORS, canonical URLs, share links and sitemaps before the switch.
  Never redirect cleartext credentials or writes. Require Secure on any future cookies.
- Later: the owner's own domain, hosted on Netlify. Search Console waits until then.
- Later: a way to support the site (see Limits).

## Layout

- `src/app/`: the site. React 19, TypeScript, Redux, CSS modules, built with Rspack. Most folders are
  DIM's. Ours:
  - Builds: `community`, `post`, `results` (real match stats), `challenge` (weekly, picks a top 5), `tested`
    (its results pages), `share-card`, `scroll`,
    `wishlist-tab`, `build-finder`
  - Gear and play: `guns`, `goals`, `drops`, `today`, `armor-picker`, `matches`, `tiers`, `setups`,
    `inventory-page`
  - Channel: `wheel` (the Exotic Wheel), `traffic` (the owner's videos on the home pages, short links,
    totals, creators' videos), `episode` (text for a video's page), `show` (a build with no menus, for
    recording)
  - Recording and viewers: `overlay` (a see-through page for OBS, fed by the test sessions in `matches`),
    `thumbnail`, `versions` (what changed in each version of a build), `ideas` (builds people want the
    owner to play), `beat` (a score to beat, checked with Bungie), `bugs` (bug reports)
  - Site: `forms` (every form uses it), `site-search`, `cookies` (what is saved and what needs a yes), `sign-in`, `sync`, `notify`, `owner`, `sounds`
- `src/app/shell/menu.ts`: every menu comes from here. The main menu stays at Builds, Exotic Wheel, Guns, My
  Loadouts, New to Destiny and More. A new page joins a family there, which gives it a tab under the header
  (`Tabs.tsx`), and not a menu link of its own. `needs` keeps a page out of the menus until `/hub` says it has
  something on it.
- `src/app/shell/`: header, bottom bar, privacy page, and `Destiny.tsx`, which has the signed-in routes.
- `server/`: the community server, a Cloudflare Worker with a D1 database.
  - `src/worker.js` routes the API. The other files in `src/` each handle one feature.
  - `src/https.js` moves http pages to https and refuses every other http request.
  - `src/signin.js` gets and refreshes Bungie sign-ins, because only the server has the client secret.
    Never store or log a code or token there, not even in an error.
  - `src/guard.js` has the limits per minute for every change, the link and spam checks, and the safety headers.
    Anything new that others can read goes through `checkLinks`. A new route that changes something
    needs a test as the wrong person, like the ones in `test/guard.test.js`.
  - `src/public/` makes the plain pages for search engines. See `server/SEARCH.md`.
  - `schema.sql` is the database. `deploy.mjs` publishes it all. `dev.mjs` runs it locally.
- `scripts/`: makes the small item database (`/lite/`) that lets pages load without Bungie's full one,
  and the wheel's list of exotics. `check-secrets.mjs` stops a publish that has a secret key in it.
  `check-links.mjs` stops a publish that has a broken link between our pages. `icons.mjs` makes every tab and app icon from `icons/icon.svg`. `check-https.mjs` asks the live http:// addresses after a publish.
- `.github/workflows/deploy.yml`: publishes everything.

## Test

Use Node 24. A few tests fail on older versions.

The publish workflow checks the types and runs every test first. If one fails, nothing is published
and the old site stays up. It doesn't run the linters. Run these before pushing, so you find out
first:

```sh
pnpm install
pnpm typecheck
NODE_OPTIONS=--experimental-vm-modules npx jest src/app/results   # the folders you changed
npx eslint src/app/results
npx prettier --check src/app/results server
cd server && npm ci && npm test
```

Then do a release build. It needs these set, and stand-in values are fine for a test:

```sh
VERSION=0.0.1 WEB_API_KEY=x WEB_OAUTH_CLIENT_ID=1 PUBLIC_PATH=/builds-maker/ PR_BUILD=1 \
  BUILDS_API_URL=https://localhost:8445 pnpm build:release
```

`node dev.mjs`, run inside `server/`, starts the community server on port 8445 with a fake Bungie
sign-in. Tokens `a` (admin) and `b` are the two test people. Set `SITE_ORIGIN` to the address the site
runs on.

Look at changed pages in a browser at desktop and phone width (390px), signed in and signed out.

## Publish

Pushing to `main` runs the tests, then publishes the server and the site. There is no staging copy.
Watch the "Publish site" run until it passes, then check the live page. The first load after a publish
can show the old copy. Load it a second time.

To undo a bad publish, revert the commit and push. Cloudflare can put the database back to any minute of
the last 7 days (`wrangler d1 time-travel restore`, free plan). That undoes everyone's posts since then,
so only the owner decides it.

The same workflow, tests included, runs daily to pick up new items from Bungie. Many of DIM's tests
use Bungie's live item list, so new items can make one fail without any change here.

## Things that will trip you up

- `*.m.scss.d.ts` files are generated and committed. After adding a class, the first build fails with
  type errors and the second passes.
- `schema.sql` only has `CREATE ... IF NOT EXISTS`, and it runs against the live database on every
  publish. Changing a table there does nothing. Add a new table instead.
- A new file in `server/src/` must be added to the list in `server/deploy.mjs`. Files in
  `server/src/public/` are picked up by themselves.
- When sign-in fails on our side, answer with 429 or 5xx. The site signs people out on Bungie's own
  errors and on 401 and 403.
- The server runs on Cloudflare's free plan: about 10 ms of CPU and 50 outside requests per call. Keep
  batches small.
- Any change to what we store, where it goes or how long it stays must update the Privacy page
  (`src/app/shell/Privacy.tsx`) and its date in the same commit. That covers database tables, browser
  storage, new outside services and logs. New per-person data also goes in the download and the erase
  (`server/src/account.js`), and in the test that looks for anything left behind.
- Addresses that end in a number, like `/ep12`, are short links. Don't give a page such a name.
- Jest's stand-in for `crypto.getRandomValues` only gives 0 to 255. Tests of random picks need Node's
  `webcrypto`.
- Forms use `Form` and `Send` from `src/app/forms`, never a bare `<form>`. Give each box a `name`, so
  the server can say which one is wrong (`fail(400, words, 'name')`). Keep the send button pressable.
  Use `useKept` for longer words people type.
- Loading, empty and "didn't work" all use `Waiting`, `Empty` and `Problem` from `app/dim-ui/State`. Say what is
  missing in plain words, and give `Problem` an `onRetry`.
- Text size and tap size come from `--text` (14px, 16px on phones) and `--tap` (40px, 44px on phones) in
  `main.scss`. Page titles are 36px and section titles 22px, both in Archivo Narrow. Each
  page has one filled button at most in its first screen.
- Ask "are you sure" only when something can't be undone. Otherwise do it and call `showUndo`.
- A new page that needs a sign-in goes in the list in `src/app/sign-in/PublicPages.tsx`, or signed-out
  people get the 404 page. A page worth finding also goes in `src/app/site-search/pages.ts`.
- When the words on the Privacy, Terms or FAQ page change, a test asks for a new date in
  `src/app/shell/page-dates.ts`.
- Links between pages are relative (`../builds`), so they work signed in and signed out.
- My Loadouts is split into PvP and PvE. The choice is the `#PvP` and `#PvE` tags in the loadout's notes, so it
  syncs, exports and goes through DIM links. `loadout/modes.ts` reads and changes them, falls back to your posted
  build with the same gear, and tucks "Wishlist" loadouts under their build. `#Made_for_me` adds that label.
- Loadouts, tags and settings are saved as one lump per browser. `dim-api/two-tabs.ts` merges what other open
  tabs saved, so never write that lump with a plain `set`. Sync takes turns between tabs for the same reason.
- Settings are in six groups in `settings/SettingsPage.tsx`. Add one with `card(group, words, help, control)`.
  Its search reads the visible text by itself, and `words` is for other names people use.
- `inventory-page/GearSize.tsx` is the Comfortable or Compact switch. `vendors/for-you.ts` decides which vendors
  come first.

## The owner's rules

Site:

- Signed-out people can look at everything public. They can't post, comment, vote or equip.
- The wheel's pick is fair and made before it moves. Only the owner's spin can become a challenge.
- The owner can enter a challenge but never places. Ties: more upvotes, then who entered first.
- Scores for tested builds stay private until the week has a video link, so the site spoils nothing.
- Scores to beat come from Bungie's match reports, never typed in. Tries need the same mode, a full
  match, and one played after the score was set.
- Bug reports hold no account, address or name. The browser and the server both clean them.
- A picture someone adds in the thumbnail maker never leaves their browser.
- Visits and clicks are counted as totals only. Never store anything about one visitor.
  - `src/app/traffic/visit.ts` sends one beacon per visit and per build, `server/src/stats.js` adds them to
    `counts` and answers the Owner page. No IDs, no full referrer, nothing saved for visitors, keys only from
    fixed lists or rows that exist. The owner is skipped (`bm-owner`). A new total needs a new line in the
    Privacy page.
  - The server's own pages (`/b/...`) count in `visitPage` and drop `utm_` tags with a redirect.
- Discord: `server/src/discord.js`. A Cloudflare clock runs `tick` every 10 minutes and posts what is new:
  wheel spins, a last-day reminder, the top 5, and entries in `server/src/updates.js` (add one for each big
  update). Bug reports go to a private channel. Webhook addresses are GitHub secrets
  (`DISCORD_NEWS_WEBHOOK`, `DISCORD_BUGS_WEBHOOK`). Never print, log or return them.
  Anything a person typed goes through `safe` or `block`, `allowed_mentions` stays empty, and no player names
  are sent. Nothing may wait on Discord or fail because of it.
- New players: `src/app/learn`. `content.json` holds the guides. Write only what Bungie's own pages or data
  confirm, in plain words. After a change set `updated`, run `node scripts/learn.mjs`, and commit the server
  copy. `checked` holds fingerprints of the game data (`scripts/basics.mjs`). When Bungie changes it, the
  Owner page lists the guides to read again; fix them, then copy the new values from `lite/basics.json`.
  `words.ts` has the one-line meanings. "Beginner friendly" (`server/src/beginner.js`) is asked for by the
  author, blocked for raid, dungeon and rare gear, and needs the owner's yes. "Free to play" only shows when
  nothing in the build needs an expansion. Never make example builds: no build means "coming soon".
- Titles and badges (`src/app/badges`, `server/src/badges.js`, the list in `badge-list.js`): earned from the
  database only, never from the browser. They are checked after a post, on the Badges page, and ten people at
  a time on the clock. All new ones make one notification. The art is drawn in `BadgeArt.tsx`. Never add one
  for paying, and don't use Bungie's emblems or seals.
- Remixes (`src/app/remix`, `server/src/remix.js`): Remix makes a draft in the browser. The credit row in
  `remixes` is written when it's posted and never changes. `isDifferent` on the server and `realChanges`
  in the browser decide if something really changed. Deleting the original blanks its gear in that row.
- Reporting someone in the game is Bungie's job. `src/app/report-player` only links there, and all its addresses
  are in `bungie-links.ts`. Never send a report, save who it was about, or show a list, count or "cheater" label.
  A post that calls a named person a cheater is hidden at its first report (`server/src/accuse.js`).
- One way to YouTube per page: `HomeTop` on Builds and Today, `WatchButton` under a page's own video, else
  `WatchBar` at the end. Never on pages where people write a post, and no pop-ups.
- The owner's name and channel come from the database, never from the code.
- Only the person who posted a build can edit it.
- No starter or made-up builds. Every build on the site comes from a real person.
- Only YouTube videos play on a build's page, and only creators can add a video. YouTube's player loads
  only after someone presses play.
- Loadouts keep working with DIM.

Builds made for the owner:

- Hunter only.
- Read the owner's current inventory again before every new build or change. Don't reuse an old copy.
- Each build has a main version, named with a number ("Name 1.0"), that works with gear they own now.
- Each build also has a dream version, and only that one is labeled "Wishlist".
- Skip Wishlist loadouts when checking their loadouts, unless testing shows a problem with the build.
- PvE builds are about a playstyle, not only a weapon type.

Working together:

- After every change, add it to the owner's change log in Google Docs, so any assistant can pick up
  from there. Ask for the link if you don't have it.
- Keep replies short and in plain words.

## Limits

These come from Bungie's terms, licenses and safety, not from taste:

- No charging, ads, tips or donations until Bungie agrees in writing. The support page stays hidden
  while `SUPPORT_URL` is unset.
- Don't copy code from D2ArmorPicker. Its AGPL license doesn't fit this repo. Ideas are fine.
- Keys and tokens go in GitHub secrets. Never ask for them in chat.
- Everything is https only. Links people post must start with https://. Never redirect an http request
  that signs in, posts or sends private data. Refuse it. Any cookie must be `Secure` (there are none).
  Local testing on localhost is the only exception.
- When the site moves to the owner's own domain on Netlify:
  - Force HTTPS there and check it: `http://` on the domain, with and without `www`, must answer 301 to
    `https://`.
  - Redirect the old links permanently, keeping the rest of the address. On GitHub Pages, set the custom
    domain and keep "Enforce HTTPS" on, so old `github.io` links lead to the new domain. Old
    `workers.dev` pages should move to their new address too.
  - Add the new https address to the Bungie app's redirect and origin, and to `SITE_ORIGIN` and `SITE_URL`.
  - Browser storage doesn't move between domains, so tell people to turn sync on or back up first.
  - Give the new domain its own Strict-Transport-Security header, starting short again.
- Security:
  - The server decides who may do what. Hiding a button is never enough.
  - Values go into SQL with `?`, never inside the text. Only fixed names from our own code may be.
  - `src/index.html` and `src/return.html` list every address the site may load from or send to. A new
    outside service needs a line there. No inline scripts: put them in a file.
  - The debug and mock inventory pages are for local builds only.
  - Steps from others in `.github/workflows/` are pinned to an exact commit. Keep it that way.
  - GitHub Pages can't send our own headers. On Netlify, send the same Content-Security-Policy as a
    header with `frame-ancestors 'none'` added, plus the headers in `SAFE` and a Referrer-Policy.
- Cookies and tracking: anything new that tracks people, saves data in the browser or loads from another
  service goes through `src/app/cookies/` before it ships.
  - Decide if it is necessary (the site can't do what someone asked without it) or optional, and tell
    the owner. If unsure, it is optional.
  - Necessary: add it to `list.ts`, which the Privacy page shows. A test fails if a saved name is
    missing there.
  - Optional: add it to `consent.ts` and `CookieSettings.tsx`. It must not load or save anything until
    `useConsent` says yes, must stop when turned off, and must stay off in recording mode (`show`) and
    the stream overlay. Nothing may be blocked for people who say no.
  - YouTube is the only optional thing, so each video asks and there is no banner. With a second one,
    build a small banner with "Accept", "Reject" and "Choose": Accept and Reject the same size, no
    pre-ticked boxes, not over the bottom bar.
- Every image needs alt text, and tests fail without it. Use the item's real name, a video's title, or
  what a picture shows, in under about 125 characters and without "image of". Use `alt=""` when the
  same words are already next to it, or it's only decoration. Never show "undefined", a file name or an
  ID. `ItemIcon` and `DefItemIcon` use the item's name by themselves. Pass them `alt=""` next to a name.
  A button with only an icon needs a label that says what it does. If people can ever upload pictures
  to the site, let them write the alt text, with a good default.
- Pictures: our own go in `src/images` or `icons`, as SVG for simple shapes and WebP for the rest, sized
  for where they show (twice that for sharp screens). Aim for under 200 KB for large ones and 50 KB for
  small ones. Social previews stay JPG. `scripts/images.mjs` packs them tighter on publish, drops hidden
  data and warns about big ones. Keep an original outside the site before replacing artwork. Never copy
  or re-host Bungie's or YouTube's pictures. Give every picture a width and height. The main one at the
  top loads right away with `fetchPriority="high"`, and the rest with `loading="lazy"`.
- `WEB_OAUTH_CLIENT_SECRET` goes only to the server. Never give it to the site's build or code. Any
  other secret the workflow gets belongs in the list in `scripts/check-secrets.mjs` too.
- Don't post, vote or comment as the owner, or change gear in their game, unless they ask for that
  exact thing.
