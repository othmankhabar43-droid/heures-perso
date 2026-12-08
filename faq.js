/* AZ Tech Mania — FAQ (chat), météo Open-Meteo et alertes de sécurité */
'use strict';
(function(){
const $q = s => document.querySelector(s);
const DEFAULT_PLACE = { lat: 45.50, lon: -73.57, here: false };
const GEO_KEY = 'heures-geo-v1', ALERT_KEY = 'heures-alert-day-v1';
const isCap = () => window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform();
const norm = s => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const num = (v, d = 0) => (v === null || v === undefined || isNaN(v)) ? null : Math.round(v * Math.pow(10, d)) / Math.pow(10, d);

// ---------- position ----------
function readGeo(){ try { return JSON.parse(localStorage.getItem(GEO_KEY)) || null; } catch(e){ return null; } }
function writeGeo(o){ try { localStorage.setItem(GEO_KEY, JSON.stringify(o)); } catch(e){} }
async function rawPosition(){
  if (isCap() && window.Capacitor.Plugins && window.Capacitor.Plugins.Geolocation) {
    const G = window.Capacitor.Plugins.Geolocation;
    try { const p = await G.checkPermissions(); if (p.location !== 'granted' && p.coarseLocation !== 'granted') await G.requestPermissions({ permissions: ['location', 'coarseLocation'] }); } catch(e){}
    const pos = await G.getCurrentPosition({ enableHighAccuracy: false, timeout: 9000, maximumAge: 600000 });
    return pos.coords;
  }
  return new Promise((res, rej) => {
    if (!navigator.geolocation) return rej({ code: 2 });
    navigator.geolocation.getCurrentPosition(p => res(p.coords), rej, { enableHighAccuracy: false, timeout: 9000, maximumAge: 600000 });
  });
}
async function getPlace(retryDenied){
  const g = readGeo();
  if (g && g.lat && Date.now() - g.t < 6 * 3600e3) return { lat: g.lat, lon: g.lon, here: true };
  if (g && g.denied && !retryDenied) return DEFAULT_PLACE;
  try {
    const c = await rawPosition();
    writeGeo({ lat: c.latitude, lon: c.longitude, t: Date.now() });
    return { lat: c.latitude, lon: c.longitude, here: true };
  } catch(e){
    const denied = e && (e.code === 1 || /denied|permission/i.test(String(e.message || e)));
    if (denied) writeGeo({ denied: true, t: Date.now() });
    if (g && g.lat) return { lat: g.lat, lon: g.lon, here: true };
    return DEFAULT_PLACE;
  }
}

// ---------- météo ----------
async function fetchWeather(place){
  const u = 'https://api.open-meteo.com/v1/forecast?latitude=' + place.lat.toFixed(3) + '&longitude=' + place.lon.toFixed(3) +
    '&current=temperature_2m,apparent_temperature,weather_code,precipitation,wind_speed_10m,wind_gusts_10m,wind_direction_10m' +
    '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,wind_speed_10m_max,wind_gusts_10m_max' +
    '&wind_speed_unit=kmh&timezone=auto&forecast_days=1';
  const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = setTimeout(() => ctl && ctl.abort(), 10000);
  try {
    const r = await fetch(u, ctl ? { signal: ctl.signal } : undefined);
    if (!r.ok) throw new Error('http ' + r.status);
    const j = await r.json();
    const c = j.current, d = j.daily;
    return { temp: c.temperature_2m, feels: c.apparent_temperature, code: c.weather_code, precip: c.precipitation || 0,
      wind: c.wind_speed_10m, gust: c.wind_gusts_10m, dir: c.wind_direction_10m,
      tMin: d.temperature_2m_min[0], tMax: d.temperature_2m_max[0], prob: d.precipitation_probability_max[0], precipSum: d.precipitation_sum[0],
      windMax: d.wind_speed_10m_max[0], gustMax: d.wind_gusts_10m_max[0], dayCode: d.weather_code[0], place };
  } finally { clearTimeout(timer); }
}
const DIRS = ['N','NE','E','SE','S','SW','W','NW'];
const dirKey = deg => 'dir.' + DIRS[Math.round(((deg % 360) + 360) % 360 / 45) % 8];
function wxText(code){
  const keys = [0,1,2,3,45,48,51,53,55,56,57,61,63,65,66,67,71,73,75,77,80,81,82,85,86,95,96,99];
  if (keys.includes(code)) return t('wx.' + code);
  const near = keys.filter(k => k <= code).pop(); return t('wx.' + (near === undefined ? 0 : near));
}
const wxIcon = c => c === 0 ? '☀️' : c <= 2 ? '🌤️' : c === 3 ? '☁️' : c <= 48 ? '🌫️' : c <= 57 ? '🌦️' : c <= 67 ? '🌧️' : c <= 77 ? '❄️' : c <= 82 ? '🌧️' : c <= 86 ? '🌨️' : '⛈️';

// ---------- alertes de sécurité ----------
const THUNDER = c => c >= 95 && c <= 99;
const PRECIP_CODES = c => (c >= 51 && c <= 67) || (c >= 71 && c <= 77) || (c >= 80 && c <= 86) || THUNDER(c);
const FREEZING = c => [56,57,66,67,48].includes(c);
function papersToday(){
  try {
    const mon = iso(mondayOf(new Date())), w = state.weeks[mon]; if (!w) return false;
    const d = w.days[(new Date().getDay() + 6) % 7]; return !!d && ((d.jobs.papers || 0) > 0 || (d.jobs.papersPremium || 0) > 0);
  } catch(e){ return false; }
}
function safetyAlerts(w, only){
  const out = [];
  const gust = Math.max(w.gust || 0, w.gustMax || 0), wind = Math.max(w.wind || 0, w.windMax || 0);
  const windy = gust >= 40 || wind >= 30;
  if (gust >= 60) out.push({ k: 'wind', lvl: 'danger', icon: '🌪️', text: t('al.windHigh') });
  else if (windy) out.push({ k: 'wind', lvl: 'warn', icon: '💨', text: t('al.wind') });
  if (windy) out.push({ k: 'papers', lvl: papersToday() ? 'danger' : 'warn', icon: '📄', text: (papersToday() ? t('al.papersToday') : '') + t('al.papers'), hi: papersToday() });
  const codes = [w.code, w.dayCode];
  if (codes.some(THUNDER)) out.push({ k: 'storm', lvl: 'danger', icon: '⛈️', text: t('al.storm') });
  const wet = codes.some(PRECIP_CODES) || (w.precip || 0) > 0 || (w.precipSum || 0) > 0.5 || (w.prob || 0) >= 60;
  const cold0 = Math.min(w.temp, w.tMin == null ? w.temp : w.tMin) <= 0;
  if (codes.some(FREEZING) || (wet && cold0)) out.push({ k: 'slip', lvl: 'warn', icon: '🧊', text: t('al.ice') });
  else if (wet) out.push({ k: 'slip', lvl: 'warn', icon: '🌧️', text: t('al.slip') });
  if (w.feels <= -20) out.push({ k: 'cold', lvl: 'warn', icon: '🥶', text: t('al.cold', Math.round(w.feels)) });
  if (w.temp >= 30 || w.tMax >= 30) out.push({ k: 'heat', lvl: 'warn', icon: '🥵', text: t('al.heat', Math.round(Math.max(w.temp, w.tMax))) });
  return only ? out.filter(a => only.includes(a.k)) : out;
}
const escH = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function alertItemsHTML(list){
  return list.map((a, i) => `<div class="al-item ${a.lvl}${a.hi ? ' hi' : ''}" style="--i:${i}"><span class="al-ico">${a.icon}</span><p>${escH(a.text)}</p></div>`).join('');
}

// ---------- pop-up quotidien ----------
let alertEl = null;
function closeAlert(){
  if (!alertEl) return; const el = alertEl; alertEl = null; el.classList.add('out');
  setTimeout(() => el.remove(), 320);
}
function showAlertCard(list){
  closeAlert();
  const worst = list.some(a => a.lvl === 'danger') ? 'danger' : 'warn';
  const el = document.createElement('div'); el.className = 'alert-pop ' + worst; el.setAttribute('role', 'alertdialog'); el.setAttribute('aria-label', t('al.title'));
  el.innerHTML = `<div class="al-card"><div class="al-head"><span class="al-beacon">🦺</span><h2>${escH(t('al.title'))}</h2><button class="al-x" aria-label="${escH(t('al.close'))}">✕</button></div>
    <div class="al-list">${alertItemsHTML(list)}</div><button class="btn primary small al-ok">${escH(t('al.ok'))}</button></div>`;
  document.body.appendChild(el); alertEl = el;
  el.querySelector('.al-x').onclick = closeAlert; el.querySelector('.al-ok').onclick = closeAlert;
  el.addEventListener('click', e => { if (e.target === el) closeAlert(); });
  try { if (navigator.vibrate) navigator.vibrate([20, 60, 20]); } catch(e){}
}
async function dailyAlert(force){
  const today = iso(new Date());
  let seen = null; try { seen = localStorage.getItem(ALERT_KEY); } catch(e){}
  if (!force && seen === today) return null;
  try {
    const w = await fetchWeather(await getPlace(false));
    const list = safetyAlerts(w);
    try { localStorage.setItem(ALERT_KEY, today); } catch(e){}
    if (list.length) showAlertCard(list);
    return { w, list };
  } catch(e){ return null; }   // hors-ligne : on réessaiera à la prochaine ouverture
}

// ---------- panneau FAQ (chat) ----------
let panel = null, busy = false;
const CHIPS = [['weather','faq.chip.weather'],['wind','faq.chip.wind'],['scan','faq.chip.scan'],['over','faq.chip.over'],['pdf','faq.chip.pdf'],['safety','faq.chip.safety']];
function buildPanel(){
  panel = document.createElement('div'); panel.className = 'faq'; panel.hidden = true; panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-modal', 'true');
  panel.innerHTML = `<div class="faq-top"><div class="faq-title"><span class="faq-ico">💬</span><div><h2></h2><small></small></div></div><button class="btn" data-close></button></div>
    <div class="faq-msgs" aria-live="polite"></div>
    <div class="faq-bottom"><div class="faq-chips"></div><form class="faq-form"><input type="text" autocomplete="off" enterkeyhint="send"><button class="btn primary small" type="submit"></button></form></div>`;
  document.body.appendChild(panel);
  panel.querySelector('[data-close]').onclick = closeFaq;
  panel.querySelector('form').onsubmit = e => { e.preventDefault(); const i = panel.querySelector('input'); const v = i.value.trim(); if (!v) return; i.value = ''; ask(v); };
  panel.addEventListener('click', e => { const c = e.target.closest('.chip'); if (c) ask(t(c.dataset.k), c.dataset.i); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && panel && !panel.hidden) closeFaq(); });
}
function labelPanel(){
  if (!panel) return;
  panel.querySelector('h2').textContent = t('faq.title'); panel.querySelector('small').textContent = t('faq.sub');
  panel.querySelector('[data-close]').textContent = t('btn.close');
  panel.querySelector('input').placeholder = t('faq.ph');
  panel.querySelector('form .btn').textContent = t('faq.send');
  panel.querySelector('.faq-chips').innerHTML = CHIPS.map(([i, k]) => `<button type="button" class="chip" data-i="${i}" data-k="${k}">${escH(t(k))}</button>`).join('');
}
function resetChat(){ if (!panel) return; labelPanel(); panel.querySelector('.faq-msgs').innerHTML = ''; bot(escH(t('faq.hello')), true); }
function addMsg(cls, html){
  const box = panel.querySelector('.faq-msgs'), m = document.createElement('div'); m.className = 'msg ' + cls; m.innerHTML = html;
  box.appendChild(m); box.scrollTo({ top: box.scrollHeight, behavior: 'smooth' }); return m;
}
const bot = (html, plain) => addMsg('bot', plain ? `<p>${html}</p>` : html);
function openFaq(){
  if (!panel) buildPanel();
  if (panel.hidden) { resetChat(); panel.hidden = false; panel.classList.remove('enter'); void panel.offsetWidth; panel.classList.add('enter'); document.body.classList.add('pdf-open'); }
}
function closeFaq(){ if (panel) { panel.hidden = true; document.body.classList.remove('pdf-open'); } }

function intent(q){
  const s = norm(q);
  if (/\b(vent|viento|wind|rafale|racha|gust|ventoso|windy)\b/.test(s) || /vent\b/.test(s)) return 'wind';
  if (/meteo|weather|clima|tiempo|temperatur|quel temps|fait.il|pluie|lluvia|neige|nieve|froid|frio|chaud|calor|degre|grado|forecast|pronostic/.test(s)) return 'weather';
  if (/securit|seguridad|safety|harnais|arnes|alerte|alerta|danger|peligro/.test(s)) return 'safety';
  if (/scan|photo|foto|fiche|punch|pointage|tarjeta|hoja|camera|camara|ocr|escane/.test(s)) return 'scan';
  if (/supp|overtime|extra|seuil|umbral|24 ?h|heures? en plus/.test(s)) return 'over';
  if (/pdf|rapport|informe|partag|compart|export|telecharg|descarg/.test(s)) return 'pdf';
  if (/langue|idioma|language|espanol|spanish|francais|french|espagnol/.test(s)) return 'lang';
  if (/donnee|datos|sauvegard|guard|perdu|perd|efface|borr|data|privacy|prive/.test(s)) return 'data';
  return null;
}
async function ask(text, forced){
  if (busy) return; busy = true;
  addMsg('user', `<p>${escH(text)}</p>`);
  const id = forced || intent(text);
  try {
    if (id === 'weather' || id === 'wind' || id === 'safety') await weatherAnswer(id);
    else if (id) bot(escH(t('faq.' + id)).replace(/\n/g, '<br>'), false);
    else bot(escH(t('faq.unknown')), true);
  } catch(e){ bot(escH(t('faq.offline')), true); }
  busy = false;
}
const nb = x => String(x).replace(/ /g, '\u00a0');
async function weatherAnswer(kind){
  const typing = addMsg('bot typing', '<span></span><span></span><span></span>');
  let w;
  try { w = await fetchWeather(await getPlace(true)); }
  catch(e){ typing.remove(); throw e; }
  typing.remove();
  const place = escH(t(w.place.here ? 'faq.place.here' : 'faq.place.def'));
  const f = x => (x === null || x === undefined) ? '–' : Math.round(x);
  const sign = x => String(f(x)).replace('-', '−');
  const windLines = `💨 ${escH(t('faq.wind'))} : <b>${f(w.wind)} km/h</b> ${escH(t(dirKey(w.dir)))}<br>🌬️ ${escH(t('faq.gusts'))} : <b>${f(w.gust)} km/h</b>` +
    (w.gustMax > w.gust + 4 ? ` <small>(max ${f(w.gustMax)} km/h)</small>` : '');
  let html, list;
  if (kind === 'wind') {
    list = safetyAlerts(w, ['wind', 'papers']);
    html = `<h3>${escH(t('faq.windHdr'))}</h3><small class="pl">${place}</small><p>${windLines}</p>` + (list.length ? `<div class="al-list">${alertItemsHTML(list)}</div>` : '');
  } else {
    list = safetyAlerts(w);
    html = `<h3>${wxIcon(w.code)} ${escH(t('faq.wxHdr'))}</h3><small class="pl">${place}</small>
      <p>${escH(t('faq.now'))} : <b>${sign(w.temp)} °C</b> (${escH(t('faq.feels'))} ${sign(w.feels)} °C) — ${escH(wxText(w.code))}<br>
      ${escH(t('faq.today'))} : ${escH(t('faq.min'))} <b>${sign(w.tMin)} °C</b> · ${escH(t('faq.max'))} <b>${sign(w.tMax)} °C</b><br>
      🌧️ ${escH(t('faq.rain'))} : <b>${f(w.prob)} %</b><br>${windLines}</p>` + (list.length ? `<div class="al-list">${alertItemsHTML(list)}</div>` : '');
    if (kind === 'safety' && !list.length) html += `<p>${escH(t('faq.noAlert'))}</p>`;
  }
  if (kind === 'wind' && !list.length) html += `<p>${escH(t('faq.noAlert'))}</p>`;
  addMsg('bot weather', html);
}

window.FAQ = { open: openFaq, close: closeFaq, relabel(){ if (panel && !panel.hidden) resetChat(); else if (panel) labelPanel(); closeAlert(); },
  dailyAlert, safetyAlerts, fetchWeather, intent };
})();
