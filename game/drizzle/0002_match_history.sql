CREATE TABLE match_history (
  match_id TEXT PRIMARY KEY REFERENCES match_reports(match_id) ON DELETE CASCADE,
  earlier_1 TEXT NOT NULL,
  earlier_2 TEXT NOT NULL,
  earlier_3 TEXT NOT NULL,
  earlier_4 TEXT NOT NULL,
  earlier_5 TEXT NOT NULL
);
