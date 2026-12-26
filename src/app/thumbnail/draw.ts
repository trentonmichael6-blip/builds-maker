import { body, gold, head, loadIcon, text } from 'app/share-card/draw-card';
import { Fitted, Word, YOUTUBE_LIMIT, fitWords, splitWords } from './words';

/** Everything below is in these pixels. A smaller preview is only scaled. */
export const W = 1280;
export const H = 720;
/** YouTube puts the video's length here, so no words or items go in it */
export const LENGTH_SPOT = { x: 1040, y: 600, w: 240, h: 120 };

export const layouts = [
  { id: 'side', name: 'Words beside' },
  { id: 'top', name: 'Words on top' },
  { id: 'panel', name: 'Color panel' },
] as const;
export type Layout = (typeof layouts)[number]['id'];

/** Where a face goes: its middle and height. The width follows from the picture. */
export interface Spot {
  x: number;
  y: number;
  h: number;
}
export interface Face {
  picture: CanvasImageSource;
  /** Width divided by height */
  shape: number;
  spot: Spot;
  flip: boolean;
}
export interface Look {
  layout: Layout;
  /** Words on the right instead of the left */
  right: boolean;
  title: string;
  /** Which words stand out, by number */
  hot: number[];
  /** Their color */
  hotColor: string;
  caps: boolean;
  line: string;
  /** The build's color */
  color: string;
}
export interface Art {
  /** Bungie's big picture of the item */
  shot?: HTMLImageElement;
  /** Its small one, for when there is no big one */
  icon?: HTMLImageElement;
  gear: { picture: HTMLImageElement; exotic: boolean }[];
}

const dark = '#0b0f14';
type G = CanvasRenderingContext2D;

/** A color with some see-through. Canvas gradients can't mix colors by themselves. */
const fade = (hex: string, a: number) =>
  hex +
  Math.round(a * 255)
    .toString(16)
    .padStart(2, '0');

/** Where a face starts out in each layout, clear of the video length. */
export function startSpot({ layout, right }: Pick<Look, 'layout' | 'right'>): Spot {
  if (layout === 'top') {
    return { x: right ? 850 : 230, y: 508, h: 460 };
  }
  return { x: right ? 260 : 850, y: 456, h: 560 };
}
/** The empty space shown for a face, before there is one. */
export const SPOT_SHAPE = 0.72;

/** Keep enough of it on the picture to grab. */
export function keepIn(spot: Spot, shape: number): Spot {
  const h = Math.min(1400, Math.max(120, spot.h));
  const [rx, ry] = [(h * shape) / 2, h / 2];
  const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
  return {
    h,
    x: Math.round(clamp(spot.x, 90 - rx, W - 90 + rx)),
    y: Math.round(clamp(spot.y, 90 - ry, H - 90 + ry)),
  };
}

/** How the parts of a layout sit. `gun` is where the middle of the item goes. */
function plan(look: Look, gear: number, face: boolean) {
  const { layout, right, line } = look;
  const row = gear ? 116 : 0;
  if (layout === 'top') {
    const lined = line ? 66 : 0;
    return {
      gun: { x: right ? 400 : face ? 800 : 700, y: 500, scale: face ? 0.62 : 0.74 },
      title: { x: 44, y: 26, w: 1192, h: 268, maxLines: 2 },
      lineAt: { y: 306, h: lined },
      gear: { x: right ? 44 : 1024 - gear * 100, y: 598 },
    };
  }
  const panel = layout === 'panel';
  const w = panel ? 560 : face ? 620 : 690;
  const x = right ? W - 44 - w : 44;
  // The words on the right stop above the video length. Everything else has the whole side.
  // The slanted edge would cut into items lower than this
  const high = panel && right && row > 0;
  const bottom = high ? 478 : right || row ? H - 130 : H - 40;
  return {
    gun: {
      x: right ? (face ? 470 : 400) : face ? 800 : 900,
      y: face ? 250 : 360,
      scale: face ? 0.66 : panel ? 0.72 : 0.76,
    },
    title: { x, y: 34, w, h: bottom - 34 - (line ? 70 : 0), maxLines: 4 },
    lineAt: { y: 0, h: line ? 70 : 0 },
    gear: { x: right && !panel ? Math.max(x, 1024 - gear * 100) : x, y: high ? 492 : 598 },
  };
}

