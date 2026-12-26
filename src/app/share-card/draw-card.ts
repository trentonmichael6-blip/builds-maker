import { bungieNetPath } from 'app/dim-ui/BungieImage';

export interface CardItem {
  name: string;
  detail: string;
  icon?: string;
  exotic?: boolean;
  /** Only the tall card has room for these */
  perks?: string[];
}
export interface CardContent {
  title: string;
  version: string;
  summary: string;
  tags: string[];
  /** A top 5 place and a tested score, when it has them */
  marks: string[];
  /** Bungie's big picture of a weapon, behind the top of the tall card */
  art?: string;
  weapons: CardItem[];
  exotic?: CardItem;
  subclass?: CardItem;
  mods: string[];
  author: string;
  site: string;
}

/** Wide for chat apps and posts, tall for Shorts and stories. */
export const cardSize = (tall: boolean) =>
  tall ? { width: 1080, height: 1920 } : { width: 1200, height: 675 };

export const head = "'Archivo Narrow', Archivo, 'Arial Narrow', Arial, sans-serif";
export const body = "'Open Sans', Arial, sans-serif";
export const teal = '#73d5ca';
export const gold = '#ecd06a';
export const text = '#f1f4f6';
export const dim = '#b4bfc8';

/**
 * Load an icon in a way that leaves the canvas readable. The extra query keeps
 * the browser from reusing a copy it saved for a normal image tag, which would
 * be refused here. A blocked or slow icon is simply left out.
 */
export function loadIcon(path?: string): Promise<HTMLImageElement | undefined> {
  if (!path) {
    return Promise.resolve(undefined);
  }
  return new Promise((resolve) => {
    const img = new Image();
    const timer = setTimeout(() => resolve(undefined), 6000);
    const done = (result?: HTMLImageElement) => {
      clearTimeout(timer);
      resolve(result);
    };
    img.crossOrigin = 'anonymous';
    img.onload = () => done(img);
    img.onerror = () => done();
    img.src = `${bungieNetPath(path)}?card=1`;
  });
}

/** Cut text with an ellipsis so it fits. */
export function fit(measure: (s: string) => number, s: string, max: number) {
  if (measure(s) <= max) {
    return s;
  }
  let cut = s;
  while (cut && measure(`${cut}…`) > max) {
    cut = cut.slice(0, -1);
  }
  return `${cut.trimEnd()}…`;
}

