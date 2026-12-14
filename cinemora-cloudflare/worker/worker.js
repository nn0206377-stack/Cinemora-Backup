// CINEMORA backend Worker.
// - Public read API for the user app (content, settings, update state)
// - Admin write API for Nishat's panel (X-Admin-Key header required)
// - Any-size uploads: chunked multipart straight into R2
// - Streaming: GET /media/<key> with HTTP Range (206) for smooth playback/seek

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, HEAD, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, X-Admin-Key, Range",
  "Access-Control-Expose-Headers": "Content-Range, Content-Length, Accept-Ranges",
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", ...CORS },
  });
}
function err(message, status = 400) {
  return json({ error: message }, status);
}

function isAdmin(req, env) {
  const key = req.headers.get("X-Admin-Key") || "";
  const secret = env.ADMIN_KEY || "";
  if (!secret || key.length !== secret.length) return false;
  let diff = 0;
  for (let i = 0; i < key.length; i++) diff |= key.charCodeAt(i) ^ secret.charCodeAt(i);
  return diff === 0;
}

function mediaUrl(origin, key) {
  return key ? `${origin}/media/${key.split("/").map(encodeURIComponent).join("/")}` : null;
}

const VERSIONS_DDL = "CREATE TABLE IF NOT EXISTS versions (id INTEGER PRIMARY KEY AUTOINCREMENT, title_id INTEGER NOT NULL, episode_id INTEGER, language TEXT NOT NULL DEFAULT 'Original', quality TEXT NOT NULL DEFAULT '1080p', video_key TEXT, video_url TEXT, sort INTEGER NOT NULL DEFAULT 0)";
const QUALITIES=["1080p","720p","480p","360p"];
const cleanQuality=q=>QUALITIES.includes(q)?q:"1080p";
let versionsReady=false;
async function ensureVersions(env){
  if(versionsReady) return;
  await env.DB.prepare(VERSIONS_DDL).run();
  const {results}=await env.DB.prepare("PRAGMA table_info(versions)").all();
  if(!results.some(c=>c.name==="quality"))
    await env.DB.prepare("ALTER TABLE versions ADD COLUMN quality TEXT NOT NULL DEFAULT '1080p'").run();
  versionsReady=true;
}
// View counting: titles.views + episodes.views, deduped per device/title/episode/day (Dhaka).
let viewsReady=false;
async function ensureViews(env){
  if(viewsReady) return;
  for(const table of ["titles","episodes"]){
    const {results}=await env.DB.prepare(`PRAGMA table_info(${table})`).all();
    if(!results.some(c=>c.name==="views"))
      await env.DB.prepare(`ALTER TABLE ${table} ADD COLUMN views INTEGER NOT NULL DEFAULT 0`).run();
  }
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS views_log (device_id TEXT NOT NULL, title_id INTEGER NOT NULL, episode_key TEXT NOT NULL DEFAULT '', day TEXT NOT NULL, PRIMARY KEY(device_id,title_id,episode_key,day))").run();
  viewsReady=true;
}
// "Today Top 10" placement flag (migration 0007_top10.sql).
let top10Ready=false;
async function ensureTop10(env){
  if(top10Ready) return;
  const {results}=await env.DB.prepare("PRAGMA table_info(titles)").all();
  if(!results.some(c=>c.name==="top10"))
    await env.DB.prepare("ALTER TABLE titles ADD COLUMN top10 INTEGER NOT NULL DEFAULT 0").run();
  top10Ready=true;
}
let scheduleReady=false;
async function ensureSchedule(env){
  if(scheduleReady) return;
  const {results}=await env.DB.prepare("PRAGMA table_info(titles)").all();
  const cols=new Set(results.map(c=>c.name));
  if(!cols.has("scheduled_at")) await env.DB.prepare("ALTER TABLE titles ADD COLUMN scheduled_at TEXT").run();
  if(!cols.has("schedule_status")) await env.DB.prepare("ALTER TABLE titles ADD COLUMN schedule_status TEXT NOT NULL DEFAULT 'published'").run();
  if(!cols.has("schedule_error")) await env.DB.prepare("ALTER TABLE titles ADD COLUMN schedule_error TEXT").run();
  await env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_titles_schedule ON titles(schedule_status, scheduled_at)").run();
  scheduleReady=true;
}
// Publish all due scheduled titles. Runs from Cron Trigger every minute,
// so it works with admin offline and zero visitors. Also called lazily on
// public content reads as a safety net.
async function publishDue(env){
  await ensureSchedule(env);
  const now=new Date().toISOString();
  const {results:due}=await env.DB.prepare(
    "SELECT id FROM titles WHERE schedule_status='scheduled' AND scheduled_at IS NOT NULL AND scheduled_at<=? ORDER BY scheduled_at LIMIT 100"
  ).bind(now).all();
  let published=0, failed=0;
  for(const row of due){
    try{
      const r=await env.DB.prepare(
        "UPDATE titles SET published=1, schedule_status='published', schedule_error=NULL, updated_at=datetime('now') WHERE id=? AND schedule_status='scheduled'"
      ).bind(row.id).run();
      if(r.meta.changes) published++;
    }catch(e){
      failed++;
      try{ await env.DB.prepare("UPDATE titles SET schedule_status='failed', schedule_error=? WHERE id=?")
        .bind(String(e&&e.message||e).slice(0,500), row.id).run(); }catch{}
    }
  }
  return {due:due.length,published,failed,now};
}
function versionOut(origin,v){ return {id:v.id,language:v.language||"Original",quality:cleanQuality(v.quality),videoUrl:v.video_key?mediaUrl(origin,v.video_key):v.video_url,videoKey:v.video_key}; }
function synthVersions(origin,videoKey,videoUrl,language){
  return (videoKey||videoUrl)?[{id:null,language:language||"Original",quality:"1080p",videoUrl:videoKey?mediaUrl(origin,videoKey):videoUrl,videoKey:videoKey||null}]:[];
}
function titleOut(origin, t, episodes, versions) {
  versions=versions||[];
  const titleVersions=versions.filter(v=>!v.episode_id).map(v=>versionOut(origin,v));
  const effTitleVersions=titleVersions.length?titleVersions:synthVersions(origin,t.video_key,t.video_url,t.language);
  const epVersions={};
  for(const v of versions){ if(v.episode_id) (epVersions[v.episode_id] ||= []).push(versionOut(origin,v)); }
  const allLanguages=[...new Set([...effTitleVersions.map(v=>v.language),
    ...Object.values(epVersions).flat().map(v=>v.language)])];
  return {
    id: t.id,
    title: t.title,
    category: t.category,
    year: t.year,
    genre: t.genre,
    rating: t.rating,
    description: t.description,
    posterUrl: mediaUrl(origin, t.poster_key),
    bannerUrl: mediaUrl(origin, t.banner_key),
    posterKey: t.poster_key,
    bannerKey: t.banner_key,
    videoUrl: effTitleVersions.length?effTitleVersions[0].videoUrl:(t.video_key ? mediaUrl(origin, t.video_key) : t.video_url),
    videoKey: effTitleVersions.length?effTitleVersions[0].videoKey:t.video_key,
    language: effTitleVersions.length?effTitleVersions[0].language:"Original",
    versions: effTitleVersions,
    languages: allLanguages,
    published: !!t.published,
    scheduledAt: t.scheduled_at || null,
    scheduleStatus: t.schedule_status || (t.published ? 'published' : 'pending'),
    scheduleError: t.schedule_error || null,
    featured: !!t.featured,
    trending: !!t.trending,
    newEpisodes: !!t.new_episodes,
    hot: !!t.hot,
    top10: !!t.top10,
    downloads: t.downloads,
    views: t.views || 0,
    episodes: (episodes || []).map((e) => {
      const ev=(epVersions[e.id]&&epVersions[e.id].length)?epVersions[e.id]:synthVersions(origin,e.video_key,e.video_url,e.language);
      return {
      id: e.id,
      season: e.season ?? 1,
      number: e.number,
      title: e.title,
      videoUrl: ev.length?ev[0].videoUrl:(e.video_key ? mediaUrl(origin, e.video_key) : e.video_url),
      videoKey: ev.length?ev[0].videoKey:e.video_key,
      language: ev.length?ev[0].language:"Original",
      versions: ev,
      languages: [...new Set(ev.map(v=>v.language))],
      views: e.views || 0,
      };
    }),
    // Sorted list of season numbers that actually have episodes (e.g. [1,2,3]).
    // Users only ever see seasons Nishat has uploaded. Movies: [].
    seasons: [...new Set((episodes || []).map((e) => e.season ?? 1))].sort((a, b) => a - b),
    createdAt: t.created_at,
    updatedAt: t.updated_at,
  };
}

