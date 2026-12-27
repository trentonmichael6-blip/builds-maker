/**
 * Copies the beginner pages (src/app/learn/content.json) to the server, which shows them to search
 * engines. Run it after changing them. A server test fails when the two are different.
 *
 *   node scripts/learn.mjs
 */
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const { pages } = JSON.parse(
  fs.readFileSync(path.join(root, 'src/app/learn/content.json'), 'utf8'),
);
fs.writeFileSync(
  path.join(root, 'server/src/public/learn-pages.js'),
  `/** Made by scripts/learn.mjs from src/app/learn/content.json. Don't edit it here. */\nexport const PAGES = ${JSON.stringify(pages)};\n`,
);
