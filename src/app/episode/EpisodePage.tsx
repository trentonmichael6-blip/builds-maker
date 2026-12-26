/* eslint css-modules/no-unused-class: off -- shares its stylesheet with Timing */
import { complain } from 'app/community/VoteBox';
import { ensureSession, useSession } from 'app/community/client';
import useConfirm from 'app/dim-ui/useConfirm';
import { showNotification } from 'app/notifications/notifications';
import { TestedWeek, getWeek } from 'app/tested/client';
import { ShortLink, getHome, listLinks } from 'app/traffic/client';
import { errorMessage } from 'app/utils/errors';
import { usePageTitle } from 'app/utils/hooks';
import { useLocalSetting } from 'app/utils/local-setting';
import clsx from 'clsx';
import { useCallback, useEffect, useId, useState } from 'react';
import { Link, useParams } from 'react-router';
import * as styles from './Episode.m.scss';
import Timing from './Timing';
import {
  chapterProblems,
  chapters,
  clean,
  credits,
  description,
  maxDescription,
  maxTitle,
  titleIdeas,
  wholeText,
} from './text';

async function copy(what: string, text: string) {
  try {
    await navigator.clipboard.writeText(clean(text));
    showNotification({ type: 'success', title: `${what} copied` });
  } catch {
    showNotification({
      type: 'error',
      title: `Couldn't copy the ${what.toLowerCase()}`,
      body: 'Select the text and copy it instead.',
    });
  }
}

/** His own words, and the text the page had written when he changed it. */
interface Edit {
  text: string;
  from: string;
}
type Edits = Partial<Record<'title' | 'description' | 'chapters' | 'credits', Edit>>;
const noEdits: Edits = {};

/** Owner only: turns a tested week into text to paste on YouTube. */
export default function EpisodePage() {
  const { challengeId = '' } = useParams();
  usePageTitle('Episode');
  const session = useSession();
  const [busy, setBusy] = useState(false);

  if (!session?.user.admin) {
    return (
      <div className={clsx('dim-page', styles.page)}>
        <h1>Episode</h1>
        <p>Only the site owner can use this page.</p>
        {!session && (
          <button
            type="button"
            className="dim-button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await ensureSession();
              } catch (e) {
                complain(e);
              } finally {
                setBusy(false);
              }
            }}
          >
            Check that it&apos;s me
          </button>
        )}
      </div>
    );
  }
  return <Episode key={challengeId} id={challengeId} />;
}

function Episode({ id }: { id: string }) {
  const [week, setWeek] = useState<TestedWeek>();
  const [error, setError] = useState('');
  const [owner, setOwner] = useState<string>();
  const [links, setLinks] = useState<ShortLink[]>();
  const [linksFailed, setLinksFailed] = useState(false);

  const load = useCallback(() => {
    setError('');
    getWeek(id)
      .then(setWeek)
      .catch((e) => setError(errorMessage(e)));
    // The page works without these two
    getHome()
      .then((h) => setOwner(h.owner?.id))
      .catch(() => undefined);
    listLinks()
      .then((l) => {
        setLinks(l);
        setLinksFailed(false);
      })
      .catch(() => setLinksFailed(true));
  }, [id]);
  useEffect(load, [load]);

  if (!week) {
    return (
      <div className={clsx('dim-page', styles.page)}>
        <h1>Episode</h1>
        {error ? (
          <>
            <p className={styles.notice}>{error}</p>
            <div className={styles.row}>
              <button type="button" className="dim-button" onClick={load}>
                Try again
              </button>
              <Link className="dim-button" to="../challenge">
                Weekly Challenge
              </Link>
            </div>
          </>
        ) : (
          <p>Loading…</p>
        )}
      </div>
    );
  }
  if (week.challenge.ends > Date.now()) {
    return (
      <div className={clsx('dim-page', styles.page)}>
        <h1>{week.challenge.title}</h1>
        <p className={styles.notice}>
          This week isn&apos;t over yet. People can vote until{' '}
          {new Date(week.challenge.ends).toLocaleString([], {
            weekday: 'long',
            hour: 'numeric',
            minute: '2-digit',
          })}
          . Come back then to write the episode.
        </p>
        <Link className="dim-button" to={`../challenge/${id}`}>
          See the week so far
        </Link>
      </div>
    );
  }
  return (
    <Ready
      id={id}
      week={week}
      onWeek={setWeek}
      owner={owner}
      links={links}
      linksFailed={linksFailed}
    />
  );
}

