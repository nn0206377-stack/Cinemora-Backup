'use strict';
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmtSize = n => n > 1e9 ? (n/1e9).toFixed(2)+' GB' : n > 1e6 ? (n/1e6).toFixed(1)+' MB' : Math.max(1,Math.round(n/1e3))+' KB';

let titles = [];
let settings = null;
let editingId = null;
let editorCategory = 'Anime';
let posterFile = null, bannerFile = null, movieFile = null;
let existing = {};           // keys of the title being edited
let episodes = [];           // {season,number,title,versions:[{language,videoKey,videoUrl,file}]}
let movieVersions = [];      // [{language,videoKey,videoUrl,file}]
const LANGUAGES = ['Bangla Dub','Hindi Dub','English']; // Nishat: apatoto ei 3 tai, pore barano jabe
const QUALITIES = ['1080p','720p','480p','360p'];
const blankVersion = (language='Bangla Dub', quality='1080p') => ({language, quality, videoKey:'', videoUrl:'', file:null});
function nextQualityVersion(list){
  const lang=(list[0]&&list[0].language)||'Bangla Dub';
  const used=list.filter(v=>v.language===lang).map(v=>v.quality||'1080p');
  const q=QUALITIES.find(x=>!used.includes(x));
  return q?blankVersion(lang,q):null;
}
function langOptions(cur){
  const list = LANGUAGES.includes(cur) ? LANGUAGES : [cur, ...LANGUAGES];
  return list.map(l=>`<option value="${esc(l)}" ${l===cur?'selected':''}>${esc(l)}</option>`).join('');
}
function versionRowHtml(v, scope, i, j){
  const custom = !LANGUAGES.includes(v.language);
  return `<div class="version-row">
    <div>
      <label class="field-label">🌐 LANGUAGE</label>
      <select data-v-lang="${scope}:${i}:${j}">${langOptions(LANGUAGES.includes(v.language)?v.language:'Bangla Dub')}</select>
      <span class="lang-badge">${esc(v.language||'Language')}</span>
      <label class="field-label" style="margin-top:8px">🎬 QUALITY</label>
      <select data-v-quality="${scope}:${i}:${j}">${QUALITIES.map(q=>`<option value="${q}" ${q===(v.quality||'1080p')?'selected':''}>${q}</option>`).join('')}</select>
      <span class="lang-badge">${esc(v.quality||'1080p')}</span>
    </div>
    <div class="v-main">
      <div class="video-row" style="margin:0">
        <button type="button" class="btn" data-v-file="${scope}:${i}:${j}">📁 Select video file</button>
        <span class="file-info">${v.file?`<b>${esc(v.file.name)}</b> · ${fmtSize(v.file.size)}`:v.videoKey?'<b>Video file saved</b> — select to replace':'No file — any size works'}</span>
      </div>
      <input type="url" placeholder="…or paste a video link https://" value="${esc(v.videoKey?'':v.videoUrl)}" data-v-link="${scope}:${i}:${j}">
    </div>
    <button type="button" class="del" data-v-del="${scope}:${i}:${j}" title="Remove this language version">🗑</button>
  </div>`;
}
function getVersion(scope,i,j){ return scope==='movie' ? movieVersions[j] : episodes[i].versions[j]; }
function bindVersionControls(root){
  root.querySelectorAll('[data-v-lang]').forEach(sel=>sel.addEventListener('change',()=>{
    const [scope,i,j]=sel.dataset.vLang.split(':'); const v=getVersion(scope,+i,+j);
    if(sel.value==='__custom'){ v.language=''; }
    else v.language=sel.value;
    scope==='movie'?renderMovieVersions():renderEpisodes();
  }));
  root.querySelectorAll('[data-v-quality]').forEach(sel=>sel.addEventListener('change',()=>{
    const [scope,i,j]=sel.dataset.vQuality.split(':');
    getVersion(scope,+i,+j).quality=sel.value;
    scope==='movie'?renderMovieVersions():renderEpisodes();
  }));
  root.querySelectorAll('[data-v-custom]').forEach(inp=>inp.addEventListener('input',()=>{
    const [scope,i,j]=inp.dataset.vCustom.split(':'); getVersion(scope,+i,+j).language=inp.value.trim();
  }));
  root.querySelectorAll('[data-v-link]').forEach(inp=>inp.addEventListener('input',()=>{
    const [scope,i,j]=inp.dataset.vLink.split(':'); const v=getVersion(scope,+i,+j);
    v.videoUrl=inp.value.trim(); if(v.videoUrl){v.videoKey='';v.file=null;}
  }));
  root.querySelectorAll('[data-v-del]').forEach(btn=>btn.addEventListener('click',()=>{
    const [scope,i,j]=btn.dataset.vDel.split(':');
    if(scope==='movie'){ if(movieVersions.length>1) movieVersions.splice(+j,1); renderMovieVersions(); }
    else { const ep=episodes[+i]; if(ep.versions.length>1) ep.versions.splice(+j,1); renderEpisodes(); }
  }));
  root.querySelectorAll('[data-v-file]').forEach(btn=>btn.addEventListener('click',async()=>{
    const [scope,i,j]=btn.dataset.vFile.split(':');
    const f=await pickFile('');
    if(f){
      if(!f.size){ toast('Ei file-ta khali (0 byte) — onno file select koro.','err'); return; }
      const v=getVersion(scope,+i,+j); v.file=f; v.videoUrl='';
      scope==='movie'?renderMovieVersions():renderEpisodes();
      toast('Video select hoyeche: '+f.name+' ('+fmtSize(f.size)+') — ekhon Upload/Save chapao.','ok');
    }
  }));
}
function renderMovieVersions(){
  if(!movieVersions.length) movieVersions=[blankVersion()];
  $('movie-versions').innerHTML = movieVersions.map((v,j)=>versionRowHtml(v,'movie',0,j)).join('');
  bindVersionControls($('movie-versions'));
}
function versionsFromServer(list, videoKey, videoUrl){
  if(Array.isArray(list)&&list.length)
    return list.map(v=>({language:v.language||'Original',quality:QUALITIES.includes(v.quality)?v.quality:'1080p',videoKey:v.videoKey||'',videoUrl:v.videoKey?'':(v.videoUrl||''),file:null}));
  if(videoKey||videoUrl) return [{language:'Original',quality:'1080p',videoKey:videoKey||'',videoUrl:videoKey?'':videoUrl,file:null}];
  return [blankVersion()];
}
function langBadges(t){
  const langs=t.languages&&t.languages.length?t.languages:[];
  return langs.length?'<div>'+langs.map(l=>`<span class="lang-badge">🌐 ${esc(l)}</span>`).join('')+'</div>':'';
}
let logoFile = null, updatePosterFile = null;

function toast(msg, kind='') {
  const t = document.createElement('div');
  t.className = 'toast ' + kind; t.textContent = msg;
  $('toasts').appendChild(t);
  setTimeout(() => t.remove(), 5200);
}
async function api(method, path, json) {
  const r = await window.cinemora.api(method, path, json);
  if (!r.ok) throw new Error((r.data && r.data.error) || ('Request failed (' + r.status + ')'));
  return r.data;
}

/* ---------- navigation ---------- */
document.querySelectorAll('.nav-item').forEach(btn => {
  btn.addEventListener('click', () => showView(btn.dataset.view));
});
function showView(name) {
  document.querySelectorAll('.nav-item').forEach(b => b.classList.toggle('active', b.dataset.view === name));
  document.querySelectorAll('.view').forEach(v => v.classList.toggle('active', v.id === 'view-' + name));
  if (name === 'editor' && editingId === null && !$('f-title').value) resetEditor();
  // Always load fresh from the server so uploads from any PC/phone show up.
  if (name === 'dashboard' || name === 'library') refresh();
  if (name === 'scheduler') loadScheduler();
}

