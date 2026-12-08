'use strict';
// Capacitor (APK Android) ? : même clé de données que l'ancien APK ('heures-app-v1'); le site garde 'heures-perso-v1'
const CAP = window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform() ? window.Capacitor : null;
const KEY = CAP ? 'heures-app-v1' : 'heures-perso-v1';
const DAYS = ['Lundi','Mardi','Mercredi','Jeudi','Vendredi'];
const DEFAULT_JOBS = [
  {id:'lona', label:'Lona', color:'#007e6e'},
  {id:'papers', label:'Papers', color:'#2563eb'},
  {id:'papersPremium', label:'Papers premium', color:'#7c3aed'},
  {id:'oneSheet', label:'One sheet', color:'#ea580c'},
  {id:'spectaculaire', label:'Spectaculaire', color:'#db2777'},
  {id:'spectaculaireGrua', label:'Spectaculaire (grua)', color:'#b45309'},
  {id:'structures', label:'Structures', color:'#f4da00'},
  {id:'structureSides', label:'Installation structures (côtés)', color:'#84cc16'},
  {id:'scrap', label:'Scrap', color:'#64748b'},
];
const PALETTE = ['#0891b2','#65a30d','#9333ea','#e11d48','#0d9488','#ca8a04','#4f46e5','#c2410c'];
const DEFAULT_SETTINGS = { name: '', overFrom: 24 };
const MOIS_NOW = () => MONTHS_L[LANG];
const reduceMotion = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- dates ----------
const pad = n => String(n).padStart(2,'0');
const iso = d => `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const parseIso = s => { const [y,m,d] = s.split('-').map(Number); return new Date(y, m-1, d); };
function mondayOf(d){ const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate()-((x.getDay()+6)%7)); return x; }
const addDays = (d,n) => { const x = new Date(d); x.setDate(x.getDate()+n); return x; };
const fmtShort = d => d.toLocaleDateString(LOCALE_L[LANG],{day:'numeric',month:'short'}).replace(/[\u202f\u00a0]/g,' ');
const fmtLong = d => `${d.getDate()} ${MOIS_NOW()[d.getMonth()]}${LANG==='es'?' de':''} ${d.getFullYear()}`;
function rangeText(mon){ const fri = addDays(mon,4); return `${mon.getDate()} ${MOIS_NOW()[mon.getMonth()]}${mon.getFullYear()!==fri.getFullYear()?' '+mon.getFullYear():''} ${t('week.to')} ${fmtLong(fri)}`; }
const fmtHM = min => { min = Math.max(0, Math.round(min)); return `${Math.floor(min/60)} h ${pad(min%60)}`; };

// ---------- colors ----------
const hexRgb = h => { h = h.replace('#',''); if (h.length===3) h = h.split('').map(c=>c+c).join(''); return [0,2,4].map(i => parseInt(h.substr(i,2),16)); };
const onColor = h => { const [r,g,b] = hexRgb(h); return (0.299*r + 0.587*g + 0.114*b) > 165 ? '#171b1d' : '#ffffff'; };
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

// ---------- storage + migration ----------
function load(){ try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch(e){ return null; } }
let state = load() || { current: iso(mondayOf(new Date())), weeks: {} };
if (!state.weeks) state.weeks = {};
if (!state.current) state.current = iso(mondayOf(new Date()));
state.settings = Object.assign({}, DEFAULT_SETTINGS, state.settings || {});
delete state.settings.extraFrom; // migrate: former 24 h threshold is ignored
if (!Array.isArray(state.settings.jobs) || !state.settings.jobs.length) {
  // v1/v2 -> v3: default job list (old ids kept, so counts are preserved) + new "Structures"
  state.settings.jobs = DEFAULT_JOBS.map(j => ({...j}));
}
// v3 -> v4: add new default job "Scrap" (once)
if ((state.version||0) < 4 && !state.settings.jobs.some(j => j.id === 'scrap')) {
  state.settings.jobs.push({...DEFAULT_JOBS.find(j => j.id === 'scrap')});
}
// APK seulement : seuil des heures supp. passé de 40 h à 24 h (une fois)
if (CAP && (state.version||0) < 5 && state.settings.overFrom === 40) state.settings.overFrom = 24;
// add "Installation structures (côtés)" right after "Structures" for existing users (once)
if ((state.version||0) < (CAP ? 6 : 5) && !state.settings.jobs.some(j => j.id === 'structureSides')) {
  const nj = {...DEFAULT_JOBS.find(j => j.id === 'structureSides')};
  const at = state.settings.jobs.findIndex(j => j.id === 'structures');
  if (at >= 0) state.settings.jobs.splice(at + 1, 0, nj); else state.settings.jobs.push(nj);
}
state.version = CAP ? 6 : 5;
const S = () => state.settings;
const JOBS = () => S().jobs;
const jobLabel = j => (LANG === 'es' && typeof JOB_ES !== 'undefined' && JOB_ES[j.id] && j.label === JOB_ES[j.id][0]) ? JOB_ES[j.id][1] : j.label;
const userName = () => (S().name || '').trim();
function save(){ localStorage.setItem(KEY, JSON.stringify(state)); }
save();
function emptyDay(){ return { h:0, m:0, jobs:{} }; }
function week(){
  let w = state.weeks[state.current];
  if (!w) w = state.weeks[state.current] = { days: DAYS.map(emptyDay) };
  w.days.forEach(d => { d.jobs = d.jobs || {}; });
  return w;
}
// start/end "HH:MM" -> minutes worked (handles past-midnight), null if incomplete
function spanMin(a, b){
  if (!a || !b) return null;
  const [ah,am] = a.split(':').map(Number), [bh,bm] = b.split(':').map(Number);
  let m = (bh*60+bm) - (ah*60+am); if (m < 0) m += 1440;
  return m;
}
const dayMin = d => (Number(d.h)||0)*60 + (Number(d.m)||0);
function totals(w){
  const t = { min: 0, jobs: {} };
  JOBS().forEach(j => t.jobs[j.id] = 0);
  w.days.forEach(d => { t.min += dayMin(d); JOBS().forEach(j => t.jobs[j.id] += Number(d.jobs[j.id])||0); });
  const b = Math.max(0, (Number(S().overFrom)||0) * 60);
  t.over = Math.max(0, t.min - b);
  t.b = b;
  return t;
}

// ---------- UI helpers ----------
const $ = s => document.querySelector(s);
function toast(msg){ const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), 2600); }
function retrigger(el, cls){ el.classList.remove('pop','popdown'); void el.offsetWidth; el.classList.add(cls); }
function countTo(el, to, fmt){
  const from = Number(el.dataset.val || 0); el.dataset.val = to;
  if (reduceMotion() || from === to) { el.textContent = fmt(to); return; }
  const t0 = performance.now(), dur = 650;
  cancelAnimationFrame(el._raf); bump(el.closest('.tile') || el, 1.05);
  const step = now => { const p = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1-p, 3);
    el.textContent = fmt(from + (to - from) * e); if (p < 1) el._raf = requestAnimationFrame(step); };
  el._raf = requestAnimationFrame(step);
}
const fmtInt = v => String(Math.round(v));
const SPRING = 'cubic-bezier(.2,1.7,.4,1)', EASE_OUT = 'cubic-bezier(.2,.8,.2,1)';
// spring-like scale "bump" (transform only, WAAPI); skipped with reduced motion
function bump(el, amt = 1.12){
  if (!el || !el.animate || reduceMotion()) return;
  if (el._bump) el._bump.cancel();
  el._bump = el.animate([{transform:'scale(1)'},{transform:`scale(${amt})`,offset:.35},{transform:'scale(.97)',offset:.65},{transform:'scale(1)'}], {duration:360, easing:'ease-out'});
}
// number roll: new value slides in from below (up) or above (down) with a springy ease
function roll(q, value, dir){
  const n = q.firstElementChild; n.textContent = value;
  if (reduceMotion() || !n.animate) return;
  if (n._roll) n._roll.cancel();
  n._roll = n.animate([{transform:`translateY(${dir>0?58:-58}%)`,opacity:0},{transform:'translateY(0)',opacity:1}], {duration:300, easing:SPRING});
  bump(q, dir > 0 ? 1.28 : .82);
}
// haptic feel: vibrate on Android; on iOS Safari 17.4+ a hidden switch checkbox gives a light tap (best-effort)
function haptic(){
  try { if (navigator.vibrate) { navigator.vibrate(8); return; } const l = $('#hapt'); if (l) l.click(); } catch(e){}
}
// ripple + press feedback on every button
document.addEventListener('pointerdown', e => {
  const b = e.target.closest && e.target.closest('.btn,.step,.icon-btn,.mini');
  if (!b || b.disabled) return;
  haptic();
  if (reduceMotion()) return;
  const r = b.getBoundingClientRect(), size = Math.max(r.width, r.height) * 2.1;
  const sp = document.createElement('span'); sp.className = 'rip';
  sp.style.cssText = `width:${size}px;height:${size}px;left:${e.clientX - r.left - size/2}px;top:${e.clientY - r.top - size/2}px`;
  b.appendChild(sp); sp.addEventListener('animationend', () => sp.remove());
}, {passive:true});

// ---------- render ----------
let slideDir = '', prevReached = null;
function render(){
  const mon = parseIso(state.current), w = week();
  $('#weekRange').textContent = t('week.of', fmtShort(mon), fmtShort(addDays(mon,4)), addDays(mon,4).getFullYear());
  $('#weekPicker').value = state.current;
  $('#userName').textContent = userName() || t('week.enterName');
  const todayIso = iso(new Date());
  const main = $('#days'); main.innerHTML = '';
  main.className = slideDir; slideDir = '';
  w.days.forEach((d, i) => {
    const date = addDays(mon, i), isToday = iso(date) === todayIso;
    const card = document.createElement('section');
    card.className = 'card day' + (isToday ? ' today' : '') + (main.className ? '' : ' enter');
    card.style.setProperty('--i', i);
    card.innerHTML = `
      <div class="dayhead"><h2>${DAYS_L[LANG][i]}${isToday ? `<span class="badge">${t('day.today')}</span>` : ''}</h2>
        <span><span class="date">${fmtLong(date)}</span><span class="daytot">${fmtHM(dayMin(d))}</span></span></div>
      <div class="hours times"><span class="lbl">${t('day.start')}</span>
        <input type="time" data-t="start" value="${d.start||''}"><span class="lbl lbl2">${t('day.end')}</span>
        <input type="time" data-t="end" value="${d.end||''}"></div>
      <div class="scanrow"><button type="button" class="scan-pill" data-scan="${i}">${t('scan.pill')}</button></div>
      <div class="hours"><span class="lbl">${t('day.hours')}</span>
        <input type="number" inputmode="numeric" min="0" max="24" data-f="h" value="${d.h||''}" placeholder="0"><span class="u">h</span>
        <input type="number" inputmode="numeric" min="0" max="59" data-f="m" value="${d.m||''}" placeholder="00"><span class="u">${t('day.min')}</span></div>
      <div class="jobs">${JOBS().map(j => `
        <div class="job${(d.jobs[j.id]||0) > 0 ? ' on' : ''}" style="--c:${j.color};--on:${onColor(j.color)}"><span class="name">${esc(jobLabel(j))}</span>
          <button class="step" data-j="${j.id}" data-d="-1" aria-label="${t('day.minus')} ${esc(jobLabel(j))}">−</button>
          <span class="qty" data-q="${j.id}"><span class="qn">${d.jobs[j.id]||0}</span></span>
          <button class="step plus" data-j="${j.id}" data-d="1" aria-label="${t('day.plus')} ${esc(jobLabel(j))}">+</button></div>`).join('')}
      </div>`;
    card.querySelector('.scan-pill').onclick = () => window.Scan && Scan.open(i);
    const hIn = card.querySelector('[data-f="h"]'), mIn = card.querySelector('[data-f="m"]');
    card.querySelectorAll('input[type="time"]').forEach(inp => inp.addEventListener('change', () => {
      d[inp.dataset.t] = inp.value; 
      const mins = spanMin(d.start, d.end);
      if (mins !== null) {
        d.h = Math.floor(mins/60); d.m = mins%60;
        hIn.value = d.h || ''; mIn.value = d.m || '';
      }
      save();
      card.querySelector('.daytot').textContent = fmtHM(dayMin(d)); bump(card.querySelector('.daytot'), 1.15);
      updateSummary();
    }));
    card.querySelectorAll('input[type="number"]').forEach(inp => inp.addEventListener('input', () => {
      let v = parseInt(inp.value, 10); if (isNaN(v) || v < 0) v = 0;
      const max = inp.dataset.f === 'h' ? 24 : 59; if (v > max) { v = max; inp.value = v; }
      d[inp.dataset.f] = v; save();
      card.querySelector('.daytot').textContent = fmtHM(dayMin(d)); bump(card.querySelector('.daytot'), 1.12);
      updateSummary();
    }));
    card.querySelectorAll('.step').forEach(b => b.addEventListener('click', () => {
      const id = b.dataset.j, delta = Number(b.dataset.d), before = Number(d.jobs[id])||0;
      d.jobs[id] = Math.max(0, before + delta);
      const q = card.querySelector(`[data-q="${id}"]`);
      if (d.jobs[id] !== before) { roll(q, d.jobs[id], delta); q.closest('.job').classList.toggle('on', d.jobs[id] > 0); }
      else bump(b, .9);
      save(); updateSummary();
    }));
    main.appendChild(card);
  });
  prevReached = null; buildSummary(); updateSummary();
  const wd = new Date().getDay(), endOfWeek = wd === 5 || wd === 6 || wd === 0;
  const isCur = state.current === iso(mondayOf(new Date()));
  $('#pdfBtn').classList.toggle('friday', endOfWeek && isCur);
  $('#pdfBtn').textContent = endOfWeek && isCur ? t('pdf.btnFriday') : t('pdf.btn');
}

const RING_R = 50, RING_C = 2 * Math.PI * RING_R;
function buildSummary(){
  const s = S();
  $('#summary').innerHTML = `<h2>${t('sum.title')}</h2>
    <div class="sumgrid">
      <div class="tile total glow" style="--i:0"><div class="k">${t('sum.total')}</div><div class="v" id="vTotal">0 h 00</div></div>
      <div class="tile over" id="tOver" style="--i:1"><div class="k">${t('sum.over', s.overFrom)}</div><div class="v" id="vOver">0 h 00</div></div>
      <div class="goal" id="goal" style="--i:2">
        <div class="ringwrap" id="ringWrap">
          <svg viewBox="0 0 120 120" aria-hidden="true">
            <circle class="rtrack" cx="60" cy="60" r="${RING_R}"/>
            <circle class="rfill" id="rFill" cx="60" cy="60" r="${RING_R}" stroke-dasharray="${RING_C.toFixed(2)}" stroke-dashoffset="${RING_C.toFixed(2)}"/>
            <circle class="rover" id="rOver" cx="60" cy="60" r="${RING_R}" stroke-dasharray="${RING_C.toFixed(2)}" stroke-dashoffset="${RING_C.toFixed(2)}"/>
          </svg>
          <div class="rcenter"><b id="rPct">0 %</b><small>${t('sum.of', s.overFrom)}</small></div>
        </div>
        <div class="gtext"><div class="gk">${t('sum.goal')}</div><div class="gv" id="gMsg">—</div><div class="gs" id="gSub"></div></div>
      </div>
      ${JOBS().map((j,i) => `<div class="tile job-t" style="--c:${j.color};--i:${i+3}"><div class="k">${esc(jobLabel(j))}</div><div class="v" data-t="${j.id}">0</div></div>`).join('')}
    </div>`;
  $('#summary').querySelectorAll('.v').forEach(v => v.dataset.val = 0);
  $('#rPct').dataset.val = 0;
}
const t_ = (...a) => t(...a);
function updateSummary(){
  const t = totals(week());
  countTo($('#vTotal'), t.min, fmtHM);
  countTo($('#vOver'), t.over, fmtHM);
  $('#tOver').classList.toggle('glow', t.over > 0);
  JOBS().forEach(j => { const el = $(`[data-t="${j.id}"]`); if (el) countTo(el, t.jobs[j.id], fmtInt); });
  // progress ring toward the overtime threshold (overFrom, 24 h by default); overtime wraps around in red
  const b = t.b, frac = b > 0 ? Math.min(1, t.min / b) : (t.min > 0 ? 1 : 0), ofrac = b > 0 ? Math.min(1, t.over / b) : (t.over > 0 ? 1 : 0);
  $('#rFill').style.strokeDashoffset = (RING_C * (1 - frac)).toFixed(2);
  $('#rOver').style.strokeDashoffset = (RING_C * (1 - ofrac)).toFixed(2);
  countTo($('#rPct'), b > 0 ? t.min / b * 100 : 0, v => Math.round(v) + ' %');
  const reached = b > 0 ? t.min >= b : false, over = t.over > 0;
  const g = $('#goal'); g.classList.toggle('done', reached && !over); g.classList.toggle('over', over);
  const nb = x => x.replace(/ /g, '\u00a0');
  $('#gMsg').textContent = over ? t_('sum.overMsg', nb(fmtHM(t.over))) : reached ? t_('sum.reached') : t_('sum.left', nb(fmtHM(b - t.min)));
  $('#gSub').textContent = over ? t_('sum.beyond', S().overFrom) : reached ? t_('sum.done', S().overFrom) : t_('sum.on', fmtHM(t.min), fmtHM(b));
  if (prevReached !== null && reached && !prevReached) celebrate();
  prevReached = reached;
}
function celebrate(){
  const w = $('#ringWrap'); w.classList.remove('hit'); void w.offsetWidth; w.classList.add('hit');
  bump(w, 1.12); confetti(); toast(t_('sum.hit', S().overFrom));
  try { if (navigator.vibrate) navigator.vibrate([12, 40, 18]); } catch(e){}
}

function goWeek(mon, dir){
  const wr = $('#weekRange'); if (wr.animate && !reduceMotion()) wr.animate([{transform:`translateX(${dir==='slide-l'?-22:22}px)`,opacity:0},{transform:'none',opacity:1}], {duration:380, easing:EASE_OUT});
  state.current = iso(mondayOf(mon)); save(); slideDir = reduceMotion() ? '' : dir; render(); window.scrollTo({top:0, behavior: reduceMotion() ? 'auto' : 'smooth'}); }
$('#prevWeek').onclick = () => goWeek(addDays(parseIso(state.current), -7), 'slide-l');
$('#nextWeek').onclick = () => goWeek(addDays(parseIso(state.current), 7), 'slide-r');
$('#weekPicker').onchange = e => { if (e.target.value) goWeek(parseIso(e.target.value), e.target.value < state.current ? 'slide-l' : 'slide-r'); };
$('#newWeekBtn').onclick = () => {
  const next = addDays(parseIso(state.current), 7);
  if (!confirm(t('conf.newWeek', rangeText(next)))) return;
  goWeek(next, 'slide-r'); toast(t('toast.newWeek'));
};
$('#resetBtn').onclick = () => {
  if (!confirm(t('conf.reset'))) return;
  state.weeks[state.current] = { days: DAYS.map(emptyDay) }; save(); render(); toast(t('toast.reset'));
};

// ---------- settings ----------
let draftJobs = [];
function renderJobEditor(anim){
  const ed = $('#jobEditor');
  ed.innerHTML = draftJobs.map((j,i) => `<div class="jrow${anim === 'all' || (anim === 'last' && i === draftJobs.length-1) ? ' rin' : ''}" style="--i:${anim === 'all' ? Math.min(i, 12) : 0}" data-i="${i}">
      <input type="color" value="${j.color}" aria-label="${t('job.color')}">
      <input type="text" value="${esc(j.label)}" placeholder="${t('job.name')}" maxlength="30">
      <button class="mini" data-a="up" aria-label="${t('job.up')}" ${i===0?'disabled':''}>↑</button>
      <button class="mini" data-a="down" aria-label="${t('job.down')}" ${i===draftJobs.length-1?'disabled':''}>↓</button>
      <button class="mini del" data-a="del" aria-label="${t('job.del')}">✕</button></div>`).join('') || `<p class="note">${t('job.none')}</p>`;
  ed.querySelectorAll('.jrow').forEach(row => {
    const i = Number(row.dataset.i);
    row.querySelector('input[type=color]').oninput = e => { draftJobs[i].color = e.target.value; };
    row.querySelector('input[type=text]').oninput = e => { draftJobs[i].label = e.target.value; };
    row.querySelectorAll('.mini').forEach(b => b.onclick = () => {
      const a = b.dataset.a;
      if (a === 'up' && i > 0) [draftJobs[i-1], draftJobs[i]] = [draftJobs[i], draftJobs[i-1]];
      if (a === 'down' && i < draftJobs.length-1) [draftJobs[i+1], draftJobs[i]] = [draftJobs[i], draftJobs[i+1]];
      if (a === 'del') { if (!confirm(t('job.confirmDel', draftJobs[i].label))) return; draftJobs.splice(i,1); }
      renderJobEditor();
    });
  });
}
function openSettings(){
  $('#setName').value = S().name; $('#setOver').value = S().overFrom;
  draftJobs = JOBS().map(j => ({...j})); renderJobEditor('all');
  $('#settings').hidden = false; $('#settings').classList.remove('enter'); void $('#settings').offsetWidth; $('#settings').classList.add('enter');
  window.scrollTo({top:0});
}
$('#settingsBtn').onclick = () => { if ($('#settings').hidden) openSettings(); else $('#settings').hidden = true; };
$('#setCancel').onclick = () => { $('#settings').hidden = true; };
$('#addJob').onclick = () => {
  const used = new Set(draftJobs.map(j => j.color));
  draftJobs.push({ id: 'job_' + Date.now().toString(36), label: '', color: PALETTE.find(c => !used.has(c)) || PALETTE[draftJobs.length % PALETTE.length] });
  renderJobEditor('last'); const inputs = $('#jobEditor').querySelectorAll('input[type=text]'); inputs[inputs.length-1].focus();
};
$('#resetJobs').onclick = () => {
  if (!confirm(t('job.confirmReset'))) return;
  draftJobs = DEFAULT_JOBS.map(j => ({...j})); renderJobEditor('all');
};
$('#setSave').onclick = () => {
  let ov = parseFloat($('#setOver').value);
  if (isNaN(ov) || ov < 0) ov = 24;
  const jobs = draftJobs.map(j => ({...j, label: j.label.trim()})).filter(j => j.label);
  state.settings = { name: $('#setName').value.trim().slice(0,60), overFrom: ov, jobs };
  save(); $('#settings').hidden = true; render(); toast(t('toast.settings'));
};

// ---------- confetti (canvas, ~2 s) ----------
function confetti(){
  if (reduceMotion()) return;
  const c = $('#confetti'), ctx = c.getContext('2d'), dpr = Math.min(2, window.devicePixelRatio || 1);
  c.width = innerWidth * dpr; c.height = innerHeight * dpr; ctx.scale(dpr, dpr);
  const cols = ['#f4da00','#007e6e','#16a34a','#dc2626','#2563eb','#ffffff', ...JOBS().map(j => j.color)];
  const P = Array.from({length: 140}, () => ({ x: innerWidth/2, y: innerHeight*0.75, vx: (Math.random()-0.5)*14, vy: -Math.random()*16-6,
    s: Math.random()*7+4, r: Math.random()*6, vr: (Math.random()-0.5)*0.4, c: cols[Math.floor(Math.random()*cols.length)] }));
  const t0 = performance.now();
  (function frame(now){
    const el = now - t0; ctx.clearRect(0,0,innerWidth,innerHeight);
    P.forEach(p => { p.vy += 0.42; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.r += p.vr;
      ctx.save(); ctx.translate(p.x,p.y); ctx.rotate(p.r); ctx.globalAlpha = Math.max(0, 1 - el/2200); ctx.fillStyle = p.c; ctx.fillRect(-p.s/2,-p.s/4,p.s,p.s/2); ctx.restore(); });
    if (el < 2200) requestAnimationFrame(frame); else ctx.clearRect(0,0,innerWidth,innerHeight);
  })(t0);
}

// ---------- PDF ----------
let logoData = null;
(function preloadLogo(){
  const img = new Image(); img.onload = () => { try { const cv = document.createElement('canvas'); cv.width = cv.height = 160;
    cv.getContext('2d').drawImage(img,0,0,160,160); logoData = cv.toDataURL('image/png'); } catch(e){} }; img.src = 'assets/logo-160.png';
})();
// ---------- PDF = espagnol uniquement (l'interface de l'app reste en français) ----------
const DIAS_ES = ['Lunes','Martes','Miércoles','Jueves','Viernes'];
const MESES_ES = ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
const fmtLongEs = d => `${d.getDate()} de ${MESES_ES[d.getMonth()]} de ${d.getFullYear()}`;
const fmtShortEs = d => `${d.getDate()} ${MESES_ES[d.getMonth()].slice(0,3)}.`.replace('sept.','sep.');
function rangeTextEs(mon){ const fri = addDays(mon,4); return `${mon.getDate()} de ${MESES_ES[mon.getMonth()]}${mon.getFullYear()!==fri.getFullYear()?' de '+mon.getFullYear():''} al ${fmtLongEs(fri)}`; }
// built-in jobs get a Spanish label in the PDF (only if the user did not rename them); brand-like names stay as is
const JOB_ES = { lona:['Lona','Lona'], papers:['Papers','Papers'], papersPremium:['Papers premium','Papers premium'], oneSheet:['One sheet','One sheet'],
  spectaculaire:['Spectaculaire','Spectaculaire'], spectaculaireGrua:['Spectaculaire (grua)','Spectaculaire (grúa)'], structures:['Structures','Estructuras'],
  structureSides:['Installation structures (côtés)','Instalación de estructuras (lados)'], scrap:['Scrap','Desechos (scrap)'] };
const jobLabelEs = j => (JOB_ES[j.id] && j.label === JOB_ES[j.id][0]) ? JOB_ES[j.id][1] : j.label;
function buildPdf(){
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'letter' });
  const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight();
  const mon = parseIso(state.current), w = week(), t = totals(w), jobs = JOBS(), s = S();
  const DARK = [8,11,12], YEL = [244,218,0], BR = [0,126,110], RED = [220,38,38];
  // header band
  doc.setFillColor(...DARK); doc.rect(0,0,W,96,'F');
  doc.setFillColor(...BR); doc.rect(0,96,W,4,'F');
  doc.setFillColor(...YEL); doc.rect(0,100,W,4,'F');
  let tx = 40;
  if (logoData) { doc.setFillColor(248,248,244); doc.roundedRect(34,16,64,64,10,10,'F'); doc.addImage(logoData,'PNG',38,20,56,56); tx = 114; }
  doc.setTextColor(...YEL); doc.setFont('helvetica','bold'); doc.setFontSize(11);
  doc.text('AZ TECH MANIA', tx, 32);
  doc.setTextColor(255,255,255); doc.setFontSize(22);
  doc.text('Informe semanal de horas', tx, 56);
  doc.setFont('helvetica','normal'); doc.setFontSize(12);
  doc.text(`${userName() ? 'Nombre: ' + userName() + '   •   ' : ''}Semana del ${rangeTextEs(mon)}`, tx, 78);
  doc.setFontSize(9); doc.setTextColor(200,205,200);
  doc.text(`Generado el ${fmtLongEs(new Date())} a las ${pad(new Date().getHours())}:${pad(new Date().getMinutes())}`, W-40, 32, {align:'right'});

  const overLabel = `Horas extra (+${s.overFrom} h)`;
  const head = [['Día','Fecha','Horas', ...jobs.map(jobLabelEs), overLabel]];
  const body = w.days.map((d,i) => [DIAS_ES[i], fmtShortEs(addDays(mon,i)) + (d.start && d.end ? `\n${d.start}–${d.end}` : ''), fmtHM(dayMin(d)), ...jobs.map(j => String(d.jobs[j.id]||0)), '']);
  const foot = [['TOTAL','', fmtHM(t.min), ...jobs.map(j => String(t.jobs[j.id])), fmtHM(t.over)]];
  const overCol = head[0].length - 1;
  const many = jobs.length > 7, dense = jobs.length > 8;
  doc.autoTable({
    head, body, foot, startY: 126, theme: 'grid', showFoot: 'lastPage',
    margin: { left: 40, right: 40 },
    styles: { font:'helvetica', fontSize: many ? 9 : 10, cellPadding: dense ? 3 : many ? 4 : 6, halign: 'center', valign: 'middle', lineColor: [220,222,217], lineWidth: 0.8, textColor:[23,27,29] },
    headStyles: { fillColor: [23,27,29], textColor: 255, fontStyle: 'bold', fontSize: dense ? 6.5 : many ? 7.5 : 8.5 },
    footStyles: { fillColor: DARK, textColor: 255, fontStyle: 'bold', fontSize: 11 },
    alternateRowStyles: { fillColor: [244,245,240] },
    columnStyles: { 0: { halign:'left', fontStyle:'bold', cellWidth: dense ? 54 : 62 }, 1: { cellWidth: dense ? 46 : 52 }, 2: { fontStyle:'bold', cellWidth: dense ? 48 : 58 }, [overCol]: { cellWidth: dense ? 60 : 80 } },
    didParseCell: data => {
      const c = data.column.index;
      if (data.section === 'head' && c >= 3 && c < overCol) { const j = jobs[c-3]; data.cell.styles.fillColor = hexRgb(j.color); data.cell.styles.textColor = hexRgb(onColor(j.color)); }
      if (data.section === 'head' && c === overCol) data.cell.styles.fillColor = RED;
      if (data.section === 'body' && c === overCol) data.cell.styles.fillColor = [250,250,248];
      if (data.section === 'foot' && c === overCol) { data.cell.styles.fillColor = RED; data.cell.styles.textColor = 255; }
      if (data.section === 'foot' && c === 2) { data.cell.styles.textColor = YEL; }
    },
  });
  // summary boxes
  const y = doc.lastAutoTable.finalY + 28;
  const boxes = [
    { k:'Total de horas', v: fmtHM(t.min), c:[23,27,29], tc: YEL },
    { k:`Horas extra (+${s.overFrom} h)`, v: fmtHM(t.over), c: RED },
    { k:'Total de tareas extra', v: String(Object.values(t.jobs).reduce((a,b)=>a+b,0)), c: BR },
  ];
  const bw = (W - 80 - (boxes.length-1)*16) / boxes.length;
  boxes.forEach((b,i) => {
    const x = 40 + i*(bw+16);
    doc.setFillColor(...b.c); doc.roundedRect(x, y, bw, 66, 10, 10, 'F');
    doc.setTextColor(...(b.tc || [255,255,255])); doc.setFont('helvetica','normal'); doc.setFontSize(10.5); doc.text(b.k, x+16, y+22);
    doc.setTextColor(255,255,255); doc.setFont('helvetica','bold'); doc.setFontSize(22); doc.text(b.v, x+16, y+52);
  });
  // footer
  doc.setFillColor(...YEL); doc.rect(0,H-6,W,6,'F');
  doc.setTextColor(90,98,102); doc.setFont('helvetica','normal'); doc.setFontSize(9);
  doc.text(`${userName() ? userName() + ' — ' : ''}AZ Tech Mania`, 40, H-18); doc.text('Página 1', W-40, H-18, {align:'right'});
  return doc;
}

// ---------- PDF preview (pdf.js canvases — works in iOS Safari standalone) ----------
if (window.pdfjsLib) pdfjsLib.GlobalWorkerOptions.workerSrc = 'vendor/pdf.worker.min.js';

let previewFile = null, previewUrl = null;
function resetPreviewZoom(){
  const pages = $('#pdfPages'), scroller = $('#pdfScroller');
  if (pages) pages.style.width = '100%';
  if (scroller) { scroller.scrollTop = 0; scroller.scrollLeft = 0; }
  resetPreviewZoom._scale = 1;
}
(function attachPreviewZoom(){
  const scroller = $('#pdfScroller'), pages = $('#pdfPages');
  if (!scroller || scroller._zoomBound) return;
  scroller._zoomBound = true;
  let startDist = 0, startScale = 1;
  const mid = (touches, rect) => ({
    x: (touches[0].clientX + touches[1].clientX) / 2 - rect.left,
    y: (touches[0].clientY + touches[1].clientY) / 2 - rect.top
  });
  const apply = (s, mx, my) => {
    const prev = resetPreviewZoom._scale || 1;
    const scale = Math.min(4, Math.max(1, s));
    resetPreviewZoom._scale = scale;
    pages.style.width = (scale * 100) + '%';
    if (mx != null && prev) {
      const r = scale / prev;
      scroller.scrollLeft = (scroller.scrollLeft + mx) * r - mx;
      scroller.scrollTop = (scroller.scrollTop + my) * r - my;
    }
  };
  scroller.addEventListener('touchstart', e => {
    if (e.touches.length === 2) {
      startDist = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
      startScale = resetPreviewZoom._scale || 1;
    }
  }, { passive: true });
  scroller.addEventListener('touchmove', e => {
    if (e.touches.length === 2 && startDist) {
      e.preventDefault();
      const dist = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
      const rect = scroller.getBoundingClientRect();
      const m = mid(e.touches, rect);
      apply(startScale * dist / startDist, m.x, m.y);
    }
  }, { passive: false });
  scroller.addEventListener('touchend', e => { if (e.touches.length < 2) startDist = 0; });
})();

function closePreview(){
  $('#pdfPreview').hidden = true;
  document.body.classList.remove('pdf-open');
  $('#pdfPages').innerHTML = '';
  if (previewUrl) { URL.revokeObjectURL(previewUrl); previewUrl = null; }
  previewFile = null;
}
async function renderPdfPages(blob){
  const status = $('#pdfStatus'), pages = $('#pdfPages');
  status.hidden = false; status.textContent = t('pdf.preparing');
  pages.innerHTML = '';
  if (!window.pdfjsLib) throw new Error('pdf.js introuvable');
  const data = new Uint8Array(await blob.arrayBuffer());
  const pdf = await pdfjsLib.getDocument({ data }).promise;
  // measure after a layout pass so width is the scroller's content box
  await new Promise(r => requestAnimationFrame(r));
  const cssWidth = Math.max(280, pages.clientWidth || ($('#pdfScroller').clientWidth - 24));
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  for (let n = 1; n <= pdf.numPages; n++) {
    const page = await pdf.getPage(n);
    const base = page.getViewport({ scale: 1 });
    const scale = (cssWidth / base.width) * dpr * 2; // sharp up to ~2× pinch
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.className = 'pdf-page';
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    canvas.setAttribute('aria-label', t('pdf.page') + n);
    await page.render({ canvasContext: canvas.getContext('2d', { alpha: false }), viewport }).promise;
    pages.appendChild(canvas);
  }
  status.hidden = true;
}
function downloadPreview(){
  if (!previewFile) return;
  if (CAP) { nativeWrite('DOCUMENTS').then(() => toast(t('pdf.saved'))).catch(() => nativeShare().catch(() => toast(t('pdf.cantSave')))); return; }
  const url = previewUrl || URL.createObjectURL(previewFile);
  previewUrl = url;
  const a = document.createElement('a'); a.href = url; a.download = previewFile.name;
  document.body.appendChild(a); a.click(); a.remove();
  toast(t('pdf.downloaded'));
}
async function sharePreview(){
  if (!previewFile) return;
  if (CAP) { try { await nativeShare(); } catch (e) { toast(t('pdf.cantShare')); } return; }
  if (navigator.canShare && navigator.canShare({ files: [previewFile] })) {
    try { await navigator.share({ files: [previewFile], title: previewFile.name }); return; }
    catch (e) { if (e && e.name === 'AbortError') return; }
  }
  downloadPreview();
}
$('#pdfClose').onclick = closePreview;
$('#pdfShare').onclick = () => sharePreview();
$('#pdfDownload').onclick = downloadPreview;
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#pdfPreview').hidden) closePreview(); });

$('#pdfBtn').onclick = async () => {
  try {
    const doc = buildPdf();
    if ($('#pdfBtn').classList.contains('friday')) confetti();
    const safe = userName().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^A-Za-z0-9]+/g,'_').replace(/^_|_$/g,'');
    const fname = `Horas_${safe ? safe + '_' : ''}semana_${state.current}.pdf`;
    const blob = doc.output('blob');
    previewFile = new File([blob], fname, { type: 'application/pdf' });
    if (previewUrl) { URL.revokeObjectURL(previewUrl); previewUrl = null; }
    resetPreviewZoom();
    $('#pdfPreview').hidden = false;
    document.body.classList.add('pdf-open');
    try { await renderPdfPages(blob); }
    catch (err) {
      console.error(err);
      $('#pdfStatus').hidden = false;
      $('#pdfStatus').textContent = t('pdf.unavailable');
    }
  } catch (e) { console.error(e); alert(t('pdf.err') + e.message); }
};

// --- Android (Capacitor) : partage / enregistrement natif du PDF ---
function blobToB64(b){ return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = rej; r.readAsDataURL(b); }); }
async function nativeWrite(dir){
  const { Filesystem } = CAP.Plugins;
  const data = await blobToB64(previewFile);
  const r = await Filesystem.writeFile({ path: previewFile.name, data, directory: dir, recursive: true });
  return r.uri;
}
async function nativeShare(){
  const uri = await nativeWrite('CACHE');
  try { await CAP.Plugins.Share.share({ title: previewFile.name, files: [uri], dialogTitle: t('pdf.shareTitle') }); }
  catch (e) { if (!/cancel/i.test(String(e && (e.message || e)))) throw e; }
}

// ---------- langue FR / ES ----------
function relang(){
  applyStaticI18n();
  if (CAP) $('#noteData').textContent = t('note.dataApp');
  $('#langBtn').textContent = t('lang.btn');
  render();
  if (!$('#settings').hidden) renderJobEditor();
  if (window.FAQ) FAQ.relabel();
  if (window.Scan) Scan.relabel();
}
$('#langBtn').onclick = () => { setLangValue(LANG === 'fr' ? 'es' : 'fr'); relang(); toast(t('lang.toast')); };
$('#faqBtn').onclick = () => window.FAQ && FAQ.open();

if (!CAP && 'serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(()=>{}));
relang();
setTimeout(() => { if (window.FAQ) FAQ.dailyAlert(); }, 1400);
if (!userName() && !localStorage.getItem(KEY + '-asked')) { localStorage.setItem(KEY + '-asked', '1'); openSettings(); }
