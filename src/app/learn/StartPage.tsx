/* eslint css-modules/no-unused-class: off -- the beginner parts share one stylesheet */
import { DestinyAccount } from 'app/accounts/destiny-account';
import { BuildCard, classNames } from 'app/community/BuildsPage';
import VideoEmbed from 'app/community/VideoEmbed';
import { communityOnline, listBuilds } from 'app/community/client';
import { Build } from 'app/community/types';
import { youtube } from 'app/community/video';
import ShowPageLoading from 'app/dim-ui/ShowPageLoading';
import { t } from 'app/i18next-t';
import { SignInLink } from 'app/sign-in/SignInPrompt';
import { gearIn, usePageReady } from 'app/sign-in/page-ready';
import { WatchButton } from 'app/traffic/Watch';
import { SiteVideo, getHome, getVideos } from 'app/traffic/client';
import { usePageTitle } from 'app/utils/hooks';
import clsx from 'clsx';
import { ReactNode, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router';
import Checklist from './Checklist';
import * as styles from './Learn.m.scss';
import { GuideList } from './LearnPage';
import { expansionKeys, expansions } from './expansions';
import { useDescription } from './guides';
import { useStartLink } from './hidden';
import { Answers, Likes, classSlug, firstSteps, fitting, readAnswers, starter } from './pick';

const classes: { id: number; name: string; about: string }[] = [
  { id: 1, name: 'Hunter', about: 'Fast and sneaky' },
  { id: 0, name: 'Titan', about: 'Up close and tough' },
  { id: 2, name: 'Warlock', about: 'Space wizard who can heal' },
];
/** The same three, asked the other way around */
const styles3: { id: number; name: string }[] = [
  { id: 1, name: 'Dodge, hide and pick my moment' },
  { id: 0, name: 'Run in and punch things' },
  { id: 2, name: 'Throw powers and help my team' },
];
const likeNames: { id: Likes; name: string; about: string }[] = [
  { id: 'solo', name: 'Playing alone', about: 'Story and short missions' },
  { id: 'friends', name: 'Playing with friends', about: 'Team missions' },
  { id: 'pvp', name: 'Fighting other players', about: 'Called PvP' },
];

/** Three questions, then one easy build and what to do first. */
export default function StartPage({ account }: { account?: DestinyAccount }) {
  usePageTitle('New to Destiny?');
  useDescription(
    'Answer 3 quick questions and get an easy Destiny 2 build, what to do first, and short guides in plain English.',
  );
  const [params, setParams] = useSearchParams();
  const { hash } = useLocation();
  const a = readAnswers(params);
  const [help, setHelp] = useState(false);
  const [builds, setBuilds] = useState<Build[]>();
  const [videos, setVideos] = useState<SiteVideo[]>([]);
  const [failed, setFailed] = useState(false);
  const [shown, setShown] = useStartLink();
  const top = useRef<HTMLDivElement>(null);
  const defs = usePageReady(account, 'cards', gearIn(builds ?? []));

  useEffect(() => {
    if (!communityOnline) {
      setBuilds([]);
      return;
    }
    listBuilds({ sort: 'best', mode: '', classType: '', q: '', page: 0, beginner: true }).then(
      (r) => setBuilds(r.builds),
      () => setFailed(true),
    );
    getHome()
      .then((h) => (h.owner ? getVideos(h.owner.id) : undefined))
      .then(
        (v) => setVideos(v?.videos ?? []),
        () => undefined, // the page works fine without one
      );
  }, []);
  useEffect(() => {
    if (hash === '#checklist') {
      document.getElementById('checklist')?.scrollIntoView();
    }
  }, [hash]);

  if (account && !defs) {
    return <ShowPageLoading message={t('Loading.Profile')} />;
  }

  const step =
    a.classType === undefined ? 1 : a.likes === undefined ? 2 : a.own === undefined ? 3 : 0;
  const answer = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    next.set(key, value);
    setParams(next);
    setHelp(false);
    top.current?.focus();
    window.scrollTo(0, 0);
  };
  const back = () => {
    const next = new URLSearchParams(params);
    next.delete(step === 3 ? 'likes' : step === 2 ? 'class' : 'own');
    setParams(next);
  };

  return (
    <div className={clsx('dim-page', styles.page)}>
      <h1>New to Destiny?</h1>
      <div ref={top} tabIndex={-1} className={styles.questions}>
        {step > 0 && (
          <p className={styles.dim}>
            Question {step} of 3{step === 1 && '. There are no wrong answers.'}
          </p>
        )}
        {step === 1 &&
          (help ? (
            <Question title="What sounds the most fun?">
              {styles3.map((c) => (
                <Choice key={c.id} name={c.name} onClick={() => answer('class', classSlug(c.id))} />
              ))}
            </Question>
          ) : (
            <Question title="Which class do you play?">
              {classes.map((c) => (
                <Choice key={c.id} {...c} onClick={() => answer('class', classSlug(c.id))} />
              ))}
              <Choice name="Help me pick" about="One easy question" onClick={() => setHelp(true)} />
            </Question>
          ))}
        {step === 2 && (
          <Question title="What do you want to do most?">
            {likeNames.map((l) => (
              <Choice key={l.id} {...l} onClick={() => answer('likes', l.id)} />
            ))}
          </Question>
        )}
        {step === 3 && <Owned onDone={(own) => answer('own', own)} />}
        {(step > 1 || help) && (
          <button
            type="button"
            className={styles.hide}
            onClick={() => (help ? setHelp(false) : back())}
          >
            Go back
          </button>
        )}
      </div>
      {step === 0 && (
        <Result
          answers={a as Answers}
          builds={builds}
          failed={failed}
          videos={videos}
          signedIn={Boolean(account)}
          onVote={(id, v) => setBuilds((l) => l?.map((b) => (b.id === id ? { ...b, ...v } : b)))}
          onRestart={() => setParams({})}
        />
      )}
      <Checklist />
      <section>
        <h2>Learn the basics</h2>
        <p>Short, in plain English, and in any order.</p>
        <GuideList />
      </section>
      <label className={styles.toggle}>
        <input type="checkbox" checked={shown} onChange={(e) => setShown(e.target.checked)} />
        <span>Show &quot;New to Destiny?&quot; on the home page and in the menu</span>
      </label>
    </div>
  );
}

