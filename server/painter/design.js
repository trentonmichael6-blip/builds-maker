/**
 * The pictures apps show under a link: 1200x630, drawn as an SVG. No vote counts, because apps keep
 * old copies. Nothing here comes from Bungie's logos.
 *
 * After changing how anything looks, raise LOOK in src/public/previews.js, so every picture gets a
 * new address. For the main one, see draw-main.mjs.
 */
export const WIDTH = 1200;
export const HEIGHT = 630;
/** Apps crop these in different ways, so nothing that matters goes closer to an edge than this. */
const EDGE = 84;
const HEAD = "'Archivo Narrow', 'Open Sans'";
const TEAL = '#73d5ca';
const GOLD = '#ecd06a';
const TEXT = '#f4f7f9';
const DIM = '#c3ccd4';
const DARK = '#0b0f14';

const CODES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
const esc = (s) => s.replace(/[&<>"]/g, (c) => CODES[c]);

const write = (s, x, y, size, color, { font = HEAD, weight = 700, anchor = 'start' } = {}) =>
  `<text x="${x}" y="${y}" font-family="${font}" font-weight="${weight}" font-size="${size}" fill="${color}" text-anchor="${anchor}">${esc(s)}</text>`;

/** Cut with "…" so it fits. By whole letters, so an accent never loses its letter. */
function fit(s, size, max, measure) {
  if (measure(s, size) <= max) {
    return s;
  }
  const letters = [...new Intl.Segmenter('en').segment(s)].map((x) => x.segment);
  let low = 0;
  let high = letters.length;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    if (measure(`${letters.slice(0, mid).join('').trimEnd()}…`, size) <= max) {
      low = mid;
    } else {
      high = mid - 1;
    }
  }
  return `${letters.slice(0, low).join('').trimEnd()}…`;
}

/**
 * The biggest size where the text fits: on one line if it can stay fairly big, else on two. When
 * even the smallest is too long, the name is cut and what comes after it (the version) is kept.
 */
function title(name, after, max, from, to, measure) {
  const s = after ? `${name} ${after}` : name;
  for (let size = from; size >= from * 0.7; size -= 4) {
    if (measure(s, size) <= max) {
      return { size, lines: [s] };
    }
  }
  const words = s.split(' ');
  for (let size = from * 0.8; size >= to; size -= 4) {
    // The split that leaves the two lines most alike
    const best = words
      .slice(1)
      .map((_, i) => [words.slice(0, i + 1).join(' '), words.slice(i + 1).join(' ')])
      .map((lines) => ({ lines, w: Math.max(...lines.map((x) => measure(x, size))) }))
      .sort((a, b) => a.w - b.w)[0];
    if (best?.w <= max) {
      return { size, lines: best.lines };
    }
  }
  const tail = after ? ` ${after}` : '';
  const [first, ...rest] = name.split(' ');
  let line = first;
  while (rest.length && measure(`${line} ${rest[0]}`, to) <= max) {
    line += ` ${rest.shift()}`;
  }
  const last = (x) => fit(x, to, max - measure(tail, to), measure) + tail;
  return {
    size: to,
    lines: rest.length ? [fit(line, to, max, measure), last(rest.join(' '))] : [last(line)],
  };
}

const mark = (x, y, size) =>
  `<g transform="translate(${x} ${y}) scale(${size / 48})"><path fill="#e9eef2" d="M24 2 46 24 24 46 2 24z"/><path fill="${DARK}" d="M24 10 38 24 24 38 10 24z"/><path fill="${TEAL}" d="M24 17l7 7-7 7-7-7z"/></g>`;

const brand = () => mark(EDGE, 66, 54) + write('Builds Maker', EDGE + 68, 107, 40, TEXT);

/** The dark background, with a picture of the gun or armor fading in on the right. */
function frame(art, body) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}">
<defs>
<radialGradient id="glow" cx="0.8" cy="0.1" r="0.9"><stop offset="0" stop-color="#2f4450"/><stop offset="1" stop-color="#12181f"/></radialGradient>
<linearGradient id="fade" x1="0" x2="1" y1="0" y2="0"><stop offset="0.3" stop-color="${DARK}"/><stop offset="0.62" stop-color="${DARK}" stop-opacity="0.72"/><stop offset="1" stop-color="${DARK}" stop-opacity="0.12"/></linearGradient>
<linearGradient id="floor" x1="0" x2="0" y1="0" y2="1"><stop offset="0.55" stop-color="${DARK}" stop-opacity="0"/><stop offset="1" stop-color="${DARK}" stop-opacity="0.85"/></linearGradient>
</defs>
<rect width="${WIDTH}" height="${HEIGHT}" fill="url(#glow)"/>
${
  art
    ? `<image href="${art}" x="0" y="-23" width="1200" height="675" preserveAspectRatio="xMidYMid slice"/><rect width="${WIDTH}" height="${HEIGHT}" fill="url(#fade)"/><rect width="${WIDTH}" height="${HEIGHT}" fill="url(#floor)"/>`
    : `<g fill="none" stroke="${TEAL}" stroke-opacity="0.16" stroke-width="3"><path d="M930 35 1210 315 930 595 650 315z"/><path d="M930 135 1110 315 930 495 750 315z"/></g>`
}
<rect width="${WIDTH}" height="8" fill="${TEAL}"/>
${body}
</svg>`;
}

const LINE = 0.98;
/** Lines of a title from this baseline down. Returns the picture and where the next line goes. */
function heading([s, after], y, max, from, to, color, measure) {
  const { size, lines } = title(s, after, max, from, to, measure);
  const first = y + size * 0.8;
  return {
    svg: lines.map((l, i) => write(l, EDGE, first + i * size * LINE, size, color)).join(''),
    end: first + (lines.length - 1) * size * LINE,
  };
}

const main = () =>
  frame(
    undefined,
    mark(EDGE, 120, 130) +
      write('Builds Maker', EDGE, 392, 150, TEXT) +
      write('Destiny 2 builds with real match results', EDGE + 4, 476, 48, TEAL),
  );

/** { title, version, exotic, facts, author, score, art } */
function build(c, art, measure) {
  const max = WIDTH - EDGE * 2;
  const name = heading([c.title, c.version], 160, max, 128, 80, TEXT, measure);
  let y = name.end;
  let out = name.svg;
  if (c.exotic) {
    y += 74;
    out += write(fit(c.exotic, 60, max, measure), EDGE, y, 60, GOLD);
  }
  // Class and activity in the site's teal, and the owner's score in gold like the site's own cards
  const { facts } = c;
  const base = HEIGHT - EDGE;
  out += facts ? write(facts, EDGE, base - 62, 50, TEAL) : '';
  if (c.score) {
    const label = `Tested ${c.score}/10`;
    const x = facts ? EDGE + measure(facts, 50) + 28 : EDGE;
    const w = measure(label, 46) + 36;
    out += `<rect x="${x}" y="${base - 108}" width="${w}" height="60" fill="${GOLD}"/>`;
    out += write(label, x + 18, base - 62, 46, DARK);
  }
  if (c.author) {
    out += write(fit(`by ${c.author}`, 42, max, measure), EDGE, base, 42, DIM);
  }
  return frame(art, brand() + out);
}

/** { label, exotic, art } */
function wheel(c, art, measure) {
  const max = WIDTH - EDGE * 2;
  const name = heading([c.exotic], 246, max, 150, 92, GOLD, measure);
  return frame(
    art,
    brand() +
      write(c.label, EDGE, 214, 54, TEXT) +
      name.svg +
      write('Build around this', EDGE, HEIGHT - EDGE, 60, TEAL),
  );
}

/** { builds: [{ place, title, version, author }], art } */
function week(c, art, measure) {
  const rows = c.builds.slice(0, 5);
  const step = 67;
  const top = 282;
  return frame(
    art,
    brand() +
      write('Top 5 builds', EDGE, 208, 78, TEXT) +
      rows
        .map((b, i) => {
          const y = top + i * step;
          const left = EDGE + 62;
          const by = b.author ? fit(b.author, 34, 280, measure) : '';
          const room = WIDTH - EDGE - left - (by ? measure(by, 34) + 28 : 0);
          const name = `${fit(b.title, 54, room - measure(` ${b.version}`, 54), measure)} ${b.version}`;
          return (
            write(String(b.place), EDGE, y, 54, i ? TEAL : GOLD) +
            write(name, left, y, 54, i ? TEXT : GOLD) +
            (by ? write(by, left + measure(name, 54) + 24, y, 34, DIM) : '')
          );
        })
        .join(''),
  );
}

const KINDS = { main, build, wheel, week };

/** @param measure width of some text in the heading font at a size */
export const design = (kind, content, art, measure) =>
  kind === 'main' ? main() : KINDS[kind](content, art, measure);
