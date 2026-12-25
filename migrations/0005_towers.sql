-- Towers can be bought. Everyone keeps the four they have always had.
ALTER TABLE profiles ADD COLUMN towers TEXT NOT NULL DEFAULT '["crossbow","cannon","freeze","tesla"]';
