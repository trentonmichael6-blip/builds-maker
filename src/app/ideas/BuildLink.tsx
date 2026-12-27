/* eslint css-modules/no-unused-class: off -- the idea parts share one stylesheet */
import { Look } from 'app/challenge/client';
import { buildArt, buildColor } from 'app/community/look';
import { cardItems } from 'app/community/share-loadout';
import { Build } from 'app/community/types';
import BungieImage from 'app/dim-ui/BungieImage';
import { DefItemIcon } from 'app/inventory/ItemIcon';
import { useItemDefs } from 'app/sign-in/lite-defs';
import React from 'react';
import { Link } from 'react-router';
import * as styles from './Ideas.m.scss';

/** The build an idea is about: its picture, name and guns. */
export default function BuildLink({
  build,
}: {
  build: { id: string; title: string; look?: Look };
}) {
  const defs = useItemDefs();
  const { look } = build;
  // The parts of a build that its picture, color and icons come from
  const parts =
    look &&
    ({
      ...look,
      loadout: { equipped: look.equipped.map((hash) => ({ hash })), mods: [] },
    } as unknown as Build);
  const art = parts && buildArt(defs, parts);
  return (
    <Link
      to={`../builds/${build.id}`}
      className={styles.build}
      style={{ '--build': parts ? buildColor(defs, parts) : '#79d5c8' } as React.CSSProperties}
    >
      {art && (
        <BungieImage
          src={art}
          alt=""
          width={1920}
          height={1080}
          className={styles.art}
          loading="lazy"
        />
      )}
      <span className={styles.buildName}>
        <small>Build</small>
        {build.title}
      </span>
      {parts && (
        <span className={styles.icons} aria-hidden="true">
          {cardItems(defs, parts)
            .slice(0, 4)
            .map((d, i) => (
              <span className="item" key={d?.hash ?? i}>
                {d && <DefItemIcon itemDef={d} />}
              </span>
            ))}
        </span>
      )}
    </Link>
  );
}
