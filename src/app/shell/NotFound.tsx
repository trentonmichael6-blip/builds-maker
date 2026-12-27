import Code from 'app/extras/Code';
import SearchBox from 'app/site-search/SearchBox';
import { usePageTitle } from 'app/utils/hooks';
import { Link } from 'react-router';
import * as styles from './NotFound.m.scss';

/** For addresses that go nowhere, and for things that were deleted. */
export default function NotFound({
  title = "This page isn't here",
  children = "It's probably in a loot pool that got sunset. Or the link has a typo.",
}: {
  title?: string;
  children?: React.ReactNode;
}) {
  usePageTitle('Page not found');
  return (
    <div className={`dim-page ${styles.page}`}>
      <Code className={styles.code} />
      <h1>{title}</h1>
      <p>{children}</p>
      <SearchBox />
      <div className={styles.row}>
        <Link className="dim-button" to="/builds">
          Top builds
        </Link>
        <Link className="dim-button" to="/">
          Home
        </Link>
      </div>
    </div>
  );
}
