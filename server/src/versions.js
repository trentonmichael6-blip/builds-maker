/** Older versions of a build. */
export async function versions({ fail }) {
  return fail(404, 'Nothing here.');
}
/** Statements to run with an edit. `row` is the build before it, `next` what parseBuild made of it. */
export const keepVersion = (_ctx, _row, _next, _sent) => [];
export const forgetVersions = ({ q }, build) => [
  q('DELETE FROM build_versions WHERE build = ?', build),
];
/** Before their builds are erased. */
export const forgetVersionsPerson = ({ q }, user) => [
  q('DELETE FROM build_versions WHERE build IN (SELECT id FROM builds WHERE author = ?)', user),
];
