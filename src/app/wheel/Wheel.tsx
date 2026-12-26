/* eslint css-modules/no-unused-class: off -- the wheel's parts share one stylesheet */
import { land, tick } from 'app/sounds/sounds';
import { useEffect, useRef } from 'react';
import { Frame, SLICES, Slice, painter, picture } from './draw';
import { LOCK, Path, pegs, position, speed } from './motion';
import { pick, shuffle } from './pick';
import { endlessly, stopFor } from './strip';
import * as styles from './Wheel.m.scss';

const FLASH = 900;
/** Ticks are handed to the sound card this far ahead, so a slow frame doesn't delay one */
const AHEAD = 110;
/** More pixels than this only costs frames */
const MAX_PIXELS = 4_200_000;
/** Goes down when a device can't keep up, so it stays smooth and gets a little softer instead */
let sharpness = 1;

export interface Spin {
  /** A new number starts a new spin */
  id: number;
  winner: Slice;
  /** How many slices go by, and for how long */
  slices: number;
  ms: number;
}

/**
 * The spinning wheel. The winner comes in from outside, already picked. This puts it in the strip
 * of items at the place where the wheel will stop, and shows the ride there.
 */
export default function Wheel({
  slices,
  spin,
  idle,
  calm,
  drift,
  onLand,
}: {
  /** What to show on the way. Has to have the winner's pool in it. */
  slices: Slice[];
  spin?: Spin;
  /** What the middle says before the first spin */
  idle: Frame['hub'];
  /** No motion: show the result right away */
  calm: boolean;
  /** Turn slowly while waiting */
  drift: boolean;
  onLand: () => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  // Changes that shouldn't restart the drawing loop
  const live = useRef({ idle, onLand, drift });
  useEffect(() => {
    live.current = { idle, onLand, drift };
  });
  const wheel = useRef({
    at: 0,
    strip: new Map<number, Slice>(),
    bag: [] as Slice[],
    /** A short list goes around in one fixed order, so nothing shows up more than the rest */
    order: undefined as Slice[] | undefined,
  });
  const wake = useRef<() => void>(undefined);

  // New items, new strip
  useEffect(() => {
    const w = wheel.current;
    w.strip.clear();
    w.bag = [];
    w.order = slices.length < SLICES * 2 ? shuffle(slices) : undefined;
    wake.current?.();
  }, [slices]);

  useEffect(() => {
    const el = ref.current!;
    const g = el.getContext('2d', { alpha: false })!;
    const w = wheel.current;
    let paint: ReturnType<typeof painter> | undefined;
    let frame = 0;
    let started: number | undefined;
    let before = 0;
    let ticked = 0;
    let landed = false;
    let told = false;
    let slow = 0;
    let shown: { at: number; slice?: Slice } = { at: 0 };

    const slice = (k: number) => {
      if (w.order) {
        return endlessly(w.order, k);
      }
      let s = w.strip.get(k);
      if (!s && slices.length) {
        if (!w.bag.length) {
          w.bag = shuffle(slices);
        }
        s = w.bag.pop()!;
        // Not the same one twice in a row
        const twin = (o?: Slice) => o?.key === s!.key;
        if (slices.length > 2 && (twin(w.strip.get(k - 1)) || twin(w.strip.get(k + 1)))) {
          w.bag.unshift(s);
          s = w.bag.pop()!;
        }
        w.strip.set(k, s);
      }
      return s;
    };

    let path: Path | undefined;
    if (spin) {
      const from = w.at;
      let stop = Math.round(from) + spin.slices + (pick(9) ?? 0);
      if (w.order) {
        stop = stopFor(
          w.order.map((s) => s.key),
          spin.winner.key,
          stop,
        );
      } else if (slices.length > 1) {
        // Its neighbors shouldn't be the winner too
        for (const k of [stop - 1, stop + 1]) {
          w.strip.delete(k);
        }
      }
      if (!w.order) {
        w.strip.set(stop, spin.winner);
      }
      for (let k = Math.round(from) - SLICES / 2; k <= stop + SLICES / 2; k++) {
        const s = slice(k);
        if (s?.icon) {
          picture(s.icon);
        }
      }
      // Anywhere in the slice, but never so close to a peg that it looks wrong
      path = { from, to: stop + ((pick(77) ?? 38) - 38) / 100, ms: spin.ms };
      if (calm) {
        w.at = stop;
      }
    }

    const resize = () => {
      const box = el.getBoundingClientRect();
      if (!box.width || !box.height) {
        return;
      }
      const dpr =
        sharpness *
        Math.min(devicePixelRatio || 1, 2, Math.sqrt(MAX_PIXELS / (box.width * box.height)));
      const [cw, ch] = [Math.round(box.width * dpr), Math.round(box.height * dpr)];
      if (!paint || el.width !== cw || el.height !== ch) {
        el.width = cw;
        el.height = ch;
        paint = painter(g, cw, ch);
      }
      wake.current?.();
    };
    const draw = (time: number) => {
      frame = 0;
      const since = before ? Math.min(100, time - before) : 0;
      before = time;
      // Mostly long frames for a while, not one hiccup
      slow = path && !landed ? Math.max(0, slow + (since > 27 ? 1 : -1)) : 0;
      if (slow > 24 && sharpness > 0.5) {
        sharpness *= 0.72;
        slow = 0;
        resize();
      }
      let fast = 0;
      let zoom = 1;
      let flash: number | undefined;
      let again = false;
      if (path) {
        started ??= time;
        const t = calm ? path.ms + LOCK + time - started : time - started;
        const end = path.ms + LOCK;
        if (!calm) {
          w.at = position(path, t);
          fast = t < path.ms ? speed(path, t) : 0;
          const ahead = Math.min(path.ms, t + AHEAD);
          if (ahead > ticked) {
            for (const peg of pegs(path, Math.max(ticked, t - 30), ahead)) {
              tick((peg - t) / 1000, Math.min(1, speed(path, peg) / 26));
            }
            ticked = ahead;
          }
          // Lean in for the last few slices
          const near = Math.min(1, Math.max(0, (t / path.ms - 0.55) / 0.45));
          zoom = 1 + 0.07 * near * near * (3 - 2 * near);
        }
        again = true;
        if (t >= end) {
          flash = calm ? 1 : Math.min(1, (t - end) / FLASH);
          if (!landed) {
            landed = true;
            land();
          }
          if (t >= end + (calm ? 350 : FLASH)) {
            again = false;
            if (!told) {
              told = true;
              live.current.onLand();
            }
          }
        }
      } else if (live.current.drift && !calm) {
        w.at += since * 0.00035;
        again = true;
      }
      const s = slice(Math.round(w.at));
      // Names flying past faster than this are only flicker
      if (time - shown.at > (fast > 11 ? 85 : 0) || landed) {
        shown = { at: time, slice: s };
      }
      const hub =
        path && shown.slice
          ? {
              name: shown.slice.name,
              sub: shown.slice.sub,
              icon: shown.slice.icon,
              lit: landed,
            }
          : live.current.idle;
      paint?.({ at: w.at, speed: fast, slice, hub, flash, zoom });
      if (again) {
        frame = requestAnimationFrame(draw);
      }
    };
    const start = () => {
      frame ||= requestAnimationFrame(draw);
    };
    wake.current = start;

    const watch = new ResizeObserver(resize);
    watch.observe(el);
    resize();
    // The headline font and the pictures can come in after the first drawing
    const font = "700 40px 'Archivo Narrow'";
    if (!document.fonts.check(font)) {
      document.fonts.load(font).then(
        () => {
          paint = undefined;
          resize();
        },
        () => undefined,
      );
    }
    const late = setInterval(start, 400);
    const enough = setTimeout(() => clearInterval(late), 6000);
    return () => {
      cancelAnimationFrame(frame);
      clearInterval(late);
      clearTimeout(enough);
      watch.disconnect();
      wake.current = undefined;
    };
    // A spin is one run of this effect. New slices only matter for the next one.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spin?.id, slices, calm]);

  // The idle text and the drift are read while drawing
  useEffect(() => wake.current?.(), [idle, drift]);

  return <canvas ref={ref} className={styles.canvas} aria-hidden="true" />;
}
