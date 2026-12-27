CREATE TABLE match_reports (
  match_id TEXT PRIMARY KEY,
  updated_ms INTEGER NOT NULL,
  revision INTEGER NOT NULL,
  build TEXT NOT NULL,
  mode TEXT NOT NULL,
  reason TEXT NOT NULL,
  wave INTEGER NOT NULL,
  tick INTEGER NOT NULL,
  players TEXT NOT NULL,
  events TEXT NOT NULL
);
