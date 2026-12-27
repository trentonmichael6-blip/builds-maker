/* eslint css-modules/no-unused-class: off -- the results pages share one stylesheet */
import { Look } from 'app/challenge/client';
import { classNames } from 'app/community/BuildsPage';
import { buildArt, buildColor } from 'app/community/look';
import { cardItems } from 'app/community/share-loadout';
import { Build } from 'app/community/types';
import BungieImage from 'app/dim-ui/BungieImage';
import { DefItemIcon } from 'app/inventory/ItemIcon';
import { useItemDefs } from 'app/sign-in/lite-defs';
import clsx from 'clsx';
import React from 'react';
import { Link } from 'react-router';
import * as styles from './Tested.m.scss';

/** The parts of a build that its picture, color and icons come from. */
const asBuild = (look: Look) =>
  ({
    ...look,
    loadout: { equipped: look.equipped.map((hash) => ({ hash })), mods: [] },
  }) as unknown as Build;

/** One build in a top 5, sized to read well in a video. */
export default function BuildRow({
  build: b,
  author,
  look,
  label,
  lead,
  flat,
  corner,
  verdict,
  children,
}: {
  build: { id: string; title: string; version: string; classType: number; mode: string };
  author: { id: string; name: string };
  look?: Look;
  /** "1st" and so on */
  label: string;
  /** The big one on top */
  lead?: boolean;
  /** Full width with the picture on the side, for a long list */
  flat?: boolean;
  /** Points or a score */
  corner?: React.ReactNode;
  /** Has the owner's own words, which take the place of the author's */
  verdict?: boolean;
  children?: React.ReactNode;
}) {
  const defs = useItemDefs();
  const parts = look && asBuild(look);
  const art = parts && buildArt(defs, parts);
  return (
    <li
      className={clsx(styles.build, lead && styles.lead, flat && styles.flat)}
      style={{ '--build': parts ? buildColor(defs, parts) : '#79d5c8' } as React.CSSProperties}
    >
      <div className={styles.art}>
        {art && (
          <BungieImage
            src={art}
            alt=""
            width={1920}
            height={1080}
            loading={lead ? 'eager' : 'lazy'}
            fetchPriority={lead ? 'high' : 'auto'}
            decoding="async"
          />
        )}
      </div>
      <span className={styles.place}>{label}</span>
      {corner ? <div className={styles.corner}>{corner}</div> : null}
      <div className={styles.main}>
        <h3>
          <Link to={`../builds/${b.id}`}>
            {b.title} <span className={styles.version}>{b.version}</span>
          </Link>
        </h3>
        <p className={styles.by}>
          by <Link to={`../creators/${author.id}`}>{author.name}</Link>
          <span>
            , {classNames[b.classType]}, {b.mode === 'Any' ? 'any activity' : b.mode}
          </span>
        </p>
        {lead && !verdict && look?.summary && <p className={styles.summary}>{look.summary}</p>}
        {parts && (
          <div className={styles.icons}>
            {cardItems(defs, parts).map((d, i) => (
              <div className="item" key={d?.hash ?? i} title={d?.displayProperties.name}>
                {d && <DefItemIcon itemDef={d} />}
              </div>
            ))}
          </div>
        )}
        {children}
      </div>
    </li>
  );
}
