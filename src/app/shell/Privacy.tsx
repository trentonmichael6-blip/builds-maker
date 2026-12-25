import StaticPage from 'app/dim-ui/StaticPage';
import { usePageTitle } from 'app/utils/hooks';

export default function Privacy() {
  usePageTitle('Privacy');
  return (
    <StaticPage>
      <h1>Privacy</h1>
      <p>You sign in on Bungie.net. Builds Maker never sees your password.</p>
      <p>
        Your sign-in token, loadouts, tags, scores and settings are stored in this browser. There is
        no Builds Maker server, no analytics and no ads.
      </p>
      <p>
        The site talks directly to Bungie.net for your Destiny data. It also downloads fonts from
        Google, wish lists from GitHub and perk notes from Clarity, so those services see a normal
        web request.
      </p>
      <p>
        To remove access, delete Builds Maker from the application list in your Bungie.net account
        settings, then clear this site&apos;s data in your browser.
      </p>
    </StaticPage>
  );
}