/** Loads what a thumbnail shows. Pictures that don't come are left out. */
export async function loadArt(
  shot: string | undefined,
  icon: string | undefined,
  gear: { icon?: string; exotic: boolean }[],
): Promise<Art> {
  // A server can also answer with a blank dot when it has no picture
  const load = async (path?: string) => {
    const img = await loadIcon(path);
    return img && img.width > 16 ? img : undefined;
  };
  const [big, small, ...rest] = await Promise.all([
    load(shot),
    load(icon),
    ...gear.map((i) => load(i.icon)),
  ]);
  return {
    shot: big,
    icon: small,
    gear: gear.flatMap((i, n) => {
      const picture = rest[n];
      return picture ? [{ picture, exotic: i.exotic }] : [];
    }),
  };
}

/** The fonts have to be here first, or the first picture comes out in another one. */
export const loadFonts = () =>
  Promise.race([
    Promise.all([
      document.fonts?.load(`700 100px ${head}`),
      document.fonts?.load(`700 40px ${body}`),
    ]).catch(() => undefined),
    new Promise((done) => setTimeout(done, 4000)),
  ]);

/** The backdrop and the item. Slow enough on a phone to only do when one of them changes. */
export function drawBack(g: G, look: Look, art: Art, face: boolean) {
  const { layout, right, color } = look;
  const { gun, title } = plan(look, 0, face);
  g.fillStyle = '#12181f';
  g.fillRect(0, 0, W, H);

  const glow = (x: number, y: number, r: number, a: number, mode: GlobalCompositeOperation) => {
    const f = g.createRadialGradient(x, y, 0, x, y, r);
    f.addColorStop(0, fade(color, a));
    f.addColorStop(1, fade(color, 0));
    g.globalCompositeOperation = mode;
    g.fillStyle = f;
    g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'source-over';
  };

  if (art.shot) {
    // In Bungie's pictures the item sits right of the middle
    const s = (gun.scale * 1920) / art.shot.width;
    const [w, h] = [art.shot.width * s, art.shot.height * s];
    const x = Math.round(gun.x - w * 0.645);
    const y = Math.round(gun.y - h * 0.5);
    g.drawImage(art.shot, x, y, w, h);
    // Its edges melt into the backdrop
    const edge = (x0: number, y0: number, x1: number, y1: number) => {
      const f = g.createLinearGradient(x0, y0, x1, y1);
      f.addColorStop(0, '#12181f');
      f.addColorStop(1, '#12181f00');
      g.fillStyle = f;
      g.fillRect(0, 0, W, H);
    };
    edge(x, 0, x + 160, 0);
    if (x + w < W) {
      edge(x + w - 1, 0, x + w - 40, 0);
    }
    if (y > 0) {
      edge(0, y, 0, y + 120);
    }
    if (y + h < H) {
      edge(0, y + h - 1, 0, y + h - 120);
    }
    // They are dull at this size, so lift the bright parts and add the build's color
    g.globalCompositeOperation = 'overlay';
    g.fillStyle = '#ffffff52';
    g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'source-over';
    glow(gun.x, gun.y - 120, 760, 0.75, 'overlay');
    glow(gun.x, gun.y, 620, 0.34, 'screen');
  } else {
    glow(gun.x, 300, 760, 0.62, 'source-over');
    // Sharp shapes where the item would be, so it still looks like something
    const at = { x: right ? 340 : 940, y: layout === 'top' ? 490 : 330 };
    const diamond = (r: number, stroke: string, width: number) => {
      g.beginPath();
      g.moveTo(at.x, at.y - r);
      g.lineTo(at.x + r, at.y);
      g.lineTo(at.x, at.y + r);
      g.lineTo(at.x - r, at.y);
      g.closePath();
      g.strokeStyle = stroke;
      g.lineWidth = width;
      g.stroke();
    };
    diamond(420, fade(color, 0.5), 3);
    diamond(330, '#ffffff', 10);
    diamond(296, fade(color, 0.9), 26);
    if (art.icon) {
      g.fillStyle = dark;
      g.fillRect(at.x - 138, at.y - 138, 276, 276);
      g.imageSmoothingQuality = 'high';
      g.drawImage(art.icon, at.x - 128, at.y - 128, 256, 256);
    }
  }

  if (layout === 'panel') {
    // A slanted block of the build's color, with a dark line along it
    const slant = (at: number, lean: number, fill: string) => {
      g.beginPath();
      const flip = (x: number) => (right ? W - x : x);
      g.moveTo(flip(-2), -2);
      g.lineTo(flip(at + lean), -2);
      g.lineTo(flip(at - lean), H + 2);
      g.lineTo(flip(-2), H + 2);
      g.closePath();
      g.fillStyle = fill;
      g.fill();
    };
    slant(676, 62, dark);
    slant(652, 62, text);
    slant(640, 62, color);
  } else if (layout === 'top') {
    const f = g.createLinearGradient(0, 0, 0, 470);
    f.addColorStop(0, dark);
    f.addColorStop(0.55, fade(dark, 0.82));
    f.addColorStop(1, fade(dark, 0));
    g.fillStyle = f;
    g.fillRect(0, 0, W, H);
    g.fillStyle = color;
    g.fillRect(0, 0, W, 12);
  } else {
    const [from, to] = right ? [W, title.x - 260] : [0, title.x + title.w + 220];
    const f = g.createLinearGradient(from, 0, to, 0);
    f.addColorStop(0, dark);
    f.addColorStop(0.45, fade(dark, 0.86));
    f.addColorStop(1, fade(dark, 0));
    g.fillStyle = f;
    g.fillRect(0, 0, W, H);
    g.fillStyle = color;
    g.fillRect(right ? W - 16 : 0, 0, 16, H);
  }
}

