import { hasValidAuthTokens } from 'app/bungie-api/oauth-tokens';
import ErrorBoundary from 'app/dim-ui/ErrorBoundary';
import { lazyWithRetry as lazy } from 'app/utils/chunk-load';
import { noop } from 'app/utils/functions';
import { Navigate, Route, Routes, useLocation } from 'react-router';

const loadBuilds = () => import(/* webpackChunkName: "builds" */ 'app/community/BuildsPage');
const loadScroll = () => import(/* webpackChunkName: "scroll" */ 'app/scroll/ScrollPage');
const loadChallenge = () =>
  import(/* webpackChunkName: "challenge" */ 'app/challenge/ChallengePage');
const loadGunPages = () => import(/* webpackChunkName: "guns" */ 'app/guns/GunsPage');
const loadSetups = () => import(/* webpackChunkName: "setups" */ 'app/setups/SetupsPage');
const BuildsPage = lazy(loadBuilds);
const BuildPage = lazy(() => import(/* webpackChunkName: "builds" */ 'app/community/BuildPage'));
const CreatorPage = lazy(
  () => import(/* webpackChunkName: "builds" */ 'app/community/CreatorPage'),
);
const ScrollPage = lazy(loadScroll);
const ChallengePage = lazy(loadChallenge);
const GunsPage = lazy(loadGunPages);
const GunPage = lazy(() => import(/* webpackChunkName: "guns" */ 'app/guns/GunPage'));
const SetupsPage = lazy(loadSetups);
const ResultsPage = lazy(
  () => import(/* webpackChunkName: "challenge" */ 'app/tested/ResultsPage'),
);
const TestedPage = lazy(() => import(/* webpackChunkName: "tested" */ 'app/tested/TestedPage'));
const WheelPage = lazy(() => import(/* webpackChunkName: "wheel" */ 'app/wheel/WheelPage'));
const IdeasPage = lazy(() => import(/* webpackChunkName: "ideas" */ 'app/ideas/IdeasPage'));
const ThumbnailPage = lazy(
  () => import(/* webpackChunkName: "thumbnail" */ 'app/thumbnail/ThumbnailPage'),
);
const ShowPage = lazy(() => import(/* webpackChunkName: "show" */ 'app/show/ShowPage'));

if (!hasValidAuthTokens()) {
  // Start on the page's code now, while the app is still loading its translations
  const path = window.location.pathname;
  const load = path.includes('/scroll')
    ? loadScroll
    : path.includes('/setups')
      ? loadSetups
      : path.includes('/guns')
        ? loadGunPages
        : path.includes('/challenge')
          ? loadChallenge
          : loadBuilds;
  load().catch(noop); // the page shows any error when it gets there
}

/** What people can look at without signing in. Everything else sends them to sign in. */
export default function PublicPages() {
  const { pathname, search } = useLocation();
  // Someone copied the address from their own signed-in page
  const shared =
    /^\/\d+\/d2(\/(?:builds|guns|creators|scroll|setups|challenge|wheel|tested|show|ideas|thumbnail)(?:\/.*)?)$/.exec(
      pathname,
    )?.[1];
  if (shared && !/^\/builds\/(?:new|[^/]+\/edit)$/.test(shared)) {
    return <Navigate to={shared + search} replace />;
  }
  const page = (name: string, element: React.ReactNode) => (
    <ErrorBoundary name={name} key={name}>
      {element}
    </ErrorBoundary>
  );
  return (
    <Routes>
      <Route index element={<Navigate to="/builds" replace />} />
      <Route path="builds" element={page('builds', <BuildsPage />)} />
      <Route path="builds/:buildId" element={page('build', <BuildPage />)} />
      <Route path="creators/:personId" element={page('creator', <CreatorPage />)} />
      <Route path="challenge" element={page('challenge', <ChallengePage />)} />
      <Route path="challenge/:challengeId" element={page('results', <ResultsPage />)} />
      <Route path="wheel" element={page('wheel', <WheelPage />)} />
      <Route path="tested" element={page('tested', <TestedPage />)} />
      <Route path="show/:buildId" element={page('show', <ShowPage />)} />
      <Route path="ideas" element={page('ideas', <IdeasPage />)} />
      <Route path="thumbnail/:buildId" element={page('thumbnail', <ThumbnailPage />)} />
      <Route path="guns" element={page('guns', <GunsPage />)} />
      <Route path="guns/:gunId" element={page('gun', <GunPage />)} />
      <Route path="scroll" element={page('scroll', <ScrollPage />)} />
      <Route path="setups" element={page('setups', <SetupsPage />)} />
      {['builds/new', 'builds/:buildId/edit', '*'].map((path) => (
        <Route
          key={path}
          path={path}
          element={<Navigate to="/login" replace state={{ path: `${pathname}${search}` }} />}
        />
      ))}
    </Routes>
  );
}
