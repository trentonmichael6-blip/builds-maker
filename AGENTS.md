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
  - Site: `sign-in`, `sync`, `notify`, `owner`, `sounds`
- `src/app/shell/`: header, bottom bar, privacy page, and `Destiny.tsx`, which has the signed-in routes.
- `server/`: the community server, a Cloudflare Worker with a D1 database.
  - `src/worker.js` routes the API. The other files in `src/` each handle one feature.
  - `src/public/` makes the plain pages for search engines. See `server/SEARCH.md`.
  - `schema.sql` is the database. `deploy.mjs` publishes it all. `dev.mjs` runs it locally.
- `scripts/`: makes the small item database (`/lite/`) that lets pages load without Bungie's full one,
  and the wheel's list of exotics.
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
VERSION=0.0.1 WEB_API_KEY=x WEB_OAUTH_CLIENT_ID=1 WEB_OAUTH_CLIENT_SECRET=x \
  PUBLIC_PATH=/builds-maker/ PR_BUILD=1 BUILDS_API_URL=https://localhost:8445 pnpm build:release
```

`node dev.mjs`, run inside `server/`, starts the community server on port 8445 with a fake Bungie
sign-in. Tokens `a` (admin) and `b` are the two test people. Set `SITE_ORIGIN` to the address the site
runs on.

Look at changed pages in a browser at desktop and phone width (390px), signed in and signed out.

## Publish

Pushing to `main` runs the tests, then publishes the server and the site. There is no staging copy.
Watch the "Publish site" run until it passes, then check the live page. The first load after a publish
can show the old copy. Load it a second time.

The same workflow, tests included, runs daily to pick up new items from Bungie. Many of DIM's tests
use Bungie's live item list, so new items can make one fail without any change here.

## Things that will trip you up

- `*.m.scss.d.ts` files are generated and committed. After adding a class, the first build fails with
  type errors and the second passes.
- `schema.sql` only has `CREATE ... IF NOT EXISTS`, and it runs against the live database on every
  publish. Changing a table there does nothing. Add a new table instead.
- A new file in `server/src/` must be added to the list in `server/deploy.mjs`. Files in
  `server/src/public/` are picked up by themselves.
- The server runs on Cloudflare's free plan: about 10 ms of CPU and 50 outside requests per call. Keep
  batches small.
- Any change to what we store, where it goes or how long it stays must update the Privacy page
  (`src/app/shell/Privacy.tsx`) and its date in the same commit. That covers database tables, browser
  storage, new outside services and logs. New per-person data also goes in the download and the erase
  (`server/src/account.js`), and in the test that looks for anything left behind.
- Addresses that end in a number, like `/ep12`, are short links. Don't give a page such a name.
- Jest's stand-in for `crypto.getRandomValues` only gives 0 to 255. Tests of random picks need Node's
  `webcrypto`.
- Links between pages are relative (`../builds`), so they work signed in and signed out.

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
- Don't post, vote or comment as the owner, or change gear in their game, unless they ask for that
  exact thing.
