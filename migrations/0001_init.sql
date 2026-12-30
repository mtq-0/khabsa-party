-- KHABSA 2.0 schema (Cloudflare D1 / SQLite)
CREATE TABLE users (
  id TEXT PRIMARY KEY,
  username TEXT UNIQUE,
  pass TEXT,
  name TEXT NOT NULL,
  avatar TEXT NOT NULL DEFAULT '{}',
  title TEXT,
  xp INTEGER NOT NULL DEFAULT 0,
  guest INTEGER NOT NULL DEFAULT 1,
  friend_code TEXT NOT NULL UNIQUE,
  room TEXT,
  created_at INTEGER NOT NULL,
  last_seen INTEGER NOT NULL
);
CREATE INDEX users_xp ON users (xp DESC) WHERE guest = 0;

CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX sessions_user ON sessions (user_id);

CREATE TABLE stats (
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  key TEXT NOT NULL,
  value INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, key)
);

CREATE TABLE achievements (
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  at INTEGER NOT NULL,
  PRIMARY KEY (user_id, id)
);

CREATE TABLE matches (
  id TEXT PRIMARY KEY,
  game TEXT NOT NULL,
  room TEXT NOT NULL,
  started_at INTEGER NOT NULL,
  ended_at INTEGER NOT NULL,
  players INTEGER NOT NULL
);

CREATE TABLE match_players (
  match_id TEXT NOT NULL REFERENCES matches (id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  place INTEGER NOT NULL,
  score INTEGER NOT NULL,
  xp INTEGER NOT NULL,
  won INTEGER NOT NULL,
  PRIMARY KEY (match_id, user_id)
);
CREATE INDEX match_players_user ON match_players (user_id, match_id);

CREATE TABLE mates (
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  mate_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  games INTEGER NOT NULL DEFAULT 1,
  last_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, mate_id)
);

-- one row per unordered pair: a < b
CREATE TABLE friends (
  a TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  b TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  status TEXT NOT NULL CHECK (status IN ('pending', 'accepted')),
  requester TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (a, b),
  CHECK (a < b)
);
CREATE INDEX friends_b ON friends (b);

CREATE TABLE reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  reporter TEXT NOT NULL,
  target TEXT,
  room TEXT,
  reason TEXT NOT NULL,
  context TEXT,
  created_at INTEGER NOT NULL
);
