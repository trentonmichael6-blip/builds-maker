/* eslint css-modules/no-unused-class: off -- the beginner parts share one stylesheet */
import ExternalLink from 'app/dim-ui/ExternalLink';
import NotFound from 'app/shell/NotFound';
import { longDate } from 'app/shell/page-dates';
import { usePageTitle } from 'app/utils/hooks';
import clsx from 'clsx';
import { useEffect } from 'react';
import { Link, useParams } from 'react-router';
import * as styles from './Learn.m.scss';
import Words from './Words';
import { guides, useDescription, useStale } from './guides';

/** Every guide in one line. */
export function GuideList({ not }: { not?: string }) {
  return (
    <ul className={styles.guides}>
      {guides
        .filter((g) => g.id !== not)
        .map((g) => (
          <li key={g.id}>
            <Link to={`/learn/${g.id}`}>{g.title}</Link>
          </li>
        ))}
    </ul>
  );
}

/** One short guide. /learn alone lists them all. */
export default function LearnPage() {
  const { topic } = useParams();
  const guide = guides.find((g) => g.id === topic);
  const old = useStale();
  usePageTitle(guide ? `${guide.title}, Destiny 2 basics` : 'Learn the basics');
  useDescription(
    guide?.description ??
      'Short Destiny 2 guides in plain English, checked against Bungie’s own pages.',
  );
  useEffect(() => window.scrollTo(0, 0), [topic]);

  if (topic && !guide) {
    return <NotFound title="That guide isn't here">Pick one from the list instead.</NotFound>;
  }
  if (!guide) {
    return (
      <div className={clsx('dim-page', styles.page)}>
        <h1>Learn the basics</h1>
        <p className={styles.lead}>Short, in plain English, and in any order you like.</p>
        <GuideList />
        <p>
          <Link className="dim-button" to="/start">
            Get a starter build
          </Link>
        </p>
      </div>
    );
  }
  return (
    <article className={clsx('dim-page', styles.page)}>
      <Link to="/start">New to Destiny</Link>
      <h1>{guide.title}</h1>
      <p className={styles.dim}>
        Updated <time dateTime={guide.updated}>{longDate(guide.updated)}</time>
      </p>
      {old.includes(guide) && (
        <p className={styles.notice}>
          Destiny changed since this was written. We&apos;re checking it again, so a detail may be
          off.
        </p>
      )}
      <p className={styles.lead}>{guide.intro}</p>
      {guide.sections.map((s) => (
        <section key={s.h}>
          <h2>{s.h}</h2>
          {s.p?.map((p) => (
            <p key={p}>
              <Words text={p} />
            </p>
          ))}
          {s.list && (
            <ul>
              {s.list.map((x) => (
                <li key={x}>
                  <Words text={x} />
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}
      <div className={styles.row}>
        {guide.links.map(([name, to]) => (
          <Link key={to} className="dim-button" to={to}>
            {name}
          </Link>
        ))}
        <Link className="dim-button" to="/start">
          Get a starter build
        </Link>
      </div>
      <h2>More basics</h2>
      <GuideList not={guide.id} />
      <p className={styles.dim}>
        Checked against Bungie&apos;s own guides:{' '}
        {guide.sources.map(([name, url], i) => (
          <span key={url}>
            {i > 0 && ', '}
            <ExternalLink href={url}>{name}</ExternalLink>
          </span>
        ))}
        . Tap a dotted word to see what it means.
      </p>
    </article>
  );
}
