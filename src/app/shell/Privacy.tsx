/* eslint css-modules/no-unused-class: off -- the reading pages share one stylesheet */
import MyData from 'app/account/MyData';
import { kept as savedHere } from 'app/cookies/list';
import StaticPage from 'app/dim-ui/StaticPage';
import { usePageTitle } from 'app/utils/hooks';
import { useEffect } from 'react';
import { Link, useLocation } from 'react-router';
import * as styles from './Legal.m.scss';
import { contactEmail, minimumAge } from './legal';
import { longDate, pageDates } from './page-dates';

/** What the server keeps, what for, and until when. Keep this in step with server/schema.sql. */
const kept: [string, string][] = [
  [
    'Your Bungie name and ID',
    'From Bungie.net, the first time you do something that needs an account here, like voting, posting or turning on sync. Kept until you delete your account.',
  ],
  [
    'Sign-ins',
    'A scrambled key for each device you use, so you stay signed in. Each one works for 30 days. Old ones are removed the next time you sign in.',
  ],
  [
    'Builds, comments, votes and follows',
    'What you post, who you follow, and how you voted. When you post a new version of a build, older versions and your note about the change are kept too. A remix also keeps which build it came from and the gear that build had. Kept until you delete them. A deleted comment loses its words and, if you delete your account, your name.',
  ],
  [
    'Synced data',
    'Only if you turn sync on: your loadouts, item tags, wishlist, loadout scores, build drafts and match log. Kept until you delete the copy in Settings or delete your account.',
  ],
  ['PC and console setups', 'The hardware and settings you type in, if you share a setup.'],
  [
    'Matches and scores',
    'If you add matches to a build or try to beat a score: the match number, when it was, whether you won, and your kills, deaths and assists. Also the IDs of your Destiny accounts, to check that you were in the match.',
  ],
  [
    'Titles and badges',
    'Which ones you earned and when, progress toward them, the title and badges you chose to show, and any the owner took away. Anyone can see your title and the badges on your page. They are worked out from your posts, votes you got and challenge places.',
  ],
  ['Build ideas and challenge entries', 'What you suggest or enter, and the votes it got.'],
  [
    'Reports',
    'If you report something: what it was, your reason, and your account ID so one person counts once. Removed when the site owner has dealt with it.',
  ],
  [
    'Notifications',
    'Up to 100, from the last 60 days, and which kinds you turned off. Older ones are cleared when you get or open notifications.',
  ],
  [
    'Stream overlay',
    'Only if you turn it on: the build you are testing, when you started and stopped, matches you took out, your options, and your Destiny account and character IDs. Turning it off deletes this.',
  ],
  [
    'Creator pages',
    'For approved creators: your bio, links and YouTube channel, and the titles and dates of its public videos.',
  ],
  [
    'Visit and click counts',
    'Totals for each day: visits, the kind of place they came from (like YouTube, or one of our own posts), views of each build, short links opened, and clicks to YouTube with the kind of page they were on. Nothing about who, and no two counts can be tied to the same person. A build’s counts go when the build is deleted.',
  ],
  [
    'Bug reports',
    'Your message, the page, and your kind of browser, system and screen. Not who sent it, so we can’t find yours later to delete it. The newest 500 are kept until they are dealt with. A copy goes to a private channel on Discord that only the site owner can see.',
  ],
];

