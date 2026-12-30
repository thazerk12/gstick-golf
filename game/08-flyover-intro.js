  /* ---- round 20: the hole intro and the course flyover, rebuilt as calm moves (round 18's swung the look 180 deg over the pin,
     spun overhead and ran up to 300 m/s; Taylor: "disorienting... doesn't look very streamlined").
     Hole intro, the same on every hole: the camera starts at rest high behind the tee looking down the hole, glides forward at
     one height over the line of play (eased in and out; it turns only as much as the hole bends), stops short of the green
     looking at the pin, dips to the haze for a moment and lands on the ball's address. Tap skips (straight to the address).
     Course flyover (a new round's first hole, the scenery file's `intro`): the same kind of move through the file's landmarks:
     one cruising height, one speed, the look turning at most INTRO.flyTurn deg/s and never away from the way it flies; it ends
     at rest exactly where hole 1's intro starts. Hold = 3x, Skip ends it, as round 18 ---- */
  const INTRO = { dip: 0.16, land: 0.5, landBack: 6, landUp: 2.2, ramp: 0.7, stop: 0.8, flyTurn: 18, flyPitchTurn: 8, flyV: 36, flyVMax: 50, flyMax: 16 };
  const D2D = 180 / Math.PI;
  // a smoothed copy: max over +-r (so the result never dips under the input), then the mean over +-r
  function liftSmooth(a, r) {
    const n = a.length, m = new Float32Array(n), o = new Float32Array(n);
    for (let i = 0; i < n; i++) { let v = -1e9; for (let k = Math.max(0, i - r); k <= Math.min(n - 1, i + r); k++) v = Math.max(v, a[k]); m[i] = v; }
    for (let i = 0; i < n; i++) { let v = 0, c = 0; for (let k = i - r; k <= i + r; k++) { v += m[clamp(k, 0, n - 1)]; c++; } o[i] = v / c; }
    return o;
  }
  function boxSmooth(a, r) { const n = a.length, o = new Float32Array(n); for (let i = 0; i < n; i++) { let v = 0, c = 0; for (let k = i - r; k <= i + r; k++) { v += a[clamp(k, 0, n - 1)]; c++; } o[i] = v / c; } return o; }
  // distance fraction at time t of a move of length T: eased in over `ra` s and out over `rb` s (sine ramps), constant speed between
  function trapU(t, T, ra, rb) {
    const v = 1 / (T - (ra + rb) / 2); t = clamp(t, 0, T);
    if (t < ra) return v / 2 * (t - ra / Math.PI * Math.sin(Math.PI * t / ra));
    const tb = T - t; if (tb < rb) return 1 - v / 2 * (tb - rb / Math.PI * Math.sin(Math.PI * tb / rb));
    return v * (ra / 2 + t - ra);
  }
  function introPlan(h) {
    const b = G.ball, A = addrFor(G.club), ax = Math.sin(G.aim), az = Math.cos(G.aim), P = h.pts, Ls = Math.max(30, P[P.length - 1].s), pin = h.pin;
    const lineAt = (s, o) => {   // the line of play at s (straight on behind the tee)
      if (s <= 0) { const a = P[0], c = P[1], l = Math.hypot(c.x - a.x, c.z - a.z) || 1; o.x = a.x + (c.x - a.x) / l * s; o.z = a.z + (c.z - a.z) / l * s; return o; }
      let i = 0; while (i < P.length - 2 && P[i + 1].s < s) i++;
      const a = P[i], c = P[i + 1], t = clamp((s - a.s) / Math.max(1e-6, c.s - a.s), 0, 1); o.x = lerp(a.x, c.x, t); o.z = lerp(a.z, c.z, t); return o;
    };
    // height over the (smoothed) ground, start behind the tee, stop short of the pin, how far ahead the look leads
    const H = clamp(14 + Ls * 0.075, 22, 50), s0 = -clamp(Ls * 0.07, 18, 32), s1 = Math.max(Ls * 0.45, Ls - clamp(H * 1.6, 40, 80)), La = clamp(Ls * 0.42, 55, 190);
    const N = Math.max(30, Math.ceil((s1 - s0) / 3)), q = { x: 0, z: 0 }, X = new Float32Array(N + 1), Z = new Float32Array(N + 1), Gd = new Float32Array(N + 1), Yw = new Float32Array(N + 1), Pt = new Float32Array(N + 1);
    for (let i = 0; i <= N; i++) {
      const s = lerp(s0, s1, i / N); let x = 0, z = 0;
      for (let k = -4; k <= 4; k++) { lineAt(Math.min(Ls, s + k * 6), q); x += q.x / 9; z += q.z / 9; }   // the line smoothed over +-24 m
      const w = 1 - E.smoothstep(0, 70, s); x = lerp(x, b.x + ax * s, w); z = lerp(z, b.z + az * s, w);   // on the aim line off the tee
      X[i] = x; Z[i] = z;
      let g = h.height(x, z);   // the ground, and the tops of the hole's trees near the track (6 m clear)
      for (const t of h.trees) { const dx = t.x - x, dz = t.z - z; if (dx * dx + dz * dz < 196) { const top = (t.y != null ? t.y : h.height(t.x, t.z)) + (t.h != null ? t.h : (t.cy || 0) + (t.cr || 0)); if (top > g + H - 6) g = top + 6 - H; } }
      Gd[i] = g;
    }
    const Y = liftSmooth(Gd, 24); for (let i = 0; i <= N; i++) Y[i] += H;
    for (let i = 0; i <= N; i++) {   // the look: a point La ahead on the line, sliding onto the pin as the green nears
      const s = lerp(s0, s1, i / N); lineAt(Math.min(Ls, s + La), q); const wp = E.smoothstep(Ls - La * 0.6, Ls, s + La);
      const lx = lerp(q.x, pin.x, wp), lz = lerp(q.z, pin.z, wp), ly = lerp(h.height(q.x, q.z), pin.y, wp);
      Yw[i] = Math.atan2(lx - X[i], lz - Z[i]); Pt[i] = Math.atan2(ly - Y[i], Math.hypot(lx - X[i], lz - Z[i]));
      if (i > 0) Yw[i] = Yw[i - 1] + ((Yw[i] - Yw[i - 1] + 3 * Math.PI) % (2 * Math.PI) - Math.PI);   // unwrapped
    }
    const Tg = clamp(2.0 + Ls / 360, 2.4, 3.3);
    return { h, N, X, Y, Z, yaw: boxSmooth(boxSmooth(Yw, 12), 12), pitch: boxSmooth(boxSmooth(Pt, 8), 8), Tg, T: Tg + INTRO.land,
      endP: new V3(b.x - ax * A.back, b.y + A.up, b.z - az * A.back), endL: new V3(b.x + ax * ADDR.ahead, b.y - A.down, b.z + az * ADDR.ahead), fov: A.fov, ax, az };
  }
  // the camera on a sampled track at index position f (0..N): position, and a look point 60 m along its heading
  function trackAt(I, f, outP, outL) {
    f = clamp(f, 0, I.N); const i = Math.min(I.N - 1, Math.floor(f)), u = f - i, yw = lerp(I.yaw[i], I.yaw[i + 1], u), pt = lerp(I.pitch[i], I.pitch[i + 1], u);
    outP.set(lerp(I.X[i], I.X[i + 1], u), lerp(I.Y[i], I.Y[i + 1], u), lerp(I.Z[i], I.Z[i + 1], u));
    outL.set(outP.x + Math.sin(yw) * Math.cos(pt) * 60, outP.y + Math.sin(pt) * 60, outP.z + Math.cos(yw) * Math.cos(pt) * 60);
  }
  // the dip to the haze between the glide and the landing (a plain layer over the 3D view, under the HUD)
  let fadeEl = null;
  function introFade(a, th) {
    if (!fadeEl) { const fx = $('fx'); if (!fx || !fx.parentNode) return; fadeEl = document.createElement('div'); fadeEl.id = 'introFade';
      fadeEl.style.cssText = 'position:absolute;left:0;top:0;right:0;bottom:0;pointer-events:none;opacity:0'; fx.parentNode.insertBefore(fadeEl, fx.nextSibling); }
    if (th) fadeEl.style.background = css(th.fog || 0xd6e9ef);
    const v = a > 0.001 ? a.toFixed(3) : '0'; if (fadeEl._a !== v) { fadeEl._a = v; fadeEl.style.opacity = v; }
  }
  function introStep(dt) {
    const h = G.hole;
    if (!G.introP || G.introP.h !== h) G.introP = introPlan(h);
    const I = G.introP; G.timer += dt;
    if (G.timer >= I.T) {   // the end (or a tap: straight to the address)
      cam.tPos.copy(I.endP); cam.tLook.copy(I.endL); cam.tFov = I.fov; camHardSet(); introFade(0);
      G.mode = 'aim'; G.introP = null; updateHUD(true); return;
    }
    if (G.timer < I.Tg) {   // the glide
      trackAt(I, trapU(G.timer, I.Tg, INTRO.ramp, INTRO.stop) * I.N, cam.tPos, cam.tLook); cam.tFov = ADDR.fov0;
      introFade(E.smoothstep(I.Tg - INTRO.dip, I.Tg, G.timer), themeFor(h));
    } else {   // the landing: from a little back and up onto the address, as the haze clears
      const u = clamp((G.timer - I.Tg) / INTRO.land, 0, 1), e = 1 - Math.pow(1 - u, 3), k = (1 - e);
      cam.tPos.set(I.endP.x - I.ax * INTRO.landBack * k, I.endP.y + INTRO.landUp * k, I.endP.z - I.az * INTRO.landBack * k); cam.tLook.copy(I.endL); cam.tFov = I.fov;
      introFade(1 - E.smoothstep(0, 0.45, u));
    }
    camHardSet(); cam.k = 12;
  }

  const FLY = { on: false, t: 0, T: 0, P: null, caps: null, hold: false, title: null };
  function flyBuild(hole) {
    const S = sceneryOf(hole), I0 = S && S.intro, C = SCN.ready ? SCN : null;
    if (!I0 || !I0.path || I0.path.length < 1 || !C) return null;
    const q = { x: 0, z: 0 }, wps = [];
    // keep the camera well clear of roofs: 18 m over any building within 40 m of the track (30 m over named ones within 60 m),
    // and 10 m over any tree top within 18 m
    const tops = (S.structures || []).filter((s) => s.kind === 'building' || s.kind === 'footprint' || s.kind === 'tower' || s.kind === 'grandstand').map((s) => { let e = s.e, n = s.n; if (s.p) { e = 0; n = 0; const k = s.p.length / 2; for (let i = 0; i < k; i++) { e += s.p[2 * i] / k; n += s.p[2 * i + 1] / k; } } return [e, n, C.ground(e, n) + (s.h || 6) + (s.roofH || 3) + (s.name ? 30 : 18), s.name ? 60 : 40]; });
    for (const t of C.R.trees2) if (t[2] > 9) tops.push([t[0], t[1], C.ground(t[0], t[1]) + t[2] + 10, 18]);
    const tH = tops.map((t) => { map2hole(hole, t[0], t[1], q); return [q.x, q.z, t[2], t[3]]; });
    // where it ends: hole 1's intro start, at rest
    const IP = introPlan(hole), eP = new V3(), eL = new V3(); trackAt(IP, 0, eP, eL);
    const eYaw = IP.yaw[0], ePitch = IP.pitch[0], eDir = new V3(Math.sin(eYaw), 0, Math.cos(eYaw));
    for (const w of I0.path) { map2hole(hole, w.p[0], w.p[1], q); const px = q.x, pz = q.z; map2hole(hole, w.look[0], w.look[1], q); wps.push({ x: px, z: pz, agl: w.p[2] || 60, lx: q.x, lz: q.z, ly: C.ground(w.look[0], w.look[1]) + (w.look[2] || 0), cap: w.caption || null }); }
    // a last landmark ahead of the end (over hole 1's own fairway) would make the camera back into place: leave it out
    while (wps.length > 1) { const w = wps[wps.length - 1], dx = w.x - eP.x, dz = w.z - eP.z, f = dx * eDir.x + dz * eDir.z; if (f > 25 && Math.abs(dx * eDir.z - dz * eDir.x) < 160) wps.pop(); else break; }
    // the track: a centripetal Catmull-Rom curve through the landmarks and the end (arriving along the end's heading), sampled every 2 m
    const K = wps.map((w) => [w.x, w.z]); K.push([eP.x, eP.z]);
    const ctl = [[2 * K[0][0] - K[1][0], 2 * K[0][1] - K[1][1]], ...K, [eP.x + eDir.x * 40, eP.z + eDir.z * 40]];
    const tr = [];
    for (let i = 1; i < ctl.length - 2; i++) {
      const p0 = ctl[i - 1], p1 = ctl[i], p2 = ctl[i + 1], p3 = ctl[i + 2], kk = (a, c) => Math.max(1e-3, Math.sqrt(Math.hypot(c[0] - a[0], c[1] - a[1])));
      const t0 = 0, t1 = t0 + kk(p0, p1), t2 = t1 + kk(p1, p2), t3 = t2 + kk(p2, p3), n = Math.max(4, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / 2));
      for (let j = (i === 1 ? 0 : 1); j <= n; j++) {
        const t = lerp(t1, t2, j / n), L = (a, c, ta, tb) => [((tb - t) * a[0] + (t - ta) * c[0]) / (tb - ta), ((tb - t) * a[1] + (t - ta) * c[1]) / (tb - ta)];
        const A1 = L(p0, p1, t0, t1), A2 = L(p1, p2, t1, t2), A3 = L(p2, p3, t2, t3), B1 = L(A1, A2, t0, t2), B2 = L(A2, A3, t1, t3), Cc = L(B1, B2, t1, t2);
        tr.push({ x: Cc[0], z: Cc[1], k: i - 1 + j / n });   // k: the landmark index it is at (fraction between)
      }
    }
    let len = 0; tr[0].s = 0; for (let i = 1; i < tr.length; i++) { len += Math.hypot(tr[i].x - tr[i - 1].x, tr[i].z - tr[i - 1].z); tr[i].s = len; }
    // the time: one speed, eased in and out; no longer than INTRO.flyMax s (faster then, up to flyVMax m/s)
    const ra = 1.6, rb = 2.2; let T = len / INTRO.flyV + (ra + rb) / 2; if (T > INTRO.flyMax) T = Math.max(INTRO.flyMax, len / INTRO.flyVMax + (ra + rb) / 2); T = Math.max(T, 7);
    const DT = 1 / 30, NS = Math.ceil(T / DT), X = new Float32Array(NS + 1), Z = new Float32Array(NS + 1), Gr = new Float32Array(NS + 1), Kk = new Float32Array(NS + 1);
    let j = 0;
    for (let i = 0; i <= NS; i++) {
      const s = trapU(i * DT, T, ra, rb) * len; while (j < tr.length - 2 && tr[j + 1].s < s) j++;
      const a = tr[j], c = tr[j + 1], u = clamp((s - a.s) / Math.max(1e-6, c.s - a.s), 0, 1); X[i] = lerp(a.x, c.x, u); Z[i] = lerp(a.z, c.z, u); Kk[i] = lerp(a.k, c.k, u);
    }
    // one cruising height over the ground (the file's middle height, 50-80 m), clear of roofs and trees, smoothed over ~8 s of flight;
    // the last part eases down to the intro's start height
    const ags = wps.map((w) => w.agl).sort((a, c) => a - c), Hc = clamp(ags[ags.length >> 1], 50, 80);
    const Cl = new Float32Array(NS + 1);   // the height the roofs and tree tops ask for
    for (let i = 0; i <= NS; i++) { Gr[i] = hole.height(X[i], Z[i]) + Hc; let y = -1e9; for (const t of tH) if (Math.abs(t[0] - X[i]) < t[3] && Math.abs(t[1] - Z[i]) < t[3]) y = Math.max(y, t[2]); Cl[i] = y; }
    const Yc = liftSmooth(Gr, Math.round(4 / DT)), D0 = new Float32Array(NS + 1), nEnd = Math.round(Math.min(T * 0.5, 6) / DT);
    for (let i = 0; i <= NS; i++) D0[i] = lerp(Yc[i], eP.y, E.smoothstep(NS - nEnd, NS, i));
    const need = new Float32Array(NS + 1); for (let i = 0; i <= NS; i++) need[i] = Math.max(0, Cl[i] - D0[i]);
    const lift = liftSmooth(need, Math.round(1.5 / DT)), Ys = new Float32Array(NS + 1), nL = Math.round(2 / DT);
    for (let i = 0; i <= NS; i++) Ys[i] = D0[i] + lift[i] * (1 - E.smoothstep(NS - nL, NS, i));   // the intro's start is clear by its own rule
    Ys[NS] = eP.y;
    // the look: toward each landmark's own look point (blended between them), never more than 70 deg off the way it flies and
    // 6-36 deg down; smoothed over ~2 s, turning at most flyTurn deg/s, ending on the intro's heading
    const yawD = new Float32Array(NS + 1), pitD = new Float32Array(NS + 1), nW = wps.length;
    for (let i = 0; i <= NS; i++) {
      const kf = Math.min(Kk[i], nW), k0 = Math.floor(kf), u = E.smoothstep(0.25, 1, kf - k0), A = wps[Math.min(k0, nW - 1)], Bw = k0 + 1 < nW ? wps[k0 + 1] : null;
      let lx = A.lx, ly = A.ly, lz = A.lz; if (Bw) { lx = lerp(A.lx, Bw.lx, u); ly = lerp(A.ly, Bw.ly, u); lz = lerp(A.lz, Bw.lz, u); } else if (k0 >= nW - 1) { lx = lerp(A.lx, eL.x, u); ly = lerp(A.ly, eL.y, u); lz = lerp(A.lz, eL.z, u); }
      const i2 = Math.min(NS, i + 3), i1 = Math.max(0, i2 - 6), mv = Math.atan2(X[i2] - X[i1], Z[i2] - Z[i1]);
      let yw = Math.atan2(lx - X[i], lz - Z[i]); const off = ((yw - mv + 3 * Math.PI) % (2 * Math.PI)) - Math.PI; if (Math.abs(off) > 70 / D2D) yw = mv + Math.sign(off) * 70 / D2D;
      yawD[i] = i ? yawD[i - 1] + ((yw - yawD[i - 1] + 3 * Math.PI) % (2 * Math.PI) - Math.PI) : yw;
      pitD[i] = clamp(Math.atan2(ly - Ys[i], Math.hypot(lx - X[i], lz - Z[i])), -36 / D2D, -6 / D2D);
    }
    // the end heading, unwrapped next to the last sample
    const eY = yawD[NS] + ((eYaw - yawD[NS] + 3 * Math.PI) % (2 * Math.PI) - Math.PI);
    const nB = Math.round(Math.min(3, T * 0.3) / DT); for (let i = NS - nB; i <= NS; i++) { const w = E.smoothstep(NS - nB, NS, i); yawD[i] = lerp(yawD[i], eY, w); pitD[i] = lerp(pitD[i], ePitch, w); }
    let Yw = boxSmooth(boxSmooth(yawD, 30), 30), Pt = boxSmooth(boxSmooth(pitD, 24), 24);
    const lim = (a, rate, a0, a1) => { const m = rate / D2D * DT; a[0] = a0; for (let i = 1; i < a.length; i++) a[i] = clamp(a[i], a[i - 1] - m, a[i - 1] + m); a[a.length - 1] = a1; for (let i = a.length - 2; i >= 0; i--) a[i] = clamp(a[i], a[i + 1] - m, a[i + 1] + m); };
    lim(Yw, INTRO.flyTurn, Yw[0], eY); lim(Pt, INTRO.flyPitchTurn, Pt[0], ePitch);
    // captions: each landmark's when the camera comes level with it
    const caps = wps.map((w, i) => ({ cap: w.cap, t: (() => { for (let n = 0; n <= NS; n++) if (Kk[n] >= i) return n * DT; return 0; })() })).filter((c) => c.cap);
    return { N: NS, X, Y: Ys, Z, yaw: Yw, pitch: Pt, DT, T: NS * DT, caps, title: I0.title || E.COURSES[hole.course].name, sub: I0.sub || '', len, intro: IP };
  }
  function flyAt(t, outP, outL) {
    const P = FLY.P; trackAt(P, t / P.DT, outP, outL);
    let cap = null; for (const c of P.caps) if (t >= c.t && t - c.t < 2.8) cap = c.cap;
    return cap;
  }
  function flyStart(hole) {
    FLY.P = flyBuild(hole); if (!FLY.P) return false;
    FLY.on = true; FLY.t = 0; FLY.hold = false; FLY.capShown = null; G.mode = 'flyover';
    flyCaption(FLY.P.title, FLY.P.sub, true); $('btnSkip').hidden = false; hudVis();
    return true;
  }
  function flyCaption(t, s, big) {
    const el = $('flyCap'); if (!el) return;
    if (!t) { el.classList.remove('on'); return; }
    $('flyT').textContent = t; $('flyS').textContent = s || ''; el.classList.toggle('big', !!big); el.classList.add('on');
  }
  function flyStep(dt) {
    FLY.t += dt * (FLY.hold ? 3 : 1);
    const cap = flyAt(Math.min(FLY.t, FLY.P.T), cam.tPos, cam.tLook);
    camHardSet(); cam.tFov = ADDR.fov0; cam.k = 12;
    const want = FLY.t < 3.6 ? 'title' : cap;
    if (want !== FLY.capShown) { FLY.capShown = want; if (want === 'title') flyCaption(FLY.P.title, FLY.P.sub, true); else flyCaption(want, '', false); }
    if (FLY.t >= FLY.P.T) flyEnd();
  }
  function flyEnd() {
    if (!FLY.on) return;
    FLY.on = false; flyCaption(null); $('btnSkip').hidden = true;
    G.mode = 'intro'; hudVis(); G.timer = 0; G.fromFly = true; G.introP = FLY.P && FLY.P.intro && FLY.P.intro.h === G.hole ? FLY.P.intro : null;   // round 20
    const h = G.hole; if (!introCut(G.holeIdx)) showBanner('HOLE ' + holeNo(G.holeIdx), 'PAR ' + h.par + ' · ' + fmtD(h.len).toUpperCase(), '', 2600);
  }
  // career round: the first-tee cutscene before round 1 of a tour event plays here, on the built first hole (after the flyover,
  // or in its place), then the hole's own intro and banner run as usual. A token makes a stale done (the hole replaced) do nothing
  function introCut(i) {
    const P = G.introStop;
    if (!P || i !== 0 || G.scores.length || !G.def || G.def.kind !== 'career' || G.def.stop !== P.stop || G.def.r !== 0) return false;
    G.introStop = null;
    const tok = G.introTok = {};
    const wel = window.Pros && CS[P.stop] && Pros.cast(CS[P.stop].id, P.seed, 'welcome');   // round 27: the Augusta welcome
    const go = () => {
      if (G.introTok !== tok) return; G.introTok = null;
      G.mode = 'intro'; G.timer = 0; G.introP = null; G.fromFly = false;   // round 20's intro plans its own move from where the scene left the camera
      // round 26: put the camera on the intro's first spot now. A scene that ends by itself hands back inside this frame's update,
      // after the mode switch, so the frame was drawn from the camera saved before the scene (with no flyover: the pin view
      // startHole parks it at) - a one-frame flash of the green between the scene and the intro
      introStep(0);
      const h = G.hole; showBanner('HOLE ' + holeNo(G.holeIdx), 'PAR ' + h.par + ' · ' + fmtD(h.len).toUpperCase(), '', 2600);
    };
    cutscene('intro', { stop: P.stop, seed: P.seed }, () => { if (G.introTok !== tok) return; if (wel && CUT.ended !== 'skip') cutscene('intro', { stop: P.stop, seed: P.seed, welcome: true }, go); else go(); });
    return true;
  }

  // round 29: the cup's liner by depth below the rim (m, colour): a thin cut-soil lip, a crisp white liner just inside the rim
  // that shades down its height (the inner shadow), then the soil going dark toward the bottom
  const CUP_LINER = [[0, [0.30, 0.27, 0.18]], [-0.0022, [0.36, 0.31, 0.22]], [-0.0036, [0.98, 0.98, 0.96]], [-0.014, [0.94, 0.94, 0.92]],
    [-0.022, [0.80, 0.80, 0.78]], [-0.0255, [0.62, 0.61, 0.58]], [-0.029, [0.36, 0.29, 0.21]], [-0.05, [0.25, 0.195, 0.14]], [-0.102, [0.12, 0.095, 0.07]]];
  // round 29: the flagstick's foot: a brushed metal ferrule that seats in the cup's bottom (the dark band was lost in the cup)
  const matFerruleFoot = new THREE.MeshLambertMaterial({ color: 0xa7a8a4, emissive: 0x1c1c1a }); matFerruleFoot.name = 'matFerruleFoot';
  // the normals are stored flipped (matCupWall draws back faces, which three.js lights with the normal reversed) and tilted up: lit
  // as a vertical wall the liner came out mid-grey from the putting view, since the sun is mostly overhead; lit as if it faced up
  // and in, it reads white in the sun and follows the course's light
  // round 29: `off` (N + 1 values, m) lifts each column to the drawn green at the rim, tapering to nothing at the bottom
  function cupWallGeometry(r, N, off, depth) {
    const P = [], C = [], Nn = [], I = [], L = CUP_LINER;
    for (const [y, c] of L) for (let j = 0; j <= N; j++) { const a = j / N * Math.PI * 2, sx = Math.sin(a), cz = Math.cos(a); P.push(sx * r, y + off[j] * (1 + y / depth), cz * r); Nn.push(sx * 0.6, -0.8, cz * 0.6); C.push(c[0], c[1], c[2]); }
    for (let i = 0; i < L.length - 1; i++) for (let j = 0; j < N; j++) { const a = i * (N + 1) + j, b = a + 1, c = a + N + 1, d = c + 1; I.push(a, c, b, b, c, d); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); return g;
  }

  function buildPin(hole, th, group) {
    const pin = hole.pin, depth = 0.102, N = 48;
    // round 29: the rim follows the green as drawn (its relief exaggerated, round 5) all the way round, so the cup's edge, its lid, the
    // cut-grass ring and the ball crossing the edge all sit on the surface you see. The rim was a flat circle at the pin's height: on
    // a sloping green the green dipped under it on one side and rose over it on the other, and a ball crossing the edge hopped
    // 2-3 mm. world.cupRim keeps both rims (drawn and real) for the ball (cupRimOff in part 14)
    const vis = new Float32Array(N + 1), real = new Float32Array(N + 1);
    for (let j = 0; j <= N; j++) { const a = j / N * Math.PI * 2, x = pin.x + Math.sin(a) * E.CUP_R, z = pin.z + Math.cos(a) * E.CUP_R; vis[j] = hVis(x, z, hole) - pin.y; real[j] = hole.height(x, z) - pin.y; }
    world.cupRim = { N, vis, real };
    // a real cup: white liner, dark soil below, and a depth-only lid that stops the green drawing over it
    const wall = new THREE.Mesh(cupWallGeometry(E.CUP_R, N, vis, depth), matCupWall); wall.position.set(pin.x, pin.y + 0.001, pin.z); wall.renderOrder = -3; group.add(wall);
    const bottom = new THREE.Mesh(new THREE.CircleGeometry(E.CUP_R, 32).rotateX(-Math.PI / 2), matCupBottom);
    bottom.position.set(pin.x, pin.y - depth + 0.001, pin.z); bottom.renderOrder = -3; group.add(bottom);
    // the lid: a fan on the rim as drawn
    { const P = [0, 0, 0], I = []; let m = 0;
      for (let j = 0; j < N; j++) { const a = j / N * Math.PI * 2; P.push(Math.sin(a) * E.CUP_R * 0.995, vis[j], Math.cos(a) * E.CUP_R * 0.995); m += vis[j] / N; I.push(0, 1 + j, 1 + (j + 1) % N); }
      P[1] = m;
      const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); lg.setIndex(I);
      const lid = new THREE.Mesh(lg, matCupMask); lid.position.set(pin.x, pin.y + 0.0015, pin.z); lid.renderOrder = -2; group.add(lid); }
    // round 16.2: the cup's cut edge: a thin soft ring of darker soil and bruised turf round the hole, so the cup reads as cut into
    // the green, not drawn on it (a dark-to-clear gradient, multiplied so it keeps the green's own shade). Round 29: crisper and a
    // little darker right at the edge (the freshly cut grass), so the hole's outline reads from the putting view on a phone; on the
    // drawn green, point by point
    { const P = [], C = [], I = [], RK = [[1, 0.5], [1.05, 0.66], [1.14, 0.84], [1.36, 1]];
      for (const [r, k] of RK) for (let j = 0; j < N; j++) { const a = j / N * Math.PI * 2, ox = Math.sin(a) * E.CUP_R * r, oz = Math.cos(a) * E.CUP_R * r; P.push(ox, hVis(pin.x + ox, pin.z + oz, hole) - pin.y, oz); C.push(k, k * 1.01, k * 0.97); }
      for (let rr = 0; rr < RK.length - 1; rr++) for (let j = 0; j < N; j++) { const a = rr * N + j, b = rr * N + (j + 1) % N; I.push(a, a + N, b, b, a + N, b + N); }
      const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); rg.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); rg.setIndex(I);
      const rim = new THREE.Mesh(rg, matMark); rim.position.set(pin.x, pin.y + 0.002, pin.z); rim.renderOrder = 2; group.add(rim); }
    // the slope grid stays clear of the hole (round 29; matGrid's uCup)
    matGrid.uniforms.uCup.value.set(pin.x, pin.z, E.CUP_R + 0.05, E.CUP_R + 0.15);
    const flag = new THREE.Group();
    // round 29: the stick runs whole from the cup's bottom (its foot 2 mm over it) to the top, 12 sides so it shades round; its foot
    // is a metal ferrule seated in the bottom, so in the hole you see the white stick go down into the cup, not a dark stub ending
    // in mid-air. FEEL.holeOut.poleR is the same radius, so a dropping ball meets the stick that is drawn
    const foot = -depth + 0.003, R0 = FEEL.holeOut.poleR;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(R0, R0, 2.3 - foot, 12).translate(0, (2.3 + foot) / 2, 0), matPole);
    pole.add(new THREE.Mesh(new THREE.CylinderGeometry(R0 * 1.06, R0 * 0.72, 0.045, 12).translate(0, foot + 0.0225, 0), matFerruleFoot));
    // the top band under the flag (round 16.2)
    pole.add(new THREE.Mesh(new THREE.CylinderGeometry(R0 * 1.1, R0 * 1.1, 0.03, 12).translate(0, 2.29, 0), matFerrule));
    // the cloth: the same plane twice, back to back, the back one with its winding reversed and its u mirrored, so the logo
    // reads the right way round from both sides (both halves wave together: the wave moves every vertex by its x)
    const fg = flagGeometry();
    if (matFlag.map) matFlag.map.dispose();
    // round 13.1: on a real course the flag carries the course's name and the hole number, in the course's own flag colours
    // (THEMES[key].flag, else white with dark green lettering); plain lettering only, no club's emblem. Generated courses keep the G$
    const FL = hole.real ? courseFlag(hole, th) : null;
    matFlag.map = FL ? flagTextureCourse(FL, hole.cfg.index + 1) : flagTexture(th.accent); matFlag.color.setHex(0xffffff);
    if (!FL || !FL.d33) flagLast = null;   // round 33: a font arriving later redraws only a round-33 flag still showing
    const FB = FL && FL.d33 ? (FL.d33.byHole && FL.d33.byHole[String(FL.n)] || {}).bg || FL.d33.bg : FL && FL.bg;
    matFlag.emissive.setHex(FL ? new THREE.Color(FB).multiplyScalar(0.16).getHex() : 0x3a2a00); matFlag.needsUpdate = true;
    // round 29: the stick (and its ferrules) is drawn before the cup's depth lid, like the cup and the ball, so it carries on down
    // into the hole; drawn after it, the lid cut it off flat at the green's surface
    pole.renderOrder = -3; for (const c of pole.children) c.renderOrder = -3;
    flag.add(pole); flag.add(new THREE.Mesh(fg, matFlag));
    flag.position.set(pin.x, pin.y, pin.z);
    group.add(flag);
    world.flag = flag; world.flagGeo = fg; world.flagBase = Float32Array.from(fg.attributes.position.array);
  }

  function flagGeometry() {
    const pg = new THREE.PlaneGeometry(0.62, 0.42, 8, 2).translate(0.31, 2.08, 0);
    const p = pg.attributes.position.array, uv = pg.attributes.uv.array, ix = pg.index.array, n = p.length / 3;
    const P = new Float32Array(n * 6), U = new Float32Array(n * 4), Nn = new Float32Array(n * 6), I = new Uint16Array(ix.length * 2);
    P.set(p); P.set(p, n * 3);
    for (let i = 0; i < n; i++) { U[i * 2] = uv[i * 2]; U[i * 2 + 1] = uv[i * 2 + 1]; U[(n + i) * 2] = 1 - uv[i * 2]; U[(n + i) * 2 + 1] = uv[i * 2 + 1]; Nn[i * 3 + 2] = 1; Nn[(n + i) * 3 + 2] = -1; }
    for (let t = 0; t < ix.length; t += 3) { I[t] = ix[t]; I[t + 1] = ix[t + 1]; I[t + 2] = ix[t + 2]; I[ix.length + t] = ix[t] + n; I[ix.length + t + 1] = ix[t + 2] + n; I[ix.length + t + 2] = ix[t + 1] + n; }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2)); g.setAttribute('normal', new THREE.BufferAttribute(Nn, 3));
    g.setIndex(new THREE.BufferAttribute(I, 1));
    pg.dispose(); return g;
  }
  // the flag's G$ mark: G in the brand face, S with the menu logo's club through it (same paths, same placement, the club's
  // cut-out stroke in the flag colour), green on the flag colour, the mark FEEL.flagMark.h of the flag's height
  const CLUB_PATHS = ['M41 80 L59 80 L58 250 L42 250 Z', 'M33 17 A17 17 0 0 1 67 17 L67 75 A17 17 0 0 1 33 75 Z', 'M60 236 L60 268 C60 284 54 292 40 292 L-4 292 C-16 292 -22 284 -20 274 C-18 266 -10 262 0 262 L34 262 C40 262 42 258 42 252 L42 236 Z'];
  // round 13.1: a real course's flag: { bg, ink, name } for this hole. `byHole` (the Old Course) gives other colours to some holes
  function courseFlag(hole, th) {
    const F = th.flag || {}, n = hole.cfg.index + 1, o = (F.byHole && F.byHole(n)) || {};
    if (F.d33) return { d33: F.d33, n };   // round 33
    return { bg: o.bg != null ? o.bg : F.bg != null ? F.bg : 0xffffff, ink: o.ink != null ? o.ink : F.ink != null ? F.ink : PALETTE.green, name: F.script ? (F.name || E.COURSES[hole.course].name) : (F.name || E.COURSES[hole.course].name).toUpperCase(), emblem: F.emblem || null, pattern: F.pattern || null, bg2: F.bg2, fly: F.fly != null ? F.fly : null, script: !!F.script };
  }
  /* ---- round 33: every course's flag redrawn from its real flag (Taylor, Dec 28: "look at Google Images of that course and the flag"):
     its own colours, lettering and layout, the course name and the hole number, no club emblem; where the real flag has one, a
     simple drawing of our own or nothing. The scenery file's `flag` with v: 33: { bg, ink, name, font: serif | sans | script | fun,
     italic, upper, lines: [..] (stacked name), sub (a small line under the name), layout: top | stack | emblem-mid, emblem:
     cypress | pine | wheat | kid | arch, emblemInk, border, pattern: checker | diag, bg2, cells: [nx, ny], numInk, byHole: { n: {..} } }.
     The lettering waits for its font (fonts/, loaded once) and the flag is drawn again when it arrives ---- */
  let flagFontState = 0, flagLast = null;
  function flagFonts() {
    if (flagFontState || typeof FontFace !== 'function' || !document.fonts) return;
    flagFontState = 1;
    const list = [['Libre Baskerville', 'fonts/libre-baskerville-700.woff2', '700'], ['Pacifico', 'fonts/pacifico-400.woff2', '400']];
    Promise.all(list.map(([f, u, w]) => new FontFace(f, 'url(' + u + ')', { weight: w }).load().then((ff) => { document.fonts.add(ff); }, () => null))).then(() => {
      flagFontState = 2;
      if (flagLast && world.flag && matFlag.map) { matFlag.map.dispose(); matFlag.map = flagTexture33(flagLast.d33, flagLast.n); matFlag.needsUpdate = true; }
    });
  }
  const FLAG_FACE = { serif: '"Libre Baskerville", Georgia, "Times New Roman", serif', sans: 'Archivo, system-ui, sans-serif', script: '"Dancing Script", "Snell Roundhand", cursive', fun: 'Pacifico, "Dancing Script", cursive' };
  function flagTexture33(D0, num) {
    flagFonts(); flagLast = { d33: D0, n: num };
    const D = Object.assign({}, D0, (D0.byHole && D0.byHole[String(num)]) || {});
    const W = 512, Hc = Math.round(512 * 0.42 / 0.62), c = document.createElement('canvas'); c.width = W; c.height = Hc;
    const g = c.getContext('2d'), ink = D.ink || '#1f3a2a', face = FLAG_FACE[D.font] || FLAG_FACE.serif, wt = D.font === 'fun' ? '400' : '700';
    const font = (px, it) => (it || D.italic ? 'italic ' : '') + wt + ' ' + Math.round(px) + 'px ' + face;
    g.fillStyle = D.bg || '#ffffff'; g.fillRect(0, 0, W, Hc);
    if (D.pattern === 'checker') { const [nx, ny] = D.cells || [4, 3]; g.fillStyle = D.bg2 || '#ffffff'; for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) if ((i + j) % 2) g.fillRect(i * W / nx, j * Hc / ny, W / nx + 1, Hc / ny + 1); }
    if (D.pattern === 'diag') { g.fillStyle = D.bg2; g.beginPath(); g.moveTo(W * 0.52, Hc); g.lineTo(W * 0.7, 0); g.lineTo(W, 0); g.lineTo(W, Hc); g.closePath(); g.fill(); }   // white by the pole, the colour out to the fly
    if (D.border) { g.strokeStyle = D.border; g.lineWidth = 22; g.strokeRect(11, 11, W - 22, Hc - 22); }
    const halo = D.pattern === 'checker' ? (D.halo || D.bg2 || '#ffffff') : null;
    const txt = (str, x, y) => { if (halo) { g.lineWidth = 12; g.lineJoin = 'round'; g.strokeStyle = halo; g.strokeText(str, x, y); } g.fillText(str, x, y); };
    const fit = (str, px, maxW, it) => { g.font = font(px, it); while (px > 14 && g.measureText(str).width > maxW) { px -= 2; g.font = font(px, it); } return px; };
    const name = D.upper ? String(D.name).toUpperCase() : String(D.name), pad = D.border ? 44 : 30;
    g.fillStyle = ink; g.textAlign = 'center';
    let emX = null, emY = null, emR = Hc * 0.2, numX, numY, numPx = Hc * 0.46;
    if (D.layout === 'stack') {   // the name in stacked lines on the left, the number big on the right (Augusta)
      const L = D.lines || [name], lh = (Hc - pad * 2) / L.length, x = W * (D.stackX || 0.36), sw = W * (D.stackW || 0.62) - pad;
      g.textBaseline = 'middle'; let px = lh * 0.86; for (const l of L) px = Math.min(px, fit(l, px, sw, false)); g.font = font(px);
      L.forEach((l, i) => txt(l, x, pad + lh * (i + 0.5)));
      numX = W * (D.numX || 0.83); numY = Hc * 0.5; numPx = Hc * 0.56;
    } else {
      g.textBaseline = 'top'; const top = D.border ? 34 : D.font === 'fun' ? 8 : 18, px = fit(name, D.font === 'fun' ? 66 : 54, W - pad * 2, false); txt(name, W / 2, top);
      let y = top + px * (D.font === 'fun' ? 1.45 : 1.18);
      if (D.sub) { const sp = fit(D.sub, 22, W - pad * 2.4, false); g.font = '700 ' + sp + 'px ' + FLAG_FACE.sans; if (g.letterSpacing !== undefined) g.letterSpacing = '4px'; txt(D.sub, W / 2, y); if (g.letterSpacing !== undefined) g.letterSpacing = '0px'; y += sp * 1.5; }
      const rest = Hc - y - (D.border ? 30 : 12);
      if (D.emblem && D.layout === 'emblem-mid') { emX = W * 0.38; emY = y + rest * 0.5; emR = rest * 0.46; numX = W * 0.78; numY = y + rest * 0.52; numPx = rest * 0.86; }
      else if (D.emblem) { emX = W * 0.27; emY = y + rest * 0.5; emR = rest * 0.48; numX = W * 0.66; numY = y + rest * 0.52; numPx = rest * 0.9; }
      else { numX = W / 2; numY = y + rest * 0.52; numPx = rest * 0.92; }
    }
    if (emX != null) flagEmblem(g, D.emblem, emX, emY, emR, D.emblemInk || ink);
    g.fillStyle = D.numInk || ink; g.textBaseline = 'middle'; g.font = (D.font === 'sans' ? '800 ' : D.font === 'fun' ? '400 ' : (D.italic ? 'italic ' : '') + '700 ') + Math.round(numPx) + 'px ' + (D.font === 'script' ? FLAG_FACE.serif : face);
    if (D.numOutline) { g.lineWidth = Math.max(8, numPx * 0.07); g.lineJoin = 'round'; g.strokeStyle = D.numOutline; g.strokeText(String(num), numX, numY + numPx * 0.04); }   // Taylor: a black outline so the number reads over the band
    txt(String(num), numX, numY + (D.font === 'fun' ? numPx * 0.08 : numPx * 0.04));
    const t = new THREE.CanvasTexture(c); t.anisotropy = maxAniso; return t;
  }
  // round 33: the flags' own small drawings (simple shapes of ours, never a club's emblem), centred on x, y, about r tall either way
  function flagEmblem(g, kind, x, y, r, col) {
    g.save(); g.translate(x, y); g.fillStyle = col; g.strokeStyle = col; g.lineCap = 'round'; g.lineJoin = 'round';
    const blob = (cx, cy, rx, ry, a) => { g.beginPath(); g.ellipse(cx * r, cy * r, rx * r, ry * r, a || 0, 0, Math.PI * 2); g.fill(); };
    if (kind === 'cypress') {   // a lone windswept cypress: a leaning, forked trunk and flat layered clumps, on a low rise
      g.beginPath(); g.moveTo(-0.95 * r, 0.95 * r); g.quadraticCurveTo(-0.1 * r, 0.62 * r, 0.95 * r, 0.95 * r); g.closePath(); g.fill();
      g.lineWidth = r * 0.13; g.beginPath(); g.moveTo(-0.05 * r, 0.85 * r); g.quadraticCurveTo(-0.12 * r, 0.3 * r, 0.12 * r, -0.05 * r); g.stroke();
      g.lineWidth = r * 0.08; g.beginPath(); g.moveTo(0.02 * r, 0.25 * r); g.quadraticCurveTo(-0.35 * r, 0.05 * r, -0.55 * r, -0.1 * r); g.stroke();
      g.beginPath(); g.moveTo(0.1 * r, 0.0); g.quadraticCurveTo(0.4 * r, -0.2 * r, 0.6 * r, -0.28 * r); g.stroke();
      blob(-0.55, -0.2, 0.38, 0.14, -0.1); blob(0.1, -0.42, 0.62, 0.17, 0.05); blob(0.62, -0.36, 0.34, 0.13, 0.1); blob(-0.18, -0.62, 0.42, 0.13, -0.05); blob(0.3, -0.7, 0.3, 0.1);
    } else if (kind === 'pine') {   // a windswept Torrey pine: a bending, forking trunk under a broad, uneven, clumped crown
      g.lineWidth = r * 0.13; g.beginPath(); g.moveTo(-0.05 * r, r); g.quadraticCurveTo(0.12 * r, 0.35 * r, -0.02 * r, -0.1 * r); g.stroke();
      g.lineWidth = r * 0.08; for (const [ax, ay, bx, by] of [[0.04, 0.3, -0.5, -0.2], [0.02, 0.1, 0.48, -0.32], [0, -0.05, -0.08, -0.5]]) { g.beginPath(); g.moveTo(ax * r, ay * r); g.quadraticCurveTo((ax + bx) / 2 * r, (ay + by) / 2 * r + 0.1 * r, bx * r, by * r); g.stroke(); }
      blob(-0.52, -0.32, 0.36, 0.2, -0.15); blob(0.5, -0.44, 0.4, 0.21, 0.12); blob(-0.08, -0.62, 0.44, 0.24); blob(-0.3, -0.5, 0.3, 0.18); blob(0.22, -0.66, 0.3, 0.17); blob(0.72, -0.3, 0.22, 0.13, 0.3);
    } else if (kind === 'wheat') {   // a wheat sprig: a curved stem and paired grains
      g.lineWidth = r * 0.06; g.beginPath(); g.moveTo(-0.1 * r, r); g.quadraticCurveTo(0.05 * r, 0.1 * r, 0.12 * r, -0.85 * r); g.stroke();
      for (let k = 0; k < 6; k++) { const t = k / 6, py = (-0.75 + t * 1.15) * r, px = (0.11 - t * 0.12) * r; for (const sd of [-1, 1]) { g.beginPath(); g.ellipse(px + sd * 0.13 * r, py, 0.09 * r, 0.2 * r, sd * 0.55, 0, Math.PI * 2); g.fill(); } }
      g.beginPath(); g.ellipse(0.13 * r, -0.92 * r, 0.07 * r, 0.16 * r, 0, 0, Math.PI * 2); g.fill();
    } else if (kind === 'kid') {   // a kid golfer at the finish: big head, belt-buckle facing the target, club wrapped behind the shoulders, back heel up
      g.beginPath(); g.arc(0.02 * r, -0.62 * r, 0.2 * r, 0, Math.PI * 2); g.fill();   // head
      g.beginPath(); g.moveTo(-0.18 * r, -0.4 * r); g.lineTo(0.2 * r, -0.4 * r); g.lineTo(0.16 * r, 0.12 * r); g.lineTo(-0.16 * r, 0.12 * r); g.closePath(); g.fill();   // body
      g.lineWidth = r * 0.12; g.beginPath(); g.moveTo(-0.1 * r, 0.1 * r); g.lineTo(-0.2 * r, 0.95 * r); g.stroke();   // lead leg, planted
      g.beginPath(); g.moveTo(0.1 * r, 0.1 * r); g.quadraticCurveTo(0.22 * r, 0.55 * r, 0.32 * r, 0.62 * r); g.lineTo(0.3 * r, 0.92 * r); g.stroke();   // trail leg, bent, on its toe
      g.lineWidth = r * 0.1; g.beginPath(); g.moveTo(0.14 * r, -0.32 * r); g.quadraticCurveTo(-0.1 * r, -0.2 * r, -0.28 * r, -0.5 * r); g.stroke();   // arms up over the lead shoulder
      g.lineWidth = r * 0.05; g.beginPath(); g.moveTo(-0.3 * r, -0.52 * r); g.quadraticCurveTo(0.15 * r, -0.98 * r, 0.62 * r, -0.4 * r); g.stroke();   // the club behind the head, hanging down the back
      g.beginPath(); g.ellipse(0.64 * r, -0.36 * r, 0.1 * r, 0.05 * r, 1.0, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.ellipse(-0.12 * r, -0.83 * r, 0.24 * r, 0.06 * r, 0, Math.PI, Math.PI * 2); g.fill();   // cap peak
    } else if (kind === 'arch') {   // a low stone arch bridge
      g.lineWidth = r * 0.1; g.beginPath(); g.moveTo(-r, 0.3 * r); g.quadraticCurveTo(0, -0.55 * r, r, 0.3 * r); g.stroke();
      g.beginPath(); g.moveTo(-0.55 * r, 0.42 * r); g.quadraticCurveTo(0, -0.1 * r, 0.55 * r, 0.42 * r); g.lineTo(0.55 * r, 0.6 * r); g.lineTo(-0.55 * r, 0.6 * r); g.closePath(); g.stroke();
    }
    g.restore();
  }
  if (typeof window !== 'undefined') {   // round 33: for the flag sheet (test/kit/flags.js): a scenery `flag` drawn as the game draws it
    window.__flag33 = (D, n) => flagTexture33(D, n).image.toDataURL('image/png');
    window.__flagOld = (S, n) => { const bh = S.byHole && S.byHole[String(n)]; return flagTextureCourse({ bg: hexN((bh && bh.bg) || S.bg, 0xffffff), ink: hexN((bh && bh.ink) || S.ink, PALETTE.green), name: S.script ? S.name : String(S.name).toUpperCase(), emblem: S.emblem || null, pattern: S.pattern || null, bg2: hexN(S.bg2, 0xffffff), fly: S.fly != null ? hexN(S.fly) : null, script: !!S.script }, n).image.toDataURL('image/png'); };
  }
  function flagTextureCourse(F, num) {
    if (F.d33) return flagTexture33(F.d33, F.n);
    const W = 512, Hc = Math.round(512 * 0.42 / 0.62), c = document.createElement('canvas'); c.width = W; c.height = Hc;
    const g = c.getContext('2d'), pad = 34;
    g.fillStyle = css(F.bg); g.fillRect(0, 0, W, Hc);
    // round 18: a checkerboard (Cypress Point), a band of colour at the fly end (Royal Melbourne)
    if (F.pattern === 'checker') { const nx = 5, ny = 4; g.fillStyle = css(F.bg2 != null ? F.bg2 : 0xffffff); for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) if ((i + j) % 2) g.fillRect(i * W / nx, j * Hc / ny, W / nx + 1, Hc / ny + 1); }
    const flyW = F.fly != null ? W * 0.2 : 0; if (flyW) { g.fillStyle = css(F.fly); g.fillRect(W - flyW, 0, flyW, Hc); }
    const cx = (W - flyW) / 2, outline = F.pattern === 'checker';
    const txt = (str, x, y) => { if (outline) { g.lineWidth = 10; g.lineJoin = 'round'; g.strokeStyle = css(F.bg2 != null ? F.bg2 : 0xffffff); g.strokeText(str, x, y); } g.fillText(str, x, y); };
    g.fillStyle = css(F.ink); g.textAlign = 'center';
    // the hole number, big, in the brand's display face
    g.textBaseline = 'alphabetic'; g.font = 'italic 900 ' + Math.round(Hc * 0.6) + 'px Fraunces, Georgia, serif';
    txt(String(num), cx + (F.emblem === 'acorn' ? W * 0.1 : 0), Hc * 0.8);
    // the course's name across the top, sized to fit (in script for a club whose flag writes it that way)
    const face = F.script ? ((w) => '700 ' + w + 'px "Dancing Script", "Snell Roundhand", cursive') : ((w) => '800 ' + w + 'px Archivo, system-ui, sans-serif');
    let fs = F.script ? 64 : 46; g.font = face(fs);
    while (fs > 18 && g.measureText(F.name).width > W - flyW - pad * 2) { fs -= 2; g.font = face(fs); }
    g.textBaseline = 'top'; txt(F.name, cx, F.script ? 6 : 16);
    // round 18: Grey Oaks: a simple acorn of our own under the name, beside the number
    if (F.emblem === 'acorn') {
      const ax = W * 0.12, ay = Hc * 0.68, r = Hc * 0.11;
      g.fillStyle = '#9a6332'; g.beginPath(); g.ellipse(ax, ay + r * 0.35, r * 0.78, r, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#c48a4e'; g.beginPath(); g.ellipse(ax - r * 0.25, ay + r * 0.2, r * 0.18, r * 0.45, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#5b3a1e'; g.beginPath(); g.ellipse(ax, ay - r * 0.45, r * 0.95, r * 0.5, 0, Math.PI, Math.PI * 2); g.lineTo(ax + r * 0.95, ay - r * 0.35); g.lineTo(ax - r * 0.95, ay - r * 0.35); g.closePath(); g.fill();
      g.strokeStyle = '#5b3a1e'; g.lineWidth = 6; g.lineCap = 'round'; g.beginPath(); g.moveTo(ax, ay - r * 0.9); g.quadraticCurveTo(ax + r * 0.15, ay - r * 1.3, ax + r * 0.4, ay - r * 1.4); g.stroke();
      // the little red and gold flag beside the acorn (Taylor: "has a red gold flag on it too")
      const px = ax + r * 1.25, top = ay - r * 1.5, bot = ay + r * 1.3, fw = r * 1.1, fh = r * 0.8;
      g.strokeStyle = '#3a3a3a'; g.lineWidth = 4; g.beginPath(); g.moveTo(px, top); g.lineTo(px, bot); g.stroke();
      g.fillStyle = '#c8202e'; g.fillRect(px, top, fw, fh / 2); g.fillStyle = '#d9a520'; g.fillRect(px, top + fh / 2, fw, fh / 2);
    }
    // round 18: Franklin Bridge's flag: a simple red bridge of our own under the name (a humped deck, rails and posts), the number beside it
    if (F.emblem === 'bridge') {
      const bx = W * 0.2, by = Hc * 0.74, bw = W * 0.24, rise = Hc * 0.12; g.strokeStyle = '#c0322b'; g.fillStyle = '#c0322b'; g.lineCap = 'round';
      g.lineWidth = 9; g.beginPath(); g.moveTo(bx - bw / 2, by); g.quadraticCurveTo(bx, by - rise * 2, bx + bw / 2, by); g.stroke();
      g.lineWidth = 5; g.beginPath(); g.moveTo(bx - bw / 2, by - rise * 0.75); g.quadraticCurveTo(bx, by - rise * 2.7, bx + bw / 2, by - rise * 0.75); g.stroke();
      for (let k = 0; k <= 4; k++) { const u = k / 4, x = bx - bw / 2 + bw * u, y0 = by - rise * 2 * 2 * u * (1 - u), y1 = by - rise * 0.75 - rise * 1.95 * 2 * u * (1 - u) * 1.0; g.lineWidth = 4; g.beginPath(); g.moveTo(x, y0); g.lineTo(x, y1); g.stroke(); }
      g.lineWidth = 3; g.strokeStyle = 'rgba(70,110,140,0.55)'; for (let k = 0; k < 3; k++) { g.beginPath(); g.moveTo(bx - bw * 0.42, by + 10 + k * 8); g.quadraticCurveTo(bx, by + 6 + k * 8, bx + bw * 0.42, by + 10 + k * 8); g.stroke(); }
    }
    const t = new THREE.CanvasTexture(c); t.anisotropy = maxAniso; return t;
  }
  function flagTexture(bg) {
    const W = 512, Hc = Math.round(512 * 0.42 / 0.62), c = document.createElement('canvas'); c.width = W; c.height = Hc;
    const g = c.getContext('2d'), FM = FEEL.flagMark;
    g.fillStyle = css(bg); g.fillRect(0, 0, W, Hc);
    // em size from the mark's height: the club runs from 1.036 em above the baseline to 0.124 em below (1.16 em)
    const em = FM.h * Hc / 1.16, font = 'italic 900 ' + em.toFixed(1) + 'px Fraunces, Georgia, serif';
    g.font = font; g.textBaseline = 'alphabetic';
    const wG = g.measureText('G').width, wS = g.measureText('S').width, mL = 0.05 * em, mR = 0.02 * em;
    const total = wG + mL + wS + mR, x0 = (W - total) / 2 + FM.dx * em, base = Hc / 2 + (1.036 - 0.58) * em;
    g.fillStyle = css(PALETTE.green);
    g.fillText('G', x0, base);
    const xS = x0 + wG + mL; g.fillText('S', xS, base);
    // the club: the logo's SVG box (height 1.16 em, width 0.3867 em, top 1.036 em above the baseline, centred on the S) and its rotate(13 50 150)
    const k = 1.16 * em / 300, bx = xS + wS / 2 - 0.1933 * em + 0.01 * em, by = base - 1.036 * em;
    g.save(); g.translate(bx, by); g.scale(k, k); g.translate(50, 150); g.rotate(13 * Math.PI / 180); g.translate(-50, -150);
    g.lineJoin = 'round'; g.lineWidth = 5; g.strokeStyle = css(bg); g.fillStyle = css(PALETTE.green);
    for (const d of CLUB_PATHS) { const p2 = new Path2D(d); g.stroke(p2); g.fill(p2); }
    g.restore();
    const t = new THREE.CanvasTexture(c); t.anisotropy = maxAniso; return t;
  }

  // round 13.1: tee markers. They were 16 cm yellow boxes 2.6 m out to each side, at the very edge of the levelled tee, so on a sloping
  // real tee one sank into the bank and the other stood alone (a "random yellow box"). Now a pair of round markers on a short peg, as
  // real ones are, 2 m either side of the ball's line and a metre ahead of it, on the flat of the tee
  function buildTee(hole, th, group) {
    const head = new THREE.IcosahedronGeometry(0.07, 1).scale(1, 0.85, 1).translate(0, 0.085, 0), peg = new THREE.CylinderGeometry(0.012, 0.012, 0.05, 6).translate(0, 0.025, 0);
    const mat = new THREE.MeshLambertMaterial({ color: th.accent }), matPeg = new THREE.MeshLambertMaterial({ color: 0x3a3a34 });
    const r = hole.tee.rot, fx = Math.sin(r), fz = Math.cos(r), sx = Math.cos(r), sz = -Math.sin(r);
    for (const sd of [-1, 1]) {
      const x = hole.tee.x + sx * 2.0 * sd + fx * 1.0, z = hole.tee.z + sz * 2.0 * sd + fz * 1.0, y = hole.height(x, z);
      for (const [g, m] of [[head, mat], [peg, matPeg]]) { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); group.add(o); }
    }
    // round 33: every other tee pad of a real course after its tee audit gets a pair of markers too, across the pad's middle, so a
    // back or forward tee reads as a tee box and not a mown square (only within 220 m of this tee: the ones you can see)
    const S = hole.real && hole.real.frame && sceneryOf(hole);
    const spare = [];
    if (S && S.tees) for (const P of hole.real.tees) {
      if (P.x0 < 3 && P.x1 > -3 && P.z0 < 3 && P.z1 > -3) continue;
      const p = P.p; let cx = 0, cz = 0; for (let i = 0; i < p.length; i += 2) { cx += p[i]; cz += p[i + 1]; } cx /= p.length / 2; cz /= p.length / 2;
      if (cx * cx + cz * cz > 220 * 220 && (cx - hole.green.x) ** 2 + (cz - hole.green.z) ** 2 > 220 * 220) continue;
      let ax = 0, az = 0, al = 0;   // the pad's long side: the way it plays
      for (let i = 0; i < p.length; i += 2) { const j = (i + 2) % p.length, dx = p[j] - p[i], dz = p[j + 1] - p[i + 1], l = Math.hypot(dx, dz); if (l > al) { al = l; ax = dx / l; az = dz / l; } }
      let w = 0; for (let i = 0; i < p.length; i += 2) w = Math.max(w, Math.abs((p[i] - cx) * az - (p[i + 1] - cz) * ax));
      const off = Math.min(2, w * 0.55);
      for (const sd of [-1, 1]) { const x = cx + az * off * sd, z = cz - ax * off * sd; spare.push(x, hole.height(x, z), z); }
    }
    // all of them as two instanced meshes (heads, pegs): two draw calls however many pads there are
    if (spare.length) for (const [g, m] of [[head, mat], [peg, matPeg]]) {
      // a geometry of its own: r128 mixes up the attribute state when an instanced and a plain mesh share one
      const n = spare.length / 3, im = new THREE.InstancedMesh(g.clone(), m, n), M4 = new THREE.Matrix4();
      // white instance colours: the game's other instanced meshes all carry them, and r128 can hand a mesh without them a program that
      // expects them (a scene-wide override material: the picture checker's top-down passes)
      const W = new THREE.Color(0xffffff);
      for (let i = 0; i < n; i++) { M4.makeTranslation(spare[i * 3], spare[i * 3 + 1], spare[i * 3 + 2]); im.setMatrixAt(i, M4); im.setColorAt(i, W); }
      im.instanceMatrix.needsUpdate = true; im.instanceColor.needsUpdate = true; im.frustumCulled = false; group.add(im);
    }
  }

  // slope read for putting: drifting dots plus a draped grid
  function buildDots(hole, group) {
    const pts = [], dat = [], step = 0.85, R = Math.max(hole.grx, hole.grz) + 1, n = { x: 0, y: 0, z: 0 };
    for (let x = hole.green.x - R; x <= hole.green.x + R; x += step) for (let z = hole.green.z - R; z <= hole.green.z + R; z += step) {
      if (hole.greenQ(x, z) > 0.97) continue;
      hole.normal(x, z, n);
      const sl = Math.sqrt(n.x * n.x + n.z * n.z) / n.y, l = Math.hypot(n.x, n.z) || 1;
      // round 5: on the drawn (exaggerated) surface, dropping at its steeper drawn slope; the flow speed is still the real slope
      const m = 1 + (reliefOf(hole) - 1) * greenW(hole, x, z);
      dat.push({ x, z, y: hVis(x, z, hole), dx: n.x / l, dz: n.z / l, sl, slv: sl * m, ph: hash2(x, z) });
      pts.push(x, 0, z);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    const mat = new THREE.PointsMaterial({ color: 0xffffff, size: 0.05, map: dotTex, alphaTest: 0.2, transparent: true, opacity: 0.8, depthWrite: false });
    const P = new THREE.Points(geo, mat); P.frustumCulled = false; P.renderOrder = 4; P.visible = false;
    group.add(P);
    world.dots = P; world.dotData = dat; dotLook();
    // slope grid (round 5): on the drawn surface, as screen-space ribbons (see matGrid)
    const L = [], GS = FEEL.green.gridGap, seg = 0.3, Rg = Math.max(hole.grx, hole.grz) + 0.5;
    const line = (fx) => {
      for (let a = -Rg; a <= Rg; a += GS) {
        let prev = null;
        for (let b = -Rg; b <= Rg; b += seg) {
          const [x, z] = fx(a, b);
          if (hole.greenQ(x, z) < 0.985) { const y = hVis(x, z, hole) + 0.012; if (prev) L.push(prev[0], prev[1], prev[2], x, y, z); prev = [x, y, z]; } else prev = null;
        }
      }
    };
    const ox = Math.round(hole.green.x / GS) * GS, oz = Math.round(hole.green.z / GS) * GS;
    line((a, b) => [ox + a, hole.green.z + b]); line((a, b) => [hole.green.x + b, oz + a]);
    const nS = L.length / 6, gp = new Float32Array(nS * 12), go = new Float32Array(nS * 12), gs = new Float32Array(nS * 4), gi = [];
    for (let i = 0; i < nS; i++) {
      const A = L.slice(i * 6, i * 6 + 3), B = L.slice(i * 6 + 3, i * 6 + 6);
      [[A, B, 1], [A, B, -1], [B, A, -1], [B, A, 1]].forEach(([p, o, sd], k) => { gp.set(p, (i * 4 + k) * 3); go.set(o, (i * 4 + k) * 3); gs[i * 4 + k] = sd; });
      const v = i * 4; gi.push(v, v + 1, v + 3, v, v + 3, v + 2);
    }
    const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.BufferAttribute(gp, 3)); gg.setAttribute('other', new THREE.BufferAttribute(go, 3));
    gg.setAttribute('side', new THREE.BufferAttribute(gs, 1)); gg.setIndex(gi);
    matGrid.uniforms.uW.value = FEEL.green.gridW; matGrid.uniforms.uA.value = FEEL.green.gridA;
    const grid = new THREE.Mesh(gg, matGrid); grid.frustumCulled = false; grid.renderOrder = 4; grid.visible = false;
    group.add(grid); world.grid = grid;
  }

