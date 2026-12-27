import fs from 'node:fs';
import path from 'node:path';
import { kept } from './list';

const root = path.resolve('src');
const files = fs
  .readdirSync(root, { recursive: true, encoding: 'utf8' })
  .filter(
    (f) => /\.tsx?$/.test(f) && !/\.test\.|\.d\.ts$|testing|StorageTest|debug|developer/i.test(f),
  )
  .map((f) => ({ f, text: fs.readFileSync(path.join(root, f), 'utf8') }));
const listed = kept.flatMap((k) => k.keys);
const isListed = (name: string) =>
  listed.some((k) => (k.endsWith('-') ? name.startsWith(k) : k === name));

test('everything saved in the browser is on the Privacy page', () => {
  const found = new Set<string>();
  for (const { text } of files) {
    for (const [, name] of text.matchAll(/setItem\(\s*['"`]([\w-]+)/g)) {
      found.add(name);
    }
    for (const [, name] of text.matchAll(/['"`](bm-[a-z][a-z-]*)/g)) {
      found.add(name);
    }
  }
  expect(found.size).toBeGreaterThan(20);
  // If this fails, add what you save to list.ts, or ask first if it is optional. See AGENTS.md.
  expect([...found].filter((name) => !isListed(name))).toEqual([]);
});

test('only the video player can load another site in the page', () => {
  const frames = files.filter(({ text }) => /<iframe[\s>]/.test(text)).map(({ f }) => f);
  expect(frames).toEqual([path.join('app', 'community', 'VideoEmbed.tsx')]);
});

test('nothing sets cookies', () => {
  expect(files.filter(({ text }) => /document\.cookie|cookieStore/.test(text))).toEqual([]);
});
