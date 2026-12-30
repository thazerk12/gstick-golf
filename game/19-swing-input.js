  /* =================== swing input =================== */
  const touch = $('touch');
  function swingLen() { const Z = FEEL.swingZone, k = Z.clubK[G.club] || 1; return Math.min(Z.capMax, clamp(VH * Z.len, Z.lenMin, Z.lenMax) * k); }
  // round 7: power for a pull fraction f (FEEL.power): full swings f^exp up to 1 (round 13.1: and no further; it was linear to a 1.12 cap); putts f
  // Beta 1.1 (Taylor, Dec 29: "you should be able to swing the club further back so it can be like a longer swing on putting"):
  // a putt's pull runs to FEEL.putt.cap (full swings keep 1.12). Same roll curve below 1.12, so short and medium putts are unchanged
  function pullCap() { return isPutter() ? FEEL.putt.cap : 1.12; }
  function pullPower(f) { f = clamp(f, 0, pullCap()); return isPutter() ? f : G.club >= 8 ? powerCurve(FEEL.power.wedge, Math.min(f, 1)) : Math.pow(Math.min(f, 1), FEEL.power.exp); }
  // Beta 1.2: a smooth, always-rising curve through [x, y] points (monotone cubic, Fritsch-Carlson), for the wedges' pull -> power
  function powerCurve(P, x) {
    const n = P.length; if (x <= P[0][0]) return P[0][1]; if (x >= P[n - 1][0]) return P[n - 1][1];
    let i = 0; while (x > P[i + 1][0]) i++;
    const sl = (k) => (P[k + 1][1] - P[k][1]) / (P[k + 1][0] - P[k][0]);
    const tan = (k) => { if (k === 0) return sl(0); if (k === n - 1) return sl(n - 2); const a = sl(k - 1), b = sl(k); return a * b <= 0 ? 0 : 2 / (1 / a + 1 / b); };
    const h = P[i + 1][0] - P[i][0], t = (x - P[i][0]) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * P[i][1] + (t3 - 2 * t2 + t) * h * tan(i) + (-2 * t3 + 3 * t2) * P[i + 1][1] + (t3 - t2) * h * tan(i + 1);
  }   // round 15: PW and wedges gentler at the low end   // round 13.1: full swings stop at 100%; pulling past it only adds error (overswing)
  // the carry the card and the ring show for a full-swing power (lie and upgrades, no wind)
  function pullCarry(pw) { const c = E.CLUBS[G.club]; return E.carryFor(c, pw) * lieMul(c, G.lie); }
  // finger trail for the swing overlay, kept in fixed arrays so moving the finger allocates nothing
  const TRAIL = { x: new Float32Array(60), y: new Float32Array(60), t: new Float64Array(60), n: 0, h: 0 };
  function trailPush(x, y, t) { const i = TRAIL.h; TRAIL.x[i] = x; TRAIL.y[i] = y; TRAIL.t[i] = t; TRAIL.h = (i + 1) % 60; if (TRAIL.n < 60) TRAIL.n++; }
  // ---- round 6 gestures: one rule, no zones. A one-finger press anywhere but a button (the top cards let touches through) waits
  // for FEEL.gesture.decidePx of movement. Within swingDeg of straight down it is a swing and the press point is the start line,
  // exactly as before (the samples so far are replayed into it); anything else turns the aim (sideways movement only). A tap
  // does nothing in aim. The full pull is swingLen wherever it starts; started low, its power stops growing at the bottom edge
  function pressDecide(p, x, y) {
    const dx = x - p.x0, dy = y - p.y0, Gs = FEEL.gesture;
    if (Math.hypot(dx, dy) < Gs.decidePx) return null;
    return dy > 0 && Math.atan2(Math.abs(dx), dy) <= Gs.swingDeg * D2R + 1e-9 ? 'swing' : 'aim';   // 35 deg itself is a swing
  }
  function onDown(e) {
    Snd.init();
    if (G.paused || e.button > 0) return;
    if (G.crowdCam) return;   // career round: only the Skip pill skips a patron's line (round 17.2-20: a tap skipped the crowd cam)
    if (G.mode === 'flyover') { FLY.hold = true; return; }   // round 18: hold to go faster
    if (G.mode === 'intro') { G.timer = 99; return; }   // round 20: straight to the address
    if (G.mode === 'impact') return;
    if (G.mode === 'flight') { G.ff = true; return; }
    if (G.mode === 'settle') { G.timer = Math.min(G.timer, 0.15); Bub.hurry(); return; }   // round 20: a waiting line comes now, not never
    if (G.mode === 'holed') { G.timer = Math.min(G.timer, 0.3); Bub.hurry(); return; }
    if (G.mode !== 'aim') return;
    if ($('toast').classList.contains('show')) hideTransients('banner');   // round 20: the last shot's toast stays up at address until a touch
    const x = e.clientX, y = e.clientY;
    try { touch.setPointerCapture(e.pointerId); } catch (er) { /* ignore */ }
    if (G.map || G.look) { viewDown(e.pointerId, x, y); return; }
    if (G.press || G.aimDrag) return;   // one finger at a time
    G.aimCoast = null;                  // a press catches a coasting aim
    G.press = { id: e.pointerId, x0: x, y0: y, t0: performance.now(), smp: [] };
  }
  function onMove(e) {
    if (G.vptr && G.vptr.has(e.pointerId)) { viewMove(e.pointerId, e.clientX, e.clientY); return; }
    const now = performance.now();
    // when the sample was taken: the event's own timestamp if it is on this clock (it is on phones), else the handling time.
    // Used only for the club's prediction; the shot (tempo clock, power, path) still runs on the handling time
    const tS = e.timeStamp > 0 && Math.abs(e.timeStamp - now) < 100 ? e.timeStamp : now;
    const p = G.press;
    if (p && e.pointerId === p.id) {
      p.smp.push([e.clientX, e.clientY, now, tS]);
      const k = pressDecide(p, e.clientX, e.clientY);
      if (!k) return;
      G.press = null;
      G.gesture = { kind: k, x0: p.x0, y0: p.y0, x: e.clientX, y: e.clientY, n: p.smp.length };
      if (k === 'swing') startSwing(p); else startAimDrag(p, e.clientX, now);
      return;
    }
    if (G.aimDrag && e.pointerId === G.aimDrag.id) { aimDragTo(e.clientX, now); return; }
    const s = G.swing;
    if (!s || e.pointerId !== s.id || G.mode !== 'swing') return;
    swingMove(s, e.clientX, e.clientY, now, tS);
  }
  // a swing from a decided press: the same state the press would have made, then every sample since replayed in order
  function startSwing(p) {
    const s = G.swing = { id: p.id, x0: p.x0, y0: p.y0, x: p.x0, y: p.y0, xLow: p.x0, yLow: p.y0, maxDy: 0, phase: 'back', power: 0, pull: 0, t0: p.t0, tBottom: 0, tLift: p.t0, ix: p.x0 };
    TRAIL.n = 0; trailPush(p.x0, p.y0, p.t0);
    G.mode = 'swing'; G.beamT = 99; updateHUD(true); Bub.swingStart();   // round 17: the swing fades any bubble at once
    for (const q of p.smp) { if (G.swing !== s || G.mode !== 'swing') break; swingMove(s, q[0], q[1], q[2], q[3]); }
  }
  // one finger sample of a swing (x, y CSS px; now: handling time; tS: the sample's own time)
  function swingMove(s, x, y, now, tS) {
    const px = s.x, py = s.y;
    s.x = x; s.y = y;
    if (!s.raw) s.raw = []; if (s.raw.length < 120) s.raw.push([Math.round(x - s.x0), Math.round(y - s.y0), Math.round((tS != null ? tS : now) - s.t0)]);   // round 15: the shot log keeps the raw pull
    trailPush(s.x, s.y, now);
    // touch sample interval: mean of the last 4, clamped; it sets how far the downswing is predicted past a sample
    if (s.tm != null && tS > s.tm) { s.iv = s.iv || []; s.iv.push((tS - s.tm) / 1000); if (s.iv.length > 4) s.iv.shift(); let m = 0; for (const v of s.iv) m += v; s.touchDt = clamp(m / s.iv.length, FEEL.down.predictMin, FEEL.down.predictMax); }
    s.tm = tS;
    const L = swingLen();
    const dy = s.y - s.y0;
    if (s.phase === 'back') {
      if (dy > s.maxDy) { s.maxDy = dy; s.tBottom = now; s.xLow = s.x; s.yLow = s.y; }
      // a pause at the bottom is not part of the downswing. A still finger may send no events at all,
      // so the first sample that has risen is credited at most one frame (17 ms) of travel
      if (s.maxDy - dy <= FEEL.tempoLift) { s.tLift = now; s.lifted = false; }
      else if (!s.lifted) { s.lifted = true; s.tLift = Math.max(s.tLift, now - 17); }
      s.pull = clamp(s.maxDy / L, 0, pullCap()); s.pullRaw = s.maxDy / L; s.power = pullPower(s.pull) * (s.leak || 1);
      if (s.maxDy > 10 && dy < s.maxDy - Math.max(14, s.maxDy * 0.12)) { s.phase = 'down'; s.tDown = s.tLift; }
    } else if (dy > s.maxDy) { s.phase = 'back'; s.maxDy = dy; s.tBottom = now; s.tLift = now; s.lifted = false; s.pull = clamp(s.maxDy / L, 0, pullCap()); s.pullRaw = s.maxDy / L; s.power = pullPower(s.pull) * (s.leak || 1); s.xLow = s.x; s.yLow = s.y; }
    // club reversal (how the club moves only; the shot's threshold above is unchanged): the first sample revPx above the
    // lowest point starts the club down, and finger progress u (0 at the lowest point, 1 at the start line) drives it
    const rise = s.maxDy - dy;
    // the last three (time, progress) samples since the lowest point, for the finger's speed and acceleration at each sample
    const uR = clamp(rise / Math.max(1, s.maxDy), 0, 1);
    if (!s.hq || dy >= s.maxDy) { s.hq = [[tS, 0]]; if (s.ls) s.ls.n = 0; }
    else {
      const q = s.hq, l = q[q.length - 1];
      if (tS - l[0] > 1e-4) {
        q.push([tS, uR]); if (q.length > 3) q.shift();
        // running sums for the least-squares fit of every sample since the lowest point (club downswing estimate only)
        if (uR > 0) {
          const L2 = s.ls || (s.ls = { n: 0 });
          if (!L2.n) { L2.t0 = tS / 1000; L2.S0 = L2.S1 = L2.S2 = L2.S3 = L2.S4 = L2.U0 = L2.U1 = L2.U2 = 0; }
          const x = tS / 1000 - L2.t0, x2 = x * x;
          L2.n++; L2.xl = x; L2.S0 += 1; L2.S1 += x; L2.S2 += x2; L2.S3 += x2 * x; L2.S4 += x2 * x2; L2.U0 += uR; L2.U1 += uR * x; L2.U2 += uR * x2;
        }
      } else l[1] = uR;
    }
    if (!s.rev) { if (s.maxDy > 10 && rise >= FEEL.down.revPx) { s.rev = true; s.tRev = now; s.u = 0; s.uv = 0; s.ua = 0; s.ut = tS; s.useq = 0; } }
    else if (rise <= 0) s.rev = false;
    if (s.rev) {
      // speed and acceleration at this sample from a quadratic through the last three samples (two: accelerating from rest)
      const q = s.hq, n = q.length;
      if (n >= 3) {
        const [a0, a1, a2] = q, f01 = (a1[1] - a0[1]) / ((a1[0] - a0[0]) / 1000), f12 = (a2[1] - a1[1]) / ((a2[0] - a1[0]) / 1000), f012 = (f12 - f01) / ((a2[0] - a0[0]) / 1000);
        s.uv = Math.max(0, f12 + f012 * (a2[0] - a1[0]) / 1000); s.ua = 2 * f012;
      } else if (n === 2) { const d = (q[1][0] - q[0][0]) / 1000; s.ua = 2 * q[1][1] / (d * d); s.uv = s.ua * d; }   // from rest at the lowest sample
      s.u = uR; s.ut = tS; s.useq = (s.useq || 0) + 1;
    }
    if (s.phase === 'down' && s.y <= s.y0) {
      // crossed the start line: impact
      const f = (py - s.y0) / Math.max(1e-3, py - s.y);
      s.ix = px + (s.x - px) * clamp(f, 0, 1);
      fire(now);
    }
  }
  // aim drag: only the sideways part turns the aim (putter finer); on release it coasts (FEEL.aim)
  function aimSens() { return isPutter() ? FEEL.aim.puttSens : FEEL.aim.sens; }
  function startAimDrag(p, x, now) { G.aimDrag = { id: p.id, x: p.x0, t: p.t0, v: 0, to: G.aim, hist: [[p.t0, G.aim]] }; aimDragTo(x, now); }
  function aimDragTo(x, now) {
    const d = G.aimDrag, A = FEEL.aim, dx = x - d.x, dtS = Math.max(0.004, (now - d.t) / 1000);
    d.v += (Math.abs(dx) / dtS - d.v) * (1 - Math.exp(-dtS / 0.04)); d.x = x; d.t = now;
    d.to -= dx * aimSens() * lerp(A.slow, 1, E.smoothstep(A.v0, A.v1, d.v)); G.beamT = 0;
    d.hist.push([now, d.to]);
    while (d.hist.length > 2 && now - d.hist[1][0] > A.velWin * 1000) d.hist.shift();   // ms clock, s tuning
  }
  // each frame: the aim eases to where the finger has put it
  function stepAimDrag(dt) {
    const d = G.aimDrag; if (!d) return;
    const e = (d.to - G.aim) * (1 - Math.exp(-dt / FEEL.aim.tau)); if (Math.abs(e) > 1e-7) { G.aim += e; G.previewDirty = true; G.beamT = 0; }
  }
  function endAimDrag(now) {
    const d = G.aimDrag; G.aimDrag = null; if (!d) return;
    const A = FEEL.aim, h = d.hist, l = h[h.length - 1];
    let v = 0;
    if (now - l[0] <= A.velWin * 1000) { const f = h[0], dt = (l[0] - f[0]) / 1000; if (dt > 1e-3) v = (l[1] - f[1]) / dt; }
    v = clamp(v, -A.coastMax, A.coastMax);
    G.aimCoast = Math.abs(v) > 1e-3 || Math.abs(d.to - G.aim) > 1e-5 ? { v, t: 0, rest: d.to - G.aim } : null; G.beamT = 0;   // rest: what the ease still owes
  }
  // the coast: aim speed v e^(-t/coastTau), stopped at coastT s (exact integral per frame)
  function stepAimCoast(dt) {
    const c = G.aimCoast; if (!c) return;
    const A = FEEL.aim, t1 = Math.min(c.t + dt, A.coastT);
    G.aim += c.v * A.coastTau * (Math.exp(-c.t / A.coastTau) - Math.exp(-t1 / A.coastTau));
    { const g = c.rest * (1 - Math.exp(-dt / A.tau)); G.aim += g; c.rest -= g; }
    c.t = t1; G.previewDirty = true;
    if (c.t >= A.coastT) G.aimCoast = null;
  }
  // look mode and the map: one finger pans (the ground follows the finger), two pinch to zoom. Nothing aims or picks a club
  function curView() { return G.look || G.view; }
  function viewDown(id, x, y) {
    if (!G.vptr) G.vptr = new Map();
    G.vptr.set(id, { x, y });
    if (G.vptr.size === 2) { const [a, b] = [...G.vptr.values()]; G.pinch = { d0: Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)), z0: curView().zoom }; }
  }
  function viewMove(id, x, y) {
    const P = G.vptr.get(id), V = curView(), L = FEEL.look;
    if (G.look && G.look.phase === 'out') return;
    if (G.vptr.size >= 2) {
      P.x = x; P.y = y;
      if (!G.pinch) return;
      const [a, b] = [...G.vptr.values()];
      V.zoom = clamp(G.pinch.z0 * G.pinch.d0 / Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)), L.zoomMin, L.zoomMax);
      return;
    }
    const dx = x - P.x, dy = y - P.y; P.x = x; P.y = y;
    viewPan(V, dx, dy);
  }
  function viewUp(id) { G.vptr.delete(id); if (G.vptr.size < 2) G.pinch = null; }
  // pan by a finger move (px): metres per px at the view's focus; screen-down moves are stretched by the ground's tilt
  function viewPan(V, dx, dy) {
    const L = FEEL.look, d = cam.pos.distanceTo(cam.look), m = d * 2 * Math.tan(camera.fov * D2R / 2) / VH * L.panK;
    const sd = Math.max(0.35, (cam.pos.y - cam.look.y) / Math.max(d, 1e-3));
    let fx = cam.look.x - cam.pos.x, fz = cam.look.z - cam.pos.z; const fl = Math.hypot(fx, fz) || 1; fx /= fl; fz /= fl;
    const rx = -fz, rz = fx;   // screen right on the ground
    V.px += -rx * dx * m + fx * dy * m / sd; V.pz += -rz * dx * m + fz * dy * m / sd;
    const r = Math.hypot(V.px, V.pz); if (r > L.panMax) { V.px *= L.panMax / r; V.pz *= L.panMax / r; }
  }

  function fire(now) {
    const s = G.swing; if (!s) return;
    const L = swingLen();
    if (s.pull < 0.03) { cancelSwing(); return; }   // round 7: on the pull (3% of swingLen), not the curved power
    // club path from the flick's angle (round 5): the upstroke from the lowest point to where it crosses the start line, from
    // straight up, right +. Right-handed: right is in-to-out (push-draw), left is out-to-in (pull-fade/slice). f = tan(phi) goes
    // through FEEL.path (a dead zone, then a soft slope). The backswing's own angle (press -> lowest point) is kept for display only
    const fRaw = flickTan(s.ix, s.y0, s), bias = flickBias(s.pull), f = fRaw - bias, swipe = pathMap(f);   // round 16: less your natural line
    flickLearn(fRaw, s.pull);
    // round 22: the slant shapes the shot (a draw leaning right, a fade leaning left); learned before this swing's own sample goes in
    const slant = slantOf(s, s.ix), slantNat = slantNatural(), shape = slantShape(slant, s.pull);
    slantLearn(slant, f, s.pull);
    G.phi = Math.atan(f) * 180 / Math.PI;
    G.beta = Math.atan2(s.xLow - s.x0, Math.max(1e-3, s.yLow - s.y0)) * 180 / Math.PI;
    CV.alphaT = swipe;
    const dev = -swipe;
    const td = (now - s.tDown) / 1000;
    const TP = FEEL.tempo, tempoMul = isPutter() ? 1 : td <= TP.slow ? 1 : clamp(1 - (td - TP.slow) * TP.perS, TP.min, 1);   // round 6: no tempo on putts
    const K = FEEL.quick, qk = isPutter() ? 0 : (1 - E.smoothstep(K.q1, K.q0, td)) * E.smoothstep(K.p0, 1, s.power);
    G.swingStats = { phi: G.phi, beta: G.beta };
    G.logIn = { pull: +s.pull.toFixed(3), L: Math.round(L), pullRaw: +(s.pullRaw || s.pull).toFixed(3), f: +f.toFixed(4), fRaw: +fRaw.toFixed(4), bias: +bias.toFixed(4), swipe: +swipe.toFixed(4), td: +td.toFixed(3), tempoMul: +tempoMul.toFixed(3), qk: +qk.toFixed(3),
      slant: +slant.toFixed(4), slantNat: +slantNat.toFixed(4), shape: +shape.toFixed(3),
      press: [Math.round(s.x0), Math.round(s.y0)], low: [Math.round(s.xLow - s.x0), Math.round(s.yLow - s.y0)], cross: Math.round(s.ix - s.x0), raw: thinRaw(s.raw || []) };
    // the finger commits the swing; the shot fires when the clubhead actually reaches the ball
    G.pendingShot = { shape, power: s.power, dev: dev * (1 + K.wild * qk), tempoMul: tempoMul * (1 + K.add * qk), f, over: isPutter() ? 0 : Math.max(0, (s.pullRaw || s.pull) - 1) };   // round 16: the real pull past full   // round 13.1: over = the pull past full (power stays at 100%)
    G.flashAt = { x: s.ix, y: s.y0 };
    if (!CV.spec || CV.ci !== G.club) setupClub(G.club);
    clubCommit();
    G.swing = null;
    G.mode = 'impact';
  }
  function cancelSwing() { G.swing = null; if (G.mode === 'swing') G.mode = 'aim'; }
  function onUp(e) {
    if (G.ff) G.ff = false;
    FLY.hold = false;
    if (G.vptr && G.vptr.has(e.pointerId)) { viewUp(e.pointerId); return; }
    if (G.press && e.pointerId === G.press.id) { const p = G.press; G.press = null; G.gesture = { kind: 'tap', x0: p.x0, y0: p.y0 }; return; }   // a tap does nothing in aim
    if (G.aimDrag && e.pointerId === G.aimDrag.id) { endAimDrag(performance.now()); return; }
    const s = G.swing;
    if (!s || e.pointerId !== s.id) return;
    // released during a fast flick before crossing: count it if it was clearly moving up and near the line
    if (s.phase === 'down' && s.y < s.y0 + swingLen() * 0.22) { s.ix = s.x; fire(performance.now()); return; }
    cancelSwing();
  }
  touch.addEventListener('pointerdown', onDown);
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', (e) => {
    if (G.swing && e.pointerId === G.swing.id) cancelSwing();
    if (G.press && e.pointerId === G.press.id) G.press = null;
    if (G.aimDrag && e.pointerId === G.aimDrag.id) G.aimDrag = null;
    if (G.vptr && G.vptr.has(e.pointerId)) viewUp(e.pointerId);
    G.ff = false; FLY.hold = false;
  });
  $('btnSkip').addEventListener('click', (e) => { e.stopPropagation(); flyEnd(); });   // round 18
  $('btnSkip').addEventListener('pointerdown', (e) => e.stopPropagation());
  touch.addEventListener('wheel', (e) => {
    if (G.mode !== 'aim' || G.paused) return;
    e.preventDefault();
    const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    if (G.map || G.look) { const V = curView(), L = FEEL.look; V.zoom = clamp(V.zoom * Math.exp(d * 0.002), L.zoomMin, L.zoomMax); return; }
    G.aim -= d * (isPutter() ? 0.0004 : 0.0012); G.previewDirty = true; G.beamT = 0;
  }, { passive: false });

  window.addEventListener('keydown', (e) => {
    if (MK.on || (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName || ''))) return;   // round 24: typing a note or a name
    if (CUT.on) { if ((e.key === 'Enter' || e.key === 'Escape') && CUT.pillOn) cutSkip(); else cutTap(); e.preventDefault(); return; }   // career round: keys show the Skip pill; Enter or Esc on it skips
    if (e.key === 'ArrowLeft') G.keys.left = true;
    else if (e.key === 'ArrowRight') G.keys.right = true;
    else if (e.key === 'Shift') G.keys.shift = true;
    else if (e.key === 'ArrowUp' && G.mode === 'aim' && !G.look) { changeClub(-1); e.preventDefault(); }
    else if (e.key === 'ArrowDown' && G.mode === 'aim' && !G.look) { changeClub(1); e.preventDefault(); }
    else if ((e.key === 'm' || e.key === 'M') && G.mode === 'aim' && !G.look) toggleMap();
    else if ((e.key === 'l' || e.key === 'L') && G.mode === 'aim') toggleLook();
    else if (e.key === ' ') { if (G.mode === 'flight') G.ff = true; else if (G.mode === 'intro') G.timer = 99; else if (G.mode === 'flyover') flyEnd(); e.preventDefault(); }
    else if (e.key === 'Escape') { if (G.paused) resume(); else if (['aim', 'flight', 'settle', 'intro', 'flyover'].includes(G.mode)) pause(); }
  });
  window.addEventListener('keyup', (e) => {
    if (e.key === 'ArrowLeft') G.keys.left = false;
    else if (e.key === 'ArrowRight') G.keys.right = false;
    else if (e.key === 'Shift') G.keys.shift = false;
    else if (e.key === ' ') G.ff = false;
  });

  function changeClub(d) {
    let c = G.club;
    for (let k = 0; k <= PT; k++) { c += d; if (c < 0) c = PT; if (c > PT) c = 0; if (!E.CLUBS[c].empty) break; }   // round 14: skip empty slots
    if (c === 0 && G.lie !== S.TEE && E.CLUBS[0].id === 'DR') { /* driver off the deck is allowed */ }
    G.club = c; G.previewDirty = true; Snd.play('tick'); updateHUD(true);
  }
  // round 6: the map is look-only (drag pans, pinch zooms); it opens centred and unzoomed
  function toggleMap() {
    if (G.look) return;
    G.map = !G.map; G.view = { px: 0, pz: 0, zoom: 1 }; G.press = null; G.aimDrag = null; G.aimCoast = null; G.vptr = null; G.pinch = null; G.beamT = 99;
    Snd.play('tick'); updateHUD(true);
  }
  // round 6: the camera preset (Close, Standard, High) cycles from the bottom bar and is saved; it applies at address and on putts
  function cycleCam() {
    if (G.mode !== 'aim' || G.look) return;
    const i = CAM_PRESETS.indexOf(camPreset()); save.settings[isPutter() ? 'camPutt' : 'cam'] = CAM_PRESETS[(i + 1) % CAM_PRESETS.length]; persist();   // Beta 1.1: putts have their own
    Snd.play('tick'); updateHUD(true);
  }
  $('clubPrev').addEventListener('click', () => { if (G.mode === 'aim' && !G.look) changeClub(-1); });
  $('clubNext').addEventListener('click', () => { if (G.mode === 'aim' && !G.look) changeClub(1); });
  $('btnMap').addEventListener('click', () => { if (G.mode === 'aim') toggleMap(); });
  $('btnPause').addEventListener('click', () => pause());
  $('btnCam').addEventListener('click', cycleCam);
  $('btnLook').addEventListener('click', toggleLook);
  // hold to fast-forward (what a tap in flight does)
  $('btnFF').addEventListener('pointerdown', (e) => { if (G.mode === 'flight') { G.ff = true; e.preventDefault(); } });
  for (const t of ['pointerup', 'pointerleave', 'pointercancel']) $('btnFF').addEventListener(t, () => { G.ff = false; });