/* ---------- data ---------- */
let refreshing = false;
async function refresh() {
  if (refreshing) return;
  refreshing = true;
  const rb = $('btn-refresh'); if (rb) { rb.disabled = true; rb.textContent = '⟳ Refreshing…'; }
  try {
    const [content, set, userStats] = await Promise.all([
      api('GET', '/api/admin/content'),
      api('GET', '/api/settings'),
      api('GET', '/api/admin/stats').catch(() => null)
    ]);
    titles = content.titles || [];
    settings = set;
    window.__userStats = userStats;
    $('conn-dot').className = 'dot ok';
    $('conn-text').textContent = 'Connected to server';
    renderDashboard(); renderLibrary(); renderSettings(); renderUpdate(); updateNavSchedCount();
  } catch (e) {
    $('conn-dot').className = 'dot bad';
    $('conn-text').textContent = 'Connection problem';
    toast('Could not reach the server: ' + e.message, 'err');
  } finally {
    refreshing = false;
    const rb = $('btn-refresh'); if (rb) { rb.disabled = false; rb.textContent = '⟳ Refresh'; }
  }
}
const epCount = t => (t.episodes || []).length;
const epSeason = e => Math.max(1, parseInt(e && e.season, 10) || 1);
function seasonCount(t) {
  if (Array.isArray(t.seasons) && t.seasons.length)
    return new Set(t.seasons.map(s => Math.max(1, parseInt(s, 10) || 1))).size;
  return new Set((t.episodes || []).map(epSeason)).size;
}
function nextEpisode(t) {
  const eps = t.episodes || [];
  if (!eps.length) return { season: 1, number: 1 };
  const season = Math.max(...eps.map(epSeason));
  const nums = eps.filter(e => epSeason(e) === season)
    .map(e => Math.max(1, parseInt(e.number, 10) || 1));
  return { season, number: (nums.length ? Math.max(...nums) : 0) + 1 };
}
function badgesHtml(t) {
  let h = '';
  if (t.featured) h += '<span class="badge featured">FEATURED</span>';
  if (t.trending) h += '<span class="badge trending">TRENDING</span>';
  if (t.newEpisodes) h += '<span class="badge newep">NEW EP</span>';
  if (t.hot) h += '<span class="badge hot">HOT</span>';
  if (t.top10) h += '<span class="badge top10">TOP 10</span>';
  return h ? `<div class="badges">${h}</div>` : '';
}

/* ---------- dashboard ---------- */
function renderDashboard() {
  const published = titles.filter(t => t.published).length;
  const eps = titles.reduce((a, t) => a + epCount(t), 0);
  const dls = titles.reduce((a, t) => a + (t.downloads || 0), 0);
  const totalViews = titles.reduce((a, t) => a + (t.views || 0), 0);
  const us = window.__userStats;
  const stats = [
    [us ? us.totalUsers : '—', 'TOTAL USERS'],
    [us ? us.activeToday : '—', 'ACTIVE TODAY'],
    [us ? us.newToday : '—', 'NEW TODAY'],
    [us ? us.active7d : '—', 'ACTIVE (7 DAYS)'],
    [titles.length, 'TOTAL TITLES'], [published, 'PUBLISHED'],
    [titles.length - published, 'DRAFTS'], [eps, 'EPISODES'], [totalViews, '👁 TOTAL VIEWS'], [dls, 'DOWNLOADS']
  ];
  $('stat-grid').innerHTML = stats.map(([n, l], i) =>
    `<div class="stat${i === 0 ? ' hero' : ''}"><div class="lbl">${l}</div><div class="num">${n}</div></div>`).join('');
  const cats = ['Anime', 'Movies', 'Drama'];
  const max = Math.max(1, ...cats.map(c => titles.filter(t => t.category === c).length));
  $('cat-bars').innerHTML = cats.map(c => {
    const n = titles.filter(t => t.category === c).length;
    return `<div class="cat-row"><span class="cat-name">${c}</span>
      <div class="cat-track"><div class="cat-fill" style="width:${n / max * 100}%"></div></div>
      <b>${n}</b></div>`;
  }).join('');
  const recent = [...titles].slice(-6).reverse();
  const epoch = settings && Number(settings.creditEpoch) || 0;
  $('credit-reset-info').textContent = epoch
    ? 'Last credit reset: ' + new Date(epoch).toLocaleString() + '. Resetting again makes every user earn credit again (watch the ad) next time they open the app.'
    : 'Resetting makes every user earn credit again (watch the ad) next time they open the app.';
  $('recent-list').innerHTML = recent.length ? recent.map(t => `
    <div class="recent-item">
      ${t.posterUrl ? `<img src="${esc(t.posterUrl)}" alt="">` : '<img alt="">'}
      <div class="grow"><b>${esc(t.title)}</b><div class="muted">${esc(t.category)}${t.year ? ' · ' + esc(t.year) : ''} · ${epCount(t)} episode(s) · 👁 ${t.views || 0} views · ${t.downloads || 0} downloads</div></div>
      <span class="pill ${t.published ? 'live' : 'draft'}">${t.published ? 'Published' : 'Draft'}</span>
    </div>`).join('')
    : '<p class="muted">Nothing uploaded yet — your latest titles will show here.</p>';
}

/* ---------- library ---------- */
function renderLibrary() {
  const q = $('lib-search').value.trim().toLowerCase();
  const cat = $('lib-cat').value, pub = $('lib-pub').value;
  const sortBy = ($('lib-sort') && $('lib-sort').value) || '';
  const list = titles.filter(t =>
    (!cat || t.category === cat) &&
    (pub === '' || String(t.published ? 1 : 0) === pub) &&
    (!q || (t.title + ' ' + (t.genre || '')).toLowerCase().includes(q)));
  if (sortBy === 'views') list.sort((a, b) => (b.views || 0) - (a.views || 0));
  else if (sortBy === 'downloads') list.sort((a, b) => (b.downloads || 0) - (a.downloads || 0));
  $('lib-empty').classList.toggle('hidden', list.length > 0);
  $('lib-grid').innerHTML = list.map(t => `
    <div class="card">
      <div class="card-poster">
        ${t.posterUrl ? `<img src="${esc(t.posterUrl)}" alt="">` : '<div class="no-poster">🎬</div>'}
        ${badgesHtml(t)}
      </div>
      <div class="card-body">
        <div class="card-title" title="${esc(t.title)}">${esc(t.title)}</div>
        <div class="card-meta">${esc(t.category)}${t.year ? ' · ' + esc(t.year) : ''}${t.rating ? ' · ★ ' + esc(t.rating) : ''}<br>
        ${seasonCount(t) > 1 ? seasonCount(t) + ' seasons · ' : ''}${epCount(t)} episode(s) · 👁 <b>${t.views || 0} views</b> · ${t.downloads || 0} downloads</div>${langBadges(t)}
        <span class="pill ${t.published ? 'live' : 'draft'}">${t.published ? 'Published' : 'Draft'}</span>
        ${t.scheduleStatus === 'scheduled' && t.scheduledAt ? `<span class="pill scheduled">🕐 ${esc(fmtDhaka(t.scheduledAt))}</span>` : ''}
        ${t.scheduleStatus === 'failed' ? '<span class="pill failed">⚠ Schedule failed</span>' : ''}
        <div class="card-actions">
          ${t.category !== 'Movies' ? `<button class="btn primary" data-addep="${t.id}">＋ Episode S${nextEpisode(t).season} E${nextEpisode(t).number}</button>` : ''}
          <button class="btn" data-edit="${t.id}">✎ Edit</button>
          <button class="btn" data-del="${t.id}">🗑 Delete</button>
        </div>
      </div>
    </div>`).join('');
  $('lib-grid').querySelectorAll('[data-edit]').forEach(b =>
    b.addEventListener('click', () => openEditor(titles.find(t => String(t.id) === b.dataset.edit))));
  $('lib-grid').querySelectorAll('[data-addep]').forEach(b =>
    b.addEventListener('click', () => openEditor(titles.find(t => String(t.id) === b.dataset.addep), { addEpisode: true })));
  $('lib-grid').querySelectorAll('[data-del]').forEach(b =>
    b.addEventListener('click', () => confirmDelete(titles.find(t => String(t.id) === b.dataset.del))));
}
['lib-search', 'lib-cat', 'lib-pub', 'lib-sort'].forEach(id => $(id).addEventListener('input', renderLibrary));
$('btn-new-title').addEventListener('click', () => { resetEditor(); showView('editor'); });
$('btn-side-upload').addEventListener('click', () => { resetEditor(); showView('editor'); });

let modalResolve = null;
function confirmModal(title, text, confirmLabel) {
  $('modal-title').textContent = title;
  $('modal-text').textContent = text;
  $('modal-confirm').textContent = confirmLabel;
  $('modal-backdrop').classList.remove('hidden');
  return new Promise(res => { modalResolve = res; });
}
$('modal-cancel').addEventListener('click', () => { $('modal-backdrop').classList.add('hidden'); modalResolve && modalResolve(false); });
$('modal-confirm').addEventListener('click', () => { $('modal-backdrop').classList.add('hidden'); modalResolve && modalResolve(true); });

async function confirmDelete(t) {
  if (!t) return;
  const ok = await confirmModal('Delete "' + t.title + '"?',
    'This removes the title and its episodes from the app for all users.', 'Delete');
  if (!ok) return;
  try {
    await api('DELETE', '/api/admin/content/' + t.id);
    toast('"' + t.title + '" deleted.', 'ok');
    await refresh();
    if ($('view-scheduler').classList.contains('active')) await loadScheduler();
  } catch (e) { toast('Delete failed: ' + e.message, 'err'); }
}

