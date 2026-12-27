import { showNotification } from 'app/notifications/notifications';
import { noop } from 'app/utils/functions';
import clsx from 'clsx';
import { useEffect, useState } from 'react';
import * as styles from './CopyButton.m.scss';

/** Copies some text and says so on the button. */
export default function CopyButton({
  text,
  children,
  className,
  label,
}: {
  text: string | (() => string);
  children: React.ReactNode;
  className?: string;
  /** For screen readers, when the words on the button need more */
  label?: string;
}) {
  const [copied, setCopied] = useState(0);
  useEffect(() => {
    if (copied) {
      const timer = setTimeout(() => setCopied(0), 2000);
      return () => clearTimeout(timer);
    }
  }, [copied]);
  const copy = async () => {
    const value = typeof text === 'function' ? text() : text;
    try {
      await navigator.clipboard.writeText(value);
      setCopied(Date.now());
    } catch {
      showNotification({
        type: 'warning',
        title: "Your browser didn't let us copy it",
        body: `Copy it from here: ${value}`,
        duration: 20_000,
        onClick: () => false,
      });
    }
  };
  return (
    <>
      <button
        type="button"
        className={clsx('dim-button', className)}
        aria-label={copied ? undefined : label}
        onClick={() => {
          copy().catch(noop);
        }}
      >
        {copied ? 'Copied' : children}
      </button>
      <span role="status" className={styles.said}>
        {copied ? 'Copied' : ''}
      </span>
    </>
  );
}
