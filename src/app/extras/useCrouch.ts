/* eslint css-modules/no-unused-class: off -- these share one stylesheet */
import { RefObject, useEffect } from 'react';
import * as styles from './Extras.m.scss';
import { foundExtra, quick } from './extras';

/** `el` is the build's name. */
export function useCrouch(el: RefObject<HTMLElement | null>, ready: boolean) {
  useEffect(() => {
    const target = el.current;
    if (!ready || !target) {
      return;
    }
    const pressed = quick(6, 2500);
    const tapped = quick(8, 3000);
    const show = () => {
      foundExtra('c', 'Respect shown, more or less');
      target.classList.remove(styles.crouch);
      // Reading the size starts the animation over
      target.getBoundingClientRect();
      target.classList.add(styles.crouch);
    };
    const onKey = (e: KeyboardEvent) => {
      const typing =
        e.target instanceof HTMLElement &&
        (e.target.isContentEditable || /^(?:INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName));
      if (
        e.key.toLowerCase() === 'c' &&
        !e.repeat &&
        !typing &&
        !e.ctrlKey &&
        !e.metaKey &&
        pressed()
      ) {
        show();
      }
    };
    const onTap = () => {
      if (tapped()) {
        show();
      }
    };
    window.addEventListener('keydown', onKey);
    target.addEventListener('pointerup', onTap);
    return () => {
      window.removeEventListener('keydown', onKey);
      target.removeEventListener('pointerup', onTap);
    };
  }, [el, ready]);
}