async function getTitles(env, origin, { publishedOnly, id } = {}) {
  await ensureViews(env);
  await ensureTop10(env);
  await ensureSchedule(env);
  let sql = "SELECT * FROM titles";
  const conds = [];
  const binds = [];
  if (publishedOnly) conds.push("published = 1 AND (schedule_status IS NULL OR schedule_status = 'published')");
  if (id) { conds.push("id = ?"); binds.push(id); }
  if (conds.length) sql += " WHERE " + conds.join(" AND ");
  sql += " ORDER BY updated_at DESC, id DESC";
  const { results: titles } = await env.DB.prepare(sql).bind(...binds).all();
  if (!titles.length) return [];
  const ids = titles.map((t) => t.id);
  const { results: eps } = await env.DB
    .prepare(`SELECT * FROM episodes WHERE title_id IN (${ids.map(() => "?").join(",")}) ORDER BY season, number`)
    .bind(...ids).all();
  const byTitle = {};
  for (const e of eps) (byTitle[e.title_id] ||= []).push(e);
  await ensureVersions(env);
  const { results: vers } = await env.DB
    .prepare(`SELECT * FROM versions WHERE title_id IN (${ids.map(() => "?").join(",")}) ORDER BY sort, id`)
    .bind(...ids).all();
  const versByTitle={};
  for(const v of vers) (versByTitle[v.title_id] ||= []).push(v);
  return titles.map((t) => titleOut(origin, t, byTitle[t.id], versByTitle[t.id]));
}

