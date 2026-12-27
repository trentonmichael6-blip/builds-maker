import StaticPage from 'app/dim-ui/StaticPage';
import * as legal from 'app/shell/Legal.m.scss';
import { usePageTitle } from 'app/utils/hooks';
import { Link } from 'react-router';
import * as styles from './CookieSettings.m.scss';
import YouTubeChoice from './YouTubeChoice';
import { useConsent } from './consent';

export default function CookieSettings() {
  usePageTitle('Cookie settings');
  const { allowed } = useConsent('youtube');
  return (
    <StaticPage className={legal.legal}>
      <h1>Cookie settings</h1>
      <p>
        Builds Maker doesn&apos;t set cookies or track you. It saves what it needs in your browser,
        like your sign-in and settings. YouTube&apos;s player is the only optional thing, and
        everything else works without it.
      </p>

      <section className={styles.choice} aria-labelledby="youtube-choice">
        <h2 id="youtube-choice">YouTube videos</h2>
        <p>
          YouTube saves its own data in your browser when its player loads, and may use cookies. We
          use its privacy-enhanced player.
        </p>
        <YouTubeChoice className={styles.toggle} />
        <p role="status">
          {allowed
            ? 'On. Videos load when you press play, without asking. We’ll ask again in 6 months.'
            : 'Off. Each video tells you first, and YouTube only loads if you press play.'}
        </p>
      </section>

      <p>
        Turning it off stops any video that is playing. We can&apos;t delete what YouTube already
        saved. To clear that, delete the data for <b>youtube-nocookie.com</b> and <b>youtube.com</b>{' '}
        in your browser&apos;s settings.
      </p>
      <p>
        <Link to="/privacy#browser">See everything that is saved</Link>
      </p>
    </StaticPage>
  );
}
