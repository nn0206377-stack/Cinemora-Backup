const { app, BrowserWindow, ipcMain, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { spawn, execFile } = require('child_process');

const API_BASE = 'https://cinemora-server.talkspace-nishat.workers.dev';
// The admin key lives ONLY here in the main process. The renderer never sees it;
// it asks the main process to make admin API calls over IPC.
const ADMIN_KEY = require('./admin-key.json').key;

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 840,
    minWidth: 980,
    minHeight: 640,
    backgroundColor: '#0d0d18',
    icon: path.join(__dirname, '..', 'assets', 'icon.png'),
    autoHideMenuBar: true,
    title: 'CINEMORA Admin',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  win.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });
}

async function apiFetch(method, apiPath, { json, body, contentType } = {}) {
  const headers = { 'X-Admin-Key': ADMIN_KEY, 'User-Agent': 'CINEMORA-Admin-Desktop' };
  let payload;
  if (json !== undefined) { headers['Content-Type'] = 'application/json'; payload = JSON.stringify(json); }
  else if (body !== undefined) { if (contentType) headers['Content-Type'] = contentType; payload = Buffer.from(body); }
  const res = await fetch(API_BASE + apiPath, { method, headers, body: payload });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = { raw: text }; }
  return { status: res.status, ok: res.ok, data };
}

// Generic admin/public API call: {method, path, json}
ipcMain.handle('api', async (_e, { method, path: apiPath, json }) => {
  try { return await apiFetch(method, apiPath, { json }); }
  catch (err) { return { status: 0, ok: false, data: { error: String(err && err.message || err) } }; }
});

// Small single-request upload (poster/banner/logo): {filename, folder, contentType, buffer}
ipcMain.handle('upload-small', async (_e, { filename, folder, contentType, buffer }) => {
  const qs = new URLSearchParams({ filename, folder });
  try { return await apiFetch('PUT', `/api/admin/upload?${qs}`, { body: buffer, contentType }); }
  catch (err) { return { status: 0, ok: false, data: { error: String(err && err.message || err) } }; }
});

// One chunk of a multipart video upload: {key, uploadId, partNumber, buffer}
ipcMain.handle('upload-part', async (_e, { key, uploadId, partNumber, buffer }) => {
  const qs = new URLSearchParams({ key, uploadId, partNumber: String(partNumber) });
  try { return await apiFetch('PUT', `/api/admin/upload/part?${qs}`, { body: buffer, contentType: 'application/octet-stream' }); }
  catch (err) { return { status: 0, ok: false, data: { error: String(err && err.message || err) } }; }
});

// Bundled default update poster, used when publishing without choosing an image.
ipcMain.handle('default-poster', async () => {
  const p = path.join(__dirname, '..', 'assets', 'update.jpg');
  return new Uint8Array(fs.readFileSync(p));
});

/* ---------- AUTO QUALITY ----------
   One uploaded file -> 720p/480p/360p generated automatically with
   ffmpeg (downloaded once on first use into userData, ~110 MB) and
   uploaded as quality versions. Nishat never uploads each quality
   by hand. Progress is streamed to the renderer. */
