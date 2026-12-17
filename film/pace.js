/* Pace limiter for pinned scroll stages (Alliance Heating & Air, Dec 12 2026; rule 12 in references/scroll-smoothness.md).
   Owner: "make the scrolling more smoother, gradual. Not overly fast as it is now, nor overly slow."
   Round 8 values below (ramps about 0.3 s, two smoothing stages; reset with PACE.jump(m, p)).
   A stage follows the scroll, but never faster than V screens of scroll a second; it sets off over about 0.15 s, lands softly at a
   definite moment, follows a slow drag almost exactly, and when far behind speeds up so it is never more than about T seconds late.

   Use, in the page's one scroll scheduler (runs in requestAnimationFrame, re-queues itself while any stage is still moving):
     const dt = lastTs ? Math.min(.05, (ts - lastTs) / 1000) : 1 / 60;
     for each stage m: { sec, st, update(p), sp }            // sp = (sec.offsetHeight - st.offsetHeight) / innerHeight, set on layout
       let p = pinProgress(m);                                // 0..1 from the scroll position
       if (stage is on screen && !arrivedByJumpFromFarAway) { const tgt = p; p = PACE.step(m, tgt, dt, m.sp); if (p !== tgt) busy = true; }
       else { m.pp = p; m.pv = 0; }
       if (p !== m.p) { m.p = p; m.update(p); }               // film.set(), words, shading: all from the paced p
     lastTs = busy ? ts : 0; if (busy) requestAnimationFrame(run);
   Never reset m.pp on a re-layout (a film switching on, the phone's address bar resizing the page): that makes the stage jump.
   ?pace=0 switches it off for measuring; ?pv= ?pa= ?pd= ?pt= try other values. */
/* Round 8 (Bobby, Dec 12 2026: "Make it 10x more smoother"). Measured on round 7: a move set off in 50-180 ms and landed in
   75-140 ms (abrupt), so the ramps are now about 0.3 s each, and the limiter's output passes through two short smoothing stages
   (TS seconds each) so the speed has no corners. A slow drag still follows closely (about 40 px behind at half a screen a second). */
window.PACE = (() => {
  const q = (k, v) => { const m = location.search.match(new RegExp('[?&]' + k + '=([\\d.]+)')); return m ? +m[1] : v; };
  const V = q('pv', 1.25), A = q('pa', 4), D = q('pd', 4.5), T = q('pt', .8), TS = q('ps', .028);
  return { on: !/[?&]pace=0\b/.test(location.search), V, A, D, T, TS,
    /* put a stage exactly where the scroll is (off screen, first run, a jump from far away) */
    jump(m, p) { m.pp = m.s1 = m.s2 = p; m.pv = 0; return p; },
    /* m: { pp: the limiter's value, pv: its speed in screens a second, s1/s2: the smoothing stages }, p: where the scroll is,
       dt: seconds, sp: the run's length in screens. Returns the value to show. */
    step(m, p, dt, sp) {
      if (m.pp === undefined || m.pp === null || m.s2 === undefined) return this.jump(m, p);
      const d = (p - m.pp) * sp, ad = Math.abs(d), dir = d < 0 ? -1 : 1;
      if (ad < .0004) { m.pp = p; m.pv = 0; }
      else {
        let v = (m.pv || 0) * dir;
        const top = Math.max(V, ad / T), vt = Math.min(top, Math.sqrt(2 * D * ad));
        v = v < 0 ? v + 2 * D * dt : v + A * dt * (top / V);
        if (v > vt) v = vt;
        const st = v * dt;
        if (st >= ad) { m.pp = p; m.pv = 0; } else { m.pv = v * dir; m.pp += dir * st / sp; }
      }
      if (TS <= 0) { m.s1 = m.s2 = m.pp; return m.pp; }
      const k = 1 - Math.exp(-dt / TS);
      m.s1 += (m.pp - m.s1) * k; m.s2 += (m.s1 - m.s2) * k;
      if (m.pp === p && Math.abs(m.s2 - p) * sp < .0005) { m.s1 = m.s2 = p; return p; }
      return m.s2;
    } };
})();
