import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';

test('every image on the pages for search engines has alt text or is marked as decoration', () => {
  let count = 0;
  for (const f of fs.readdirSync('src/public')) {
    const text = fs.readFileSync(`src/public/${f}`, 'utf8');
    for (const [tag] of text.matchAll(/<img\b[^>]*>/g)) {
      count++;
      assert.match(tag, /\balt="/, `${f}: ${tag}`);
    }
  }
  assert.ok(count > 8);
});