/* ---------- file picking ---------- */
function pickFile(accept) {
  return new Promise(res => {
    const input = $('hidden-file');
    // ALWAYS reset accept: this one shared input is used for poster/banner
    // (image/*) and video (no filter). Only setting it when truthy left the
    // image/* filter stuck on, so video files did not even show in the
    // picker after choosing a poster/banner — "file theke upload hoy na".
    if (accept) input.accept = accept; else input.removeAttribute('accept');
    input.value = '';
    let done = false;
    const finish = f => { if (!done) { done = true; res(f); } };
    input.onchange = () => finish(input.files[0] || null);
    input.oncancel = () => finish(null);
    input.click();
  });
}
function previewInto(imgId, file) {
  const img = $(imgId);
  if (file) { img.src = URL.createObjectURL(file); img.classList.remove('hidden'); }
}
$('poster-picker').addEventListener('click', async () => {
  const f = await pickFile('image/*'); if (f) { posterFile = f; previewInto('poster-preview', f); }
});
$('banner-picker').addEventListener('click', async () => {
  const f = await pickFile('image/*'); if (f) { bannerFile = f; previewInto('banner-preview', f); }
});
$('btn-add-movie-quality').addEventListener('click', () => {
  const nv=nextQualityVersion(movieVersions);
  if(!nv){ toast('Ei language-er sob quality (1080/720/480/360) already ache.'); return; }
  movieVersions.push(nv); renderMovieVersions();
  toast(nv.language+' '+nv.quality+' version added — oi quality-r video file dao.');
});
$('btn-add-movie-version').addEventListener('click', () => {
  movieVersions.push(blankVersion('Hindi Dub'));
  renderMovieVersions();
  toast('New language version added — language select kore oi language-er video dao.');
});

/* ---------- editor ---------- */
function setCategory(cat) {
  editorCategory = cat;
  document.querySelectorAll('#f-category button').forEach(b =>
    b.classList.toggle('active', b.dataset.cat === cat));
  const isMovie = cat === 'Movies';
  $('movie-video-block').classList.toggle('hidden', !isMovie);
  $('episodes-block').classList.toggle('hidden', isMovie);
}
document.querySelectorAll('#f-category button').forEach(b =>
  b.addEventListener('click', () => setCategory(b.dataset.cat)));

const blankEpisode = (season, number) =>
  ({ season, number, title: '', versions: [blankVersion()] });
// Season/episode numbers are exactly what Nishat enters (e.g. only
// Season 5 Episode 111) — never auto-renumber. Just keep them sorted.
function normalizeEpisodes() {
  episodes.forEach(e => {
    e.season = Math.max(1, parseInt(e.season, 10) || 1);
    e.number = Math.max(1, parseInt(e.number, 10) || 1);
  });
  episodes.sort((a, b) => a.season - b.season || a.number - b.number);
}
function duplicateEpisodes() {
  const seen = new Set(), dups = new Set();
  episodes.forEach(e => {
    const k = e.season + ':' + e.number;
    if (seen.has(k)) dups.add(k); else seen.add(k);
  });
  return dups;
}
function focusEpisodeRow(ep) {
  const row = $('episode-list').querySelector(`[data-ep-row="${episodes.indexOf(ep)}"]`);
  if (!row) return;
  row.scrollIntoView({ behavior: 'smooth', block: 'center' });
  row.style.borderColor = 'var(--accent2)';
  const titleInput = row.querySelector('[data-ep-title]');
  if (titleInput) setTimeout(() => titleInput.focus(), 350);
}

function resetEditor() {
  editingId = null; existing = {};
  episodes = [blankEpisode(1, 1)];   // new title starts at Season 1, Episode 1
  posterFile = bannerFile = movieFile = null;
  $('editor-title').textContent = 'Upload new title';
  $('btn-save-title').textContent = '⬆ Upload title';
  ['f-title','f-year','f-genre','f-rating','f-description','meta-q'].forEach(id => $(id).value = '');
  $('meta-results').innerHTML = '';
  movieVersions = [blankVersion()]; renderMovieVersions();
  $('f-published').checked = true;
  ['f-featured','f-trending','f-newepisodes','f-hot','f-top10'].forEach(id => $(id).checked = false);
  $('f-scheduled-at').value = '';
  updateScheduleHint();
  $('poster-preview').classList.add('hidden'); $('banner-preview').classList.add('hidden');
  setCategory('Anime');
  renderEpisodes();
}
function openEditor(t, opts = {}) {
  if (!t) return;
  resetEditor();
  editingId = t.id; existing = t;
  $('editor-title').textContent = (opts.addEpisode ? 'Add new episode: ' : 'Edit: ') + t.title;
  $('btn-save-title').textContent = '💾 Save changes';
  $('f-title').value = t.title || '';
  $('f-year').value = t.year || '';
  $('f-genre').value = t.genre || '';
  $('f-rating').value = t.rating || '';
  $('f-description').value = t.description || '';
  $('f-published').checked = !!t.published;
  $('f-featured').checked = !!t.featured;
  $('f-trending').checked = !!t.trending;
  $('f-newepisodes').checked = !!t.newEpisodes;
  $('f-hot').checked = !!t.hot;
  $('f-top10').checked = !!t.top10;
  // Only a future schedule is prefilled — a past one already published,
  // and prefilling it would block saving the edit.
  $('f-scheduled-at').value =
    t.scheduledAt && Date.parse(t.scheduledAt) > Date.now()
      ? dhakaLocalValue(Date.parse(t.scheduledAt)) : '';
  updateScheduleHint();
  if (t.posterUrl) { $('poster-preview').src = t.posterUrl; $('poster-preview').classList.remove('hidden'); }
  if (t.bannerUrl) { $('banner-preview').src = t.bannerUrl; $('banner-preview').classList.remove('hidden'); }
  movieVersions = versionsFromServer(t.versions, t.videoKey, t.videoUrl);
  renderMovieVersions();
  episodes = (t.episodes || []).map(e => ({
    season: epSeason(e), number: e.number, title: e.title || '',
    versions: versionsFromServer(e.versions, e.videoKey, e.videoUrl)
  }));
  setCategory(t.category || 'Anime');
  let addedEpisode = null;
  if (opts.addEpisode && editorCategory !== 'Movies') {
    // Quick-add: existing episodes stay untouched, one new empty row is added
    // to the latest season with its next episode number (the form's
    // "+ Add season" starts a new season instead). Saving sends the full
    // list, so the new episode is appended and the title's updated time
    // refreshes for notify.
    normalizeEpisodes();
    const next = nextEpisode({ episodes });
    addedEpisode = blankEpisode(next.season, next.number);
    episodes.push(addedEpisode);
  }
  renderEpisodes();
  showView('editor');
  if (addedEpisode) {
    focusEpisodeRow(addedEpisode);
    toast('Season ' + addedEpisode.season + ' Episode ' + addedEpisode.number +
      ' row added — select its video file or paste a link, then Save. ' +
      '(Want a new season instead? Use + Add season.)');
  }
}
$('btn-cancel-editor').addEventListener('click', () => { resetEditor(); showView('library'); });

