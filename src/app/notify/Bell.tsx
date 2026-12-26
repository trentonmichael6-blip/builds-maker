/* eslint css-modules/no-unused-class: off -- the bell and the page share one stylesheet */
import clsx from 'clsx';
import { NavLink } from 'react-router';
import * as styles from './Notify.m.scss';
import { useUnread } from './unread';

/** The bell in the header, with how many notifications are waiting. */
export default function Bell({ to, className }: { to: string; className?: string }) {
  const unread = useUnread();
  return (
    <NavLink
      to={to}
      className={clsx(className, styles.bell)}
      title="Notifications"
      aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 3a6 6 0 0 0-6 6v4l-2 4h16l-2-4V9a6 6 0 0 0-6-6zM10 20h4" />
      </svg>
      {unread > 0 && <span className={styles.badge}>{unread > 99 ? '99+' : unread}</span>}
    </NavLink>
  );
}
