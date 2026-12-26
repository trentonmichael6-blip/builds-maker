/** Draws the wheel on a canvas. Only the slices on screen exist, so any number of items is fine. */

export interface Slice {
  key: string | number;
  name: string;
  /** A smaller line under the name in the middle */
  sub: string;
  color: string;
  /** Full address of a picture. Without one the name is written on the slice. */
  icon?: string;
}

/** Slices around the wheel at any time. Even, since the colors alternate. */
export const SLICES = 24;
const STEP = (Math.PI * 2) / SLICES;

/** Extra size for the readout, so its letters stay sharp when the picture moves in */
const SHARP = 1.1;

const gold = '#ecd06a';
const deepGold = '#a8862c';
const back = '#0b0f14';
const head = (size: number, weight = 700) =>
  `${weight} ${size}px 'Archivo Narrow', 'Arial Narrow', 'Roboto Condensed', Archivo, sans-serif`;

export interface Layout {
  w: number;
  h: number;
  /** Middle of the wheel, its radius, and the radius of the readout in the middle */
  cx: number;
  cy: number;
  r: number;
  hub: number;
}

/**
 * Wide: most of the wheel, cut off at the bottom. Tall: a bigger one that runs off the sides. The
 * bottom is in shadow either way, and that is where slices change to the next items.
 */
export function layout(w: number, h: number): Layout {
  const wide = w > h * 1.05;
  // Room for the pointer, also when the picture moves in on it
  const pad = h * (wide ? 0.108 : 0.1);
  const r = wide ? Math.min(h * 0.61, w * 0.46) : Math.min((h - pad) / 1.85, w * 0.92);
  return { w, h, cx: w / 2, cy: pad + r, r, hub: r * 0.45 };
}

function canvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return [c, c.getContext('2d')!] as const;
}

/**
 * A finished drawing as a picture the graphics card keeps. Drawing from a canvas makes the browser
 * send it over again, and with dozens of them every frame that is what makes a wheel stutter.
 */
type Still = ImageBitmap | HTMLCanvasElement;
function still(c: HTMLCanvasElement): Still {
  if (typeof OffscreenCanvas === 'undefined') {
    return c;
  }
  const o = new OffscreenCanvas(c.width, c.height);
  const g = o.getContext('2d');
  if (!g) {
    return c;
  }
  g.drawImage(c, 0, 0);
  return o.transferToImageBitmap();
}

/** The dark sky behind the wheel, with a few thin circles and lines like a star chart. */
function drawSky({ w, h, cx, cy, r }: Layout) {
  const [c, g] = canvas(w, h);
  g.fillStyle = back;
  g.fillRect(0, 0, w, h);
  const light = g.createRadialGradient(cx, cy - r * 0.6, 0, cx, cy - r * 0.6, Math.max(w, h));
  light.addColorStop(0, '#2b3947');
  light.addColorStop(0.5, '#141b23');
  light.addColorStop(1, back);
  g.fillStyle = light;
  g.fillRect(0, 0, w, h);
  g.lineWidth = Math.max(1, r / 700);
  g.strokeStyle = '#ffffff12';
  for (const m of [1.12, 1.18, 1.42, 1.7, 1.74, 2.1]) {
    g.beginPath();
    g.arc(cx, cy, r * m, 0, Math.PI * 2);
    g.stroke();
  }
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * Math.PI * 2;
    const [from, to] = i % 6 ? [1.12, 1.18] : [1.12, 2.4];
    g.beginPath();
    g.moveTo(cx + Math.cos(a) * r * from, cy + Math.sin(a) * r * from);
    g.lineTo(cx + Math.cos(a) * r * to, cy + Math.sin(a) * r * to);
    g.stroke();
  }
  return c;
}

