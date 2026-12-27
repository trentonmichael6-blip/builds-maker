import NotificationButton from './NotificationButton';
import { showNotification } from './notifications';

/** For small things that can be put back. Do it right away, then offer this instead of asking first. */
export function showUndo(title: string, undo: () => unknown) {
  showNotification({
    type: 'success',
    title,
    duration: 8000,
    body: <NotificationButton onClick={() => undo()}>Undo</NotificationButton>,
  });
}

/** Says it worked, with the next thing to do. */
export function showDone(title: string, next?: { label: string; go: () => unknown }) {
  showNotification({
    type: 'success',
    title,
    duration: next ? 8000 : 5000,
    body: next && <NotificationButton onClick={() => next.go()}>{next.label}</NotificationButton>,
  });
}
