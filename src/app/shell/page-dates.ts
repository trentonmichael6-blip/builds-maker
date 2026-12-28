/**
 * When the words on a page last changed. page-dates.test.ts fails when someone changes the words and
 * not the date, and prints the new `words` value to put here.
 */
export const pageDates = {
  privacy: { updated: '2026-12-27', words: 'cb86183a182d' },
  terms: { updated: '2026-12-26', words: '4a3d4141a2ac' },
  faq: { updated: '2026-12-26', words: '8e523267c525' },
};

export const longDate = (day: string) =>
  new Date(`${day}T12:00:00`).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
