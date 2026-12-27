import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve('src');
const files = fs
  .readdirSync(root, { recursive: true, encoding: 'utf8' })
  .filter((f) => /\.(?:tsx|html)$/.test(f) && !f.includes('.test.'));

/** The whole tag that starts here, past any > inside { } */
function tagAt(text: string, start: number) {
  let depth = 0;
  for (let i = start; i < text.length; i++) {
    if (text[i] === '{') {
      depth++;
    } else if (text[i] === '}') {
      depth--;
    } else if (text[i] === '>' && !depth) {
      return text.slice(start, i + 1);
    }
  }
  return text.slice(start);
}
const withoutComments = (text: string) =>
  text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

test('every image says what it is, or that it is decoration', () => {
  const missing: string[] = [];
  const odd: string[] = [];
  let count = 0;
  for (const f of files) {
    const text = withoutComments(fs.readFileSync(path.join(root, f), 'utf8'));
    for (const m of text.matchAll(/<(?:img|BungieImage)\b/g)) {
      const tag = tagAt(text, m.index);
      count++;
      // For BungieImage, its type makes alt required too
      if (!/\balt(?:=|\s|\/?>)/.test(tag)) {
        missing.push(`${f}: ${tag.replace(/\s+/g, ' ')}`);
      }
      if (
        /\balt=["'{`]*(?:image|picture|photo|icon) of\b|\balt="[^"]*\.(?:png|jpg|svg)"/i.test(tag)
      ) {
        odd.push(`${f}: ${tag.replace(/\s+/g, ' ')}`);
      }
    }
  }
  expect(count).toBeGreaterThan(150);
  // Give it the item's name, or alt="" when the name is next to it. See AGENTS.md.
  expect(missing).toEqual([]);
  expect(odd).toEqual([]);
});
