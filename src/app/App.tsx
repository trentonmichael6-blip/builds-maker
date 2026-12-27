import { settingSelector } from 'app/dim-api/selectors';
import { RootState } from 'app/store/types';
import { lazyWithRetry as lazy } from 'app/utils/chunk-load';
import clsx from 'clsx';
import { Suspense } from 'react';
import { useSelector } from 'react-redux';
import { Navigate, Route, Routes, useLocation } from 'react-router';
import * as styles from './App.m.scss';
import { hasValidAuthTokens } from './bungie-api/oauth-tokens';
import Developer from './developer/Developer';
import AutoRefresh from './dim-ui/AutoRefresh';
import ClickOutsideRoot from './dim-ui/ClickOutsideRoot';
import ErrorBoundary from './dim-ui/ErrorBoundary';
import PageLoading from './dim-ui/PageLoading';
import ShowPageLoading from './dim-ui/ShowPageLoading';
import HotkeysCheatSheet from './hotkeys/HotkeysCheatSheet';
import { t } from './i18next-t';
import Login from './login/Login';
import NotificationsContainer from './notifications/NotificationsContainer';
import ReportPlayer from './report-player/ReportPlayer';
import BackToTop from './shell/BackToTop';
import { useNoChrome } from './shell/chrome';
import DefaultAccount from './shell/DefaultAccount';
import Footer from './shell/Footer';
import GATracker from './shell/GATracker';
import Header from './shell/Header';
import ScrollToTop from './shell/ScrollToTop';
import SneakyUpdates from './shell/SneakyUpdates';
import Tabs from './shell/Tabs';
import PublicPages from './sign-in/PublicPages';
import SignInPrompt from './sign-in/SignInPrompt';
import Sounds from './sounds/Sounds';
import WatchBar from './traffic/Watch';
import { noop } from './utils/functions';

// Everything that needs someone's gear. People looking around signed out don't download it.
const loadDestiny = () => import(/* webpackChunkName: "destiny" */ './shell/Destiny');
const Destiny = lazy(loadDestiny);
if (hasValidAuthTokens()) {
  loadDestiny().catch(noop); // the page shows any error when it gets there
}

const WhatsNew = lazy(
  () => import(/* webpackChunkName: "about-whatsnew-privacy-debug" */ './whats-new/WhatsNew'),
);
const SettingsPage = lazy(
  () => import(/* webpackChunkName: "settings" */ './settings/SettingsPage'),
);
const Debug = lazy(
  () => import(/* webpackChunkName: "about-whatsnew-privacy-debug" */ './debug/Debug'),
);
const Privacy = lazy(
  () => import(/* webpackChunkName: "about-whatsnew-privacy-debug" */ './shell/Privacy'),
);
const CookieSettings = lazy(
  () => import(/* webpackChunkName: "about-whatsnew-privacy-debug" */ './cookies/CookieSettings'),
);
const Terms = lazy(
  () => import(/* webpackChunkName: "about-whatsnew-privacy-debug" */ './shell/Terms'),
);
const ShortLink = lazy(() => import(/* webpackChunkName: "short-link" */ 'app/traffic/ShortLink'));
const OverlayPage = lazy(() => import(/* webpackChunkName: "overlay" */ 'app/overlay/OverlayPage'));
const BugPage = lazy(() => import(/* webpackChunkName: "bug" */ 'app/bugs/BugPage'));
const Support = lazy(
  () => import(/* webpackChunkName: "about-whatsnew-privacy-debug" */ './shell/Support'),
);
const Faq = lazy(
  () => import(/* webpackChunkName: "about-whatsnew-privacy-debug" */ './shell/Faq'),
);
const LearnPage = lazy(() => import(/* webpackChunkName: "learn" */ './learn/LearnPage'));
const Contact = lazy(
  () => import(/* webpackChunkName: "about-whatsnew-privacy-debug" */ './shell/Contact'),
);
const SearchPage = lazy(
  () => import(/* webpackChunkName: "site-search" */ './site-search/SearchPage'),
);
const About = lazy(
  () => import(/* webpackChunkName: "about-whatsnew-privacy-debug" */ './shell/About'),
);