function Ready({
  id,
  week,
  onWeek,
  owner,
  links,
  linksFailed,
}: {
  id: string;
  week: TestedWeek;
  onWeek: (w: TestedWeek) => void;
  owner?: string;
  links?: ShortLink[];
  linksFailed: boolean;
}) {
  const [edits, setEdits] = useLocalSetting(`bm-episode-text-${id}`, noEdits);
  const [dialog, confirm] = useConfirm();
  const { builds } = week;
  const results = `../challenge/${id}`;
  const videoId = /[\w-]{11}(?=$|[?&#])/.exec(week.video)?.[0];
  const link =
    links?.find((l) => l.target === `challenge/${id}`) ??
    links?.find((l) => videoId && l.video === videoId);

  const places = { site: window.location.origin + $PUBLIC_PATH, slug: link?.slug, owner };
  const ideas = titleIdeas(week);
  const made = {
    title: clean(week.title) || (ideas[0] ?? ''),
    description: description(week, places),
    chapters: chapters(week),
    credits: credits(week, places),
  };
  type Key = keyof typeof made;
  const now = (key: Key) => edits[key]?.text ?? made[key];
  const change = (key: Key, text: string) =>
    setEdits({ ...edits, [key]: text === made[key] ? undefined : { text, from: made[key] } });
  const reset = async (key: Key) => {
    if (await confirm('Throw away your changes and use the new text?')) {
      setEdits({ ...edits, [key]: undefined });
    }
  };
  const block = (key: Key, name: string, about: string, limit?: number) => (
    <Block
      name={name}
      about={about}
      value={now(key)}
      limit={limit}
      oneLine={key === 'title'}
      edited={edits[key] !== undefined}
      behind={edits[key] !== undefined && edits[key].from !== made[key]}
      onChange={(text) => change(key, text)}
      onReset={() => reset(key)}
    />
  );

  const problems = chapterProblems(now('chapters'));
  const untimed = builds.filter((b) => b.start === null).length;
  const whole = wholeText([now('description'), now('chapters'), now('credits')]);
  const picks = builds.filter((b) => b.pick).length;
  const tested = builds.filter((b) => b.score !== null || b.matches !== null).length;
  const scored = builds.filter((b) => b.score !== null).length;
  const checks: [string, boolean, string][] = [
    [`Builds tested, ${tested} of ${builds.length}`, tested === builds.length, results],
    [`Scores filled in, ${scored} of ${builds.length}`, scored === builds.length, results],
    [week.video ? 'Video link added' : 'Add the video link', Boolean(week.video), results],
    [
      link
        ? `Short link: /${link.slug}`
        : linksFailed
          ? "Couldn't check links"
          : 'Make a short link',
      Boolean(link),
      '../owner',
    ],
  ];

  return (
    <div className={clsx('dim-page', styles.page)}>
      {dialog}
      <h1>{week.challenge.title} episode</h1>
      <p>
        Text to paste on YouTube, made from the week&apos;s results. Change anything you like. Your
        changes are kept in this browser.
      </p>
      {builds.length === 0 ? (
        <p className={styles.notice}>
          No build got a vote this week, so there&apos;s nothing to test yet.{' '}
          <Link to={results}>Pick builds to test on the results page</Link>.
        </p>
      ) : (
        <>
          <ul className={styles.checks} aria-label="Before you publish the video">
            {checks.map(([text, done, to]) => (
              <li key={to + text} className={clsx(done && styles.done)}>
                <Link to={to}>
                  {text}
                  <span>{done ? 'Done' : 'To do'}</span>
                </Link>
              </li>
            ))}
          </ul>
          {builds.length < 5 && (
            <p className={styles.notice}>
              {builds.length === 1 ? 'Only 1 build is' : `Only ${builds.length} builds are`} in this
              week. You can <Link to={results}>add your own picks on the results page</Link>.
            </p>
          )}
          {picks > 0 && (
            <p className={styles.dim}>
              {picks === 1 ? '1 build is your own pick' : `${picks} builds are your own picks`}, and
              the text says so.
            </p>
          )}
          <Timing id={id} week={week} onWeek={onWeek} />
          <section>
            <h2>Title ideas</h2>
            <ul className={styles.ideas}>
              {ideas.map((idea) => (
                <li key={idea}>
                  <span>{idea}</span>
                  <button
                    type="button"
                    className="dim-button"
                    aria-pressed={now('title') === idea}
                    disabled={now('title') === idea}
                    onClick={() => change('title', idea)}
                  >
                    {now('title') === idea ? 'Using it' : 'Use this'}
                  </button>
                  <button type="button" className="dim-button" onClick={() => copy('Title', idea)}>
                    Copy
                  </button>
                </li>
              ))}
            </ul>
          </section>
          {block('title', 'Title', '', maxTitle)}
          {block(
            'description',
            'Description',
            "Goes in the description box. It doesn't give away the scores.",
            maxDescription,
          )}
          {block('chapters', 'Chapters', 'YouTube makes chapters from times in the description.')}
          {problems.length > 0 && (
            <div className={styles.notice}>
              {now('chapters') && <p>YouTube won&apos;t show these chapters yet.</p>}
              {problems.map((p) => (
                <p key={p}>{p}</p>
              ))}
            </div>
          )}
          {untimed > 0 && now('chapters') !== '' && (
            <p className={styles.dim}>
              {untimed === 1 ? '1 build has' : `${untimed} builds have`} no time yet, so{' '}
              {untimed === 1 ? "it's" : "they're"} not in the chapters.
            </p>
          )}
          {block('credits', 'Credits', 'Goes at the end of the description.')}
          <div className={styles.whole}>
            <button
              type="button"
              className={clsx('dim-button', styles.primary)}
              onClick={() => copy('Description, chapters and credits', whole)}
            >
              Copy all
            </button>
            <Count n={whole.length} limit={maxDescription} />
            <span className={styles.dim}>
              Description, chapters and credits together, ready for the description box.
            </span>
          </div>
        </>
      )}
    </div>
  );
}

function Count({ n, limit }: { n: number; limit: number }) {
  return (
    <span className={clsx(styles.count, n > limit && styles.over)}>
      {n.toLocaleString()} of {limit.toLocaleString()} characters
      {n > limit && `, ${(n - limit).toLocaleString()} too many`}
    </span>
  );
}

function Block({
  name,
  about,
  value,
  limit,
  oneLine,
  edited,
  behind,
  onChange,
  onReset,
}: {
  name: string;
  about: string;
  value: string;
  limit?: number;
  oneLine: boolean;
  edited: boolean;
  /** The week changed after he edited this, so the page would write something else now */
  behind: boolean;
  onChange: (text: string) => void;
  onReset: () => void;
}) {
  const fieldId = useId();
  const shared = {
    id: fieldId,
    value,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      onChange(clean(e.target.value)),
  };
  return (
    <section>
      <div className={styles.head}>
        <h2>
          <label htmlFor={fieldId}>{name}</label>
        </h2>
        {limit !== undefined && <Count n={value.length} limit={limit} />}
        <button
          type="button"
          className="dim-button"
          disabled={!value}
          onClick={() => copy(name, value)}
        >
          Copy
        </button>
      </div>
      {about && <p className={styles.dim}>{about}</p>}
      {oneLine ? (
        <input type="text" {...shared} />
      ) : (
        <textarea rows={Math.min(24, value.split('\n').length + 1)} {...shared} />
      )}
      {edited && (
        <p className={clsx(behind ? styles.notice : styles.dim)}>
          {behind
            ? 'The week changed after you edited this. Your words were kept, so they may be out of date. '
            : 'You changed this. '}
          <button type="button" className={styles.linkButton} onClick={onReset}>
            {behind ? 'Use the new text' : 'Undo my changes'}
          </button>
        </p>
      )}
    </section>
  );
}
