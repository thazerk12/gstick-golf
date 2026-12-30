  /* =================== camera =================== */
  // full-swing address camera (round 5): on the target line behind the ball, so the ball is centred and the aim line runs
  // straight up the screen; no lens shift. Per club: back/up from the ball (m), the look point `ahead` m down the line and
  // `down` m below the ball, vertical fov (deg). Chosen so the ball sits 62% down the screen at real size (>= 8 CSS px on
  // 390x844), the whole club is inside the frame at address with >= 5% margin and clear of the HUD cards and bottom buttons,
  // and the horizon stays under the card band (toasts and popups sit in the sky). Shorter clubs sit closer
  // putt: the crouched putting camera (back/up grow with the putt length up to dMax m; look ahead/down), as round 4
  // round 4: back 3.3, up 2.0, down 8.5, fov 43, shift 0.28 (one camera for every club)
  // round 5: per club address framing (m behind the ball, m above it, look-at depth below the ball 30 m ahead, vertical FOV).
  // The camera sits on the target line, 17.5 deg above the ball, so the ball is centred at 62% of the height, the horizon
  // falls at 37% (below the card band under the HUD cards, even with the iPhone's top inset), and the whole club at address
  // keeps >= 5.2% margin; shorter clubs sit closer, so their ball shows bigger (DR 8.0 px .. LW 13.0 px at 390x844).
  // round 6: the Standard preset, framed like the reference: the camera 9.61 m back and 1.12 m up on the target line, FOV 40,
  // so the ball is centred 66.4% down, the horizon 50.5% down and a 7-iron at address spans 13.2% of the height (every club at
  // the same scale, so each spans by its real length). 13.2% is the low end of the 13-16% asked for: 8% further back than the
  // 14.2% first tried keeps the whole 7-iron to lob wedge on screen through the downswing (a 7-iron at 14.2% left the screen's
  // left edge by up to 12 px early in the downswing). The ball is drawn at least ballMinPx CSS px across, up to ballMaxK x
  // real size. Presets: Close is the same view 1/1.4 as far away (everything 1.4x bigger, the ball and horizon where they
  // were); High keeps Standard's distance and swings the camera up until the horizon is at horizonY (the ball where it was).
  // `down` is re-solved for every preset so the ball stays at ballY: down = (back + ahead) tan(atan(up/back) - ab) - up,
  // ab = atan((2 ballY - 1) tan(fov / 2)). Putts: the round 4 putting camera is Standard; Close brings it 1/1.4 nearer, High
  // raises it puttHighK x
  // round 5 (replaced): per club back 2.15-3.47 m, up 0.68-1.10 m, FOV 64, ball 62% down, horizon 37.4%
  const ADDR = { ahead: 30, fov0: 52, ballY: 0.665, ballMinPx: 7, ballMaxK: 1.5,
    club: {
      DR: { back: 9.61, up: 1.119, down: -1.263, fov: 40 }, '3W': { back: 9.61, up: 1.119, down: -1.263, fov: 40 },
      '4H': { back: 9.61, up: 1.119, down: -1.263, fov: 40 }, '5I': { back: 9.61, up: 1.119, down: -1.263, fov: 40 },
      '6I': { back: 9.61, up: 1.119, down: -1.263, fov: 40 }, '7I': { back: 9.61, up: 1.119, down: -1.263, fov: 40 },
      '8I': { back: 9.61, up: 1.119, down: -1.263, fov: 40 }, '9I': { back: 9.61, up: 1.119, down: -1.263, fov: 40 },
      PW: { back: 9.61, up: 1.119, down: -1.263, fov: 40 }, GW: { back: 9.61, up: 1.119, down: -1.263, fov: 40 },
      SW: { back: 9.61, up: 1.119, down: -1.263, fov: 40 }, LW: { back: 9.61, up: 1.119, down: -1.263, fov: 40 } },
    preset: { close: { k: 1 / 1.4 }, std: { horizonY: 0.42 }, high: { horizonY: 0.335 } }   /* round 9: all three higher (std was 0.505, high 0.375) */, puttHighK: 1.7,
    putt: { back0: 1.9, backK: 0.2, up0: 1.05, upK: 0.095, dMax: 4, look0: 1.2, lookK: 0.75, lookMax: 10, lookDown: 0.2 },
    puttBall: { gap: 0.1, min: 0.6, max: 0.78 },
    // Beta 1 gate (FAILS item 9): on short putts the flag stood up behind the HUD cards. The putting camera backs off along its own
    // line from the ball (the ball keeps its place on screen) until the flag's top (top m above the cup) sits pad CSS px under the
    // lowest HUD card, at most kMax x as far
    puttFlag: { top: 2.35, pad: 8, kMax: 1 },   // Beta 1.1: kMax 2.4 -> 1 (off): backing off for the flag put the putting view far back, where the break can't be read (Taylor: "putting is so zoomed out")
    ridge: { y: 0.3, maxDeg: 12, minDep: 3, far: 100 } };   // Beta 1 gate (round 2 item 5): addrLift   // round 13.1: the putting ball at least gap x the height above the club button (share of the height: min..max)
  const CAM_PRESETS = ['close', 'std', 'high'], CAM_NAMES = { close: 'Close', std: 'Standard', high: 'High' };
  // Beta 1.1 (Taylor, Dec 29: "if you change the camera setting on putting, you have to reset it every single time"): putts keep their
  // own preset (save.settings.camPutt), so the camera button on the green no longer changes the full-swing view and back. New
  // players start putts on Standard (the low view); High stays a choice
  function camPreset() { const k = isPutter() ? 'camPutt' : 'cam'; return CAM_PRESETS.includes(save.settings[k]) ? save.settings[k] : 'std'; }
  function solveDown(back, up, fov) { const ab = Math.atan((2 * ADDR.ballY - 1) * Math.tan(fov * D2R / 2)); return (back + ADDR.ahead) * Math.tan(Math.atan2(up, back) - ab) - up; }
  // the address camera for club ci in a preset (default: the saved one)
  const _addr = { back: 0, up: 0, down: 0, fov: 0 };
  function addrFor(ci, preset) {
    const A = ADDR.club[E.CLUBS[ci].id] || ADDR.club.DR, p = preset || camPreset(), o = _addr;
    o.fov = A.fov;
    {
      const t = Math.tan(A.fov * D2R / 2), d = Math.hypot(A.back, A.up) * (p === 'close' ? ADDR.preset.close.k : 1), hy = (p === 'high' ? ADDR.preset.high : ADDR.preset.std).horizonY;
      const dep = Math.atan((2 * ADDR.ballY - 1) * t) + Math.atan((1 - 2 * hy) * t);
      o.back = d * Math.cos(dep); o.up = d * Math.sin(dep); o.down = solveDown(o.back, o.up, o.fov);
    }
    return o;
  }
  // the putting camera for a putt of d m (above the ball, behind it along the line): address and the roll share it
  // round 6 presets: Close brings it 1/1.4 nearer, High raises it puttHighK x; the look point's drop below the ball (`down`) is
  // re-solved so the ball stays where the Standard putting camera puts it on screen (la: how far ahead it looks)
  // round 13.1: the top of the club button (CSS px from the top of the game), read at most twice a second; the putting camera keeps
  // the ball and the putter head above it (on long putts the ball sat behind the button)
  let ctlTopV = 0, ctlTopT = -1e9;
  function ctlTop() {
    const now = performance.now();
    if (now - ctlTopT > 500) {
      ctlTopT = now;
      const el = document.querySelector('.clubball'), ar = app.getBoundingClientRect();
      if (el) { const r = el.getBoundingClientRect(); if (r.height > 0) ctlTopV = r.top - ar.top; }
    }
    return ctlTopV > 0 ? ctlTopV : VH * 0.85;
  }
  // the lowest the ball may sit on screen while putting (share of the height): PB.gap x the height above the club button
  function puttBallMaxY() { return clamp((ctlTop() - ADDR.puttBall.gap * VH) / VH, ADDR.puttBall.min, ADDR.puttBall.max); }
  function puttCam(d, far) {
    const P = ADDR.putt, k = Math.min(d, P.dMax), p = camPreset();
    let back0 = P.back0 + k * P.backK, up0 = P.up0 + k * P.upK, abFix = null;
    const la = Math.min(d, P.lookMax) * P.lookK + P.look0;
    {
      // round 13.1: past about 3 m the standard camera put the ball below puttBallMaxY (behind the club button). Keep the view's pitch
      // (so the horizon and the cup stay where they were) and lower the camera's angle over the ball, at the same distance, until
      // the ball sits at that line
      const t = Math.tan(ADDR.fov0 * D2R / 2), th = Math.atan2(up0 + P.lookDown, back0 + la), ab0 = Math.atan2(up0, back0) - th;
      const abMax = Math.atan((2 * puttBallMaxY() - 1) * t);
      if (ab0 > abMax) { const r = Math.hypot(back0, up0), dl = th + abMax; back0 = r * Math.cos(dl); up0 = r * Math.sin(dl); abFix = abMax; }
    }
    let back = back0, up = up0;
    if (p === 'close') { back *= ADDR.preset.close.k; up *= ADDR.preset.close.k; } else if (p === 'high') up *= ADDR.puttHighK;
    if (far > 1) { back *= far; up *= far; }   // Beta 1 gate: backed off along the same line (puttFlagK)
    const ab = abFix != null ? abFix : Math.atan2(up0, back0) - Math.atan2(up0 + P.lookDown, back0 + la);   // the ball's angle below the view's centre
    return { back, up, la, down: (back + la) * Math.tan(Math.atan2(up, back) - ab) - up };
  }
  // Beta 1 gate (FAILS item 9): how far (x the putting camera's distance) to back off so the flag's top clears the HUD cards, for a putt
  // of d m to a cup dh m above the ball. Worked along the line (the cup straight ahead), so it doesn't change while the aim turns
  function puttFlagK(d, dh) {
    const F = ADDR.puttFlag, lim = (hudTopBottom() + F.pad) / VH; if (!(lim > 0) || !(d > 0)) return 1;
    const t = Math.tan(ADDR.fov0 * D2R / 2);
    const yOf = (k) => { const pc = puttCam(d, k), th = Math.atan2(pc.up + pc.down, pc.back + pc.la), e = Math.atan2(dh + F.top - pc.up, pc.back + d); return 0.5 - Math.tan(e + th) / (2 * t); };
    if (yOf(1) >= lim) return 1;
    let lo = 1, hi = F.kMax; if (yOf(hi) < lim) return hi;
    for (let i = 0; i < 14; i++) { const m = (lo + hi) / 2; if (yOf(m) >= lim) hi = m; else lo = m; }
    return hi;
  }
  // round 6: the address camera turns round the ball by its own yaw, which springs to the aim (FEEL.aim.camOmega): while the aim
  // is dragged the ball and club stay put on screen and the aim line leans the way you're turning. Once the camera has
  // arrived it is held exactly on its target (no position spring), so the ball can't drift
  function stepCamYaw(dt) {
    if (G.camYaw == null) { G.camYaw = G.aim; G.camYawV = 0; }
    const T = G.camYaw + Math.atan2(Math.sin(G.aim - G.camYaw), Math.cos(G.aim - G.camYaw));
    const r = springAxis(G.camYaw, G.camYawV || 0, T, FEEL.aim.camOmega, dt); G.camYaw = r[0]; G.camYawV = r[1];
  }
  function addrYaw() { return G.camYaw != null ? G.camYaw : G.aim; }
  // the address camera's target (cam.tPos / tLook / tFov) for the club, the camera's yaw and the preset. Returns a key: when it
  // changes (club, putter, preset) the hold is released and the camera moves on its spring
  function addrTarget() {
    const b = G.ball, yaw = addrYaw(), dx = Math.sin(yaw), dz = Math.cos(yaw);
    const by = b.y + visOff(b.x, b.z, 0);   // round 5: the drawn ball on the green's relief
    if (isPutter()) {
      // crouched behind the ball, reading the line
      const d = distToPin(), P = ADDR.putt, K = G.puttK = puttFlagK(d, G.hole.pin.y - by), pc = puttCam(d, K);
      cam.tPos.set(b.x - dx * pc.back, by + pc.up, b.z - dz * pc.back);
      cam.tLook.set(b.x + dx * pc.la, by - pc.down, b.z + dz * pc.la);
      cam.tFov = ADDR.fov0;
      return 'putt' + camPreset() + (K > 1 ? Math.round(K * 50) : '');
    }
    const A = addrFor(G.club); addrLift(A, b.x, by, b.z, yaw);
    cam.tPos.set(b.x - dx * A.back, by + A.up, b.z - dz * A.back);
    cam.tLook.set(b.x + dx * ADDR.ahead, by - A.down, b.z + dz * ADDR.ahead);
    cam.tFov = A.fov;
    return [A.back, A.up, A.down, A.fov].join();
  }
  // Beta 1 gate (round 2 item 5): a ball at the foot of a rise (Torrey South 13's second shot) had the address view facing the
  // hillside, its crest near the top of the screen. When the ground within ADDR.ridge.far m ahead stands above ridge.y of the screen,
  // the camera swings down round the ball (same distance; the ball keeps its place on screen, so the view looks up the rise) until
  // the crest sits at ridge.y, at most ridge.maxDeg and never under minDep deg above the ball. Worked out once per ball spot, club and degree of aim; A (an addrFor result) is changed in place
  const _lift = { key: '', deg: 0 };
  function addrLift(A, bx, by, bz, yaw) {
    const R = ADDR.ridge, key = [bx.toFixed(2), bz.toFixed(2), Math.round(yaw / D2R), G.club, camPreset(), VW, VH].join();
    if (_lift.key !== key) {
      _lift.key = key; _lift.deg = 0;
      const h = G.hole, dx = Math.sin(yaw), dz = Math.cos(yaw), t = Math.tan(A.fov * D2R / 2), d0 = Math.hypot(A.back, A.up), dep0 = Math.atan2(A.up, A.back);
      const pts = []; for (let s = 4; s <= R.far; s += s < 40 ? 2 : 5) pts.push([s, h.height(bx + dx * s, bz + dz * s)]);
      const yOf = (deg) => {
        const dep = dep0 - deg * D2R, back = d0 * Math.cos(dep), up = d0 * Math.sin(dep), down = solveDown(back, up, A.fov), th = Math.atan2(up + down, back + ADDR.ahead);
        let e = -1e9; for (const [s, y] of pts) e = Math.max(e, Math.atan2(y - by - up, s + back));
        return 0.5 - Math.tan(e + th) / (2 * t);
      };
      if (yOf(0) < R.y) {
        let lo = 0, hi = Math.min(R.maxDeg, dep0 / D2R - R.minDep);
        if (yOf(hi) < R.y) lo = hi; else for (let i = 0; i < 10; i++) { const m = (lo + hi) / 2; if (yOf(m) >= R.y) hi = m; else lo = m; }
        _lift.deg = Math.ceil(hi * 2) / 2;
      }
    }
    G.addrLiftDeg = _lift.deg;
    if (_lift.deg > 0) {
      const d0 = Math.hypot(A.back, A.up), dep = Math.atan2(A.up, A.back) - _lift.deg * D2R;
      A.back = d0 * Math.cos(dep); A.up = d0 * Math.sin(dep); A.down = solveDown(A.back, A.up, A.fov);
    }
    return A;
  }
  // the map (round 6: look only): over the middle of ball and pin, panned and zoomed by G.view
  function mapTarget() {
    const b = G.ball, h = G.hole, px = h.pin.x, pz = h.pin.z;
    const mx = (b.x + px) / 2, mz = (b.z + pz) / 2;
    const span = Math.max(Math.hypot(px - b.x, pz - b.z), 40);
    const asp = VW / VH;
    // round 13.1: a narrower lens from higher up (FOV 52 -> 40, height x tan 26 / tan 20), so trees and slopes lean less and the
    // picture reads more like a plan
    const V = G.view, H = (span * (asp < 1 ? 1.35 : 1.15) + 45) * V.zoom * FEEL.map.hK;
    const ux = (px - b.x) / span, uz = (pz - b.z) / span;
    const cx = mx + ux * span * 0.04 + V.px, cz = mz + uz * span * 0.04 + V.pz;
    cam.tPos.set(cx - ux * span * 0.12 * V.zoom, h.height(mx, mz) + H, cz - uz * span * 0.12 * V.zoom);
    cam.tLook.set(cx, h.height(mx, mz), cz);
    cam.tFov = FEEL.map.fov;
  }
  // Beta 1 gate: the ball's place in a view from pos looking at look: its bearing (h) and elevation (v) off the view's centre line,
  // rad, and the look distance L. With clampIn, a ball outside the view counts as just inside its edge (90% of the half angles)
  function ballOff(pos, look, fov, clampIn) {
    const b = G.ball, by = b.y + visOff(b.x, b.z, 0), lx = look.x - pos.x, ly = look.y - pos.y, lz = look.z - pos.z;
    const bx = b.x - pos.x, byv = by - pos.y, bz = b.z - pos.z;
    let h = Math.atan2(bx, bz) - Math.atan2(lx, lz); h = Math.atan2(Math.sin(h), Math.cos(h));
    let v = Math.atan2(byv, Math.hypot(bx, bz)) - Math.atan2(ly, Math.hypot(lx, lz));
    if (clampIn) {
      const tv = Math.tan(fov * D2R / 2), mv = Math.atan(tv) * 0.9, mh = Math.atan(tv * VW / VH) * 0.9;
      h = clamp(h, -mh, mh); v = clamp(v, -mv, mv);
    }
    return { h, v, L: Math.max(1, Math.hypot(lx, ly, lz)) };
  }
  function addressCam() {
    const b = G.ball;
    let key;
    if (G.map) { mapTarget(); key = 'map'; G.camOrbit = null; G.backMove = null; } else key = addrTarget();
    cam.k = 5;
    if (key !== G.camKey) { G.camKey = key; G.camLock = false; }
    const O = G.camOrbit, M = G.backMove;
    if (M) {
      // round 20: the move back to the address, timed and eased (smootherstep, plus the camera's speed at the start fading out so it
      // doesn't stop dead first); round the ball at a blended radius when the aim turned far (camOrbit)
      if (!M.pos) {
        M.pos = cam.pos.clone(); M.look = cam.look.clone(); M.fov = cam.fov; M.v = cam.vel.clone(); M.lv = cam.lvel.clone();
        if (O) { const by0 = b.y + visOff(b.x, b.z, 0); O.a0 = Math.atan2(cam.pos.x - b.x, cam.pos.z - b.z); O.r0 = Math.hypot(cam.pos.x - b.x, cam.pos.z - b.z); O.y0 = cam.pos.y - by0; }
        M.off = ballOff(M.pos, M.look, M.fov, true);   // Beta 1 gate: where the ball sat in the view the move starts from
      }
      M.t += G.lastDt || 0;
      const u = clamp(M.t / M.T, 0, 1), e = u * u * u * (u * (u * 6 - 15) + 10), hv = u * (1 - u) * (1 - u) * (1 - u) * M.T;   // smootherstep: no jolt at either end; hv: the start speed, gone by the end
      const o1 = M.off ? ballOff(cam.tPos, cam.tLook, cam.tFov, false) : null;   // where the address view puts the ball (before tPos moves)
      if (O) {
        const by = b.y + visOff(b.x, b.z, 0), tx = cam.tPos.x - b.x, tz = cam.tPos.z - b.z, aT = Math.atan2(tx, tz), rT = Math.hypot(tx, tz), yT = cam.tPos.y - by;
        let da = aT - O.a0; da = Math.atan2(Math.sin(da), Math.cos(da));
        const an = O.a0 + da * e, r = lerp(O.r0, rT, e);
        cam.tPos.set(b.x + Math.sin(an) * r, by + lerp(O.y0, yT, e), b.z + Math.cos(an) * r);
      } else cam.tPos.lerpVectors(M.pos, cam.tPos, e);
      cam.tPos.addScaledVector(M.v, hv);
      if (M.off) {
        // Beta 1 gate (FAILS item 2): the look point was blended straight from the old view's to the address's, so while the camera
        // swung round the ball (a short shot past the pin, a turn of the aim) it looked along a bearing that didn't hold the ball: the
        // ball and club slid off the edge mid-move. Now the view is aimed from wherever the camera is so that the ball sits at a
        // blend of where it sat in the view the move started from and where the address puts it, so it stays in the frame
        const L = lerp(M.off.L, o1.L, e);
        const bx = b.x - cam.tPos.x, bz = b.z - cam.tPos.z, byv = b.y + visOff(b.x, b.z, 0) - cam.tPos.y;
        const yaw = Math.atan2(bx, bz) - lerp(M.off.h, o1.h, e), pit = Math.atan2(byv, Math.hypot(bx, bz)) - lerp(M.off.v, o1.v, e);
        cam.tLook.set(cam.tPos.x + Math.sin(yaw) * Math.cos(pit) * L, cam.tPos.y + Math.sin(pit) * L, cam.tPos.z + Math.cos(yaw) * Math.cos(pit) * L);
      } else cam.tLook.lerpVectors(M.look, cam.tLook, e).addScaledVector(M.lv, hv);
      cam.tFov = lerp(M.fov, cam.tFov, e);
      if (u >= 1) { G.backMove = null; G.camOrbit = null; camHardSet(); G.camLock = true; G.camGlide = null; return; }
      G.camGlide = 'on'; G.camLock = false; return;
    }
    if (O) {
      // swing round the ball at a constant height-blended radius instead of cutting through it
      const by = b.y + visOff(b.x, b.z, 0);
      O.t += G.lastDt || 0; const e = E.smoothstep(0, 1, O.t / FEEL.cam.orbitT);
      const tx = cam.tPos.x - b.x, tz = cam.tPos.z - b.z, aT = Math.atan2(tx, tz), rT = Math.hypot(tx, tz), yT = cam.tPos.y - by;
      let da = aT - O.a0; da = Math.atan2(Math.sin(da), Math.cos(da));
      const an = O.a0 + da * e, r = lerp(O.r0, rT, e);
      cam.tPos.set(b.x + Math.sin(an) * r, by + lerp(O.y0, yT, e), b.z + Math.cos(an) * r);
      if (O.t >= FEEL.cam.orbitT) G.camOrbit = null;
      G.camLock = false; return;
    }
    // round 6: once the camera has arrived it is held exactly on its target (no position spring), so while the aim is dragged
    // it turns round the ball with its yaw spring alone and the ball can't drift
    if (!G.camLock && cam.pos.distanceTo(cam.tPos) < 0.01 && cam.look.distanceTo(cam.tLook) < 0.05 && Math.abs(cam.fov - cam.tFov) < 0.05) G.camLock = true;
    if (G.camLock) { cam.pos.copy(cam.tPos); cam.look.copy(cam.tLook); cam.vel.set(0, 0, 0); cam.lvel.set(0, 0, 0); cam.fov = cam.tFov; cam.fovV = 0; }
  }
  // the address view's horizon, as a share of the height from the top (the look button sits on it)
  function addrHorizonY() {
    let pitch, fov;
    if (isPutter()) { const pc = puttCam(distToPin(), G.puttK || 1); pitch = Math.atan2(pc.up + pc.down, pc.back + pc.la); fov = ADDR.fov0; }
    else { const A = addrFor(G.club), b = G.ball; addrLift(A, b.x, b.y + visOff(b.x, b.z, 0), b.z, addrYaw()); pitch = Math.atan2(A.up + A.down, A.back + ADDR.ahead); fov = A.fov; }
    return 0.5 - Math.tan(pitch) / (2 * Math.tan(fov * D2R / 2));
  }

  // ---- look mode (round 6). The look button flies the camera (inT s, smoothstep) along the aim line to above the selected
  // club's full-power landing spot, looking down the line at it; putts: the whole green from above and behind. One finger
  // pans, two pinch to zoom; the aim and club never change and no swing can start. Tapping it again flies back (outT s)
  const _lf = { pos: new V3(), look: new V3(), fov: 52 };
  function camSnap() { return { pos: cam.pos.clone(), look: cam.look.clone(), fov: cam.fov }; }
  // the selected club's full-power landing spot: the preview point (before it is ready: the full carry straight down the aim)
  function lookSpot() {
    if (G.preview) return G.preview;
    const c = E.CLUBS[G.club], d = effCarry(c), b = G.ball; return { x: b.x + Math.sin(G.aim) * d, z: b.z + Math.cos(G.aim) * d, carry: d };
  }
  function lookTarget() {
    const L = FEEL.look, h = G.hole, Lk = G.look, dx = Math.sin(G.aim), dz = Math.cos(G.aim), z = Lk.zoom;
    if (isPutter()) {
      const R = Math.max(h.grx, h.grz) + h.fringeW, cx = h.green.x + Lk.px, cz = h.green.z + Lk.pz, cy = h.height(h.green.x, h.green.z);
      _lf.pos.set(cx - dx * R * L.puttBack * z, cy + R * L.puttUp * z, cz - dz * R * L.puttBack * z);
      _lf.look.set(cx, cy, cz);
    } else {
      const P = lookSpot(), sx = P.x + Lk.px, sz = P.z + Lk.pz, sy = h.height(sx, sz);
      _lf.pos.set(sx - dx * L.back * z, sy + L.up * z, sz - dz * L.back * z);
      _lf.look.set(sx + dx * L.ahead, sy, sz + dz * L.ahead);
    }
    _lf.fov = L.fov;
    return _lf;
  }
  function lookCam(dt) {
    const Lk = G.look, L = FEEL.look, F = Lk.from;
    Lk.t += dt;
    let e;
    if (Lk.phase === 'out') {
      const key = addrTarget(); e = E.smoothstep(0, 1, Lk.t / L.outT);
      cam.pos.copy(F.pos).lerp(cam.tPos, e); cam.look.copy(F.look).lerp(cam.tLook, e); cam.fov = lerp(F.fov, cam.tFov, e);
      if (Lk.t >= L.outT) { G.lookLast = { inS: Lk.inS, outS: Lk.t }; G.look = null; G.camKey = key; G.camLock = true; updateHUD(true); }
    } else {
      const T = lookTarget(); e = Lk.phase === 'in' ? E.smoothstep(0, 1, Lk.t / L.inT) : 1;
      cam.pos.copy(F.pos).lerp(T.pos, e); cam.look.copy(F.look).lerp(T.look, e); cam.fov = lerp(F.fov, T.fov, e);
      if (Lk.phase === 'in' && Lk.t >= L.inT) { Lk.phase = 'on'; Lk.inS = Lk.t; }
    }
    // the camera follows the fly exactly (no spring)
    cam.tPos.copy(cam.pos); cam.tLook.copy(cam.look); cam.tFov = cam.fov;
    cam.vel.set(0, 0, 0); cam.lvel.set(0, 0, 0); cam.fovV = 0; cam.k = 5;
  }
  function toggleLook() {
    if (G.mode !== 'aim' || G.map || G.paused) return;
    if (!G.look) {
      G.press = null; G.aimDrag = null; G.aimCoast = null; G.beamT = 99; G.vptr = null; G.pinch = null; G.camOrbit = null; G.backMove = null; G.camGlide = null;
      G.look = { phase: 'in', t: 0, px: 0, pz: 0, zoom: 1, from: camSnap(), inS: null };
      hideTransients();
    } else if (G.look.phase !== 'out') { G.look.phase = 'out'; G.look.t = 0; G.look.from = camSnap(); G.vptr = null; G.pinch = null; }
    else return;
    Snd.play('tick'); updateHUD(true);
  }
  function flightCam() {
    const b = G.ball, s = G.shot, bd = G.bd;
    if (s.putt) {
      const dx = Math.sin(G.aim), dz = Math.cos(G.aim);
      // the putting camera stays where it was at address (round 4: same height, so the stroke doesn't move it)
      const pc = puttCam(Math.hypot(G.hole.pin.x - s.sx, G.hole.pin.z - s.sz), G.puttK || 1);   // Beta 1 gate: as far back as at address
      // round 5: from the drawn surface, looking at the drawn ball
      cam.tPos.set(s.sx - dx * pc.back, hVis(s.sx, s.sz) + E.BALL_R + pc.up, s.sz - dz * pc.back);
      cam.tLook.set(bd.x, bd.y + (G.ballVis || 0), bd.z); cam.k = 3; return;
    }
    // round 16.2: the line from the start to the ball, leaning on the aim while the ball is near (it switched at 5 m before: a jolt)
    let dx = bd.x - s.sx + Math.sin(s.aim) * 4, dz = bd.z - s.sz + Math.cos(s.aim) * 4; { const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; }
    G.flightDir = G.flightDir || { x: 0, z: 1 }; G.flightDir.x = dx; G.flightDir.z = dz;
    const gh = G.hole.height(bd.x, bd.z);
    const settled = b.state === 'rest' || G.mode === 'settle';
    const back = settled ? 9 : 15, up = settled ? 4 : 5;
    cam.tPos.set(bd.x - dx * back, Math.max(bd.y, gh) + up, bd.z - dz * back);
    cam.tLook.set(bd.x + dx * 8, bd.y - 1, bd.z + dz * 8);
    cam.k = 3.2;
  }
  // round 8: after contact the camera's target eases from the address view to the flight view instead of jumping there: the
  // position and look point (putts: the look point only jumped, from far down the line to the ball) and the field of view
  function easeCam() {
    const F = G.camFrom; if (!F) return;
    const C = FEEL.contact, putt = G.shot && G.shot.putt; F.t += G.lastDt || 0;
    if (!putt && C.follow) {
      // round 16.2: one continuous move from the address view onto the ball (FEEL.contact.follow)
      const Fo = C.follow, sh = G.shot, bd = G.bd, d = G.flightDir, dt = G.lastDt || 0;
      // the follow spring trails a moving target by 2 v / omega once it's settled, so the move ends where the spring would be, not on
      // its target: handed over there at the target's speed, it carries straight on (ending on the target, it slowed to a third first)
      const om = cam.k * FEEL.cam.kToOmega;
      if (!F.pT) { F.pT = cam.tPos.clone(); F.pL = cam.tLook.clone(); F.vT = new THREE.Vector3(); F.vL = new THREE.Vector3(); }
      else if (dt > 0) {
        const kk = 1 - Math.exp(-dt / 0.08);
        F.vT.lerp(_v.subVectors(cam.tPos, F.pT).multiplyScalar(1 / dt), kk); F.vL.lerp(_v.subVectors(cam.tLook, F.pL).multiplyScalar(1 / dt), kk);
        F.pT.copy(cam.tPos); F.pL.copy(cam.tLook);
      }
      cam.tPos.addScaledVector(F.vT, -2 / om); cam.tLook.addScaledVector(F.vL, -2 / om);
      if (F.t < Fo.hold) { cam.tPos.copy(F.pos); cam.tLook.copy(F.look); cam.tFov = F.fov; G.camGlide = 'on'; return; }
      const e = E.smoothstep(Fo.hold, Fo.hold + Fo.ramp, F.t), eL = E.smoothstep(Math.max(Fo.look[0], Fo.hold), Fo.look[1], F.t), eF = E.smoothstep(Math.max(Fo.fov[0], Fo.hold), Fo.fov[1], F.t);   // round 19: from the hold's end (the look stepped 2.7% of its turn on the first frame after the hold)
      if (e >= 1 && eL >= 1 && eF >= 1) { G.camFrom = null; G.camGlide = null; return; }   // the spring steps on from last frame's speed (cam.vel)
      // how far behind the ball, along its line: the address spot's distance (so at e = 0 the camera stays put) blended to the flight
      // camera's; the address spot's sideways offset from that line fades out with it
      const bF = (bd.x - cam.tPos.x) * d.x + (bd.z - cam.tPos.z) * d.z;
      const aAlong = (bd.x - F.pos.x) * d.x + (bd.z - F.pos.z) * d.z, aSide = (F.pos.x - bd.x) * d.z - (F.pos.z - bd.z) * d.x;
      const B = lerp(aAlong, bF, e), side = aSide * (1 - e);
      cam.tPos.set(bd.x - d.x * B + d.z * side, lerp(F.pos.y, cam.tPos.y, e), bd.z - d.z * B - d.x * side);
      cam.tLook.lerpVectors(F.look, cam.tLook, eL); cam.tFov = lerp(F.fov, cam.tFov, eF);
      G.camGlide = 'on'; return;
    }
    if (!putt && C.cut) {
      // round 16: hold the address view exactly, then cut to the flight view, moving with the ball from its first frame
      if (F.t < C.camHold) { cam.tPos.copy(F.pos); cam.tLook.copy(F.look); cam.tFov = F.fov; return; }
      if (C.glide > 0) {
        // round 16.1: glide from the held view onto the flight view
        const e = E.smoothstep(C.camHold, C.camHold + C.glide, F.t);
        if (e >= 1) { G.camFrom = null; G.camGlide = 'end'; return; }
        cam.tPos.lerpVectors(F.pos, cam.tPos, e); cam.tLook.lerpVectors(F.look, cam.tLook, e); cam.tFov = lerp(F.fov, cam.tFov, e); G.camGlide = 'on'; return;
      }
      G.camFrom = null; G.camCut = true; return;
    }
    const e = putt ? E.smoothstep(0, C.puttEase, F.t) : E.smoothstep(C.camHold, C.camHold + C.camEase, F.t);
    if (e >= 1) { G.camFrom = null; return; }
    cam.tPos.lerpVectors(F.pos, cam.tPos, e); cam.tLook.lerpVectors(F.look, cam.tLook, e); cam.tFov = lerp(F.fov, cam.tFov, e);
  }
  // critically damped spring, solved exactly for a target held over dt: x = T + (d + (v + w d) t) e^-wt. The velocity carries
  // across target changes, so every camera move eases in and out; it is stable at any frame time
  function springAxis(x, v, T, w, dt) {
    const d = x - T, c = v + w * d, e = Math.exp(-w * dt);
    return [T + (d + c * dt) * e, (v - w * c * dt) * e];
  }
  function springV3(p, vel, T, w, dt) {
    let r = springAxis(p.x, vel.x, T.x, w, dt); p.x = r[0]; vel.x = r[1];
    r = springAxis(p.y, vel.y, T.y, w, dt); p.y = r[0]; vel.y = r[1];
    r = springAxis(p.z, vel.z, T.z, w, dt); p.z = r[0]; vel.z = r[1];
  }
  // round 5: while a full shot is in the air the camera tilts up just enough that the ball never climbs behind the HUD cards
  // (the follow spring lags a fast climb), and eases back once it isn't needed. A rotation about the camera's own x axis moves
  // every point's vertical view angle by the same amount, so the needed tilt is exact
  const _ft = new THREE.Vector3(); let hudTopKey = '', hudTopY = 0;
  function hudTopBottom() {
    const key = VW + 'x' + VH + ($('hudTop').hidden ? 'h' : 'v') + ($('hudStats').hidden ? 'h' : 'v');   // round 6: or the flight strip
    if (key !== hudTopKey) { hudTopKey = key; hudTopY = 0; document.querySelectorAll('#hudTop .card, #hudStats .card').forEach((e) => { const r = e.getBoundingClientRect(); if (r.height > 0) hudTopY = Math.max(hudTopY, r.bottom); }); }
    return hudTopY;
  }
  function flightTilt(dt) {
    if (G.paused) { if ((G.camTilt || 0) > 1e-5) camera.rotateX(G.camTilt); return; }
    let need = 0;
    const FoT = FEEL.contact.follow, holding = G.camFrom && (FoT ? G.camFrom.t < FoT.hold : FEEL.contact.cut);
    if (G.mode === 'flight' && G.shot && !G.shot.putt && !holding) {   // round 16: not while the camera holds still (16.1: or glides; 16.2: only the hold)
      camera.updateMatrixWorld(); _ft.set(G.bd.x, G.bd.y + (G.ballVis || 0), G.bd.z).project(camera);
      // round 6: room for the distance label that rides above the ball, too
      const top = 1 - 2 * (hudTopBottom() + FEEL.cam.flightTopPad + FEEL.label.gap + FEEL.label.h) / VH, t = Math.tan(camera.fov * D2R / 2);
      if (_ft.z < 1) { const x = Math.atan(_ft.y * t) - Math.atan(top * t), m = FEEL.cam.tiltSoft || 0; need = x >= m ? x : x > -m ? (x + m) * (x + m) / (4 * m) : 0; }
    }
    const cur = G.camTilt || 0;
    // round 16.1: after the hold and glide the tilt eases up at most tiltRise rad/s instead of jumping (it was always small before)
    G.camTilt = need >= cur ? (G.shot && !G.shot.putt && FEEL.contact.cut ? Math.min(need, cur + dt * FEEL.cam.tiltRise) : need) : need + (cur - need) * Math.exp(-dt * FEEL.cam.tiltEase);
    if (G.camTilt > 1e-5) camera.rotateX(G.camTilt);
  }
  function camHardSet() { cam.pos.copy(cam.tPos); cam.look.copy(cam.tLook); cam.vel.set(0, 0, 0); cam.lvel.set(0, 0, 0); cam.fov = cam.tFov; cam.fovV = 0; }
  function applyLens() {
    const f = cam.fov * (1 - FEEL.power9.loadFov * (G.load || 0)) + (G.kick || 0);   // round 9: the lens leans in with the pull and opens at contact
    if (Math.abs(camera.fov - f) > 1e-6) { camera.fov = f; camera.updateProjectionMatrix(); }
  }
  function stepPower9(dt) {
    const P = FEEL.power9, full = !isPutter(), s = G.swing, to = full && (G.mode === 'swing' && s || G.mode === 'impact') ? Math.min(1, s ? s.pull : CV.a / CV.spec.aTop) : 0;
    G.load = (G.load || 0) + (to - (G.load || 0)) * (1 - Math.exp(-dt / P.loadTau)); if (G.load < 1e-4) G.load = 0;
    G.kick = (G.kick || 0) * Math.exp(-dt / P.kickTau); if (G.kick < 1e-3) G.kick = 0;
    if (G.mode === 'swing' && s && full) { if (s.pull >= 1 && !s.tick9) { s.tick9 = true; Snd.play('tick'); } else if (s.pull < 0.97) s.tick9 = false; }
  }
  function updateCamera(dt) {
    if (CUT.on) return;   // career round: a cutscene sets the camera itself
    if (G.freeCam) { camera.position.copy(G.freeCam.pos); camera.lookAt(G.freeCam.look); return; }
    const w = cam.k * FEEL.cam.kToOmega;
    if (G.camCut) {
      // round 16: the cut after contact: straight onto the flight view, already moving at the ball's speed
      G.camCut = false; camHardSet(); G.camTilt = 0;
      const b = G.ball; if (b && b.state === 'air') { cam.vel.set(b.vx, 0, b.vz); cam.lvel.set(b.vx, b.vy, b.vz); }
    }
    if (G.camGlide && dt > 0) {
      // round 16.1: the glide is drawn exactly; the spring takes over afterwards from the glide's own speed
      cam.vel.subVectors(cam.tPos, cam.pos).multiplyScalar(1 / dt); cam.lvel.subVectors(cam.tLook, cam.look).multiplyScalar(1 / dt);
      cam.pos.copy(cam.tPos); cam.look.copy(cam.tLook); cam.fov = cam.tFov; cam.fovV = 0;
      if (G.camGlide === 'end') G.camGlide = null; else G.camGlide = G.camFrom ? G.camGlide : null;
    } else { springV3(cam.pos, cam.vel, cam.tPos, w, dt); springV3(cam.look, cam.lvel, cam.tLook, w, dt); }
    if (G.hole) {
      const gh = G.hole.height(cam.pos.x, cam.pos.z) + 0.35;
      if (cam.pos.y < gh) { cam.pos.y = gh; if (cam.vel.y < 0) cam.vel.y = 0; }
    }
    camera.position.copy(cam.pos);
    camera.lookAt(cam.look);
    flightTilt(dt);
    // fov eases with the same spring
    const r = springAxis(cam.fov, cam.fovV, cam.tFov, w, dt); cam.fov = r[0]; cam.fovV = r[1];
    applyLens();
  }

