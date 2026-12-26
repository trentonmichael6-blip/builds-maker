/** Videos, short links and totals. Nothing here is ever about one visitor. */
export async function home(ctx) {
  return ctx.fail(404, 'Nothing here.');
}
export async function videos(ctx) {
  return ctx.fail(404, 'Nothing here.');
}
export async function links(ctx) {
  return ctx.fail(404, 'Nothing here.');
}
export async function count(ctx) {
  return ctx.fail(404, 'Nothing here.');
}

/** Before their builds and account are erased. */
export const forgetTraffic = ({ q }, user) =>
  [
    'DELETE FROM channels WHERE user = ?',
    'DELETE FROM page_links WHERE user = ?',
    'DELETE FROM videos WHERE owner = ?',
  ].map((sql) => q(sql, user));
