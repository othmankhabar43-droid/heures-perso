/* AZ Tech Mania — scanner de fiche (OCR local, optionnel). Dépend d'app.js (state, week, save, render…) */
'use strict';
(function(){
const BASE = new URL('vendor/ocr/', document.baseURI).href;
let sheet = null, targetDay = 0, token = 0, photoURL = null, engine = null, engineP = null, tessLoaded = null;
const $s = (sel) => sheet.querySelector(sel);
const esc2 = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

// ---------- moteur OCR (Tesseract.js, 100 % local) ----------
function loadTess(){
  if (window.Tesseract) return Promise.resolve();
  if (tessLoaded) return tessLoaded;
  return tessLoaded = new Promise((res, rej) => { const s = document.createElement('script'); s.src = BASE + 'tesseract.min.js'; s.onload = res; s.onerror = () => { tessLoaded = null; rej(new Error('tesseract.js')); }; document.head.appendChild(s); });
}
let onProgress = null;
async function getEngine(){
  if (engine) return engine;
  if (engineP) return engineP;
  engineP = (async () => {
    await loadTess();
    const w = await Tesseract.createWorker(['eng', 'fra'], 1, {
      workerPath: BASE + 'worker.min.js', corePath: BASE + 'core', langPath: BASE + 'lang', gzip: false, workerBlobURL: false, cacheMethod: 'none',
      logger: m => { if (onProgress) onProgress(m); } });
    engine = w; return w;
  })().catch(e => { engineP = null; throw e; });
  return engineP;
}
window.__scanEngine = () => getEngine();

// ---------- image ----------
async function toBitmap(blob){
  if (window.createImageBitmap) { try { return await createImageBitmap(blob, { imageOrientation: 'from-image' }); } catch(e){} }
  return new Promise((res, rej) => { const u = URL.createObjectURL(blob), im = new Image(); im.onload = () => { res(im); }; im.onerror = rej; im.src = u; });
}
function preprocess(img, mode){
  const iw = img.width || img.naturalWidth, ih = img.height || img.naturalHeight;
  const longest = Math.max(iw, ih); let k = 1;
  if (longest > 2400) k = 2400 / longest; else if (longest < 1400) k = Math.min(2.5, 1400 / longest);
  const cv = document.createElement('canvas'); cv.width = Math.max(1, Math.round(iw * k)); cv.height = Math.max(1, Math.round(ih * k));
  const ctx = cv.getContext('2d', { willReadFrequently: true }); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height);
  ctx.drawImage(img, 0, 0, cv.width, cv.height);
  const im = ctx.getImageData(0, 0, cv.width, cv.height), d = im.data, n = cv.width * cv.height, g = new Uint8Array(n), hist = new Uint32Array(256);
  for (let i = 0, p = 0; i < n; i++, p += 4) { const v = (d[p] * 0.299 + d[p+1] * 0.587 + d[p+2] * 0.114) | 0; g[i] = v; hist[v]++; }
  let acc = 0, lo = 0, hi = 255; for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc >= n * 0.02) { lo = v; break; } }
  acc = 0; for (let v = 255; v >= 0; v--) { acc += hist[v]; if (acc >= n * 0.02) { hi = v; break; } }
  if (hi - lo < 40) { lo = 0; hi = 255; }
  // fond sombre (écran de pointeuse) : on inverse pour avoir du texte foncé sur fond clair
  let sum = 0; for (let i = 0; i < n; i += 7) sum += g[i]; const dark = (sum / Math.ceil(n / 7)) < 110;
  for (let i = 0, p = 0; i < n; i++, p += 4) {
    let v = Math.max(0, Math.min(255, (g[i] - lo) * 255 / (hi - lo))); if (dark) v = 255 - v;
    d[p] = d[p+1] = d[p+2] = v; d[p+3] = 255;
  }
  ctx.putImageData(im, 0, 0); return cv;
}

