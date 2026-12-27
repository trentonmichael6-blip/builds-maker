/* eslint css-modules/no-unused-class: off -- the wheel's parts share one stylesheet */
import BungieImage from 'app/dim-ui/BungieImage';
import { useState } from 'react';
import * as styles from './Wheel.m.scss';
import { WheelRule } from './client';
import { classNames, colorOf, slotNames } from './data';
import { Exotic } from './pool';

/** The big picture and name after the wheel stops. */
export default function Reveal({ exotic: x, rule }: { exotic: Exotic; rule?: WheelRule }) {
  const [noArt, setNoArt] = useState(false);
  const longest = Math.max(...x.name.split(/[\s-]+/).map((w) => w.length));
  const gun = x.kind === 'weapon';
  return (
    <div
      className={styles.reveal}
      style={{ '--exotic': colorOf(x), '--longest': Math.max(6, longest) } as React.CSSProperties}
    >
      <div className={styles.art}>
        {x.shot && !noArt && (
          <BungieImage
            src={x.shot}
            alt=""
            width={1920}
            height={1080}
            loading="eager"
            onError={() => setNoArt(true)}
          />
        )}
      </div>
      <div className={styles.words}>
        <p className={styles.kicker}>
          <BungieImage src={x.icon} alt="" width={96} height={96} loading="eager" />
          <span>
            {gun ? `${x.element} ${x.type}` : x.type}
            <small>
              {gun
                ? `${slotNames[x.slot]}, any class`
                : x.cls === undefined
                  ? 'Any class'
                  : `${classNames[x.cls]} only`}
            </small>
          </span>
        </p>
        <h2 className={styles.name}>{x.name}</h2>
        {rule && (
          <p className={styles.rule}>
            <span>The rule{rule.twist ? '' : ', on trust'}</span>
            <b>{rule.text}</b>
          </p>
        )}
      </div>
      <div className={styles.flash} />
    </div>
  );
}
