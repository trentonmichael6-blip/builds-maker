import { clarityDiscordLinkDirect, clarityLinkDirect } from 'app/clarity/about';
import StaticPage from 'app/dim-ui/StaticPage';
import { usePageTitle } from 'app/utils/hooks';
import { Link } from 'react-router';
import ExternalLink from '../dim-ui/ExternalLink';

export default function About() {
  usePageTitle('About');
  return (
    <StaticPage>
      <h1>Builds Maker</h1>
      <p>
        Version {$DIM_VERSION}, built {new Date($DIM_BUILD_DATE).toLocaleString()}.
        {$DIM_FLAVOR === 'dev' && <Link to="/debug"> Debug</Link>}
      </p>
      <p>A fan-made site for building, ranking and equipping Destiny 2 loadouts.</p>
      <p>
        Built from{' '}
        <ExternalLink href="https://github.com/DestinyItemManager/DIM">
          Destiny Item Manager
        </ExternalLink>
        , open source under the MIT license. Builds Maker is a separate project. The DIM team does
        not run or support it.
      </p>
      <p>
        Perk insights come from <ExternalLink href={clarityLinkDirect}>Clarity</ExternalLink> (
        <ExternalLink href={clarityDiscordLinkDirect}>Discord</ExternalLink>).
      </p>
      <p>
        Destiny content and images belong to Bungie. This site is not affiliated with or endorsed by
        Bungie.
      </p>
      <p>
        <Link to="/terms">Terms</Link>, <Link to="/privacy">Privacy</Link>
      </p>
    </StaticPage>
  );
}