/** Everything that turns and never changes: slices, pegs and rim. Slice 0 is at the top. */
function drawDisc({ r }: Layout) {
  const [c, g] = canvas(r * 2, r * 2);
  g.translate(r, r);
  const slice = (from: number, to: number, a: number, half: number) => {
    g.beginPath();
    g.arc(0, 0, r * to, a - half, a + half);
    g.arc(0, 0, r * from, a + half, a - half, true);
    g.closePath();
  };
  const tones = [
    ['#33424f', '#1d2831'],
    ['#24303a', '#141c23'],
  ].map(([outer, inner]) => {
    const f = g.createRadialGradient(0, 0, r * 0.45, 0, 0, r * 0.95);
    f.addColorStop(0, inner);
    f.addColorStop(1, outer);
    return f;
  });
  g.fillStyle = '#0a0d11';
  g.beginPath();
  g.arc(0, 0, r, 0, Math.PI * 2);
  g.fill();
  for (let i = 0; i < SLICES; i++) {
    const a = i * STEP - Math.PI / 2;
    slice(0.45, 0.945, a, STEP / 2);
    g.fillStyle = tones[i % 2];
    g.fill();
    const edge = a + STEP / 2;
    g.strokeStyle = '#0a0d11';
    g.lineWidth = r * 0.006;
    g.beginPath();
    g.moveTo(Math.cos(edge) * r * 0.45, Math.sin(edge) * r * 0.45);
    g.lineTo(Math.cos(edge) * r * 0.945, Math.sin(edge) * r * 0.945);
    g.stroke();
  }
  g.strokeStyle = gold;
  g.lineWidth = r * 0.006;
  for (const m of [0.948, 0.995]) {
    g.beginPath();
    g.arc(0, 0, r * m, 0, Math.PI * 2);
    g.stroke();
  }
  // A peg on every edge, small marks between them
  for (let i = 0; i < SLICES * 6; i++) {
    const a = ((i + 3) * STEP) / 6 - Math.PI / 2;
    g.save();
    g.rotate(a);
    g.translate(r * 0.9715, 0);
    if (i % 6 === 0) {
      g.rotate(Math.PI / 4);
      const s = r * 0.0165;
      g.fillStyle = gold;
      g.fillRect(-s, -s, s * 2, s * 2);
    } else {
      g.fillStyle = '#6d5a26';
      g.fillRect(-r * 0.009, -r * 0.0015, r * 0.018, r * 0.003);
    }
    g.restore();
  }
  return c;
}

function drawShade({ w, h, cy, hub }: Layout) {
  const [c, g] = canvas(w, h);
  const f = g.createLinearGradient(0, cy + hub * 0.1, 0, Math.min(h, cy + hub * 1.9));
  f.addColorStop(0, '#0b0f1400');
  f.addColorStop(0.75, '#0b0f14e6');
  f.addColorStop(1, back);
  g.fillStyle = f;
  g.fillRect(0, 0, w, h);
  return c;
}

/** Break a name into lines that fit, making the letters smaller until it does. */
export function fitText(
  measure: (s: string, size: number) => number,
  text: string,
  width: number,
  size: number,
  maxLines: number,
): { lines: string[]; size: number } {
  const words = text.split(/\s+/);
  for (let s = size; ; s *= 0.93) {
    const lines: string[] = [];
    for (const word of words) {
      const longer = lines.length ? `${lines.at(-1)} ${word}` : word;
      if (lines.length && measure(longer, s) <= width) {
        lines[lines.length - 1] = longer;
      } else {
        lines.push(word);
      }
    }
    const fits = lines.length <= maxLines && lines.every((l) => measure(l, s) <= width);
    if (fits || s < size * 0.3) {
      return { lines, size: s };
    }
  }
}

function writeLines(
  g: CanvasRenderingContext2D,
  text: string,
  width: number,
  size: number,
  maxLines: number,
) {
  const fit = fitText(
    (s, px) => {
      g.font = head(px);
      return g.measureText(s).width;
    },
    text,
    width,
    size,
    maxLines,
  );
  g.font = head(fit.size);
  return fit;
}