function renderEpisodes() {
  normalizeEpisodes();
  const seasons = [...new Set(episodes.map(e => e.season))];
  $('ep-count').textContent =
    '(' + seasons.length + (seasons.length === 1 ? ' season' : ' seasons') +
    ' · ' + episodes.length + (episodes.length === 1 ? ' episode' : ' episodes') + ')';
  // Prominent Seasons control (top of the Episodes area): visible count,
  // one chip per season, and a big "+ Add Season N" button naming the
  // next season so it's obvious how to add Season 2, 3, …
  $('seasons-count').textContent = seasons.length === 0
    ? '0 seasons'
    : seasons.length + (seasons.length === 1 ? ' season' : ' seasons');
  $('btn-add-season').textContent =
    '+ Add Season ' + (seasons.length ? Math.max(...seasons) + 1 : 1);
  $('season-chips').innerHTML = seasons.length
    ? seasons.map(season => {
        const n = episodes.filter(e => e.season === season).length;
        return `<button type="button" class="season-chip" data-season-chip="${season}" title="Go to Season ${season}">Season ${season} <span>${n} ep</span></button>`;
      }).join('')
    : '<span class="muted">No seasons yet — tap + Add Season 1</span>';
  $('season-chips').querySelectorAll('[data-season-chip]').forEach(chip =>
    chip.addEventListener('click', () => {
      const section = $('episode-list')
        .querySelector(`[data-season-section="${chip.dataset.seasonChip}"]`);
      if (!section) return;
      section.scrollIntoView({ behavior: 'smooth', block: 'center' });
      section.classList.remove('season-highlight');
      // Restart the highlight animation even on repeated taps.
      void section.offsetWidth;
      section.classList.add('season-highlight');
      setTimeout(() => section.classList.remove('season-highlight'), 1600);
    }));
  $('episodes-empty').classList.toggle('hidden', episodes.length > 0);
  $('episode-list').innerHTML = seasons.map(season => `
    <div class="season-section" data-season-section="${season}">
      <div class="season-head">
        <h3>Season ${season}</h3>
        <span class="muted">${episodes.filter(e => e.season === season).length} episode(s)</span>
        <button type="button" class="btn" data-add-ep-season="${season}">+ Add episode</button>
      </div>
      ${episodes.map((e, i) => e.season !== season ? '' : `
      <div class="episode-row${duplicateEpisodes().has(e.season + ':' + e.number) ? ' ep-dup' : ''}" data-ep-row="${i}">
        <div class="ep-num">
          <label>Season<input type="number" min="1" step="1" value="${e.season}" data-ep-season="${i}" title="Season number — edit korte paro, jemon 5"></label>
          <label>Episode<input type="number" min="1" step="1" value="${e.number}" data-ep-number="${i}" title="Episode number — edit korte paro, jemon 111"></label>
          <div class="ep-label">S${e.season} E${e.number}</div>
          ${duplicateEpisodes().has(e.season + ':' + e.number) ? '<div class="ep-dup-warn">⚠ Duplicate S' + e.season + ' E' + e.number + '</div>' : ''}
        </div>
        <input type="text" placeholder="Episode title (optional)" value="${esc(e.title)}" data-ep-title="${i}">
        <div class="ep-video">
          <div class="lang-head"><b>🌐 Language versions</b>
            <button type="button" class="btn primary" data-ep-add-version="${i}">＋ Add language version</button>
            <button type="button" class="btn" data-ep-add-quality="${i}">＋ Add quality version</button></div>
          ${(e.versions||[]).map((v,j)=>versionRowHtml(v,'ep',i,j)).join('')}
        </div>
        <button type="button" class="del" data-ep-del="${i}" title="Remove episode">🗑</button>
      </div>`).join('')}
    </div>`).join('');
  $('episode-list').querySelectorAll('[data-add-ep-season]').forEach(btn =>
    btn.addEventListener('click', () => {
      const season = +btn.dataset.addEpSeason;
      const nums = episodes.filter(e => e.season === season).map(e => e.number);
      const ep = blankEpisode(season, (nums.length ? Math.max(...nums) : 0) + 1);
      episodes.push(ep);
      renderEpisodes();
      focusEpisodeRow(ep);
    }));
  $('episode-list').querySelectorAll('[data-ep-title]').forEach(inp =>
    inp.addEventListener('input', () => episodes[+inp.dataset.epTitle].title = inp.value));
  $('episode-list').querySelectorAll('[data-ep-season]').forEach(inp =>
    inp.addEventListener('change', () => {
      const ep = episodes[+inp.dataset.epSeason];
      ep.season = Math.max(1, parseInt(inp.value, 10) || 1);
      renderEpisodes(); focusEpisodeRow(ep);
      toast('Season ' + ep.season + ' Episode ' + ep.number + ' — app-e S' + ep.season + ' E' + ep.number + ' dekhabe.');
    }));
  $('episode-list').querySelectorAll('[data-ep-number]').forEach(inp =>
    inp.addEventListener('change', () => {
      const ep = episodes[+inp.dataset.epNumber];
      ep.number = Math.max(1, parseInt(inp.value, 10) || 1);
      renderEpisodes(); focusEpisodeRow(ep);
      toast('Season ' + ep.season + ' Episode ' + ep.number + ' — app-e S' + ep.season + ' E' + ep.number + ' dekhabe.');
    }));
  bindVersionControls($('episode-list'));
  $('episode-list').querySelectorAll('[data-ep-add-version]').forEach(btn =>
    btn.addEventListener('click', () => {
      episodes[+btn.dataset.epAddVersion].versions.push(blankVersion('Hindi Dub'));
      renderEpisodes();
    }));
  $('episode-list').querySelectorAll('[data-ep-add-quality]').forEach(btn =>
    btn.addEventListener('click', () => {
      const ep=episodes[+btn.dataset.epAddQuality];
      const nv=nextQualityVersion(ep.versions||[]);
      if(!nv){ toast('Ei language-er sob quality already ache.'); return; }
      ep.versions.push(nv); renderEpisodes();
    }));
  $('episode-list').querySelectorAll('[data-ep-del]').forEach(btn =>
    btn.addEventListener('click', () => {
      // Numbers stay as entered; deleting never renumbers other episodes.
      episodes.splice(+btn.dataset.epDel, 1);
      renderEpisodes();
    }));

}
$('btn-add-season').addEventListener('click', () => {
  const season = episodes.length
    ? Math.max(...episodes.map(e => e.season || 1)) + 1 : 1;
  const ep = blankEpisode(season, 1);
  episodes.push(ep);
  renderEpisodes();
  focusEpisodeRow(ep);
  toast('Season ' + season + ' started — season/episode number chaile edit kore nao (jemon Season 5, Episode 111), video dao, Save.');
});

/* ---------- uploads ---------- */
if (window.cinemora.onAutoQualityProgress)
  window.cinemora.onAutoQualityProgress(d => setProgress(d.msg, d.pct));
function setProgress(label, pct) {
  $('upload-progress').classList.remove('hidden');
  $('progress-label').textContent = label;
  $('progress-bar').style.width = pct + '%';
}
function hideProgress() { $('upload-progress').classList.add('hidden'); $('progress-bar').style.width = '0'; }

async function uploadImage(file, folder, label) {
  setProgress(label + '…', 30);
  const buf = new Uint8Array(await file.arrayBuffer());
  const r = await window.cinemora.uploadSmall(file.name, folder, file.type || 'application/octet-stream', buf);
  if (!r.ok) throw new Error((r.data && r.data.error) || 'Image upload failed');
  setProgress(label + ' done', 100);
  return r.data.key;
}
async function uploadVideo(file, label) {
  const init = await api('POST', '/api/admin/upload/init', {
    filename: file.name, contentType: file.type || 'video/mp4', folder: 'videos'
  });
  const partSize = init.partSize || 32 * 1024 * 1024;
  const totalParts = Math.max(1, Math.ceil(file.size / partSize));
  const parts = [];
  try {
    for (let n = 1; n <= totalParts; n++) {
      const chunk = file.slice((n - 1) * partSize, n * partSize);
      const buf = new Uint8Array(await chunk.arrayBuffer());
      let r = null;
      for (let attempt = 1; attempt <= 5; attempt++) {
        r = await window.cinemora.uploadPart(init.key, init.uploadId, n, buf);
        if (r.ok) break;
        setProgress(`${label}: chunk ${n}/${totalParts} retry ${attempt}/5 — internet check koro`, (n-1)/totalParts*100);
        await new Promise(res => setTimeout(res, attempt * 3000));
      }
      if (!r.ok) throw new Error('Upload failed at chunk ' + n + '/' + totalParts + ': ' + ((r.data && r.data.error) || 'network error') + ' — internet stable rekhe abar Publish chapao');
      parts.push({ partNumber: n, etag: r.data.etag });
      const done = Math.min(file.size, n * partSize);
      setProgress(`${label}: ${fmtSize(done)} of ${fmtSize(file.size)}`, done / file.size * 100);
    }
    const done = await api('POST', '/api/admin/upload/complete',
      { key: init.key, uploadId: init.uploadId, parts });
    return done.key;
  } catch (e) {
    api('POST', '/api/admin/upload/abort', { key: init.key, uploadId: init.uploadId }).catch(() => {});
    throw e;
  }
}

