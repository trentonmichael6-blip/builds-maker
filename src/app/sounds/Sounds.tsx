import { notifications$ } from 'app/notifications/notifications';
import { useEventBusListener } from 'app/utils/hooks';
import { useCallback, useEffect } from 'react';
import { play, soundFor } from './sounds';

/** Plays the interface sounds for the whole site. Renders nothing. */
export default function Sounds() {
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const sound = soundFor(e.target instanceof Element ? e.target : null);
      if (sound) {
        play(sound);
      }
    };
    document.addEventListener('click', onClick, { capture: true });
    return () => document.removeEventListener('click', onClick, { capture: true });
  }, []);
  useEventBusListener(
    notifications$,
    useCallback((n) => {
      if (n.type === 'success' || n.type === 'error') {
        play(n.type);
      } else if (n.promise) {
        // Applying a loadout or moving an item: play when it finishes
        n.promise.then(
          () => play('success'),
          () => play('error'),
        );
      }
    }, []),
  );
  return null;
}