export default function Privacy() {
  usePageTitle('Privacy Policy');
  const { hash } = useLocation();
  useEffect(() => {
    if (hash) {
      document.getElementById(hash.slice(1))?.scrollIntoView();
    }
  }, [hash]);
  return (
    <StaticPage className={styles.legal}>
      <h1>Privacy Policy</h1>
      <p className={styles.date}>Last updated {longDate(pageDates.privacy.updated)}</p>
      <p>
        You can look around without an account. We don&apos;t show ads, sell data or keep track of
        what you do here. We count visits and clicks as daily totals, on our own server, with no
        cookies, no ID and no outside analytics company. The{' '}
        <Link to="/terms">Terms and Conditions</Link> are on their own page.
      </p>

      <h2>What our server stores</h2>
      <p>
        You sign in on Bungie.net, so we never see your password. Your Bungie sign-in goes through
        our server when you sign in, when it needs renewing (about once an hour while you use the
        site), and when we ask Bungie.net who you are. The server passes it on and never saves or
        logs it.
      </p>
      <p>
        Unless it says something else below, things are kept until you delete them or your account.
      </p>
      <dl>
        {kept.map(([name, about]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>{about}</dd>
          </div>
        ))}
      </dl>
      <p>
        To stop spam, the server looks at your internet address (IP) when you use some features. It
        is only used to count requests for about a minute, partly by Cloudflare, and we never save
        it.
      </p>

      <h2 id="counts">How we count visits</h2>
      <p>
        When you open the site, your browser tells our server that there was a visit, and the name
        of the site you came from, never the full address. If you followed one of our own links, it
        also sends the tags in that link, and then takes them out of your address bar. Our server
        turns that into one word, like &quot;YouTube&quot;, adds one to a total, and throws the rest
        away. Opening a build or a link to YouTube adds one to a total the same way. We save nothing
        in your browser for this, so we can&apos;t tell if two visits were the same person.
      </p>

      <h2 id="browser">Cookies and what is saved in your browser</h2>
      <p>
        We don&apos;t set cookies. We use your browser&apos;s own storage for the things below, and
        the site needs all of them to work the way you asked. They stay in your browser, except your
        sign-in, which goes through our server as it says above, and what you choose to sync or
        post.
      </p>
      <dl>
        {savedHere.map(({ what, why }) => (
          <div key={what}>
            <dt>{what}</dt>
            <dd>{why}</dd>
          </div>
        ))}
      </dl>
      <p>
        <b>Optional: YouTube&apos;s player.</b> YouTube saves its own data in your browser when its
        player loads, and may use cookies. It never loads until you press play on a video, or choose
        to always allow it. We remember that choice for 6 months. You can change it in{' '}
        <Link to="/cookies">Cookie settings</Link>.
      </p>

      <h2>What other people can see</h2>
      <ul>
        <li>
          Your Bungie name on your builds, comments, setups, ideas, challenge entries and scores
        </li>
        <li>Your page, with your builds, how many followers you have, and any badges</li>
        <li>
          Totals of the matches people added to a build. On your own builds, your totals show too
        </li>
        <li>
          Everything stored for your stream overlay, account IDs included, for people who have its
          link
        </li>
      </ul>
      <p>
        Votes show as totals, without names. People get a notification when you follow them, or
        comment on or reply to something of theirs. Reports don&apos;t show who sent them. Search
        engines can list public builds, and may keep a copy for a while after you delete one.
      </p>
      <p>
        If the site owner tests your build in a video, the score, the result and a short verdict
        show with it.
      </p>

      <h2>Other services</h2>
      <p>Your browser talks to these, so they see your internet address like any website does.</p>
      <ul>
        <li>
          <b>Bungie.net</b> signs you in, partly through our server, and sends your gear, matches
          and item pictures. It may set its own cookies.
        </li>
        <li>
          <b>Cloudflare</b> runs our server and database. It keeps backups of the database for 7
          days, so deleted data can still be in those until then.
        </li>
        <li>
          <b>GitHub</b> hosts the site, and says it logs visitors&apos; addresses for security. Wish
          lists come from there too.
        </li>
        <li>
          <b>Discord</b> gets posts from our server: new Exotic Wheel spins, voting reminders, the
          names and points of the top 5 builds with links to them, and site updates. Not who made
          the builds. What is posted there stays there, even if a build is deleted here later. Bug
          reports go to a private channel, after personal details are taken out. Your browser only
          talks to Discord if you open a link to it.
        </li>
        <li>
          <b>YouTube</b> sends the small pictures for videos. Its player only loads after you say
          yes. Then Google&apos;s privacy rules apply.
        </li>
        <li>
          <b>Google Fonts</b> sends the lettering, without cookies, and <b>Clarity</b> sends the
          perk notes.
        </li>
      </ul>

      <h2 id="your-data">Download or delete your data</h2>
      <p>
        The download is one file with what our server has about you and what is saved in this
        browser. It leaves out your sign-in keys.
      </p>
      <MyData />
      <p>
        If you were banned, you can still do both. We keep your account ID with the ban, or deleting
        would lift it. To cut off access on Bungie&apos;s side too, remove Builds Maker from the
        applications in your Bungie.net settings.
      </p>

      <h2>Age</h2>
      <p>You have to be {minimumAge} or older to make an account here.</p>

      <h2>Contact</h2>
      <p>
        Questions, or the buttons don&apos;t work for you? Email{' '}
        <a href={`mailto:${contactEmail}`}>{contactEmail}</a>.
      </p>
    </StaticPage>
  );
}
