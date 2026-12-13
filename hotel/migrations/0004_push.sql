-- Web-push subscriptions for the admin PWA (one row per installed device/browser)
CREATE TABLE push_subscriptions (
  endpoint   TEXT PRIMARY KEY,
  p256dh     TEXT,
  auth       TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
