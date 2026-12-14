// Headless smoke test of the same API paths the desktop panel uses.
// Creates a DRAFT test title, reads it back, deletes it. Leaves no test data.
const fs = require('fs');
const os = require('os');
const path = require('path');

const API = 'https://cinemora-server.talkspace-nishat.workers.dev';
const lines = fs.readFileSync(path.join(os.homedir(), 'workspace', 'cinemora-cloudflare', 'ADMIN-KEY.txt'), 'utf8').split(/\r?\n/);
const KEY = lines.map(l => l.trim()).filter(l => l && !/\s/.test(l)).pop();

async function call(method, p, json, raw, contentType) {
  const headers = { 'X-Admin-Key': KEY, 'User-Agent': 'CINEMORA-Admin-Desktop-Smoke' };
  let body;
  if (json !== undefined) { headers['Content-Type'] = 'application/json'; body = JSON.stringify(json); }
  else if (raw !== undefined) { if (contentType) headers['Content-Type'] = contentType; body = raw; }
  const res = await fetch(API + p, { method, headers, body });
  const text = await res.text();
  let data = null; try { data = text ? JSON.parse(text) : null; } catch { data = { raw: text }; }
  return { status: res.status, ok: res.ok, data };
}
const assert = (cond, msg) => { if (!cond) throw new Error('ASSERT: ' + msg); console.log('ok -', msg); };

(async () => {
  let r = await call('GET', '/api/admin/content');
  assert(r.ok && Array.isArray(r.data.titles), 'list content (' + r.data.titles.length + ' titles)');
  r = await call('GET', '/api/settings');
  assert(r.ok && r.data.appName, 'settings readable, appName=' + r.data.appName);

  // chunked upload path with a small fake video (2 parts forced via tiny slices is
  // not allowed by R2 min part size, so single part here; multi-part was verified
  // by the backend build). Exercises init -> part -> complete exactly like the app.
  const fake = Buffer.alloc(6 * 1024 * 1024, 7);
  r = await call('POST', '/api/admin/upload/init', { filename: 'smoke-test.mp4', contentType: 'video/mp4', folder: 'videos' });
  assert(r.ok && r.data.uploadId && r.data.key, 'upload init, partSize=' + r.data.partSize);
  const { key, uploadId } = r.data;
  r = await call('PUT', `/api/admin/upload/part?key=${encodeURIComponent(key)}&uploadId=${encodeURIComponent(uploadId)}&partNumber=1`, undefined, fake, 'application/octet-stream');
  assert(r.ok && r.data.etag, 'upload part 1 (6 MiB)');
  const etag = r.data.etag;
  r = await call('POST', '/api/admin/upload/complete', { key, uploadId, parts: [{ partNumber: 1, etag }] });
  assert(r.ok && r.data.key === key, 'upload complete, size=' + r.data.size);

  r = await call('POST', '/api/admin/content', {
    title: '__SMOKE TEST DELETE ME__', category: 'Anime', year: 2026, genre: 'Test',
    rating: 1, description: 'desktop panel smoke test', posterKey: '', bannerKey: '',
    videoKey: '', videoUrl: '', published: false, featured: true, trending: true,
    newEpisodes: true, hot: true,
    episodes: [{ number: 1, title: 'Ep 1', videoKey: key, videoUrl: '' }]
  });
  assert(r.ok, 'create draft test title, status=' + r.status);
  const id = r.data.id ?? r.data.title?.id;
  r = await call('GET', '/api/admin/content');
  const found = r.data.titles.find(t => t.title === '__SMOKE TEST DELETE ME__');
  assert(found && found.episodes.length === 1 && found.featured && found.hot,
    'test title read back with episode + flags, id=' + (found && found.id));
  const delId = id ?? found.id;
  r = await call('DELETE', '/api/admin/content/' + delId);
  assert(r.ok, 'delete test title');
  r = await call('DELETE', '/api/admin/media?key=' + encodeURIComponent(key));
  assert(r.ok, 'delete test video file');
  r = await call('GET', '/api/admin/content');
  assert(!r.data.titles.some(t => t.title === '__SMOKE TEST DELETE ME__'), 'no test data left');
  console.log('SMOKE TEST PASSED');
})().catch(e => { console.error('SMOKE TEST FAILED:', e.message); process.exit(1); });
