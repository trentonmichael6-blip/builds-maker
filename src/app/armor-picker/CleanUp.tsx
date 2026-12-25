/* eslint css-modules/no-unused-class: off -- the armor picker files share one stylesheet */
import useConfirm from 'app/dim-ui/useConfirm';
import ConnectedInventoryItem from 'app/inventory/ConnectedInventoryItem';
import ItemPopupTrigger from 'app/inventory/ItemPopupTrigger';
import { bulkTagItems } from 'app/inventory/bulk-actions';
import { DimItem } from 'app/inventory/item-types';
import { allItemsSelector, getTagSelector } from 'app/inventory/selectors';
import { loadoutsByItemSelector } from 'app/loadout/selectors';
import { useD2Definitions } from 'app/manifest/selectors';
import { armorStats } from 'app/search/d2-known-values';
import { useThunkDispatch } from 'app/store/thunk-dispatch';
import { isClassCompatible } from 'app/utils/item-utils';
import { DestinyClass } from 'bungie-api-ts/destiny2';
import clsx from 'clsx';
import { useMemo, useState } from 'react';
import { useSelector } from 'react-redux';
import * as styles from './ArmorPage.m.scss';
import { Piece, findBeaten, findSimilar } from './compare';
import { isComparable, toPiece, whyProtected } from './pieces';

/** Finds armor that isn't worth its vault space. Only ever tags, never deletes. */
export default function CleanUp({ classType }: { classType: DestinyClass }) {
  const dispatch = useThunkDispatch();
  const allItems = useSelector(allItemsSelector);
  const getTag = useSelector(getTagSelector);
  const loadouts = useSelector(loadoutsByItemSelector);
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const [dialog, confirm] = useConfirm();

  const { items, beaten, similar, safe } = useMemo(() => {
    const armor = allItems.filter(
      (i) => isComparable(i) && isClassCompatible(i.classType, classType) && getTag(i) !== 'junk',
    );
    const items = new Map(armor.map((i) => [i.id, i]));
    const kept = new Set(
      armor.filter((i) => whyProtected(i, getTag(i), Boolean(loadouts[i.id]))).map((i) => i.id),
    );
    const isProtected = (id: string) => kept.has(id);
    const pieces = armor.map(toPiece);
    const beaten = findBeaten(pieces, isProtected);
    const gone = new Set(beaten.map((b) => b.piece));
    return {
      items,
      beaten,
      similar: findSimilar(
        pieces.filter((p) => !gone.has(p)),
        isProtected,
      ),
      safe: kept.size,
    };
  }, [allItems, classType, getTag, loadouts]);

  const toggle = (id: string) => {
    const next = new Set(picked);
    if (!next.delete(id)) {
      next.add(id);
    }
    setPicked(next);
  };
  const suggested = [
    ...beaten.map((b) => b.piece.id),
    ...similar.flatMap((g) => g.others.map((o) => o.id)),
  ];
  const chosen = suggested
    .filter((id) => picked.has(id))
    .map((id) => items.get(id))
    .filter((i) => i !== undefined);
  // Higher power pieces are worth infusing first, so they aren't picked for you
  const easy = beaten.filter((b) => b.piece.power <= b.by.power).map((b) => b.piece.id);

  const tagThem = async () => {
    if (
      await confirm(
        `Tag ${chosen.length} ${chosen.length === 1 ? 'piece' : 'pieces'} as junk? Nothing is deleted. You still dismantle them yourself in the game.`,
      )
    ) {
      dispatch(bulkTagItems(chosen, 'junk'));
      setPicked(new Set());
    }
  };

  return (
    <>
      {dialog}
      <p>
        Finds armor another piece already replaces. This only adds a junk tag, so you can find them
        and delete them yourself. {safe} pieces you have on, locked, tagged to keep or saved in a
        loadout are never suggested.
      </p>
      <div className={clsx(styles.row, styles.actions)}>
        <button
          type="button"
          className="dim-button"
          disabled={!easy.length}
          onClick={() => setPicked(new Set(easy))}
        >
          Pick all replaced ({easy.length})
        </button>
        <button
          type="button"
          className={clsx('dim-button', styles.primary)}
          disabled={!chosen.length}
          onClick={tagThem}
        >
          Tag {chosen.length} as junk
        </button>
      </div>
      <section>
        <h2>Fully replaced ({beaten.length})</h2>
        {!beaten.length && (
          <p>Nothing here. No unlocked piece is worse than another in every stat.</p>
        )}
        <div className={styles.results}>
          {beaten.map(({ piece, by, same }) => (
            <article className={styles.card} key={piece.id}>
              <Row
                item={items.get(piece.id)!}
                piece={piece}
                checked={picked.has(piece.id)}
                onToggle={toggle}
              />
              <p className={styles.dim}>
                {same
                  ? 'You have an identical one, so keep this instead:'
                  : 'This one is as good or better in every stat:'}
              </p>
              <Row item={items.get(by.id)!} piece={by} />
              {piece.power > by.power && (
                <p className={styles.warn}>
                  The one to delete has higher power. Infuse it into the other first.
                </p>
              )}
            </article>
          ))}
        </div>
      </section>
      <section>
        <h2>Almost the same ({similar.length} groups)</h2>
        {!similar.length && <p>No near copies that are safe to drop.</p>}
        <div className={styles.results}>
          {similar.map((g) => (
            <article className={styles.card} key={g.keep.id}>
              <p>
                <b>Keep this one.</b> {g.why}.
              </p>
              <Row item={items.get(g.keep.id)!} piece={g.keep} />
              <p className={styles.dim}>Within a few points of it:</p>
              {g.others.map((o) => (
                <Row
                  key={o.id}
                  item={items.get(o.id)!}
                  piece={o}
                  checked={picked.has(o.id)}
                  onToggle={toggle}
                />
              ))}
            </article>
          ))}
        </div>
      </section>
    </>
  );
}

function Row({
  item,
  piece,
  checked,
  onToggle,
}: {
  item: DimItem;
  piece: Piece;
  checked?: boolean;
  onToggle?: (id: string) => void;
}) {
  const defs = useD2Definitions()!;
  const stats = armorStats
    .map((h, i) => ({ name: defs.Stat.get(h).displayProperties.name, value: piece.stats[i] }))
    .sort((a, b) => b.value - a.value);
  return (
    <div className={styles.piece}>
      <ItemPopupTrigger item={item}>
        {(ref, onClick) => <ConnectedInventoryItem item={item} ref={ref} onClick={onClick} />}
      </ItemPopupTrigger>
      <span>
        <b>{item.name}</b>
        <span className={styles.dim}>{stats.map((s) => `${s.value} ${s.name}`).join(', ')}</span>
      </span>
      {onToggle && (
        <label className={styles.pick}>
          <input
            type="checkbox"
            aria-label={`Pick ${item.name} for junk`}
            checked={checked}
            onChange={() => onToggle(item.id)}
          />
          Junk
        </label>
      )}
    </div>
  );
}
