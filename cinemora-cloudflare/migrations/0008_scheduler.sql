ALTER TABLE titles ADD COLUMN scheduled_at TEXT;
ALTER TABLE titles ADD COLUMN schedule_status TEXT NOT NULL DEFAULT 'published';
ALTER TABLE titles ADD COLUMN schedule_error TEXT;
CREATE INDEX IF NOT EXISTS idx_titles_schedule ON titles(schedule_status, scheduled_at);