const pictures = new Map<string, HTMLImageElement>();
/** Start loading a picture. It is drawn once it's in. */
export function picture(src: string) {
  let img = pictures.get(src);
  if (!img) {
    img = new Image();
    img.decoding = 'async';
    img.src = src;
    pictures.set(src, img);
  }
  return img;
}
const ready = (img?: HTMLImageElement) => (img?.complete ? img.naturalWidth > 0 : false);

/** One slice's contents, drawn once and then only turned. A blurred one leaves its name out. */
function drawSlice(slice: Slice, r: number, blurred: boolean) {
  const wide = r * 0.79 * STEP;
  const [c, g] = canvas(wide, r * 0.5);
  const mid = c.width / 2;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  if (slice.icon) {
    const size = wide * 0.76;
    const top = r * 0.05;
    const img = picture(slice.icon);
    g.fillStyle = '#0b0f14';
    g.fillRect(mid - size / 2, top, size, size);
    if (ready(img)) {
      g.imageSmoothingQuality = 'high';
      g.drawImage(img, mid - size / 2, top, size, size);
    } else {
      g.fillStyle = gold;
      g.font = head(size * 0.6);
      g.fillText(slice.name.replace(/^The /, '')[0], mid, top + size * 0.54);
    }
    g.strokeStyle = gold;
    g.lineWidth = Math.max(1.5, r * 0.005);
    g.strokeRect(mid - size / 2, top, size, size);
    if (blurred) {
      return c;
    }
    g.fillStyle = '#dbe3ea';
    const { lines, size: px } = writeLines(g, slice.name, wide * 0.72, r * 0.032, 3);
    for (const [i, l] of lines.entries()) {
      g.fillText(l, mid, top + size + px * (1.05 + i * 1.08));
    }
  } else {
    // Along the slice, reading toward the rim
    g.translate(mid, c.height / 2);
    g.rotate(-Math.PI / 2);
    g.fillStyle = '#eef2f5';
    const { lines, size: px } = writeLines(g, slice.name, r * 0.42, r * 0.058, 2);
    for (const [i, l] of lines.entries()) {
      g.fillText(l, 0, (i - (lines.length - 1) / 2) * px * 1.1);
    }
  }
  return c;
}

export interface Frame {
  /** Position in slices, see motion.ts */
  at: number;
  /** Slices per second */
  speed: number;
  slice: (k: number) => Slice | undefined;
  /** What the middle says */
  hub: { name: string; sub: string; icon?: string; lit?: boolean };
  /** 0 to 1 through the flash after it lands. Undefined when it hasn't. */
  flash?: number;
  /** 1 is normal, more moves in on the pointer */
  zoom: number;
}

/** The circle in the middle with the current name. A bit larger than it shows, for the zoom. */
function drawReadout(says: Frame['hub'], { r, hub }: Layout) {
  const half = hub * 1.03;
  const [c, g] = canvas(half * 2 * SHARP, half * 2 * SHARP);
  g.scale(SHARP, SHARP);
  g.translate(half, half);
  g.beginPath();
  g.arc(0, 0, hub, 0, Math.PI * 2);
  g.fillStyle = '#0d1218';
  g.fill();
  g.strokeStyle = gold;
  g.lineWidth = r * 0.012;
  g.stroke();
  g.beginPath();
  g.arc(0, 0, hub * 0.945, 0, Math.PI * 2);
  g.strokeStyle = deepGold;
  g.lineWidth = r * 0.003;
  g.stroke();
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const img = says.icon ? picture(says.icon) : undefined;
  const hasIcon = ready(img);
  const size = hub * 0.56;
  if (hasIcon) {
    g.imageSmoothingQuality = 'high';
    g.drawImage(img!, -size / 2, -hub * 0.76, size, size);
    g.strokeStyle = gold;
    g.lineWidth = r * 0.006;
    g.strokeRect(-size / 2, -hub * 0.76, size, size);
  }
  const middle = hasIcon ? hub * 0.16 : -hub * 0.06;
  g.fillStyle = says.lit ? gold : '#fff';
  const fit = writeLines(g, says.name, hub * 1.62, hub * (hasIcon ? 0.33 : 0.4), hasIcon ? 2 : 3);
  for (const [i, line] of fit.lines.entries()) {
    g.fillText(line, 0, middle + (i - (fit.lines.length - 1) / 2) * fit.size * 0.98);
  }
  g.font = head(hub * 0.125, 600);
  g.fillStyle = '#b9c4cd';
  g.fillText(
    says.sub,
    0,
    middle + (fit.lines.length / 2) * fit.size * 0.98 + hub * 0.13,
    hub * 1.3,
  );
  return c;
}

