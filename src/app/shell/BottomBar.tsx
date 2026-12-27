import clsx from 'clsx';
import React, { useEffect } from 'react';
import { NavLink, useLocation } from 'react-router';
import * as styles from './BottomBar.m.scss';
import MenuBadge from './MenuBadge';
import { families, mainPages, placeOf } from './menu';

/** The same pages as the main menu, in fewer letters */
const tabs: Record<string, { text: string; icon: string }> = {
  '/builds': { text: 'Builds', icon: 'M12 3 21 12 12 21 3 12zM12 9l3 3-3 3-3-3z' },
  '/wheel': {
    text: 'Wheel',
    icon: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 3v18M3 12h18M5.600 5.600l12.800 12.800M18.400 5.600 5.600 18.400',
  },
  '/guns': { text: 'Guns', icon: 'M2 8h19v4h-9l-1 3H8l-1 5H3l2-8H2zM17 8V6' },
  '/loadouts': {
    text: 'Loadouts',
    icon: 'M12 3 20 6v6c0 5-3.500 7.500-8 9-4.500-1.500-8-4-8-9V6z',
  },
};

/** The main pages, in thumb reach on a phone. The path is empty when nobody is signed in. */
export default function BottomBar({
  path,
  more,
  open,
  onMore,
}: {
  path: string;
  more: React.Ref<HTMLButtonElement>;
  open: boolean;
  onMore: (e: React.MouseEvent) => void;
}) {
  // Pages leave room for the bar through this class
  useEffect(() => {
    document.documentElement.classList.add('bottom-bar');
    return () => document.documentElement.classList.remove('bottom-bar');
  }, []);
  const place = placeOf(useLocation().pathname);
  const family = families.find((f) => f.some((p) => p.to === place))?.[0].to;
  return (
    <nav data-chrome className={styles.bar} aria-label="Main menu">
      {mainPages
        .filter((p) => p.to in tabs)
        .map((p) => (
          <NavLink
            key={p.to}
            to={path + p.to}
            className={({ isActive }) =>
              clsx(styles.tab, (isActive || p.to === family) && styles.active)
            }
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d={tabs[p.to].icon} />
            </svg>
            {tabs[p.to].text}
          </NavLink>
        ))}
      <button
        ref={more}
        type="button"
        className={clsx(styles.tab, styles.more, open && styles.active)}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={onMore}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4 7h16M4 12h16M4 17h16" />
        </svg>
        More
        <MenuBadge />
      </button>
    </nav>
  );
}
