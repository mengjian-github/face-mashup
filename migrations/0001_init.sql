-- Face Mashup: sessions, orders, entitlements, contacts, events.

CREATE TABLE IF NOT EXISTS shipsite_sessions (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  user_sub TEXT,
  user_email TEXT,
  expires_at TEXT,
  created_at TEXT
);

CREATE TABLE IF NOT EXISTS shipsite_orders (
  id TEXT PRIMARY KEY,
  project_id TEXT,
  provider TEXT,
  mode TEXT,
  tier_id TEXT,
  billing_period TEXT,
  amount_cents INTEGER,
  currency TEXT DEFAULT 'usd',
  status TEXT DEFAULT 'pending',
  email TEXT,
  offer_id TEXT,
  session_id TEXT,
  buyer_token TEXT,
  customer_id TEXT,
  subscription_id TEXT,
  granted_at TEXT,
  created_at TEXT,
  updated_at TEXT
);

CREATE TABLE IF NOT EXISTS shipsite_entitlements (
  buyer_key TEXT NOT NULL,
  email TEXT,
  tier TEXT NOT NULL DEFAULT 'free',
  status TEXT NOT NULL DEFAULT 'active',
  period_end TEXT,
  hd_credits INTEGER NOT NULL DEFAULT 0,
  provider TEXT,
  mode TEXT,
  subscription_id TEXT,
  customer_id TEXT,
  created_at TEXT,
  updated_at TEXT,
  PRIMARY KEY (buyer_key)
);

CREATE TABLE IF NOT EXISTS shipsite_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id TEXT,
  name TEXT,
  email TEXT NOT NULL,
  subject TEXT,
  message TEXT NOT NULL,
  path TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS shipsite_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  path TEXT,
  props TEXT,
  sid TEXT,
  site_version_id TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_orders_session ON shipsite_orders(session_id);
CREATE INDEX IF NOT EXISTS idx_entitlements_email ON shipsite_entitlements(email);
CREATE INDEX IF NOT EXISTS idx_events_name ON shipsite_events(name);
