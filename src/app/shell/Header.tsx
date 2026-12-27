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
import { compact } from 'app/utils/collections';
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
import { AppIcon, faExternalLinkAlt, menuIcon, searchIcon, settingsIcon } from './icons';
import { ourDiscord } from './links';
import { useIsPhonePortrait } from './selectors';

const logoStyles = {
  beta: styles.beta,
  dev: styles.dev,
  pr: styles.pr,
  release: undefined,
  test: undefined,
} as const;

const menuAnimateVariants: Variants = {
  open: { x: 0 },
  collapsed: { x: -250 },
};
const menuAnimateTransition: Transition<number> = { type: 'spring', duration: 0.3, bounce: 0 };

// TODO: finally time to hack apart the header styles!

export default function Header() {
  const dispatch = useThunkDispatch();
  const isPhonePortrait = useIsPhonePortrait();
  const account = useSelector(currentAccountSelector);
  const needsLogin = useSelector((state: RootState) => state.accounts.needsLogin);
  const session = useSession();

  // Hamburger menu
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
  const navLinkClassName = ({ isActive }: { isActive: boolean }) =>
    clsx(styles.menuItem, { [styles.active]: isActive });

  // Generic links about DIM
  const dimLinks = (
    <>
      <NavLink to="/search" className={navLinkClassName}>
        Search the site
      </NavLink>
      <NavLink to="/faq" className={navLinkClassName}>
        FAQ
      </NavLink>
      <NavLink to="/contact" className={navLinkClassName}>
        Contact
      </NavLink>
      <ExternalLink href={ourDiscord} className={styles.menuItem}>
        Join the Discord
      </ExternalLink>
      <NavLink to="/about" className={navLinkClassName}>
        {t('Header.About')}
      </NavLink>
      {communityOnline && (
        <NavLink to="/bug" state={{ from: pathname }} className={navLinkClassName}>
          Report a bug
        </NavLink>
      )}
      <button
        type="button"
        className={clsx(styles.menuItem, styles.menuButton)}
        onClick={() => {
          setDropdownOpen(false);
          reportPlayer$.next({});
        }}
      >
        Report in-game player
      </button>
      <NavLink to="/terms" className={navLinkClassName}>
        Terms
      </NavLink>
      <NavLink to="/privacy" className={navLinkClassName}>
        Privacy
      </NavLink>
      <NavLink to="/cookies" className={navLinkClassName}>
        Cookie settings
      </NavLink>
      {$SUPPORT_URL && (
        <NavLink to="/support" className={navLinkClassName}>
          Support the site
        </NavLink>
      )}
      {isStandalone && (
        <a className={styles.menuItem} onClick={() => window.location.reload()}>
          {t('Header.ReloadApp')}
        </a>
      )}
    </>
  );

  let links: {
    to: string;
    text: string;
    badge?: React.ReactNode;
  }[] = [];
  // The Destiny 2 menu, in groups
  let groups: { title: string; links: { to: string; text: string }[] }[] = [];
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

  if (account?.destinyVersion === 2) {
    const path = accountRoute(account);
    const link = (route: string, text: string) => ({ to: `${path}/${route}`, text });
    groups = [
      {
        title: 'Play',
        links: compact([
          showStart && link('start', 'New to Destiny?'),
          link('today', 'Today'),
          link('goals', 'Goals'),
          link('inventory', t('Header.Inventory')),
          link('drops', 'New Drops'),
          link('vendors', t('Vendors.Vendors')),
          link('progress', t('Progress.Progress')),
          link('records', t('Records.Title')),
          isPhonePortrait && link('item-feed', t('ItemFeed.Description')),
        ]),
      },
      {
        title: 'Build',
        links: [
          link('builds', 'Builds'),
          link('scroll', 'Scroll Builds'),
          link('guns', 'Guns'),
          link('challenge', 'Weekly Challenge'),
          link('wheel', 'Exotic Wheel'),
          link('tested', 'Tested Builds'),
          link('ideas', 'Build Ideas'),
          link('finder', 'Build Finder'),
          link('loadouts', t('Loadouts.Loadouts')),
          link('armor', 'Armor Picker'),
          link('organizer', t('Organizer.Organizer')),
        ],
      },
      {
        title: 'Track',
        links: compact([
          link('wishlist', 'Wishlist'),
          link('matches', 'Match Log'),
          link('tiers', 'Tier List'),
          link('setups', 'Setups'),
          communityOnline && link('badges', 'Titles and Badges'),
          communityOnline && link('notifications', 'Notifications'),
          session?.user.admin && link('owner', 'Owner Page'),
        ]),
      },
    ];
  }
  if (needsLogin) {
    groups = [
      {
        title: 'Look around',
        links: [
          ...(showStart ? [{ to: '/start', text: 'New to Destiny?' }] : []),
          { to: '/builds', text: 'Builds' },
          { to: '/guns', text: 'Guns' },
          { to: '/scroll', text: 'Scroll Builds' },
          { to: '/challenge', text: 'Weekly Challenge' },
          { to: '/wheel', text: 'Exotic Wheel' },
          { to: '/tested', text: 'Tested Builds' },
          { to: '/ideas', text: 'Build Ideas' },
          { to: '/setups', text: 'Setups' },
          { to: '/badges', text: 'Titles and Badges' },
        ],
      },
    ];
  }
  const quickRoutes = ['/today', '/goals', '/inventory', '/builds', '/finder', '/loadouts'];
  const quickLinks = groups
    .flatMap((g) => g.links)
    .filter((l) => needsLogin || quickRoutes.some((r) => l.to.endsWith(r)))
    .concat(needsLogin || !groups.length ? [] : [{ to: '/search', text: 'Search' }]);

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
          <button
            type="button"
            className={clsx(styles.menuItem, styles.menu)}
            ref={dropdownToggler}
            onClick={toggleDropdown}
            aria-haspopup="menu"
            aria-label={t('Header.Menu')}
            aria-expanded={dropdownOpen}
          >
            <AppIcon icon={menuIcon} />
            <MenuBadge />
          </button>
          <AnimatePresence>
            {dropdownOpen && (
              <motion.div
                key="dropdown"
                className={styles.dropdown}
                role="menu"
                initial="collapsed"
                animate="open"
                exit="collapsed"
                variants={menuAnimateVariants}
                transition={menuAnimateTransition}
              >
                <ClickOutside
                  ref={dropdownRef}
                  extraRef={dropdownToggler}
                  onClickOutside={hideDropdown}
                >
                  {destinyLinks}
                  {groups.map((g) => (
                    <div key={g.title} role="group" aria-label={g.title} className={styles.group}>
                      <span className={styles.groupTitle}>{g.title}</span>
                      {g.links.map((l) => (
                        <NavLink className={navLinkClassName} key={l.to} to={l.to}>
                          {l.text}
                        </NavLink>
                      ))}
                    </div>
                  ))}
                  <hr />
                  <NavLink className={navLinkClassName} to="/settings">
                    {t('Settings.Settings')}
                  </NavLink>
                  {!isPhonePortrait && (
                    <a className={styles.menuItem} onClick={showKeyboardHelp}>
                      {t('Header.KeyboardShortcuts')}
                    </a>
                  )}
                  {installable ? (
                    <a className={styles.menuItem} onClick={installDim}>
                      {t('Header.InstallDIM')}
                    </a>
                  ) : offerRelaunch ? (
                    <a className={styles.menuItem} onClick={reLaunchDim}>
                      {t('Header.LaunchDIMAlone')}{' '}
                      <AppIcon icon={faExternalLinkAlt} className={styles.launchSeparateIcon} />
                    </a>
                  ) : null}
                  {dimLinks}
                  <hr />
                  <MenuAccounts closeDropdown={hideDropdown} />
                </ClickOutside>
              </motion.div>
            )}
          </AnimatePresence>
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
          {quickLinks.length > 0 && (
            <nav className={styles.headerLinks} aria-label="Quick links">
              {quickLinks.map((l) => (
                <NavLink className={navLinkClassName} key={l.to} to={l.to}>
                  {l.text}
                </NavLink>
              ))}
            </nav>
          )}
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
      {isPhonePortrait && (needsLogin || account?.destinyVersion === 2) && (
        <BottomBar path={needsLogin ? undefined : accountRoute(account!)} />
      )}
    </PressTipRoot>
  );
}
