import { useEffect, useState } from 'react';
import { useLocation } from 'react-router';
import * as styles from './BackToTop.m.scss';

/** Pages with their own buttons in that corner, or that scroll by themselves */
const not =
  /\/(?:scroll|show|overlay|inventory|optimizer|organizer|loadouts|armor|vendors)(?:\/|$)/;

/** Shows up after a screen or so of scrolling. */
export default function BackToTop() {
  const { pathname } = useLocation();
  const [far, setFar] = useState(false);
  useEffect(() => {
    const look = () => setFar(window.scrollY > 1.2 * window.innerHeight);
    look();
    window.addEventListener('scroll', look, { passive: true });
    return () => window.removeEventListener('scroll', look);
  }, [pathname]);
  if (!far || not.test(pathname)) {
    return null;
  }
  return (
    <button
      type="button"
      data-chrome
      className={styles.top}
      aria-label="Back to top"
      onClick={() => {
        const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        window.scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' });
      }}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 19V5M5 12l7-7 7 7" />
      </svg>
    </button>
  );
}
