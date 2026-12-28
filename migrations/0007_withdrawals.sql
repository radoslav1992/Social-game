-- What a player has fought a battle with, out of what this box gave them. That part stays theirs when they
-- withdraw from the purchase. Lists by kind, like `items` and `granted`.
ALTER TABLE purchases ADD COLUMN used TEXT NOT NULL DEFAULT '{"heroes":[],"towers":[],"skins":[]}';
-- Purchases a player withdrew from, at most once each. The row is written together with the change to what they
-- own. What still has to be done is empty: `sent` until the money is on its way back, `mailed_at` until the
-- confirmation has gone out. Both amounts are in cents.
CREATE TABLE withdrawals (
  purchase_id TEXT PRIMARY KEY REFERENCES purchases(id),
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  due INTEGER NOT NULL,
  sent INTEGER,
  created_at INTEGER NOT NULL,
  mailed_at INTEGER
);
