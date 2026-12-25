-- Boards pay different rewards, so a battle has to say which one it is on.
ALTER TABLE runs ADD COLUMN board TEXT NOT NULL DEFAULT 'garden';
