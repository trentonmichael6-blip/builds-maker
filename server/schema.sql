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
CREATE TABLE IF NOT EXISTS notes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user TEXT NOT NULL,
  kind TEXT NOT NULL,
  ref TEXT NOT NULL,
  actor TEXT,
  build TEXT,
  n INTEGER NOT NULL DEFAULT 1,
  read INTEGER NOT NULL DEFAULT 0,
  created INTEGER NOT NULL,
  UNIQUE (user, kind, ref)
);
CREATE INDEX IF NOT EXISTS notes_build ON notes (build);
CREATE INDEX IF NOT EXISTS notes_actor ON notes (actor);
CREATE INDEX IF NOT EXISTS notes_ref ON notes (ref);
CREATE TABLE IF NOT EXISTS note_state (
  user TEXT PRIMARY KEY,
  unread INTEGER NOT NULL DEFAULT 0,
  seen INTEGER NOT NULL DEFAULT 0,
  off TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS challenges (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  rules TEXT NOT NULL,
  items TEXT NOT NULL,
  twists TEXT NOT NULL,
  starts INTEGER NOT NULL UNIQUE,
  ends INTEGER NOT NULL,
  created INTEGER NOT NULL,
  settled INTEGER NOT NULL DEFAULT 0,
  won INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS challenges_due ON challenges (settled, ends);
CREATE TABLE IF NOT EXISTS challenge_entries (
  challenge TEXT NOT NULL,
  user TEXT NOT NULL,
  build TEXT NOT NULL,
  created INTEGER NOT NULL,
  base_up INTEGER NOT NULL DEFAULT 0,
  base_fun INTEGER NOT NULL DEFAULT 0,
  up INTEGER NOT NULL DEFAULT 0,
  fun INTEGER NOT NULL DEFAULT 0,
  place INTEGER,
  out INTEGER NOT NULL DEFAULT 0,
  why TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (challenge, user)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS challenge_entries_build ON challenge_entries (build);
CREATE INDEX IF NOT EXISTS challenge_entries_user ON challenge_entries (user);
CREATE TABLE IF NOT EXISTS item_facts (
  hash INTEGER PRIMARY KEY,
  facts TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS featured (
  build TEXT PRIMARY KEY,
  created INTEGER NOT NULL
);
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
-- How builds do in real matches (src/results.js). One match counts for one build per person.
CREATE TABLE IF NOT EXISTS players (
  user TEXT PRIMARY KEY,
  ids TEXT NOT NULL,
  checked INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS build_matches (
  user TEXT NOT NULL,
  match TEXT NOT NULL,
  build TEXT NOT NULL,
  version TEXT NOT NULL,
  kind TEXT NOT NULL,
  at INTEGER NOT NULL,
  win INTEGER NOT NULL,
  k INTEGER NOT NULL,
  d INTEGER NOT NULL,
  a INTEGER NOT NULL,
  added INTEGER NOT NULL,
  PRIMARY KEY (user, match)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS build_matches_build ON build_matches (build, at DESC);
CREATE TABLE IF NOT EXISTS build_stats (
  build TEXT PRIMARY KEY,
  matches INTEGER NOT NULL,
  players INTEGER NOT NULL,
  decided INTEGER NOT NULL,
  wins INTEGER NOT NULL,
  runs INTEGER NOT NULL,
  clears INTEGER NOT NULL,
  k INTEGER NOT NULL,
  d INTEGER NOT NULL,
  a INTEGER NOT NULL,
  score REAL NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS build_stats_score ON build_stats (score DESC);
-- The Exotic Wheel (src/wheel.js). One row per list the owner can edit.
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
-- What the owner found when testing a finished challenge's top 5 (src/tested.js)
CREATE TABLE IF NOT EXISTS episodes (
  challenge TEXT PRIMARY KEY,
  video TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  updated INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS tested (
  challenge TEXT NOT NULL,
  build TEXT NOT NULL,
  pick INTEGER NOT NULL DEFAULT 0,
  version TEXT NOT NULL,
  score REAL,
  verdict TEXT NOT NULL DEFAULT '',
  start INTEGER,
  matches INTEGER,
  wins INTEGER,
  k INTEGER,
  d INTEGER,
  a INTEGER,
  updated INTEGER NOT NULL,
  PRIMARY KEY (challenge, build)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS tested_build ON tested (build);
-- Videos, short links and totals (src/traffic.js)
CREATE TABLE IF NOT EXISTS channels (
  user TEXT PRIMARY KEY,
  channel TEXT NOT NULL,
  checked INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS videos (
  owner TEXT NOT NULL,
  id TEXT NOT NULL,
  title TEXT NOT NULL,
  published INTEGER NOT NULL,
  tall INTEGER NOT NULL DEFAULT 0,
  manual INTEGER NOT NULL DEFAULT 0,
  hidden INTEGER NOT NULL DEFAULT 0,
  pinned INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (owner, id)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS page_links (
  user TEXT PRIMARY KEY,
  links TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS links (
  slug TEXT PRIMARY KEY,
  target TEXT NOT NULL,
  video TEXT NOT NULL DEFAULT '',
  label TEXT NOT NULL DEFAULT '',
  created INTEGER NOT NULL
);
-- Totals per day and nothing about who. kind is 'visit' (a short link) or 'youtube' (a click).
CREATE TABLE IF NOT EXISTS counts (
  kind TEXT NOT NULL,
  key TEXT NOT NULL,
  day INTEGER NOT NULL,
  n INTEGER NOT NULL,
  PRIMARY KEY (kind, key, day)
) WITHOUT ROWID;
