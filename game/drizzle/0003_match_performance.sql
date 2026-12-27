CREATE TABLE match_performance (
  id INTEGER PRIMARY KEY,
  match_id TEXT NOT NULL,
  serial INTEGER NOT NULL,
  player INTEGER NOT NULL,
  bucket INTEGER NOT NULL,
  updated_ms INTEGER NOT NULL,
  build TEXT NOT NULL,
  wave INTEGER NOT NULL,
  cycle INTEGER NOT NULL,
  tick INTEGER NOT NULL,
  players INTEGER NOT NULL,
  zombies INTEGER NOT NULL,
  metrics TEXT NOT NULL,
  UNIQUE(match_id,serial,bucket)
);
CREATE INDEX performance_time ON match_performance(updated_ms);