$('editor-form').addEventListener('submit', async ev => {
  ev.preventDefault();
  const title = $('f-title').value.trim();
  if (!title) { toast('Please write a title first.', 'err'); $('f-title').focus(); return; }
  const scheduledAt = $('f-scheduled-at').value ? dhakaLocalToIso($('f-scheduled-at').value) : null;
  if (scheduledAt) {
    const schedErr = scheduleTimeError(scheduledAt);
    if (schedErr) { toast(schedErr, 'err'); $('f-scheduled-at').focus(); return; }
  }
  const btn = $('btn-save-title');
  btn.disabled = true;
  try {
    let posterKey = existing.posterKey || '';
    let bannerKey = existing.bannerKey || '';
    if (posterFile) posterKey = await uploadImage(posterFile, 'posters', 'Uploading poster');
    if (bannerFile) bannerKey = await uploadImage(bannerFile, 'banners', 'Uploading banner');

    let videoKey = '', videoUrl = '', eps = [], versions = [];
    const buildVersions = async (list, label) => {
      const out = [];
      for (const v of list) {
        let k = v.videoKey || '', u = '';
        const lang = (v.language || 'Original').trim() || 'Original';
        const qual = QUALITIES.includes(v.quality) ? v.quality : '1080p';
        if (v.file) k = await uploadVideo(v.file, label + ' (' + lang + ' ' + qual + ')');
        else if (v.videoUrl) { u = v.videoUrl; k = ''; }
        if (k || u) out.push({ language: lang, quality: qual, videoKey: k, videoUrl: u });
        /* AUTO QUALITY: one file upload -> 720/480/360 auto-generated
           (only when this language has no lower quality yet). */
        if (v.file && window.cinemora.autoQualities) {
          const have = new Set(list.filter(x => ((x.language||'Original').trim()||'Original') === lang)
            .map(x => x.quality || '1080p'));
          const missing = QUALITIES.filter(q => QUALITIES.indexOf(q) > QUALITIES.indexOf(qual) && !have.has(q));
          const filePath = window.cinemora.getPathForFile ? window.cinemora.getPathForFile(v.file) : '';
          if (missing.length && filePath) {
            setProgress(label + ' (' + lang + '): auto quality banano hocche…', 5);
            const r = await window.cinemora.autoQualities(filePath, label + ' (' + lang + ')');
            if (r && r.ok) {
              for (const gv of r.versions) {
                if (missing.includes(gv.quality))
                  out.push({ language: lang, quality: gv.quality, videoKey: gv.videoKey, videoUrl: '' });
              }
              toast(lang + ': auto quality ready — ' + r.versions.map(x => x.quality).join(', '), 'ok');
            } else {
              toast('Auto quality holo na (' + ((r && r.error) || 'unknown') + ') — sudhu ' + qual + ' thaklo.', 'err');
            }
          }
        }
      }
      return out;
    };
    if (editorCategory === 'Movies') {
      versions = await buildVersions(movieVersions, 'Uploading movie');
      if (versions.length) { videoKey = versions[0].videoKey; videoUrl = versions[0].videoUrl; }
    } else {
      normalizeEpisodes();
      const dups = duplicateEpisodes();
      if (dups.size) throw new Error('Duplicate episode ache: ' +
        [...dups].map(k => 'S' + k.replace(':', ' E')).join(', ') +
        ' — prottek season+episode ekbar-i thakte parbe. Number bodle dao.');
      for (const e of episodes) {
        const evs = await buildVersions(e.versions || [],
          'Uploading Season ' + (e.season || 1) + ' Episode ' + e.number);
        eps.push({ season: e.season || 1, number: e.number, title: e.title || '',
          videoKey: evs.length ? evs[0].videoKey : '', videoUrl: evs.length ? evs[0].videoUrl : '',
          versions: evs });
      }
    }
    setProgress('Saving title…', 100);
    const body = {
      title, category: editorCategory,
      year: $('f-year').value ? +$('f-year').value : null,
      genre: $('f-genre').value.trim(),
      rating: $('f-rating').value ? +$('f-rating').value : null,
      description: $('f-description').value.trim(),
      posterKey, bannerKey, videoKey, videoUrl, versions,
      // A future schedule keeps the title hidden until its Dhaka time,
      // then the server publishes it. null clears any old schedule.
      scheduledAt,
      published: scheduledAt ? true : $('f-published').checked,
      featured: $('f-featured').checked,
      trending: $('f-trending').checked,
      newEpisodes: $('f-newepisodes').checked,
      hot: $('f-hot').checked,
      top10: $('f-top10').checked,
      episodes: eps
    };
    if (editingId) await api('PUT', '/api/admin/content/' + editingId, body);
    else await api('POST', '/api/admin/content', body);
    toast(scheduledAt
      ? '"' + title + '" scheduled — publish hobe ' + fmtDhaka(scheduledAt) + ' 🕐'
      : '"' + title + '" ' + (editingId ? 'updated' : 'uploaded') +
        (body.published ? ' — now live in the app 🎉' : ' as draft.'), 'ok');
    resetEditor();
    await refresh();
    showView(scheduledAt ? 'scheduler' : 'library');
  } catch (e) {
    toast('Save failed: ' + e.message, 'err');
  } finally {
    btn.disabled = false;
    hideProgress();
  }
});

/* ---------- settings ---------- */
function renderSettings() {
  if (!settings) return;
  $('s-appname').value = settings.appName || 'CINEMORA';
  if (settings.tmdbKeySet) $('tmdb-state').textContent = 'TMDB key set ache ✅ Movie auto-fill kaj korbe. Bodlate chaile notun key boshao.';
  $('s-preview-name').textContent = settings.appName || 'CINEMORA';
  if (settings.logoUrl) {
    $('s-logo-preview').src = settings.logoUrl;
    $('s-preview-logo').src = settings.logoUrl;
    $('brand-logo').src = settings.logoUrl;
  }
}
$('s-appname').addEventListener('input', () =>
  $('s-preview-name').textContent = $('s-appname').value || 'CINEMORA');
$('s-logo-btn').addEventListener('click', async () => {
  const f = await pickFile('image/*');
  if (f) {
    logoFile = f;
    $('s-logo-preview').src = URL.createObjectURL(f);
    $('s-preview-logo').src = URL.createObjectURL(f);
    $('s-logo-info').innerHTML = `<b>${esc(f.name)}</b>`;
  }
});
$('btn-save-settings').addEventListener('click', async () => {
  const btn = $('btn-save-settings'); btn.disabled = true;
  try {
    let logoKey = (settings && settings.logoKey) || '';
    if (logoFile) {
      const buf = new Uint8Array(await logoFile.arrayBuffer());
      const r = await window.cinemora.uploadSmall(logoFile.name, 'logos', logoFile.type || 'image/png', buf);
      if (!r.ok) throw new Error((r.data && r.data.error) || 'Logo upload failed');
      logoKey = r.data.key; logoFile = null; $('s-logo-info').textContent = '';
    }
    await api('PUT', '/api/admin/settings', { appName: $('s-appname').value.trim() || 'CINEMORA', logoKey });
    toast('Settings saved — app name and logo updated for all users.', 'ok');
    await refresh();
  } catch (e) { toast('Save failed: ' + e.message, 'err'); }
  btn.disabled = false;
});

/* ---------- app update ---------- */
function renderUpdate() {
  if (!settings) return;
  const u = settings.update || {};
  $('u-version').value = u.version || '';
  $('u-whatsnew').value = u.whatsNew || '';
  $('u-link').value = u.downloadLink || '';
  if (u.posterUrl) { $('u-poster-preview').src = u.posterUrl; $('phone-poster').src = u.posterUrl; $('u-poster-info').textContent = 'Current poster'; }
  $('phone-appname').textContent = settings.appName || 'CINEMORA';
  $('phone-whatsnew').textContent = u.whatsNew || 'A new version is ready. Please update to continue watching.';
  $('update-state').innerHTML = u.active
    ? `<span class="live">● LIVE</span> — forced update ${esc(u.version)} is showing to users.`
    : '<span class="off">○ Off</span> — no update warning is showing.';
  $('btn-unpublish-update').classList.toggle('hidden', !u.active);
}
$('u-whatsnew').addEventListener('input', () =>
  $('phone-whatsnew').textContent = $('u-whatsnew').value || 'A new version is ready. Please update to continue watching.');
$('u-poster-btn').addEventListener('click', async () => {
  const f = await pickFile('image/*');
  if (f) {
    updatePosterFile = f;
    $('u-poster-preview').src = URL.createObjectURL(f);
    $('phone-poster').src = URL.createObjectURL(f);
    $('u-poster-info').innerHTML = `<b>${esc(f.name)}</b>`;
  }
});
$('phone-x').addEventListener('click', () => {
  const card = $('phone-card');
  card.classList.remove('shake'); void card.offsetWidth; card.classList.add('shake');
  if (navigator.vibrate) navigator.vibrate(120);
});
async function postUpdate(active) {
  let posterKey = (settings && settings.update && settings.update.posterKey) || '';
  if (active && updatePosterFile) {
    const buf = new Uint8Array(await updatePosterFile.arrayBuffer());
    const r = await window.cinemora.uploadSmall(updatePosterFile.name, 'update', updatePosterFile.type || 'image/jpeg', buf);
    if (!r.ok) throw new Error((r.data && r.data.error) || 'Poster upload failed');
    posterKey = r.data.key; updatePosterFile = null;
  } else if (active && !posterKey) {
    const buf = await window.cinemora.defaultPoster();
    const r = await window.cinemora.uploadSmall('cinemora-update.jpg', 'update', 'image/jpeg', buf);
    if (!r.ok) throw new Error((r.data && r.data.error) || 'Poster upload failed');
    posterKey = r.data.key;
  }
  await api('POST', '/api/admin/update', {
    active,
    version: $('u-version').value.trim(),
    whatsNew: $('u-whatsnew').value.trim(),
    downloadLink: $('u-link').value.trim(),
    posterKey
  });
}
$('btn-publish-update').addEventListener('click', async () => {
  if (!$('u-version').value.trim()) { toast('Write the new version number first, e.g. 1.1.0', 'err'); return; }
  if (!$('u-link').value.trim()) { toast('Paste the APK download link — the Update Now button opens it.', 'err'); return; }
  const btn = $('btn-publish-update'); btn.disabled = true;
  try {
    await postUpdate(true);
    toast('Update published — users will see the warning when they open the app 🔔', 'ok');
    await refresh();
  } catch (e) { toast('Publish failed: ' + e.message, 'err'); }
  btn.disabled = false;
});
$('btn-unpublish-update').addEventListener('click', async () => {
  try {
    await postUpdate(false);
    toast('Update warning turned off.', 'ok');
    await refresh();
  } catch (e) { toast('Failed: ' + e.message, 'err'); }
});

