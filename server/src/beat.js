/** "Beat my score": a result on a build that others try to beat in real matches. */
export async function beat({ fail }) {
  return fail(404, 'Nothing here.');
}
export const forgetBeat = ({ q }, build) => [
  q('DELETE FROM beat_scores WHERE build = ?', build),
  q('DELETE FROM beat_targets WHERE build = ?', build),
];
/** Before their builds are erased, and when someone is banned. */
export const forgetBeatPerson = ({ q }, user) => [
  q('DELETE FROM beat_scores WHERE user = ?', user),
  q(
    `DELETE FROM beat_scores WHERE build IN (SELECT build FROM beat_targets WHERE user = ?1
       UNION SELECT id FROM builds WHERE author = ?1)`,
    user,
  ),
  q(
    `DELETE FROM beat_targets WHERE user = ?1 OR build IN (SELECT id FROM builds WHERE author = ?1)`,
    user,
  ),
];
