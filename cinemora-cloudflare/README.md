# CINEMORA backend

Live at **https://cinemora-server.talkspace-nishat.workers.dev**
(Cloudflare account nishatzbusiness@gmail.com — Worker `cinemora-server`,
D1 `cinemora-db`, R2 bucket `cinemora-videos`. GoFind resources untouched.)

Nishat uploads video files of **any size** from the admin panel; users stream
them smoothly with seeking (HTTP Range). No file-size limit in the panel —
uploads go in 32 MB chunks straight into R2.

## Auth

Every `/api/admin/*` call needs header `X-Admin-Key: <key>`.
The key lives only as the Worker secret `ADMIN_KEY` and in `ADMIN-KEY.txt`
in this folder (Nishat's panel only — never ship it in the user app).
Public endpoints need no key. CORS is open (`*`).

## Upload flow (admin panel)

Any-size file (video, or a big image):

1. `POST /api/admin/upload/init` `{filename, contentType, folder}` →
   `{key, uploadId, partSize}` (`folder`: `videos`, `posters`, `banners`, …)
2. Slice the file into `partSize` (32 MB) chunks. For each chunk `n` (from 1):
   `PUT /api/admin/upload/part?key=…&uploadId=…&partNumber=n` with the raw
   chunk as body → `{partNumber, etag}`. Show progress per chunk.
3. `POST /api/admin/upload/complete` `{key, uploadId, parts:[{partNumber,etag},…]}`
   → `{key, url, size}`. Save the `key` on the title/episode.
4. On cancel: `POST /api/admin/upload/abort` `{key, uploadId}`.

Small file in one request (poster/banner/logo):
`PUT /api/admin/upload?filename=poster.png&folder=posters` with raw body and
the file's `Content-Type` → `{key, url, size}`.

Delete a stored file: `DELETE /api/admin/media?key=…`

## Admin API (panel)

- `GET    /api/admin/content` — all titles incl. drafts, with episodes
- `POST   /api/admin/content` — create title
- `PUT    /api/admin/content/:id` — replace title + its episode list
- `DELETE /api/admin/content/:id`
- `PUT    /api/admin/settings` `{appName, logoKey, monetagDirectLink}`
- `POST   /api/admin/update` `{active, version, whatsNew, downloadLink, posterKey}`
  — publish/unpublish the forced update warning

Title body: `{title, category: "Anime"|"Movies"|"Drama", year, genre, rating,
description, posterKey, bannerKey, videoKey, videoUrl, published, featured,
trending, newEpisodes, hot, top10, episodes: [{season, number, title, videoKey, videoUrl}]}`
Movies use `videoKey`/`videoUrl` and no episodes; Anime/Drama use `episodes`.
`videoUrl` is the external-link alternative when there is no uploaded file.

**Seasons** (2026-12-13, migration `0002_seasons.sql`): every episode has a
`season` number (integer ≥ 1, default 1 — old clients that omit it keep
working, their episodes land in Season 1). Episode `number` is per-season
(S1 E1, S2 E1). Responses return `episodes` as a flat list sorted by
(season, number), each with its `season`, plus `seasons: [1, 2, …]` — only
seasons that actually have episodes, so users see exactly as many seasons as
Nishat uploaded. Movies return `seasons: []`.

## Public API (user app)

- `GET  /api/content` — published titles with episodes + placement flags
  (`featured`, `trending`, `newEpisodes`, `hot`, `top10`), poster/banner/video URLs
- `GET  /api/content/:id`
- `GET  /api/settings` — `{appName, logoUrl, monetagDirectLink, update:{active, version, whatsNew,
  downloadLink, posterUrl}}`. On app open: if `update.active` and the app
  version differs, show the forced update warning first.
- `POST /api/content/:id/download` — increment downloads count (public, so the
  user app can call it when a download starts)
- `GET  /media/<key>` — stream/download a file; supports `Range` (206),
  `HEAD`, correct content-type, long cache. Video players seek with this.

## Costs (Cloudflare R2)

First 10 GB storage free, then $0.015 per GB-month. **No egress/download
fees** — users streaming costs nothing extra. Workers/D1 free tiers cover
this scale. A card is already on the account; nothing bills inside free tiers.

## Redeploy

```
python3 ~/workspace/gofind-cloudflare/bin/run-wrangler.py ~/workspace/cinemora-cloudflare deploy
```
Schema: `migrations/0001_init.sql` + `0002_seasons.sql` (both applied to remote D1).
Rotate the admin key: generate a new one, update `ADMIN-KEY.txt`, then
`wrangler secret put ADMIN_KEY` via the same wrapper.

## Verified 2026-12-12

Multipart upload of a 9 MiB test video in 2 chunks → complete (size exact);
Range GET `bytes=1000000-1000999` → 206 with correct bytes and
`Content-Range`; suffix range → 206 correct; full GET byte-identical
(SHA-256 match); poster single-upload; create title with episode + flags →
public list shows it; download increment; update publish/unpublish reflected
in public settings; unauthorized admin call → 401; test data deleted after.

## Verified 2026-12-13 (seasons)

Created a published Drama test title with S1 E1, S1 E2, S2 E1 plus one legacy
episode with no `season` field → stored as S1 E3 (backward compatible);
response `seasons: [1, 2]`, episodes sorted (1,1) (1,2) (1,3) (2,1); public
`GET /api/content/:id` identical. PUT appending S3 E1 → `seasons: [1, 2, 3]`
and `updated_at` refreshed (notification behaviour intact). Settings/update
endpoint untouched (appName CINEMORA, update inactive). Test title deleted;
public and admin lists back to 0 titles.

## User counting (2026-12-13, migration 0003_devices.sql)
- `POST /api/ping` `{deviceId, version}` — public, anonymous install ping.
  Device ID is a random ID generated on-device; one row per install,
  `first_seen`/`last_seen`/`opens` tracked. No personal data.
- `GET /api/admin/stats` — `{totalViews, totalUsers, activeToday, newToday, active7d}`
- `POST /api/content/:id/view` `{deviceId, season, episode}` — view count on
  playback start; deduped per device/title/episode/day (Asia/Dhaka).
  Titles and episodes carry `views` in content responses.
  ("today" = Asia/Dhaka). Shown on the admin panel dashboard.
  Count starts from the v1.1.1 client; earlier installs count only when
  they open the updated app.

## Credit reset (2026-12-13)
- `GET /api/settings` includes `creditEpoch` (ms timestamp, 0 = never reset).
- Reset everyone: `PUT /api/admin/settings` `{"creditEpoch":"now"}` (or a number
  for an explicit epoch). Clients whose stored pass epoch is older invalidate
  the pass on next settings load and must earn credit again; new claims stamp
  the current epoch. Admin panel dashboard has a "Reset all users' credit"
  button (artifact + PC installer v1.3.0).
- First reset performed 2026-12-13 11:38 Dhaka (epoch 1797140286208).

## Multi-language versions (2026-12-13, migration 0004_versions.sql)
- `versions` table: same title (Movies) or same episode (Anime/Drama) can
  carry many language videos. Worker auto-creates the table if missing.
- Title body gains `versions: [{language, videoKey, videoUrl}]`; episodes
  gain the same per episode. Responses return `versions` + `languages`
  on title and each episode; `videoUrl`/`videoKey` = first version
  (old clients unchanged). No versions sent = synthesized "Original"
  from the single video (backward compatible).
- Old panels that save without `versions` preserve existing versions
  (title-level and per season/episode), so they cannot wipe languages.
- Admin language options (Nishat): Bangla Dub, Hindi Dub, English only
  for now. Verified 2026-12-13: draft movie Bangla+Hindi, old-style PUT
  preserved both, anime episode versions; test titles deleted.

## Today Top 10 (2026-12-13, migration 0007_top10.sql)
- `titles.top10` INTEGER default 0; worker auto-adds the column at runtime
  (`ensureTop10`). API returns boolean `top10`; save body accepts `top10`
  (omitted on update = preserved, so older panels cannot clear it).
  App Home shows a "Today Top 10" ranked row with only `top10` titles
  (max 10), hidden when none are selected.

## Metadata autofill (2026-12-13)
- `GET /api/admin/metadata/search?q=&category=Anime|Movies|Drama` — legal
  metadata only (poster/banner/year/genre/rating/description), never video.
  Sources: TMDB (only if Nishat saved his free key via panel Settings ->
  `PUT /api/admin/settings {tmdbApiKey}`, stored server-side, never returned;
  `GET /api/settings` exposes only `tmdbKeySet`), Kitsu + Jikan/MyAnimeList
  (anime, no key), TVMaze (TV/drama, no key).
- `POST /api/admin/metadata/import-image {url, folder}` — copies a chosen
  poster/banner into R2 (allowlisted image hosts only) so nothing hotlinks.
- Panel UI: browser artifact + PC panel v1.5.9 "AUTO FILL" search above
  TITLE; one tap fills fields + poster/banner; Nishat only uploads video.
