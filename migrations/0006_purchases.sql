-- One row for every box paid for with money. `items` is what the box held, and `granted` is what this
-- player did not have yet, so that a refund takes back only that. The payment stays on record when the
-- account is deleted. The older `orders` table only ever held test purchases, and is no longer used.
CREATE TABLE purchases (
  id TEXT PRIMARY KEY, -- Stripe's id for the checkout
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  box TEXT NOT NULL,
  items TEXT NOT NULL,
  granted TEXT NOT NULL,
  amount INTEGER NOT NULL,
  currency TEXT NOT NULL,
  payment_intent TEXT,
  paid_at INTEGER NOT NULL,
  refunded_at INTEGER
);
CREATE INDEX purchases_user ON purchases(user_id);
CREATE INDEX purchases_payment ON purchases(payment_intent);
