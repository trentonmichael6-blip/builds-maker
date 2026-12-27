import { IconDefinition } from '@fortawesome/fontawesome-svg-core';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import clsx from 'clsx';
import { memo } from 'react';
import './AppIcon.scss';

function AppIcon({
  icon,
  className,
  title,
  spinning,
  ariaHidden,
}: {
  icon: string | IconDefinition;
  className?: string;
  title?: string;
  spinning?: boolean;
  ariaHidden?: boolean;
}) {
  // With no title it is decoration. A button with only an icon gets its name from the button.
  const hidden = ariaHidden ?? !title;
  if (typeof icon === 'string') {
    return (
      <span
        className={clsx(icon, 'app-icon', className, spinning ? 'fa-spin' : false)}
        title={title}
        aria-hidden={hidden}
      />
    );
  } else {
    return (
      <FontAwesomeIcon
        className={clsx('app-icon', className)}
        aria-hidden={hidden}
        icon={icon}
        title={title}
        spin={spinning}
      />
    );
  }
}

export default memo(AppIcon);
