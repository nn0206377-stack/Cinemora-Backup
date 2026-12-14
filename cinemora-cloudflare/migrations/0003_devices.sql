-- Anonymous device counting for the admin panel "Total Users" stat.
-- One row per install: random device ID generated on-device, no personal data.
CREATE TABLE IF NOT EXISTS devices (
  device_id TEXT PRIMARY KEY,
  app_version TEXT,
  opens INTEGER NOT NULL DEFAULT 1,
  first_seen TEXT NOT NULL DEFAULT (datetime('now')),
  last_seen TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_devices_last_seen ON devices(last_seen);
