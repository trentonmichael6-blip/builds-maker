/** Page building blocks. Everything put into an html`` template is escaped unless it is html`` too. */
const CODES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => CODES[c]);

class Safe {
  constructor(text) {
    this.text = text;
  }
  toString() {
    return this.text;
  }
}
/** Only for text written in this codebase, never for anything a visitor typed. */
export const raw = (text) => new Safe(text);

const show = (v) => {
  if (v === undefined || v === null || v === false || v === '') {
    return '';
  }
  if (Array.isArray(v)) {
    return v.map(show).join('');
  }
  return v instanceof Safe ? v.text : esc(v);
};
// Drop the indentation of our own markup. Text people wrote is never touched.
const tight = new WeakMap();
const squeeze = (parts) => {
  let t = tight.get(parts);
  if (!t) {
    t = parts.map((p) => p.replace(/\n\s+/g, '\n'));
    tight.set(parts, t);
  }
  return t;
};
export const html = (parts, ...values) =>
  new Safe(squeeze(parts).reduce((out, part, i) => out + show(values[i - 1]) + part));

/** Structured data. "<" is written as a code so text can't close the script tag. */
export const jsonLd = (data) =>
  raw(
    `<script type="application/ld+json">${JSON.stringify(data)
      .replaceAll('<', '\\u003c')
      .replaceAll('\u2028', '\\u2028')
      .replaceAll('\u2029', '\\u2029')}</script>`,
  );

/** "Knucklehead Radar" to "knucklehead-radar" */
export const slugify = (s) =>
  String(s ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f'\u2019]/g, '')
    .toLowerCase()
    .replace(/[^a-z\d]+/g, '-')
    .slice(0, 60)
    .replace(/^-|-$/g, '');

export const shorten = (s, max) => {
  const line = String(s ?? '')
    .replace(/\s+/g, ' ')
    .trim();
  return line.length <= max ? line : `${line.slice(0, max - 3).replace(/\s+\S*$/, '')}...`;
};

export const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export const day = (ms) =>
  new Date(ms).toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });

export function youtubeId(link) {
  return /^https:\/\/(?:(?:www|m)\.)?(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|live\/|embed\/))([\w-]{11})(?![\w-])/.exec(
    link ?? '',
  )?.[1];
}
