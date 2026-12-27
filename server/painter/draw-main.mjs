/**
 * Draws the main picture: node painter/draw-main.mjs, inside server/. After a change, save it under
 * the next number and use that in src/public/previews.js, src/index.html and config/webpack.ts,
 * because apps keep the old one.
 */
import { Miniflare } from 'miniflare';
import fs from 'node:fs';
import { localPainter } from './parts.mjs';

const mf = new Miniflare({ workers: [localPainter()] });
const all = await mf.getDurableObjectNamespace('PAINTER');
const { jpg } = await all.get(all.idFromName('painter')).draw('main', {});
fs.writeFileSync('../icons/preview-1.jpg', Buffer.from(jpg, 'base64'));
await mf.dispose();
