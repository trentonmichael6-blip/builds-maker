/**
 * Makes our own pictures smaller right before the site is built, and warns about big ones. It drops
 * hidden data like where a photo was taken. It only changes the copies in the publish run, never the
 * originals in the repo. Bungie's and YouTube's pictures come from them and aren't touched.
 *
 * Usage: node scripts/images.mjs            (add --check to only list, and change nothing)
 */
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const FOLDERS = ['src/images', 'icons'];
const KB = 1024;
/** A picture with a side longer than this counts as large */
const LARGE = 600;
const LIMIT = { large: 200 * KB, small: 50 * KB };
const check = process.argv.includes('--check');

const files = FOLDERS.flatMap((dir) =>
  fs
    .readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .filter((f) => /\.(?:png|jpe?g|webp|avif|gif|apng)$/i.test(f))
    .map((f) => path.join(dir, f)),
);

let before = 0;
let after = 0;
let big = 0;
for (const file of files) {
  const data = fs.readFileSync(file);
  before += data.length;
  let best = data;
  let side = 0;
  try {
    const {
      format,
      width,
      height,
      pages = 1,
      orientation = 1,
      exif,
      xmp,
    } = await sharp(data).metadata();
    side = Math.max(width, height);
    const picture = sharp(data).rotate();
    const out =
      pages > 1
        ? undefined
        : format === 'png'
          ? // Same pixels, packed tighter
            await picture.png({ compressionLevel: 9, effort: 10 }).toBuffer()
          : format === 'jpeg'
            ? await picture.jpeg({ quality: 84, mozjpeg: true }).toBuffer()
            : undefined;
    const hidden = Boolean(exif || xmp || orientation > 1);
    // A tiny win isn't worth squeezing a JPEG twice
    if (out && (hidden || out.length < data.length * (format === 'png' ? 1 : 0.9))) {
      best = out;
    }
  } catch (e) {
    console.log(`::warning file=${file}::Couldn't read this picture: ${e.message}`);
  }
  after += best.length;
  if (best !== data && !check) {
    fs.writeFileSync(file, best);
  }
  const limit = side > LARGE ? LIMIT.large : LIMIT.small;
  // One animation is a bit over and only plays when someone points at an item
  if (best.length > limit && !file.endsWith('holofoil-anim.webp')) {
    big++;
    console.log(
      `::warning file=${file}::${Math.round(best.length / KB)} KB is big for a ${side}px picture. Aim for ${limit / KB} KB.`,
    );
  }
}
console.log(
  `${files.length} pictures: ${Math.round(before / KB)} KB to ${Math.round(after / KB)} KB. ${big} too big.`,
);
