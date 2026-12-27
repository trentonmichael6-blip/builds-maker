import { communityOnline } from 'app/community/client';
import { Link, useLocation } from 'react-router';
import * as styles from './Footer.m.scss';

/** Tools and feeds fill the whole screen, so the footer stays off them. */
const reading =
  /^(?:\/\d+\/d2)?\/(?:builds|guns|creators|challenge|wheel|tested|ideas|setups|search|faq|contact|about|privacy|terms|cookies|bug|support)(?:\/|$)/;

export default function Footer() {
  const { pathname } = useLocation();
  if (!reading.test(pathname)) {
    return null;
  }
  return (
    <footer data-chrome className={styles.footer}>
      <nav aria-label="About the site">
        <Link to="/faq">FAQ</Link>
        <Link to="/contact">Contact</Link>
        {communityOnline && (
          <Link to="/bug" state={{ from: pathname }}>
            Report a bug
          </Link>
        )}
        <Link to="/about">About</Link>
        <Link to="/terms">Terms</Link>
        <Link to="/privacy">Privacy</Link>
        <Link to="/cookies">Cookie settings</Link>
      </nav>
      <p>Fan-made. Not affiliated with Bungie. Destiny content and images belong to Bungie.</p>
    </footer>
  );
}
