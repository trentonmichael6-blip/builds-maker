/**
 * When the words on a page last changed. page-dates.test.ts fails when someone changes the words and
 * not the date, and prints the new `words` value to put here.
 */
export const pageDates = {
  privacy: { updated: '2026-12-26', words: 'c406ca78d049' },
  terms: { updated: '2026-12-26', words: 'a2656d91f6f6' },
  faq: { updated: '2026-12-26', words: 'ff0d10ade17f' },
};

export const longDate = (day: string) =>
  new Date(`${day}T12:00:00`).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