function drawFace(g: G, { picture, shape, spot, flip }: Face) {
  const [w, h] = [spot.h * shape, spot.h];
  g.save();
  g.translate(spot.x, spot.y);
  g.scale(flip ? -1 : 1, 1);
  g.imageSmoothingQuality = 'high';
  g.drawImage(picture, -w / 2, -h / 2, w, h);
  g.restore();
}

function drawTitle(
  g: G,
  { lines, size }: Fitted,
  look: Look,
  x: number,
  top: number,
  lineHeight: number,
) {
  const panel = look.layout === 'panel';
  g.font = `700 ${size}px ${head}`;
  g.lineJoin = 'round';
  const space = g.measureText(' ').width;
  // All outlines first, so none of them covers the letter before it
  for (const outline of panel ? [false] : [true, false]) {
    for (const [n, line] of lines.entries()) {
      const y = top + (n + 0.86) * size * lineHeight;
      let left = x;
      for (const [i, { text: word, hot }] of line.entries()) {
        const w = g.measureText(word).width;
        if (outline) {
          g.strokeStyle = dark;
          g.lineWidth = size * 0.16;
          g.strokeText(word, left, y);
        } else {
          if (panel && hot) {
            // Joined to the next one when that stands out too
            const wide = line[i + 1]?.hot ? w + space : w;
            g.fillStyle = dark;
            g.fillRect(
              left - size * 0.07,
              top + n * size * lineHeight + size * 0.03,
              wide + size * 0.14,
              size * lineHeight * 0.96,
            );
          }
          g.fillStyle = hot ? look.hotColor : panel ? dark : '#ffffff';
          g.fillText(word, left, y);
        }
        left += w + space;
      }
    }
  }
}

