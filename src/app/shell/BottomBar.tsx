import clsx from 'clsx';
import { useEffect } from 'react';
import { NavLink } from 'react-router';
import * as styles from './BottomBar.m.scss';

const tabs = [
  {
    to: 'today',
    text: 'Today',
    icon: 'M4 5h16v15H4zM4 10h16M8 2v5M16 2v5',
  },
  {
    to: 'inventory',
    text: 'Inventory',
    icon: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  },
  { to: 'builds', text: 'Builds', icon: 'M12 3 21 12 12 21 3 12zM12 9l3 3-3 3-3-3z' },
  { to: 'scroll', text: 'Scroll', icon: 'M6 3h12v18H6zM10.500 9v6l4.500-3z' },
  {
    to: 'loadouts',
    text: 'Loadouts',
    icon: 'M12 3 20 6v6c0 5-3.500 7.500-8 9-4.500-1.500-8-4-8-9V6z',
  },
];

const setups = {
  to: 'setups',
  text: 'Setups',
  icon: 'M3 4h18v12H3zM9 20h6M12 16v4',
};
const challenge = {
  to: 'challenge',
  text: 'Challenge',
  icon: 'M7 3h10v7a5 5 0 0 1-10 0zM7 5H4v3a3 3 0 0 0 3 3M17 5h3v3a3 3 0 0 1-3 3M12 15v4M8 21h8',
};
const publicTabs = [
  ...tabs.filter((t) => t.to === 'builds' || t.to === 'scroll'),
  challenge,
  setups,
];

/** The main pages, in thumb reach on a phone. No path means nobody is signed in. */
export default function BottomBar({ path }: { path?: string }) {
  // Pages leave room for the bar through this class
  useEffect(() => {
    document.documentElement.classList.add('bottom-bar');
    return () => document.documentElement.classList.remove('bottom-bar');
  }, []);
  return (
    <nav data-chrome className={styles.bar} aria-label="Main pages">
      {(path === undefined ? publicTabs : tabs).map((t) => (
        <NavLink
          key={t.to}
          to={`${path ?? ''}/${t.to}`}
          className={({ isActive }) => clsx(styles.tab, isActive && styles.active)}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d={t.icon} />
          </svg>
          {t.text}
        </NavLink>
      ))}
    </nav>
  );
}
