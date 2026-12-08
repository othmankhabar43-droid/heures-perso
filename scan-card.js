/* AZ Tech Mania — nettoyage d'une photo de carte de pointeuse (papier réglé + tampons matriciels gris) :
   rognage du papier, redressement, effacement des lignes et du séparateur. Produit une image « propre » pour la lecture OCR. */
(function(root){
  'use strict';
  const lum = (d,p) => d[p]*.299 + d[p+1]*.587 + d[p+2]*.114;
  function cvOf(w, h){ const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function grayOf(cv){ const im = cv.getContext('2d', {willReadFrequently:true}).getImageData(0,0,cv.width,cv.height), n = cv.width*cv.height, g = new Float32Array(n); for (let i=0,p=0;i<n;i++,p+=4) g[i]=lum(im.data,p); return g; }
  function toCv(g, w, h){ const cv = cvOf(w,h), c = cv.getContext('2d'), im = c.createImageData(w,h); for (let i=0,p=0;i<w*h;i++,p+=4){ const v=g[i]<0?0:g[i]>255?255:g[i]; im.data[p]=im.data[p+1]=im.data[p+2]=v; im.data[p+3]=255; } c.putImageData(im,0,0); return cv; }
  function scaled(img, w, h){ const cv = cvOf(w,h), c = cv.getContext('2d', {willReadFrequently:true}); c.imageSmoothingQuality='high'; c.drawImage(img,0,0,w,h); return cv; }
  function otsu(g){ const h = new Uint32Array(256); for (let i=0;i<g.length;i+=3) h[Math.max(0,Math.min(255,g[i]|0))]++; let tot=0,sum=0; for(let i=0;i<256;i++){tot+=h[i];sum+=i*h[i];} let sb=0,wb=0,mx=0,th=128; for(let i=0;i<256;i++){ wb+=h[i]; if(!wb) continue; const wf=tot-wb; if(!wf) break; sb+=i*h[i]; const mb=sb/wb, mf=(sum-sb)/wf, v=wb*wf*(mb-mf)*(mb-mf); if(v>mx){mx=v;th=i;} } return th; }
  function blur(g, w, h, r){ const t=new Float32Array(g.length), o=new Float32Array(g.length), n=2*r+1;
    for(let y=0;y<h;y++){ let s=0; const row=y*w; for(let x=-r;x<=r;x++) s+=g[row+Math.min(w-1,Math.max(0,x))]; for(let x=0;x<w;x++){ t[row+x]=s/n; s+=g[row+Math.min(w-1,x+r+1)]-g[row+Math.max(0,x-r)]; } }
    for(let x=0;x<w;x++){ let s=0; for(let y=-r;y<=r;y++) s+=t[Math.min(h-1,Math.max(0,y))*w+x]; for(let y=0;y<h;y++){ o[y*w+x]=s/n; s+=t[Math.min(h-1,y+r+1)*w+x]-t[Math.max(0,y-r)*w+x]; } } return o; }
  // zone claire (le papier) dans la photo
  function paperBox(img){
    const W = 400, k = W/img.width, H = Math.max(1, Math.round(img.height*k)), cv = scaled(img, W, H), g = grayOf(cv), th = otsu(g);
    const col = new Float32Array(W), row = new Float32Array(H);
    for (let y=0;y<H;y++) for (let x=0;x<W;x++) if (g[y*W+x] > th) { col[x]++; row[y]++; }
    const fx = (a, n, f) => { let lo=0, hi=n-1; while (lo<n && a[lo] < f) lo++; while (hi>0 && a[hi] < f) hi--; return [lo, hi]; };
    const [x0,x1] = fx(col, W, H*0.35), [y0,y1] = fx(row, H, W*0.25);
    if (x1-x0 < W*0.3 || y1-y0 < H*0.3) return [0,0,img.width,img.height];
    const mx = 6; return [(x0+mx)/k, (y0)/k, (x1-mx)/k, (y1)/k];
  }
  function angleScore(g, w, h, a, x0, x1){
    const t = Math.tan(a*Math.PI/180), prof = new Float32Array(h);
    for (let x=x0; x<x1; x+=2){ for (let y=0;y<h;y++){ const yy = Math.round(y + (x-w/2)*t); if (yy<0||yy>=h) continue; prof[yy] += 255 - g[y*w+x]; } }
    let m=0; for (let y=0;y<h;y++) m+=prof[y]; m/=h; let v=0; for (let y=0;y<h;y++) v+=(prof[y]-m)*(prof[y]-m); return v; }
  function bestAngle(g, w, h, x0, x1, range){
    let best = 0, bv = -1;
    for (let a=-range; a<=range+.001; a+=range/16){ const v = angleScore(g,w,h,a,x0,x1); if (v>bv){bv=v;best=a;} }
    const c = best, st = range/16/5; for (let a=c-range/16; a<=c+range/16+.001; a+=st){ const v = angleScore(g,w,h,a,x0,x1); if (v>bv){bv=v;best=a;} }
    return best; }
  function rotateG(g, w, h, deg){ // rotation autour du centre, fond = 255
    const o = new Float32Array(g.length).fill(255), c = Math.cos(deg*Math.PI/180), s = Math.sin(deg*Math.PI/180), cx = w/2, cy = h/2;
    for (let y=0;y<h;y++) for (let x=0;x<w;x++){ const dx=x-cx, dy=y-cy, sx = c*dx - s*dy + cx, sy = s*dx + c*dy + cy; const ix=Math.floor(sx), iy=Math.floor(sy);
      if (ix<0||iy<0||ix>=w-1||iy>=h-1) continue; const fx=sx-ix, fy=sy-iy, i=iy*w+ix; o[y*w+x] = g[i]*(1-fx)*(1-fy)+g[i+1]*fx*(1-fy)+g[i+w]*(1-fx)*fy+g[i+w+1]*fx*fy; }
    return o; }
  // bandes (lignes) : rangées dont la fraction de pixels sombres est grande
  function lineBands(dark, w, h, minFrac){
    const bands = []; let y = 0; const frac = new Float32Array(h);
    for (let yy=0; yy<h; yy++){ let c=0; for (let x=0;x<w;x++) c += dark[yy*w+x]; frac[yy] = c/w; }
    while (y<h){ if (frac[y] >= minFrac){ let y2=y; while (y2<h && frac[y2] >= minFrac*0.6) y2++; bands.push([y, y2-1]); y=y2; } else y++; }
    return bands; }
  function interpRows(g, w, h, a, b, pad){ const ya=Math.max(0,a-pad-1), yb=Math.min(h-1,b+pad+1); for(let x=0;x<w;x++){ const va=g[ya*w+x], vb=g[yb*w+x]; for(let y=ya+1;y<yb;y++){ const v=va+(vb-va)*((y-ya)/(yb-ya)); if (v>g[y*w+x]) g[y*w+x]=v; } } }

  // Pipeline : image -> [{y, canvas}] petites images (une par rangée de tampon) prêtes pour l'OCR
  function stampRows(img, opt){
    opt = opt || {};
    const box = paperBox(img), bw = box[2]-box[0], bh = box[3]-box[1];
    let k = 3; if (bw*k > 2400) k = 2400/bw;
    const w = Math.round(bw*k), h = Math.round(bh*k);
    let cv = cvOf(w,h); cv.getContext('2d').drawImage(img, box[0],box[1],bw,bh, 0,0,w,h);
    let g = grayOf(cv);
    // angle global (lignes horizontales de la moitié droite)
    const sw = 800, sh = Math.round(800*h/w), sm = scaled(cv, sw, sh), a0 = bestAngle(grayOf(sm), sw, sh, Math.round(sw*.5), Math.round(sw*.93), 5);
    g = rotateG(g, w, h, -a0);
    // colonne de tampons : à droite du séparateur vertical (≈ 49 % de la largeur), jusqu'à la bordure droite (≈ 94 %)
    const cx0 = Math.round(w*0.455), cx1 = Math.round(w*0.935), cw = cx1-cx0;
    const col = new Float32Array(cw*h); for (let y=0;y<h;y++) for (let x=0;x<cw;x++) col[y*cw+x] = g[y*w+cx0+x];
    // angle local de la colonne
    const a1 = bestAngle(col, cw, h, Math.round(cw*0.55), Math.round(cw*0.98), 1.5);
    const c2 = rotateG(col, cw, h, -a1);
    // fond aplati
    const bg = blur(c2, cw, h, 45), flat = new Float32Array(c2.length); for (let i=0;i<c2.length;i++) flat[i] = Math.min(255, c2[i]/Math.max(1,bg[i])*238);
    // pixels sombres et lignes de la carte
    const dark = new Uint8Array(flat.length); for (let i=0;i<flat.length;i++) dark[i] = flat[i] < 205 ? 1 : 0;
    const bands = lineBands(dark, cw, h, 0.55);
    bands.forEach(([a,b]) => interpRows(flat, cw, h, a, b, 3));
    // carte d'encre : sombre relatif au fond, sans les traits très foncés (séparateur, lignes, écriture à la main)
    let lo = 255; { const sm = Array.from(flat).sort((x,y)=>x-y); lo = sm[Math.floor(sm.length*0.002)]; }
    const hv = new Uint8Array(flat.length); for (let i=0;i<flat.length;i++) hv[i] = flat[i] < 112 ? 1 : 0;
    const hv2 = new Uint8Array(hv); for (let y=0;y<h;y++) for (let x=0;x<cw;x++){ if (!hv[y*cw+x]) continue; for (let dy=-2;dy<=2;dy++){ const yy=y+dy; if (yy<0||yy>=h) continue; for (let dx=-3;dx<=3;dx++){ const xx=x+dx; if (xx>=0&&xx<cw) hv2[yy*cw+xx]=1; } } }
    const ink = new Float32Array(flat.length); for (let i=0;i<flat.length;i++) ink[i] = hv2[i] ? 0 : Math.max(0, 228 - flat[i]);
    // supprime les restes de lignes horizontales (traits longs)
    const kk = w/1690, runMin = Math.round(110*kk);
    for (let y=0;y<h;y++){ let x=0; while (x<cw){ if (ink[y*cw+x] > 22){ let x2=x; while (x2<cw && ink[y*cw+x2] > 22) x2++; if (x2-x >= runMin) for (let q=x;q<x2;q++){ for (let dy=-1;dy<=1;dy++){ const yy=y+dy; if (yy>=0&&yy<h) ink[yy*cw+q]=0; } } x=x2; } else x++; } }
    const xmax = cw - Math.round(70*kk), xmin = Math.round(20*kk), Hc = Math.round(46*kk);
    const rowInk = new Float32Array(h); for (let y=0;y<h;y++){ let sum=0; for (let x=xmin;x<xmax;x++) sum+=ink[y*cw+x]; rowInk[y]=sum; }
    const win = new Float32Array(h); { let acc=0; for (let y=0;y<h;y++){ acc += rowInk[y]; if (y>=Hc) acc -= rowInk[y-Hc]; win[y-Hc+1 > 0 ? y-Hc+1 : 0] = acc; } }
    const tops = []; let best0 = 0; for (let y=0;y<h;y++) if (win[y]>best0) best0=win[y];
    const absMin = Hc * 140 * 18 * 0.06; // ≈ quelques caractères
    const work = new Float32Array(win);
    for (let it=0; it<14; it++){ let by=-1, bv=0; for (let y=0;y<h;y++) if (work[y]>bv){bv=work[y];by=y;} if (by<0 || bv < Math.max(absMin, best0*0.12)) break; tops.push(by); for (let y=Math.max(0,by-Math.round(Hc*1.4)); y<Math.min(h,by+Math.round(Hc*1.4)); y++) work[y]=0; }
    tops.sort((a,b)=>a-b);
    opt.debug && (opt.debug.bands = bands, opt.debug.tops = tops, opt.debug.a0 = a0, opt.debug.a1 = a1, opt.debug.size=[w,h,cw], opt.debug.absMin=absMin, opt.debug.best0=best0);
    return { ink, cw, h, k: kk, Hc, tops, flat };
  }
  // image propre de la colonne des tampons (texte gris foncé sur fond blanc), réduite pour l'OCR
  function renderClean(R, scale){
    const { ink, cw, h } = R; let mx = 0; for (let i=0;i<ink.length;i+=7) if (ink[i]>mx) mx=ink[i];
    const g = new Float32Array(ink.length); for (let i=0;i<g.length;i++) g[i] = 255 - Math.min(255, ink[i]*255/Math.max(1, mx*0.55));
    const cv = toCv(g, cw, h); if (!scale || scale === 1) return cv;
    const o = cvOf(Math.round(cw*scale), Math.round(h*scale)), c = o.getContext('2d'); c.imageSmoothingQuality='high'; c.drawImage(cv,0,0,o.width,o.height); return o; }
  root.ScanCard = { stampRows, renderClean };
})(typeof window !== 'undefined' ? window : this);
