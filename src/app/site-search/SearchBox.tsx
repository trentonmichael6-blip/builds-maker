/* eslint css-modules/no-unused-class: off -- the search parts share one stylesheet */
import clsx from 'clsx';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import * as styles from './SiteSearch.m.scss';

/** The box on its own, for pages that send people to the search page. */
export default function SearchBox({ autoFocus }: { autoFocus?: boolean }) {
  const navigate = useNavigate();
  const [typed, setTyped] = useState('');
  return (
    <form
      role="search"
      className={styles.box}
      onSubmit={(e) => {
        e.preventDefault();
        navigate(`/search?q=${encodeURIComponent(typed.trim())}`);
      }}
    >
      <input
        type="search"
        name="q"
        autoFocus={autoFocus}
        aria-label="Search the site"
        placeholder="Builds, guns, exotics, creators"
        maxLength={80}
        value={typed}
        onChange={(e) => setTyped(e.target.value)}
      />
      <button type="submit" className={clsx('dim-button', styles.primary)}>
        Search
      </button>
    </form>
  );
}
