/* eslint css-modules/no-unused-class: off -- the challenge pages share one stylesheet */
import { classNames } from 'app/community/BuildsPage';
import { DefItemIcon } from 'app/inventory/ItemIcon';
import { useItemDefs } from 'app/sign-in/lite-defs';
import clsx from 'clsx';
import * as styles from './Challenge.m.scss';
import { Challenge } from './client';
import { twistText } from './rules';

/** The gear and extra rules, with pictures. */
export default function Needs({
  challenge: c,
}: {
  challenge: Pick<Challenge, 'items' | 'twists'>;
}) {
  const defs = useItemDefs();
  return (
    <ul className={styles.needs}>
      {c.items.map((i) => {
        const def = i.hashes.map((h) => defs.InventoryItem.getOptional(h)).find((d) => d);
        const cls = def?.itemType === 2 ? classNames[def.classType] : undefined;
        return (
          <li key={i.name}>
            {def && (
              <div className={clsx('item', styles.icon)}>
                <DefItemIcon alt="" itemDef={def} />
              </div>
            )}
            <span>
              <b>{i.name}</b>
              <span className={styles.dim}>
                {def && `${def.itemTypeDisplayName}${cls ? `, ${cls} only` : ''}. `}It has to be in
                the main version of your build.
              </span>
            </span>
          </li>
        );
      })}
      {c.twists.map((key) => (
        <li key={key} className={styles.twist}>
          <span>
            <b>{twistText(key)}</b>
          </span>
        </li>
      ))}
    </ul>
  );
}
