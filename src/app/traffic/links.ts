/** The rules for short links. The server checks the same ones in server/src/traffic.js. */
export const slugRule = /^[a-z][a-z-]{0,18}\d{1,4}$/;
const pageRule =
  /^(?:builds|challenge|tested|wheel|(?:builds|challenge)\/[\w-]{1,40}|creators\/\d{1,20}|guns\/[a-z\d-]{1,80})$/;

/** The page behind something typed or pasted: "builds/abc", or a full address on this site. */
export function readTarget(typed: string, site: string): string | undefined {
  let path = typed.trim();
  if (path.startsWith(site)) {
    path = path.slice(site.length);
  }
  path = path
    .replace(/[?#].*$/, '')
    .replace(/^\//, '')
    .replace(/^\d+\/d2\//, '') // someone's own signed-in address
    .replace(/\/$/, '');
  return pageRule.test(path) ? path : undefined;
}

/** ep12 when the last one was ep11. */
export function nextSlug(slugs: readonly string[]) {
  const last = Math.max(0, ...slugs.map((s) => Number(/^ep(\d{1,4})$/.exec(s)?.[1] ?? 0)));
  return `ep${last + 1}`;
}

/** Bungie names end in a number, which nobody says out loud. */
export const shortName = (name: string) => name.replace(/#\d{1,4}$/, '');
