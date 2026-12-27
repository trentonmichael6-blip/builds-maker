# Builds Maker

Build, rank and equip your Destiny 2 loadouts.

Live site: https://trentonmichael6-blip.github.io/builds-maker/

Builds Maker is made from [Destiny Item Manager](https://github.com/DestinyItemManager/DIM), which is open source under the MIT license (see `LICENSE.md`). It is a separate project and the DIM team does not run or support it.

## What is different from DIM

- Inventory page laid out like the in-game character screen (`src/app/inventory-page/BuildsMakerStores.tsx`)
- Tier list that scores your loadouts from 1 to 100 (`src/app/tiers`)
- Community builds with votes and comments (`src/app/community`), and a wishlist that says where to farm each item (`src/app/wishlist-tab`)
- Match log that tracks each build version's real matches (`src/app/matches`), and share cards (`src/app/share-card`)
- Its own menu, theme, name and logo
- No analytics or error tracking
- No DIM Sync. Loadouts, tags and settings stay in your browser. Use Settings to download or import a backup.

## Setup

1. Register an app at https://www.bungie.net/en/Application
   - OAuth client type: Confidential
   - Redirect URL: `https://trentonmichael6-blip.github.io/builds-maker/return.html`
   - Origin header: `https://trentonmichael6-blip.github.io`
2. Add five repository secrets under Settings, Secrets and variables, Actions:
   - `WEB_API_KEY`, `WEB_OAUTH_CLIENT_ID` and `WEB_OAUTH_CLIENT_SECRET`, from the Bungie app
   - `CLOUDFLARE_ACCOUNT_ID`
   - `CLOUDFLARE_API_TOKEN`, with the account permissions Workers Scripts Edit and D1 Edit
3. Under Settings, Pages, set the source to GitHub Actions.
4. Push to `main`, or run the "Publish site" workflow.

### Community server

Signing in, posting, votes and comments need the small server in `server/`, a Cloudflare Worker with a D1 database. The workflow creates the database, publishes the server and points the site at it. To give yourself the hide and ban buttons, set the repository variable `ADMIN_ID` to your Bungie.net membership ID.

### Keys

`WEB_API_KEY` and `WEB_OAUTH_CLIENT_ID` end up inside the published JavaScript, the same way DIM ships its own. Use an app registration made only for this site.

`WEB_OAUTH_CLIENT_SECRET` never does. The workflow stores it as an encrypted secret on the Cloudflare server, and the site asks that server for sign-ins and refreshes. Before anything goes out, `scripts/check-secrets.mjs` searches the finished site for the client secret and the Cloudflare token and stops the publish if it finds either.

To replace the client secret, make a new one on Bungie.net, update the repository secret and run the "Publish site" workflow. New sign-ins don't work from the moment the old one stops until that run has published the server.

## Run it locally

`pnpm install`, then `BUILDS_API_URL=https://localhost:8445 pnpm start`, then open https://localhost:8080.

Signing in needs the server too. In `server/`, run `npm ci`, then `node dev.mjs` with `SITE_ORIGIN=https://localhost:8080`, `BUNGIE_ORIGIN=https://www.bungie.net` and the three Bungie values set. Leave the last four out for a made-up sign-in.

Fan-made. Not affiliated with Bungie. Destiny content and images belong to Bungie.