export default function App() {
  const language = useSelector(settingSelector('language'));
  const itemQuality = useSelector(settingSelector('itemQuality'));
  const charColMobile = useSelector(settingSelector('charColMobile'));
  const needsLogin = useSelector((state: RootState) => state.accounts.needsLogin);
  // Short links like /ep12. They always end in a number, and no page does.
  const { pathname } = useLocation();
  const slug = /^\/([a-z][a-z-]{0,18}\d{1,4})\/?$/i.exec(pathname)?.[1].toLowerCase();
  const overlay = pathname.startsWith('/overlay/');
  useNoChrome(overlay, overlay);
  const needsDeveloper = useSelector((state: RootState) => state.accounts.needsDeveloper);

  // OBS shows this over a game, so there is nothing else on it, not even while it loads
  if (overlay) {
    return (
      <Suspense fallback={null}>
        <Routes>
          <Route path="overlay/:overlayKey" element={<OverlayPage />} />
        </Routes>
      </Suspense>
    );
  }

  return (
    <div
      key={`lang-${language}`}
      className={clsx(styles.app, `lang-${language}`, `char-cols-${charColMobile}`, {
        itemQuality,
      })}
    >
      <ScrollToTop />
      <GATracker />
      <SneakyUpdates />
      <ClickOutsideRoot>
        <Header />
        <Tabs />
        <PageLoading />
        <ErrorBoundary name="DIM Code">
          <Suspense fallback={<ShowPageLoading message={t('Loading.Code')} />}>
            {slug ? (
              <ShortLink slug={slug} />
            ) : (
              <Routes>
                <Route
                  path="about"
                  element={
                    <ErrorBoundary name="about" key="about">
                      <About />
                    </ErrorBoundary>
                  }
                />
                <Route
                  path="bug"
                  element={
                    <ErrorBoundary name="bug" key="bug">
                      <BugPage />
                    </ErrorBoundary>
                  }
                />
                <Route path="support" element={<Support />} />
                <Route
                  path="learn"
                  element={
                    <ErrorBoundary name="learn" key="learn">
                      <LearnPage />
                    </ErrorBoundary>
                  }
                />
                <Route
                  path="learn/:topic"
                  element={
                    <ErrorBoundary name="learn" key="learn">
                      <LearnPage />
                    </ErrorBoundary>
                  }
                />
                <Route
                  path="search"
                  element={
                    <ErrorBoundary name="search" key="search">
                      <SearchPage />
                    </ErrorBoundary>
                  }
                />
                <Route
                  path="faq"
                  element={
                    <ErrorBoundary name="faq" key="faq">
                      <Faq />
                    </ErrorBoundary>
                  }
                />
                <Route
                  path="contact"
                  element={
                    <ErrorBoundary name="contact" key="contact">
                      <Contact />
                    </ErrorBoundary>
                  }
                />
                <Route
                  path="privacy"
                  element={
                    <ErrorBoundary name="privacy" key="privacy">
                      <Privacy />
                    </ErrorBoundary>
                  }
                />
                <Route
                  path="cookies"
                  element={
                    <ErrorBoundary name="cookies" key="cookies">
                      <CookieSettings />
                    </ErrorBoundary>
                  }
                />
                <Route
                  path="terms"
                  element={
                    <ErrorBoundary name="terms" key="terms">
                      <Terms />
                    </ErrorBoundary>
                  }
                />
                <Route
                  path="whats-new"
                  element={
                    <ErrorBoundary name="whatsNew" key="whatsNew">
                      <WhatsNew />
                    </ErrorBoundary>
                  }
                />
                <Route
                  path="login"
                  element={
                    <ErrorBoundary name="login" key="login">
                      {needsLogin ? <Login /> : <Navigate to="/" replace />}
                    </ErrorBoundary>
                  }
                />
                <Route
                  path="settings"
                  element={
                    <ErrorBoundary name="settings" key="settings">
                      <SettingsPage />
                    </ErrorBoundary>
                  }
                />
                {$DIM_FLAVOR === 'dev' && (
                  <Route
                    path="debug"
                    element={
                      <ErrorBoundary name="debug" key="debug">
                        <Debug />
                      </ErrorBoundary>
                    }
                  />
                )}
                {$DIM_FLAVOR === 'dev' && (
                  <Route
                    path="developer"
                    element={
                      <ErrorBoundary name="developer" key="developer">
                        <Developer />
                      </ErrorBoundary>
                    }
                  />
                )}
                {needsLogin ? (
                  <Route
                    path="*"
                    element={
                      $DIM_FLAVOR === 'dev' && needsDeveloper ? (
                        <Navigate to="/developer" />
                      ) : (
                        <PublicPages />
                      )
                    }
                  />
                ) : (
                  <>
                    <Route path="armory/*" element={<DefaultAccount />} />
                    <Route path="builds/*" element={<DefaultAccount />} />
                    <Route path="creators/*" element={<DefaultAccount />} />
                    <Route path="guns/*" element={<DefaultAccount />} />
                    <Route path="challenge" element={<DefaultAccount />} />
                    <Route path=":membershipId/:destinyVersion/*" element={<Destiny />} />
                    <Route path="*" element={<DefaultAccount />} />
                  </>
                )}
              </Routes>
            )}
          </Suspense>
        </ErrorBoundary>
        <WatchBar />
        <ReportPlayer />
        <Footer />
        <BackToTop />
        <NotificationsContainer />
        <Sounds />
        <SignInPrompt />
        <AutoRefresh />
        <HotkeysCheatSheet />
      </ClickOutsideRoot>
    </div>
  );
}
