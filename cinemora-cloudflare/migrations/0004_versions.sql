-- Multi-language versions: same title/episode, many dubbed/subbed videos.
CREATE TABLE IF NOT EXISTS versions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title_id INTEGER NOT NULL REFERENCES titles(id) ON DELETE CASCADE,
  episode_id INTEGER REFERENCES episodes(id) ON DELETE CASCADE,
  language TEXT NOT NULL DEFAULT 'Original',
  video_key TEXT,
  video_url TEXT,
  sort INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_versions_title ON versions(title_id, episode_id, sort);
