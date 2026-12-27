/* eslint css-modules/no-unused-class: off -- shares its stylesheet with ShowPage */
import { Build } from 'app/community/types';
import BungieImage from 'app/dim-ui/BungieImage';
import { DefItemIcon } from 'app/inventory/ItemIcon';
import { Part, Parts, Piece, countText } from 'app/share-card/card';
import { honors, ordinal } from 'app/share-card/honors';
import { useItemDefs } from 'app/sign-in/lite-defs';
import clsx from 'clsx';
import { useLayoutEffect, useRef } from 'react';
import * as styles from './Show.m.scss';

export const sceneNames = ['Title', 'Weapons', 'Armor', 'Subclass and mods', 'Everything'] as const;
const classes = ['Titan', 'Hunter', 'Warlock'];

/**
 * Shrinks a scene a little at a time until it fits, for builds with long names or a lot of mods.
 * All sizes in the stylesheet are multiplied by --fit.
 */
function useFit(...on: unknown[]) {
  const ref = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) {
      return;
    }
    const fit = () => {
      let size = 1;
      el.style.setProperty('--fit', '1');
      // Smaller letters before a word breaks in two
      el.style.setProperty('--wrap', 'normal');
      const over = () =>
        el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1;
      while (size > 0.5 && over()) {
        size -= 0.03;
        el.style.setProperty('--fit', String(size));
      }
      if (over()) {
        el.style.setProperty('--wrap', 'anywhere');
      }
    };
    fit();
    const watch = new ResizeObserver(fit);
    watch.observe(el);
    // The words change width when the site's font arrives
    document.fonts?.addEventListener('loadingdone', fit);
    return () => {
      watch.disconnect();
      document.fonts?.removeEventListener('loadingdone', fit);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, on);
  return ref;
}

function Name({ build, wish }: { build: Build; wish: boolean }) {
  return (
    <>
      {build.title}{' '}
      <span className={wish ? styles.wish : styles.version}>
        {wish ? 'Wishlist' : build.version}
      </span>
    </>
  );
}

/** Place in the top 5 and tested score, for builds that have them. */
function Honors({ build, score }: { build: Build; score?: number }) {
  const { place, title } = honors(build);
  return (
    (place !== undefined || score !== undefined) && (
      <div className={styles.honors}>
        {place !== undefined && (
          <span className={styles.place}>
            <b>{ordinal(place)}</b> {title ? `in ${title}` : 'place'}
          </span>
        )}
        {score !== undefined && (
          <span className={styles.score}>
            <b>{score}</b> out of 10
          </span>
        )}
      </div>
    )
  );
}

function Icon({ hash }: { hash: number }) {
  const def = useItemDefs().InventoryItem.getOptional(hash);
  return (
    <span className={clsx('item', styles.icon)}>{def && <DefItemIcon alt="" itemDef={def} />}</span>
  );
}

function PartList({ parts, className }: { parts: Part[]; className?: string }) {
  return (
    parts.length > 0 && (
      <ul className={clsx(styles.parts, className)}>
        {parts.map((p) => (
          <li key={p.hash}>
            {p.icon && <BungieImage src={p.icon} alt="" width={96} height={96} loading="eager" />}
            <span>{countText(p)}</span>
          </li>
        ))}
      </ul>
    )
  );
}

function Stats({ piece }: { piece: Piece }) {
  return (
    piece.stats.length > 0 && (
      <span className={styles.stats}>
        {piece.stats.slice(0, 3).map((s) => (
          <span key={s.name}>
            <b>{s.value}</b> {s.name}
          </span>
        ))}
      </span>
    )
  );
}

