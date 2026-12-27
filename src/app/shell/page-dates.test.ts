import crypto from 'node:crypto';
import fs from 'node:fs';
import { pageDates } from './page-dates';

/** Only what people read counts, so moving code around doesn't change it. */
const words = (...files: string[]) =>
  crypto
    .createHash('sha256')
    .update(
      files
        .map((f) => fs.readFileSync(`src/app/${f}`, 'utf8'))
        .join('\n')
        .replace(/\/\*[\s\S]*?\*\/|^import[\s\S]*?;$/gm, '')
        .replace(/class(?:Name)?=\{[^}]*\}|\{' '\}/g, '')
        .replace(/\s+/g, ''),
    )
    .digest('hex')
    .slice(0, 12);

test.each([
  ['privacy', words('shell/Privacy.tsx', 'cookies/list.ts')],
  ['terms', words('shell/Terms.tsx')],
  ['faq', words('shell/Faq.tsx')],
] as const)('%s: when the words change, so does the date', (page, now) => {
  // Failing? Set `updated` to today and `words` to the value it got, in page-dates.ts
  expect({ page, words: pageDates[page].words }).toEqual({ page, words: now });
  expect(pageDates[page].updated).toMatch(/^20\d\d-\d\d-\d\d$/);
});
