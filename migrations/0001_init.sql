-- One row per game and per logged action.
-- entries.data holds the whole LogEntry as JSON; the other entry columns are
-- copies of fields that queries filter on.
CREATE TABLE games (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL,
  client_id TEXT NOT NULL,
  build TEXT NOT NULL,
  schema INTEGER NOT NULL,
  seed INTEGER NOT NULL,
  started_at TEXT NOT NULL,
  received_at TEXT NOT NULL,
  phase TEXT,
  score INTEGER,
  last_seq INTEGER,
  updated_at TEXT
);
CREATE INDEX games_build ON games(build);
CREATE TABLE entries (
  game_id TEXT NOT NULL REFERENCES games(id),
  seq INTEGER NOT NULL,
  ms INTEGER NOT NULL,
  action TEXT NOT NULL,
  card TEXT,
  data TEXT NOT NULL,
  PRIMARY KEY (game_id, seq)
);
