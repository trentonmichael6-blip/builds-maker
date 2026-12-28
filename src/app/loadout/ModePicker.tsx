import clsx from 'clsx';
import * as styles from './ModePicker.m.scss';
import { LoadoutMode, loadoutModes } from './modes';

const choices: { text: string; modes: readonly LoadoutMode[] }[] = [
  ...loadoutModes.map((m) => ({ text: m, modes: [m] })),
  { text: 'Both', modes: loadoutModes },
];

/** PvP, PvE or Both, in one tap. */
export default function ModePicker({
  label,
  modes,
  onPick,
  disabled,
  children,
}: {
  label: string;
  /** What it is now, if that is known */
  modes?: readonly LoadoutMode[];
  onPick: (modes: readonly LoadoutMode[]) => void;
  disabled?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <div className={styles.modes} role="group" aria-label={label}>
      {choices.map((c) => {
        const on = modes?.join() === c.modes.join();
        return (
          <button
            key={c.text}
            type="button"
            aria-pressed={modes && on}
            disabled={disabled}
            className={clsx('dim-button', { selected: on })}
            onClick={() => onPick(c.modes)}
          >
            {c.text}
          </button>
        );
      })}
      {children}
    </div>
  );
}
