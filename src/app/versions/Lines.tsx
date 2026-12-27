/* eslint css-modules/no-unused-class: off -- shares its stylesheet with the version history */
import BungieImage from 'app/dim-ui/BungieImage';
import * as styles from './Versions.m.scss';
import { Change, parts } from './changes';

/** One line per change: "Kinetic: Bygones to Vigil" */
export function Lines({ list }: { list: Change[] }) {
  return (
    list.length > 0 && (
      <ul className={styles.changes}>
        {list.map((c, n) => (
          <li key={n}>
            {parts(c).map((p, i) =>
              typeof p === 'string' ? (
                <span key={i} className={i ? styles.dim : styles.label}>
                  {p}{' '}
                </span>
              ) : (
                <span key={i} className={styles.thing}>
                  {p.icon && <BungieImage src={p.icon} alt="" width={20} height={20} />}
                  {p.name}{' '}
                </span>
              ),
            )}
          </li>
        ))}
      </ul>
    )
  );
}
