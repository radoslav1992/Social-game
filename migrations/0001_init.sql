-- Guests are users without an email. Registering fills in the same row.
CREATE TABLE users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT UNIQUE,
  pass_salt TEXT,
  pass_hash TEXT,
  created_at INTEGER NOT NULL
);

-- Only a hash of each token is kept, so a leaked table cannot be used to sign in.
CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);
CREATE INDEX sessions_user ON sessions(user_id);

CREATE TABLE profiles (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  diamonds INTEGER NOT NULL CHECK (diamonds >= 0),
  highest_wave INTEGER NOT NULL,
  endless_unlocked INTEGER NOT NULL,
  heroes TEXT NOT NULL,
  hero TEXT NOT NULL,
  skins TEXT NOT NULL,
  skin TEXT NOT NULL,
  meteor INTEGER NOT NULL CHECK (meteor >= 0),
  freeze INTEGER NOT NULL CHECK (freeze >= 0)
);

-- One live battle per player. Starting another replaces it.
CREATE TABLE runs (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  started_at INTEGER NOT NULL,
  cleared INTEGER NOT NULL DEFAULT 0,
  bosses INTEGER NOT NULL DEFAULT 0,
  earned INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE orders (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  pack_id TEXT NOT NULL,
  diamonds INTEGER NOT NULL,
  provider TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'paid')),
  created_at INTEGER NOT NULL
);
CREATE INDEX orders_user ON orders(user_id);