async function saveTitle(env, body, id) {
  await ensureVersions(env);
  await ensureTop10(env);
  await ensureSchedule(env);
  const cleanVersions=(list,fallbackKey,fallbackUrl,fallbackLang)=>{
    let vs=Array.isArray(list)?list.filter(v=>v&&(v.videoKey||v.videoUrl)).map(v=>({
      language:String(v.language||"Original").trim().slice(0,60)||"Original",
      quality:cleanQuality(v.quality),
      videoKey:v.videoKey||null, videoUrl:v.videoKey?null:(v.videoUrl||null)})):[];
    const seenCombo=new Set();
    vs=vs.filter(v=>{const k=v.language+"|"+v.quality; if(seenCombo.has(k)) return false; seenCombo.add(k); return true;});
    if(!vs.length&&(fallbackKey||fallbackUrl))
      vs=[{language:String(fallbackLang||"Original").trim()||"Original",quality:"1080p",videoKey:fallbackKey||null,videoUrl:fallbackKey?null:fallbackUrl}];
    return vs;
  };
  // Preserve existing versions when an old panel saves without them.
  let oldTitleVersions=null; const oldEpVersions={};
  if(id){
    const {results:oldVers}=await env.DB.prepare("SELECT * FROM versions WHERE title_id=? ORDER BY sort,id").bind(id).all();
    if(oldVers.length){
      oldTitleVersions=oldVers.filter(v=>!v.episode_id).map(v=>({language:v.language,quality:v.quality,videoKey:v.video_key,videoUrl:v.video_url}));
      const {results:oldEps}=await env.DB.prepare("SELECT * FROM episodes WHERE title_id=?").bind(id).all();
      const epKey={}; for(const e of oldEps) epKey[e.id]=(e.season??1)+":"+e.number;
      for(const v of oldVers){ if(v.episode_id&&epKey[v.episode_id])
        (oldEpVersions[epKey[v.episode_id]] ||= []).push({language:v.language,quality:v.quality,videoKey:v.video_key,videoUrl:v.video_url}); }
    }
  }
  const titleVersions = body.versions!==undefined
    ? cleanVersions(body.versions,body.videoKey,body.videoUrl,body.language)
    : (oldTitleVersions&&oldTitleVersions.length?cleanVersions(oldTitleVersions):cleanVersions(null,body.videoKey,body.videoUrl,body.language));
  const first=titleVersions[0]||{};
  // Preserve top10 when an older panel saves without the field.
  let oldTop10=0;
  if(id && body.top10===undefined){
    const row=await env.DB.prepare("SELECT top10 FROM titles WHERE id=?").bind(id).first();
    oldTop10=row?row.top10:0;
  }
  // Scheduling: future scheduledAt => hidden + status scheduled (cron publishes).
  let schedAt=null, schedStatus=null;
  if(body.scheduledAt!==undefined){
    if(body.scheduledAt){
      const d=new Date(body.scheduledAt);
      if(isNaN(d)) throw new Error("scheduledAt invalid date/time");
      const max=new Date(Date.now()+31*24*3600*1000);
      if(d>max) throw new Error("scheduledAt max 30 days ahead");
      schedAt=d.toISOString();
      schedStatus = d.getTime()>Date.now() ? 'scheduled' : 'published';
    } else { schedAt=null; schedStatus = body.published===false ? 'pending' : 'published'; }
  } else if(id){
    const row=await env.DB.prepare("SELECT scheduled_at,schedule_status FROM titles WHERE id=?").bind(id).first();
    if(row){ schedAt=row.scheduled_at; schedStatus=row.schedule_status; }
  }
  if(!schedStatus) schedStatus = body.published===false ? 'pending' : 'published';
  const fields = {
    title: body.title,
    category: body.category || "Movies",
    year: body.year ?? null,
    genre: body.genre ?? null,
    rating: body.rating ?? null,
    description: body.description ?? null,
    poster_key: body.posterKey ?? null,
    banner_key: body.bannerKey ?? null,
    video_key: first.videoKey ?? body.videoKey ?? null,
    video_url: first.videoKey?null:(first.videoUrl ?? body.videoUrl ?? null),
    published: schedStatus==='published' ? 1 : 0,
    scheduled_at: schedAt,
    schedule_status: schedStatus,
    schedule_error: null,
    featured: body.featured ? 1 : 0,
    trending: body.trending ? 1 : 0,
    new_episodes: body.newEpisodes ? 1 : 0,
    hot: body.hot ? 1 : 0,
    top10: body.top10===undefined ? (oldTop10?1:0) : (body.top10 ? 1 : 0),
  };
  if (!fields.title) throw new Error("title is required");
  // Duplicate season+episode guard (numbers are exactly as entered,
  // e.g. only S5 E111 is fine, but S5 E111 twice is not).
  {
    const seenEp=new Set();
    for (const e of body.episodes || []) {
      const k=(Math.max(1,parseInt(e.season,10)||1))+":"+(Math.max(1,parseInt(e.number,10)||1));
      if (seenEp.has(k)) throw new Error("Duplicate episode S"+k.replace(":"," E")+" — prottek season+episode ekbar-i thakte parbe.");
      seenEp.add(k);
    }
  }
  let titleId = id;
  if (id) {
    const sets = Object.keys(fields).map((k) => `${k} = ?`).join(", ");
    await env.DB.prepare(`UPDATE titles SET ${sets}, updated_at = datetime('now') WHERE id = ?`)
      .bind(...Object.values(fields), id).run();
    await env.DB.prepare("DELETE FROM versions WHERE title_id = ?").bind(id).run();
    await env.DB.prepare("DELETE FROM episodes WHERE title_id = ?").bind(id).run();
  } else {
    const cols = Object.keys(fields).join(", ");
    const marks = Object.keys(fields).map(() => "?").join(", ");
    const r = await env.DB.prepare(`INSERT INTO titles (${cols}) VALUES (${marks})`)
      .bind(...Object.values(fields)).run();
    titleId = r.meta.last_row_id;
  }
  for(let i=0;i<titleVersions.length;i++){
    const v=titleVersions[i];
    await env.DB.prepare("INSERT INTO versions (title_id,episode_id,language,quality,video_key,video_url,sort) VALUES (?,?,?,?,?,?,?)")
      .bind(titleId,null,v.language,v.quality,v.videoKey,v.videoUrl,i).run();
  }
  for (const e of body.episodes || []) {
    const season = Math.max(1, parseInt(e.season, 10) || 1);
    const number = Math.max(1, parseInt(e.number, 10) || 1);
    const preserved=oldEpVersions[season+":"+number];
    const evs=e.versions!==undefined?cleanVersions(e.versions,e.videoKey,e.videoUrl,e.language)
      :(preserved&&preserved.length?cleanVersions(preserved):cleanVersions(null,e.videoKey,e.videoUrl,e.language));
    const ef=evs[0]||{};
    const r=await env.DB.prepare(
      "INSERT INTO episodes (title_id, season, number, title, video_key, video_url) VALUES (?, ?, ?, ?, ?, ?)"
    ).bind(titleId, season, number, e.title ?? null, ef.videoKey??e.videoKey??null, ef.videoKey?null:(ef.videoUrl??e.videoUrl??null)).run();
    const epId=r.meta.last_row_id;
    for(let i=0;i<evs.length;i++){
      const v=evs[i];
      await env.DB.prepare("INSERT INTO versions (title_id,episode_id,language,quality,video_key,video_url,sort) VALUES (?,?,?,?,?,?,?)")
        .bind(titleId,epId,v.language,v.quality,v.videoKey,v.videoUrl,i).run();
    }
  }
  return titleId;
}

