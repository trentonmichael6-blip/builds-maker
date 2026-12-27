/* eslint css-modules/no-unused-class: off -- the beginner parts share one stylesheet */
import { ReactNode, useId, useMemo } from 'react';
import * as styles from './Learn.m.scss';
import { split } from './words';

/** Something to tap for a one-line meaning. The browser closes it on Escape or a tap outside. */
export function Meaning({
  children,
  title,
  meaning,
  className = styles.word,
}: {
  children: ReactNode;
  title: string;
  meaning: string;
  className?: string;
}) {
  const id = useId();
  return (
    <>
      <button type="button" className={className} data-sound="none" popoverTarget={id}>
        {children}
      </button>
      <span id={id} popover="auto" className={styles.meaning} data-print="no" role="note">
        <b>{title}</b>
        <span>{meaning}</span>
        <button type="button" className="dim-button" popoverTarget={id} popoverTargetAction="hide">
          Got it
        </button>
      </span>
    </>
  );
}

/** A text with its Destiny words marked. */
export default function Words({ text }: { text: string }) {
  const parts = useMemo(() => split(text), [text]);
  return parts.map((p, i) =>
    typeof p === 'string' ? (
      p
    ) : (
      <Meaning key={i} title={p.word} meaning={p.meaning}>
        {p.text}
      </Meaning>
    ),
  );
}
