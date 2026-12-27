/* eslint css-modules/no-unused-class: off -- the reading pages share one stylesheet */
import ExternalLink from 'app/dim-ui/ExternalLink';
import StaticPage from 'app/dim-ui/StaticPage';
import { reportPlayer$ } from 'app/report-player/open';
import { usePageTitle } from 'app/utils/hooks';
import { useEffect } from 'react';
import { Link, useLocation } from 'react-router';
import * as styles from './Legal.m.scss';
import { ourDiscord } from './links';
import { longDate, pageDates } from './page-dates';

const questions: { id: string; ask: string; answer: React.ReactNode }[] = [
  {
    id: 'what',
    ask: 'What is Builds Maker?',
    answer: (
      <>
        <p>
          A free, fan-made site for Destiny 2 builds. People post builds, vote on them, and add
          their real matches, so you can see how a build does. Sign in, and you can also manage your
          gear, see what you already own and equip a build.
        </p>
        <p>
          It is built from Destiny Item Manager, which is open source. It isn&apos;t run by Bungie
          or by the DIM team.
        </p>
      </>
    ),
  },
  {
    id: 'new',
    ask: 'I’m new to Destiny. Where do I start?',
    answer: (
      <p>
        Open <Link to="/start">New to Destiny?</Link> and answer three quick questions. You get an
        easy build, what to do first, and a checklist for your first week. The{' '}
        <Link to="/learn">basics</Link> are explained in short guides, and you can tap dotted words
        on any build to see what they mean.
      </p>
    ),
  },
  {
    id: 'safe',
    ask: 'Is it safe?',
    answer: (
      <>
        <p>
          You sign in on Bungie.net, so this site never sees your password. It can&apos;t delete or
          dismantle anything, because Bungie doesn&apos;t let any app do that. It can move and equip
          gear, but only when you ask it to.
        </p>
        <p>
          You can take its access away any time in your Bungie.net account settings. The{' '}
          <Link to="/privacy">Privacy Policy</Link> lists everything it saves.
        </p>
      </>
    ),
  },
  {
    id: 'sign-in',
    ask: 'Why do I sign in with Bungie?',
    answer: (
      <p>
        It is the only way to show your gear and equip builds. It also means one vote per Bungie
        account. You can look at builds, guns and everything else public without signing in.
      </p>
    ),
  },
  {
    id: 'voting',
    ask: 'How does voting work?',
    answer: (
      <>
        <p>
          You get one vote per build, up or down, and you can change it or take it back. Fun is a
          separate vote, for builds you enjoyed even if they aren&apos;t the strongest.
        </p>
        <p>
          In the <Link to="/challenge">Weekly Challenge</Link>, a build gets a point for each upvote
          and each Fun vote it gets after it enters. Your own votes don&apos;t count. The five
          builds with the most points make the top 5. On a tie, more upvotes goes first, then who
          entered first.
        </p>
      </>
    ),
  },
  {
    id: 'wheel',
    ask: 'How does the Exotic Wheel work?',
    answer: (
      <p>
        Every exotic on the <Link to="/wheel">wheel</Link> has the same chance. The pick is made at
        random before the wheel moves, so the spin can&apos;t change it. Anyone can spin for fun.
        Only the owner&apos;s spin can become the Weekly Challenge.
      </p>
    ),
  },
  {
    id: 'video',
    ask: 'How do I get my build in a video?',
    answer: (
      <>
        <ol>
          <li>
            Open the <Link to="/challenge">Weekly Challenge</Link> and see which exotic it is.
          </li>
          <li>Post a build that uses it, and enter it on the challenge page.</li>
          <li>Finish in the top 5 when the week ends. The owner tests those builds in a video.</li>
        </ol>
        <p>
          The owner can also pick extra builds. Past ones are in{' '}
          <Link to="/tested">Tested Builds</Link>.
        </p>
      </>
    ),
  },
  {
    id: 'remix',
    ask: 'How do I remix a build?',
    answer: (
      <p>
        Open it and press Remix. You get a copy as a draft, and nothing is posted yet. Change some
        gear, then post it. It always says which build it came from, and its votes start fresh.
      </p>
    ),
  },
  {
    id: 'discord',
    ask: 'Is there a Discord?',
    answer: (
      <p>
        Yes. <ExternalLink href={ourDiscord}>Join the Discord</ExternalLink> to talk builds and see
        each new Exotic Wheel spin, voting reminders, the top 5 and site updates. It is free, and
        you need a Discord account, not a Bungie one.
      </p>
    ),
  },
  {
    id: 'report-player',
    ask: 'How do I report a player in Destiny?',
    answer: (
      <>
        <p>
          Bungie handles that, not this site. We can&apos;t see those reports or ban anyone in the
          game.{' '}
          <button type="button" className={styles.link} onClick={() => reportPlayer$.next({})}>
            Report in-game player
          </button>{' '}
          shows every way to do it.
        </p>
        <p>
          The Report button on builds and comments is something else. That one is for posts on this
          site. Please don&apos;t call anyone a cheater here, those posts are taken down.
        </p>
      </>
    ),
  },
  {
    id: 'delete',
    ask: 'How do I delete my data?',
    answer: (
      <p>
        Sign in, open <Link to="/privacy#your-data">Your data</Link> on the Privacy page, and press
        Delete my account and data. It happens right away and can&apos;t be undone. You can download
        a copy first.
      </p>
    ),
  },
];

export default function Faq() {
  usePageTitle('FAQ');
  const { hash } = useLocation();
  useEffect(() => {
    if (hash) {
      document.getElementById(hash.slice(1))?.scrollIntoView();
    }
  }, [hash]);
  return (
    <StaticPage className={styles.legal}>
      <h1>FAQ</h1>
      <p className={styles.date}>Updated {longDate(pageDates.faq.updated)}</p>
      <ul>
        {questions.map((q) => (
          <li key={q.id}>
            <Link to={`/faq#${q.id}`}>{q.ask}</Link>
          </li>
        ))}
      </ul>
      {questions.map((q) => (
        <section key={q.id} id={q.id} className={styles.answer}>
          <h2>{q.ask}</h2>
          {q.answer}
        </section>
      ))}
      <h2>Still stuck?</h2>
      <p>
        <Link to="/contact">Contact the owner</Link>, or ask on{' '}
        <ExternalLink href={ourDiscord}>Discord</ExternalLink>.
      </p>
    </StaticPage>
  );
}
