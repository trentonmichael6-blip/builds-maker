/**
 * Older versions of a build. The newest one is always in `builds`. What it looked like before that
 * is saved here the moment a new version replaces it.
 *
 * The current version has a row too once a build was edited. It holds the author's note and the
 * date the version began, with an empty body, since the gear is in `builds`.
 *
 * Going back to a version name that was used before keeps the old copy under "name<tab>date".
 * Tabs can't be in a version name, so the two never mix.
 */
const MAX = 30;
const NOTE = 300;

/** Only what is needed to show what changed. */
const look = (row) => {
  const { loadout, wishlist, details, wishlistDetails } = JSON.parse(row.body);
  return JSON.stringify({
    title: row.title,
    mode: row.mode,
    classType: row.class,
    loadout,
    wishlist,
    details,
    wishlistDetails,
  });
};

/** GET: the list, newest first. DELETE with a version: the author takes an old one out. */
export async function versions({ q, me, need, fail }, build, version, method) {
  if (method === 'DELETE') {
    need();
  }
  const row = await q(
    'SELECT author, version, updated, hidden FROM builds WHERE id = ?',
    build,
  ).first();
  if (!row || (row.hidden && row.author !== me?.id && !me?.admin)) {
    fail(404, "That build isn't here anymore.");
  }

  if (method === 'DELETE' && version) {
    if (row.author !== me.id) {
      fail(403, 'Only the author can remove a version.');
    }
    if (version === row.version) {
      fail(400, "That's the version people see now, so it can't be removed.");
    }
    const { meta } = await q(
      'DELETE FROM build_versions WHERE build = ? AND version = ?',
      build,
      version,
    ).run();
    return meta.changes ? { ok: true } : fail(404, "That version isn't saved.");
  }

  if (method === 'GET' && !version) {
    const { results } = await q(
      'SELECT version, body, note, created FROM build_versions WHERE build = ? ORDER BY created DESC',
      build,
    ).all();
    const now = results.find((r) => r.version === row.version);
    return {
      versions: [
        {
          id: row.version,
          version: row.version,
          note: now?.note ?? '',
          created: now?.created ?? row.updated,
        },
        ...results
          .filter((r) => r !== now)
          .map((r) => {
            const [name, earlier] = r.version.split('\t');
            return {
              id: r.version,
              version: name,
              note: r.note,
              created: r.created,
              // Text on purpose. The browser reads it, which saves the server the work.
              body: r.body || undefined,
              ...(earlier && { earlier: true }),
            };
          }),
      ],
    };
  }
  return fail(404, 'Nothing here.');
}

/** Statements to run with an edit. `row` is the build before it, `next` what parseBuild made of it. */
export function keepVersion({ q, now, text }, row, next, sent) {
  const said = sent.changes !== undefined && sent.changes !== null;
  const note = text(sent.changes, NOTE, 'What changed');
  if (next.version === row.version) {
    return [
      q(
        `INSERT INTO build_versions (build, version, body, note, created) VALUES (?, ?, '', ?, ?)
         ON CONFLICT (build, version) DO ${said ? 'UPDATE SET note = excluded.note' : 'NOTHING'}`,
        row.id,
        row.version,
        note,
        row.updated,
      ),
    ];
  }
  return [
    // Its row may be there already, with the note and when it began
    q(
      `INSERT INTO build_versions (build, version, body, note, created) VALUES (?, ?, ?, '', ?)
       ON CONFLICT (build, version) DO UPDATE SET body = excluded.body`,
      row.id,
      row.version,
      look(row),
      row.updated,
    ),
    q(
      `UPDATE OR REPLACE build_versions SET version = version || char(9) || created
       WHERE build = ? AND version = ? AND body <> ''`,
      row.id,
      next.version,
    ),
    q(
      // Only there already when the same edit was sent twice at once
      `INSERT INTO build_versions (build, version, body, note, created) VALUES (?, ?, '', ?, ?)
       ON CONFLICT (build, version) DO UPDATE SET note = excluded.note`,
      row.id,
      next.version,
      note,
      now,
    ),
    q(
      `DELETE FROM build_versions WHERE build = ?1 AND version <> ?2 AND version NOT IN
         (SELECT version FROM build_versions WHERE build = ?1 AND version <> ?2
          ORDER BY created DESC LIMIT ${MAX - 1})`,
      row.id,
      next.version,
    ),
  ];
}
export const forgetVersions = ({ q }, build) => [
  q('DELETE FROM build_versions WHERE build = ?', build),
];
/** Before their builds are erased. */
export const forgetVersionsPerson = ({ q }, user) => [
  q('DELETE FROM build_versions WHERE build IN (SELECT id FROM builds WHERE author = ?)', user),
];
