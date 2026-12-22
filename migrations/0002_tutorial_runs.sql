-- One row per trip through the tutorial, replaced as the run gets further.
-- data holds the whole TutorialRun as JSON; the other columns are copies of fields that queries filter on.
-- steps is how many steps the tutorial had and reached how many of them were shown.
-- outcome stays NULL for a run the player left in the middle.
CREATE TABLE tutorial_runs (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL,
  client_id TEXT NOT NULL,
  build TEXT NOT NULL,
  schema INTEGER NOT NULL,
  opened_by TEXT NOT NULL,
  started_at TEXT NOT NULL,
  steps INTEGER NOT NULL,
  reached INTEGER NOT NULL,
  outcome TEXT,
  data TEXT NOT NULL,
  received_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX tutorial_runs_build ON tutorial_runs(build);
