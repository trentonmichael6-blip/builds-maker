import { bungieNetPath } from 'app/dim-ui/BungieImage';

export interface CardItem {
  name: string;
  detail: string;
  icon?: string;
  exotic?: boolean;
}
export interface CardContent {
  title: string;
  version: string;
  summary: string;
  tags: string[];
  weapons: CardItem[];
  exotic?: CardItem;
  subclass?: CardItem;
  mods: string[];
  author: string;
  site: string;
}

export const cardWidth = 1200;
export const cardHeight = 675;

const head = "'Archivo Narrow', Archivo, 'Arial Narrow', Arial, sans-serif";
const body = "'Open Sans', Arial, sans-serif";
const teal = '#73d5ca';
const gold = '#ecd06a';
const text = '#f1f4f6';
const dim = '#b4bfc8';

/**
 * Load an icon in a way that leaves the canvas readable. The extra query keeps
 * the browser from reusing a copy it saved for a normal image tag, which would
 * be refused here. A blocked or slow icon is simply left out.
 */
function loadIcon(path?: string): Promise<HTMLImageElement | undefined> {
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

export async function drawCard(c: CardContent): Promise<Blob> {
  const items = [...c.weapons, c.exotic, c.subclass];
  const [icons] = await Promise.all([
    Promise.all(items.map((i) => loadIcon(i?.icon))),
    // Without this the first card can come out in a fallback font
    Promise.all([
      document.fonts?.load("700 40px 'Archivo Narrow'"),
      document.fonts?.load("400 20px 'Open Sans'"),
    ]).catch(() => undefined),
  ]);

  const canvas = document.createElement('canvas');
  canvas.width = cardWidth;
  canvas.height = cardHeight;
  const g = canvas.getContext('2d')!;
  const measure = (s: string) => g.measureText(s).width;
  const write = (s: string, x: number, y: number, font: string, color: string, max = 1080) => {
    g.font = font;
    g.fillStyle = color;
    g.fillText(fit(measure, s, max), x, y);
  };

  // Background
  g.fillStyle = '#12181f';
  g.fillRect(0, 0, cardWidth, cardHeight);
  const glow = g.createRadialGradient(850, 0, 0, 850, 0, 800);
  glow.addColorStop(0, '#2f4450');
  glow.addColorStop(1, '#2f445000');
  g.fillStyle = glow;
  g.fillRect(0, 0, cardWidth, cardHeight);
  g.fillStyle = teal;
  g.fillRect(0, 0, cardWidth, 8);

  // Title, shrunk to fit with the version after it
  let size = 76;
  do {
    size -= 4;
    g.font = `700 ${size}px ${head}`;
  } while (size > 40 && measure(`${c.title} ${c.version}`) > 1080);
  g.font = `700 ${size}px ${head}`;
  const title = fit(measure, c.title, 1060 - measure(` ${c.version}`));
  write(title, 60, 100, g.font, text);
  write(c.version, 60 + measure(`${title} `), 100, g.font, teal);

  g.font = `400 24px ${body}`;
  const summary = wrap(measure, c.summary, 1080, 2);
  for (const [i, l] of summary.entries()) {
    write(l, 60, 144 + i * 32, `400 24px ${body}`, text);
  }
  write(c.tags.join('   '), 60, 144 + summary.length * 32 + 4, `600 19px ${body}`, gold);

  // Item tiles: three weapons, then exotic armor and subclass
  const tile = (item: CardItem | undefined, i: number, x: number, y: number, w: number) => {
    if (!item) {
      return;
    }
    g.fillStyle = '#1e2730';
    g.fillRect(x, y, w, 104);
    const accent = item.exotic ? gold : teal;
    g.fillStyle = accent;
    g.fillRect(x, y, w, 3);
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

  // Mods
  if (c.mods.length) {
    write('Key mods', 60, 496, `700 24px ${head}`, dim);
    let x = 60;
    let y = 512;
    g.font = `600 18px ${body}`;
    for (const mod of c.mods) {
      const w = measure(mod) + 28;
      if (x + w > 1140) {
        x = 60;
        y += 44;
        if (y > 560) {
          break;
        }
      }
      g.fillStyle = '#0b0f14';
      g.fillRect(x, y, w, 36);
      write(mod, x + 14, y + 25, `600 18px ${body}`, text);
      x += w + 8;
    }
  }

  // Footer
  g.fillStyle = '#ffffff22';
  g.fillRect(60, 612, 1080, 1);
  write(`by ${c.author}`, 60, 648, `600 21px ${body}`, text, 420);
  g.font = `400 19px ${body}`;
  const site = fit(measure, c.site, 640);
  write(site, 1140 - measure(site), 648, g.font, teal, 640);

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('This browser blocked the image.'))),
      'image/png',
    );
  });
}
