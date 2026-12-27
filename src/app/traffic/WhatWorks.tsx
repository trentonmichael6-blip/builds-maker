/* eslint css-modules/no-unused-class: off -- the owner's parts share one stylesheet */
import { Problem, Waiting } from 'app/dim-ui/State';
import { errorMessage } from 'app/utils/errors';
import { ReactNode, useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import * as styles from './Manage.m.scss';
import PostLinks from './PostLinks';
import { Stats, getStats } from './client';
import { places } from './links';
import { byWeek, top, weekStart } from './weeks';

const sources: Record<string, string> = {
  youtube: 'YouTube',
  shorts: 'YouTube Shorts',
  tiktok: 'TikTok',
  discord: 'Discord',
  x: 'X',
  search: 'Search engines',
  reddit: 'Reddit',
  link: 'Your short links',
  app: 'The installed app',
  direct: 'Typed in, or no way to tell',
  other: 'Other sites',
};
const pageNames: Record<string, string> = {
  builds: 'Builds',
  build: 'A build',
  guns: 'Guns',
  gun: 'A gun',
  challenge: 'Weekly Challenge',
  results: 'Challenge results',
  wheel: 'Exotic Wheel',
  tested: 'Tested builds',
  ideas: 'Build ideas',
  setups: 'Setups',
  creators: 'Creator pages',
  today: 'Today',
  start: 'New to Destiny',
  faq: 'FAQ',
  search: 'Search',
};

/** What brings people here and what sends them to YouTube, by week. */
export default function WhatWorks() {
  const [stats, setStats] = useState<Stats>();
  const [error, setError] = useState('');
  const [week, setWeek] = useState<number>();
  const load = useCallback(
    () =>
      getStats().then(
        (s) => {
          setStats(s);
          setError('');
        },
        (e) => setError(errorMessage(e)),
      ),
    [],
  );
  useEffect(() => {
    load();
  }, [load]);

  if (!stats) {
    return (
      <section className={styles.section}>
        <h2>What works</h2>
        {error ? <Problem onRetry={load}>{error}</Problem> : <Waiting>Loading the numbers</Waiting>}
      </section>
    );
  }
  const weeks = byWeek(stats);
  const post = new Map(stats.posts.map((p) => [p.name, p]));
  const build = new Map(stats.builds.map((b) => [b.id, b]));
  const link = new Map(stats.links.map((l) => [l.slug, l]));
  const video = new Map(stats.videos.map((v) => [v.id, v.title]));
  for (const b of stats.builds) {
    const id = /[\w-]{11}(?=$|[?&#])/.exec(b.video ?? '')?.[0];
    if (id && !video.has(id)) {
      video.set(id, b.title);
    }
  }
  const title = (id: string) => video.get(id) ?? `Video ${id}`;

  const brought = [
    ...top(stats, 'post', week).map(({ key, n }) => {
      const p = post.get(key);
      return {
        key: `post ${key}`,
        n,
        name: p?.label || key,
        about: p && places[p.source as keyof typeof places]?.name,
      };
    }),
    ...top(stats, 'visit', week).map(({ key, n }) => {
      const l = link.get(key);
      return {
        key: `link ${key}`,
        n,
        name: l?.video ? title(l.video) : l?.label || `/${key}`,
        about: `Short link /${key}`,
      };
    }),
  ].toSorted((a, b) => b.n - a.n);

  return (
    <section className={styles.section}>
      <h2>What works</h2>
      <p className={styles.dim}>
        Totals only, with nothing about who. Weeks start on Monday, UTC. Your own visits, builds and
        account don&apos;t count, once you have opened this page in that browser. The exception is
        the share pages for builds, where the site can&apos;t tell it&apos;s you.
        {stats.since !== null &&
          ` Visits are counted since ${new Date(stats.since * 86_400_000).toLocaleDateString('en-US', { dateStyle: 'medium', timeZone: 'UTC' })}.`}
      </p>
      {/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- scrolls sideways on phones */}
      <div className={styles.wide} tabIndex={0} role="region" aria-label="Totals by week">
        <table className={styles.table}>
          <thead>
            <tr>
              <th scope="col">Week of</th>
              <th scope="col">Visits</th>
              <th scope="col">Build views</th>
              <th scope="col">YouTube clicks</th>
              <th scope="col">Subscribe clicks</th>
              <th scope="col">Sign-ups</th>
              <th scope="col">Builds posted</th>
            </tr>
          </thead>
          <tbody>
            {weeks.map((w) => (
              <tr key={w.week}>
                <th scope="row">
                  {weekStart(w.week)}
                  {w.week === stats.week && <span className={styles.dim}> so far</span>}
                </th>
                {[w.visits, w.views, w.clicks, w.subscribe, w.signups, w.posted].map((n, i) => (
                  <td key={i}>{n.toLocaleString()}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <label className={styles.pick}>
        <span>Show the lists for</span>
        <select
          value={week ?? ''}
          onChange={(e) => setWeek(e.target.value ? Number(e.target.value) : undefined)}
        >
          <option value="">All {stats.weeks} weeks</option>
          {weeks.map((w) => (
            <option key={w.week} value={w.week}>
              {w.week === stats.week ? 'This week' : `Week of ${weekStart(w.week)}`}
            </option>
          ))}
        </select>
      </label>
      <div className={styles.tops}>
        <Top
          name="Videos and posts that bring people"
          count="visits"
          empty="Nobody has used one of your links yet."
          rows={brought}
        />
        <Top
          name="Top builds"
          count="views"
          empty="No build views yet."
          rows={top(stats, 'build', week).flatMap(({ key, n }) => {
            const b = build.get(key);
            return b
              ? {
                  key,
                  n,
                  name: <Link to={`../builds/${b.id}`}>{b.title}</Link>,
                  about: `by ${b.name}, ${b.up} up, ${b.down} down`,
                }
              : [];
          })}
        />
        <Top
          name="Where people come from"
          count="visits"
          empty="No visits yet."
          rows={top(stats, 'open', week).map((r) => ({ ...r, name: sources[r.key] ?? r.key }))}
        />
        <Top
          name="Videos people open on YouTube"
          count="clicks"
          empty="No clicks yet."
          rows={top(stats, 'youtube', week).map((r) => ({
            ...r,
            name: r.key === 'subscribe' ? 'Subscribe buttons' : title(r.key),
          }))}
        />
        <Top
          name="Pages that send people to YouTube"
          count="clicks"
          empty="No clicks yet."
          rows={top(stats, 'from', week).map((r) => ({ ...r, name: pageNames[r.key] ?? r.key }))}
        />
      </div>
      <PostLinks posts={stats.posts} counts={top(stats, 'post')} onChange={load} />
    </section>
  );
}

const SHOWN = 10;
function Top({
  name,
  count,
  empty,
  rows,
}: {
  name: string;
  count: string;
  empty: string;
  rows: { key: string; n: number; name: ReactNode; about?: string }[];
}) {
  const [all, setAll] = useState(false);
  return (
    <div>
      <h3>{name}</h3>
      {rows.length ? (
        <table className={styles.table}>
          <thead className={styles.unseen}>
            <tr>
              <th scope="col">Name</th>
              <th scope="col">{count}</th>
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, all ? undefined : SHOWN).map((r) => (
              <tr key={r.key}>
                <th scope="row">
                  {r.name}
                  {r.about && <span className={styles.dim}>{r.about}</span>}
                </th>
                <td>
                  {r.n.toLocaleString()} {r.n === 1 ? count.replace(/s$/, '') : count}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className={styles.dim}>{empty}</p>
      )}
      {rows.length > SHOWN && (
        <button type="button" className="dim-button" onClick={() => setAll(!all)}>
          {all ? 'Show fewer' : `Show all ${rows.length}`}
        </button>
      )}
    </div>
  );
}
