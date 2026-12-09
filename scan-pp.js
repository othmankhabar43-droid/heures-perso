/* AZ Tech Mania — lecture locale (hors ligne) avec PaddleOCR PP-OCR (détection v4 + reconnaissance anglaise v5) via onnxruntime-web.
   Pensé pour les cartes de pointeuse à tampons matriciels pâles : nettoyage des lignes de la carte, lecture de chaque ligne de texte
   sur 4 versions de l'image (moyenne des probabilités), puis décodage CTC contraint au format « MOIS JOUR H:MMAM/PM ». */
(function(root){
  'use strict';
  const BASE = (typeof document !== 'undefined') ? new URL('vendor/', document.baseURI).href : '';
  let ortP = null, sessP = null, S = null;

  // ---------- chargement ----------
  function loadScript(src){ return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error(src)); document.head.appendChild(s); }); }
  function loadOrt(){
    if (root.ort) return Promise.resolve(root.ort);
    return ortP || (ortP = loadScript(BASE + 'ort/ort.wasm.min.js').then(() => root.ort).catch(e => { ortP = null; throw e; }));
  }
  function init(){
    if (S) return Promise.resolve(S);
    return sessP || (sessP = (async () => {
      const ort = await loadOrt();
      ort.env.wasm.wasmPaths = BASE + 'ort/'; ort.env.wasm.numThreads = 1; ort.env.wasm.proxy = false;
      const o = { executionProviders: ['wasm'], graphOptimizationLevel: 'all' };
      const [det, rec, dictTxt] = await Promise.all([
        ort.InferenceSession.create(BASE + 'ppocr/det.onnx', o),
        ort.InferenceSession.create(BASE + 'ppocr/rec.onnx', o),
        fetch(BASE + 'ppocr/dict.txt').then(r => { if (!r.ok) throw new Error('dict'); return r.text(); })]);
      const chars = ['\u0000'].concat(dictTxt.replace(/\r/g, '').split('\n').filter((l, i, a) => !(i === a.length - 1 && l === ''))).concat([' ']);
      S = { ort, det, rec, chars, graph: buildGraph(chars) }; return S;
    })().catch(e => { sessP = null; throw e; }));
  }

  // ---------- image ----------
  function canvas(w, h){ const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function drawScaled(img, w, h){ const c = canvas(w, h), x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.drawImage(img, 0, 0, w, h); return c; }
  function boxBlur(g, w, h, r){ const t = new Float32Array(g.length), o = new Float32Array(g.length), n = 2 * r + 1;
    for (let y = 0; y < h; y++){ const row = y * w; let s = 0; for (let x = -r; x <= r; x++) s += g[row + Math.min(w - 1, Math.max(0, x))]; for (let x = 0; x < w; x++){ t[row + x] = s / n; s += g[row + Math.min(w - 1, x + r + 1)] - g[row + Math.max(0, x - r)]; } }
    for (let x = 0; x < w; x++){ let s = 0; for (let y = -r; y <= r; y++) s += t[Math.min(h - 1, Math.max(0, y)) * w + x]; for (let y = 0; y < h; y++){ o[y * w + x] = s / n; s += t[Math.min(h - 1, y + r + 1) * w + x] - t[Math.max(0, y - r) * w + x]; } }
    return o; }
  function dilate(m, w, h, rx0, rx1, ry0, ry1){ const o = new Uint8Array(m.length);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++){ if (!m[y * w + x]) continue; for (let dy = ry0; dy <= ry1; dy++){ const yy = y + dy; if (yy < 0 || yy >= h) continue; for (let dx = rx0; dx <= rx1; dx++){ const xx = x + dx; if (xx >= 0 && xx < w) o[yy * w + xx] = 1; } } }
    return o; }
  // tracés longs (lignes de la carte) : suites de pixels sombres plus longues que L
  function longRuns(m, w, h, L, vertical){ const o = new Uint8Array(m.length);
    if (!vertical){ for (let y = 0; y < h; y++){ let x = 0; while (x < w){ if (m[y * w + x]){ let x2 = x; while (x2 < w && m[y * w + x2]) x2++; if (x2 - x >= L) for (let q = x; q < x2; q++) o[y * w + q] = 1; x = x2; } else x++; } } }
    else { for (let x = 0; x < w; x++){ let y = 0; while (y < h){ if (m[y * w + x]){ let y2 = y; while (y2 < h && m[y2 * w + x]) y2++; if (y2 - y >= L) for (let q = y; q < y2; q++) o[q * w + x] = 1; y = y2; } else y++; } } }
    return o; }
  // inclinaison globale (lignes de la carte / du texte) : profil horizontal le plus « net »
  function skewAngle(cv){
    const w = 500, h = Math.round(cv.height * w / cv.width), sm = drawScaled(cv, w, h), d = sm.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data;
    const g = new Float32Array(w * h); for (let i = 0, p = 0; i < w * h; i++, p += 4) g[i] = d[p] * 0.299 + d[p + 1] * 0.587 + d[p + 2] * 0.114;
    const bg = boxBlur(g, w, h, 10), pts = []; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (g[y * w + x] < bg[y * w + x] * 0.85) pts.push(x, y);
    if (pts.length < 200) return 0;
    const score = a => { const t = Math.tan(a * Math.PI / 180), pr = new Float32Array(h + 2 * w); for (let i = 0; i < pts.length; i += 2){ const yy = Math.round(pts[i + 1] - (pts[i] - w / 2) * t) + w; if (yy >= 0 && yy < pr.length) pr[yy]++; } let v = 0; for (let i = 0; i < pr.length; i++) v += pr[i] * pr[i]; return v; };
    let best = 0, bv = -1; for (let a = -8; a <= 8.001; a += 0.5){ const v = score(a); if (v > bv){ bv = v; best = a; } }
    const c = best; for (let a = c - 0.5; a <= c + 0.501; a += 0.1){ const v = score(a); if (v > bv){ bv = v; best = a; } }
    return best;
  }
  function rotateCanvas(cv, deg){ const c = canvas(cv.width, cv.height), x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
    x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.translate(c.width / 2, c.height / 2); x.rotate(deg * Math.PI / 180); x.drawImage(cv, -cv.width / 2, -cv.height / 2); return c; }
  // carte nettoyée : fond aplati, lignes horizontales et verticales effacées (interpolées), contraste étiré
  function cleanCard(img, side){
    const iw = img.width || img.naturalWidth, ih = img.height || img.naturalHeight, k = (side || 2560) / Math.max(iw, ih);
    const W = Math.round(iw * k), H = Math.round(ih * k);
    let big = drawScaled(img, W, H);
    const ang = skewAngle(big); if (Math.abs(ang) > 0.3) big = rotateCanvas(big, -ang);
    const id = big.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, W, H), d = id.data, n = W * H;
    const g = new Float32Array(n); for (let i = 0, p = 0; i < n; i++, p += 4) g[i] = d[p] * 0.299 + d[p + 1] * 0.587 + d[p + 2] * 0.114;
    const r = Math.max(8, Math.floor(W / 60));
    let bg = boxBlur(g, W, H, r); { const mx = new Float32Array(n); for (let i = 0; i < n; i++) mx[i] = Math.max(g[i], bg[i]); const b2 = boxBlur(mx, W, H, r); for (let i = 0; i < n; i++) bg[i] = Math.max(bg[i], b2[i]); }
    const flat = new Float32Array(n); for (let i = 0; i < n; i++) flat[i] = Math.min(255, Math.max(0, g[i] / Math.max(1, bg[i]) * 240));
    const dark = new Uint8Array(n); for (let i = 0; i < n; i++) dark[i] = flat[i] < 205 ? 1 : 0;
    const dk3 = dilate(dark, W, H, -1, 1, -1, 1);
    let mh = longRuns(dilate(dark, W, H, -1, 1, 0, 0), W, H, Math.floor(W * 0.10), false); mh = dilate(mh, W, H, 0, 0, -1, 1); for (let i = 0; i < n; i++) mh[i] &= dk3[i];
    let mv = longRuns(dilate(dark, W, H, 0, 0, -1, 1), W, H, Math.floor(H * 0.035), true); mv = dilate(mv, W, H, -1, 1, 0, 0); for (let i = 0; i < n; i++) mv[i] &= dk3[i];
    const out = new Float32Array(flat);
    for (let x = 0; x < W; x++){ let y = 0; while (y < H){ if (mh[y * W + x]){ let y2 = y; while (y2 + 1 < H && mh[(y2 + 1) * W + x]) y2++; const a = y - 1, b = y2 + 1, va = flat[Math.max(a, 0) * W + x], vb = flat[Math.min(b, H - 1) * W + x]; for (let q = y; q <= y2; q++) out[q * W + x] = va + (vb - va) * (q - a) / (b - a); y = y2 + 1; } else y++; } }
    for (let y = 0; y < H; y++){ const row = y * W; let x = 0; while (x < W){ if (mv[row + x]){ let x2 = x; while (x2 + 1 < W && mv[row + x2 + 1]) x2++; const a = x - 1, b = x2 + 1, va = out[row + Math.max(a, 0)], vb = out[row + Math.min(b, W - 1)]; for (let q = x; q <= x2; q++) out[row + q] = va + (vb - va) * (q - a) / (b - a); x = x2 + 1; } else x++; } }
    // contraste : 1er centile -> 0, 60e centile -> 255
    const hist = new Uint32Array(256); for (let i = 0; i < n; i++) hist[Math.max(0, Math.min(255, Math.round(out[i])))]++;
    const pct = q => { let a = 0; for (let v = 0; v < 256; v++){ a += hist[v]; if (a >= n * q) return v; } return 255; };
    const lo = pct(0.01), hi = Math.max(lo + 1, pct(0.60));
    const clean = new Uint8ClampedArray(n); for (let i = 0; i < n; i++) clean[i] = (out[i] - lo) * 255 / (hi - lo);
    return { W, H, clean, origCv: big, angle: ang };
  }

  // ---------- détection (DB) ----------
  async function detect(C){
    const lim = 1280, k = Math.min(1, lim / Math.max(C.W, C.H));
    const nw = Math.max(32, Math.round(C.W * k / 32) * 32), nh = Math.max(32, Math.round(C.H * k / 32) * 32);
    const src = planeCanvas(C);
    const sm = drawScaled(src, nw, nh), px = sm.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, nw, nh).data;
    const mean = [0.485, 0.456, 0.406], std = [0.229, 0.224, 0.225], N = nw * nh, x = new Float32Array(3 * N);
    for (let i = 0, p = 0; i < N; i++, p += 4){ x[i] = (px[p + 2] / 255 - mean[0]) / std[0]; x[N + i] = (px[p + 1] / 255 - mean[1]) / std[1]; x[2 * N + i] = (px[p] / 255 - mean[2]) / std[2]; }
    const out = await S.det.run({ [S.det.inputNames[0]]: new S.ort.Tensor('float32', x, [1, 3, nh, nw]) });
    const prob = out[S.det.outputNames[0]].data;
    let m = new Uint8Array(N); for (let i = 0; i < N; i++) m[i] = prob[i] > 0.3 ? 1 : 0;
    m = dilate(m, nw, nh, -1, 0, -1, 0);
    // composantes connexes -> boîtes orientées (axe principal des pixels, comme minAreaRect)
    const lab = new Uint8Array(N), boxes = [], stack = [], fx = C.W / nw, fy = C.H / nh;
    for (let i = 0; i < N; i++){ if (!m[i] || lab[i]) continue;
      const pix = []; let ps = 0; stack.push(i); lab[i] = 1;
      while (stack.length){ const j = stack.pop(), yy = (j / nw) | 0, xx = j - yy * nw; pix.push(xx, yy); ps += prob[j];
        if (xx > 0 && m[j - 1] && !lab[j - 1]){ lab[j - 1] = 1; stack.push(j - 1); } if (xx < nw - 1 && m[j + 1] && !lab[j + 1]){ lab[j + 1] = 1; stack.push(j + 1); }
        if (yy > 0 && m[j - nw] && !lab[j - nw]){ lab[j - nw] = 1; stack.push(j - nw); } if (yy < nh - 1 && m[j + nw] && !lab[j + nw]){ lab[j + nw] = 1; stack.push(j + nw); } }
      const cnt = pix.length / 2; if (cnt < 12 || ps / cnt < 0.5) continue;
      let sx = 0, sy = 0; for (let k = 0; k < pix.length; k += 2){ sx += pix[k]; sy += pix[k + 1]; } const mx = sx / cnt, my = sy / cnt;
      let cxx = 0, cyy = 0, cxy = 0; for (let k = 0; k < pix.length; k += 2){ const dx = pix[k] - mx, dy = pix[k + 1] - my; cxx += dx * dx; cyy += dy * dy; cxy += dx * dy; }
      let th = 0.5 * Math.atan2(2 * cxy, cxx - cyy); if (Math.abs(th) > Math.PI / 6) th = 0;   // texte presque horizontal seulement
      const co = Math.cos(th), si = Math.sin(th); let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
      for (let k = 0; k < pix.length; k += 2){ const dx = pix[k] - mx, dy = pix[k + 1] - my, u = dx * co + dy * si, v = -dx * si + dy * co; if (u < u0) u0 = u; if (u > u1) u1 = u; if (v < v0) v0 = v; if (v > v1) v1 = v; }
      const bw = u1 - u0 + 1, bh = v1 - v0 + 1; if (bw < 4 || bh < 4) continue;
      const ex = bh * 0.8, uc = (u0 + u1) / 2, vc = (v0 + v1) / 2;
      const cx = (mx + uc * co - vc * si) * fx, cy = (my + uc * si + vc * co) * fy;
      const w = (bw + 2 * ex) * fx, h = (bh + 1.2 * ex) * fy;
      boxes.push({ cx, cy, w: Math.round(w), h: Math.round(h), th, x0: Math.max(0, cx - w / 2), x1: Math.min(C.W, cx + w / 2), y0: Math.max(0, cy - h / 2), y1: Math.min(C.H, cy + h / 2) });
    }
    return boxes.filter(b => b.w > 4 && b.h > 4);
  }

  // ---------- reconnaissance ----------
  const RH = 48;
  function planeCanvas(C){
    if (C.cleanCv) return C.cleanCv;
    const c = canvas(C.W, C.H), x = c.getContext('2d', { willReadFrequently: true }), id = x.createImageData(C.W, C.H);
    for (let i = 0, p = 0; i < C.clean.length; i++, p += 4){ id.data[p] = id.data[p + 1] = id.data[p + 2] = C.clean[i]; id.data[p + 3] = 255; }
    x.putImageData(id, 0, 0); return C.cleanCv = c;
  }
  // découpe orientée (rotation autour du centre de la boîte) dans l'image nettoyée ou d'origine
  function cropPlane(C, b, kind){
    const w = b.w, h = b.h, c = canvas(w, h), x = c.getContext('2d', { willReadFrequently: true });
    x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
    x.translate(w / 2, h / 2); x.rotate(-b.th); x.drawImage(kind === 'orig' ? C.origCv : planeCanvas(C), -b.cx, -b.cy); x.setTransform(1, 0, 0, 1, 0, 0);
    if (kind !== 'erode' && kind !== 'blur') return c;
    const id = x.getImageData(0, 0, w, h), o = id.data; let g = new Float32Array(w * h); for (let i = 0, p = 0; i < g.length; i++, p += 4) g[i] = o[p];
    if (kind === 'erode'){ const e = new Float32Array(g.length); for (let y = 0; y < h; y++) for (let xx = 0; xx < w; xx++){ let v = 255; for (let dy = -1; dy <= 0; dy++) for (let dx = -1; dx <= 0; dx++){ const yy = Math.max(0, y + dy), x2 = Math.max(0, xx + dx); v = Math.min(v, g[yy * w + x2]); } e[y * w + xx] = v; } g = e; }
    else { const t = new Float32Array(g.length), e = new Float32Array(g.length), K = [0.25, 0.5, 0.25];
      for (let y = 0; y < h; y++) for (let xx = 0; xx < w; xx++){ let v = 0; for (let d = -1; d <= 1; d++) v += K[d + 1] * g[y * w + Math.min(w - 1, Math.max(0, xx + d))]; t[y * w + xx] = v; }
      for (let y = 0; y < h; y++) for (let xx = 0; xx < w; xx++){ let v = 0; for (let d = -1; d <= 1; d++) v += K[d + 1] * t[Math.min(h - 1, Math.max(0, y + d)) * w + xx]; e[y * w + xx] = v; } g = e; }
    for (let i = 0, p = 0; i < g.length; i++, p += 4){ o[p] = o[p + 1] = o[p + 2] = g[i]; o[p + 3] = 255; }
    x.putImageData(id, 0, 0); return c;
  }
  async function recognize(cv, nw){
    const s = drawScaled(cv, nw, RH), px = s.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, nw, RH).data, N = nw * RH, x = new Float32Array(3 * N);
    for (let i = 0, p = 0; i < N; i++, p += 4){ x[i] = (px[p + 2] / 255 - 0.5) / 0.5; x[N + i] = (px[p + 1] / 255 - 0.5) / 0.5; x[2 * N + i] = (px[p] / 255 - 0.5) / 0.5; }
    const out = await S.rec.run({ [S.rec.inputNames[0]]: new S.ort.Tensor('float32', x, [1, 3, RH, nw]) });
    const t = out[S.rec.outputNames[0]]; return { P: t.data, T: t.dims[1], C: t.dims[2] };
  }
  function greedy(R){ let s = '', last = 0, conf = []; for (let t = 0; t < R.T; t++){ let bi = 0, bv = -1; for (let c = 0; c < R.C; c++){ const v = R.P[t * R.C + c]; if (v > bv){ bv = v; bi = c; } } if (bi && bi !== last){ s += S.chars[bi] || ''; conf.push(bv); } last = bi; } return { text: s, conf }; }

  // ---------- décodage CTC contraint : « MOIS JOUR H:MM AM|PM » ----------
  const MONS = ['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'];
  function buildGraph(chars){
    const CI = {}; chars.forEach((c, i) => { if (i && !(c in CI)) CI[c] = i; });
    const N = [], succ = [], starts = [], pen = [];
    const node = (c, f) => { N.push({ c: CI[c], f }); succ.push([]); pen.push(0); return N.length - 1; };
    const link = (A, B) => A.forEach(a => B.forEach(b => succ[a].push(b)));
    const monEnd = [];
    MONS.forEach((m, mi) => { const ns = m.split('').map(c => node(c, { k: 'mon', m: mi })); link([ns[0]], [ns[1]]); link([ns[1]], [ns[2]]);
      starts.push(ns[0], ns[1], ns[2]); pen[ns[1]] = pen[ns[2]] = -3; monEnd.push(ns[2]); });
    const sp1 = node(' ', { k: 'sp' }); link(monEnd, [sp1]);
    const digs = (k, arr) => arr.map(d => node(String(d), { k }));
    const R = (a, b) => { const o = []; for (let i = a; i <= b; i++) o.push(i); return o; };
    const d1 = digs('d1', R(1, 9)), d1b = digs('d1', [1, 2]), d1c = digs('d1', [3]), d2b = digs('d2', R(0, 9)), d2c = digs('d2', [0, 1]);
    link(monEnd.concat([sp1]), d1.concat(d1b, d1c)); link(d1b, d2b); link(d1c, d2c);
    d1.concat(d1b, d1c).forEach(s => { starts.push(s); pen[s] = -4; });   // mois coupé / illisible
    const dayEnd = d1.concat(d2b, d2c), sp2 = node(' ', { k: 'sp' }); link(dayEnd, [sp2]);
    const h1 = digs('h1', R(1, 9)), h1b = digs('h1', [1]), h2b = digs('h2', [0, 1, 2]); link(dayEnd.concat([sp2]), h1.concat(h1b)); link(h1b, h2b);
    const hEnd = h1.concat(h2b), col = [':', '.', ';'].filter(c => c in CI).map(c => node(c, { k: 'col' }));
    const m1 = digs('m1', R(0, 5)), m2 = digs('m2', R(0, 9)); link(hEnd, col.concat(m1)); link(col, m1); link(m1, m2);
    const sp3 = node(' ', { k: 'sp' }); link(m2, [sp3]);
    const ap = [node('A', { k: 'ap' }), node('P', { k: 'ap' })]; link(m2.concat([sp3]), ap);
    const mm = node('M', { k: 'M' }); link(ap, [mm]);
    const pred = N.map(() => []); succ.forEach((ss, a) => ss.forEach(b => pred[b].push(a)));
    const isStart = new Uint8Array(N.length); starts.forEach(s => isStart[s] = 1);
    return { N, pred, isStart, pen, ends: [mm].concat(ap), lab: Int32Array.from(N.map(n => n.c)), digIdx: '0123456789'.split('').map(c => CI[c]), apIdx: [CI.A, CI.P], CI };
  }
  function ctcConstrained(R){
    { // A matriciel souvent lu « R » ou « H », P lu « F » : on regroupe ces formes dans A / P
      const P2 = new Float32Array(R.P), ci = c => S.graph.CI[c], A = ci('A'), Pp = ci('P'), aAlt = ['R', 'H'].map(ci).filter(x => x), pAlt = ['F'].map(ci).filter(x => x);
      for (let t = 0; t < R.T; t++){ const o = t * R.C; aAlt.forEach(c => P2[o + A] += R.P[o + c]); pAlt.forEach(c => P2[o + Pp] += R.P[o + c]); }
      R = { P: P2, T: R.T, C: R.C };
    }
    const Gr = S.graph, n = Gr.N.length, T = R.T, C = R.C, NEG = -1e9, SS = 2 * n + 1, IB = 2 * n;
    const L = new Float32Array(T * C); for (let i = 0; i < L.length; i++) L[i] = Math.log(Math.max(R.P[i], 1e-9));
    const junk = new Float32Array(T); for (let t = 0; t < T; t++){ let m = -1e9; for (let c = 1; c < C; c++) m = Math.max(m, L[t * C + c]); junk[t] = m - 2.5; }
    let sc = new Float64Array(SS).fill(NEG); const bp = new Int32Array(T * SS).fill(-1);
    sc[IB] = Math.max(L[0], junk[0]); for (let s = 0; s < n; s++) if (Gr.isStart[s]) sc[s] = L[Gr.lab[s]] + Gr.pen[s];
    const isEnd = new Uint8Array(n); Gr.ends.forEach(e => isEnd[e] = 1);
    for (let t = 1; t < T; t++){ const nw = new Float64Array(SS).fill(NEG), o = t * C, B = t * SS;
      nw[IB] = sc[IB] + Math.max(L[o], junk[t]); bp[B + IB] = IB;
      for (let s = 0; s < n; s++){
        let best = sc[s], arg = s; const ls = Gr.lab[s];
        for (const a of Gr.pred[s]){ if (sc[n + a] > best){ best = sc[n + a]; arg = n + a; } if (Gr.lab[a] !== ls && sc[a] > best){ best = sc[a]; arg = a; } }
        if (Gr.isStart[s] && sc[IB] + Gr.pen[s] > best){ best = sc[IB] + Gr.pen[s]; arg = IB; }
        nw[s] = best + L[o + ls]; bp[B + s] = arg;
        let b1 = sc[n + s], a1 = n + s; if (sc[s] > b1){ b1 = sc[s]; a1 = s; } nw[n + s] = b1 + L[o]; bp[B + n + s] = a1;
        if (isEnd[s]){ const v = Math.max(sc[n + s], sc[s]) + junk[t]; if (v > nw[n + s]){ nw[n + s] = v; bp[B + n + s] = sc[n + s] >= sc[s] ? n + s : s; } }
      }
      sc = nw; }
    let st = -1, bs = NEG; Gr.ends.forEach(e => { if (sc[e] > bs){ bs = sc[e]; st = e; } if (sc[n + e] > bs){ bs = sc[n + e]; st = n + e; } });
    if (st < 0) return null;
    const path = new Int32Array(T); path[T - 1] = st; for (let t = T - 1; t > 0; t--){ st = bp[t * SS + st]; path[t - 1] = st; }
    const out = []; let prev = -1;
    for (let t = 0; t < T; t++){ const s = path[t]; if (s < n){ const p = R.P[t * C + Gr.lab[s]]; if (s !== prev) out.push({ s, p, t }); else if (p > out[out.length - 1].p){ out[out.length - 1].p = p; out[out.length - 1].t = t; } } prev = s; }
    // marge : probabilité du caractère choisi face au meilleur autre caractère permis au même endroit (autre chiffre, A↔P)
    out.forEach(o => { const k = Gr.N[o.s].f.k, alts = (k === 'ap') ? Gr.apIdx : (/^[dhm][12]$/.test(k) ? Gr.digIdx : null); if (!alts){ o.r = 1; return; }
      let alt = 0; alts.forEach(ci => { if (ci !== Gr.lab[o.s]) alt = Math.max(alt, R.P[o.t * C + ci]); }); o.r = o.p / (o.p + alt); });
    let best = 0; for (let t = 0; t < T; t++){ let m = -1e9; for (let c = 0; c < C; c++) m = Math.max(m, L[t * C + c]); best += m; }
    const f = { mon: null, day: '', h: '', mi: '', ap: '' }, conf = { mon: 1, digits: 1 };
    let text = '';
    out.forEach(({ s, p, r }) => { const nd = Gr.N[s], ch = S.chars[nd.c]; text += ch;
      if (nd.f.k === 'mon'){ f.mon = nd.f.m; conf.mon = Math.min(conf.mon, p); }
      else if (nd.f.k === 'd1' || nd.f.k === 'd2'){ f.day += ch; conf.digits = Math.min(conf.digits, r); }
      else if (nd.f.k === 'h1' || nd.f.k === 'h2'){ f.h += ch; conf.digits = Math.min(conf.digits, r); }
      else if (nd.f.k === 'm1' || nd.f.k === 'm2'){ f.mi += ch; conf.digits = Math.min(conf.digits, r); }
      else if (nd.f.k === 'ap'){ f.ap = ch; conf.digits = Math.min(conf.digits, r); } });
    const monLetters = out.filter(o => Gr.N[o.s].f.k === 'mon').length;
    const chp = out.map(({ s, p, r }) => S.chars[Gr.N[s].c] + (p * 100 | 0) + '/' + (r * 100 | 0)).join(' ');
    return { chp, text, score: bs, gap: bs - best, mon: f.mon, monFull: monLetters === 3, day: +f.day, h: +f.h, mi: +f.mi, ap: f.ap === 'P' ? 'pm' : 'am', conf };
  }

  // ---------- pipeline ----------
  // -> { lines:[{text,y,x}], stamps:[{mon,day,h,mi,ap,conf,y,text,monFull}], text }
  // 2 passes au besoin : la taille du texte dépend du cadrage (carte entière ou gros plan) ; le lecteur aime ~50 px de haut
  async function read(img, onStep){
    onStep && onStep('load'); await init();
    const r1 = await readAt(img, 2560, onStep);
    const hs = r1.lines.filter(l => (l.text.match(/\d/g) || []).length >= 3).map(l => l.h).sort((a, b) => a - b);
    const med = hs.length ? hs[hs.length >> 1] : 0;
    if (!med || (med <= 65 && med >= 38)) return r1;
    const side = Math.max(1200, Math.min(4000, Math.round(2560 * 50 / med)));
    const r2 = await readAt(img, side, onStep); r2.pass = 2; r2.med1 = med;
    return r2.stamps.length >= r1.stamps.length ? r2 : r1;
  }
  async function readAt(img, side, onStep){
    onStep && onStep('clean'); const C = cleanCard(img, side);
    onStep && onStep('detect'); const boxes = await detect(C);
    boxes.sort((a, b) => a.cy - b.cy);
    const lines = [], stamps = [];
    for (let i = 0; i < boxes.length; i++){
      const b = boxes[i]; onStep && onStep('rec', i / boxes.length);
      const w = b.w, h = b.h, nw = Math.min(1600, Math.max(8, Math.ceil(RH * w / h)));
      const R0 = await recognize(cropPlane(C, b, 'clean'), nw), g = greedy(R0);
      lines.push({ text: g.text, x: b.x0, y: b.cy, h });
      if ((g.text.match(/\d/g) || []).length < 3) continue;
      // tampon probable : 3 autres versions de l'image, moyenne des probabilités
      const Rs = [R0]; for (const kind of ['orig', 'erode', 'blur']) Rs.push(await recognize(cropPlane(C, b, kind), nw));
      const P = new Float32Array(R0.P.length); Rs.forEach(r => { for (let j = 0; j < P.length; j++) P[j] += r.P[j] / Rs.length; });
      const st = ctcConstrained({ P, T: R0.T, C: R0.C });
      if (st && st.gap > -8 && st.day >= 1 && st.day <= 31) stamps.push(Object.assign(st, { y: b.cy, x: b.x0, greedy: g.text }));
    }
    // texte « brut » par lignes (même hauteur) pour les autres types de fiches
    const rows = []; lines.forEach(l => { const r = rows.find(r => Math.abs(r.y - l.y) < Math.max(r.h, l.h) * 0.5); if (r) r.items.push(l); else rows.push({ y: l.y, h: l.h, items: [l] }); });
    const text = rows.sort((a, b) => a.y - b.y).map(r => r.items.sort((a, b) => a.x - b.x).map(i => i.text).join(' ')).join('\n');
    return { lines, stamps, text, size: [C.W, C.H], boxes: boxes.length, angle: C.angle };
  }

  // tampons -> objets pour SlipParse.stampRows (mois manquant : déduit des voisins, marqué « à vérifier »)
  const LOW = 0.75;   // un autre chiffre a plus de 1/3 de la probabilité : on signale « à vérifier »
  function toStamps(st, today){
    const P = root.SlipParse, out = [];
    st.forEach((s, i) => {
      let mon = s.monFull ? s.mon : null, fuzzy = s.conf.digits < LOW;
      if (mon === null){
        const near = st.filter(o => o.monFull).sort((a, b) => Math.abs(a.y - s.y) - Math.abs(b.y - s.y))[0];
        if (!near) return;
        mon = near.mon; if (near.y > s.y && near.day < s.day) mon = (mon + 11) % 12; else if (near.y < s.y && near.day > s.day) mon = (mon + 1) % 12;
        if (s.mon !== null && s.mon !== mon) fuzzy = true; if (s.mon === null) fuzzy = true;
      }
      const date = P.resolveDate(mon, s.day, today || new Date()); if (!date) return;
      const min = P.to24({ h: s.h, m: s.mi, ap: s.ap }, null);
      const raw = MONS[mon] + s.day + ' ' + s.h + ':' + String(s.mi).padStart(2, '0') + (s.ap === 'pm' ? 'PM' : 'AM');
      if (out.some(o => o.date.getTime() === date.getTime() && o.min === min)) return;
      out.push({ date, min, raw, fuzzy, conf: s.conf.digits });
    });
    return out;
  }
  root.ScanPP = { init, read, toStamps, cleanCard };
})(typeof window !== 'undefined' ? window : this);
