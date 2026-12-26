/** "Make the owner play this": build ideas with votes. */
export async function ideas({ fail }) {
  return fail(404, 'Nothing here.');
}
/** A build was deleted. The idea stays, without the link. */
export const forgetIdeaBuild = ({ q }, build) => [
  q('UPDATE ideas SET build = NULL WHERE build = ?', build),
];
/** Before their builds and account are erased. */
export const forgetIdeas = ({ q }, user) => [
  q(
    `UPDATE ideas SET votes = votes - 1 WHERE id IN (SELECT idea FROM idea_votes WHERE user = ?)`,
    user,
  ),
  q('DELETE FROM idea_votes WHERE user = ?', user),
  q('DELETE FROM idea_votes WHERE idea IN (SELECT id FROM ideas WHERE author = ?)', user),
  q(
    "DELETE FROM reports WHERE kind = 'ideas' AND target IN (SELECT id FROM ideas WHERE author = ?)",
    user,
  ),
  q('DELETE FROM ideas WHERE author = ?', user),
  q('UPDATE ideas SET build = NULL WHERE build IN (SELECT id FROM builds WHERE author = ?)', user),
];
export const banIdeas = ({ q }, user) => [q('UPDATE ideas SET hidden = 1 WHERE author = ?', user)];
