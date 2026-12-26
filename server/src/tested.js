/** What the site owner found when testing a finished challenge's top 5, and the season table. */
export async function tested(ctx) {
  return ctx.fail(404, 'Nothing here.');
}
export async function season(ctx) {
  return ctx.fail(404, 'Nothing here.');
}

export const forgetTested = ({ q }, build) => [q('DELETE FROM tested WHERE build = ?', build)];
export const forgetTestedPerson = ({ q }, user) => [
  q('DELETE FROM tested WHERE build IN (SELECT id FROM builds WHERE author = ?)', user),
];
