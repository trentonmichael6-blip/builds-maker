/** The public page for a shared build link. Chat apps read its tags to draw a preview. */
const esc = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );

const CLASSES = ['Titan', 'Hunter', 'Warlock', 'Any class'];

export function youtubeId(link) {
  return /^https:\/\/(?:(?:www|m)\.)?(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|live\/|embed\/))([\w-]{11})(?![\w-])/.exec(
    link ?? '',
  )?.[1];
}

const shell = (head, body) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#73d4c8">
${head}
<style>
body{margin:0;min-height:100vh;background:#111820;color:#f0f3f5;font:17px/1.55 system-ui,sans-serif}
main{max-width:720px;margin:0 auto;padding:40px 20px 60px}
h1{font-size:40px;line-height:1.1;margin:18px 0 8px}h2{font-size:22px;margin:32px 0 8px}
small{color:#a9b5bf;font-size:15px}img{display:block;width:100%;aspect-ratio:16/9;object-fit:cover}
p{margin:8px 0;white-space:pre-wrap;overflow-wrap:anywhere}li{margin:4px 0}
.go{display:inline-block;margin-top:22px;padding:13px 24px;background:#73d4c8;color:#0b0f14;font-weight:700;text-decoration:none}
.go:hover{background:#a5e6dd}
</style>
</head>
<body><main>${body}</main></body>
</html>`;

export function buildPage(b, link, home) {
  const title = `${b.title} ${b.version}`;
  const yt = youtubeId(b.video);
  const image = yt
    ? `https://i.ytimg.com/vi/${yt}/hqdefault.jpg`
    : b.preview && `https://www.bungie.net${b.preview}`;
  const facts = `${b.mode}, ${CLASSES[b.classType] ?? CLASSES[3]}, by ${b.author.name}`;
  const gear = (b.gear ?? []).slice(0, 4).join(', ');
  const description = [b.summary, gear].filter(Boolean).join(' | ');
  return shell(
    `<title>${esc(title)} | Builds Maker</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${esc(link)}">
<meta property="og:site_name" content="Builds Maker">
<meta property="og:type" content="article">
<meta property="og:url" content="${esc(link)}">
<meta property="og:title" content="${esc(`${title} (${facts})`)}">
<meta property="og:description" content="${esc(description)}">
${image ? `<meta property="og:image" content="${esc(image)}">\n<meta name="twitter:card" content="summary_large_image">` : '<meta name="twitter:card" content="summary">'}`,
    `${image ? `<img src="${esc(image)}" alt="">` : ''}
<h1>${esc(b.title)} <small>${esc(b.version)}</small></h1>
<small>${esc(facts)}</small>
<p>${esc(b.summary)}</p>
<a class="go" href="${esc(`${home}builds/${b.id}`)}">Open this build</a>
${b.gear?.length ? `<h2>Gear</h2><ul>${b.gear.map((g) => `<li>${esc(g)}</li>`).join('')}</ul>` : ''}
<h2>How to play it</h2><p>${esc(b.howTo)}</p>
${b.why ? `<h2>Why it works</h2><p>${esc(b.why)}</p>` : ''}
<p><small>Builds Maker is a fan site. It is not made or endorsed by Bungie.</small></p>`,
  );
}

export const missingPage = (home) =>
  shell(
    '<title>Builds Maker</title>\n<meta name="robots" content="noindex">',
    `<h1>That build isn&#39;t here anymore</h1><a class="go" href="${esc(home)}">Go to Builds Maker</a>`,
  );