$('btn-reset-credit').addEventListener('click', async () => {
  if (!confirm("All users will have to earn credit again. Continue?")) return;
  const btn = $('btn-reset-credit'); btn.disabled = true;
  try {
    const s = await api('PUT', '/api/admin/settings', { creditEpoch: 'now' });
    settings = s;
    toast('Credit reset done at ' + new Date(Number(s.creditEpoch) || Date.now()).toLocaleString() + ' — users must earn credit again 🔔', 'ok');
    renderDashboard();
  } catch (e) { toast('Credit reset failed: ' + e.message, 'err'); }
  btn.disabled = false;
});

/* ---------- scheduler ---------- */
// All schedule times are picked and shown in Bangladesh (Asia/Dhaka,
// UTC+6, no DST) time and sent to the server as UTC ISO strings.
const DHAKA_OFFSET_MS = 6 * 60 * 60 * 1000;
const SCHEDULE_MAX_MS = 30 * 24 * 60 * 60 * 1000;
let schedItems = [];
let schedCounts = { pending: 0, scheduled: 0, published: 0, failed: 0 };
let schedFilter = 'all';
let schedLoaded = false;
const selectedDraftIds = new Set();

function dhakaLocalValue(ms) {
  const d = new Date(ms + DHAKA_OFFSET_MS);
  const p = n => String(n).padStart(2, '0');
  return d.getUTCFullYear() + '-' + p(d.getUTCMonth() + 1) + '-' + p(d.getUTCDate()) +
    'T' + p(d.getUTCHours()) + ':' + p(d.getUTCMinutes());
}
function dhakaLocalToIso(value) {
  const m = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/.exec(String(value || '').trim());
  if (!m) return null;
  const ms = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) - DHAKA_OFFSET_MS;
  return new Date(ms).toISOString();
}
function fmtDhaka(iso) {
  const d = new Date(iso);
  if (isNaN(d)) return String(iso || '');
  return d.toLocaleString('en-GB', {
    timeZone: 'Asia/Dhaka', day: 'numeric', month: 'short', year: 'numeric',
    hour: 'numeric', minute: '2-digit', hour12: true
  }) + ' (Dhaka)';
}
function setSchedulePickerRange(input) {
  if (!input) return;
  input.min = dhakaLocalValue(Date.now());
  input.max = dhakaLocalValue(Date.now() + SCHEDULE_MAX_MS);
}
function defaultScheduleValue() {
  // Tomorrow 8:00 PM Dhaka time.
  const nowDhaka = new Date(Date.now() + DHAKA_OFFSET_MS);
  const p = n => String(n).padStart(2, '0');
  const t = new Date(Date.UTC(nowDhaka.getUTCFullYear(), nowDhaka.getUTCMonth(), nowDhaka.getUTCDate() + 1));
  return t.getUTCFullYear() + '-' + p(t.getUTCMonth() + 1) + '-' + p(t.getUTCDate()) + 'T20:00';
}
// Returns an error string, or '' when the ISO time is usable.
function scheduleTimeError(iso) {
  const ms = Date.parse(iso || '');
  if (!iso || isNaN(ms)) return 'Schedule date + time thik kore dao.';
  if (ms <= Date.now()) return 'Schedule somoy future-e hote hobe — ekhonkar porer somoy dao (Dhaka time).';
  if (ms > Date.now() + SCHEDULE_MAX_MS + 5 * 60 * 1000)
    return 'Schedule agami 30 diner moddhe hote hobe.';
  return '';
}
function updateNavSchedCount() {
  const n = titles.filter(t => t.scheduleStatus === 'scheduled').length;
  const el = $('nav-sched-count');
  if (el) { el.textContent = n; el.classList.toggle('hidden', !n); }
}
function schedStatusOf(t) {
  if (['pending', 'scheduled', 'published', 'failed'].includes(t.scheduleStatus))
    return t.scheduleStatus;
  return t.published ? 'published' : 'pending';
}
const SCHED_LABEL = { pending: '⏳ Pending', scheduled: '🕐 Scheduled', published: '✅ Published', failed: '⚠ Failed' };

async function loadScheduler() {
  ['bulk-start', 'draft-start'].forEach(id => {
    const input = $(id);
    setSchedulePickerRange(input);
    if (input && !input.value) input.value = defaultScheduleValue();
  });
  const errBox = $('sched-error');
  try {
    const [data, content] = await Promise.all([
      api('GET', '/api/admin/scheduler'),
      api('GET', '/api/admin/content').catch(() => null)
    ]);
    schedItems = data.items || [];
    schedCounts = Object.assign({ pending: 0, scheduled: 0, published: 0, failed: 0 }, data.counts || {});
    if (!data.counts) schedItems.forEach(t => { schedCounts[schedStatusOf(t)]++; });
    if (content && content.titles) titles = content.titles;
    schedLoaded = true;
    errBox.classList.add('hidden');
  } catch (e) {
    schedItems = [];
    errBox.textContent = 'Scheduler load holo na: ' + e.message + ' — server update hole ekhane schedule list dekhabe.';
    errBox.classList.remove('hidden');
  }
  updateNavSchedCount();
  renderScheduler();
  renderDraftList();
}

function renderScheduler() {
  const chips = [['all', 'All', schedItems.length],
    ['pending', '⏳ Pending', schedCounts.pending],
    ['scheduled', '🕐 Scheduled', schedCounts.scheduled],
    ['published', '✅ Published', schedCounts.published],
    ['failed', '⚠ Failed', schedCounts.failed]];
  $('sched-chips').innerHTML = chips.map(([id, label, n]) =>
    `<button type="button" class="sched-chip${schedFilter === id ? ' active' : ''}" data-sched-filter="${id}">${label}<span class="cnt">${n || 0}</span></button>`).join('');
  $('sched-chips').querySelectorAll('[data-sched-filter]').forEach(b =>
    b.addEventListener('click', () => { schedFilter = b.dataset.schedFilter; renderScheduler(); }));

  const list = schedItems
    .filter(t => schedFilter === 'all' || schedStatusOf(t) === schedFilter)
    .sort((a, b) => (Date.parse(a.scheduledAt || '') || Infinity) - (Date.parse(b.scheduledAt || '') || Infinity));
  $('sched-empty').classList.toggle('hidden', list.length > 0 || !$('sched-error').classList.contains('hidden'));
  $('sched-list').innerHTML = list.map(t => {
    const st = schedStatusOf(t);
    return `<div class="sched-item">
      ${t.posterUrl ? `<img src="${esc(t.posterUrl)}" alt="">` : '<img alt="">'}
      <div class="grow">
        <div class="sched-title">${esc(t.title)} <span class="pill ${st}">${SCHED_LABEL[st]}</span></div>
        <div class="sched-meta">${esc(t.category || '')}${t.year ? ' · ' + esc(t.year) : ''}${t.genre ? ' · ' + esc(t.genre) : ''}
        ${t.scheduledAt ? `<br><span class="sched-when">🕐 Publish: ${esc(fmtDhaka(t.scheduledAt))}</span>` : '<br>Kono schedule somoy set kora nai.'}
        ${st === 'failed' && t.scheduleError ? `<div class="sched-error-box">⚠ ${esc(t.scheduleError)}</div>` : ''}</div>
        <div class="resched-row hidden" id="resched-${t.id}">
          <input type="datetime-local" step="60" id="resched-input-${t.id}"
            value="${t.scheduledAt && Date.parse(t.scheduledAt) > Date.now() ? dhakaLocalValue(Date.parse(t.scheduledAt)) : defaultScheduleValue()}">
          <button type="button" class="btn primary" data-resched-save="${t.id}">Save schedule</button>
          <button type="button" class="btn ghost" data-resched-cancel="${t.id}">Cancel</button>
        </div>
      </div>
      <div class="sched-actions">
        <button type="button" class="btn" data-sched-edit="${t.id}">✎ Edit</button>
        ${st !== 'published' ? `<button type="button" class="btn" data-resched="${t.id}">🕐 Reschedule</button>
        <button type="button" class="btn primary" data-publish-now="${t.id}">▶ Publish now</button>` : ''}
        <button type="button" class="btn" data-sched-del="${t.id}">🗑 Delete</button>
      </div>
    </div>`;
  }).join('');
  const findItem = id => schedItems.find(t => String(t.id) === String(id));
  $('sched-list').querySelectorAll('[data-sched-edit]').forEach(b =>
    b.addEventListener('click', () => {
      const full = titles.find(t => String(t.id) === b.dataset.schedEdit) || findItem(b.dataset.schedEdit);
      openEditor(full);
    }));
  $('sched-list').querySelectorAll('[data-sched-del]').forEach(b =>
    b.addEventListener('click', () => confirmDelete(findItem(b.dataset.schedDel))));
  $('sched-list').querySelectorAll('[data-resched]').forEach(b =>
    b.addEventListener('click', () => {
      const row = $('resched-' + b.dataset.resched);
      row.classList.toggle('hidden');
      setSchedulePickerRange($('resched-input-' + b.dataset.resched));
      if (!row.classList.contains('hidden')) $('resched-input-' + b.dataset.resched).focus();
    }));
  $('sched-list').querySelectorAll('[data-resched-cancel]').forEach(b =>
    b.addEventListener('click', () => $('resched-' + b.dataset.reschedCancel).classList.add('hidden')));
  $('sched-list').querySelectorAll('[data-resched-save]').forEach(b =>
    b.addEventListener('click', async () => {
      const iso = dhakaLocalToIso($('resched-input-' + b.dataset.reschedSave).value);
      const err = scheduleTimeError(iso);
      if (err) { toast(err, 'err'); return; }
      b.disabled = true;
      try {
        await api('POST', '/api/admin/scheduler/' + b.dataset.reschedSave + '/reschedule', { scheduledAt: iso });
        toast('Schedule set: ' + fmtDhaka(iso) + ' 🕐', 'ok');
        await refresh(); await loadScheduler();
      } catch (e) { toast('Reschedule holo na: ' + e.message, 'err'); b.disabled = false; }
    }));
  $('sched-list').querySelectorAll('[data-publish-now]').forEach(b =>
    b.addEventListener('click', async () => {
      const t = findItem(b.dataset.publishNow);
      const ok = await confirmModal('Publish "' + (t ? t.title : '') + '" now?',
        'Schedule somoy na ashle-o title-ta ekhoni app-e live hoye jabe.', 'Publish now');
      if (!ok) return;
      b.disabled = true;
      try {
        await api('POST', '/api/admin/scheduler/' + b.dataset.publishNow + '/publish-now', {});
        toast('"' + (t ? t.title : 'Title') + '" ekhon live 🎉', 'ok');
        await refresh(); await loadScheduler();
      } catch (e) { toast('Publish holo na: ' + e.message, 'err'); b.disabled = false; }
    }));
}
$('btn-sched-refresh').addEventListener('click', async () => { await loadScheduler(); toast('Scheduler refreshed ✓', 'ok'); });

