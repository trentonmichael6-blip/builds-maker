/** Accounts are new for a day and can do less, so tests about other things make everyone older. */
import { BADGES } from '../src/badge-list.js';

export const grown = (db) =>
  db
    .prepare(
      `CREATE TRIGGER grown AFTER INSERT ON users BEGIN
         UPDATE users SET created = created - 864000000 WHERE id = NEW.id; END`,
    )
    .run();

/** No badges by themselves, so their notifications don't get in the way. */
export async function noBadges(run) {
  await run('DELETE FROM badges');
  await run('DELETE FROM badge_state');
  await run(
    'INSERT INTO badge_state (user, taken) SELECT id, ? FROM users',
    BADGES.map((b) => b.id).join(),
  );
}
