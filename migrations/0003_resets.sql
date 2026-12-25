-- One live password reset per player. Like sessions, only a hash of the emailed token is kept.
CREATE TABLE resets (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  created_at INTEGER NOT NULL
);
