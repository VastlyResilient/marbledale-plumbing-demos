/* Marbledale scroll film: one shared player for the three demos.
   The film is a frame sequence drawn on a <canvas> (never <video>), so it plays under iPhone Low Power Mode and Reduce Motion.
   Nothing moves by itself: the page tells the player where the playhead is with film.set(p), p from 0 to 1.

   const film = MFilm({ canvas, base: '../film/', n: 144, anchor: { d: [.5, .5], m: [.5, .5] } });
   film.set(0.37);          // draw the frame at 37% of the film (call from your scroll handler; cheap, draws at most once per rAF)
   film.ready               // Promise: first frame is on the canvas
   film.frame               // frame index on screen
   film.portrait            // true when the 9:16 phone cut (fa-m) is in use

   Frames: base + 'fa-d/000.webp' … (1600x900, whole 16:9 frame) and base + 'fa-m/000.webp' … (720x1280, a 9:16 window cut from the
   same 4K film, following the action). The set is picked from the screen: taller than wide = the phone cut (pass pick: 'box' to pick from
   the canvas's own layout box instead). Size the canvas with CSS (width/height); scale or move it with transforms only. The picture covers the
   canvas (like object-fit: cover) around the anchor point.
   Memory: compressed frames are kept; only frames near the playhead stay decoded (iPhone Safari reloads the tab above ~300 MB). */
(function () {
  const pad = (i) => String(i).padStart(3, '0');
  window.MFilm = function (o) {
    const can = o.canvas, ctx = can.getContext('2d', { alpha: false }), N = o.n || 144, base = o.base || '../film/';
    const anchor = Object.assign({ d: [.5, .5], m: [.5, .5] }, o.anchor || {});
    const KEEP = o.keep || 14, CONC = 6;
    let portrait = false, dir = '', blobs = new Array(N), bmp = new Map(), busy = new Set();
    let target = 0, shown = -1, raf = 0, gen = 0, firstDone, ext = 'webp';
    const api = { frame: 0, portrait: false, n: N, loaded: 0 };
    api.ready = new Promise((r) => { firstDone = r; });

    /* which cut: by the screen's shape (default), or by the canvas's own layout box with { pick: 'box' } */
    const pickSet = () => o.pick === 'box' ? can.clientHeight > can.clientWidth * 1.02 : innerHeight > innerWidth * 1.02;
    const size = () => {
      const r = { width: can.clientWidth, height: can.clientHeight }; if (!r.width || !r.height) return; /* layout size: CSS transforms on the canvas never resize it */
      const dpr = Math.min(window.devicePixelRatio || 1, 2, 2560 / Math.max(r.width, r.height));
      const w = Math.round(r.width * dpr), h = Math.round(r.height * dpr);
      if (w !== can.width || h !== can.height) { can.width = w; can.height = h; shown = -1; }
      const p = pickSet(); if (p !== portrait || !dir) { portrait = p; api.portrait = p; start(); }
      req();
    };
    const decode = (i) => {
      if (bmp.has(i) || busy.has(i) || !blobs[i]) return; busy.add(i); const g = gen;
      const done = (b) => { busy.delete(i); if (g !== gen) { if (b && b.close) b.close(); return; } bmp.set(i, b); if (shown !== target) req(); };
      if (window.createImageBitmap) createImageBitmap(blobs[i]).then(done, () => busy.delete(i));
      else { const im = new Image(), u = URL.createObjectURL(blobs[i]); im.onload = () => { URL.revokeObjectURL(u); done(im); }; im.onerror = () => busy.delete(i); im.src = u; }
    };
    const near = (f) => { if (bmp.has(f)) return f; for (let d = 1; d < N; d++) { if (bmp.has(f - d)) return f - d; if (bmp.has(f + d)) return f + d; } return -1; };
    const paint = () => {
      raf = 0; const f = target;
      for (let d = 0; d <= KEEP; d++) { if (f + d < N) decode(f + d); if (f - d >= 0) decode(f - d); }
      if (bmp.size > KEEP * 2 + 6) for (const [k, b] of bmp) if (Math.abs(k - f) > KEEP + 2 && k !== 0 && k !== N - 1) { if (b.close) b.close(); bmp.delete(k); }
      const k = near(f); if (k < 0 || k === shown) return;
      const im = bmp.get(k), iw = im.width || im.naturalWidth, ih = im.height || im.naturalHeight, a = portrait ? anchor.m : anchor.d;
      const s = Math.max(can.width / iw, can.height / ih), w = iw * s, h = ih * s;
      ctx.drawImage(im, (can.width - w) * a[0], (can.height - h) * a[1], w, h);
      shown = k; api.frame = k; if (firstDone) { firstDone(); firstDone = null; }
      if (k !== f) req();
    };
    const req = () => { if (!raf) raf = requestAnimationFrame(paint); };
    const start = () => {
      const g = ++gen; dir = base + (portrait ? 'fa-m/' : 'fa-d/'); blobs = new Array(N); api.loaded = 0;
      for (const b of bmp.values()) if (b.close) b.close(); bmp = new Map(); busy = new Set(); shown = -1;
      const seen = new Set(), q = [], add = (i) => { if (i >= 0 && i < N && !seen.has(i)) { seen.add(i); q.push(i); } };
      add(target); add(0); add(N - 1); for (const st of [8, 4, 2, 1]) for (let i = 0; i < N; i += st) add(i);
      let k = 0; const next = () => {
        if (g !== gen || k >= q.length) return;
        /* nearest the playhead first among the next few in line */
        let best = k, bd = 1e9; for (let j = k; j < Math.min(q.length, k + 12); j++) { const d = Math.abs(q[j] - target); if (d < bd) { bd = d; best = j; } }
        const i = q[best]; q[best] = q[k]; k++;
        fetch(dir + pad(i) + '.' + ext).then((r) => r.ok ? r.blob() : null).then((b) => { if (g !== gen) return; if (b) { blobs[i] = b; api.loaded++; if (Math.abs(i - target) <= KEEP || bmp.size === 0) { decode(i); } } next(); }, next);
      };
      for (let c = 0; c < CONC; c++) next();
    };
    api.set = (p) => { const f = Math.max(0, Math.min(N - 1, Math.round(p * (N - 1)))); if (f !== target) { target = f; req(); } };
    api.resize = size;
    /* WebP check, then go */
    const t = new Image(); t.onload = t.onerror = () => { ext = t.width > 0 ? 'webp' : 'jpg'; size(); };
    t.src = 'data:image/webp;base64,UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA';
    if (window.ResizeObserver) new ResizeObserver(size).observe(can); else addEventListener('resize', size);
    return api;
  };
})();
