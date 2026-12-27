/** Accounts are new for a day and can do less, so tests about other things make everyone older. */
export const grown = (db) =>
  db
    .prepare(
      `CREATE TRIGGER grown AFTER INSERT ON users BEGIN
         UPDATE users SET created = created - 864000000 WHERE id = NEW.id; END`,
    )
    .run();