/** Every scene is on the page from the start, so all the pictures are in before he gets there. */
export function Scenes({
  build,
  parts: p,
  wish,
  tall,
  scene,
  ready,
  score,
}: {
  build: Build;
  parts: Parts;
  wish: boolean;
  tall: boolean;
  scene: number;
  ready: boolean;
  score?: number;
}) {
  const on = [build, wish, tall, ready, score];
  const refs = [useFit(...on), useFit(...on), useFit(...on), useFit(...on), useFit(...on)];
  const show = (i: number, className: string | undefined, body: React.ReactNode) => (
    <section
      ref={refs[i]}
      className={clsx(styles.scene, className, scene === i && styles.on, scene > i && styles.past)}
      aria-label={`${sceneNames[i]}, ${i + 1} of ${sceneNames.length}`}
    >
      {body}
    </section>
  );
  const top = (name: string) => (
    <header className={styles.top}>
      <h2>{name}</h2>
      <p>
        <Name build={build} wish={wish} />
      </p>
    </header>
  );
  const gear = [p.exotic, ...p.armor].filter((x) => x !== undefined);

  return (
    <div className={clsx(styles.scenes, ready && styles.ready)}>
      {show(
        0,
        styles.title,
        <div className={styles.words}>
          <Honors build={build} score={score} />
          <h1>
            <Name build={build} wish={wish} />
          </h1>
          <p className={styles.summary}>{build.summary}</p>
          <p className={styles.by}>by {build.author.name}</p>
          <p className={styles.tags}>
            {[build.mode, classes[build.classType], ...build.tags].filter(Boolean).map((t) => (
              <span key={t}>{t}</span>
            ))}
          </p>
        </div>,
      )}
      {show(
        1,
        undefined,
        <>
          {top('Weapons')}
          <div className={styles.guns}>
            {p.weapons.map((w) => (
              <article key={w.hash} className={clsx(w.exotic && styles.exotic)}>
                <div className={styles.shot}>
                  {w.shot && (
                    <BungieImage src={w.shot} alt="" width={1920} height={1080} loading="eager" />
                  )}
                  <Icon hash={w.hash} />
                </div>
                <div className={styles.about}>
                  <h3>{w.name}</h3>
                  <p className={styles.kind}>{w.type}</p>
                  <PartList parts={w.traits} />
                  {w.parts.length > 0 && (
                    <p className={styles.small}>{w.parts.map((x) => x.name).join(', ')}</p>
                  )}
                </div>
              </article>
            ))}
          </div>
        </>,
      )}
      {show(
        2,
        undefined,
        <>
          {top('Armor')}
          <div className={clsx(styles.gear, !p.exotic && styles.plain)}>
            {gear.map((a) => (
              <article key={a.hash} className={clsx(a.exotic && styles.exotic)}>
                {a.exotic && a.shot && (
                  <BungieImage
                    className={styles.worn}
                    src={a.shot}
                    alt=""
                    width={1920}
                    height={1080}
                    loading="eager"
                  />
                )}
                <Icon hash={a.hash} />
                <div className={styles.about}>
                  <h3>{a.name}</h3>
                  <p className={styles.kind}>{a.type}</p>
                  <PartList parts={a.traits} />
                  <Stats piece={a} />
                </div>
              </article>
            ))}
          </div>
        </>,
      )}
      {show(
        3,
        undefined,
        <>
          {top('Subclass and mods')}
          <div className={styles.halves}>
            {p.subclass && (
              <div>
                <div className={styles.super}>
                  {(p.super ?? p.subclass).icon && (
                    <BungieImage src={(p.super ?? p.subclass).icon!} alt="" loading="eager" />
                  )}
                  <div>
                    <p className={styles.kind}>{p.subclass.name}</p>
                    <h3>{p.super?.name ?? p.subclass.name}</h3>
                  </div>
                </div>
                {p.aspects.length > 0 && <h4>Aspects</h4>}
                <PartList parts={p.aspects} className={styles.large} />
                {p.fragments.length > 0 && <h4>Fragments</h4>}
                <PartList parts={p.fragments} className={styles.two} />
                {p.abilities.length > 0 && <h4>Abilities</h4>}
                <PartList parts={p.abilities} className={styles.two} />
              </div>
            )}
            {p.mods.length > 0 && (
              <div>
                <h4>Key mods</h4>
                <PartList parts={p.mods} className={styles.mods} />
              </div>
            )}
          </div>
        </>,
      )}
      {show(
        4,
        styles.all,
        <>
          <header className={styles.top}>
            <h2>
              <Name build={build} wish={wish} />
            </h2>
            <Honors build={build} score={score} />
            <p>by {build.author.name}</p>
          </header>
          <p className={styles.summary}>{build.summary}</p>
          <div className={styles.row3}>
            {p.weapons.map((w) => (
              <article key={w.hash} className={clsx(w.exotic && styles.exotic)}>
                <Icon hash={w.hash} />
                <div className={styles.about}>
                  <h3>{w.name}</h3>
                  <p className={styles.small}>{w.traits.map((x) => x.name).join(', ')}</p>
                </div>
              </article>
            ))}
          </div>
          <div className={styles.row5}>
            {gear.map((a) => (
              <article key={a.hash} className={clsx(a.exotic && styles.exotic)}>
                <Icon hash={a.hash} />
                <h3>{a.name}</h3>
              </article>
            ))}
          </div>
          <div className={styles.lists}>
            {p.subclass && (
              <div>
                <h4>{p.subclass.name}</h4>
                <PartList parts={[...(p.super ? [p.super] : []), ...p.aspects, ...p.fragments]} />
              </div>
            )}
            {p.mods.length > 0 && (
              <div>
                <h4>Key mods</h4>
                <PartList parts={p.mods} />
              </div>
            )}
          </div>
        </>,
      )}
    </div>
  );
}
