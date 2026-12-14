-- View counting per title/episode, deduped per device/title/episode/day.
ALTER TABLE titles ADD COLUMN views INTEGER NOT NULL DEFAULT 0;
ALTER TABLE episodes ADD COLUMN views INTEGER NOT NULL DEFAULT 0;
CREATE TABLE IF NOT EXISTS views_log (
  device_id TEXT NOT NULL,
  title_id INTEGER NOT NULL,
  episode_key TEXT NOT NULL DEFAULT '',
  day TEXT NOT NULL,
  PRIMARY KEY (device_id, title_id, episode_key, day)
);
