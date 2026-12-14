-- CINEMORA seasons: episodes gain a season number (default 1, backward compatible)
ALTER TABLE episodes ADD COLUMN season INTEGER NOT NULL DEFAULT 1;
CREATE INDEX IF NOT EXISTS idx_episodes_title_season ON episodes(title_id, season, number);
