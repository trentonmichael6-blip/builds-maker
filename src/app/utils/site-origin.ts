/** Public copy/share links always use TLS, even if an old page is still open. */
export function siteOrigin(origin = window.location.origin) {
  const url = new URL(origin);
  if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) {
    url.protocol = 'https:';
  }
  return url.origin;
}