// ---------- feuille (UI) ----------
function build(){
  sheet = document.createElement('div'); sheet.className = 'scan-sheet'; sheet.hidden = true; sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-modal', 'true');
  sheet.innerHTML = `<div class="ss-card">
    <div class="ss-head"><h2></h2><button class="ss-x" type="button" data-act="cancel">✕</button></div>
    <div class="ss-step" data-step="choose"><p class="ss-sub"></p>
      <button class="btn primary small ss-take" type="button"></button>
      <button class="btn ss-pick" type="button"></button>
      <p class="note ss-hint"></p></div>
    <div class="ss-step" data-step="busy"><div class="ss-photo"><img alt=""><i class="ss-laser"></i></div><div class="ss-bar"><i></i></div><p class="ss-status"></p></div>
    <div class="ss-step" data-step="result"><div class="ss-photo small"><img alt=""></div><h3></h3><p class="ss-sub2"></p><div class="ss-rows"></div>
      <div class="row2 mt"><button class="btn" type="button" data-act="cancel"></button><button class="btn primary small" type="button" data-act="use"></button></div></div>
    <div class="ss-step" data-step="none"><div class="ss-photo small"><img alt=""></div><h3></h3><p class="ss-sub2"></p>
      <div class="row2 mt"><button class="btn" type="button" data-act="again"></button><button class="btn primary small" type="button" data-act="cancel"></button></div></div>
  </div>
  <input type="file" accept="image/*" capture="environment" class="ss-in" data-k="cam" hidden>
  <input type="file" accept="image/*" class="ss-in" data-k="pick" hidden>`;
  document.body.appendChild(sheet);
  sheet.addEventListener('click', e => { if (e.target === sheet) close(); });
  sheet.querySelectorAll('[data-act=cancel]').forEach(b => b.onclick = close);
  sheet.querySelector('[data-act=again]').onclick = () => step('choose');
  sheet.querySelector('[data-act=use]').onclick = useRows;
  $s('.ss-take').onclick = takePhoto;
  $s('.ss-pick').onclick = () => $s('input[data-k=pick]').click();
  sheet.querySelectorAll('.ss-in').forEach(i => i.addEventListener('change', () => { const f = i.files && i.files[0]; i.value = ''; if (f) handleBlob(f); }));
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && sheet && !sheet.hidden) close(); });
}
function label(){
  $s('.ss-head h2').textContent = t('scan.title'); $s('.ss-sub').textContent = t('scan.sub');
  $s('.ss-take').textContent = t('scan.take'); $s('.ss-pick').textContent = t('scan.pick'); $s('.ss-hint').textContent = t('scan.hint');
  sheet.querySelector('[data-step=result] h3').textContent = t('scan.found'); sheet.querySelector('[data-step=result] .ss-sub2').textContent = t('scan.foundSub');
  sheet.querySelector('[data-step=result] [data-act=cancel]').textContent = t('scan.cancel'); sheet.querySelector('[data-act=use]').textContent = t('scan.use');
  sheet.querySelector('[data-step=none] h3').textContent = t('scan.none'); sheet.querySelector('[data-step=none] .ss-sub2').textContent = t('scan.noneSub');
  sheet.querySelector('[data-act=again]').textContent = t('scan.again'); sheet.querySelector('[data-step=none] [data-act=cancel]').textContent = t('scan.manual');
}
function step(name){ sheet.querySelectorAll('.ss-step').forEach(s => { const on = s.dataset.step === name; s.hidden = !on; if (on) { s.classList.remove('in'); void s.offsetWidth; s.classList.add('in'); } }); sheet.dataset.state = name; }
function open(day){
  if (!sheet) build();
  targetDay = day; token++; label(); step('choose');
  sheet.hidden = false; sheet.classList.remove('enter'); void sheet.offsetWidth; sheet.classList.add('enter'); document.body.classList.add('pdf-open');
}
function close(){
  if (!sheet) return; token++; sheet.hidden = true; document.body.classList.remove('pdf-open');
  if (photoURL) { URL.revokeObjectURL(photoURL); photoURL = null; }
}
function setPhoto(blob){
  if (photoURL) URL.revokeObjectURL(photoURL);
  photoURL = URL.createObjectURL(blob);
  sheet.querySelectorAll('.ss-photo img').forEach(i => i.src = photoURL);
}

// ---------- prendre / choisir une photo ----------
async function takePhoto(){
  if (CAP && CAP.Plugins && CAP.Plugins.Camera) {
    try {
      const r = await CAP.Plugins.Camera.getPhoto({ quality: 92, resultType: 'dataUrl', source: 'CAMERA', correctOrientation: true, saveToGallery: false });
      if (r && r.dataUrl) { const b = await (await fetch(r.dataUrl)).blob(); handleBlob(b); }
      return;
    } catch(e){
      const m = String(e && (e.message || e));
      if (/cancel|User cancelled/i.test(m)) return;
      if (/permission|denied/i.test(m)) { toast(t('scan.perm')); return; }
      // sinon : repli sur le champ fichier
    }
  }
  $s('input[data-k=cam]').click();
}

// ---------- OCR ----------
async function handleBlob(blob){
  const my = ++token;
  setPhoto(blob); step('busy');
  const bar = $s('.ss-bar i'), status = $s('.ss-status');
  const setP = (p, txt) => { bar.style.transform = `scaleX(${Math.max(.04, Math.min(1, p))})`; status.textContent = txt; };
  setP(.05, t('scan.reading'));
  try {
    const img = await toBitmap(blob);
    if (my !== token) return;
    setP(.1, t('scan.loadingEngine'));
    onProgress = m => { if (my !== token) return;
      if (/loading|initializ/.test(m.status)) setP(.1 + .25 * (m.progress || 0), t('scan.loadingEngine'));
      else if (m.status === 'recognizing text') setP(.4 + .55 * (m.progress || 0), t('scan.recognizing')); };
    const w = await getEngine();
    if (my !== token) return;
    setP(.4, t('scan.recognizing'));
    const opts = { weekMonday: parseIso(state.current), today: new Date() };
    let text = '', parsed = { rows: [] };
    for (const pass of [{ psm: '3', mode: 'gray' }, { psm: '6', mode: 'gray' }, { psm: '11', mode: 'gray' }]) {
      await w.setParameters({ tessedit_pageseg_mode: pass.psm, preserve_interword_spaces: '1' });
      const { data } = await w.recognize(preprocess(img, pass.mode));
      if (my !== token) return;
      text = data.text; parsed = SlipParse.parseSlip(text, opts);
      if (parsed.rows.length) break;
    }
    window.__lastScanText = text;
    if (my !== token) return;
    setP(1, '');
    if (!parsed.rows.length) { step('none'); return; }
    showRows(parsed.rows);
  } catch(e){
    console.error(e); if (my !== token) return;
    toast(t('scan.error')); step('none');
  }
}