async function getSettings(env, origin) {
  const { results } = await env.DB.prepare("SELECT key, value FROM settings").all();
  const s = Object.fromEntries(results.map((r) => [r.key, r.value]));
  let update = { active: false, version: "", whatsNew: "", downloadLink: "", posterKey: "" };
  try { update = { ...update, ...JSON.parse(s.update || "{}") }; } catch {}
  return {
    appName: s.appName || "CINEMORA",
    logoKey: s.logoKey || "",
    logoUrl: mediaUrl(origin, s.logoKey),
    monetagDirectLink: s.monetagDirectLink || "",
    creditEpoch: Number(s.creditEpoch) || 0,
    // Only whether a TMDB key is saved — the key itself never leaves the server.
    tmdbKeySet: !!(s.tmdbApiKey || env.TMDB_API_KEY),
    update: { ...update, posterUrl: mediaUrl(origin, update.posterKey) },
  };
}

function safeKey(filename, folder) {
  const clean = (filename || "file").replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^-+|-+$/g, "") || "file";
  const stamp = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  return `${folder || "uploads"}/${stamp}-${clean}`;
}

async function serveMedia(req, env, key) {
  const head = await env.BUCKET.head(key);
  if (!head) return err("not found", 404);
  const size = head.size;
  const type = head.httpMetadata?.contentType || "application/octet-stream";
  const base = {
    "Content-Type": type,
    "Accept-Ranges": "bytes",
    "Cache-Control": "public, max-age=31536000, immutable",
    ...CORS,
  };
  if (req.method === "HEAD") {
    return new Response(null, { headers: { ...base, "Content-Length": String(size) } });
  }
  const rangeHeader = req.headers.get("Range");
  const m = rangeHeader && /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim());
  if (m && (m[1] !== "" || m[2] !== "")) {
    let start, end;
    if (m[1] === "") { // suffix range: last N bytes
      const n = parseInt(m[2], 10);
      if (!n) return new Response(null, { status: 416, headers: { ...base, "Content-Range": `bytes */${size}` } });
      start = Math.max(0, size - n);
      end = size - 1;
    } else {
      start = parseInt(m[1], 10);
      end = m[2] === "" ? size - 1 : Math.min(parseInt(m[2], 10), size - 1);
    }
    if (start > end || start >= size) {
      return new Response(null, { status: 416, headers: { ...base, "Content-Range": `bytes */${size}` } });
    }
    const obj = await env.BUCKET.get(key, { range: { offset: start, length: end - start + 1 } });
    if (!obj) return err("not found", 404);
    return new Response(obj.body, {
      status: 206,
      headers: {
        ...base,
        "Content-Range": `bytes ${start}-${end}/${size}`,
        "Content-Length": String(end - start + 1),
      },
    });
  }
  const obj = await env.BUCKET.get(key);
  if (!obj) return err("not found", 404);
  return new Response(obj.body, { headers: { ...base, "Content-Length": String(size) } });
}

/* ---------- metadata autofill (legal sources only, no video) ----------
   Admin panel title search -> poster/banner/year/genre/rating/description.
   Sources: TMDB (only if Nishat saved his free key in panel settings —
   key stays server-side), Jikan/MyAnimeList (anime, no key),
   TVMaze (TV/drama, no key). Video always comes from Nishat's upload. */
