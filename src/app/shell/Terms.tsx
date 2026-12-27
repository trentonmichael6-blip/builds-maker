/* eslint css-modules/no-unused-class: off -- the reading pages share one stylesheet */
import { communityOnline } from 'app/community/client';
import StaticPage from 'app/dim-ui/StaticPage';
import { getHome } from 'app/traffic/client';
import { shortName } from 'app/traffic/links';
import { noop } from 'app/utils/functions';
import { usePageTitle } from 'app/utils/hooks';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import * as styles from './Legal.m.scss';
import { contactEmail, minimumAge, state } from './legal';
import { longDate, pageDates } from './page-dates';

/** The owner's name comes from the server, never from the code. */
function useOwner() {
  const [name, setName] = useState('its owner');
  useEffect(() => {
    if (communityOnline) {
      getHome().then((h) => h.owner && setName(shortName(h.owner.name)), noop);
    }
  }, []);
  return name;
}

export default function Terms() {
  usePageTitle('Terms and Conditions');
  const owner = useOwner();
  const email = <a href={`mailto:${contactEmail}`}>{contactEmail}</a>;
  return (
    <StaticPage className={styles.legal}>
      <h1>Terms and Conditions</h1>
      <p className={styles.date}>Last updated: {longDate(pageDates.terms.updated)}</p>

      <h2>1. Agreeing to these terms</h2>
      <p>
        By using Builds Maker, you agree to these terms and our{' '}
        <Link to="/privacy">Privacy Policy</Link>. If you don&apos;t agree, please don&apos;t use
        the site.
      </p>

      <h2>2. Who can use it</h2>
      <p>
        You must be at least {minimumAge}, or older if your country requires it. If you&apos;re
        under 18, get a parent or guardian&apos;s permission.
      </p>

      <h2>3. Your account</h2>
      <p>
        You sign in through Bungie.net. We never see your Bungie password. You&apos;re responsible
        for what&apos;s done through your account.
      </p>

      <h2>4. What you post</h2>
      <p>
        You own what you post. You let Builds Maker and {owner} store it, show it, resize it, and
        feature it on the site, in videos and on social media, for free, with credit to your
        username. This includes videos that earn money. Only post things you have the right to
        share. If you delete a post, it comes off the site, but videos already made may stay up.
      </p>
      <p>
        Other people can remix your builds: copy one, change it and post their version. It always
        says which build it came from and links to it. If you delete the original, remixes of it
        stay up without your name.
      </p>

      <h2>5. Rules</h2>
      <p>Don&apos;t:</p>
      <ul>
        <li>harass, threaten or impersonate anyone</li>
        <li>post hateful, sexual or illegal content</li>
        <li>share anyone&apos;s private information</li>
        <li>spam, or use bots or extra accounts to change votes</li>
        <li>promote cheats, hacks or account selling</li>
        <li>
          call someone a cheater, by name or in a way people can tell who it is. Report them to
          Bungie instead
        </li>
        <li>attack, overload or break into the site</li>
      </ul>

      <h2>6. Moderation</h2>
      <p>
        We may hide or remove posts, and ban accounts for a while or for good, if they break these
        rules or put the site or its users at risk. A ban can also remove that account&apos;s votes.
        To appeal, email us.
      </p>

      <h2>7. Challenges and voting</h2>
      <p>
        Challenges are for fun and have no cash value. We may remove entries, and change or cancel a
        challenge before anyone enters. Placing in the top 5 doesn&apos;t guarantee a spot in a
        video.
      </p>

      <h2>8. Your game items</h2>
      <p>
        The site can move and equip items when you ask it to. Check your gear before you move or
        equip anything. Builds and stats may be wrong or out of date.
      </p>

      <h2>9. Not affiliated with Bungie</h2>
      <p>
        Builds Maker is a fan project. It isn&apos;t run, sponsored or approved by Bungie. Destiny
        names and images belong to Bungie. Parts of this site are based on Destiny Item Manager,
        used under the MIT License. The DIM team doesn&apos;t run or support this site.
      </p>

      <h2>10. Other services and links</h2>
      <p>
        Bungie.net, YouTube and other linked services have their own terms. We don&apos;t control
        them.
      </p>

      <h2>11. Copyright</h2>
      <p>
        If something here uses your work without permission, email us the link, what you own and how
        to reach you.
      </p>

      <h2>12. No guarantees</h2>
      <p>
        The site is free and provided &quot;as is.&quot; It may have bugs, go offline or lose data.
      </p>

      <h2>13. Limits on responsibility</h2>
      <p>
        As far as the law allows, Builds Maker and its owner aren&apos;t responsible for losses from
        using the site, including lost items, data or progress. Nothing here removes rights the law
        gives you.
      </p>

      <h2>14. Leaving</h2>
      <p>
        You can stop using the site at any time. You can delete your account and data on the{' '}
        <Link to="/privacy#your-data">Privacy</Link> page, or ask us to.
      </p>

      <h2>15. Changes</h2>
      <p>We may update these terms and will change the date above.</p>

      <h2>16. Governing law</h2>
      <p>The laws of {state}, USA apply, unless the law where you live says otherwise.</p>

      <h2>17. Contact</h2>
      <p>{email}</p>
    </StaticPage>
  );
}