/** Break text into lines, cutting the last one if there is still more. */
export function wrap(measure: (s: string) => number, s: string, max: number, lines: number) {
  const out: string[] = [];
  let line = '';
  const words = s.split(/\s+/).filter(Boolean);
  for (const [i, word] of words.entries()) {
    const next = line ? `${line} ${word}` : word;
    if (line && measure(next) > max) {
      if (out.length === lines - 1) {
        out.push(fit(measure, `${line} ${words.slice(i).join(' ')}`, max));
        return out;
      }
      out.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  return line ? [...out, fit(measure, line, max)] : out;
}

type Icon = HTMLImageElement | undefined;

/** Drawing helpers shared by both shapes. */
export function tools(g: CanvasRenderingContext2D) {
  const measure = (s: string) => g.measureText(s).width;
  const box = (color: string, x: number, y: number, w: number, h: number) => {
    g.fillStyle = color;
    g.fillRect(x, y, w, h);
  };
  const write = (s: string, x: number, y: number, font: string, color: string, max = 1080) => {
    g.font = font;
    g.fillStyle = color;
    g.fillText(fit(measure, s, max), x, y);
  };
  /** The name with its version after it, shrunk until it fits. */
  const heading = (c: CardContent, x: number, y: number, max: number, from: number) => {
    let size = from;
    g.font = `700 ${size}px ${head}`;
    while (size > 40 && measure(`${c.title} ${c.version}`) > max) {
      size -= 4;
      g.font = `700 ${size}px ${head}`;
    }
    const title = fit(measure, c.title, max + 1 - measure(` ${c.version}`));
    write(title, x, y, g.font, text, max);
    write(c.version, x + measure(`${title} `), y, g.font, c.version === 'Wishlist' ? gold : teal);
  };
  /** Solid gold labels. Returns where the next thing can start. */
  const marks = (list: string[], left: number, y: number, size: number) => {
    let x = left;
    for (const m of list) {
      g.font = `700 ${size}px ${body}`;
      const w = measure(m) + size;
      box(gold, x, y - size * 1.1, w, size * 1.55);
      write(m, x + size / 2, y, g.font, '#0b0f14');
      x += w + size / 2;
    }
    return x;
  };
  /** Mod names in rows of small boxes, as many as fit. */
  const chips = (
    list: string[],
    { x: left, y: top, right, rows, size }: Record<'x' | 'y' | 'right' | 'rows' | 'size', number>,
  ) => {
    let x = left;
    let y = top;
    let row = 1;
    const font = `600 ${size}px ${body}`;
    for (const mod of list) {
      g.font = font;
      const w = Math.min(measure(mod) + size * 1.55, right - left);
      if (x + w > right && x > left) {
        x = left;
        y += Math.round(size * 2.45);
        if (++row > rows) {
          return;
        }
      }
      box('#0b0f14', x, y, w, size * 2);
      write(mod, x + size * 0.77, y + size * 1.39, font, text, w - size);
      x += w + size * 0.45;
    }
  };
  return { measure, box, write, heading, marks, chips };
}

function drawWide(g: CanvasRenderingContext2D, c: CardContent, icons: Icon[]) {
  const { measure, box, write, heading, marks, chips } = tools(g);
  const { width, height } = cardSize(false);

  // Background
  box('#12181f', 0, 0, width, height);
  const glow = g.createRadialGradient(850, 0, 0, 850, 0, 800);
  glow.addColorStop(0, '#2f4450');
  glow.addColorStop(1, '#2f445000');
  g.fillStyle = glow;
  g.fillRect(0, 0, width, height);
  box(teal, 0, 0, width, 8);

  heading(c, 60, 100, 1080, 72);
  g.font = `400 24px ${body}`;
  const summary = wrap(measure, c.summary, 1080, 2);
  for (const [i, l] of summary.entries()) {
    write(l, 60, 144 + i * 32, `400 24px ${body}`, text);
  }
  const under = 148 + summary.length * 32;
  const left = marks(c.marks, 60, under, 19);
  write(c.tags.join('   '), left, under, `600 19px ${body}`, gold, 1140 - left);

  // Item tiles: three weapons, then exotic armor and subclass
  const tile = (item: CardItem | undefined, i: number, x: number, y: number, w: number) => {
    if (!item) {
      return;
    }
    box('#1e2730', x, y, w, 104);
    box(item.exotic ? gold : teal, x, y, w, 3);
    const icon = icons[i];
    let left = x + 20;
    if (icon) {
      g.drawImage(icon, x + 14, y + 18, 72, 72);
      left = x + 102;
    }
    const max = x + w - 14 - left;
    g.font = `700 27px ${head}`;
    const name = wrap(measure, item.name, max, 2);
    const top = y + (name.length > 1 ? 36 : 50);
    for (const [n, l] of name.entries()) {
      write(l, left, top + n * 28, `700 27px ${head}`, item.exotic ? gold : text, max);
    }
    write(item.detail, left, top + name.length * 28 - 2, `400 17px ${body}`, dim, max);
  };
  const w3 = 352;
  for (const [i, w] of c.weapons.slice(0, 3).entries()) {
    tile(w, i, 60 + i * (w3 + 12), 236, w3);
  }
  const n = c.weapons.length;
  tile(c.exotic, n, 60, 352, 534);
  tile(c.subclass, n + 1, c.exotic ? 606 : 60, 352, 534);

  if (c.mods.length) {
    write('Key mods', 60, 496, `700 24px ${head}`, dim);
    chips(c.mods, { x: 60, y: 512, right: 1140, rows: 2, size: 18 });
  }

  // Footer
  box('#ffffff22', 60, 612, 1080, 1);
  write(`by ${c.author}`, 60, 648, `600 21px ${body}`, text, 420);
  g.font = `400 19px ${body}`;
  const site = fit(measure, c.site, 640);
  write(site, 1140 - measure(site), 648, g.font, teal, 640);
}

/** The apps that show these cover the bottom with their own words, so that part stays empty. */
function drawTall(g: CanvasRenderingContext2D, c: CardContent, icons: Icon[], art: Icon) {
  const { measure, box, write, heading, marks, chips } = tools(g);
  const { width, height } = cardSize(true);
  const [x, w] = [60, 960];

  box('#12181f', 0, 0, width, height);
  if (art) {
    const h = 600;
    const scale = Math.max(width / art.width, h / art.height);
    const [cutW, cutH] = [width / scale, h / scale];
    // The gun sits right of the middle in Bungie's pictures
    g.drawImage(art, (art.width - cutW) * 0.8, (art.height - cutH) / 2, cutW, cutH, 0, 0, width, h);
  }
  const shade = g.createLinearGradient(0, 0, 0, 600);
  shade.addColorStop(0, art ? '#12181f33' : '#2f4450');
  shade.addColorStop(1, '#12181f');
  g.fillStyle = shade;
  g.fillRect(0, 0, width, 601);
  box(teal, 0, 0, width, 12);

  g.font = `700 84px ${head}`;
  if (measure(`${c.title} ${c.version}`) > w) {
    // A long name reads better on two lines than shrunk onto one
    const version = c.version === 'Wishlist' ? gold : teal;
    const [first, second = ''] = wrap(measure, c.title, w - measure(` ${c.version}`), 2);
    write(first, x, 330, g.font, text, w);
    write(second, x, 420, g.font, text, w);
    write(c.version, x + (second ? measure(`${second} `) : 0), 420, g.font, version, w);
  } else {
    heading(c, x, 420, w, 124);
  }
  const summaryFont = `400 36px ${body}`;
  g.font = summaryFont;
  const summary = wrap(measure, c.summary, w, 3);
  for (const [i, l] of summary.entries()) {
    write(l, x, 484 + i * 48, summaryFont, text, w);
  }
  let y = 500 + summary.length * 48;
  const left = marks(c.marks, x, y, 30);
  write(c.tags.join('   '), left, y, `600 30px ${body}`, gold, x + w - left);
  y += 40;

  const rows = [...c.weapons.slice(0, 3), c.exotic, c.subclass];
  for (const item of rows) {
    if (!item) {
      continue;
    }
    const icon = icons[[...c.weapons, c.exotic, c.subclass].indexOf(item)];
    box('#1e2730', x, y, w, 146);
    box(item.exotic ? gold : teal, x, y, 6, 146);
    if (icon) {
      g.drawImage(icon, x + 26, y + 19, 108, 108);
    }
    const tx = x + (icon ? 158 : 30);
    const max = x + w - 24 - tx;
    write(item.name, tx, y + 66, `700 48px ${head}`, item.exotic ? gold : text, max);
    write(item.perks?.join(', ') || item.detail, tx, y + 112, `400 30px ${body}`, dim, max);
    y += 160;
  }

  if (c.mods.length) {
    chips(c.mods, { x, y: y + 6, right: x + w, rows: Math.floor((1600 - y) / 69), size: 28 });
  }
  write(`by ${c.author}`, x, 1664, `600 34px ${body}`, text, w);
  write(c.site, x, 1710, `400 30px ${body}`, teal, w);
}

export async function drawCard(c: CardContent, tall = false): Promise<Blob> {
  const [icons, art] = await Promise.all([
    Promise.all([...c.weapons, c.exotic, c.subclass].map((i) => loadIcon(i?.icon))),
    loadIcon(tall ? c.art : undefined),
    // Without this the first card can come out in a fallback font
    Promise.all([
      document.fonts?.load("700 40px 'Archivo Narrow'"),
      document.fonts?.load("400 20px 'Open Sans'"),
    ]).catch(() => undefined),
  ]);

  const canvas = document.createElement('canvas');
  const { width, height } = cardSize(tall);
  canvas.width = width;
  canvas.height = height;
  const g = canvas.getContext('2d')!;
  if (tall) {
    drawTall(g, c, icons, art);
  } else {
    drawWide(g, c, icons);
  }

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('This browser blocked the image.'))),
      'image/png',
    );
  });
}
