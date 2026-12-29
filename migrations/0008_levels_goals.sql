-- The level a battle is fought at.
ALTER TABLE runs ADD COLUMN level INTEGER NOT NULL DEFAULT 1;

-- Running totals of what the server has seen a player do, the week their missions belong to,
-- the stickers they have been given, and the upgrades they have put their stars into. All JSON.
ALTER TABLE profiles ADD COLUMN tally TEXT NOT NULL DEFAULT '{}';
ALTER TABLE profiles ADD COLUMN week TEXT NOT NULL DEFAULT 'null';
ALTER TABLE profiles ADD COLUMN stickers TEXT NOT NULL DEFAULT '{}';
ALTER TABLE profiles ADD COLUMN workshop TEXT NOT NULL DEFAULT '{}';

-- What earlier battles left behind counts too: the best of each week and day, and the days played.
UPDATE profiles SET tally = (SELECT json_object('waves', SUM(wave), 'daily', SUM(board = 'daily')) FROM scores WHERE scores.user_id = profiles.user_id)
WHERE EXISTS (SELECT 1 FROM scores WHERE scores.user_id = profiles.user_id);
