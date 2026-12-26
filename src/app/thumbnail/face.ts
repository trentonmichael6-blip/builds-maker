import { del, get, set } from 'app/storage/idb-keyval';

/** The picture of a face or avatar. It is only ever read and kept in this browser. */

const key = 'bm-thumbnail-face';
const MAX_FILE = 40_000_000;
/** Big enough for the full height of a thumbnail and some zoom */
const MAX_SIDE = 1000;
/** Bigger than this isn't kept for next time */
const MAX_KEPT = 3_000_000;
/** Room around the picture for its outline, as a share of its longer side */
const EDGE = 0.028;

const looksLike = (file: Blob & { name?: string }, what: RegExp) =>
  what.test(file.type) || what.test(file.name ?? '');

/** Open a picture, turned the right way up, smaller, with the empty space around it cut off. */
export async function openFace(file: Blob & { name?: string }): Promise<HTMLCanvasElement> {
  if (looksLike(file, /svg/i) || (file.type && !file.type.startsWith('image/'))) {
    throw new Error("That isn't a picture this page can use. Pick a PNG or JPG.");
  }
  if (file.size > MAX_FILE) {
    throw new Error('That picture is over 40 MB. Save a smaller copy and pick that.');
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    try {
      await img.decode();
    } catch {
      throw new Error(
        looksLike(file, /hei[cf]/i)
          ? "This browser can't open HEIC photos. Save it as a JPG or PNG, or take a screenshot of it, and pick that."
          : "That picture couldn't be opened. It may be damaged or too big. Try saving it again as a PNG.",
      );
    }
    const [w, h] = [img.naturalWidth, img.naturalHeight];
    if (Math.min(w, h) < 40) {
      throw new Error('That picture is too small. Pick one that is at least 300 pixels tall.');
    }
    const scale = Math.min(1, MAX_SIDE / Math.max(w, h));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(w * scale));
    canvas.height = Math.max(1, Math.round(h * scale));
    const g = canvas.getContext('2d', { willReadFrequently: true })!;
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, 0, 0, canvas.width, canvas.height);
    return trim(canvas, g);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** The part of a picture that isn't see-through, as [left, top, right, bottom]. */
export function solidBox(data: Uint8ClampedArray, width: number, height: number) {
  let [left, top, right, bottom] = [width, height, 0, 0];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] > 12) {
        left = Math.min(left, x);
        right = Math.max(right, x + 1);
        top = Math.min(top, y);
        bottom = y + 1;
      }
    }
  }
  return right ? ([left, top, right, bottom] as const) : undefined;
}

function trim(canvas: HTMLCanvasElement, g: CanvasRenderingContext2D) {
  const { width, height } = canvas;
  const box = solidBox(g.getImageData(0, 0, width, height).data, width, height);
  if (!box) {
    throw new Error('That picture is completely see-through. Pick another one.');
  }
  const [left, top, right, bottom] = box;
  if (right - left === width && bottom - top === height) {
    return canvas;
  }
  const out = document.createElement('canvas');
  out.width = right - left;
  out.height = bottom - top;
  out.getContext('2d')!.drawImage(canvas, -left, -top);
  return out;
}

/** The picture with room around it, and a line around its shape when asked. */
export function withOutline(face: HTMLCanvasElement, color: string | undefined) {
  const edge = Math.ceil(Math.max(face.width, face.height) * EDGE);
  const out = document.createElement('canvas');
  out.width = face.width + edge * 2;
  out.height = face.height + edge * 2;
  const g = out.getContext('2d')!;
  if (color) {
    const shape = document.createElement('canvas');
    shape.width = face.width;
    shape.height = face.height;
    const s = shape.getContext('2d')!;
    s.drawImage(face, 0, 0);
    s.globalCompositeOperation = 'source-in';
    s.fillStyle = color;
    s.fillRect(0, 0, shape.width, shape.height);
    const steps = 32;
    for (let i = 0; i < steps; i++) {
      const angle = (i / steps) * Math.PI * 2;
      g.drawImage(shape, edge + Math.cos(angle) * edge, edge + Math.sin(angle) * edge);
    }
  }
  g.drawImage(face, edge, edge);
  return out;
}

export const dropFace = () => del(key).catch(() => undefined);

/** Keep it for next time. False when it is too big or this browser won't. */
export async function keepFace(face: HTMLCanvasElement): Promise<boolean> {
  try {
    const blob = await new Promise<Blob | null>((done) => {
      // Browsers that can't write WebP give a PNG instead
      face.toBlob(done, 'image/webp', 0.92);
    });
    if (!blob || blob.size > MAX_KEPT) {
      await dropFace();
      return false;
    }
    // Plain bytes, since some browsers can't keep a Blob
    await set(key, { type: blob.type, bytes: await blob.arrayBuffer() });
    return true;
  } catch {
    return false;
  }
}

/** The one from last time. Undefined when there is none, or it can't be read. */
export async function lastFace(): Promise<HTMLCanvasElement | undefined> {
  try {
    const saved = await get<{ type: string; bytes: ArrayBuffer } | undefined>(key);
    if (!saved) {
      return undefined;
    }
    if (!(saved.bytes instanceof ArrayBuffer) || saved.bytes.byteLength > MAX_KEPT) {
      throw new Error('Not a picture');
    }
    return await openFace(new Blob([saved.bytes], { type: saved.type }));
  } catch {
    await dropFace();
    return undefined;
  }
}
