-- CINEMORA backend schema (D1)
CREATE TABLE IF NOT EXISTS titles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Movies',        -- Anime | Movies | Drama
  year INTEGER,
  genre TEXT,
  rating REAL,
  description TEXT,
  poster_key TEXT,                                 -- R2 key, served at /media/<key>
  banner_key TEXT,
  video_key TEXT,                                  -- Movies: the single video (R2 key)
  video_url TEXT,                                  -- Movies: external link alternative
  published INTEGER NOT NULL DEFAULT 1,
  featured INTEGER NOT NULL DEFAULT 0,
  trending INTEGER NOT NULL DEFAULT 0,
  new_episodes INTEGER NOT NULL DEFAULT 0,
  hot INTEGER NOT NULL DEFAULT 0,
  downloads INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS episodes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title_id INTEGER NOT NULL REFERENCES titles(id) ON DELETE CASCADE,
  number INTEGER NOT NULL,
  title TEXT,
  video_key TEXT,                                  -- R2 key
  video_url TEXT                                   -- external link alternative
);
CREATE INDEX IF NOT EXISTS idx_episodes_title ON episodes(title_id, number);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT
);
INSERT OR IGNORE INTO settings(key, value) VALUES ('appName', 'CINEMORA');
INSERT OR IGNORE INTO settings(key, value) VALUES ('logoKey', '');
INSERT OR IGNORE INTO settings(key, value) VALUES ('update', '{"active":false,"version":"","whatsNew":"","downloadLink":"","posterKey":""}');
