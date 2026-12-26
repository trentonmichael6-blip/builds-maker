/* eslint css-modules/no-unused-class: off -- shares its stylesheet with VersionHistory */
import { Build } from 'app/community/types';
import BungieImage from 'app/dim-ui/BungieImage';
import { Part, countText, partsOf } from 'app/share-card/card';
import { useItemDefs } from 'app/sign-in/lite-defs';
import * as styles from './Versions.m.scss';
import { Saved } from './changes';

/** Everything that was in an older version. */
export default function OldGear({ build, saved }: { build: Build; saved: Saved }) {
  const defs = useItemDefs();
  const list = (title: string, wish: boolean) => {
    const loadout = wish ? saved.wishlist : saved.loadout;
    if (!loadout) {
      return null;
    }
    const p = partsOf(defs, { ...build, ...saved }, loadout, wish);
    const line = (items: (Part | undefined)[]) => {
      const known = items.filter((i) => i !== undefined);
      return (
        known.length > 0 && (
          <p>
            {known.map((i) => (
              <span key={i.hash} className={styles.thing}>
                {i.icon && <BungieImage src={i.icon} alt="" width={20} height={20} />}
                {countText(i)}
              </span>
            ))}
          </p>
        )
      );
    };
    return (
      <div className={styles.gear}>
        {saved.wishlist && <h4>{title}</h4>}
        {[...p.weapons, p.exotic, ...p.armor].map(
          (i) =>
            i && (
              <div key={i.hash} className={styles.item}>
                {i.icon && <BungieImage src={i.icon} alt="" width={36} height={36} />}
                <div>
                  {i.name}
                  {i.traits.length > 0 && <small>{i.traits.map((t) => t.name).join(', ')}</small>}
                </div>
              </div>
            ),
        )}
        {line([p.subclass, p.super, ...p.abilities, ...p.aspects, ...p.fragments])}
        {line(p.mods)}
      </div>
    );
  };
  return (
    <>
      {list('Main', false)}
      {list('Wishlist', true)}
    </>
  );
}
