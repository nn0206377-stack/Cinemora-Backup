-- "Today Top 10" placement flag: admin-selected titles shown in the
-- Home Top 10 row (max 10 shown in the app). Worker also auto-adds
-- this column at runtime (ensureTop10) if missing.
ALTER TABLE titles ADD COLUMN top10 INTEGER NOT NULL DEFAULT 0;
