/**
 * Makes every icon from icons/icon.svg: tabs, home screens, the installed app, its opening screens on
 * iPhone, and the server's own pages. Run it after changing the drawing, and commit what it makes.
 *
 * Browsers hold on to icons for a long time, so raise VERSION too. That changes the file names. The
 * same number is in src/index.html, config/manifest-webapp.ts and server/src/public/pages.js.
 *
 * Usage: node scripts/icons.mjs
 */
import fs from 'node:fs';
import sharp from 'sharp';

export const VERSION = 2;
const BACK = '#0b0f14';
const art = fs.readFileSync('icons/icon.svg', 'utf8').trim();
/** The drawing on a full square. Phones cut the corners themselves. `scale` leaves room around it. */
const square = (scale) => {
  const shape = /<path [^>]*\/>/.exec(art)[0];
  const at = 16 - 16 * scale;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" fill="${BACK}"/><g transform="translate(${at} ${at}) scale(${scale})">${shape}</g></svg>`;
};
const png = (svg, size) =>
  sharp(Buffer.from(svg), { density: (72 * size) / 32 })
    .resize(size, size)
    .png({ palette: true, colours: 64, compressionLevel: 9 })
    .toBuffer();

/** An .ico is a short list of sizes followed by the pictures. */
function ico(pictures) {
  const head = Buffer.alloc(6 + 16 * pictures.length);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(pictures.length, 4);
  let at = head.length;
  for (const [i, [size, data]] of pictures.entries()) {
    const row = 6 + 16 * i;
    head.writeUInt8(size, row);
    head.writeUInt8(size, row + 1);
    head.writeUInt16LE(1, row + 4);
    head.writeUInt16LE(32, row + 6);
    head.writeUInt32LE(data.length, row + 8);
    head.writeUInt32LE(at, row + 12);
    at += data.length;
  }
  return Buffer.concat([head, ...pictures.map(([, data]) => data)]);
}

const save = (name, data) => fs.writeFileSync(`icons/app/${name}`, data);
fs.rmSync('icons/app', { recursive: true, force: true });
fs.mkdirSync('icons/app');
const tab = ico(await Promise.all([16, 32, 48].map(async (n) => [n, await png(art, n)])));
const apple = await png(square(0.9), 180);
save(`icon-${VERSION}.svg`, art);
save(`icon-${VERSION}.ico`, tab);
save(`icon-${VERSION}-180.png`, apple);
save(`icon-${VERSION}-192.png`, await png(art, 192));
save(`icon-${VERSION}-512.png`, await png(art, 512));
// Android may cut this one to a circle, so the drawing stays inside the middle 80%
save(`icon-${VERSION}-mask.png`, await png(square(0.8), 512));
// Some programs only ask for these two names
save('favicon.ico', tab);
save('apple-touch-icon.png', apple);

fs.rmSync('icons/splash', { recursive: true, force: true });
fs.mkdirSync('icons/splash');
for (const [, , , , width, height] of JSON.parse(fs.readFileSync('icons/splash.json', 'utf8'))) {
  const side = Math.round(Math.min(width, height) * 0.4);
  await sharp({ create: { width, height, channels: 3, background: BACK } })
    .composite([{ input: await png(square(1), side) }])
    .png({ palette: true, colours: 64, compressionLevel: 9 })
    .toFile(`icons/splash/splash-${width}x${height}.png`);
}

fs.writeFileSync(
  'server/src/public/icons.js',
  `/** Made by scripts/icons.mjs. The same icons as the site's, for the pages the server makes. */
export const ICON_VERSION = ${VERSION};
export const ICON_SVG =
  '${art}';
export const ICON_ICO =
  '${tab.toString('base64')}';
export const ICON_APPLE =
  '${apple.toString('base64')}';
`,
);
