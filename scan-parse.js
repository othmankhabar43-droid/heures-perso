/* AZ Tech Mania — lecture des heures sur une fiche de pointage (texte OCR).
   Pur (sans DOM) : parseSlip(text, opts) -> { rows:[{day,date,start,end,weekend,otherWeek}], times:n } */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SlipParse = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const strip = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const pad = n => String(n).padStart(2, '0');

  // jour de semaine (0 = lundi … 4 = vendredi, 5/6 = fin de semaine) — FR / EN / ES
  const WD = [
    ['lundi', 'lun', 'monday', 'mon', 'lunes'],
    ['mardi', 'mar', 'tuesday', 'tues', 'tue', 'martes'],
    ['mercredi', 'mer', 'wednesday', 'wed', 'miercoles', 'mie'],
    ['jeudi', 'jeu', 'thursday', 'thurs', 'thur', 'thu', 'jueves', 'jue'],
    ['vendredi', 'ven', 'friday', 'fri', 'viernes', 'vie'],
    ['samedi', 'sam', 'saturday', 'sat', 'sabado'],
    ['dimanche', 'dim', 'sunday', 'sun', 'domingo', 'dom'],
  ];
  const WD_RE = new RegExp('\\b(' + WD.map(a => a.join('|')).join('|') + ')\\b\\.?', 'i');
  const WD_MAP = {}; WD.forEach((a, i) => a.forEach(n => WD_MAP[n] = i));
  const MONTHS = [
    ['janvier', 'janv', 'jan', 'january', 'enero', 'ene'],
    ['fevrier', 'fevr', 'fev', 'feb', 'february', 'febrero'],
    ['mars', 'mar', 'march', 'marzo'],
    ['avril', 'avr', 'apr', 'april', 'abril', 'abr'],
    ['mai', 'may', 'mayo'],
    ['juin', 'jun', 'june', 'junio'],
    ['juillet', 'juil', 'jul', 'july', 'julio'],
    ['aout', 'aug', 'august', 'agosto', 'ago'],
    ['septembre', 'sept', 'sep', 'september', 'septiembre'],
    ['octobre', 'oct', 'october', 'octubre'],
    ['novembre', 'nov', 'november', 'noviembre'],
    ['decembre', 'dec', 'december', 'diciembre', 'dic'],
  ];
  const MON_MAP = {}; MONTHS.forEach((a, i) => a.forEach(n => MON_MAP[n] = i));
  const MON_ALT = Object.keys(MON_MAP).sort((a, b) => b.length - a.length).join('|');

  // ---- dates ----
  function findDate(line, refYear) {
    let m;
    if ((m = line.match(/\b(20\d\d)[-\/.](0?[1-9]|1[0-2])[-\/.](0?[1-9]|[12]\d|3[01])\b/))) return new Date(+m[1], +m[2] - 1, +m[3]);
    if ((m = line.match(/\b(0?[1-9]|[12]\d|3[01])[-\/.](0?[1-9]|1[0-2])[-\/.](20\d\d|\d\d)\b/))) {
      let a = +m[1], b = +m[2], y = +m[3]; if (y < 100) y += 2000;
      return a <= 12 && b > 12 ? new Date(y, a - 1, b) : new Date(y, b - 1, a); // jj/mm/aaaa (sauf si le 2e > 12)
    }
    // "8 décembre 2026", "8 dec", "8th December"
    if ((m = line.match(new RegExp('\\b(0?[1-9]|[12]\\d|3[01])(?:st|nd|rd|th|er)?\\s*(?:de\\s+)?(' + MON_ALT + ')\\b\\.?(?:\\s*(?:de\\s+)?(20\\d\\d))?', 'i')))) {
      return new Date(m[3] ? +m[3] : refYear, MON_MAP[m[2].toLowerCase()], +m[1]);
    }
    // "December 8, 2026", "Dec 8"
    if ((m = line.match(new RegExp('\\b(' + MON_ALT + ')\\b\\.?\\s*(0?[1-9]|[12]\\d|3[01])(?:st|nd|rd|th)?\\b(?:\\s*,?\\s*(20\\d\\d))?', 'i')))) {
      return new Date(m[3] ? +m[3] : refYear, MON_MAP[m[1].toLowerCase()], +m[2]);
    }
    return null;
  }

  // ---- heures ----
  const D = '[0-9OoIlSB]';                       // chiffres que l'OCR confond (O→0, l/I→1…)
  const AMPM = '(?:[ap]\\s?\\.?\\s?m\\b\\.?)';
  // 8:00 AM | 08h30 | 7:02 | 8 AM | 8 h | 19 h 30 | 8h
  const TIME_SRC = '(?<![\\d:.,/-])(' + D + '{1,2})\\s?(?:([:h])\\s?(' + D + '{2})(?!\\d)\\s?(' + AMPM + ')?|(' + AMPM + ')|(h)(?![a-z]))';
  const dig = s => s.replace(/[Oo]/g, '0').replace(/[Il]/g, '1').replace(/S/g, '5').replace(/B/g, '8');

  function findTimes(line) {
    const re = new RegExp(TIME_SRC, 'gi');
    const out = []; let m;
    while ((m = re.exec(line))) {
      // un chiffre « lettre » seul (ex. "I" ou "l" mot isolé) n'est pas une heure
      if (!/\d/.test(m[1]) && !m[2] && !m[4]) { continue; }
      let hh = parseInt(dig(m[1]), 10), mm = 0, ap = null;
      if (m[2]) { mm = parseInt(dig(m[3]), 10); if (m[4]) ap = m[4]; }
      else if (m[5]) ap = m[5];
      else if (m[6]) { /* "19 h" */ }
      if (ap) ap = /^a/i.test(ap) ? 'am' : 'pm';
      if (mm > 59) continue;
      if (ap ? (hh < 1 || hh > 12) : hh > 24) continue;
      if (!ap && !m[2] && hh === 0) continue;
      if (hh === 24 && !ap) hh = 0;
      out.push({ idx: m.index, end: m.index + m[0].length, h: hh, m: mm, ap, bare: !m[2] && !ap && !!m[6] });
    }
    // « 8 - 7 PM » : heure seule (sans AM/PM ni minutes) collée à une plage dont l'autre bout a AM/PM
    out.slice().forEach(t => {
      if (!t.ap) return;
      const pre = line.slice(0, t.idx);
      const mm = pre.match(/(?<![\d:.,/-])(\d{1,2})\s*(?:-|–|—|→|to|à|a|au|al)\s*$/i);
      if (mm && !out.some(o => o.idx === mm.index)) {
        const h = parseInt(mm[1], 10);
        if (h >= 1 && h <= 12) out.push({ idx: mm.index, end: mm.index + mm[1].length, h, m: 0, ap: null, bare: true });
      }
    });
    out.sort((a, b) => a.idx - b.idx);
    return out;
  }
  function to24(t, forceAp) {
    const ap = t.ap || forceAp;
    let h = t.h;
    if (ap === 'am') h = h === 12 ? 0 : h;
    else if (ap === 'pm') h = h === 12 ? 12 : h + 12;
    return h * 60 + t.m;
  }
  const fmt = min => pad(Math.floor(min / 60) % 24) + ':' + pad(min % 60);

  const SKIP_RE = /\b(total\w*|duree|duration|overtime|supp\w*|imprim\w*|print\w*|genere\w*|generated|pause|break|lunch|dejeuner|diner|taux|rate|salaire|pay)\b/i;
  const IN_RE = /\b(in|entree|arrivee|debut|start|from|de|desde|entrada|clock\s*in|punch\s*in|time\s*in|begin)\b/i;
  const OUT_RE = /\b(out|sortie|depart|fin|end|until|salida|clock\s*out|punch\s*out|time\s*out|a|to|au|al|hasta)\b/i;
  const SEP_RE = /^\s*(?:to|a|à|au|al|until|thru|through|jusqu['’]?\s?a|hasta|-|–|—|→|->|>|~|\/)\s*$/i;


  // ---------- tampons de pointeuse : « NOV30 8:27AM » (matriciels, souvent mal lus) ----------
  const MON3 = ['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'];
  const MON_FUZZ = { JAN:0, JANV:0, FEB:1, FEV:1, FEVR:1, MAR:2, MARS:2, APR:3, AVR:3, AVRIL:3, MAY:4, MAI:4, JUN:5, JUIN:5, JUL:6, JUIL:6, AUG:7, AOU:7, AOUT:7, SEP:8, SEPT:8, OCT:9, NOV:10, DEC:11, ENE:0, ABR:3, AGO:7, DIC:11 };
  const LET = { '0':'O','1':'I','5':'S','8':'B','2':'Z','4':'A','6':'G' };           // chiffres lus à la place de lettres
  const NUM = { O:'0', Q:'0', D:'0', I:'1', L:'1', '|':'1', S:'5', B:'8', Z:'2', G:'6' }; // lettres lues à la place de chiffres
  const lev = (a, b) => { const m = a.length, n = b.length, d = []; for (let i = 0; i <= m; i++) { d[i] = [i]; } for (let j = 1; j <= n; j++) d[0][j] = j;
    for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) d[i][j] = Math.min(d[i-1][j] + 1, d[i][j-1] + 1, d[i-1][j-1] + (a[i-1] === b[j-1] ? 0 : 1)); return d[m][n]; };
  function matchMonth(tok) {
    const t = tok.toUpperCase().replace(/[^A-Z0-9]/g, '');
    const fixed = t.split('').map(c => LET[c] || c).join('');
    if (MON_FUZZ[fixed] !== undefined) return { m: MON_FUZZ[fixed], fuzzy: fixed !== t };
    let best = null, bd = 9, tie = false;
    Object.keys(MON_FUZZ).forEach(k => { if (k.length < 3 || Math.abs(k.length - fixed.length) > 1) return; const d = lev(k, fixed); if (d < bd) { bd = d; best = MON_FUZZ[k]; tie = false; } else if (d === bd && MON_FUZZ[k] !== best) tie = true; });
    return (best !== null && bd <= 1 && !tie) ? { m: best, fuzzy: true } : null;
  }
  const numFix = s => { let fz = false; const o = s.toUpperCase().split('').map(c => { if (/\d/.test(c)) return c; if (NUM[c]) { fz = true; return NUM[c]; } return null; }); return o.includes(null) ? null : { v: o.join(''), fuzzy: fz }; };
  function resolveDate(mon, day, today) {
    const y = today.getFullYear(); let best = null, bd = 1e9;
    [y - 1, y, y + 1].forEach(yy => { const d = new Date(yy, mon, day); if (d.getMonth() !== mon) return; const diff = Math.abs(d - today); if (diff < bd) { bd = diff; best = d; } });
    return best;
  }
  // texte -> tampons valides : on cherche l'heure « H:MMAM », puis la date juste avant
  function findStamps(text, today) {
    const out = [], seen = new Set();
    const lines = String(text || '').replace(/\r/g, '').toUpperCase().split('\n');
    const blobs = lines.concat([lines.join(' ')]);   // lecteurs qui coupent date / heure sur 2 lignes
    const DG = '[0-9OQDILSBZG|]';
    const RE_T = new RegExp('(' + DG + '{1,2})\\s?([:;.,·\'!]?)\\s?(' + DG + '{2})\\s?([APRFH])\\s?([MNHW])(?![A-Z])', 'g');
    blobs.forEach(blob => {
      RE_T.lastIndex = 0; let m;
      while ((m = RE_T.exec(blob))) {
        const hF = numFix(m[1]), nF = numFix(m[3]); if (!hF || !nF) continue;
        const hour = +hF.v, min = +nF.v; if (hour < 1 || hour > 12 || min > 59) continue;
        // un seul chiffre d'heure collé à la date (« NOV308:27AM ») : l'heure a 1 chiffre si le jour a 2 chiffres, on teste les deux
        let pre = blob.slice(Math.max(0, m.index - 14), m.index).replace(/\s+$/, '');
        let found = null;
        const tryDate = (pr, hh) => {
          for (const dl of [2, 1]) {
            if (pr.length < dl + 3) continue;
            const dTok = pr.slice(pr.length - dl), rest = pr.slice(0, pr.length - dl).replace(/[\s.,\-]+$/, '');
            const dF = numFix(dTok); if (!dF || !/\d/.test(dTok)) continue; const day = +dF.v; if (day < 1 || day > 31) continue;
            for (const ml of [3, 4]) { if (rest.length < ml) continue; const mt = matchMonth(rest.slice(rest.length - ml)); if (mt) return { mon: mt.m, day, fuzzy: mt.fuzzy || dF.fuzzy, hh }; }
          }
          return null;
        };
        found = tryDate(pre, hF);
        let H = hour, hFz = hF.fuzzy;
        if (!found && m[1].length === 2 && !m[2]) { // « DEC48:27AM » : le 1er chiffre appartient peut-être au jour
          const alt = tryDate(pre + m[1][0], null); if (alt && +numFix(m[1][1]).v >= 1) { found = alt; H = +numFix(m[1][1]).v; }
        }
        if (!found) continue;
        const ap = /[AR]/.test(m[4]) ? 'am' : 'pm';
        const date = resolveDate(found.mon, found.day, today); if (!date) continue;
        const key = date.getTime() + '|' + H + ':' + min + ap; if (seen.has(key)) continue; seen.add(key);
        const fuzzy = found.fuzzy || hFz || nF.fuzzy || !/^[AP]$/.test(m[4]) || m[5] !== 'M' || !m[2] || m[2] !== ':';
        const raw = MON3[found.mon] + found.day + ' ' + H + ':' + pad(min) + (ap === 'am' ? 'AM' : 'PM');
        out.push({ date, min: to24({ h: H, m: min, ap }, null), raw, fuzzy, rawText: (pre.slice(-6) + ' ' + m[0]).trim() });
      }
    });
    return out;
  }
  function stampRows(stamps, opts) {
    const byDay = {};
    stamps.forEach(s => { const k = s.date.getTime(); (byDay[k] = byDay[k] || { date: s.date, items: [] }).items.push(s); });
    const weekMon = opts.weekMonday || null;
    return Object.values(byDay).sort((a, b) => a.date - b.date).map(g => {
      const it = g.items.slice().sort((a, b) => a.min - b.min);
      const wd = (g.date.getDay() + 6) % 7;
      const start = it[0], end = it.length > 1 ? it[it.length - 1] : null;
      const row = { day: wd, date: g.date, start: fmt(start.min), end: end ? fmt(end.min) : '', weekend: wd > 4, otherWeek: false,
        raw: it.map(i => i.raw).join(' → '), missingOut: !end, lowConf: it.some(i => i.fuzzy) || it.length === 3 || it.length > 4 || (it.length > 1 && it.length % 2 === 1), stamp: true };
      if (weekMon) { const diff = Math.round((new Date(g.date.getFullYear(), g.date.getMonth(), g.date.getDate()) - new Date(weekMon.getFullYear(), weekMon.getMonth(), weekMon.getDate())) / 864e5); row.otherWeek = diff < 0 || diff > 6; }
      return row;
    });
  }

  function parseSlip(text, opts) {
    const st0 = findStamps(text, (opts && opts.today) || new Date());
    // carte de pointeuse reconnue (lignes « MOIS+JOUR heure ») mais tampons illisibles : mieux vaut ne rien proposer que des heures fausses
    const cardish = new Set(String(text || '').toUpperCase().split('\n').map(l => l.trim()).filter(l => {
      const m = /^\W*([A-Z0-9]{3,4})\W?[0-9OSIGZ&!|]{0,2}\s*[0-9OSIGZ&!|]{1,2}\s?[:;.,]/.exec(l); if (!m) return false;
      const mm = matchMonth(m[1]); const f = m[1].split('').map(c => LET[c] || c)[0]; return !!mm && MON3[mm.m][0] === f; })).size;
    if (cardish >= 3 && st0.length < cardish * 0.8) return { rows: [], times: 0, cardUnreadable: true };
    opts = opts || {};
    const now = opts.today || new Date();
    const refYear = now.getFullYear();
    const weekMon = opts.weekMonday || null;           // Date (lundi de la semaine affichée)
    const lines = String(text || '').replace(/\r/g, '').split('\n').map(s => s.trim()).filter(Boolean);

    // blocs : un « marqueur » (jour / date) + les heures qui suivent
    const blocks = [];
    let cur = { wd: null, date: null, times: [], ranges: [] };
    const push = () => { if (cur.times.length) blocks.push(cur); };
    const fresh = (wd, date) => ({ wd, date, times: [], ranges: [] });
    let seenMarker = false;

    lines.forEach(raw => {
      const line = strip(raw);
      const skip = SKIP_RE.test(line);
      const dateF = findDate(line, refYear);
      const wdM = line.match(WD_RE);
      let wd = wdM ? WD_MAP[wdM[1].toLowerCase()] : null;
      // « mar »/« sat »… dans une date écrite (ex. "8 mar") : la date prime
      if (dateF && wdM && /\d\s*(de\s+)?$/i.test(line.slice(0, wdM.index + wdM[0].length)) && MON_MAP[wdM[1].toLowerCase()] != null && WD_MAP[wdM[1].toLowerCase()] != null && !line.match(/^\s*\w+\s*[,.]?\s+\d/)) wd = null;
      const hasMarker = !skip && !!(dateF || wd !== null);
      const times = skip ? [] : findTimes(line.replace(/\b20\d\d[-\/.]\d\d[-\/.]\d\d\b/g, ' '));

      if (hasMarker) {
        const mWd = dateF ? ((dateF.getDay() + 6) % 7) : wd;
        const sameBlock = cur.times.length === 0 && (cur.wd !== null || cur.date) &&
          (wd === null || cur.wd === null || cur.wd === wd) && (!dateF || !cur.date);
        if (sameBlock) { if (wd !== null) cur.wd = wd; if (dateF) cur.date = dateF; if (cur.date) cur.wd = (cur.date.getDay() + 6) % 7; }
        else { push(); cur = fresh(dateF ? mWd : wd, dateF); }
        seenMarker = true;
      }
      // étiquettes in/out et plages « 8 AM to 7 PM »
      times.forEach((t, i) => {
        const before = line.slice(i ? times[i - 1].end : 0, t.idx);
        t.label = null;
        const lab = before.replace(/[^a-z\s]/gi, ' ');
        if (/\b(out|sortie|depart|salida|clock\s*out|punch\s*out|time\s*out|fin|end)\b/i.test(lab)) t.label = 'out';
        else if (/\b(in|entree|arrivee|debut|entrada|clock\s*in|punch\s*in|time\s*in|start|begin)\b/i.test(lab)) t.label = 'in';
        t.line = cur.times.length ? cur._line : 0;
      });
      for (let i = 0; i < times.length; i++) {
        const t = times[i];
        if (i > 0) {
          const between = line.slice(times[i - 1].end, t.idx);
          if (SEP_RE.test(between) || /^\s*(?:de\s+)?(?:to|a|à|au|al|until|thru|jusqu.{0,2}a|hasta)\s*$/i.test(strip(between))) t.joined = true;
        }
        cur.times.push(t);
      }
      // plages (paires jointes) de cette ligne
      for (let i = 1; i < times.length; i++) if (times[i].joined && !times[i - 1].paired) { times[i - 1].paired = times[i].paired = true; cur.ranges.push([times[i - 1], times[i]]); }
      cur._line = (cur._line || 0) + 1;
    });
    push();

    // résoudre une paire (AM/PM manquant d'un côté, ex. "8 to 7 PM")
    function pairMinutes(a, b) {
      let ma, mb;
      if (a.ap && !b.ap) { ma = to24(a); mb = to24(b, a.ap); if (mb < ma) mb = to24(b, a.ap === 'am' ? 'pm' : 'am'); }
      else if (b.ap && !a.ap) { mb = to24(b); ma = to24(a, b.ap); if (ma > mb) ma = to24(a, b.ap === 'am' ? 'am' : 'am'); if (ma > mb) ma = to24(a, 'am'); }
      else { ma = to24(a); mb = to24(b); }
      return [ma, mb];
    }

    function resolve(b) {
      const T = b.times;
      if (b.ranges.length) {
        const [a, c] = b.ranges[0]; let [s, e] = pairMinutes(a, c);
        for (let i = 1; i < b.ranges.length; i++) { const [x, y] = pairMinutes(...b.ranges[i]); e = y; } // plusieurs plages : début de la 1re, fin de la dernière
        return [s, e];
      }
      const ins = T.filter(t => t.label === 'in'), outs = T.filter(t => t.label === 'out');
      if (ins.length || outs.length) {
        const s = ins.length ? to24(ins[0]) : null, e = outs.length ? to24(outs[outs.length - 1]) : null;
        if (s !== null && e !== null) return [s, e];
        if (s === null && e !== null) { const others = T.filter(t => t.label !== 'out').map(t => to24(t)); return [others.length ? Math.min(...others) : null, e]; }
        if (e === null && s !== null) { const others = T.filter(t => t.label !== 'in').map(t => to24(t)); return [s, others.length ? Math.max(...others) : null]; }
      }
      // sans étiquette : AM/PM partagé si une seule des deux heures le porte
      if (T.length >= 2) {
        const ap = (T.find(t => t.ap) || {}).ap;
        const mins = T.map(t => to24(t, t.ap ? null : (ap && t.h <= 12 ? null : null)));
        if (T.length === 2 && ap && T.some(t => !t.ap)) { const [s, e] = pairMinutes(T[0], T[1]); return [Math.min(s, e), Math.max(s, e)]; }
        return [Math.min(...mins), Math.max(...mins)];
      }
      return [to24(T[0]), null];
    }

    let rows = [];
    if (st0.length >= 2 || (st0.length === 1 && !blocks.length)) return { rows: stampRows(st0, opts), times: st0.length, stamps: st0.length };
    // sans marqueur et plusieurs plages sur des lignes différentes : une rangée par plage
    if (!seenMarker && blocks.length === 1 && blocks[0].ranges.length > 1) {
      rows = blocks[0].ranges.map(r => { const [s, e] = pairMinutes(...r); return { day: null, date: null, start: fmt(s), end: fmt(e) }; });
    } else {
      blocks.forEach(b => {
        const [s, e] = resolve(b);
        if (s === null || s === undefined) return;
        rows.push({ day: b.wd, date: b.date, start: fmt(s), end: e === null || e === undefined ? '' : fmt(e) });
      });
    }
    rows.forEach(r => {
      r.weekend = r.day !== null && r.day > 4;
      r.otherWeek = false;
      if (r.date && weekMon) {
        const wk = new Date(r.date.getFullYear(), r.date.getMonth(), r.date.getDate());
        const diff = Math.round((wk - new Date(weekMon.getFullYear(), weekMon.getMonth(), weekMon.getDate())) / 864e5);
        r.otherWeek = diff < 0 || diff > 6;
      }
    });
    return { rows, times: blocks.reduce((n, b) => n + b.times.length, 0) };
  }

  return { parseSlip, findTimes, findDate, to24, fmt, findStamps, stampRows, resolveDate };
});