/* ----- bulk import (JSON / CSV) ----- */
function parseCsv(text) {
  const rows = [];
  let row = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); cell = '';
      if (row.some(v => v.trim() !== '')) rows.push(row);
      row = [];
    } else cell += c;
  }
  row.push(cell);
  if (row.some(v => v.trim() !== '')) rows.push(row);
  if (rows.length < 2) throw new Error('CSV-te header + ontoto ekta row lagbe.');
  const head = rows[0].map(h => h.trim());
  return rows.slice(1).map(r => Object.fromEntries(head.map((h, i) => [h, (r[i] || '').trim()])));
}
function parseBulkText(text) {
  const trimmed = String(text || '').trim();
  if (!trimmed) throw new Error('Age JSON / CSV data paste koro ba file select koro.');
  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    const data = JSON.parse(trimmed);
    const items = Array.isArray(data) ? data : data.items;
    if (!Array.isArray(items) || !items.length)
      throw new Error('JSON-e title-er list (array) lagbe, jemon [{"title":"..."}].');
    return items;
  }
  return parseCsv(trimmed);
}
function normalizeScheduledAt(raw) {
  if (raw === null || raw === undefined || String(raw).trim() === '') return null;
  const s = String(raw).trim();
  // "2026-12-20 20:00" / "2026-12-20T20:00" (no timezone) = Dhaka time.
  if (/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2})?$/.test(s)) return dhakaLocalToIso(s);
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return dhakaLocalToIso(s + 'T20:00');
  const ms = Date.parse(s);
  return isNaN(ms) ? null : new Date(ms).toISOString();
}
function normalizeBulkItem(raw) {
  const get = (...keys) => {
    for (const k of keys) {
      const found = Object.keys(raw || {}).find(x => x.toLowerCase() === k.toLowerCase());
      if (found && raw[found] !== '' && raw[found] !== null && raw[found] !== undefined) return raw[found];
    }
    return undefined;
  };
  const catRaw = String(get('category') || 'Anime').trim().toLowerCase();
  const category = catRaw.startsWith('movie') ? 'Movies' : catRaw.startsWith('drama') ? 'Drama' : 'Anime';
  const num = v => { const n = Number(v); return v === undefined || isNaN(n) ? null : n; };
  const item = {
    title: String(get('title', 'name') || '').trim(),
    category,
    year: num(get('year')),
    genre: String(get('genre') || ''),
    rating: num(get('rating')),
    description: String(get('description', 'desc') || ''),
    scheduledAt: normalizeScheduledAt(get('scheduledAt', 'schedule', 'publishAt'))
  };
  ['posterKey', 'bannerKey', 'videoKey', 'videoUrl', 'episodes', 'versions',
   'featured', 'trending', 'newEpisodes', 'hot', 'top10'].forEach(k => {
    const v = get(k);
    if (v !== undefined) item[k] = (k === 'featured' || k === 'trending' || k === 'newEpisodes' || k === 'hot' || k === 'top10')
      ? (v === true || String(v).toLowerCase() === 'true' || String(v) === '1') : v;
  });
  return item;
}
function staggerMs(amountId, unitId) {
  const n = Math.max(0, Number($(amountId).value) || 0);
  return n * ($(unitId).value === 'days' ? 24 : 1) * 60 * 60 * 1000;
}
$('btn-bulk-file').addEventListener('click', async () => {
  const f = await pickFile('.json,.csv,.txt,application/json,text/csv');
  if (!f) return;
  $('bulk-text').value = await f.text();
  $('bulk-file-info').innerHTML = '<b>' + esc(f.name) + '</b> load hoyeche — ekhon Bulk import chapao.';
});
$('btn-bulk-example').addEventListener('click', () => {
  $('bulk-text').value = 'title,category,year,genre,rating,description,videoUrl,scheduledAt\n' +
    'Example Movie,Movies,2024,Action,8.5,Example description,https://example.com/movie.mp4,\n' +
    'Example Anime,Anime,2025,Adventure,9.0,Example description,https://example.com/ep1.mp4,';
  toast('Example boshe geche — nijer title diye bodle nao.');
});
$('btn-bulk-import').addEventListener('click', async () => {
  const btn = $('btn-bulk-import');
  const result = $('bulk-result');
  let items;
  try {
    items = parseBulkText($('bulk-text').value).map(normalizeBulkItem);
  } catch (e) { toast('Data pora gelo na: ' + e.message, 'err'); return; }
  const noTitle = items.findIndex(i => !i.title);
  if (noTitle >= 0) { toast('Row ' + (noTitle + 1) + '-e title nai — title diye abar try koro.', 'err'); return; }
  const override = $('bulk-override').checked;
  const baseIso = dhakaLocalToIso($('bulk-start').value);
  const stagger = staggerMs('bulk-stagger', 'bulk-stagger-unit');
  if ((override || items.some(i => !i.scheduledAt)) && !baseIso) {
    toast('First publish date + time dao (Dhaka time) — jeshob row-te scheduledAt nai, shegula oi somoy theke stagger hobe.', 'err');
    $('bulk-start').focus(); return;
  }
  let slot = 0;
  items.forEach(item => {
    if (override || !item.scheduledAt) {
      item.scheduledAt = new Date(Date.parse(baseIso) + slot * stagger).toISOString();
      slot++;
    }
  });
  const badTime = items.find(i => scheduleTimeError(i.scheduledAt));
  if (badTime) {
    toast('"' + badTime.title + '"-er schedule somoy thik nai: ' + scheduleTimeError(badTime.scheduledAt), 'err');
    return;
  }
  btn.disabled = true; btn.textContent = 'Import hocche…';
  try {
    const data = await api('POST', '/api/admin/scheduler/bulk', { items });
    const created = data.created || [];
    const failed = data.failed || [];
    result.classList.remove('hidden');
    result.innerHTML = '<b>✅ ' + created.length + ' ta title schedule hoyeche.</b>' +
      (failed.length ? '<br><span class="fail"><b>⚠ ' + failed.length + ' ta holo na:</b><br>' +
        failed.map(f => 'Row ' + ((f.index ?? 0) + 1) + ': ' + esc(f.error || 'unknown error')).join('<br>') + '</span>' : '');
    toast(created.length + ' ta title bulk schedule hoyeche 🕐', created.length ? 'ok' : 'err');
    await refresh(); await loadScheduler();
  } catch (e) {
    result.classList.remove('hidden');
    result.innerHTML = '<span class="fail"><b>Bulk import holo na:</b> ' + esc(e.message) + '</span>';
    toast('Bulk import holo na: ' + e.message, 'err');
  } finally { btn.disabled = false; btn.textContent = '⬆ Bulk import + schedule'; }
});