// ---------- confirmation ----------
let rows = [];
function showRows(found){
  const used = new Set();
  rows = found.map((r, i) => {
    let day = r.day !== null && r.day <= 4 ? r.day : null;
    if (day === null && !r.weekend && i === 0) day = targetDay;
    if (day !== null && used.has(day)) day = null; if (day !== null) used.add(day);
    return { day, start: r.start, end: r.end, on: day !== null && !r.otherWeekOnly, weekend: r.weekend, otherWeek: r.otherWeek, detected: r.day !== null };
  });
  drawRows(); step('result');
}
function drawRows(){
  const wk = week(), box = $s('.ss-rows');
  box.innerHTML = rows.map((r, i) => {
    const cur = r.day !== null ? wk.days[r.day] : null;
    const hrs = spanMin(r.start, r.end);
    const notes = [];
    if (r.weekend) notes.push(t('scan.weekend'));
    if (r.otherWeek) notes.push(t('scan.otherWeek'));
    if (cur && (cur.start || cur.end)) notes.push(t('scan.replace', cur.start || '–', cur.end || '–'));
    if (r.start && !r.end) notes.push(t('scan.noEnd'));
    return `<div class="ss-row${r.on ? ' on' : ''}" style="--i:${i}" data-i="${i}">
      <label class="ss-chk"><input type="checkbox" ${r.on ? 'checked' : ''}><span></span></label>
      <select class="ss-day" aria-label="${esc2(t('scan.day'))}"><option value="">${esc2(t('scan.noDay'))}</option>${DAYS_L[LANG].map((n, d) => `<option value="${d}"${r.day === d ? ' selected' : ''}>${esc2(n)}</option>`).join('')}</select>
      <div class="ss-times"><label><small>${esc2(t('scan.start'))}</small><input type="time" class="ss-s" value="${r.start || ''}"></label>
        <label><small>${esc2(t('scan.end'))}</small><input type="time" class="ss-e" value="${r.end || ''}"></label>
        <b class="ss-hrs">${hrs !== null ? fmtHM(hrs) : '—'}</b></div>
      ${notes.length ? `<p class="ss-note">${notes.map(esc2).join(' · ')}</p>` : ''}</div>`;
  }).join('');
  box.querySelectorAll('.ss-row').forEach(el => {
    const r = rows[+el.dataset.i];
    const upd = () => { const h = spanMin(r.start, r.end); el.querySelector('.ss-hrs').textContent = h !== null ? fmtHM(h) : '—'; bump(el.querySelector('.ss-hrs'), 1.15); };
    el.querySelector('.ss-chk input').onchange = e => { r.on = e.target.checked; el.classList.toggle('on', r.on); };
    el.querySelector('.ss-day').onchange = e => { r.day = e.target.value === '' ? null : +e.target.value; if (r.day !== null) { r.on = true; r.weekend = false; } drawRows(); };
    el.querySelector('.ss-s').oninput = e => { r.start = e.target.value; upd(); };
    el.querySelector('.ss-e').oninput = e => { r.end = e.target.value; upd(); };
  });
}
function useRows(){
  const sel = rows.filter(r => r.on && r.day !== null && r.start);
  if (!sel.length) { toast(t('scan.nothingChecked')); return; }
  const wk = week();
  sel.forEach(r => {
    const d = wk.days[r.day]; d.start = r.start; if (r.end) d.end = r.end;
    const m = spanMin(d.start, d.end); if (m !== null) { d.h = Math.floor(m / 60); d.m = m % 60; }
  });
  save(); close(); render();
  const cards = document.querySelectorAll('#days .day');
  sel.forEach(r => { const c = cards[r.day]; if (c) { c.classList.remove('flash'); void c.offsetWidth; c.classList.add('flash'); } });
  if (cards[sel[0].day]) cards[sel[0].day].scrollIntoView({ behavior: reduceMotion() ? 'auto' : 'smooth', block: 'center' });
  toast(t('scan.filled'));
}

window.Scan = { open, close, relabel(){ if (sheet) { label(); if (sheet.dataset.state === 'result') drawRows(); } } };
})();
