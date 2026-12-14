-- Real quality versions: each language version carries its resolution.
ALTER TABLE versions ADD COLUMN quality TEXT NOT NULL DEFAULT '1080p';
