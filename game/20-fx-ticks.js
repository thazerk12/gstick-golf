  /* =================== FX canvas (swing meter) =================== */
  // pin marker: a small flag glyph at a constant pixel size above the pin, when the camera is far from it
  function drawPinMarker() {
    G.pinMarker = 0;
    if (!G.round || G.mode === 'menu' || G.mode === 'holed' || G.mode === 'card' || !world.flag) return;
    const P = FEEL.pinMarker, pin = G.hole.pin, d = camera.position.distanceTo(_v.set(pin.x, pin.y, pin.z));
    const a = E.smoothstep(P.near, P.far, d); if (a <= 0.001) return;
    _v.set(pin.x, pin.y + 2.3, pin.z).project(camera);
    if (_v.z >= 1 || Math.abs(_v.x) > 1 || Math.abs(_v.y) > 1) return;
    const x = (_v.x * 0.5 + 0.5) * VW, y = (0.5 - _v.y * 0.5) * VH - 3, h = P.h, k = h / 18;
    G.pinMarker = a;
    fx.save(); fx.globalAlpha = a; fx.lineJoin = 'round'; fx.lineCap = 'round';
    const glyph = () => { fx.beginPath(); fx.moveTo(x, y); fx.lineTo(x, y - h); fx.lineTo(x + 10 * k, y - h + 3.5 * k); fx.lineTo(x, y - h + 7 * k); };
    fx.strokeStyle = css(PALETTE.cream); fx.lineWidth = 4.5 * k; glyph(); fx.stroke();                     // thin cream outline
    // round 33: on a real course the glyph's cloth is the course's own flag colours (world.flagCol, 08), edged in its lettering colour
    const FC = world.flagCol;
    fx.fillStyle = FC ? FC.bg : css(PALETTE.yellow); fx.beginPath(); fx.moveTo(x, y - h); fx.lineTo(x + 10 * k, y - h + 3.5 * k); fx.lineTo(x, y - h + 7 * k); fx.closePath(); fx.fill();
    if (FC && FC.bg2) { fx.fillStyle = FC.bg2; fx.beginPath(); fx.moveTo(x + 5 * k, y - h + 1.75 * k); fx.lineTo(x + 10 * k, y - h + 3.5 * k); fx.lineTo(x + 5 * k, y - h + 5.25 * k); fx.closePath(); fx.fill(); }
    if (FC) { fx.strokeStyle = FC.ink; fx.lineWidth = 1.2 * k; fx.beginPath(); fx.moveTo(x, y - h); fx.lineTo(x + 10 * k, y - h + 3.5 * k); fx.lineTo(x, y - h + 7 * k); fx.stroke(); }
    fx.strokeStyle = css(PALETTE.green); fx.lineWidth = 2 * k; fx.beginPath(); fx.moveTo(x, y); fx.lineTo(x, y - h); fx.stroke();
    fx.restore();
  }
  // round 13.1: the hole map's overlay: the ball as a marker you can always find, the aim with the full-power landing spot (club and
  // carry), and from there to the pin with what is left. Putts: a line to the cup with the distance. Drawn on the FX canvas
  const _mp = new THREE.Vector3();
  function mapPt(x, y, z) { _mp.set(x, y, z).project(camera); return _mp.z < 1 ? [(_mp.x * 0.5 + 0.5) * VW, (0.5 - _mp.y * 0.5) * VH] : null; }
  function mapLabel(x, y, text, bg, fg) {
    fx.font = '700 12px Archivo, system-ui, sans-serif'; const w = fx.measureText(text).width + 12, hh = 20;
    const X = clamp(x - w / 2, 4, VW - w - 4), Y = clamp(y - hh / 2, 4, VH - hh - 4);
    fx.fillStyle = bg; fx.beginPath(); fx.moveTo(X + 6, Y); fx.arcTo(X + w, Y, X + w, Y + hh, 6); fx.arcTo(X + w, Y + hh, X, Y + hh, 6); fx.arcTo(X, Y + hh, X, Y, 6); fx.arcTo(X, Y, X + w, Y, 6); fx.closePath(); fx.fill();
    fx.fillStyle = fg; fx.textAlign = 'center'; fx.textBaseline = 'middle'; fx.fillText(text, X + w / 2, Y + hh / 2 + 0.5);
  }
  function drawMapOverlay() {
    const h = G.hole, b = G.ball, M = FEEL.map, PL = PALETTE, cream = css(PL.cream), green = css(PL.green), yellow = css(PL.yellow);
    camera.updateMatrixWorld();
    const by = h.height(b.x, b.z) + 0.05, B = mapPt(b.x, by, b.z), pin = h.pin, Pn = mapPt(pin.x, pin.y, pin.z);
    if (!B) return;
    const club = E.CLUBS[G.club], pv = !club.putter && G.preview;
    const dash = (A, C, w, col, a, seg) => { fx.save(); fx.globalAlpha = a; fx.strokeStyle = 'rgba(20,40,25,0.55)'; fx.lineWidth = w + 2.5; fx.setLineDash(seg); fx.beginPath(); fx.moveTo(A[0], A[1]); fx.lineTo(C[0], C[1]); fx.stroke(); fx.strokeStyle = col; fx.lineWidth = w; fx.stroke(); fx.restore(); };
    fx.save(); fx.lineCap = 'round';
    if (pv) {
      const L = mapPt(pv.x, h.height(pv.x, pv.z) + 0.05, pv.z);
      if (L) {
        dash(B, L, 2.5, cream, 0.95, [8, 6]);
        if (Pn) { const left = Math.hypot(pin.x - pv.x, pin.z - pv.z); if (left > 8) { dash(L, Pn, 1.8, cream, 0.6, [4, 6]); mapLabel((L[0] + Pn[0]) / 2, (L[1] + Pn[1]) / 2, fmtD(left), 'rgba(31,58,42,0.82)', cream); } }
        if (L[0] > -M.ring && L[0] < VW + M.ring && L[1] > -M.ring && L[1] < VH + M.ring) {   // panned or zoomed off the screen: just the line
          fx.strokeStyle = 'rgba(20,40,25,0.6)'; fx.lineWidth = 5; fx.beginPath(); fx.arc(L[0], L[1], M.ring, 0, 6.2832); fx.stroke();
          fx.strokeStyle = yellow; fx.lineWidth = 2.5; fx.stroke();
          mapLabel(L[0], L[1] - M.ring - 14, (CLUB_SHORT[club.id] || club.id) + ' · ' + fmtD(pv.carry), cream, green);
        }
      }
    } else if (Pn) {
      dash(B, Pn, 2.2, cream, 0.9, [6, 6]);
      mapLabel((B[0] + Pn[0]) / 2, (B[1] + Pn[1]) / 2, (club.putter ? fmtFt : fmtD)(distToPin()), 'rgba(31,58,42,0.82)', cream);
    }
    // the ball
    fx.fillStyle = 'rgba(20,40,25,0.55)'; fx.beginPath(); fx.arc(B[0], B[1], M.ball + 2.5, 0, 6.2832); fx.fill();
    fx.fillStyle = cream; fx.beginPath(); fx.arc(B[0], B[1], M.ball, 0, 6.2832); fx.fill();
    fx.fillStyle = green; fx.beginPath(); fx.arc(B[0], B[1], M.ball * 0.38, 0, 6.2832); fx.fill();
    fx.restore();
  }
  // the drawn ball's screen point (CSS px)
  const _bs = new THREE.Vector3();
  function ballScreen() { camera.updateMatrixWorld(); _bs.copy(ballMesh.position).project(camera); return [(_bs.x * 0.5 + 0.5) * VW, (0.5 - _bs.y * 0.5) * VH]; }
  // direction fan over the ball (round 5): the STRAIGHT window as a faint annular sector opening up the screen, a brighter
  // band for the PURE window and a thin centre line. Full swings only; fades in from the press, out from contact
  function drawFan(dt, L) {
    const P = FEEL.path, on = !isPutter() && (G.mode === 'swing' || G.mode === 'impact');
    G.fanA = on ? Math.min(1, (G.fanA || 0) + dt / P.fanIn) : Math.max(0, (G.fanA || 0) - dt / P.fanOut);
    if (G.fanA <= 0.001) return;
    const [cx, cy] = ballScreen(), r0 = P.fanR0 * L, r1 = P.fanR1 * L;
    // round 10: the guide leans along your own pull line, the line a straight flick follows back
    // round 16.1: unless FEEL.path.fanLean, the guide points straight at the target; your pull line and learned flick line are
    // taken care of in the scoring (Taylor: the lean along his down-right pull read as aiming left on every swing)
    if (G.swing) { const t = P.fanLean ? Math.atan(backTan(G.swing)) : 0; G.fanT = (G.fanT || 0) + (t - (G.fanT || 0)) * (1 - Math.exp(-dt / 0.08)); }
    const up = -Math.PI / 2 + (G.fanT || 0);
    const th = Math.atan(P.dead + 0.12 * P.span), tp = Math.atan(P.pure), a = G.fanA, PL = PALETTE;
    const sector = (t0, t1) => { fx.beginPath(); fx.arc(cx, cy, r1, up + t0, up + t1); fx.arc(cx, cy, r0, up + t1, up + t0, true); fx.closePath(); fx.fill(); };
    fx.save();
    fx.fillStyle = rgba(PL.cream, P.fanA * a); sector(-th, -tp); sector(tp, th);
    fx.fillStyle = rgba(PL.cream, P.fanPureA * a); sector(-tp, tp);
    fx.strokeStyle = rgba(PL.cream, P.fanLineA * a); fx.lineWidth = P.fanLineW;
    fx.beginPath(); fx.moveTo(cx + Math.cos(up) * r0, cy + Math.sin(up) * r0); fx.lineTo(cx + Math.cos(up) * r1, cy + Math.sin(up) * r1); fx.stroke();
    fx.restore();
  }
  // the address chevron's point (CSS px): under the ball, raised (round 7: above the ball if it has to) so a fitK x swingLen pull
  // from it ends fitPad px above the bottom edge and the bottom safe-area inset
  function chevronAt() {
    const H = FEEL.hint, bs = ballScreen(), L = swingLen();
    return [bs[0], Math.max(H.chev + 12, Math.min(bs[1] + H.below * VH, VH - safeBottom() - H.fitPad - H.fitK * L))];
  }
  // ---- round 22: target ticks (Taylor, Dec 27, on round 19's FINDINGS B1 and C1: "I guess 3 would be okay"). While the pull
  // readout shows, a small mark on the pull path at the pull that stops the ball at the pin, flanking the thumb (two short dashes
  // either side of the finger, at the start line's height plus that pull x swingLen):
  //   putts (C1): the pull whose roll card equals the "plays" readout (puttPull(plays); the readout has no past-the-hole allowance);
  //   chips and pitches (B1): pin within TICK.chipMaxD, and a PW or wedge, or an iron or hybrid whose needed pull is under
  //   TICK.chipPull (a bump and run); never the driver or a wood.
  //   The pull is found with the game's own ball: struck straight, OK tempo, from this lie and spot (E.shotParams as takeShot uses
  //   it), along the line to the pin, flown and rolled to rest on this hole (wind in, the cup moved away), bisected on the pull until
  //   it stops level with the pin (TICK.iters halvings, 0.2% of the pull). No tick when a full swing stops short (out of reach, or a
  //   tree on the line). TICK.perFrame sims a frame at address and while pulling (1-2 ms each), so nothing hitches; it is ready
  //   about 10 frames after address.
  // Within TICK.near (5%) of the target pull the mark turns yellow and the card's number green. Drawing only: no swing, shot or
  // physics change, and no gate on the Landing guide (it shows whenever the pull readout does)
  const TICK = { chipMaxD: 60, chipPull: 0.75, fMin: 0.02, iters: 9, perFrame: 1, near: 0.05, gap: 17, w: 15, lw: 2.5, a: 0.9, ballPad: 4, good: '#2E7D32' };
  const TK = { key: null, hole: null, job: null, chip: null, last: null, card: '' };
  // the chip job for this ball spot, club and lie (null when no chip tick can apply here)
  function tickChipKey() {
    const h = G.hole, b = G.ball; if (!h || !b || isPutter() || b.state !== 'rest' || !h.pin) return null;
    if (Math.hypot(h.pin.x - b.x, h.pin.z - b.z) > TICK.chipMaxD) return null;
    const c = E.CLUBS[G.club]; if (!c || c.empty || c.id === 'DR' || /^\dW$/.test(c.id)) return null;   // no chips with the driver or a wood
    return G.holeIdx + '|' + b.x + '|' + b.z + '|' + G.club + '|' + G.lie + '|' + c.speed + '|' + c.fullCarry;
  }
  // where the ball stops along the line to the pin (m from the ball) for a pull f
  function tickChipStop(J, f) {
    const club = E.CLUBS[G.club], sp = E.shotParams(club, pullPower(f), 0, J.lie, null), b = J.ball, ev = J.ev;
    b.x = J.x; b.y = J.y; b.z = J.z; b.tIgn = null; b.launch(sp.speed, sp.launch, J.a + (sp.aimOff || 0), sp.spin, sp.side || 0); b.path = null;
    let n = 0;
    for (; n < 6000 && b.state === 'air' && !b.landed; n++) { ev.length = 0; b.step(J.sim, E.DT, ev); }
    for (; n < 40000 && (b.state === 'air' || b.state === 'roll'); n++) { ev.length = 0; b.step(J.sim, E.DT, ev); }
    return (b.x - J.x) * J.ux + (b.z - J.z) * J.uz;
  }
  // a few steps of the chip job (steps = Infinity finishes it); TK.chip = { f, d, stop } once found, else null
  function tickChipStep(steps) {
    const key = tickChipKey();
    if (key !== TK.key || G.hole !== TK.hole) {
      TK.key = key; TK.hole = G.hole; TK.chip = null; TK.job = null;
      if (key) {
        const h = G.hole, b = G.ball, sim = Object.create(h), d = Math.hypot(h.pin.x - b.x, h.pin.z - b.z) || 1e-3;
        sim.pin = { x: 1e9, z: 1e9, y: 0 };   // the cup and flagstick moved away: we want where it stops, not whether it drops
        TK.job = { sim, x: b.x, y: b.y, z: b.z, d, ux: (h.pin.x - b.x) / d, uz: (h.pin.z - b.z) / d, a: Math.atan2(h.pin.x - b.x, h.pin.z - b.z), lie: G.lie, ball: new E.Ball(), ev: [], lo: TICK.fMin, hi: 1, it: -1, stop: 0 };
      }
    }
    const J = TK.job;
    for (let k = 0; J && k < steps && J.it < TICK.iters; k++) {
      if (J.it < 0) { if (tickChipStop(J, 1) < J.d) { TK.job = null; return; } J.it = 0; continue; }   // a full swing doesn't get there
      const m = (J.lo + J.hi) / 2, st = tickChipStop(J, m);
      if (st < J.d) J.lo = m; else J.hi = m;
      J.stop = st; J.it++;
    }
    if (J && J.it >= TICK.iters) { TK.last = J; const f = (J.lo + J.hi) / 2; TK.chip = (G.club >= 8 || f < TICK.chipPull) ? { f, d: J.d, stop: J.stop } : null; TK.job = null; }
  }
  // the target pull now: { kind: 'putt' | 'chip', f (share of swingLen), d (m to the pin), plays (putts) } or null
  function tickTarget() {
    if (!G.hole || !G.ball) return null;
    if (isPutter()) {
      if (FEEL.puttFeel.on) return null;   // round 25: putts by feel, no target dashes (chips keep theirs)
      const pl = puttPlays(); if (!pl) return null;
      const f = puttPull(pl.plays); return f > 0 && f <= 1.12 ? { kind: 'putt', f, d: pl.dist, plays: pl.plays } : null;
    }
    const key = tickChipKey(); if (!key || key !== TK.key || !TK.chip) return null;
    return { kind: 'chip', f: TK.chip.f, d: TK.chip.d, stop: TK.chip.stop };
  }
  function tickNear(s, t) { return !!(s && t && Math.abs((s.pull || 0) - t.f) <= TICK.near * t.f); }
  // from drawFX each frame: the chip job at address and while swinging, and the mark while the pull readout shows
  function targetTicksFX(L) {
    G.tickDrawn = null;
    if (G.mode === 'aim' && !G.map && !G.look) tickChipStep(TICK.perFrame);   // round 22 review: no sims once the swing has started
    const s = G.swing; if (G.mode !== 'swing' || !s) return;
    const t = tickTarget(); if (!t) return;
    const y = s.y0 + t.f * L, x = s.x, near = tickNear(s, t);
    if (y > VH + 4) return;
    // never over the ball: the ball's drawn disc (plus a little) is cut out of the mark
    const bs = ballScreen(), dist = camera.position.distanceTo(ballMesh.position), rpx = ballMesh.scale.x / Math.max(dist, 0.01) * VH / (2 * Math.tan(camera.fov * D2R / 2)) + TICK.ballPad;
    fx.save();
    fx.beginPath(); fx.rect(0, 0, VW, VH); fx.moveTo(bs[0] + rpx, bs[1]); fx.arc(bs[0], bs[1], rpx, 0, Math.PI * 2); fx.clip('evenodd');
    fx.globalAlpha = TICK.a; fx.shadowColor = rgba(PALETTE.green, 0.7); fx.shadowBlur = 4;
    fx.strokeStyle = css(near ? PALETTE.yellow : PALETTE.cream); fx.lineWidth = TICK.lw; fx.lineCap = 'round';
    fx.beginPath();
    fx.moveTo(x - TICK.gap - TICK.w, y); fx.lineTo(x - TICK.gap, y);
    fx.moveTo(x + TICK.gap, y); fx.lineTo(x + TICK.gap + TICK.w, y);
    fx.stroke();
    fx.restore();
    G.tickDrawn = { kind: t.kind, f: t.f, x, y, near, ball: [bs[0], bs[1], rpx] };
  }
  // from updatePowerCard: the big number green within TICK.near of the target pull (never over an overswing's warn)
  function targetTickCard() {
    const s = G.mode === 'swing' ? G.swing : null, t = s ? tickTarget() : null, el = $('pwPct');
    const v = t && tickNear(s, t) && !el.classList.contains('over') ? TICK.good : '';
    if (v !== TK.card) { TK.card = v; el.style.color = v; }
  }
  const TICK_API = { TICK, target: (full) => { if (full) tickChipStep(Infinity); return tickTarget(); }, drawn: () => G.tickDrawn || null, card: () => TK.card, chipStop: (f) => (TK.last ? tickChipStop(TK.last, f) : null) };
  // ---- end round 22: target ticks
  // a cream card (green left edge, like the HUD cards) centred on x with its bottom at y; lines: [text, font, colour, line px]
  function fxCard(x, y, lines, a) {
    fx.save(); fx.globalAlpha = a;
    let w = 0; for (const l of lines) { fx.font = l[1]; w = Math.max(w, fx.measureText(l[0]).width); }
    const lh = lines.map((l) => l[3]), H = lh.reduce((p, v) => p + v, 0) + 10, W = w + 20, x0 = Math.round(x - W / 2), y0 = Math.round(y - H);
    fx.shadowColor = rgba(PALETTE.green, 0.28); fx.shadowOffsetY = 2; fx.shadowBlur = 2;
    fx.fillStyle = css(PALETTE.cream); roundRect(x0, y0, W, H, 8); fx.fill();
    fx.shadowColor = 'transparent'; fx.fillStyle = css(PALETTE.green); fx.fillRect(x0, y0 + 4, 3, H - 8);
    let yy = y0 + 5;
    for (const l of lines) { fx.font = l[1]; fx.fillStyle = l[2]; fx.textAlign = 'center'; fx.textBaseline = 'top'; fx.fillText(l[0], x0 + W / 2 + 1.5, yy); yy += l[3]; }
    fx.restore();
    return [x0, y0, x0 + W, y0 + H];
  }
  // look mode (round 6): over the full-power landing spot, the club's short name and, under it, the distance from there to the pin
  function drawLookMarker() {
    const P = lookSpot(), h = G.hole; _v.set(P.x, h.height(P.x, P.z), P.z).project(camera);
    if (_v.z >= 1 || Math.abs(_v.x) > 1.1 || Math.abs(_v.y) > 1.1) { G.lookMarker = null; return; }
    const x = (_v.x * 0.5 + 0.5) * VW, y = (0.5 - _v.y * 0.5) * VH, c = E.CLUBS[G.club], sn = CLUB_SHORT[c.id] || c.id;
    const brand = 'italic 900 22px Fraunces, Georgia, serif', lab = '700 12px Archivo, system-ui, sans-serif';
    const r = fxCard(x, y - 16, [[sn, brand, css(PALETTE.green), 24], [fmtD(Math.hypot(h.pin.x - P.x, h.pin.z - P.z)) + ' to pin', lab, css(PALETTE.green2), 15]], 1);
    fx.save(); fx.strokeStyle = css(PALETTE.cream); fx.lineWidth = 2; fx.beginPath(); fx.moveTo(x, r[3]); fx.lineTo(x, y - 3); fx.stroke(); fx.restore();
    G.lookMarker = { x, y, box: r };
  }
  // the distance label (round 6): rides just above the drawn ball in flight and on the roll; at rest the final distance holds
  // restT s and fades. Along the ground from the start; yd (m) for full shots, ft (m) for putts
  const DL = { text: '', d: 0, x: 0, y: 0, box: [0, 0, 0, 0], ball: [0, 0, 0], a: 0 }; let dlText = '', dlW = 0;
  function drawDistLabel() {
    G.distLabel = null;
    const sh = G.shot, b = G.ball, F = FEEL.label;
    if (!sh || !(G.mode === 'flight' || G.mode === 'settle') || G.pending || b.state === 'holed' || b.state === 'water') return;
    const moving = G.mode === 'flight' && (b.state === 'air' || b.state === 'roll');
    const a = moving ? 1 : 1 - E.smoothstep(F.restT, F.restT + F.fadeT, G.time - (G.trEnd != null ? G.trEnd : G.time));
    if (a <= 0.01) return;
    const bd = moving ? G.bd : b, d = Math.hypot(bd.x - sh.sx, bd.z - sh.sz), txt = sh.putt ? fmtFt(d) : fmtD(d);
    camera.updateMatrixWorld();
    _v.copy(ballMesh.position).project(camera); if (_v.z >= 1) return;
    const x = (_v.x * 0.5 + 0.5) * VW, y = (0.5 - _v.y * 0.5) * VH;
    // the drawn ball's radius on screen
    const rv = ballMesh.scale.x, dist = camera.position.distanceTo(ballMesh.position), rpx = rv / Math.max(dist, 0.01) * VH / (2 * Math.tan(camera.fov * D2R / 2));
    const yb = y - rpx - F.gap;
    fx.save(); fx.globalAlpha = a;
    fx.font = '700 ' + F.font + 'px Archivo, system-ui, sans-serif'; fx.textAlign = 'center'; fx.textBaseline = 'bottom';
    if (txt !== dlText) { dlText = txt; dlW = fx.measureText(txt).width; }
    fx.shadowColor = rgba(PALETTE.green, 0.9); fx.shadowBlur = 4; fx.fillStyle = css(PALETTE.cream);
    fx.fillText(txt, x, yb);
    fx.restore();
    // what was drawn, for tests (one object, reused)
    DL.text = txt; DL.d = d; DL.x = x; DL.y = yb; DL.box[0] = x - dlW / 2; DL.box[1] = yb - F.h; DL.box[2] = x + dlW / 2; DL.box[3] = yb; DL.ball[0] = x; DL.ball[1] = y; DL.ball[2] = rpx; DL.a = a;
    G.distLabel = DL;
  }
  function drawFX(dt) {
    fx.clearRect(0, 0, VW, VH);
    Bub.pillSync();   // review fix: the patron-line Skip pill hides while paused or in a cutscene
    if (G.paused || !G.hole || CUT.on) return;   // career round: nothing over a cutscene
    if (G.crowdCam) { Bub.draw(); return; }   // round 17.2: the crowd cam shows only the patron's bubble
    drawPinMarker();
    const L = swingLen();
    drawFan(dt, L);
    const PL = PALETTE, cream = css(PL.cream), green = css(PL.green), yellow = css(PL.yellow), warn = css(PL.warn);
    if (G.mode === 'aim' && !G.map && !G.look) {
      // round 6: the chevron under the ball at every address (the only hint), where a full pull from it fits above the bottom
      // edge; the words under it for the first textShots shots
      const H = FEEL.hint, c = chevronAt(), cx = c[0], cy = c[1];
      fx.save();
      fx.globalAlpha = 0.6 + 0.12 * Math.sin(G.time * 2.5);
      fx.shadowColor = rgba(PL.green, 0.7); fx.shadowBlur = 4;
      fx.strokeStyle = cream; fx.lineWidth = 2.5; fx.lineCap = 'round'; fx.lineJoin = 'round';
      const bob = H.bob * Math.sin(G.time * 3);
      fx.beginPath(); fx.moveTo(cx - H.chev, cy - 8 + bob); fx.lineTo(cx, cy - 8 + H.chev * 0.7 + bob); fx.lineTo(cx + H.chev, cy - 8 + bob); fx.stroke();
      if ((save.shots || 0) < H.textShots) {
        fx.globalAlpha = 0.9; fx.fillStyle = cream;
        fx.font = '700 11px Archivo, system-ui, sans-serif'; fx.textAlign = 'center';
        fx.fillText('PULL DOWN · FLICK UP', cx, cy + H.chev + 10);
      }
      fx.restore();
    }
    G.lookMarker = null;
    if (G.look && G.mode === 'aim' && !isPutter()) drawLookMarker();
    if (G.map && G.mode === 'aim') drawMapOverlay();
    drawDistLabel();
    if (G.mode === 'swing' && G.swing) {
      // round 5: no meter, guide track, trail or finger dot over the play area (power shows in the lie card). The start line stays
      const s = G.swing;
      fx.save();
      fx.strokeStyle = cream; fx.lineWidth = 3; fx.lineCap = 'round';
      fx.beginPath(); fx.moveTo(s.x0 - 26, s.y0); fx.lineTo(s.x0 + 26, s.y0); fx.stroke();
      fx.restore();
    }
    targetTicksFX(L);   // round 22: target ticks
    Bub.draw();   // round 17: patron speech bubbles
    if (G.flash) {
      G.flash.t += dt;
      const f = G.flash, t = f.t / 0.45;
      if (t >= 1) G.flash = null;
      else {
        fx.save();
        fx.strokeStyle = rgba(f.perfect ? PALETTE.yellow : PALETTE.cream, 1 - t);
        fx.lineWidth = 4 * (1 - t) + 1;
        fx.beginPath(); fx.arc(f.x, f.y, 14 + t * 60, 0, Math.PI * 2); fx.stroke();
        fx.restore();
      }
    }
  }
  // finger trail colours, yellow when fresh to cream as it fades (16 steps, built once)
  const trailCol = [];
  for (let i = 0; i < 16; i++) { const c = new THREE.Color(PALETTE.yellow).lerp(new THREE.Color(PALETTE.cream), i / 15); trailCol.push('#' + c.getHexString()); }
  function roundRect(x, y, w, h, r) {
    fx.beginPath(); fx.moveTo(x + r, y); fx.arcTo(x + w, y, x + w, y + h, r); fx.arcTo(x + w, y + h, x, y + h, r);
    fx.arcTo(x, y + h, x, y, r); fx.arcTo(x, y, x + w, y, r); fx.closePath();
  }

