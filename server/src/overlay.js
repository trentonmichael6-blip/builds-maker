/** The page OBS shows: the build being tested and when the session started. */
export async function overlay({ fail }) {
  return fail(404, 'Nothing here.');
}
export const forgetOverlay = ({ q }, user) => [q('DELETE FROM overlays WHERE user = ?', user)];
