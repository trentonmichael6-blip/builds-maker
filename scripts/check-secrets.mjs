/**
 * Looks through the finished site for keys that must never be public, and stops the publish if one
 * is there. It names the key and the file, never the key itself.
 *
 * Usage: node scripts/check-secrets.mjs dist
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

const NAMES = ['WEB_OAUTH_CLIENT_SECRET', 'CLOUDFLARE_API_TOKEN'];
/** Only looked for when they are set */
const OPTIONAL = ['DISCORD_NEWS_WEBHOOK', 'DISCORD_BUGS_WEBHOOK'];

/** The ways a key could be written in a file. */
function forms(key) {
  const all = new Set([key, encodeURIComponent(key), JSON.stringify(key).slice(1, -1)]);
  // Base64 looks different depending on where in the text the key starts
  for (const pad of [0, 1, 2]) {
    const b = Buffer.concat([Buffer.alloc(pad), Buffer.from(key)]).toString('base64');
    const part = b.slice(Math.ceil((pad * 8) / 6), Math.floor(((pad + key.length) * 8) / 6));
    all.add(part).add(part.replaceAll('+', '-').replaceAll('/', '_'));
  }
  return [...all].map((s) => Buffer.from(s));
}

function unpack(file, data) {
  try {
    if (file.endsWith('.br')) {
      return zlib.brotliDecompressSync(data);
    }
    if (data[0] === 0x1f && data[1] === 0x8b) {
      return zlib.gunzipSync(data);
    }
  } catch {
    throw new Error(`Couldn't open ${file} to check it`);
  }
  return data;
}

/** Which keys are in which files. */
export function findSecrets(dir, env) {
  const keys = [...NAMES, ...OPTIONAL.filter((name) => env[name]?.trim())].map((name) => {
    const key = env[name]?.trim();
    // Without the real key there is nothing to look for, and "nothing found" would mean nothing
    if (!key || key.length < 16) {
      throw new Error(`${name} isn't set, so the site can't be checked for it`);
    }
    return { name, forms: forms(key) };
  });
  const files = fs
    .readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((f) => f.isFile())
    .map((f) => path.join(f.parentPath, f.name));
  if (!files.length) {
    throw new Error(`There are no files in ${dir} to check`);
  }
  const found = [];
  for (const file of files) {
    const data = unpack(file, fs.readFileSync(file));
    for (const key of keys) {
      if (key.forms.some((f) => data.includes(f))) {
        found.push({ name: key.name, file: path.relative(dir, file) });
      }
    }
  }
  return { found, files: files.length };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    const { found, files } = findSecrets(process.argv[2] ?? 'dist', process.env);
    for (const { name, file } of found) {
      console.log(`::error::${name} is inside ${file}. Nothing was published.`);
    }
    if (found.length) {
      process.exit(1);
    }
    console.log(`Checked ${files} files. No secret keys in them.`);
  } catch (e) {
    console.log(`::error::${e.message}. Nothing was published.`);
    process.exit(1);
  }
}
