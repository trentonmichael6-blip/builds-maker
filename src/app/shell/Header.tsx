import MenuAccounts from 'app/accounts/MenuAccounts';
import { currentAccountSelector } from 'app/accounts/selectors';
import { communityOnline, useSession } from 'app/community/client';
import ExternalLink from 'app/dim-ui/ExternalLink';
import { PressTipRoot } from 'app/dim-ui/PressTip';
import Sheet from 'app/dim-ui/Sheet';
import { showCheatSheet$ } from 'app/hotkeys/HotkeysCheatSheet';
import { Hotkey } from 'app/hotkeys/hotkeys';
import { useHotkeys } from 'app/hotkeys/useHotkey';
import { t } from 'app/i18next-t';
import { useStartLink } from 'app/learn/hidden';
import Bell from 'app/notify/Bell';
import { reportPlayer$ } from 'app/report-player/open';
import { accountRoute } from 'app/routes';
import { SearchFilterRef } from 'app/search/SearchBar';
import { SignInLink } from 'app/sign-in/SignInPrompt';
import DimApiWarningBanner from 'app/storage/DimApiWarningBanner';
import { useThunkDispatch } from 'app/store/thunk-dispatch';
import { RootState } from 'app/store/types';
import StreamDeckButton from 'app/stream-deck/StreamDeckButton/StreamDeckButton';
import { streamDeckEnabledSelector } from 'app/stream-deck/selectors';
import Sync from 'app/sync/Sync';
import { isiOSBrowser } from 'app/utils/browsers';
import { useSetCSSVarToHeight } from 'app/utils/hooks';
import { infoLog } from 'app/utils/log';
import clsx from 'clsx';
import logo from 'images/bm-logo.svg';
import { AnimatePresence, Transition, Variants, motion } from 'motion/react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSelector } from 'react-redux';
import { Link, NavLink, useLocation } from 'react-router';
import { useSubscription } from 'use-subscription';
import ClickOutside from '../dim-ui/ClickOutside';
import SearchFilter from '../search/SearchFilter';
import AppInstallBanner from './AppInstallBanner';
import BottomBar from './BottomBar';
import * as styles from './Header.m.scss';
import MenuBadge from './MenuBadge';
import PostmasterWarningBanner from './PostmasterWarningBanner';
import RefreshButton from './RefreshButton';
import { setSearchQuery } from './actions';
import { installPrompt$ } from './app-install';
import { AppIcon, searchIcon, settingsIcon } from './icons';
import { ourDiscord } from './links';
import { MenuPage, families, gearPages, mainPages, placeOf, setups, useHas } from './menu';
import { useIsPhonePortrait } from './selectors';

const logoStyles = {
  beta: styles.beta,
  dev: styles.dev,
  pr: styles.pr,
  release: undefined,
  test: undefined,
} as const;

/** From the edge the button is on: under it on a computer, beside it on a phone */
const menuAnimateVariants: Variants = {
  open: { opacity: 1, x: 0, y: 0 },
  collapsed: (phone: boolean) =>
    phone ? { opacity: 1, x: 260, y: 0 } : { opacity: 0, x: 0, y: -8 },
};
const menuAnimateTransition: Transition<number> = { type: 'spring', duration: 0.3, bounce: 0 };

// TODO: finally time to hack apart the header styles!

