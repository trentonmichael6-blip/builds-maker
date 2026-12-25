import ExternalLink from 'app/dim-ui/ExternalLink';
import StaticPage from 'app/dim-ui/StaticPage';
import { usePageTitle } from 'app/utils/hooks';
import { Navigate } from 'react-router';

/**
 * Only shows when the site is built with SUPPORT_URL. Bungie's API terms count any money
 * the site brings in as commercial use, so leave it unset until they agree in writing.
 */
export default function Support() {
  usePageTitle('Support the site');
  if (!$SUPPORT_URL) {
    return <Navigate to="/about" replace />;
  }
  return (
    <StaticPage>
      <h1>Support Builds Maker</h1>
      <p>Tips help pay for the server and the time that goes into the site.</p>
      <p>
        Everything on the site stays free, and a tip doesn&apos;t change how your builds are ranked.
      </p>
      <p>
        <ExternalLink className="dim-button" href={$SUPPORT_URL}>
          Leave a tip
        </ExternalLink>
      </p>
    </StaticPage>
  );
}