const QUALITY_TARGETS = [
  { q: '720p', w: 1280, h: 720, crf: 23, maxrate: '2500k', audio: '128k' },
  { q: '480p', w: 854, h: 480, crf: 24, maxrate: '1200k', audio: '96k' },
  { q: '360p', w: 640, h: 360, crf: 26, maxrate: '700k', audio: '64k' }
];
function ffmpegPath() {
  return path.join(app.getPath('userData'), 'ffmpeg', 'ffmpeg.exe');
}
async function ensureFfmpeg(send) {
  const exe = ffmpegPath();
  if (fs.existsSync(exe)) return exe;
  const dir = path.dirname(exe);
  fs.mkdirSync(dir, { recursive: true });
  const zip = path.join(dir, 'ffmpeg.zip');
  send('Prothom bar auto-quality setup: ffmpeg download hocche (ekbar-i)…', 2);
  const res = await fetch('https://www.gyan.dev/ffmpeg/builds/ffmpeg-release-essentials.zip', { signal: AbortSignal.timeout(15*60*1000) });
  if (!res.ok) throw new Error('ffmpeg download failed: ' + res.status);
  const total = +res.headers.get('content-length') || 0;
  const out = fs.createWriteStream(zip);
  let got = 0;
  for await (const chunk of res.body) {
    out.write(chunk); got += chunk.length;
    if (total) send('ffmpeg download: ' + Math.round(got / total * 100) + '%', 2 + got / total * 8);
  }
  await new Promise(r => out.end(r));
  send('ffmpeg setup hocche…', 11);
  await new Promise((resolve, reject) => {
    execFile('powershell.exe', ['-NoProfile', '-Command',
      `Expand-Archive -LiteralPath '${zip}' -DestinationPath '${dir}\\x' -Force; ` +
      `Copy-Item (Get-ChildItem '${dir}\\x' -Recurse -Filter ffmpeg.exe | Select-Object -First 1).FullName '${exe}' -Force`],
      err => err ? reject(err) : resolve());
  });
  try { fs.rmSync(zip, { force: true }); fs.rmSync(path.join(dir, 'x'), { recursive: true, force: true }); } catch {}
  if (!fs.existsSync(exe)) throw new Error('ffmpeg setup failed');
  return exe;
}
function probeSource(exe, file) {
  return new Promise(resolve => {
    execFile(exe, ['-i', file], (err, stdout, stderr) => {
      const txt = String(stderr || '');
      const vm = txt.match(/Video:[^\n]*?(\d{3,5})x(\d{3,5})/);
      const dm = txt.match(/Duration: (\d+):(\d+):([\d.]+)/);
      resolve({
        height: vm ? +vm[2] : 1080,
        duration: dm ? (+dm[1] * 3600 + +dm[2] * 60 + parseFloat(dm[3])) : 0
      });
    });
  });
}
function transcodeOne(exe, src, dest, t, duration, send, label) {
  return new Promise((resolve, reject) => {
    const args = ['-y', '-i', src, '-map', '0:v:0', '-map', '0:a:0?',
      '-vf', `scale=${t.w}:${t.h}:flags=lanczos`,
      '-c:v', 'libx264', '-preset', 'veryfast', '-crf', String(t.crf),
      '-maxrate', t.maxrate, '-bufsize', t.maxrate,
      '-profile:v', 'high', '-pix_fmt', 'yuv420p',
      '-c:a', 'aac', '-b:a', t.audio, '-movflags', '+faststart',
      '-progress', 'pipe:1', '-nostats', dest];
    const proc = spawn(exe, args);
    let err = '';
    proc.stdout.on('data', d => {
      const m = String(d).match(/out_time_ms=(\d+)/);
      if (m && duration) {
        const pct = Math.min(99, (+m[1] / 1e6) / duration * 100);
        send(`${label}: ${t.q} banano hocche ${Math.round(pct)}%`, pct);
      }
    });
    proc.stderr.on('data', d => { err += d; });
    proc.on('error', reject);
    proc.on('close', code => code === 0 ? resolve() :
      reject(new Error('ffmpeg ' + t.q + ' failed: ' + err.slice(-300))));
  });
}
async function uploadFileMultipart(filePath, filename, send, label) {
  const size = fs.statSync(filePath).size;
  const init = await apiFetch('POST', '/api/admin/upload/init',
    { json: { filename, contentType: 'video/mp4', folder: 'videos' } });
  if (!init.ok) throw new Error('upload init failed');
  const { key, uploadId, partSize } = init.data;
  const fd = fs.openSync(filePath, 'r');
  const parts = [];
  try {
    const totalParts = Math.max(1, Math.ceil(size / partSize));
    for (let n = 1; n <= totalParts; n++) {
      const len = Math.min(partSize, size - (n - 1) * partSize);
      const buf = Buffer.alloc(len);
      fs.readSync(fd, buf, 0, len, (n - 1) * partSize);
      let r = null;
      for (let attempt = 1; attempt <= 5; attempt++) {
        const qs = new URLSearchParams({ key, uploadId, partNumber: String(n) });
        r = await apiFetch('PUT', `/api/admin/upload/part?${qs}`,
          { body: buf, contentType: 'application/octet-stream' });
        if (r.ok) break;
        await new Promise(res => setTimeout(res, attempt * 3000));
      }
      if (!r.ok) throw new Error('upload chunk ' + n + ' failed');
      parts.push({ partNumber: n, etag: r.data.etag });
      send(`${label}: upload ${Math.round(n / totalParts * 100)}%`, n / totalParts * 100);
    }
    const done = await apiFetch('POST', '/api/admin/upload/complete',
      { json: { key, uploadId, parts } });
    if (!done.ok) throw new Error('upload complete failed');
    return key;
  } catch (e) {
    apiFetch('POST', '/api/admin/upload/abort', { json: { key, uploadId } }).catch(() => {});
    throw e;
  } finally { fs.closeSync(fd); }
}
// {filePath, sourceQuality, label} -> [{quality, videoKey, size}]
ipcMain.handle('auto-qualities', async (e, { filePath, label }) => {
  const send = (msg, pct) => { try { e.sender.send('auto-quality-progress', { msg, pct }); } catch {} };
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cinemora-q-'));
  try {
    const exe = await ensureFfmpeg(send);
    const info = await probeSource(exe, filePath);
    const targets = QUALITY_TARGETS.filter(t => t.h < info.height);
    const out = [];
    for (const t of targets) {
      const dest = path.join(tmp, 'video-' + t.q + '.mp4');
      await transcodeOne(exe, filePath, dest, t, info.duration, send, label || 'Auto quality');
      const base = path.basename(filePath).replace(/\.[^.]+$/, '');
      const key = await uploadFileMultipart(dest, base + '-' + t.q + '.mp4', send,
        (label || 'Auto quality') + ' ' + t.q);
      out.push({ quality: t.q, videoKey: key, size: fs.statSync(dest).size });
      try { fs.rmSync(dest, { force: true }); } catch {}
    }
    return { ok: true, versions: out, sourceHeight: info.height };
  } catch (err) {
    return { ok: false, error: String(err && err.message || err) };
  } finally {
    try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {}
  }
});

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
