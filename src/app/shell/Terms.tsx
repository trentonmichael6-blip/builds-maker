import StaticPage from 'app/dim-ui/StaticPage';
import { usePageTitle } from 'app/utils/hooks';
import { Link } from 'react-router';
import * as styles from './Legal.m.scss';
import { contactEmail, legalUpdated, minimumAge } from './legal';

export default function Terms() {
  usePageTitle('Terms and Rules');
  return (
    <StaticPage className={styles.legal}>
      <h1>Terms and Rules</h1>
      <p className={styles.date}>Last updated {legalUpdated}</p>
      <p>
        Using Builds Maker means you agree to this page. What we store about you is on the{' '}
        <Link to="/privacy">Privacy</Link> page.
      </p>

      <h2>What isn&apos;t allowed</h2>
      <ul>
        <li>Hate, threats, harassment or sexual content</li>
        <li>Sharing someone&apos;s private information</li>
        <li>Pretending to be someone else, or posting their work as yours</li>
        <li>Spam, ads and scam links</li>
        <li>Extra accounts or trades to push votes, challenges or scores</li>
        <li>Cheats, account selling, or anything that breaks Bungie&apos;s rules</li>
        <li>Trying to break the site, or flooding it with automated requests</li>
      </ul>
      <p>You have to be {minimumAge} or older to make an account here.</p>

      <h2>What happens if you break the rules</h2>
      <p>
        The site owner can hide or remove posts, take entries out of a challenge, and ban accounts.
        A post that 3 people report is hidden by itself until the owner has looked at it. If you
        think we got it wrong, email us.
      </p>

      <h2>Your builds are yours</h2>
      <p>
        You own the words you write and the builds you put together. By posting, you let Builds
        Maker show them on this site, in link previews and share pictures, and in the site
        owner&apos;s videos, streams and posts about them. Videos credit you by your Bungie name.
        You don&apos;t get paid for this.
      </p>
      <p>
        You can delete your posts at any time, and they come off the site. Videos that are already
        out stay up.
      </p>

      <h2>A fan-made site</h2>
      <p>
        Builds Maker is made by a fan. It isn&apos;t affiliated with or endorsed by Bungie. Destiny,
        its items and its pictures belong to Bungie. You also have to follow Bungie&apos;s own terms
        when you play and sign in.
      </p>

      <h2>No guarantees</h2>
      <p>
        The site is free and comes as it is. It can have mistakes, go offline, lose data or shut
        down. Builds, stats and advice may be wrong or out of date. When you equip a loadout or move
        items, check it in the game. As far as the law allows, we aren&apos;t responsible for losses
        from using the site.
      </p>

      <h2>Changes</h2>
      <p>
        We can change this page, and the date at the top shows when we last did. If you keep using
        the site after a change, you agree to the new version.
      </p>

      <h2>Contact</h2>
      <p>
        Email <a href={`mailto:${contactEmail}`}>{contactEmail}</a>.
      </p>
    </StaticPage>
  );
}
