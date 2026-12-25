-- Best stars per board, as JSON such as {"garden":3}.
ALTER TABLE profiles ADD COLUMN stars TEXT NOT NULL DEFAULT '{}';
-- The leaderboard only lists players who picked a name for it.
ALTER TABLE profiles ADD COLUMN nickname TEXT;
CREATE UNIQUE INDEX profiles_nickname ON profiles(nickname);

-- Each player's best battle per board and week.
CREATE TABLE scores (
  board TEXT NOT NULL,
  week INTEGER NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  wave INTEGER NOT NULL,
  reached_at INTEGER NOT NULL,
  PRIMARY KEY (board, week, user_id)
);
CREATE INDEX scores_rank ON scores(board, week, wave DESC, reached_at);
CREATE INDEX scores_user ON scores(user_id);
