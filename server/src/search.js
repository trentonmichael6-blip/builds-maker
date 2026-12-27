/**
 * The names the site's search box looks through. Typos are handled in the browser, so nobody's
 * searches come here.
 */
const BUILDS = 400;
const PEOPLE = 300;
const CLASSES = ['Titan', 'Hunter', 'Warlock', ''];

export async function searchList({ db, q }) {
  const [builds, people] = await db.batch([
    q(
      `SELECT b.id, b.title, b.version, b.mode, b.class, SUBSTR(b.search, 1, 220) AS words, u.name
       FROM builds b JOIN users u ON u.id = b.author
       WHERE b.hidden = 0 AND u.banned = 0 ORDER BY b.hot DESC LIMIT ?`,
      BUILDS,
    ),
    q(
      `SELECT u.id, u.name, COUNT(*) AS builds, EXISTS (SELECT 1 FROM creators WHERE id = u.id) AS creator
       FROM users u JOIN builds b ON b.author = u.id AND b.hidden = 0
       WHERE u.banned = 0 GROUP BY u.id ORDER BY creator DESC, builds DESC LIMIT ?`,
      PEOPLE,
    ),
  ]);
  return {
    builds: builds.results.map((b) => ({
      id: b.id,
      title: b.title,
      version: b.version,
      kind:
        [CLASSES[b.class], b.mode === 'Any' ? '' : b.mode].filter(Boolean).join(' ') || 'Any class',
      by: b.name,
      words: b.words,
    })),
    people: people.results.map((p) => ({ ...p, creator: Boolean(p.creator) })),
  };
}
