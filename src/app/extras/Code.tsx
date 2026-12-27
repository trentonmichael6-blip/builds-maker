/* eslint css-modules/no-unused-class: off -- these share one stylesheet */
import { useState } from 'react';
import * as styles from './Extras.m.scss';
import { foundExtra } from './extras';

const SHOTS = 5;

/** The number on the page for lost links. */
export default function Code({ className }: { className?: string }) {
  const [n, setN] = useState(0);
  const open = n >= SHOTS;
  return (
    // Only a picture of a number. Nothing is missed without it.
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
    <p
      className={className}
      onClick={() => {
        setN(n + 1);
        if (n + 1 === SHOTS) {
          foundExtra('a', 'You shot the wall, and it was a door');
        }
      }}
    >
      <span className={styles.wall}>
        {'404'.split('').map((d, i) => (
          <span key={i} className={open ? styles.gone : undefined}>
            {d}
          </span>
        ))}
        {open && <span className={styles.behind}>Nothing back here. Nice instincts.</span>}
      </span>
    </p>
  );
}
