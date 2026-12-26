# Getting found on Google and Bing

The community server also has plain web pages for search engines: builds, guns, exotics, classes,
activities, creators and setups. They are at the server's address, which the "Publish the community
server" step prints on every deploy (`https://builds-maker-api.<name>.workers.dev`).

You do this once. It takes about ten minutes, and it's free.

## Google

1. Open <https://search.google.com/search-console> and sign in with Google.
2. Pick **URL prefix**, paste the server's address, and press Continue.
3. Open **HTML tag** and copy the tag. Leave that tab open.
4. On GitHub, open the repo's Settings, then Secrets and variables, Actions, **Variables**.
5. Add a variable named `GOOGLE_SITE_VERIFICATION` and paste the tag (or just its code).
6. Open the Actions tab, pick **Publish site**, press **Run workflow**, and wait for the green check.
7. Go back to Search Console and press **Verify**.
8. Open **Sitemaps**, type `sitemap.xml`, and press Submit.

## Bing

1. Open <https://www.bing.com/webmasters> and sign in.
2. Pick **Import from Google Search Console**. That is all.
3. If you'd rather not link them: add the site by hand, pick **HTML Meta Tag**, save it as a variable
   named `BING_SITE_VERIFICATION`, run **Publish site** again, press Verify, and submit
   `sitemap.xml`.

Google can take days or weeks to show new pages, and it doesn't promise to show all of them. Real
builds with good write-ups help the most.

Keep both variables. Removing them undoes the verification.

## For whoever works on this

- Pages are in `src/public/`. Every value in an `` html`...` `` template is escaped.
- When `src/app/community/starters.json` changes, run `node server/make-starters.mjs <lite folder>`.
  A test fails until you do.
- With your own domain, set the `PUBLIC_URL` variable in the deploy step so every page has one address.
