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
2. Add three repository secrets under Settings, Secrets and variables, Actions: `WEB_API_KEY`, `WEB_OAUTH_CLIENT_ID`, `WEB_OAUTH_CLIENT_SECRET`.
3. Under Settings, Pages, set the source to GitHub Actions.
4. Push to `main`, or run the "Publish site" workflow.

### Community server

Posting, votes and comments need the small server in `server/`, a Cloudflare Worker with a D1 database. Add two more repository secrets and run the workflow again. It creates the database, publishes the server and points the site at it.

- `CLOUDFLARE_ACCOUNT_ID`
- `CLOUDFLARE_API_TOKEN`, with the account permissions Workers Scripts Edit and D1 Edit

Without them the site still works, and builds are saved as drafts in the browser. To give yourself the hide and ban buttons, set the repository variable `ADMIN_ID` to your Bungie.net membership ID.

The three Bungie values end up inside the published JavaScript, the same way DIM ships its own. Use an app registration made only for this site.

## Run it locally

`pnpm install`, then `pnpm start`, then open https://localhost:8080.

Fan-made. Not affiliated with Bungie. Destiny content and images belong to Bungie.
