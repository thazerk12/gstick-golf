  /* =================== preview =================== */
  // The preview flight has no wind and no trees, so its shape is the same for every aim. One flight per club, lie and
  // upgrades is stepped once (over a few frames, aim = 0, no ground) and cached; an aim change walks the cached states
  // over the terrain and runs the engine's own steps from just before the first ground or water contact.
  const PVN = 4000, PVS = 10;   // per state: x, y, z, vx, vy, vz, wx, wy, wz, t
  const PV = { hole: null, ph: null, ball: new E.Ball(), ev: [], out: { x: 0, z: 0, carry: 0 }, key: '', n: 0, done: true, s: new Float64Array(PVN * PVS),
    flat: { height: () => -1e6, trees: [], wind: { x: 0, z: 0, speed: 0 }, pondAt: () => null } };
  function pvRec() { const b = PV.ball, s = PV.s, o = PV.n * PVS; s[o] = b.x; s[o + 1] = b.y; s[o + 2] = b.z; s[o + 3] = b.vx; s[o + 4] = b.vy; s[o + 5] = b.vz; s[o + 6] = b.wx; s[o + 7] = b.wy; s[o + 8] = b.wz; s[o + 9] = b.t; PV.n++; }
  function pvBuild(maxSteps) {
    const pb = PV.ball, ev = PV.ev;
    for (let k = 0; k < maxSteps; k++) {
      if (PV.n >= PVN || pb.state !== 'air' || pb.y < -80) { PV.done = true; return; }
      ev.length = 0; pb.step(PV.flat, E.DT * 2, ev); pvRec();
    }
  }
  function pvSet(i, bx, by, bz, c, sn) {
    const pb = PV.ball, s = PV.s, o = i * PVS;
    pb.x = bx + s[o] * c + s[o + 2] * sn; pb.y = by + s[o + 1]; pb.z = bz - s[o] * sn + s[o + 2] * c;
    pb.vx = s[o + 3] * c + s[o + 5] * sn; pb.vy = s[o + 4]; pb.vz = -s[o + 3] * sn + s[o + 5] * c;
    pb.wx = s[o + 6] * c + s[o + 8] * sn; pb.wy = s[o + 7]; pb.wz = -s[o + 6] * sn + s[o + 8] * c;
    pb.t = s[o + 9]; pb.state = 'air'; pb.landed = false; pb.bounces = 0; pb.sx = bx; pb.sz = bz; pb.maxY = pb.y; pb.carry = 0; pb.path = null;
  }
  function computePreview() {
    G.previewDirty = false;
    const club = E.CLUBS[G.club], h = G.hole, b = G.ball;
    if (club.putter) { G.preview = null; return; }
    if (PV.hole !== h) { PV.hole = h; PV.ph = Object.create(h); PV.ph.trees = []; PV.ph.wind = { x: 0, z: 0, speed: 0 }; PV.ph.pin = { x: 1e9, z: 1e9, y: 0 }; PV.ph.height = hFast; }
    const ph = PV.ph, pb = PV.ball;
    const key = G.club + '|' + G.lie + '|' + bagKey;   // round 14: the club in the slot and the swing speed, in place of the upgrades
    if (key !== PV.key) {
      PV.key = key; PV.n = 0; PV.done = false; G.preview = null;
      const sp = E.shotParams(club, 1, 0, G.lie, null);
      pb.x = 0; pb.y = 0; pb.z = 0; pb.launch(sp.speed, sp.launch, 0, sp.spin, 0); pb.path = null;
      pvRec();
    }
    // a new flight takes a few frames to cache after a club or lie change; the guide waits for it
    if (!PV.done) { pvBuild(150); if (!PV.done) return; }
    const by = h.height(b.x, b.z) + E.BALL_R, c = Math.cos(G.aim), sn = Math.sin(G.aim), s = PV.s, R = E.BALL_R;
    let hit = PV.n - 1;
    for (let i = 1; i < PV.n; i++) {
      const o = i * PVS, x = b.x + s[o] * c + s[o + 2] * sn, z = b.z - s[o] * sn + s[o + 2] * c, y = by + s[o + 1], gh = hFast(x, z);
      if (y - R < gh + 0.05 || (y < gh + 3 && ph.pondAt(x, z))) { hit = i; break; }
    }
    pvSet(Math.max(0, hit - 2), b.x, by, b.z, c, sn);
    const ev = PV.ev;
    for (let n = 0; n < PVN && pb.state === 'air' && !pb.landed; n++) { ev.length = 0; pb.step(ph, E.DT * 2, ev); }
    const P = PV.out; P.x = pb.x; P.z = pb.z; P.carry = Math.hypot(pb.x - b.x, pb.z - b.z);
    G.preview = P;
  }

  /* =================== visuals per frame =================== */
  const _v = new V3(), _w = new V3();
  function drapeLine(strip, x0, z0, dirx, dirz, len, step, w0, w1, dashed, lift) {
    const h = G.hole;
    const sx = dirz, sz = -dirx;
    let has = false, px = 0, py = 0, pz = 0, pw = 0;
    for (let d = 0, k = 0; d <= len; d += step, k++) {
      const x = x0 + dirx * d, z = z0 + dirz * d, y = hFast(x, z) + lift;
      const w = lerp(w0, w1, d / Math.max(len, 1)) / 2;
      if (has && (!dashed || (k & 1))) strip.quad(px, py, pz, sx * pw, 0, sz * pw, x, y, z, sx * w, 0, sz * w);
      has = true; px = x; py = y; pz = z; pw = w;
    }
  }
  function drapeRing(strip, cx, cz, r, w, lift) {
    const N = Math.min(strip.max, 48), lf = lift == null ? 0.12 : lift;
    let has = false, px = 0, py = 0, pz = 0, pc = 0, ps = 0;
    for (let k = 0; k <= N; k++) {
      const a = k / N * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
      const x = cx + ca * r, z = cz + sa * r, y = hFast(x, z) + lf;
      if (has) strip.quad(px, py, pz, pc * w, 0, ps * w, x, y, z, ca * w, 0, sa * w);
      has = true; px = x; py = y; pz = z; pc = ca; ps = sa;
    }
  }

  // round 6: nothing is drawn on the course at rest or in the swing. While the aim is turned (drag, coast, keys or wheel) and
  // holdT s after, a soft beam runs from the ball along the aim, then fades over fadeT s. It is drawn along the aim itself while
  // the camera's yaw catches up, so it leans the way you're turning. The Landing guide decides whether it ends at the full-power
  // landing spot. Round 8: no ring at its end and none while pulling; the distance is in the top-left card
  function updateAimVisuals() {
    ring.begin();
    const B = FEEL.beam;
    G.beamT = (G.beamT == null ? 99 : G.beamT) + (G.lastDt || 0);
    if (G.aimDrag || (G.keys.left || G.keys.right)) G.beamT = 0;
    const fade = 1 - E.smoothstep(B.holdT, B.holdT + B.fadeT, G.beamT);
    // the full-power landing spot (the beam's end and the look view's target) is kept current whenever the aim or club changes
    if (G.mode === 'aim' && !G.paused && !isPutter() && (G.previewDirty || !PV.done)) { pBeg('computePreview'); computePreview(); pEnd('computePreview'); }
    const show = G.mode === 'aim' && !G.paused && !G.map && !G.look && fade > 0.001;
    if (!show) {
      beam.mesh.visible = false;
      // look mode: the ring marks the full-power landing spot (the canvas adds the club and the distance to the pin)
      if (G.look && G.mode === 'aim' && !isPutter() && G.preview) { const P = G.preview, rr = clamp(P.carry * 0.028, 1.5, 7); drapeRing(ring, P.x, P.z, rr, Math.max(0.18, rr * 0.09)); matRing.opacity = 0.95; }
      ring.end(); return;
    }
    const b = G.ball;
    if (isPutter()) {
      { const lm = E.CLUBS[G.club].lineMul || 1; drawBeam(Math.min(distToPin() * lm + B.puttPast, B.puttMax * lm), 0.08, B.puttW, B.puttW, B.puttStep, B.puttLift, fade); }   // round 15: a big putter grip shows the line a little further
    } else {
      const P = G.preview;
      if (save.settings.guide && P) {
        drawBeam(Math.max(P.carry, B.start + 1), B.start, B.w0, B.wMax, B.step, B.lift, fade);
      } else if (!save.settings.guide || PV.done) drawBeam(B.lenNoGuide, B.start, B.w0, B.wMax, B.step, B.lift, fade);
      else beam.mesh.visible = false;
    }
    ring.end();
  }
  // the beam from `start` m to `len` m along the aim: width w0 at the ball growing wK per m (at most wMax), soft edges, alpha
  // falling to fadeTo x along it, faded in over the first inMax m
  function drawBeam(len, start, w0, wMax, step, lift, fade) {
    const B = FEEL.beam, b = G.ball, dx = Math.sin(G.aim), dz = Math.cos(G.aim), sx = dz, sz = -dx;
    const n = Math.min(TR_MAX, Math.max(2, Math.ceil((len - start) / step) + 1)), P = beam.pos, A = beam.al, fin = Math.min(B.inMax, (len - start) * 0.12);
    for (let i = 0; i < n; i++) {
      const d = start + (len - start) * i / (n - 1), x = b.x + dx * d, z = b.z + dz * d, y = hFast(x, z) + lift;
      const w = Math.min(w0 + B.wK * d, wMax) / 2, o = i * 9;
      P[o] = x - sx * w; P[o + 1] = y; P[o + 2] = z - sz * w;
      P[o + 3] = x; P[o + 4] = y; P[o + 5] = z;
      P[o + 6] = x + sx * w; P[o + 7] = y; P[o + 8] = z + sz * w;
      const k = i / (n - 1), q = i * 3;
      A[q] = 0; A[q + 1] = B.alpha * lerp(1, B.fadeTo, k) * E.smoothstep(start, start + fin, d); A[q + 2] = 0;
    }
    beam.pa.needsUpdate = beam.aa.needsUpdate = true;
    beam.geo.setDrawRange(0, (n - 1) * beam.perSeg); beam.mesh.visible = true; matBeam.uniforms.uFade.value = fade;
  }

  const TR_CLIP = { d: 0.6, side: 0.2, fw: new THREE.Vector3(), px: 0, py: 0, pz: 0 };   // Beta 1 gate: tracer clip depth (m), side-vector floor
  function updateTracer() {
    const b = G.ball, F = FEEL.tracer, sh = G.shot;
    const live = sh && !sh.putt && b.path && b.path.length >= 2 && G.mode !== 'swing' && G.mode !== 'impact';
    // fade: holds `hold` s after the ball comes to rest, then fades over `fade` s; also out within `fade` s of the next address
    let fade = 1;
    if (live && G.trEnd != null) fade = 1 - E.smoothstep(F.hold, F.hold + F.fade, G.time - G.trEnd);
    if (live && G.mode === 'aim' && G.trAim != null) fade = Math.min(fade, 1 - E.smoothstep(0, F.fade, G.time - G.trAim));
    if (!live || fade <= 0.001) { if (trCore.mesh.visible) tracer.end(); return; }
    matTrace.uniforms.uFade.value = fade;
    // points: the recorded path (thinned to fit), then the ball as drawn, stopping at its back so the ribbon never covers it
    const P = b.path, np = P.length, stride = Math.max(1, Math.ceil(np / (TR_MAX - 2))), X = TRP.x, Y = TRP.y, Z = TRP.z;
    let n = 0;
    for (let i = 0; i < np; i += stride) { const q = P[i]; X[n] = q[0]; Y[n] = q[1]; Z[n] = q[2]; n++; }
    const flying = G.mode === 'flight' && (b.state === 'air' || b.state === 'roll'), bd = G.bd;
    {
      const vr = E.BALL_R * G.ballScale, lx = X[n - 1], ly = Y[n - 1], lz = Z[n - 1];
      let dx = bd.x - lx, dy = bd.y - ly, dz = bd.z - lz; const dl = Math.hypot(dx, dy, dz);
      if (dl > vr * 1.5) { dx /= dl; dy /= dl; dz /= dl; X[n] = bd.x - dx * vr; Y[n] = bd.y - dy * vr; Z[n] = bd.z - dz * vr; n++; }
    }
    // Beta 1 gate (round 2 item 10): the part of the path behind the camera, or right at it, projected through the camera plane, so
    // the ribbon kinked at a right angle or folded into a V at the bottom of the screen. Keep only the last stretch in front of the
    // camera (the one that runs to the ball), cut where it crosses TR_CLIP.d m in front
    {
      const fw = TR_CLIP.fw; camera.getWorldDirection(fw); const cq = camera.position, dMin = TR_CLIP.d;
      const dep = (i) => (X[i] - cq.x) * fw.x + (Y[i] - cq.y) * fw.y + (Z[i] - cq.z) * fw.z;
      let j = n - 1; if (dep(j) < dMin) { tracer.end(); return; }
      while (j > 0 && dep(j - 1) >= dMin) j--;
      if (j > 0) {
        const a = dep(j - 1), c = dep(j), t = (c - dMin) / ((c - a) || 1e-9);
        X[j - 1] = X[j] + (X[j - 1] - X[j]) * t; Y[j - 1] = Y[j] + (Y[j - 1] - Y[j]) * t; Z[j - 1] = Z[j] + (Z[j - 1] - Z[j]) * t; j--;
        for (let i = j; i < n; i++) { X[i - j] = X[i]; Y[i - j] = Y[i]; Z[i - j] = Z[i]; }
        n -= j;
      }
    }
    if (n < 2) { tracer.end(); return; }
    TRP.cum[0] = 0; for (let i = 1; i < n; i++) TRP.cum[i] = TRP.cum[i - 1] + Math.hypot(X[i] - X[i - 1], Y[i] - Y[i - 1], Z[i] - Z[i - 1]);
    const Ltot = TRP.cum[n - 1], dBall = 2 * E.BALL_R * G.ballScale, cp = camera.position;
    const pure = !!(sh.label && sh.label.indexOf('PURE') === 0);
    if (tracer.pure !== pure || tracer.n !== n) setTraceColours(pure, n);
    const cpz = trCore.pos, ca = trCore.al, PL = F;
    for (let i = 0; i < n; i++) {
      const i0 = i > 0 ? i - 1 : 0, i1 = i < n - 1 ? i + 1 : n - 1;
      const tx = X[i1] - X[i0], ty = Y[i1] - Y[i0], tz = Z[i1] - Z[i0];
      const vx = cp.x - X[i], vy = cp.y - Y[i], vz = cp.z - Z[i], dist = Math.sqrt(vx * vx + vy * vy + vz * vz);
      let sx = ty * vz - tz * vy, sy = tz * vx - tx * vz, sz = tx * vy - ty * vx; let sl = Math.sqrt(sx * sx + sy * sy + sz * sz);
      // Beta 1 gate: where the path runs straight at or away from the camera the side vector shrinks to nothing and turns at random:
      // lean it toward level-across-the-path there, and keep it on the same side as the point before (no half-twist in the ribbon)
      const tl = Math.sqrt(tx * tx + ty * ty + tz * tz) || 1, wk = clamp(1 - sl / (tl * (dist || 1) * TR_CLIP.side), 0, 1);
      if (sl > 1e-9) { sx /= sl; sy /= sl; sz /= sl; } else { sx = sy = sz = 0; }
      if (wk > 0) {
        const hl = Math.hypot(tx, tz) || 1, sg = (tz * sx - tx * sz) >= 0 ? 1 : -1, hx = tz / hl * sg, hz = -tx / hl * sg;
        sx = sx * (1 - wk) + hx * wk; sy *= 1 - wk; sz = sz * (1 - wk) + hz * wk;
        const l2 = Math.sqrt(sx * sx + sy * sy + sz * sz) || 1; sx /= l2; sy /= l2; sz /= l2;
      }
      if (i > 0 && sx * TR_CLIP.px + sy * TR_CLIP.py + sz * TR_CLIP.pz < 0) { sx = -sx; sy = -sy; sz = -sz; }
      TR_CLIP.px = sx; TR_CLIP.py = sy; TR_CLIP.pz = sz;
      const fromHead = Ltot - TRP.cum[i], k = i / (n - 1);
      // half-width from camera distance, tapering from `start` at the shot's start to full at the ball; at the ball the core
      // is held to ballMax of the drawn ball's diameter
      let hw = clamp(dist * PL.wPerM, PL.wMin, PL.wMax) * (PL.start + (1 - PL.start) * k);
      hw = Math.min(hw, 0.5 * PL.ballMax * dBall + 0.15 * fromHead);
      const head = flying ? 1 - E.smoothstep(0, Math.max(4, Ltot * 0.08), fromHead) : 0;   // brighter near the ball while it flies
      let o = i * 6;
      cpz[o] = X[i] - sx * hw; cpz[o + 1] = Y[i] - sy * hw; cpz[o + 2] = Z[i] - sz * hw;
      cpz[o + 3] = X[i] + sx * hw; cpz[o + 4] = Y[i] + sy * hw; cpz[o + 5] = Z[i] + sz * hw;
      const a = PL.coreA * (1 + PL.headBoost * head); o = i * 2; ca[o] = ca[o + 1] = a;   // round 7: the head boost is on the core
    }
    trCore.pa.needsUpdate = trCore.aa.needsUpdate = true;
    trCore.geo.setDrawRange(0, (n - 1) * trCore.perSeg); trCore.mesh.visible = true;
    tracer.n = n;
  }
  // colours only change with the shot (pure: yellow core) or the point count, so they are written then and not every frame
  const TRC = { y: new THREE.Color(PALETTE.yellow), cream: new THREE.Color(PALETTE.cream) };
  function setTraceColours(pure, n) {
    const cc = trCore.col, cCore = pure ? TRC.y : TRC.cream;
    for (let i = tracer.n > 0 && tracer.pure === pure ? tracer.n : 0; i < n; i++) {
      for (let j = 0; j < 2; j++) { const q = (i * 2 + j) * 3; cc[q] = cCore.r; cc[q + 1] = cCore.g; cc[q + 2] = cCore.b; }
    }
    trCore.ca.needsUpdate = true; tracer.pure = pure;
  }

  // render interpolation: physics runs at a fixed 240 Hz, so between steps the ball is drawn at
  // prev + (cur - prev) * acc/DT. Only while it flies or rolls; holed, sink and placement snap to the ball itself.
  function ballInterp() {
    const b = G.ball, d = G.bd, p = G.ip;
    if (G.mode === 'flight' && (b.state === 'air' || b.state === 'roll')) {
      const al = clamp(G.acc / E.DT, 0, 1); G.ipAlpha = al;
      d.x = p.x + (b.x - p.x) * al; d.y = p.y + (b.y - p.y) * al; d.z = p.z + (b.z - p.z) * al;
    } else { G.ipAlpha = 1; d.x = b.x; d.y = b.y; d.z = b.z; p.x = b.x; p.y = b.y; p.z = b.z; }
  }
  const _q = new THREE.Quaternion(), _ax = new V3(), _up = new V3(0, 1, 0);
  // round 6: the address ball's size factor: enough for ADDR.ballMinPx CSS px across at this camera distance, 1 .. ballMaxK
  function clubBack() { if (!isPutter()) return 0; const k = Math.max(1, G.ballScale || 1); return E.BALL_R * (Math.sqrt(2 * k - 1) - 1); }   // putts only (round 7 Task 2)
  function addrBallK(cd) { const px = 2 * E.BALL_R / Math.max(cd, 0.1) * VH / (2 * Math.tan(camera.fov * D2R / 2)); return clamp(ADDR.ballMinPx / px, 1, ADDR.ballMaxK); }
  // the drawn turn (rad) for a ball rolling d m this frame: its drawn size's real roll, easing to FEEL.spinMax rad/s (round 8)
  function rollTurn(d, dt) { const m = FEEL.spinMax * Math.max(dt || 0, 1e-3); return m * Math.tanh(d / (E.BALL_R * Math.max(1, G.ballScale || 1)) / m); }
  // round 16.2: the blur's axis in the ball's own frame and its span (a smooth fade in and out with the turn per frame)
  const _qi = new THREE.Quaternion();
  function setBallBlur() {
    const a = (ballBlur.turn || 0) * FEEL.ballBlur.shutter;
    ballBlur.ang.value = ballBlur.ang.value * 0.5 + a * 0.5;   // a frame's change halved, so it doesn't flicker on uneven frames
    if (a > 0) { _qi.copy(ballMesh.quaternion).invert(); ballBlur.ax.value.copy(ballBlur.axis).applyQuaternion(_qi).normalize(); }
  }
  function updateBallVisual(sdt) {
    const b = G.ball, h = G.hole, bd = G.bd;
    const show = G.mode !== 'menu';
    // resting in the rough the lie decal stands in for the ball's contact shadow (one draw instead of two)
    ballMesh.visible = show; shadowMesh.visible = show && b.state !== 'holed' && !((G.lieRough || G.lieSand) && b.state === 'rest');
    { const rl = show && G.mode === 'flight' && b.state === 'roll' && !G.sinkS; Snd.roll(rl ? Math.hypot(b.vx, b.vz) : 0, rl ? h.surface(b.x, b.z) : 0); }   // round 30: the roll's hiss
    if (!show) return;
    // rolling: turn the ball by the distance it travelled; in the air, show (capped) spin
    const p = G.bprev;
    ballBlur.turn = 0;
    if (p.ok) {
      const dx = bd.x - p.x, dz = bd.z - p.z, d = Math.hypot(dx, dz);
      if (b.state === 'air') {
        const w = Math.hypot(b.wx, b.wy, b.wz);
        if (w > 1) { _ax.set(b.wx / w, b.wy / w, b.wz / w); _q.setFromAxisAngle(_ax, Math.min(w, 40) * (sdt != null ? sdt : G.lastDt)); ballMesh.quaternion.premultiply(_q); }
      } else if (d > 1e-5 && d < 2 && b.state !== 'holed') {
        _ax.set(dz / d, 0, -dx / d); const tr = rollTurn(d, G.lastDt); _q.setFromAxisAngle(_ax, tr); ballMesh.quaternion.premultiply(_q);
        ballBlur.turn = tr; ballBlur.axis.copy(_ax);
      }
    }
    p.x = bd.x; p.y = bd.y; p.z = bd.z; p.ok = true;
    // on the green the ball is marked and lined up with the putt, like a player would
    if ((G.mode === 'aim' || G.mode === 'swing') && isPutter()) {
      _ax.set(-Math.cos(G.aim), 0, Math.sin(G.aim));
      ballMesh.quaternion.setFromUnitVectors(_up, _ax);
    }
    setBallBlur();
    if (G.sinkS && (b.state === 'holed' || b.state === 'roll')) {
      const q = G.sinkS;
      // the animation runs on the same clock as the drawn ball (one physics step behind); after the hole-out, on frame time
      if (b.state !== 'holed' || !q.holedSeen) { q.tt = b.t - q.t0 - E.DT + G.acc; if (b.state === 'holed') q.holedSeen = true; }
      else q.tt += G.lastDt || 0;
      stepSink(q.tt);
      shadowMesh.visible = false;
      // round 29: the drop starts from where the engine's ball is now, which the drawn ball (a physics step behind) reaches only a
      // few ms later; until then (tt < 0) it is drawn coming up to that point along its line, so the ball no longer jumped ahead
      // ~5 mm on the frame it went over the rim and then hung there for a frame
      const back = q.t === 0 && q.tt < 0 ? Math.max(q.tt, -2 * E.DT) : 0, qx = q.x + q.vx * back, qz = q.z + q.vz * back, qy = q.y + q.vy * back;
      // roll the ball by the way it moved
      const dx = qx - q.px, dz = qz - q.pz, d = Math.hypot(dx, dz);
      if (d > 1e-6) { _ax.set(dz / d, 0, -dx / d); _q.setFromAxisAngle(_ax, rollTurn(d, G.lastDt)); ballMesh.quaternion.premultiply(_q); }
      q.px = qx; q.pz = qz;
      // the green's drawn relief fades out as the ball drops below the rim (the cup is drawn flat at the pin's height)
      const rimR = q.rimY + cupRimOff(qx, qz, false);
      let yd = qy + visOff(qx, qz, 0) * E.smoothstep(0, q.rd, qy - rimR);
      // above the rim's plane the drawn ball (relief offset included) never dips through the rim's edge (round 29: the rim as drawn)
      if (qy > rimR) { const e = E.CUP_R - Math.hypot(qx - h.pin.x, qz - h.pin.z); if (Math.abs(e) < q.rd) yd = Math.max(yd, q.rimY + cupRimOff(qx, qz, true) + Math.sqrt(q.rd * q.rd - e * e)); }
      ballMesh.position.set(qx, yd, qz); ballMesh.scale.setScalar(q.rd); G.ballScale = q.rd / E.BALL_R;
      return;
    }
    const cd = camera.position.distanceTo(_v.set(bd.x, bd.y, bd.z));
    // size rules: in the air keep a minimum on-screen size, capped at 4x; on the ground off the green at most 1.5x.
    // On the green and during every putt the ball is drawn FEEL.ballGreenK x real (round 7: 1.25, so the ball-to-cup ratio is
    // real golf's with our 1.25x cup; round 6: 1), always, with no easing; across the fringe the cap blends greenK -> 1.5 and the
    // floor greenK -> 1 by position. Other cap changes ease (~0.3 s).
    const gh = h.height(bd.x, bd.z), GK = FEEL.ballGreenK;
    const sh = G.mode === 'flight' ? G.shot : null;
    const qF = 1 + h.fringeW / Math.min(h.grx, h.grz), fringeK = (x, z) => E.smoothstep(1, qF, h.greenQ(x, z));
    const groundCap = (x, z) => GK + (1.5 - GK) * fringeK(x, z), groundFloor = (x, z) => GK + (1 - GK) * fringeK(x, z);
    const putting = !!(sh && sh.putt) || ((G.mode === 'aim' || G.mode === 'swing' || G.mode === 'impact') && isPutter());
    const onGreen = h.greenQ(bd.x, bd.z) <= 1 && b.state !== 'air';
    let capT = groundCap(bd.x, bd.z);
    if (b.state === 'air' && !(sh && (sh.putt || sh.landed))) {
      capT = 4;
      // shrink ahead of touchdown so the ball is already at the landing spot's ground cap when it lands
      if (b.vy < 0) { const v = -b.vy, hg = Math.max(0, b.y - E.BALL_R - gh), tl = (Math.sqrt(v * v + 19.62 * hg) - v) / 9.81; if (tl < 0.34) capT = groundCap(bd.x + b.vx * tl, bd.z + b.vz * tl); }
    }
    if (Math.hypot(b.x - h.pin.x, b.z - h.pin.z) < 1) capT = GK;
    if (G.mode === 'aim' || G.mode === 'swing' || G.mode === 'impact') capT = addrBallK(cd);   // round 6: at least ballMinPx at address
    if (putting) capT = GK;
    if (putting || onGreen) { G.ballCap = G.capFrom = G.capTo = capT; G.capT = FEEL.ballCapEase; }
    else {
      // a step in the cap restarts the ease; the fringe blend's small per-frame drift just moves the target
      if (Math.abs(capT - G.capTo) > 0.05) { G.capFrom = G.ballCap; G.capT = 0; }
      G.capTo = capT;
      G.capT += G.lastDt || 0;
      G.ballCap = lerp(G.capFrom, G.capTo, E.smoothstep(0, FEEL.ballCapEase, G.capT));
    }
    let vr = putting ? GK * E.BALL_R : Math.max(groundFloor(bd.x, bd.z) * E.BALL_R, Math.min(Math.max(E.BALL_R, cd * 0.0042), G.ballCap * E.BALL_R));
    // round 13.1: one on-screen floor everywhere but putting: at least FEEL.ballPx.px CSS px across, in the air and on the ground alike,
    // so the ball no longer shrank to 1-2 px as it came down on a far fairway or green (and looked big again at the putt). Within
    // a couple of metres of the pin it fades back to the green's size, so the ball and the cup still match up close
    if (!putting) {
      const BP = FEEL.ballPx, dp = Math.hypot(bd.x - h.pin.x, bd.z - h.pin.z);
      const rf = BP.px / 2 * cd * 2 * Math.tan(camera.fov * D2R / 2) / VH * E.smoothstep(BP.pinNear, BP.pinFar, dp);
      vr = Math.max(vr, Math.min(rf, BP.maxK * E.BALL_R));
    }
    G.ballScale = vr / E.BALL_R;
    let y = bd.y + (vr - E.BALL_R);
    if (b.drop) y -= b.drop;
    // round 7: over the hole (a lip, or a roll across it) the drawn ball rests on the rim's edge, never through it (applied with
    // the relief offset below)
    let yRim = -Infinity;
    { const e = E.CUP_R - Math.hypot(bd.x - h.pin.x, bd.z - h.pin.z); if (Math.abs(e) < vr && b.state !== 'holed') yRim = h.pin.y + 0.001 + cupRimOff(bd.x, bd.z, true) + Math.sqrt(vr * vr - e * e); }
    // resting in the rough: drawn sunk into the lie (drawing only), eased in
    if (G.lieRough && b.state === 'rest') { G.lieK = Math.min(1, (G.lieK || 0) + (G.lastDt || 0) / FEEL.lie.sinkT); y -= FEEL.lie.sink * 2 * vr * E.smoothstep(0, 1, G.lieK); }
    if (G.lieSand && b.state === 'rest') { G.lieK = Math.min(1, (G.lieK || 0) + (G.lastDt || 0) / FEEL.lie.sinkT); y -= G.lieSand * 2 * vr * E.smoothstep(0, 1, G.lieK); }   // round 16.2
    const hag = bd.y - E.BALL_R - gh, vo = visOff(bd.x, bd.z, hag);   // round 5: the green's drawn relief
    G.ballVis = vo;
    ballMesh.position.set(bd.x, Math.max(y + vo, yRim), bd.z); ballMesh.scale.setScalar(vr);
    shadowMesh.position.set(bd.x, gh + 0.012 + visOff(bd.x, bd.z, 0), bd.z);
    shadowMesh.scale.setScalar(vr * 1.1 * (1 + hag * 0.02));
    matShadow.opacity = 0.34 * clamp(1 - hag / 40, 0.12, 1);
  }

  // round 29: the cup's rim height over the pin's (m) at the edge point toward (x, z): as drawn (the green's relief) or real (the
  // ground the engine rolls on). buildPin samples both round the rim (world.cupRim)
  function cupRimOff(x, z, drawn) {
    const C = world.cupRim, h = G.hole; if (!C || !h) return 0;
    let a = Math.atan2(x - h.pin.x, z - h.pin.z) / (2 * Math.PI) * C.N; if (a < 0) a += C.N;
    const i = Math.min(C.N - 1, Math.floor(a)), f = a - i, A = drawn ? C.vis : C.real;
    return A[i] + (A[i + 1] - A[i]) * f;
  }
  // ---- hole-out: real motion from the engine's capture point and speed (b.sink). Fixed 1 ms steps; lateral constraint
  // (cup wall CUP_R - BALL_R below the rim, the rim edge above it, the flagstick in the middle), gravity, a bouncing bottom
  // the engine is deterministic, so a copy of the ball stepped ahead says whether this roll over the rim drops; if it does,
  // the drop is animated from here (the rim, no overlap) instead of from the engine's capture point
  const _look = new E.Ball(), _lookEv = [];
  function sinkLookahead() {
    const b = G.ball, c = Object.assign(_look, b); c.path = null; c.obC = null; c.noObEnd = true;   // round 29 review: never step the ball's own out-of-bounds copy
    for (let n = 0; n < 400 && c.state === 'roll' && c.cupT > 0; n++) { _lookEv.length = 0; c.step(G.hole, E.DT, _lookEv); }
    if (c.state === 'holed') startSinkAt(b.x, b.y - (b.drop || 0), b.z, b.vx, -E.G * b.cupT, b.vz, b.t);
  }
  // a dunk from the air (no roll over the rim): from the engine's capture point, keeping the ball's own vertical speed
  function startSink() {
    const b = G.ball, sk = b.sink;
    if (!sk) { G.sinkS = null; return; }
    startSinkAt(sk.x, sk.y, sk.z, sk.vx || 0, G.ivAir ? Math.min(0, G.ivy || 0) : 0, sk.vz || 0, b.t);
  }
  // round 7: the drop runs with the drawn radius rd (FEEL.ballGreenK x real), so the drawn ball meets the wall, the flagstick and
  // the bottom; it starts from the drawn centre (the physical one + rd - R)
  function startSinkAt(x, y, z, vx, vy, vz, t0) {
    const h = G.hole, H = FEEL.holeOut, rd = FEEL.ballGreenK * E.BALL_R, rimY = h.pin.y + 0.001;   // round 7: the drawn cup wall's top
    y += rd - E.BALL_R;
    { const e = E.CUP_R - Math.hypot(x - h.pin.x, z - h.pin.z); if (Math.abs(e) < rd) y = Math.max(y, rimY + cupRimOff(x, z, false) + Math.sqrt(rd * rd - e * e)); }   // no overlap with the rim's edge at the start
    G.sinkS = { x, y, z, vx, vy, vz, px: x, pz: z, t: 0, t0, tt: 0, holedSeen: false, rimY, rd, yb: rimY - H.depth + rd,
      first: true, lastHitT: -1, rattles: 0, hits: [], still: false, log: G.sinkLog ? [[0, x - h.pin.x, y - rimY, z - h.pin.z]] : null };
    // round 30 (F-047): work the drop out now (it is deterministic: the same steps it will take on screen) and hand its contacts to
    // the sound in one go, so the cup's knocks land on the audio clock, not on whichever frame they fall in
    const real = G.sinkS, dry = Object.assign({}, real, { hits: [], log: null, dry: true });
    G.sinkS = dry; try { stepSink(3); } finally { G.sinkS = real; }
    real.planned = Snd.cupDrop(dry.hits);
  }
  function sinkHit(q, kind, v) {
    const H = FEEL.holeOut;
    q.hits.push([+(q.t * 1000).toFixed(1), kind, +v.toFixed(3)]);
    if (q.dry) return;   // round 30: working the drop out in advance (no sound, no counts)
    const mute = q.planned;   // round 30: the drop's sound was scheduled whole (Snd.cupDrop)
    if (kind === 'pole' && !mute) Snd.play('pin', clamp(v / 2, 0, 1));   // round 8: the flagstick has its own sound
    if (q.first) { q.first = false; q.lastHitT = q.t; if (!mute) Snd.play('cup', clamp(v / 1.5, 0, 1)); return; }
    if (v >= H.rattleMin && q.t - q.lastHitT >= H.rattleGap) { q.lastHitT = q.t; q.rattles++; if (!mute) Snd.play('rattle', clamp(v / 0.8, 0, 1)); }
  }
  // advance the drop to animation time `to` (s from its start) in fixed steps
  function stepSink(to) {
    const q = G.sinkS, h = G.hole, H = FEEL.holeOut, R = q.rd, px = h.pin.x, pz = h.pin.z, rw = E.CUP_R - R, ri = H.poleR + R;
    if (q.still) return;
    while (q.t + H.step <= to + 1e-9 && !q.still) {
      const s = H.step; q.t += s;
      q.vy -= E.G * s;
      q.x += q.vx * s; q.y += q.vy * s; q.z += q.vz * s;
      let ox = q.x - px, oz = q.z - pz, r = Math.hypot(ox, oz) || 1e-9;
      // outer limit: the wall below the rim, the rim's edge above it (round 7: with the drawn radius R)
      const hy = q.y - q.rimY - cupRimOff(q.x, q.z, false), rc = hy <= 0 ? rw : hy < R ? E.CUP_R - Math.sqrt(R * R - hy * hy) : Infinity;
      if (r > rc) {
        const nx = ox / r, nz = oz / r, vr = q.vx * nx + q.vz * nz;
        if (vr > 0) { q.vx -= (1 + H.wallE) * vr * nx; q.vz -= (1 + H.wallE) * vr * nz; if (vr > H.hitMin) sinkHit(q, 'wall', vr); }
        const c = Math.min(r - rc, H.push * s); q.x -= nx * c; q.z -= nz * c;
        ox = q.x - px; oz = q.z - pz; r = Math.hypot(ox, oz) || 1e-9;
      }
      // the flagstick
      if (r < ri) {
        const nx = ox / r, nz = oz / r, vr = q.vx * nx + q.vz * nz;
        if (vr < 0) { q.vx -= (1 + H.poleE) * vr * nx; q.vz -= (1 + H.poleE) * vr * nz; if (-vr > H.hitMin) sinkHit(q, 'pole', -vr); }
        const c = Math.min(ri - r, H.push * s); q.x += nx * c; q.z += nz * c;
      }
      // the bottom
      if (q.y <= q.yb) {
        const vi = -q.vy; q.y = q.yb;
        if (vi > 0.05) { q.vy = H.bottomE * vi; q.vx *= 1 - H.bottomFric; q.vz *= 1 - H.bottomFric; sinkHit(q, 'bottom', vi); }
        else { q.vy = 0; const k = Math.exp(-s / H.rollTau); q.vx *= k; q.vz *= k; }
      }
      // by `settle` s it has stopped rolling; it stays where it is (it does not slide to the centre)
      if (q.t >= H.settle) { q.vx = q.vz = 0; if (q.y <= q.yb + 1e-5 && Math.abs(q.vy) < 0.05) { q.y = q.yb; q.vy = 0; q.still = true; } }
      if (q.log && (q.log.length === 0 || q.t - q.log[q.log.length - 1][0] >= 0.004 - 1e-9)) q.log.push([+q.t.toFixed(4), q.x - px, q.y - q.rimY, q.z - pz]);
    }
  }

  function updateFlag(t) {
    if (!world.flag) return;
    const h = G.hole, f = world.flag;
    // real size in play; the far pin is found by the marker glyph (drawPinMarker)
    // round 36: the clubhouse window shows it at real size too (Taylor: "really tall"); the painted menu (Smooth) keeps the old rule
    const sc = (G.mode === 'menu' || !G.round) && !menuLiveView() ? Math.max(1, camera.position.distanceTo(_v.set(h.pin.x, h.pin.y, h.pin.z)) / 45) : 1;
    f.scale.setScalar(sc);
    // face the wind
    f.rotation.y = Math.atan2(h.wind.x, h.wind.z) - Math.PI / 2;
    const pos = world.flagGeo.attributes.position, base = world.flagBase;
    const amp = 0.04 + h.wind.speed * 0.012;
    for (let i = 0; i < pos.count; i++) {
      const x = base[i * 3];
      pos.array[i * 3 + 2] = base[i * 3 + 2] + Math.sin(t * (4 + h.wind.speed * 0.6) - x * 9) * amp * (x / 0.62);
    }
    pos.needsUpdate = true;
  }

  // the green (its centre or any of four points on its edge) is on screen
  const _gv = new V3();
  function greenInView() {
    const h = G.hole, R = Math.max(h.grx, h.grz); camera.updateMatrixWorld();
    for (const [ox, oz] of [[0, 0], [R, 0], [-R, 0], [0, R], [0, -R]]) { _gv.set(h.green.x + ox, h.height(h.green.x + ox, h.green.z + oz), h.green.z + oz).project(camera); if (_gv.z < 1 && Math.abs(_gv.x) <= 1 && Math.abs(_gv.y) <= 1) return true; }
    return false;
  }
  function updateDots(t) {
    if (!world.dots) return;
    const show = ((G.mode === 'aim' || G.mode === 'swing' || G.mode === 'impact' || (G.mode === 'flight' && G.shot && G.shot.putt)) && (G.lie === S.GREEN || G.lie === S.FRINGE || distToPin() < 30))
      || !!(G.look && G.mode === 'aim' && greenInView());   // round 6: look mode, whenever the green is on screen (a boolean: three.js draws anything not === false)
    world.dots.visible = show; if (world.grid) world.grid.visible = show;
    if (!show) return;
    const lk = !!G.look; matGrid.polygonOffset = lk; matGrid.polygonOffsetFactor = lk ? FEEL.look.gridBias[0] : 0; matGrid.polygonOffsetUnits = lk ? FEEL.look.gridBias[1] : 0;
    matGrid.uniforms.uRes.value.set(VW, VH); matGrid.uniforms.uGap.value = FEEL.green.gridGap;   // gate fix: the spacing the far lines fade by (matGrid)
    const arr = world.dots.geometry.attributes.position.array, D = world.dotData, px = G.hole.pin.x, pz = G.hole.pin.z, rc = E.CUP_R + 0.1;
    for (let i = 0; i < D.length; i++) {
      const d = D[i];
      const ph = (t * (0.25 + d.sl * 18) + d.ph) % 1;
      const off = ph * 0.6, x = d.x + d.dx * off, z = d.z + d.dz * off;
      // round 29: a dot drifting over the hole is dropped under the green while it passes (nothing white crosses the cup)
      arr[i * 3] = x; arr[i * 3 + 1] = d.y + 0.02 - d.slv * off - ((x - px) * (x - px) + (z - pz) * (z - pz) < rc * rc ? 1 : 0); arr[i * 3 + 2] = z;
    }
    world.dots.geometry.attributes.position.needsUpdate = true;
    world.dots.material.opacity = 0.75;
  }