export default function Header() {
  const dispatch = useThunkDispatch();
  const isPhonePortrait = useIsPhonePortrait();
  const account = useSelector(currentAccountSelector);
  const needsLogin = useSelector((state: RootState) => state.accounts.needsLogin);
  const session = useSession();

  // Everything that is not in the main menu
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownToggler = useRef<HTMLButtonElement>(null);
  const toggleDropdown = useCallback((e: React.MouseEvent | KeyboardEvent) => {
    e.preventDefault();
    setDropdownOpen((dropdownOpen) => !dropdownOpen);
  }, []);

  const hideDropdown = useCallback(() => {
    setDropdownOpen(false);
  }, []);

  // Mobile search bar
  const [showSearch, setShowSearch] = useState(false);
  const toggleSearch = () => setShowSearch((showSearch) => !showSearch);
  const hideSearch = useCallback(() => {
    if (showSearch) {
      setShowSearch(false);
    }
  }, [showSearch]);

  // Install DIM as a PWA
  const [promptIosPwa, setPromptIosPwa] = useState(false);
  const installPromptEvent = useSubscription(installPrompt$);

  const showInstallPrompt = () => {
    setPromptIosPwa(true);
    setDropdownOpen(false);
  };

  const installDim = () => {
    if (installPromptEvent) {
      installPromptEvent.prompt();
      installPromptEvent.userChoice.then((choiceResult) => {
        if (choiceResult.outcome === 'accepted') {
          infoLog('install', 'User installed DIM to desktop/home screen');
        } else {
          infoLog('install', 'User dismissed the install prompt');
        }
        installPrompt$.next(undefined);
      });
    } else {
      showInstallPrompt();
    }
  };

  // Is this running as an installed app?
  const isStandalone =
    window.navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches;

  const iosPwaAvailable = isiOSBrowser() && !isStandalone;

  const installable = installPromptEvent || iosPwaAvailable;

  const offerRelaunch =
    // as an alternative to installing,
    !isStandalone &&
    !installable &&
    // offer desktop users
    !isPhonePortrait;
  // the choice to relaunch in a no-tabs, less-UI window
  const reLaunchDim = () => {
    window.open(window.location.href, '_blank', 'resizable,scrollbars,status');
  };

  // Search filter
  const searchFilter = useRef<SearchFilterRef>(null);

  // Clear filter and close dropdown on path change
  const { pathname } = useLocation();
  useEffect(() => {
    setDropdownOpen(false);
    dispatch(setSearchQuery(''));
  }, [dispatch, pathname]);

  // Focus search when shown
  useEffect(() => {
    if (searchFilter.current && showSearch) {
      searchFilter.current.focusFilterInput();
    }
  }, [showSearch]);

  const dropdownRef = useRef<HTMLDivElement>(null);

  const [showStart] = useStartLink();
  const has = useHas();
  const navLinkClassName = ({ isActive }: { isActive: boolean }) =>
    clsx(styles.menuItem, { [styles.active]: isActive });

  const d2 = account?.destinyVersion === 2 && !needsLogin;
  const base = d2 ? accountRoute(account) : '';
  const onMain = mainPages.filter((l) => l.to !== '/start' || showStart);
  /** The tab row takes care of the rest of a family, so its menu link stays lit on all of them */
  const place = placeOf(pathname);
  const family = families.find((f) => f.some((l) => l.to === place))?.[0].to;
  const pageLink = (l: MenuPage) => (
    <NavLink
      key={l.to}
      to={base + l.to}
      className={({ isActive }) =>
        clsx(styles.menuItem, { [styles.active]: isActive || l.to === family })
      }
    >
      {l.text}
    </NavLink>
  );
  // On a phone the bar at the bottom has the main pages and this button
  const bottomBar = isPhonePortrait && (needsLogin || d2);

  let links: {
    to: string;
    text: string;
    badge?: React.ReactNode;
  }[] = [];
  if (account?.destinyVersion === 1) {
    const path = accountRoute(account);
    links = [
      { to: `${path}/inventory`, text: t('Header.Inventory') },
      { to: `${path}/vendors`, text: t('Vendors.Vendors') },
      { to: `${path}/optimizer`, text: t('LB.LB') },
      { to: `${path}/organizer`, text: t('Organizer.Organizer') },
      { to: `${path}/record-books`, text: t('RecordBooks.RecordBooks') },
      { to: `${path}/activities`, text: t('Activities.Activities') },
    ];
  }

  const linkNodes = links.map((link) => (
    <NavLink className={navLinkClassName} key={link.to} to={link.to}>
      {link.badge}
      {link.text}
    </NavLink>
  ));

  // Links about the current Destiny version
  const destinyLinks = linkNodes;

  const hotkeys = useMemo(() => {
    const hotkeys: Hotkey[] = [
      {
        combo: 'm',
        description: t('Hotkey.Menu'),
        callback: toggleDropdown,
      },
      {
        combo: 'f',
        description: t('Hotkey.StartSearch'),
        callback: (event) => {
          if (searchFilter.current) {
            searchFilter.current.focusFilterInput();
            if (isPhonePortrait) {
              setShowSearch(true);
            }
          }
          event.preventDefault();
          event.stopPropagation();
        },
      },
      {
        combo: 'shift+f',
        description: t('Hotkey.StartSearchClear'),
        callback: (event) => {
          if (searchFilter.current) {
            searchFilter.current.clearFilter();
            searchFilter.current.focusFilterInput();
            if (isPhonePortrait) {
              setShowSearch(true);
            }
          }
          event.preventDefault();
          event.stopPropagation();
        },
      },
    ];
    return hotkeys;
  }, [isPhonePortrait, toggleDropdown]);
  useHotkeys(hotkeys);

  const showKeyboardHelp = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    showCheatSheet$.next(true);
    setDropdownOpen(false);
  };

  // Calculate the true height of the header, for use in other things
  const headerRef = useRef<HTMLDivElement>(null);
  useSetCSSVarToHeight(headerRef, '--header-height');

  const streamDeckEnabled = $featureFlags.elgatoStreamDeck
    ? // eslint-disable-next-line react-hooks/rules-of-hooks
      useSelector(streamDeckEnabledSelector)
    : false;

  return (
    <PressTipRoot value={headerRef}>
      <header data-chrome className={styles.container} ref={headerRef}>
        <div className={styles.header}>
          <Link
            to="/"
            aria-label="Builds Maker home"
            className={clsx(styles.menuItem, styles.logoLink)}
          >
            <img
              className={clsx(styles.logo, logoStyles[$DIM_FLAVOR])}
              title={`v${$DIM_VERSION} (${$DIM_FLAVOR})`}
              src={logo}
              alt=""
            />
            <span className={styles.wordmark}>Builds Maker</span>
          </Link>
          {account?.destinyVersion !== 1 && (
            <nav className={styles.headerLinks} aria-label="Main menu">
              {onMain.map(pageLink)}
            </nav>
          )}
          <div className={styles.moreSpot}>
            {!bottomBar && (
              <button
                type="button"
                className={clsx(styles.menuItem, styles.menu)}
                ref={dropdownToggler}
                onClick={toggleDropdown}
                aria-haspopup="menu"
                aria-expanded={dropdownOpen}
              >
                More
                <MenuBadge />
              </button>
            )}
            <AnimatePresence>
              {dropdownOpen && (
                <motion.div
                  key="dropdown"
                  className={clsx(styles.dropdown, isPhonePortrait && styles.fromRight)}
                  role="menu"
                  initial="collapsed"
                  animate="open"
                  exit="collapsed"
                  custom={isPhonePortrait}
                  variants={menuAnimateVariants}
                  transition={menuAnimateTransition}
                >
                  <ClickOutside
                    ref={dropdownRef}
                    extraRef={dropdownToggler}
                    onClickOutside={hideDropdown}
                  >
                    {destinyLinks}
                    {account?.destinyVersion !== 1 && (
                      <div className={styles.mainHere}>
                        {onMain
                          // The bar at the bottom already has these
                          .filter((l) => !bottomBar || l.to === '/start')
                          .map(pageLink)}
                      </div>
                    )}
                    {d2 && gearPages.map(pageLink)}
                    {d2 && session && (
                      <NavLink
                        to={`${base}/creators/${session.user.id}`}
                        className={navLinkClassName}
                      >
                        My Page
                      </NavLink>
                    )}
                    {communityOnline && pageLink({ to: '/badges', text: 'Titles and Badges' })}
                    {has?.setups && pageLink(setups)}
                    {d2 && session?.user.admin && pageLink({ to: '/owner', text: 'Owner Page' })}
                    <hr />
                    <NavLink to="/search" className={navLinkClassName}>
                      Search
                    </NavLink>
                    <NavLink className={navLinkClassName} to="/settings">
                      {t('Settings.Settings')}
                    </NavLink>
                    <NavLink to="/faq" className={navLinkClassName}>
                      Help
                    </NavLink>
                    <ExternalLink href={ourDiscord} className={styles.menuItem}>
                      Join the Discord
                    </ExternalLink>
                    <button
                      type="button"
                      className={clsx(styles.menuItem, styles.menuButton)}
                      onClick={() => {
                        setDropdownOpen(false);
                        reportPlayer$.next({});
                      }}
                    >
                      Report a player
                    </button>
                    {installable ? (
                      <a className={styles.menuItem} onClick={installDim}>
                        {t('Header.InstallDIM')}
                      </a>
                    ) : null}
                    {isStandalone && (
                      <a className={styles.menuItem} onClick={() => window.location.reload()}>
                        {t('Header.ReloadApp')}
                      </a>
                    )}
                    {/* For the few who look for them, so they don't push the rest off the screen */}
                    <div className={styles.small}>
                      {communityOnline && (
                        <Link to="/bug" state={{ from: pathname }}>
                          Report a bug
                        </Link>
                      )}
                      <Link to="/contact">Contact</Link>
                      <Link to="/about">{t('Header.About')}</Link>
                      <Link to="/terms">Terms</Link>
                      <Link to="/privacy">Privacy</Link>
                      <Link to="/cookies">Cookie settings</Link>
                      {$SUPPORT_URL && <Link to="/support">Support the site</Link>}
                      {!isPhonePortrait && (
                        <button type="button" onClick={showKeyboardHelp}>
                          {t('Header.KeyboardShortcuts')}
                        </button>
                      )}
                      {offerRelaunch && (
                        <button type="button" onClick={reLaunchDim}>
                          {t('Header.LaunchDIMAlone')}
                        </button>
                      )}
                    </div>
                    {!needsLogin && (
                      <>
                        <hr />
                        <MenuAccounts closeDropdown={hideDropdown} />
                      </>
                    )}
                  </ClickOutside>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
          <div className={styles.headerRight}>
            {account && !isPhonePortrait && (
              <span className={styles.searchLink}>
                <SearchFilter onClear={hideSearch} ref={searchFilter} />
              </span>
            )}
            {streamDeckEnabled && <StreamDeckButton />}
            {communityOnline && account?.destinyVersion === 2 && !needsLogin && (
              <Bell to={`${accountRoute(account)}/notifications`} className={styles.menuItem} />
            )}
            {needsLogin && (
              <Link
                className={clsx(styles.menuItem, styles.siteSearch)}
                to="/search"
                aria-label="Search the site"
              >
                <AppIcon icon={searchIcon} />
              </Link>
            )}
            {needsLogin ? (
              <SignInLink className={styles.signIn}>Sign in</SignInLink>
            ) : (
              <RefreshButton className={styles.menuItem} />
            )}
            {!isPhonePortrait && (
              <Link className={styles.menuItem} to="/settings" title={t('Settings.Settings')}>
                <AppIcon icon={settingsIcon} />
              </Link>
            )}
            {!needsLogin && (
              <button
                type="button"
                aria-label="Search my gear"
                aria-expanded={showSearch}
                className={clsx(styles.menuItem, styles.searchButton)}
                onClick={toggleSearch}
              >
                <AppIcon icon={searchIcon} />
              </button>
            )}
          </div>
        </div>
        {account && isPhonePortrait && showSearch && (
          <span className="mobile-search-link">
            <SearchFilter onClear={hideSearch} ref={searchFilter} />
          </span>
        )}
        {isPhonePortrait && installable && <AppInstallBanner onClick={installDim} />}
        <Sync />
        <PostmasterWarningBanner />
        {$featureFlags.warnNoSync && <DimApiWarningBanner />}
        {promptIosPwa && (
          <Sheet header={<h1>{t('Header.InstallDIM')}</h1>} onClose={() => setPromptIosPwa(false)}>
            <p className={styles.pwaPrompt}>{t('Header.IosPwaPrompt')}</p>
          </Sheet>
        )}
      </header>
      {bottomBar && (
        <BottomBar path={base} more={dropdownToggler} open={dropdownOpen} onMore={toggleDropdown} />
      )}
    </PressTipRoot>
  );
}
