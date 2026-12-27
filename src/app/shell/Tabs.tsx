import { currentAccountSelector } from 'app/accounts/selectors';
import { accountRoute } from 'app/routes';
import { RootState } from 'app/store/types';
import clsx from 'clsx';
import { useEffect, useRef } from 'react';
import { useSelector } from 'react-redux';
import { NavLink, useLocation } from 'react-router';
import * as styles from './Tabs.m.scss';
import { placeOf, tabsFor, useHas } from './menu';

/** The row under the header that joins pages for the same job. */
export default function Tabs() {
  const account = useSelector(currentAccountSelector);
  const needsLogin = useSelector((state: RootState) => state.accounts.needsLogin);
  const has = useHas();
  const { pathname } = useLocation();
  const place = placeOf(pathname);
  const row = useRef<HTMLElement>(null);
  const signedIn = Boolean(account && !needsLogin);
  // The scroll feed fills the screen, and Destiny 1 has its own menu
  const tabs =
    place === '/scroll' || (signedIn && account?.destinyVersion === 1)
      ? []
      : tabsFor(place, has, signedIn);
  const { length } = tabs;

  // On a phone the open one can be past the edge
  useEffect(() => {
    const el = row.current;
    const on = el?.querySelector<HTMLElement>('[aria-current]');
    if (el && on) {
      el.scrollLeft = on.offsetLeft - (el.clientWidth - on.offsetWidth) / 2;
    }
  }, [place, length]);

  if (!length) {
    return null;
  }
  const base = signedIn && account ? accountRoute(account) : '';
  return (
    <nav ref={row} data-chrome className={styles.tabs} aria-label={`${tabs[0].text} pages`}>
      {tabs.map((p) => (
        <NavLink
          key={p.to}
          to={base + p.to}
          end
          className={({ isActive }) => clsx(styles.tab, isActive && styles.active)}
        >
          {p.text}
        </NavLink>
      ))}
    </nav>
  );
}
