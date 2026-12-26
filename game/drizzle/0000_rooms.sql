CREATE TABLE rooms (
  code TEXT PRIMARY KEY,
  generation TEXT NOT NULL,
  revision INTEGER NOT NULL,
  expires INTEGER NOT NULL,
  state TEXT NOT NULL
);