function Question({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2>{title}</h2>
      <div className={styles.choices}>{children}</div>
    </section>
  );
}

function Choice({ name, about, onClick }: { name: string; about?: string; onClick: () => void }) {
  return (
    <button type="button" className={styles.choice} onClick={onClick}>
      <b>{name}</b>
      {about && <span>{about}</span>}
    </button>
  );
}

function Owned({ onDone }: { onDone: (own: string) => void }) {
  const [own, setOwn] = useState<string[]>([]);
  return (
    <section>
      <h2>Which expansions do you own?</h2>
      <div className={styles.choices}>
        <Choice name="None" about="You play for free" onClick={() => onDone('none')} />
        <Choice
          name="Not sure"
          about="We'll only show things that need none"
          onClick={() => onDone('unsure')}
        />
      </div>
      <p>Or tick the ones you have:</p>
      <div className={styles.ticks}>
        {expansionKeys.map((k) => (
          <label key={k}>
            <input
              type="checkbox"
              checked={own.includes(k)}
              onChange={(e) => setOwn(e.target.checked ? [...own, k] : own.filter((x) => x !== k))}
            />
            <span>{expansions[k]}</span>
          </label>
        ))}
      </div>
      <button
        type="button"
        className={clsx('dim-button', styles.primary)}
        disabled={!own.length}
        onClick={() => onDone(own.join(','))}
      >
        Show my build
      </button>
    </section>
  );
}

function Result({
  answers,
  builds,
  failed,
  videos,
  signedIn,
  onVote,
  onRestart,
}: {
  answers: Answers;
  builds?: Build[];
  failed: boolean;
  videos: SiteVideo[];
  signedIn: boolean;
  onVote: (id: string, v: Partial<Build>) => void;
  onRestart: () => void;
}) {
  const build = builds && starter(builds, answers);
  const pvp = answers.likes === 'pvp';
  const film = youtube(build?.video);
  const video = film ? undefined : fitting(videos, answers);
  const cls = classNames[answers.classType];
  return (
    <>
      <section>
        <h2>Your starter build</h2>
        {build ? (
          <>
            <BuildCard build={build} onVote={(v) => onVote(build.id, v)} />
            <p>
              <b>Why it&apos;s easy:</b> {build.beginner!.why}
            </p>
            {!signedIn && (
              <p className={styles.dim}>
                <SignInLink>Sign in with Bungie</SignInLink> to see which parts you already have.
              </p>
            )}
          </>
        ) : failed ? (
          <p className={styles.notice}>
            The builds didn&apos;t load. Check your connection and open this page again. The rest of
            it still works.
          </p>
        ) : builds ? (
          <div className={styles.notice}>
            <p>
              <b>
                {cls} {pvp ? 'PvP' : ''} starter build: coming soon.
              </b>
            </p>
            <p>
              We only show builds that are really easy to get, and there isn&apos;t one for you yet.
              Until then, use one of the ready-made builds from Ikora Rey in the Tower.
            </p>
          </div>
        ) : (
          <p>Looking…</p>
        )}
      </section>
      <section>
        <h2>What to do first</h2>
        <ol>
          {firstSteps[answers.likes].map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ol>
        <div className={styles.row}>
          {signedIn && (
            <Link className="dim-button" to="../goals">
              Follow your quests in Goals
            </Link>
          )}
          <button type="button" className="dim-button" onClick={onRestart}>
            Change my answers
          </button>
        </div>
      </section>
      {(film || video) && (
        <section>
          <h2>A video to go with it</h2>
          <VideoEmbed video={film ?? video!} title={film ? build!.title : video!.title} />
          <WatchButton id={(film ?? video!).id} />
        </section>
      )}
    </>
  );
}
