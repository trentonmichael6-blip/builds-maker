# Builds Maker

Build, rank and equip your Destiny 2 loadouts.

Live site: https://trentonmichael6-blip.github.io/builds-maker/

Builds Maker is made from [Destiny Item Manager](https://github.com/DestinyItemManager/DIM), which is open source under the MIT license (see `LICENSE.md`). It is a separate project and the DIM team does not run or support it.

## What is different from DIM

- Inventory page laid out like the in-game character screen (`src/app/inventory-page/BuildsMakerStores.tsx`)
- Tier list that scores your loadouts from 1 to 100 (`src/app/tiers`)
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

The three values end up inside the published JavaScript, the same way DIM ships its own. Use an app registration made only for this site.

## Run it locally

`pnpm install`, then `pnpm start`, then open https://localhost:8080.

Fan-made. Not affiliated with Bungie. Destiny content and images belong to Bungie.