/* ----- schedule existing drafts (multi-select + stagger) ----- */
function draftTitles() {
  return titles.filter(t => !t.published && schedStatusOf(t) !== 'scheduled');
}
function renderDraftList() {
  const drafts = draftTitles();
  const alive = new Set(drafts.map(t => String(t.id)));
  [...selectedDraftIds].forEach(id => { if (!alive.has(id)) selectedDraftIds.delete(id); });
  $('draft-list').innerHTML = drafts.length ? drafts.map(t => `
    <label class="draft-item">
      <input type="checkbox" data-draft-check="${t.id}" ${selectedDraftIds.has(String(t.id)) ? 'checked' : ''}>
      ${t.posterUrl ? `<img src="${esc(t.posterUrl)}" alt="">` : '<img alt="">'}
      <span class="grow"><b>${esc(t.title)}</b><br><span class="muted">${esc(t.category || '')}${t.year ? ' · ' + esc(t.year) : ''} · ${epCount(t)} episode(s)</span></span>
      <span class="pill pending">⏳ Draft</span>
    </label>`).join('')
    : '<p class="muted">Kono draft nai — upload form-e Published off kore draft banano jay, ba bulk import koro.</p>';
  $('draft-list').querySelectorAll('[data-draft-check]').forEach(cb =>
    cb.addEventListener('change', () => {
      if (cb.checked) selectedDraftIds.add(cb.dataset.draftCheck);
      else selectedDraftIds.delete(cb.dataset.draftCheck);
      updateDraftSelectedInfo();
    }));
  updateDraftSelectedInfo();
}
function updateDraftSelectedInfo() {
  $('draft-selected-info').textContent = selectedDraftIds.size
    ? selectedDraftIds.size + ' ta draft select kora ache.'
    : 'Age draft select koro.';
}
$('btn-draft-schedule').addEventListener('click', async () => {
  const ids = [...selectedDraftIds];
  if (!ids.length) { toast('Age ontoto ekta draft select koro.', 'err'); return; }
  const baseIso = dhakaLocalToIso($('draft-start').value);
  if (!baseIso) { toast('First publish date + time dao (Dhaka time).', 'err'); $('draft-start').focus(); return; }
  const stagger = staggerMs('draft-stagger', 'draft-stagger-unit');
  const lastIso = new Date(Date.parse(baseIso) + (ids.length - 1) * stagger).toISOString();
  const err = scheduleTimeError(baseIso) || scheduleTimeError(lastIso);
  if (err) { toast(err, 'err'); return; }
  const btn = $('btn-draft-schedule');
  btn.disabled = true; btn.textContent = 'Schedule hocche…';
  let done = 0; const failures = [];
  for (let i = 0; i < ids.length; i++) {
    const iso = new Date(Date.parse(baseIso) + i * stagger).toISOString();
    try {
      await api('POST', '/api/admin/scheduler/' + ids[i] + '/reschedule', { scheduledAt: iso });
      done++;
    } catch (e) {
      const t = titles.find(x => String(x.id) === ids[i]);
      failures.push((t ? t.title : '#' + ids[i]) + ': ' + e.message);
    }
  }
  btn.disabled = false; btn.textContent = '🕐 Selected draft schedule koro';
  if (done) toast(done + ' ta draft schedule hoyeche — prothomta ' + fmtDhaka(baseIso) + ' 🕐', 'ok');
  if (failures.length) toast(failures.length + ' ta holo na: ' + failures.join(' · '), 'err');
  selectedDraftIds.clear();
  await refresh(); await loadScheduler();
});

/* ----- schedule field in the upload / edit form ----- */
function updateScheduleHint() {
  const input = $('f-scheduled-at');
  const hint = $('f-scheduled-hint');
  if (!input || !hint) return;
  setSchedulePickerRange(input);
  const iso = dhakaLocalToIso(input.value);
  if (!iso) { hint.textContent = ''; return; }
  const err = scheduleTimeError(iso);
  hint.textContent = err || ('🕐 Publish hobe: ' + fmtDhaka(iso) + ' — totodin app-e lukano thakbe.');
  if (!err) $('f-published').checked = true;
}
$('f-scheduled-at').addEventListener('change', updateScheduleHint);
$('btn-clear-schedule').addEventListener('click', () => {
  $('f-scheduled-at').value = '';
  updateScheduleHint();
});

/* ---------- metadata autofill ---------- */
let metaResults = [];
async function metaSearch() {
  const q = $('meta-q').value.trim() || $('f-title').value.trim();
  if (!q) { toast('Age nam likho, tarpor Search chapao.', 'err'); $('meta-q').focus(); return; }
  const btn = $('btn-meta-search'); btn.disabled = true; btn.textContent = 'Searching…';
  $('meta-results').innerHTML = '<p class="muted">Khujchi…</p>';
  try {
    const data = await api('GET', '/api/admin/metadata/search?q=' + encodeURIComponent(q) +
      '&category=' + encodeURIComponent(editorCategory));
    metaResults = data.results || [];
    if (data.tmdbKeySet) $('meta-hint').textContent = 'TMDB key set ache — movie/anime/drama sob auto hobe. ✅';
    $('meta-results').innerHTML = metaResults.length
      ? metaResults.map((r, i) => `<button type="button" class="meta-item" data-meta="${i}">
          ${r.posterUrl ? `<img src="${esc(r.posterUrl)}" alt="">` : '<img alt="">'}
          <span><b>${esc(r.title)}${r.year ? ' (' + r.year + ')' : ''}</b>
          <small>${esc(r.source)}${r.rating ? ' · ★ ' + r.rating : ''}${r.genre ? ' · ' + esc(r.genre) : ''}<br>Tap korlei sob boshe jabe</small></span>
        </button>`).join('')
      : '<p class="muted">Kichu pawa gelo na. Nam-er spelling check koro' +
        (editorCategory === 'Movies' && !data.tmdbKeySet ? ' — movie-r jonno Settings-e TMDB key lagbe.' : '.') + '</p>';
    $('meta-results').querySelectorAll('[data-meta]').forEach(b =>
      b.addEventListener('click', () => applyMeta(metaResults[+b.dataset.meta])));
  } catch (e) {
    $('meta-results').innerHTML = '';
    toast('Search holo na: ' + e.message, 'err');
  } finally { btn.disabled = false; btn.textContent = 'Search'; }
}
async function applyMeta(r) {
  if (!r) return;
  $('f-title').value = r.title || $('f-title').value;
  if (r.year) $('f-year').value = r.year;
  if (r.genre) $('f-genre').value = r.genre;
  if (r.rating) $('f-rating').value = r.rating;
  if (r.description) $('f-description').value = r.description;
  toast('Details boshe geche — poster/banner anchi…');
  try {
    if (r.posterUrl) {
      const p = await api('POST', '/api/admin/metadata/import-image', { url: r.posterUrl, folder: 'posters' });
      existing.posterKey = p.key; posterFile = null;
      $('poster-preview').src = p.url; $('poster-preview').classList.remove('hidden');
    }
    if (r.bannerUrl) {
      const b = await api('POST', '/api/admin/metadata/import-image', { url: r.bannerUrl, folder: 'banners' });
      existing.bannerKey = b.key; bannerFile = null;
      $('banner-preview').src = b.url; $('banner-preview').classList.remove('hidden');
    } else if (r.posterUrl && !existing.bannerKey) {
      toast('Banner pawa jayni — chaile nije wide chobi dao, na dile poster-i cholbe.');
    }
    $('meta-results').innerHTML = '';
    toast('Auto fill done ✅ Ekhon sudhu video file diye Upload chapao.', 'ok');
  } catch (e) { toast('Poster ana gelo na: ' + e.message + ' — nije chobi dao.', 'err'); }
}
$('btn-meta-search').addEventListener('click', metaSearch);
$('meta-q').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); metaSearch(); } });
$('btn-save-tmdb').addEventListener('click', async () => {
  const k = $('s-tmdb').value.trim();
  if (!k) { toast('Age TMDB key paste koro.', 'err'); return; }
  try {
    settings = await api('PUT', '/api/admin/settings', { tmdbApiKey: k });
    $('s-tmdb').value = '';
    $('tmdb-state').textContent = 'TMDB key set ache ✅ Movie auto-fill ekhon kaj korbe.';
    toast('TMDB key save hoyeche ✅', 'ok');
  } catch (e) { toast('Save holo na: ' + e.message, 'err'); }
});

resetEditor();
refresh();
$('btn-refresh').addEventListener('click', async () => { await refresh(); toast('Refreshed from server ✓', 'ok'); });
window.addEventListener('focus', () => refresh());
