// Reads the CINEMORA admin key from the backend folder and writes it into
// src/admin-key.json, which only the Electron main process loads.
// The key value is never printed.
const fs = require('fs');
const path = require('path');
const os = require('os');

const src = path.join(os.homedir(), 'workspace', 'cinemora-cloudflare', 'ADMIN-KEY.txt');
const lines = fs.readFileSync(src, 'utf8').split(/\r?\n/);
const candidates = lines.map(l => l.trim()).filter(l => l && !/\s/.test(l));
if (!candidates.length) { console.error('Admin key not found in ADMIN-KEY.txt'); process.exit(1); }
const key = candidates[candidates.length - 1];
const out = path.join(__dirname, '..', 'src', 'admin-key.json');
fs.writeFileSync(out, JSON.stringify({ key }), { mode: 0o600 });
console.log('Admin key embedded for main process (value not shown).');
