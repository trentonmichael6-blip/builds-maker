/* eslint css-modules/no-unused-class: off -- these share one stylesheet */
import { useEffect } from 'react';
import * as styles from './Extras.m.scss';
import { foundExtra } from './extras';

export const isCave = (words: string) => /^(?:the )?loot cave$/.test(words);

export default function Cave() {
  useEffect(() => {
    // Not while they are still typing something longer
    const wait = setTimeout(() => foundExtra('b', 'Still the best farm in the solar system'), 700);
    return () => clearTimeout(wait);
  }, []);
  return (
    <section className={styles.cave}>
      <svg viewBox="0 0 240 90" aria-hidden="true">
        <path d="M0 90V52l26-22 30 8 34-30 44 12 32-10 40 30 34 6v44z" fill="#27313a" />
        <path d="M82 90V66l14-18 24-6 24 8 12 18v22z" fill="#07090c" />
        <g className={styles.eyes} fill="#ecd06a">
          <path d="M101 66l5 2-5 2zM113 66l-5 2 5 2z" />
          <path d="M126 74l5 2-5 2zM138 74l-5 2 5 2z" />
        </g>
      </svg>
      <p>You stand back and stare at the cave. Any second now.</p>
    </section>
  );
}
