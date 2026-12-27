import { currentAccountMembershipIdSelector, destinyVersionSelector } from 'app/accounts/selectors';
import ShowPageLoading from 'app/dim-ui/ShowPageLoading';
import { t } from 'app/i18next-t';
import { accountRoute } from 'app/routes';
import NotFound from 'app/shell/NotFound';
import { RootState } from 'app/store/types';
import { usePageTitle } from 'app/utils/hooks';
import { useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import { Navigate } from 'react-router';
import { openLink } from './client';

/** One visit is one count, however many times React runs the effect. */
const opened = new Map<string, Promise<string | undefined>>();
function openOnce(slug: string) {
  let target = opened.get(slug);
  if (!target) {
    // When the server is down, the builds page is the next best thing
    target = openLink(slug).catch(() => 'builds');
    opened.set(slug, target);
  }
  return target;
}

/** Sends someone from /ep12 to the page behind it. */
export default function ShortLink({ slug }: { slug: string }) {
  const [found, setFound] = useState<{ slug: string; target?: string }>();
  const needsLogin = useSelector((state: RootState) => state.accounts.needsLogin);
  const membershipId = useSelector(currentAccountMembershipIdSelector);
  const destinyVersion = useSelector(destinyVersionSelector);
  usePageTitle('Builds Maker');

  useEffect(() => {
    let canceled = false;
    openOnce(slug).then((target) => {
      if (!canceled) {
        setFound({ slug, target });
      }
    });
    return () => {
      canceled = true;
    };
  }, [slug]);

  if (found?.slug !== slug) {
    return <ShowPageLoading message={t('Loading.Code')} />;
  }
  if (found.target) {
    // Going straight to the signed-in address keeps the back button working
    const base = !needsLogin && membershipId ? accountRoute({ membershipId, destinyVersion }) : '';
    return <Navigate to={`${base}/${found.target}`} replace />;
  }
  return (
    <NotFound title="This link doesn't go anywhere">
      /{slug} may have a typo, or it was taken down.
    </NotFound>
  );
}
