/* eslint css-modules/no-unused-class: off -- shares its stylesheet with ThumbnailPage */
import { useEffect, useRef, useState } from 'react';
import * as styles from './Thumbnail.m.scss';
import {
  Art,
  Face,
  H,
  LENGTH_SPOT,
  Look,
  SPOT_SHAPE,
  Spot,
  W,
  drawAll,
  drawBack,
  sized,
  startSpot,
} from './draw';

const percent = (n: number, of: number) => `${(n / of) * 100}%`;
const place = (x: number, y: number, w: number, h: number) => ({
  left: percent(x, W),
  top: percent(y, H),
  width: percent(w, W),
  height: percent(h, H),
});

/** The thumbnail as it will come out, with marks on top that are only here. */
export default function Preview({
  look,
  art,
  face,
  onMove,
  onPick,
}: {
  look: Look;
  /** Missing until the pictures are in */
  art?: Art;
  face?: Face;
  onMove: (spot: Spot) => void;
  onPick: () => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const small = useRef<HTMLCanvasElement>(null);
  const back = useRef<{ key: unknown[]; canvas: HTMLCanvasElement }>(undefined);
  const [width, setWidth] = useState(0);
  const hasFace = Boolean(face);
  // Moving a face makes a new object every time, but only its spot is different
  const { x = 0, y = 0, h = 0 } = face?.spot ?? {};

  useEffect(() => {
    const el = canvas.current!;
    const see = () =>
      setWidth(Math.min(W, Math.round(el.clientWidth * Math.min(2, window.devicePixelRatio || 1))));
    const watch = new ResizeObserver(see);
    watch.observe(el);
    see();
    return () => watch.disconnect();
  }, []);

  useEffect(() => {
    if (!width || !art) {
      return;
    }
    // At most one drawing per frame, at the size it shows
    const frame = requestAnimationFrame(() => {
      const key = [width, art.shot, art.icon, look.layout, look.right, look.color, hasFace];
      if (!back.current || key.some((k, i) => k !== back.current!.key[i])) {
        const [c, g] = sized(width, back.current?.canvas);
        drawBack(g, look, art, hasFace);
        back.current = { key, canvas: c };
      }
      const [, g] = sized(width, canvas.current!);
      drawAll(
        g,
        back.current.canvas,
        look,
        art,
        face && { picture: face.picture, shape: face.shape, flip: face.flip, spot: { x, y, h } },
      );
      const s = small.current!.getContext('2d')!;
      s.imageSmoothingQuality = 'high';
      s.drawImage(canvas.current!, 0, 0, small.current!.width, small.current!.height);
    });
    return () => cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [width, art, look, hasFace, face?.picture, face?.flip, face?.shape, x, y, h]);

  const empty = startSpot(look);
  const [ew, eh] = [empty.h * SPOT_SHAPE, Math.min(empty.h, H - empty.y + empty.h / 2)];
  return (
    <>
      <div className={styles.preview}>
        <canvas ref={canvas} role="img" aria-label={`Thumbnail that says ${look.title}`} />
        {!art && <p className={styles.waiting}>Loading the pictures</p>}
        {face ? (
          <Mover face={face} onMove={onMove} />
        ) : (
          art && (
            <button
              type="button"
              className={styles.empty}
              style={place(empty.x - ew / 2, empty.y - empty.h / 2, ew, eh - 8)}
              onClick={onPick}
            >
              <span>Your face or avatar</span>
            </button>
          )
        )}
        <div
          className={styles.length}
          style={place(LENGTH_SPOT.x, LENGTH_SPOT.y, LENGTH_SPOT.w, LENGTH_SPOT.h)}
        >
          <span>12:34</span>
        </div>
      </div>
      <div className={styles.under}>
        <canvas ref={small} width={336} height={188} role="img" aria-label="The same, small" />
        <p>
          How small it gets on YouTube. The 12:34 and the dashed box are only in this preview, not
          in your image.
        </p>
      </div>
    </>
  );
}

/** A box over the face that takes the mouse, fingers and keys. */
function Mover({ face, onMove }: { face: Face; onMove: (spot: Spot) => void }) {
  const box = useRef<HTMLButtonElement>(null);
  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const start = useRef<{ spot: Spot; x: number; y: number; far: number }>(undefined);
  const { spot, shape } = face;

  /** The middle of all fingers, and how far apart they are, in thumbnail pixels */
  const hand = () => {
    const all = [...fingers.current.values()];
    const scale = W / box.current!.parentElement!.clientWidth;
    const mid = (k: 'x' | 'y') => (all.reduce((n, f) => n + f[k], 0) / all.length) * scale;
    const far = all.length > 1 ? Math.hypot(all[0].x - all[1].x, all[0].y - all[1].y) * scale : 0;
    return { x: mid('x'), y: mid('y'), far };
  };
  const begin = () => {
    start.current = fingers.current.size ? { spot, ...hand() } : undefined;
  };
  const lift = (e: React.PointerEvent) => {
    fingers.current.delete(e.pointerId);
    begin();
  };

  return (
    <button
      ref={box}
      type="button"
      className={styles.mover}
      aria-label="Your picture. Arrow keys move it, plus and minus change its size."
      style={place(spot.x - (spot.h * shape) / 2, spot.y - spot.h / 2, spot.h * shape, spot.h)}
      onPointerDown={(e) => {
        if (e.button) {
          return;
        }
        e.currentTarget.setPointerCapture(e.pointerId);
        fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        begin();
      }}
      onPointerMove={(e) => {
        if (!fingers.current.has(e.pointerId) || !start.current) {
          return;
        }
        fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        const [from, now] = [start.current, hand()];
        onMove({
          x: from.spot.x + now.x - from.x,
          y: from.spot.y + now.y - from.y,
          h: from.far && now.far ? Math.round((from.spot.h * now.far) / from.far) : from.spot.h,
        });
      }}
      onPointerUp={lift}
      onPointerCancel={lift}
      onKeyDown={(e) => {
        const by = e.shiftKey ? 50 : 10;
        const next: Record<string, Partial<Spot>> = {
          ArrowLeft: { x: spot.x - by },
          ArrowRight: { x: spot.x + by },
          ArrowUp: { y: spot.y - by },
          ArrowDown: { y: spot.y + by },
          '+': { h: spot.h + 20 },
          '=': { h: spot.h + 20 },
          '-': { h: spot.h - 20 },
        };
        if (next[e.key] && !e.ctrlKey && !e.metaKey) {
          e.preventDefault();
          e.stopPropagation();
          onMove({ ...spot, ...next[e.key] });
        }
      }}
    />
  );
}
