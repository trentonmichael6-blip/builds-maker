# HTTPS rollout

## First release

- Check GitHub Pages → Enforce HTTPS. Do not add a Cloudflare redirect rule before the Worker.
  A blanket redirect would replay requests the Worker must refuse. Keep the production API URL
  and all OAuth callbacks on HTTPS. HTTP rejection cannot protect data already sent in cleartext.
- Publish the reviewed patch with a five-minute HSTS lifetime. Keep the policy host-only.
- Use a fresh client without HSTS to inspect raw HTTP. Expect the main site to redirect permanently.
  The Worker must send 301 and the same HTTPS address for public pages, including
  /all-builds?page=2. Only that public query format is supported. Check the sitemap, robots,
  a build URL, a gun and the feed. Check HTTP /auth and /me, empty POST /builds and a GET
  with a dummy Authorization header. Expect 403, no Location and no reflected input.
  Never send actual credentials or personal data over HTTP.
- Check HTTPS for a successful page, a missing page, preflight and API calls. Look for
  Strict-Transport-Security with max-age=300, no subdomain directive and no preload.
  Check canonical tags and every sitemap location for HTTPS. Verify the content policy in the
  rendered app, OAuth return page and public build page. Check for mixed content in DevTools.
- On desktop and a phone, load twice to update the service worker. Try signed-out browsing,
  Bungie sign-in, an approved test post, copying a build, opening it signed out, a creator
  profile, a regular video and a Short. Check the thumbnail before playing and the player
  after tapping. Confirm cleartext video and profile links are rejected. Use an authorized
  test account and post only content approved for public display.

## Saved links

Run node server/upgrade-links.mjs in a trusted environment with CLOUDFLARE_ACCOUNT_ID,
CLOUDFLARE_API_TOKEN and D1_DATABASE_ID for the correct database. The default is read-only.
It checks eligible public links at their existing hosts via HTTPS HEAD without credentials
or redirects. A 200 confirms reachability only. A blocked HEAD, redirect, unrecognized host
or unknown query leaves the original untouched. Review counts and take a database backup before
running with --apply. Only current public fields are eligible. Historical versions stay intact.
Rerun the dry run and check affected pages after cache expiry. Never commit credentials or exports.

## Second release

After all live checks pass, change max-age=300 to max-age=31536000 in `HSTS` in `src/https.js`
and its matching test only. Run the tests and republish. Repeat the live checks, expecting
31536000. Leave subdomains and preload off. For rollback serve max-age=0 over working HTTPS.
Keep TLS available to browsers that cached the previous policy.
