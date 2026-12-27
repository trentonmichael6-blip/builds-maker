/* eslint css-modules/no-unused-class: off -- the search parts share one stylesheet */
import BungieImage from 'app/dim-ui/BungieImage';
import Cave, { isCave } from 'app/extras/Cave';
import { usePageTitle } from 'app/utils/hooks';
import clsx from 'clsx';
import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import * as styles from './SiteSearch.m.scss';
import { Everything, Hit, loadEverything } from './client';
import { plain, search } from './fuzzy';
import { pages } from './pages';

const FEW = 6;

/** One box for builds, guns, exotics, creators and pages. */
export default function SearchPage() {
  const [params, setParams] = useSearchParams();
  const typed = params.get('q') ?? '';
  const q = useDeferredValue(typed);
  const [all, setAll] = useState<Everything>();
  const [more, setMore] = useState<string>();
  usePageTitle(typed ? `${typed}, search` : 'Search');

  const load = () => loadEverything().then(setAll);
  useEffect(() => {
    loadEverything().then(setAll);
  }, []);

  const groups = useMemo(() => {
    const group = (title: string, list: readonly Hit[]) => ({ title, ...search(q, list, 60) });
    const found = [
      group('Builds', all?.builds ?? []),
      group('Exotics', all?.exotics ?? []),
      group('Guns', all?.guns ?? []),
      group('Creators', all?.people ?? []),
      group('Pages', pages),
    ].filter((g) => g.items.length);
    const best = Math.max(0, ...found.map((g) => g.best));
    // Things that fit the words come before things that only look like them
    return found
      .filter((g) => best < 5 || g.best >= 2.4)
      .sort((a, b) => Number(b.best >= best - 2) - Number(a.best >= best - 2));
  }, [q, all]);
  const close = groups.length > 0 && Math.max(...groups.map((g) => g.best)) < 5;
  const words = plain(q);

  return (
    <div className={clsx('dim-page', styles.page)}>
      <h1>Search</h1>
      <input
        type="search"
        // They came here to type
        autoFocus
        aria-label="Search the site"
        placeholder="Builds, guns, exotics, creators and pages"
        maxLength={80}
        value={typed}
        onChange={(e) => {
          setMore(undefined);
          setParams(e.target.value ? { q: e.target.value } : {}, { replace: true });
        }}
      />
      {all && all.missing.length > 0 && (
        <p className={styles.notice}>
          The {all.missing.join(', and the ')} didn&apos;t load, so they are missing here.{' '}
          <button type="button" className="dim-button" onClick={load}>
            Try again
          </button>
        </p>
      )}
      <div role="status">
        {words && !all && !groups.length && <p>Looking…</p>}
        {words && close && <p>Nothing is called exactly that. These come close.</p>}
      </div>
      {isCave(words) && <Cave />}
      {groups.map((g) => {
        const open = more === g.title;
        return (
          <section key={g.title}>
            <h2>{g.title}</h2>
            <ul className={styles.hits}>
              {g.items.slice(0, open ? undefined : FEW).map((h) => (
                <li key={h.to}>
                  <Link to={h.to}>
                    {h.icon && <BungieImage src={h.icon} alt="" width={40} height={40} />}
                    <span>
                      <b dir="auto">{h.title}</b>
                      <small dir="auto">{h.about}</small>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
            {g.items.length > FEW && !open && (
              <button type="button" className="dim-button" onClick={() => setMore(g.title)}>
                Show more {g.title.toLowerCase()}
              </button>
            )}
          </section>
        );
      })}
      {words && all && !groups.length && !isCave(words) && (
        <section>
          <h2>No results for “{typed.trim()}”</h2>
          <p>
            Check the spelling, or use fewer words. One word from the name is enough, like
            “matchbook”.
          </p>
          <div className={styles.row}>
            <Link className="dim-button" to="/builds">
              Top builds
            </Link>
            <Link className="dim-button" to="/guns">
              All guns
            </Link>
            <Link className="dim-button" to="/ideas">
              Ask for a build
            </Link>
          </div>
        </section>
      )}
      {!words && (
        <section>
          <h2>Places to start</h2>
          <ul className={styles.hits}>
            {pages.slice(0, 8).map((p) => (
              <li key={p.to}>
                <Link to={p.to}>
                  <span>
                    <b>{p.title}</b>
                    <small>{p.about}</small>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
