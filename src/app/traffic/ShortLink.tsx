/* eslint css-modules/no-unused-class: off -- the home block and short links share one stylesheet */
import { currentAccountMembershipIdSelector, destinyVersionSelector } from 'app/accounts/selectors';
import ShowPageLoading from 'app/dim-ui/ShowPageLoading';
import { t } from 'app/i18next-t';
import { accountRoute } from 'app/routes';
import { RootState } from 'app/store/types';
import { usePageTitle } from 'app/utils/hooks';
import clsx from 'clsx';
import { useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import { Link, Navigate } from 'react-router';
import * as styles from './Traffic.m.scss';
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
    <div className={clsx('dim-page', styles.lost)}>
      <h1>This link doesn&apos;t go anywhere</h1>
      <p>/{slug} may have a typo, or it was taken down.</p>
      <p>
        <Link className="dim-button" to="/builds">
          See the builds
        </Link>
      </p>
    </div>
  );
}
