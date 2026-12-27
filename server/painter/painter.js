/**
 * Draws the pictures in design.js. It is its own small Cloudflare Worker with no public address,
 * because drawing takes far longer than the 10 ms the free plan gives the main server. A Durable
 * Object gets 30 seconds. The main server asks once per picture and keeps the answer.
 */
import { DurableObject } from 'cloudflare:workers';
import { design } from './design.js';
import fonts from './fonts.js';
import jpeg from './jpeg.js';
import { Resvg, initWasm } from './resvg.js';
import wasm from './resvg.wasm';

const QUALITY = 82;
const MAX_ART = 4_000_000;
let ready;
let fontBuffers;

const options = (extra) => ({
  font: { fontBuffers, defaultFontFamily: 'Open Sans', loadSystemFonts: false },
  ...extra,
});

const widths = new Map();
/** How wide some heading text is. It grows evenly with the size, so measure it once. */
function measure(s, size) {
  let w = widths.get(s);
  if (w === undefined) {
    const safe = s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
    const svg = new Resvg(
      `<svg xmlns="http://www.w3.org/2000/svg" width="9000" height="200"><text x="0" y="100" font-family="'Archivo Narrow', 'Open Sans'" font-weight="700" font-size="100">${safe}</text></svg>`,
      options(),
    );
    const box = svg.getBBox();
    w = box ? box.x + box.width : 0;
    svg.free();
    if (widths.size > 2000) {
      widths.clear();
    }
    widths.set(s, w);
  }
  return (w * size) / 100;
}

/** Bungie's picture as text the drawing can hold, or undefined when it is missing or odd. */
async function picture(origin, path) {
  if (!path) {
    return undefined;
  }
  try {
    const r = await fetch(origin + path, { redirect: 'manual', signal: AbortSignal.timeout(6000) });
    if (!r.ok || Number(r.headers.get('Content-Length')) > MAX_ART) {
      await r.body?.cancel();
      return undefined;
    }
    const bytes = new Uint8Array(await r.arrayBuffer());
    const type =
      bytes[0] === 0xff && bytes[1] === 0xd8
        ? 'jpeg'
        : bytes[0] === 0x89 && bytes[1] === 0x50
          ? 'png'
          : undefined;
    return type && bytes.length <= MAX_ART
      ? `data:image/${type};base64,${Buffer.from(bytes).toString('base64')}`
      : undefined;
  } catch {
    return undefined;
  }
}

export class Painter extends DurableObject {
  /** Returns the JPEG as base64 text, and whether the picture behind it was missing. */
  async draw(kind, content) {
    fontBuffers ??= fonts.map((f) => new Uint8Array(f));
    await (ready ??= initWasm(wasm));
    const art = await picture(this.env.BUNGIE_ORIGIN ?? 'https://www.bungie.net', content.art);
    const svg = new Resvg(design(kind, content, art, measure), options());
    const image = svg.render();
    const { data } = jpeg.encode(
      { data: Buffer.from(image.pixels), width: image.width, height: image.height },
      QUALITY,
    );
    image.free();
    svg.free();
    return { jpg: Buffer.from(data).toString('base64'), noArt: Boolean(content.art && !art) };
  }
}

export default {
  fetch: () => new Response('Nothing here.', { status: 404 }),
};
