CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  banned INTEGER NOT NULL DEFAULT 0,
  created INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS creators (
  id TEXT PRIMARY KEY,
  created INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  hash TEXT PRIMARY KEY,
  user TEXT NOT NULL,
  expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_user ON sessions (user);
CREATE TABLE IF NOT EXISTS builds (
  id TEXT PRIMARY KEY,
  author TEXT NOT NULL,
  title TEXT NOT NULL,
  mode TEXT NOT NULL,
  class INTEGER NOT NULL,
  tags TEXT NOT NULL,
  version TEXT NOT NULL,
  body TEXT NOT NULL,
  search TEXT NOT NULL,
  created INTEGER NOT NULL,
  updated INTEGER NOT NULL,
  up INTEGER NOT NULL DEFAULT 0,
  down INTEGER NOT NULL DEFAULT 0,
  fun INTEGER NOT NULL DEFAULT 0,
  comments INTEGER NOT NULL DEFAULT 0,
  reports INTEGER NOT NULL DEFAULT 0,
  hidden INTEGER NOT NULL DEFAULT 0,
  hot REAL NOT NULL DEFAULT 0,
  best REAL NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS builds_hot ON builds (hidden, hot DESC);
CREATE INDEX IF NOT EXISTS builds_best ON builds (hidden, best DESC);
CREATE INDEX IF NOT EXISTS builds_fun ON builds (hidden, fun DESC);
CREATE INDEX IF NOT EXISTS builds_new ON builds (hidden, created DESC);
CREATE INDEX IF NOT EXISTS builds_author ON builds (author, created DESC);
CREATE TABLE IF NOT EXISTS votes (
  build TEXT NOT NULL,
  user TEXT NOT NULL,
  v INTEGER NOT NULL DEFAULT 0,
  fun INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (build, user)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS comments (
  id TEXT PRIMARY KEY,
  build TEXT NOT NULL,
  author TEXT NOT NULL,
  parent TEXT,
  text TEXT NOT NULL,
  created INTEGER NOT NULL,
  up INTEGER NOT NULL DEFAULT 0,
  down INTEGER NOT NULL DEFAULT 0,
  reports INTEGER NOT NULL DEFAULT 0,
  hidden INTEGER NOT NULL DEFAULT 0,
  deleted INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS comments_build ON comments (build, created);
CREATE INDEX IF NOT EXISTS comments_author ON comments (author, created);
CREATE TABLE IF NOT EXISTS comment_votes (
  comment TEXT NOT NULL,
  user TEXT NOT NULL,
  v INTEGER NOT NULL,
  PRIMARY KEY (comment, user)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS reports (
  target TEXT NOT NULL,
  user TEXT NOT NULL,
  kind TEXT NOT NULL,
  reason TEXT NOT NULL,
  created INTEGER NOT NULL,
  PRIMARY KEY (target, user)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS profiles (
  id TEXT PRIMARY KEY,
  bio TEXT NOT NULL DEFAULT '',
  youtube TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS follows (
  user TEXT NOT NULL,
  creator TEXT NOT NULL,
  created INTEGER NOT NULL,
  PRIMARY KEY (user, creator)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS follows_creator ON follows (creator);
CREATE TABLE IF NOT EXISTS sync_state (
  user TEXT PRIMARY KEY,
  rev INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS sync (
  user TEXT NOT NULL,
  kind TEXT NOT NULL,
  key TEXT NOT NULL,
  value TEXT NOT NULL,
  rev INTEGER NOT NULL,
  PRIMARY KEY (user, kind, key)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS setups (
  id TEXT PRIMARY KEY,
  author TEXT NOT NULL,
  platform TEXT NOT NULL,
  input TEXT NOT NULL,
  aim TEXT NOT NULL,
  body TEXT NOT NULL,
  search TEXT NOT NULL,
  fps INTEGER NOT NULL DEFAULT 0,
  created INTEGER NOT NULL,
  updated INTEGER NOT NULL,
  helpful INTEGER NOT NULL DEFAULT 0,
  reports INTEGER NOT NULL DEFAULT 0,
  hidden INTEGER NOT NULL DEFAULT 0,
  UNIQUE (author, platform)
);
CREATE INDEX IF NOT EXISTS setups_helpful ON setups (hidden, helpful DESC);
CREATE TABLE IF NOT EXISTS setup_votes (
  setup TEXT NOT NULL,
  user TEXT NOT NULL,
  PRIMARY KEY (setup, user)
) WITHOUT ROWID;
-- Pages search engines can read (src/public). Both tables are copies that can be thrown away.
CREATE TABLE IF NOT EXISTS public_items (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  expires INTEGER NOT NULL
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS public_cache (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  epoch INTEGER NOT NULL DEFAULT 0,
  expires INTEGER NOT NULL DEFAULT 0
);
