import {
  CardContent,
  body,
  cardSize,
  dim,
  gold,
  head,
  loadIcon,
  teal,
  text,
  tools,
} from 'app/share-card/draw-card';

export interface SessionCardContent {
  title: string;
  version: string;
  /** Date and length */
  when: string;
  /** Big numbers, at most four */
  numbers: { label: string; value: string }[];
  best?: { value: string; detail: string };
  weapons: { name: string; kills: number; icon?: string }[];
  /** How far to trust it */
  note: string;
  site: string;
}

/** Wide for videos and posts, tall for Shorts and stories. */
export const sessionCardSize = (tall: boolean) =>
  tall ? cardSize(true) : { width: 1920, height: 1080 };

type Icon = HTMLImageElement | undefined;

function draw(g: CanvasRenderingContext2D, c: SessionCardContent, icons: Icon[], tall: boolean) {
  const { measure, box, write, heading } = tools(g);
  const { width, height } = sessionCardSize(tall);
  const [x, w] = tall ? [60, 960] : [90, 1740];

  box('#12181f', 0, 0, width, height);
  const glow = g.createRadialGradient(width * 0.75, 0, 0, width * 0.75, 0, 1200);
  glow.addColorStop(0, '#2f4450');
  glow.addColorStop(1, '#2f445000');
  g.fillStyle = glow;
  g.fillRect(0, 0, width, height);
  box(teal, 0, 0, width, 12);

  // The apps that show tall pictures cover the top and bottom, so those parts stay empty
  let y = tall ? 280 : 106;
  write('Test session', x, y, `600 40px ${body}`, dim, w);
  y += tall ? 130 : 114;
  const name = { title: c.title, version: c.version } as CardContent;
  heading(name, x, y, w, tall ? 120 : 124);
  y += tall ? 76 : 70;
  write(c.when, x, y, `400 38px ${body}`, text, w);
  y += 44;

  // The numbers: one row, or two rows of two
  const across = tall ? 2 : c.numbers.length;
  const gap = 16;
  const one = (w - gap * (across - 1)) / across;
  const tileH = tall ? 210 : 220;
  for (const [i, n] of c.numbers.entries()) {
    // An odd one at the end gets the whole row
    const tileW = tall && i % 2 === 0 && i === c.numbers.length - 1 ? w : one;
    const left = x + (i % across) * (one + gap);
    const top = y + Math.floor(i / across) * (tileH + gap);
    box('#1e2730', left, top, tileW, tileH);
    box(teal, left, top, tileW, 5);
    write(n.label, left + 30, top + 60, `400 34px ${body}`, dim, tileW - 50);
    let size = tall ? 110 : 128;
    g.font = `700 ${size}px ${head}`;
    while (size > 60 && measure(n.value) > tileW - 50) {
      size -= 6;
      g.font = `700 ${size}px ${head}`;
    }
    write(n.value, left + 30, top + tileH - 44, g.font, text, tileW - 50);
  }
  y += Math.ceil(c.numbers.length / across) * (tileH + gap) + 60;

  const bestW = tall ? w : 560;
  if (c.best) {
    write('Best match', x, y, `700 44px ${head}`, dim, bestW);
    write(c.best.value, x, y + 74, `700 64px ${head}`, gold, bestW);
    write(c.best.detail, x, y + 124, `400 32px ${body}`, text, bestW);
  }
  if (c.weapons.length) {
    const left = tall || !c.best ? x : x + bestW + 40;
    const top = tall && c.best ? y + 200 : y;
    const rowW = x + w - left;
    write('Top weapons', left, top, `700 44px ${head}`, dim, rowW);
    for (const [i, gun] of c.weapons.slice(0, 3).entries()) {
      const at = top + 24 + i * 104;
      box('#1e2730', left, at, rowW, 92);
      const icon = icons[i];
      if (icon) {
        g.drawImage(icon, left + 10, at + 10, 72, 72);
      }
      const kills = `${gun.kills} ${gun.kills === 1 ? 'kill' : 'kills'}`;
      g.font = `600 34px ${body}`;
      const killsW = measure(kills);
      write(kills, left + rowW - 24 - killsW, at + 58, g.font, teal);
      const from = left + (icon ? 100 : 24);
      write(gun.name, from, at + 59, `700 42px ${head}`, text, left + rowW - 60 - killsW - from);
    }
  }

  const foot = tall ? 1650 : 1016;
  write(c.note, x, foot, `400 30px ${body}`, dim, tall ? w : 1200);
  g.font = `400 30px ${body}`;
  const siteX = tall ? x : x + w - Math.min(measure(c.site), 500);
  write(c.site, siteX, tall ? foot + 50 : foot, g.font, teal, tall ? w : 500);
}

export async function drawSessionCard(c: SessionCardContent, tall: boolean): Promise<Blob> {
  const [icons] = await Promise.all([
    Promise.all(c.weapons.slice(0, 3).map((i) => loadIcon(i.icon))),
    // Without this the first card can come out in a fallback font
    Promise.all([
      document.fonts?.load("700 40px 'Archivo Narrow'"),
      document.fonts?.load("400 20px 'Open Sans'"),
    ]).catch(() => undefined),
  ]);
  const canvas = document.createElement('canvas');
  const { width, height } = sessionCardSize(tall);
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d')!, c, icons, tall);
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('This browser blocked the image.'))),
      'image/png',
    );
  });
}