/** Returns a function that draws one frame. Make a new one when the canvas changes size. */
export function painter(g: CanvasRenderingContext2D, w: number, h: number) {
  const l = layout(w, h);
  const { cx, cy, r, hub } = l;
  const sky = still(drawSky(l));
  const disc = still(drawDisc(l));
  const shade = still(drawShade(l));
  const glow = g.createRadialGradient(0, 0, r * 0.45, 0, 0, r * 0.945);
  glow.addColorStop(0, '#7a4f0a');
  glow.addColorStop(0.55, '#b87f1c');
  glow.addColorStop(1, '#f2c84f');
  const cache = new Map<string, { art: Still; done: boolean }>();

  const art = (s: Slice, blurred: boolean) => {
    const key = `${blurred} ${s.key}`;
    const known = cache.get(key);
    const done = !s.icon || ready(picture(s.icon));
    if (known?.done === done) {
      return known.art;
    }
    if (cache.size > 90) {
      cache.delete(cache.keys().next().value!);
    }
    const made = { art: still(drawSlice(s, r, blurred)), done };
    cache.set(key, made);
    return made.art;
  };

  // Only the last few, since names go by quickly
  const readouts = new Map<string, Still>();
  const readout = (says: Frame['hub']) => {
    const img = says.icon ? picture(says.icon) : undefined;
    const key = [says.name, says.sub, says.lit, ready(img), says.icon].join('|');
    let made = readouts.get(key);
    if (!made) {
      if (readouts.size > 12) {
        readouts.delete(readouts.keys().next().value!);
      }
      made = still(drawReadout(says, l));
      readouts.set(key, made);
    }
    return made;
  };

  return ({ at, speed, slice, hub: says, flash, zoom }: Frame) => {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
    g.drawImage(sky, 0, 0);
    // Move in on a point between the pointer and the readout
    const fy = cy - r * 0.55;
    g.setTransform(zoom, 0, 0, zoom, cx - cx * zoom, fy - fy * zoom);

    const now = Math.round(at);
    // The disc's colors alternate, so it looks the same every two slices
    g.save();
    g.translate(cx, cy);
    g.rotate((at % 2) * STEP);
    g.drawImage(disc, -r, -r);
    g.restore();

    // The slice under the pointer is lit
    const lit = (now - at) * -STEP - Math.PI / 2;
    g.save();
    g.translate(cx, cy);
    g.beginPath();
    g.arc(0, 0, r * 0.945, lit - STEP / 2, lit + STEP / 2);
    g.arc(0, 0, r * 0.45, lit + STEP / 2, lit - STEP / 2, true);
    g.closePath();
    g.globalAlpha = flash === undefined ? 0.25 + 0.5 / (1 + speed / 4) : 1;
    g.fillStyle = glow;
    g.fill();
    if (flash !== undefined) {
      g.globalAlpha = 0.8 * (1 - flash);
      g.fillStyle = '#fff3c4';
      g.fill();
    }
    if (flash !== undefined) {
      g.globalAlpha = 1;
      g.strokeStyle = '#fff3c4';
      g.lineWidth = r * 0.012;
      g.stroke();
    }
    g.restore();

    // How far a slice moves while a camera's shutter is open
    const smear = speed > 14 ? Math.min(0.32, speed / 130) : 0;
    for (let k = now - SLICES / 2 + 1; k <= now + SLICES / 2; k++) {
      const s = slice(k);
      const angle = (at - k) * STEP;
      // Deep in the shadow nothing shows, so don't draw it
      if (!s || cy - Math.cos(angle) * r * 0.7 > Math.min(h, cy + hub * 1.75)) {
        continue;
      }
      const face = art(s, smear > 0);
      for (const [offset, alpha] of smear
        ? [
            [-smear, 0.35],
            [smear, 0.35],
            [0, 0.65],
          ]
        : [[0, 1]]) {
        g.save();
        g.globalAlpha = alpha;
        g.translate(cx, cy);
        g.rotate(angle + offset * STEP);
        g.drawImage(face, -face.width / 2, -r * 0.945);
        g.restore();
      }
      g.globalAlpha = 1;
      g.strokeStyle = s.color;
      g.lineWidth = r * 0.018;
      g.beginPath();
      const a = angle - Math.PI / 2;
      g.arc(cx, cy, r * 0.934, a - STEP * 0.47, a + STEP * 0.47);
      g.stroke();
    }
    g.globalAlpha = 1;

    if (flash !== undefined && flash < 1) {
      // Lines and a ring thrown out from the winning slice
      const out = 1 - (1 - flash) ** 3;
      g.save();
      g.translate(cx, cy - r * 0.75);
      g.globalAlpha = 1 - flash ** 2;
      g.strokeStyle = '#ffe89a';
      g.lineWidth = r * 0.012 * (1 - flash * 0.6);
      for (let i = 0; i < 28; i++) {
        const a = (i / 28) * Math.PI * 2 + 0.11;
        const long = i % 2 ? 0.16 : 0.3;
        g.beginPath();
        g.moveTo(Math.cos(a) * r * (0.16 + out * 0.4), Math.sin(a) * r * (0.16 + out * 0.4));
        g.lineTo(
          Math.cos(a) * r * (0.16 + out * (0.4 + long)),
          Math.sin(a) * r * (0.16 + out * (0.4 + long)),
        );
        g.stroke();
      }
      g.restore();
    }

    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(shade, 0, 0);
    g.setTransform(zoom, 0, 0, zoom, cx - cx * zoom, fy - fy * zoom);

    const middle = readout(says);
    const half = hub * 1.03;
    g.drawImage(middle, cx - half, cy - half, half * 2, half * 2);

    // The pointer, pushed aside by each peg and springing back
    const peg = at + 0.5 - Math.floor(at + 0.5);
    const push = speed > 0.02 ? (peg > 0.8 ? (peg - 0.8) / 0.2 : Math.max(0, 1 - peg / 0.16)) : 0;
    g.save();
    g.translate(cx, cy - r * 1.075);
    g.rotate(-push * 0.26);
    const s = r * 0.052;
    g.beginPath();
    g.moveTo(-s, -s * 0.5);
    g.lineTo(0, -s * 0.95);
    g.lineTo(s, -s * 0.5);
    g.lineTo(s * 0.72, s * 1.1);
    g.lineTo(0, s * 2.75);
    g.lineTo(-s * 0.72, s * 1.1);
    g.closePath();
    g.fillStyle = '#f7dc7c';
    g.strokeStyle = back;
    g.lineWidth = s * 0.2;
    g.stroke();
    g.fill();
    g.beginPath();
    g.moveTo(0, -s * 0.95);
    g.lineTo(s, -s * 0.5);
    g.lineTo(s * 0.72, s * 1.1);
    g.lineTo(0, s * 2.75);
    g.closePath();
    g.fillStyle = '#b8963a';
    g.fill();
    g.restore();
  };
}
