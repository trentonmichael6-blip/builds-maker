/* eslint css-modules/no-unused-class: off -- the badge parts share one stylesheet */
import clsx from 'clsx';
import * as styles from './Badges.m.scss';

/** Drawn for this site. Each one sits in the same eight-sided frame. */
const art: Record<string, React.ReactNode> = {
  'first-light': (
    <>
      <path d="M12 32a12 12 0 0 1 24 0z" />
      <path d="M24 11v5M11.3 17.3l3.5 3.5M36.7 17.3l-3.5 3.5M8 36h32" className="line" />
    </>
  ),
  'mad-scientist': (
    <>
      <path d="M20 11h8M22 11v9l-9 15h22l-9-15v-9" className="line" />
      <path d="M17 29h14l3.5 6h-21z" />
      <circle cx="30" cy="16" r="1.8" />
      <circle cx="33.5" cy="20.5" r="1.3" />
    </>
  ),
  remixer: (
    <>
      <path d="M13 21a11.5 11.5 0 0 1 20-4.5M35 27a11.5 11.5 0 0 1-20 4.5" className="line" />
      <path d="M35.5 10v9h-9zM12.5 38v-9h9z" />
      <path d="M24 20l4 4-4 4-4-4z" />
    </>
  ),
  'copied-homework': (
    <>
      <path d="M19 11h16v21h-4M13 16h16v21H13z" className="line" />
      <path d="M16.5 21h9v2h-9zM16.5 26h9v2h-9zM16.5 31h5v2h-5z" />
    </>
  ),
  'wheel-survivor': (
    <>
      <circle cx="24" cy="25" r="12" className="line" />
      <path d="M24 13v8M24 29v8M12 25h8M28 25h8" className="line" />
      <path d="M20 7h8l-4 7zM24 22l3 3-3 3-3-3z" />
    </>
  ),
  'certified-menace': (
    <>
      <path d="M11 14l7 5h12l7-5-2 13-5 4v6H18v-6l-5-4z" className="line" />
      <path d="M17 23l5 2.5-5 2zM31 23l-5 2.5 5 2zM22 32h4v5h-4z" />
    </>
  ),
  'guardian-approved': (
    <>
      <path d="M24 10l12 4v10c0 7-5 11-12 14-7-3-12-7-12-14V14z" className="line" />
      <path d="M24 16l7 7h-4.5v8h-5v-8H17z" />
    </>
  ),
  'as-seen': (
    <>
      <path d="M10 15h28v19H10z" className="line" />
      <path d="M21 20l8 4.5-8 4.5zM16 37.5h16v2H16z" />
    </>
  ),
  'day-one': (
    <>
      <path d="M15 10v29" className="line" />
      <path d="M17 12h18l-5 6.5 5 6.5H17z" />
      <path d="M23 15.5l2.5-1v8" className="cut" />
    </>
  ),
};
const last = (
  <>
    <path d="M12 36c1-8 0-12-3-16 5 2 7 6 8 11 0-8 1-13 5-19-1 8 0 12 1 18 1-6 3-10 7-13-2 6-2 9-2 14 2-4 4-6 8-7-3 4-4 7-4 12z" />
    <path d="M11 11l26 26M37 11L11 37" className="line" />
  </>
);
const unknown = (
  <>
    <path d="M18 19a6 6 0 1 1 9 5.2c-2 1.2-3 2.3-3 4.8" className="line" />
    <path d="M24 32l2.2 2.2L24 36.4l-2.2-2.2z" />
  </>
);

export default function BadgeArt({
  id,
  locked,
  size = 64,
}: {
  id: string;
  locked?: boolean;
  size?: number;
}) {
  return (
    <svg
      className={clsx(styles.art, locked && styles.locked)}
      viewBox="0 0 48 48"
      width={size}
      height={size}
      aria-hidden="true"
    >
      <path d="M15 2h18l13 13v18L33 46H15L2 33V15z" className={styles.frame} />
      <path d="M16.2 5h15.6L43 16.2v15.6L31.8 43H16.2L5 31.8V16.2z" className={styles.inner} />
      <g>{id === 'x' ? last : (art[id] ?? unknown)}</g>
    </svg>
  );
}
