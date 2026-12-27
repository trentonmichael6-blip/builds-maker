import { useIsPhonePortrait } from 'app/shell/selectors';
import { useLocalSetting } from 'app/utils/local-setting';
import clsx from 'clsx';
import * as styles from './GearSize.m.scss';

type Size = 'comfortable' | 'compact';
const names: Record<Size, string> = { comfortable: 'Comfortable', compact: 'Compact' };

/** How big gear is on this device. Until someone picks: bigger on phones, closer together on desktop. */
export function useGearSize() {
  const phone = useIsPhonePortrait();
  const [saved, save] = useLocalSetting<Size | undefined>('bm-gear-size', undefined);
  return [saved ?? (phone ? 'comfortable' : 'compact'), save] as const;
}

export default function GearSize() {
  const [size, setSize] = useGearSize();
  return (
    <div className={styles.sizes} role="group" aria-label="Gear size">
      {(Object.keys(names) as Size[]).map((s) => (
        <button
          key={s}
          type="button"
          aria-pressed={s === size}
          className={clsx('dim-button', { selected: s === size })}
          onClick={() => setSize(s)}
        >
          {names[s]}
        </button>
      ))}
    </div>
  );
}