/** The small items and the words, over everything else. */
export function drawFront(g: G, look: Look, art: Art, face: boolean) {
  const { layout, title, hot, caps, line } = look;
  const p = plan(look, art.gear.length, face);
  const lineHeight = /\p{Ll}/u.test(caps ? '' : title) ? 1.04 : 0.98;
  g.textBaseline = 'alphabetic';
  g.font = `700 100px ${head}`;
  const words: Word[] = splitWords(title, hot, caps);
  const fitted = fitWords((s) => g.measureText(s).width, words, p.title.w, p.title.h, {
    lineHeight,
    maxLines: p.title.maxLines,
  });
  const used = fitted.lines.length * fitted.size * lineHeight;
  const top = p.title.y + (p.title.h - used) / 2;
  drawTitle(g, fitted, look, p.title.x, top, lineHeight);

  if (line) {
    let size = 44;
    g.font = `700 ${size}px ${body}`;
    while (size > 20 && g.measureText(line).width > p.title.w - 40) {
      size -= 2;
      g.font = `700 ${size}px ${body}`;
    }
    const w = g.measureText(line).width;
    const y = p.title.y + (layout === 'top' ? p.title.h + 6 : (p.title.h + used) / 2 + 12);
    g.fillStyle = layout === 'panel' ? dark : look.color;
    g.fillRect(p.title.x, y, w + 32, 58);
    g.fillStyle = layout === 'panel' ? text : dark;
    g.fillText(line, p.title.x + 16, y + 29 + size * 0.36);
  }

  for (const [i, { picture, exotic }] of art.gear.entries()) {
    const x = p.gear.x + i * 100;
    g.fillStyle = dark;
    g.fillRect(x - 4, p.gear.y - 4, 96, 96);
    g.fillStyle = exotic ? gold : layout === 'panel' ? dark : text;
    g.fillRect(x - 2, p.gear.y - 2, 92, 92);
    g.drawImage(picture, x + 2, p.gear.y + 2, 84, 84);
  }
}

export function drawAll(g: G, back: CanvasImageSource, look: Look, art: Art, face?: Face) {
  g.drawImage(back, 0, 0, W, H);
  if (face) {
    drawFace(g, face);
  }
  drawFront(g, look, art, Boolean(face));
}

/** A canvas that can be drawn on in 1280x720 pixels, whatever its real size. */
export function sized(width: number, old?: HTMLCanvasElement) {
  const canvas = old ?? document.createElement('canvas');
  const height = Math.round((width * H) / W);
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  const g = canvas.getContext('2d')!;
  g.setTransform(width / W, 0, 0, height / H, 0, 0);
  return [canvas, g] as const;
}

const toBlob = (canvas: HTMLCanvasElement, type: string, quality?: number) =>
  new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('This browser blocked the image.'))),
      type,
      quality,
    );
  });

/** The finished picture at full size. Never has the marks from the preview in it. */
export function fullSize(look: Look, art: Art, face?: Face) {
  const [canvas, g] = sized(W);
  const [back, b] = sized(W);
  drawBack(b, look, art, Boolean(face));
  drawAll(g, back, look, art, face);
  return canvas;
}
export const toPng = (canvas: HTMLCanvasElement) => toBlob(canvas, 'image/png');

/** PNG when YouTube takes it, and JPG when that would be too big. */
export async function toFile(canvas: HTMLCanvasElement, limit = YOUTUBE_LIMIT) {
  const png = await toPng(canvas);
  if (png.size <= limit) {
    return { blob: png, kind: 'PNG', ending: 'png' };
  }
  let blob = png;
  for (const quality of [0.94, 0.86, 0.74, 0.6]) {
    blob = await toBlob(canvas, 'image/jpeg', quality);
    if (blob.size <= limit) {
      break;
    }
  }
  return { blob, kind: 'JPG', ending: 'jpg' };
}
