import { complain } from 'app/community/VoteBox';
import { communityOnline, eraseMyPosts, useSession } from 'app/community/client';
import StaticPage from 'app/dim-ui/StaticPage';
import useConfirm from 'app/dim-ui/useConfirm';
import { showNotification } from 'app/notifications/notifications';
import { usePageTitle } from 'app/utils/hooks';

export default function Privacy() {
  usePageTitle('Privacy');
  return (
    <StaticPage>
      <h1>Privacy</h1>
      <p>You can look at builds without signing in.</p>
      <p>You sign in on Bungie.net. Builds Maker never sees your password.</p>
      <p>
        Your sign-in token, loadouts, tags, scores, wishlist, match log and settings are stored in
        this browser. There are no ads, and nothing keeps track of what you look at. This browser
        remembers the day of your first visit so it can show a simpler first page. That is never
        sent anywhere.
      </p>
      <h2>Sync</h2>
      <p>
        Sync is off until you turn it on. When it is on, the Builds Maker server keeps a copy of
        your loadouts, tags, wishlist, scores, build drafts and match log so your other devices can
        load them. Only your own sign-in can read it. You can turn it off or delete the copy in
        Settings.
      </p>
      <h2>Community builds</h2>
      <p>
        The first time you post, vote, comment or report, your browser sends your Bungie sign-in to
        the Builds Maker server once, so it can ask Bungie.net who you are. It is not saved. The
        server keeps your Bungie name and ID, what you post (setups included), who you follow, and
        your votes. Your name shows on builds and comments. Votes are counted but not shown with
        your name.
      </p>
      <p>
        It also keeps your notifications for up to 60 days, which kinds you turned off, and your
        weekly challenge entries with the votes they got. If the site owner tests your build, his
        score, his own stats and a short verdict show with it. They go away when you delete the
        build. Notifications about upvotes never say who voted.
      </p>
      <p>
        If you post a build idea, the server keeps it with your name, and which ideas you voted for.
        An idea shows how many votes it has, not who voted. If your idea is picked or filmed, that
        shows on it and you get a notification. You can delete an idea while it is open.
      </p>
      <p>
        If you add your matches to a build, the server keeps which matches they were, whether you
        won, and your kills, deaths and assists. The build shows the totals for everyone, how many
        players there are, and the author&apos;s own totals. You can take yours off on the
        build&apos;s page.
      </p>
      <p>
        Builds only include the items, perks, stats and mods in the loadout you pick. You can delete
        any build or comment you posted.
      </p>
      {communityOnline && <EraseButton />}
      <h2>Bug reports</h2>
      <p>
        When you send a bug report, the server saves what you wrote, the page it was about, your
        browser and system, your screen size, the site version and the time. It doesn&apos;t save
        your name, your account or your internet address, even if you are signed in. Account
        numbers, emails and phone numbers are taken out of the text. Only the site owner can read
        reports, and he deletes them when he is done.
      </p>
      <p>
        Reports aren&apos;t linked to anyone. That is why &quot;Delete everything I posted&quot;
        can&apos;t find and remove yours, so leave personal details out.
      </p>
      <h2>Scores to beat</h2>
      <p>
        If you send in a score to beat someone&apos;s result, the server keeps the match number,
        your kills, deaths and assists, and when you played. Your name and score show on that build.
        You can take it off there, and deleting your posts removes it.
      </p>
      <h2>Versions and thumbnails</h2>
      <p>
        When you post a new version of a build, the server keeps what the older ones looked like and
        your note about what changed. Anyone who can see the build can see them. You can remove old
        versions on the build&apos;s page, and they go away when you delete the build.
      </p>
      <p>
        A picture you add in the thumbnail maker stays in your browser and is never sent anywhere.
      </p>
      <h2>Stream overlay</h2>
      <p>
        If you turn on the stream overlay, the server keeps the build you&apos;re testing, when you
        started and stopped, matches you took out, your overlay options, and your Destiny account
        and character IDs. Anyone with your overlay link can see these. Turning the overlay off
        deletes them.
      </p>
      <h2>Visits and videos</h2>
      <p>
        When someone opens a short link like /ep12, or presses a button that goes to YouTube, the
        server adds one to a total for that day. It saves nothing about who it was: no name, no
        address and no link to your account.
      </p>
      <p>
        Video pictures come from YouTube, so YouTube sees a normal web request for them. Its player
        loads when you press play, or when you reach a build with a video in Scroll Builds. It is
        YouTube&apos;s privacy-enhanced player. YouTube&apos;s own rules apply once a video plays or
        you go to its site.
      </p>
      <p>
        If you are a creator and add your channel or links to your page, the server keeps them, with
        the names and dates of your channel&apos;s public videos.
      </p>
      <h2>Other services</h2>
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

function EraseButton() {
  const session = useSession();
  const [dialog, confirm] = useConfirm();
  if (!session) {
    return null;
  }
  const erase = async () => {
    if (
      await confirm(
        "Delete all your builds, ideas, comments, votes, matches, follows, challenge entries, notifications, synced data, and the videos and links on your page? This can't be undone.",
      )
    ) {
      try {
        await eraseMyPosts();
        showNotification({ type: 'success', title: 'Everything you posted was deleted' });
      } catch (e) {
        complain(e);
      }
    }
  };
  return (
    <p>
      {dialog}
      <button type="button" className="dim-button" onClick={erase}>
        Delete everything I posted
      </button>
    </p>
  );
}
