import ErrorBoundary from 'app/dim-ui/ErrorBoundary';
import { lazyWithRetry as lazy } from 'app/utils/chunk-load';
import { Navigate, Route, Routes, useLocation } from 'react-router';

const BuildsPage = lazy(() => import(/* webpackChunkName: "builds" */ 'app/community/BuildsPage'));
const BuildPage = lazy(() => import(/* webpackChunkName: "builds" */ 'app/community/BuildPage'));
const CreatorPage = lazy(
  () => import(/* webpackChunkName: "builds" */ 'app/community/CreatorPage'),
);
const ScrollPage = lazy(() => import(/* webpackChunkName: "scroll" */ 'app/scroll/ScrollPage'));
const ChallengePage = lazy(
  () => import(/* webpackChunkName: "challenge" */ 'app/challenge/ChallengePage'),
);
const SetupsPage = lazy(() => import(/* webpackChunkName: "setups" */ 'app/setups/SetupsPage'));

/** What people can look at without signing in. Everything else sends them to sign in. */
export default function PublicPages() {
  const { pathname, search } = useLocation();
  // Someone copied the address from their own signed-in page
  const shared = /^\/\d+\/d2(\/(?:builds|creators|scroll|setups|challenge)(?:\/.*)?)$/.exec(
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