const stripHtml = s => String(s || "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
async function metaFetch(url, opts) {
  const r = await fetch(url, { signal: AbortSignal.timeout(9000), ...opts, headers: { "User-Agent": "CINEMORA-Admin/1.0", ...(opts && opts.headers) } });
  if (!r.ok) throw new Error("HTTP " + r.status);
  return r.json();
}
async function tmdbKey(env) {
  if (env.TMDB_API_KEY) return env.TMDB_API_KEY;
  const row = await env.DB.prepare("SELECT value FROM settings WHERE key='tmdbApiKey'").first();
  return (row && row.value) || "";
}
const TMDB_GENRES = {28:"Action",12:"Adventure",16:"Animation",35:"Comedy",80:"Crime",99:"Documentary",18:"Drama",10751:"Family",14:"Fantasy",36:"History",27:"Horror",10402:"Music",9648:"Mystery",10749:"Romance",878:"Sci-Fi",53:"Thriller",10752:"War",37:"Western",10759:"Action & Adventure",10762:"Kids",10763:"News",10764:"Reality",10765:"Sci-Fi & Fantasy",10766:"Soap",10767:"Talk",10768:"War & Politics"};
async function searchTmdb(env, q, category) {
  const key = await tmdbKey(env);
  if (!key) return [];
  const type = category === "Movies" ? "movie" : "tv";
  const data = await metaFetch(`https://api.themoviedb.org/3/search/${type}?api_key=${encodeURIComponent(key)}&query=${encodeURIComponent(q)}&include_adult=false`);
  return (data.results || []).slice(0, 8).map(r => ({
    source: "TMDB",
    title: r.title || r.name || "",
    year: parseInt(String(r.release_date || r.first_air_date || "").slice(0, 4), 10) || null,
    genre: (r.genre_ids || []).map(id => TMDB_GENRES[id]).filter(Boolean).slice(0, 3).join(" · "),
    rating: r.vote_average ? Math.round(r.vote_average * 10) / 10 : null,
    description: r.overview || "",
    posterUrl: r.poster_path ? "https://image.tmdb.org/t/p/w780" + r.poster_path : "",
    bannerUrl: r.backdrop_path ? "https://image.tmdb.org/t/p/w1280" + r.backdrop_path : "",
  })).filter(r => r.title);
}
async function searchJikan(q) {
  const data = await metaFetch(`https://api.jikan.moe/v4/anime?q=${encodeURIComponent(q)}&limit=8&sfw=true&order_by=popularity`);
  return (data.data || []).map(a => ({
    source: "MyAnimeList",
    title: a.title_english || a.title || "",
    year: a.year || (a.aired && a.aired.prop && a.aired.prop.from && a.aired.prop.from.year) || null,
    genre: (a.genres || []).map(g => g.name).slice(0, 3).join(" · "),
    rating: a.score || null,
    description: stripHtml(a.synopsis).replace(/\[Written by MAL Rewrite\]/g, "").trim(),
    posterUrl: (a.images && a.images.jpg && (a.images.jpg.large_image_url || a.images.jpg.image_url)) || "",
    bannerUrl: (a.trailer && a.trailer.images && (a.trailer.images.maximum_image_url || a.trailer.images.large_image_url)) || "",
  })).filter(r => r.title);
}
async function searchKitsu(q) {
  const data = await metaFetch(`https://kitsu.io/api/edge/anime?filter[text]=${encodeURIComponent(q)}&page[limit]=8`);
  return (data.data || []).map(a => {
    const at = a.attributes || {};
    return {
      source: "Kitsu",
      title: (at.titles && (at.titles.en || at.titles.en_jp)) || at.canonicalTitle || "",
      year: parseInt(String(at.startDate || "").slice(0, 4), 10) || null,
      genre: "",
      rating: at.averageRating ? Math.round(parseFloat(at.averageRating)) / 10 : null,
      description: stripHtml(at.synopsis || at.description).replace(/\(Source:[^)]*\)/g, "").trim(),
      posterUrl: (at.posterImage && (at.posterImage.original || at.posterImage.large)) || "",
      bannerUrl: (at.coverImage && (at.coverImage.original || at.coverImage.large)) || "",
    };
  }).filter(r => r.title);
}
async function searchTvMaze(q) {
  const data = await metaFetch(`https://api.tvmaze.com/search/shows?q=${encodeURIComponent(q)}`);
  return (data || []).slice(0, 8).map(({ show: s }) => ({
    source: "TVMaze",
    title: s.name || "",
    year: parseInt(String(s.premiered || "").slice(0, 4), 10) || null,
    genre: (s.genres || []).slice(0, 3).join(" · "),
    rating: (s.rating && s.rating.average) || null,
    description: stripHtml(s.summary),
    posterUrl: (s.image && (s.image.original || s.image.medium)) || "",
    bannerUrl: "",
  })).filter(r => r.title);
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const origin = url.origin;
    const path = url.pathname;
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });

    try {
      // ---- media streaming (public) ----
      if (path.startsWith("/media/") && (req.method === "GET" || req.method === "HEAD")) {
        const key = path.slice("/media/".length).split("/").map(decodeURIComponent).join("/");
        return serveMedia(req, env, key);
      }

      // ---- public API ----
      if (path === "/api/content" && req.method === "GET") {
        await publishDue(env).catch(()=>{});
        return json({ titles: await getTitles(env, origin, { publishedOnly: true }) });
      }
      const contentMatch = /^\/api\/content\/(\d+)$/.exec(path);
      if (contentMatch && req.method === "GET") {
        const [t] = await getTitles(env, origin, { publishedOnly: true, id: +contentMatch[1] });
        return t ? json(t) : err("not found", 404);
      }
      const dlMatch = /^\/api\/content\/(\d+)\/download$/.exec(path);
      if (dlMatch && req.method === "POST") {
        const r = await env.DB.prepare("UPDATE titles SET downloads = downloads + 1 WHERE id = ?")
          .bind(+dlMatch[1]).run();
        if (!r.meta.changes) return err("not found", 404);
        const row = await env.DB.prepare("SELECT downloads FROM titles WHERE id = ?").bind(+dlMatch[1]).first();
        return json({ id: +dlMatch[1], downloads: row.downloads });
      }
      const viewMatch = /^\/api\/content\/(\d+)\/view$/.exec(path);
      if (viewMatch && req.method === "POST") {
        await ensureViews(env);
        const titleId = +viewMatch[1];
        const body = await req.json().catch(() => ({}));
        const deviceId = String(body.deviceId || "");
        const season = Math.max(1, parseInt(body.season, 10) || 1);
        const episode = Math.max(0, parseInt(body.episode, 10) || 0);
        const epKey = episode ? season + ":" + episode : "";
        let counted = true;
        if (/^[A-Za-z0-9-]{8,80}$/.test(deviceId)) {
          const ins = await env.DB.prepare(
            "INSERT OR IGNORE INTO views_log(device_id,title_id,episode_key,day) VALUES(?,?,?,date('now','+6 hours'))"
          ).bind(deviceId, titleId, epKey).run();
          counted = !!ins.meta.changes;
        }
        if (counted) {
          const r = await env.DB.prepare("UPDATE titles SET views = views + 1 WHERE id = ?").bind(titleId).run();
          if (!r.meta.changes) return err("not found", 404);
          if (episode) await env.DB.prepare(
            "UPDATE episodes SET views = views + 1 WHERE title_id = ? AND season = ? AND number = ?"
          ).bind(titleId, season, episode).run();
        }
        const row = await env.DB.prepare("SELECT views FROM titles WHERE id = ?").bind(titleId).first();
        if (!row) return err("not found", 404);
        return json({ id: titleId, views: row.views, counted });
      }
      if (path === "/api/settings" && req.method === "GET") {
        return json(await getSettings(env, origin));
      }
      // Anonymous install ping (user counting for the admin panel):
      // stable random device ID generated on-device, no personal data.
      // Each install counts once; last_seen updates on every open.
      if (path === "/api/ping" && req.method === "POST") {
        const body = await req.json().catch(() => ({}));
        const deviceId = String(body.deviceId || "");
        if (!/^[A-Za-z0-9-]{8,80}$/.test(deviceId)) return err("deviceId required");
        const version = String(body.version || "").slice(0, 20);
        await env.DB.prepare(
          "CREATE TABLE IF NOT EXISTS devices (device_id TEXT PRIMARY KEY, app_version TEXT, opens INTEGER NOT NULL DEFAULT 1, first_seen TEXT NOT NULL DEFAULT (datetime('now')), last_seen TEXT NOT NULL DEFAULT (datetime('now')))"
        ).run();
        await env.DB.prepare(
          "INSERT INTO devices(device_id, app_version) VALUES(?, ?) " +
          "ON CONFLICT(device_id) DO UPDATE SET last_seen = datetime('now'), opens = opens + 1, app_version = excluded.app_version"
        ).bind(deviceId, version).run();
        return json({ ok: true });
      }
      if (path === "/" || path === "/api/health") {
        return json({ ok: true, service: "cinemora-server" });
      }

      // ---- admin API ----
      if (path.startsWith("/api/admin/")) {
        if (!isAdmin(req, env)) return err("unauthorized", 401);

        if (path === "/api/admin/stats" && req.method === "GET") {
          await env.DB.prepare(
            "CREATE TABLE IF NOT EXISTS devices (device_id TEXT PRIMARY KEY, app_version TEXT, opens INTEGER NOT NULL DEFAULT 1, first_seen TEXT NOT NULL DEFAULT (datetime('now')), last_seen TEXT NOT NULL DEFAULT (datetime('now')))"
          ).run();
          // "Today" in Asia/Dhaka (UTC+6), where Nishat and his users are.
          const row = await env.DB.prepare(
            "SELECT COUNT(*) AS total, " +
            "SUM(CASE WHEN date(last_seen, '+6 hours') = date('now', '+6 hours') THEN 1 ELSE 0 END) AS active_today, " +
            "SUM(CASE WHEN date(first_seen, '+6 hours') = date('now', '+6 hours') THEN 1 ELSE 0 END) AS new_today, " +
            "SUM(CASE WHEN last_seen >= datetime('now', '-7 days') THEN 1 ELSE 0 END) AS active_7d " +
            "FROM devices"
          ).first();
          await ensureViews(env);
          const vrow = await env.DB.prepare("SELECT COALESCE(SUM(views),0) AS total_views FROM titles").first();
          return json({
            totalViews: vrow.total_views || 0,
            totalUsers: row.total || 0,
            activeToday: row.active_today || 0,
            newToday: row.new_today || 0,
            active7d: row.active_7d || 0,
          });
        }
        if (path === "/api/admin/content" && req.method === "GET") {
          return json({ titles: await getTitles(env, origin, {}) });
        }
        if (path === "/api/admin/content" && req.method === "POST") {
          const id = await saveTitle(env, await req.json());
          const [t] = await getTitles(env, origin, { id });
          return json(t, 201);
        }
        const adminMatch = /^\/api\/admin\/content\/(\d+)$/.exec(path);
        if (adminMatch && req.method === "PUT") {
          await saveTitle(env, await req.json(), +adminMatch[1]);
          const [t] = await getTitles(env, origin, { id: +adminMatch[1] });
          return t ? json(t) : err("not found", 404);
        }
        if (adminMatch && req.method === "DELETE") {
          await ensureVersions(env);
          await env.DB.prepare("DELETE FROM versions WHERE title_id = ?").bind(+adminMatch[1]).run();
          await ensureViews(env);
          await env.DB.prepare("DELETE FROM views_log WHERE title_id = ?").bind(+adminMatch[1]).run();
          await env.DB.prepare("DELETE FROM episodes WHERE title_id = ?").bind(+adminMatch[1]).run();
          const r = await env.DB.prepare("DELETE FROM titles WHERE id = ?").bind(+adminMatch[1]).run();
          return r.meta.changes ? json({ deleted: true }) : err("not found", 404);
        }
        if (path === "/api/admin/settings" && req.method === "PUT") {
          const body = await req.json();
          if (body.appName !== undefined)
            await env.DB.prepare("INSERT INTO settings(key,value) VALUES('appName',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(body.appName).run();
          if (body.logoKey !== undefined)
            await env.DB.prepare("INSERT INTO settings(key,value) VALUES('logoKey',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(body.logoKey).run();
          if (body.monetagDirectLink !== undefined) {
            const link = String(body.monetagDirectLink || "").trim();
            if (link && !/^https:\/\//i.test(link)) return err("monetagDirectLink must be an https URL");
            await env.DB.prepare("INSERT INTO settings(key,value) VALUES('monetagDirectLink',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(link).run();
          }
          if (body.tmdbApiKey !== undefined) {
            // Nishat's free TMDB key: stored server-side only, never returned.
            const k = String(body.tmdbApiKey || "").trim().slice(0, 200);
            await env.DB.prepare("INSERT INTO settings(key,value) VALUES('tmdbApiKey',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(k).run();
          }
          if (body.creditEpoch !== undefined) {
            // "now"/true = reset all users' credit at this moment; a number sets
            // an explicit epoch (ms). Clients with an older-epoch pass must re-earn.
            const epoch = body.creditEpoch === "now" || body.creditEpoch === true
              ? Date.now()
              : Math.max(0, Math.floor(Number(body.creditEpoch) || 0));
            await env.DB.prepare("INSERT INTO settings(key,value) VALUES('creditEpoch',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(String(epoch)).run();
          }
          return json(await getSettings(env, origin));
        }
        if (path === "/api/admin/update" && req.method === "POST") {
          const body = await req.json();
          const update = {
            active: !!body.active,
            version: body.version || "",
            whatsNew: body.whatsNew || "",
            downloadLink: body.downloadLink || "",
            posterKey: body.posterKey || "",
          };
          await env.DB.prepare("INSERT INTO settings(key,value) VALUES('update',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value")
            .bind(JSON.stringify(update)).run();
          return json(await getSettings(env, origin));
        }

        // ---- movie post scheduler ----
        if (path === "/api/admin/scheduler" && req.method === "GET") {
          await publishDue(env).catch(()=>{});
          const titles = await getTitles(env, origin, {});
          const counts={pending:0,scheduled:0,published:0,failed:0};
          for(const t of titles) counts[t.scheduleStatus]=(counts[t.scheduleStatus]||0)+1;
          const items=titles.slice().sort((a,b)=>String(a.scheduledAt||'9999').localeCompare(String(b.scheduledAt||'9999')));
          return json({ items, counts, serverTime:new Date().toISOString(), timezone:'Asia/Dhaka' });
        }
        if (path === "/api/admin/scheduler/bulk" && req.method === "POST") {
          const body=await req.json();
          const list=Array.isArray(body.items)?body.items:[];
          if(!list.length) return err("items required");
          if(list.length>200) return err("max 200 items per import");
          const created=[], failed=[];
          for(let i=0;i<list.length;i++){
            try{
              const id=await saveTitle(env, list[i]);
              const [t]=await getTitles(env, origin, {id});
              created.push(t);
            }catch(e){ failed.push({index:i,title:list[i]&&list[i].title||null,error:String(e&&e.message||e)}); }
          }
          return json({ created, failed }, failed.length&&!created.length?400:201);
        }
        const schedMatch=/^\/api\/admin\/scheduler\/(\d+)\/(reschedule|publish-now)$/.exec(path);
        if (schedMatch && req.method === "POST") {
          await ensureSchedule(env);
          const tid=+schedMatch[1];
          if(schedMatch[2]==='publish-now'){
            const r=await env.DB.prepare("UPDATE titles SET published=1,schedule_status='published',schedule_error=NULL,scheduled_at=NULL,updated_at=datetime('now') WHERE id=?").bind(tid).run();
            if(!r.meta.changes) return err("not found",404);
          } else {
            const body=await req.json();
            const d=new Date(body.scheduledAt||'');
            if(isNaN(d)) return err("scheduledAt invalid date/time");
            if(d.getTime()>Date.now()+31*24*3600*1000) return err("scheduledAt max 30 days ahead");
            const status=d.getTime()>Date.now()?'scheduled':'published';
            const r=await env.DB.prepare("UPDATE titles SET scheduled_at=?,schedule_status=?,schedule_error=NULL,published=?,updated_at=datetime('now') WHERE id=?")
              .bind(d.toISOString(),status,status==='published'?1:0,tid).run();
            if(!r.meta.changes) return err("not found",404);
          }
          const [t]=await getTitles(env, origin, {id:tid});
          return json(t);
        }
        if (path === "/api/admin/scheduler/run" && req.method === "POST") {
          return json(await publishDue(env));
        }

        // ---- metadata autofill (poster/details only, never video) ----
        if (path === "/api/admin/metadata/search" && req.method === "GET") {
          const q = (url.searchParams.get("q") || "").trim().slice(0, 120);
          const category = url.searchParams.get("category") || "";
          if (!q) return err("q required");
          const jobs = [];
          const labels = [];
          const add = (label, p) => { labels.push(label); jobs.push(p.catch(() => [])); };
          add("TMDB", searchTmdb(env, q, category));
          if (category === "Anime" || !category) add("MyAnimeList", searchJikan(q)); add("Kitsu", searchKitsu(q));
          if (category !== "Anime") add("TVMaze", searchTvMaze(q));
          const settled = await Promise.all(jobs);
          const seen = new Set();
          const results = settled.flat().filter(r => {
            const k = r.title.toLowerCase() + "|" + (r.year || "");
            if (seen.has(k)) return false;
            seen.add(k); return true;
          }).slice(0, 12);
          return json({ results, tmdbKeySet: !!(await tmdbKey(env)) });
        }
        // Copy a chosen poster/banner image into our R2 (no hotlinking).
        if (path === "/api/admin/metadata/import-image" && req.method === "POST") {
          const body = await req.json();
          const imgUrl = String(body.url || "");
          const folder = body.folder === "banners" ? "banners" : "posters";
          let u;
          try { u = new URL(imgUrl); } catch { return err("bad image url"); }
          const allowed = ["image.tmdb.org", "cdn.myanimelist.net", "static.tvmaze.com", "media.kitsu.app"];
          if (u.protocol !== "https:" || !allowed.includes(u.hostname))
            return err("image host not allowed");
          const r = await fetch(imgUrl, { headers: { "User-Agent": "CINEMORA-Admin/1.0" } });
          if (!r.ok) return err("image download failed (" + r.status + ")", 502);
          const type = r.headers.get("Content-Type") || "image/jpeg";
          if (!type.startsWith("image/")) return err("not an image");
          const buf = await r.arrayBuffer();
          if (buf.byteLength > 15 * 1024 * 1024) return err("image too large");
          const ext = type.includes("png") ? "png" : type.includes("webp") ? "webp" : "jpg";
          const key = safeKey("autofill." + ext, folder);
          await env.BUCKET.put(key, buf, { httpMetadata: { contentType: type } });
          return json({ key, url: mediaUrl(origin, key), size: buf.byteLength });
        }

        // ---- uploads ----
        // Small file in one request (images, small videos): raw body.
        if (path === "/api/admin/upload" && req.method === "PUT") {
          const key = safeKey(url.searchParams.get("filename"), url.searchParams.get("folder"));
          const type = req.headers.get("Content-Type") || "application/octet-stream";
          const obj = await env.BUCKET.put(key, req.body, { httpMetadata: { contentType: type } });
          return json({ key, url: mediaUrl(origin, key), size: obj.size });
        }
        // Any-size file: multipart in chunks (panel sends ~32 MB parts).
        if (path === "/api/admin/upload/init" && req.method === "POST") {
          const body = await req.json();
          const key = safeKey(body.filename, body.folder);
          const up = await env.BUCKET.createMultipartUpload(key, {
            httpMetadata: { contentType: body.contentType || "application/octet-stream" },
          });
          return json({ key, uploadId: up.uploadId, partSize: 8 * 1024 * 1024 });
        }
        if (path === "/api/admin/upload/part" && req.method === "PUT") {
          const key = url.searchParams.get("key");
          const uploadId = url.searchParams.get("uploadId");
          const partNumber = parseInt(url.searchParams.get("partNumber"), 10);
          if (!key || !uploadId || !partNumber) return err("key, uploadId, partNumber required");
          const up = env.BUCKET.resumeMultipartUpload(key, uploadId);
          const part = await up.uploadPart(partNumber, req.body);
          return json({ partNumber: part.partNumber, etag: part.etag });
        }
        if (path === "/api/admin/upload/complete" && req.method === "POST") {
          const body = await req.json();
          const up = env.BUCKET.resumeMultipartUpload(body.key, body.uploadId);
          const obj = await up.complete(body.parts);
          return json({ key: body.key, url: mediaUrl(origin, body.key), size: obj.size });
        }
        if (path === "/api/admin/upload/abort" && req.method === "POST") {
          const body = await req.json();
          const up = env.BUCKET.resumeMultipartUpload(body.key, body.uploadId);
          await up.abort();
          return json({ aborted: true });
        }
        if (path === "/api/admin/media" && req.method === "DELETE") {
          const key = url.searchParams.get("key");
          if (!key) return err("key required");
          await env.BUCKET.delete(key);
          return json({ deleted: true });
        }
        return err("not found", 404);
      }

      return err("not found", 404);
    } catch (e) {
      return err(String(e && e.message || e), 500);
    }
  },
  async scheduled(event, env, ctx) {
    ctx.waitUntil(publishDue(env));
  },
};
