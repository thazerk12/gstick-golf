// Feel tester: measures how the game moves and sounds, frame by frame, and compares it with reference numbers (Golf Dreams).
// usage: node test/kit/feel.js [--site DIR] [--out DIR] [--quick] [--fps 60|30] [--ref FILE] [--record]
//   --fps     one frame rate only (default: both 60 and 30; 30 is an iPhone in Low Power Mode)
//   --ref     reference file (default test/kit/ref/golf-dreams.json): { key: { value, unit, tol, source } }, value null = not known yet
//   --record  also draws a driver swing and flight at 30 fps and writes <out>/rec/ours-driver.mp4 (each frame twice, like a 60 fps
//             phone recording of a 30 fps page) and rec/truth.json (the true event frames), to check feel-extract.py against
// Everything runs on the real gesture code (pointer events, touch samples at 60 Hz) on a hand-stepped clock, without drawing
// (SwiftShader is slow), except --record. Ball flight numbers come from the build's own engine on flat ground with no wind.
'use strict';
const path = require('path'), fs = require('fs'), { execFileSync } = require('child_process');
const K = require('./lib.js');
const o = K.args('feel');
const opt = { fps: [60, 30], ref: path.join(__dirname, 'ref/golf-dreams.json'), record: false };
for (let i = 0; i < o.extra.length; i++) {
  const a = o.extra[i];
  if (a === '--fps') opt.fps = [+o.extra[++i]];
  else if (a === '--ref') opt.ref = path.resolve(o.extra[++i]);
  else if (a === '--record') opt.record = true;
}
const R = new K.Report('feel', o);
const M = {};   // flat metrics: key -> { value, unit, how }
const put = (key, value, unit, how) => { if (value == null || (typeof value === 'number' && !isFinite(value))) return; M[key] = { value: typeof value === 'number' ? +value.toFixed(3) : value, unit, how }; };

const CLUBS = { driver: 0, '7iron': 5, wedge: 10, putter: 12 };           // wedge = the sand wedge, as test/fluid9.js and thumb10.js
const PULLS = o.quick ? [1, 0.5] : [1, 0.75, 0.5];
const FLICKS = o.quick ? [100, 180] : [100, 180, 300];                     // ms from the top to the start line (quadratic, accelerating)
const STD = { pull: 1, up: 180, hold: 750 };                               // the swing compared with the reference (round 22: the thumb parks 750 ms at the bottom, as in Taylor's Golf Dreams phone videos; was 100)                               // the swing compared with the reference
const PUTTS_FT = [5, 10, 20, 40];
const TURN_STEP_MAX = 15;                                                   // deg/s per 60 fps frame (change in the camera's turn rate): above this its turn visibly jerks (round 19)

/* ===================== engine (Node): ball flight and putt roll on flat ground ===================== */
function engineFlight() {
  const E = K.engine(o.site), S = E.S, DT = E.DT, M2YD = E.M2YD, FT = 3.28084;
  const H = E.buildHole(E.makeRound('feel', 2, 0).holes[0]);
  const stimp = 11, greenRoll = (1.83 * 1.83) / (2 * stimp * 0.3048) / E.G;
  const FLATG = Object.assign({}, E.FLAT, { surface: () => S.GREEN, greenRoll });
  const fly = (club, power, ground) => {
    const sp = E.shotParams(club, power, 0, S.TEE), b = new E.Ball(), ev = [];
    b.place(ground, 0, 0); b.launch(sp.speed, sp.launch, 0, sp.spin, sp.side);
    let apex = 0, tApex = 0, tLand = null, desc = null, carry = null, n = 0, pvy = 0, pvh = 0, tFirstBounce = null, bounceH = 0, afterLand = false;
    while ((b.state === 'air' || b.state === 'roll') && n++ < 200000) {
      pvy = b.vy; pvh = Math.hypot(b.vx, b.vz); ev.length = 0; b.step(ground, DT, ev);
      if (!afterLand && b.y - E.BALL_R > apex) { apex = b.y - E.BALL_R; tApex = b.t; }
      for (const e of ev) if (e.type === 'land' && tLand == null) { tLand = b.t; carry = b.carry; desc = Math.atan2(-pvy, pvh) * 180 / Math.PI; afterLand = true; }
      if (afterLand && b.state === 'air') bounceH = Math.max(bounceH, b.y - E.BALL_R);
    }
    const total = Math.hypot(b.x, b.z);
    return { speedMph: sp.speed * 2.23694, launch: sp.launch, spin: sp.spin, apexFt: apex * FT, tApex, hang: tLand, carryYd: carry * M2YD, descent: desc,
      rollYd: (total - carry) * M2YD, totalYd: total * M2YD, tRest: b.t, firstHopFt: bounceH * FT, bounces: b.bounces };
  };
  const out = {};
  for (const c of E.CLUBS) {
    if (c.putter) continue;
    const fw = fly(c, 1, E.FLAT), gr = fly(c, 1, FLATG);
    out[c.id] = { fw, gr };
  }
  for (const [name, ci] of Object.entries(CLUBS)) {
    if (name === 'putter') continue;
    const c = E.CLUBS[ci], f = out[c.id].fw, g = out[c.id].gr;
    put(`flight.${name}.ball_mph`, f.speedMph, 'mph', 'engine, full power from a tee lie, flat fairway, no wind');
    put(`flight.${name}.launch_deg`, f.launch, 'deg', 'engine shotParams');
    put(`flight.${name}.spin_rpm`, f.spin, 'rpm', 'engine shotParams');
    put(`flight.${name}.apex_ft`, f.apexFt, 'ft', 'engine');
    put(`flight.${name}.apex_time_s`, f.tApex, 's', 'engine, from contact');
    put(`flight.${name}.hang_s`, f.hang, 's', 'engine, contact to first ground contact');
    put(`flight.${name}.apex_frac`, f.tApex / f.hang, '', 'apex time / hang time');
    put(`flight.${name}.carry_yd`, f.carryYd, 'yd', 'engine');
    put(`flight.${name}.descent_deg`, f.descent, 'deg', 'engine, angle of the ball path just before landing');
    put(`flight.${name}.rollout_fw_yd`, f.rollYd, 'yd', 'engine, after first landing, flat fairway');
    put(`flight.${name}.rollout_green_yd`, g.rollYd, 'yd', 'engine, after first landing, flat green, stimp 11');
    put(`flight.${name}.first_hop_green_ft`, g.firstHopFt, 'ft', 'engine, highest point after first landing on a green');
    put(`flight.${name}.land_to_rest_s`, f.tRest - f.hang, 's', 'engine, flat fairway');
    put(`flight.${name}.hang_per_100yd_s`, f.hang / f.carryYd * 100, 's', 'engine: hang time per 100 yd of carry (compares flights of different lengths)');
    put(`flight.${name}.roll_mean_mps`, (f.rollYd / 1.0936) / Math.max(1e-6, f.tRest - f.hang), 'm/s', 'engine, flat fairway: roll-out distance / time from landing to rest');
  }
  // half wedge (half power) as the recordings ask
  { const c = E.CLUBS[CLUBS.wedge], f = fly(c, 0.5, E.FLAT), g = fly(c, 0.5, FLATG);
    put('flight.wedge_half.carry_yd', f.carryYd, 'yd', 'engine, power 0.5'); put('flight.wedge_half.hang_s', f.hang, 's', 'engine'); put('flight.wedge_half.apex_ft', f.apexFt, 'ft', 'engine'); put('flight.wedge_half.rollout_green_yd', g.rollYd, 'yd', 'engine, flat green'); }
  // putts on a flat green (stimp 11, as the real courses), struck as the game strikes them: E.puttSpeed for the target roll
  const putt = {};
  for (const ft of PUTTS_FT) {
    const d = ft / FT, v0 = E.puttSpeed(FLATG, d), b = new E.Ball(), ev = [], prof = [];
    b.place(FLATG, 0, 0); b.putt(FLATG, v0, 0); let n = 0;
    while (b.state === 'roll' && n++ < 100000) { ev.length = 0; b.step(FLATG, DT, ev); if (n % 4 === 0) prof.push([b.t, b.z, Math.hypot(b.vx, b.vz)]); }
    const T = b.t, D = b.z, tAt = (fd) => { const p = prof.find((q) => q[1] >= fd * D); return p ? p[0] : T; };
    putt[ft] = { v0, T, D, half: tAt(0.5) / T, last10: T - tAt(0.9), decel: greenRoll * E.G };
    put(`putt.${ft}ft.flat_roll_s`, T, 's', 'engine, flat green stimp 11, stroke to stop');
    put(`putt.${ft}ft.flat_v0_mps`, v0, 'm/s', 'engine');
    put(`putt.${ft}ft.flat_dist_ft`, D * FT, 'ft', 'engine');
    put(`putt.${ft}ft.half_dist_frac`, tAt(0.5) / T, '', 'engine: share of the roll time used to cover the first half of the distance (constant deceleration: 0.293)');
    put(`putt.${ft}ft.last10_s`, T - tAt(0.9), 's', 'engine: time to cover the last 10% of the distance');
  }
  put('putt.decel_mps2', greenRoll * E.G, 'm/s2', 'engine: constant rolling deceleration on a stimp 11 green; the ball stops below 0.05 m/s');
  return { clubs: out, putt, holeStimp: H.stimp };
}

/* ===================== in the page: the real gesture, the camera, the sounds ===================== */
// defines window.__feel on the open page (all functions run inside the page)
function pageLib() {
  const T = window.__tempo, G = T.G, CV = T.CV, sim = window.__sim, S = T.Snd, cam = T.cam, camera = T.camera;
  const log = [];
  // every sound the game asks for, stamped on the simulated clock. The whoosh's stop is logged only when one is playing
  const wrap = (name, tag) => { const f = S[name]; S[name] = function () { const a = arguments; if (name !== 'whooshStop' || S.whoosh()) log.push({ t: sim.t, s: tag(a) }); return f.apply(this, a); }; };
  wrap('play', (a) => a[0]); wrap('impact', (a) => 'impact:' + a[0]); wrap('land', (a) => 'land:' + T.E.SURF_NAMES[a[0]]); wrap('whooshStart', () => 'whoosh'); wrap('whooshStop', () => 'whoosh-stop');
  const timers = [];   // the game schedules a few sounds with setTimeout (real time, not the simulated clock): keep their delays
  const st = window.setTimeout; window.setTimeout = function (f, ms) { timers.push({ t: sim.t, ms: ms || 0, src: String(f).slice(0, 80) }); return st.apply(window, arguments); };
  let HZ = 60, TOUCH = 60;
  // round 19: events carry the simulated time. The game takes a touch sample's time from e.timeStamp when it is within 100 ms of
  // performance.now(); a dispatched event's timeStamp is the real clock, so a run could mix real times into the thumb samples.
  // Known left: at 30 fps a few swing numbers still move by one frame between runs (follow_ms 229 or 262 ms, driver or 7-iron), most
  // likely the game's real-time setTimeouts firing between swings; test/rig16/feel.js (no browser) is exact
  { const d = Object.getOwnPropertyDescriptor(Event.prototype, 'timeStamp'); Object.defineProperty(Event.prototype, 'timeStamp', { configurable: true, get() { return sim.on ? sim.t : d.get.call(this); } }); }
  const ev = (type, x, y) => (type === 'pointerdown' ? document.getElementById('touch') : window).dispatchEvent(new PointerEvent(type, { pointerId: 5, clientX: x, clientY: y, button: 0, bubbles: true, isPrimary: true, pointerType: 'touch' }));
  const step = () => { sim.t += 1000 / HZ; T.tick(1 / HZ, false); };
  function begin() {
    T.save().seenHow = true; T.save().settings.sound = true;
    T.startRound({ kind: 'quick', seed: 'feel', tier: 2, course: 0 }); G.manual = true; sim.t = performance.now(); sim.on = true;
    for (let i = 0; i < 300; i++) { G.timer = 9; step(); }
    const h = G.hole; h.wind.x = h.wind.z = h.wind.speed = 0; S.setOn(true); window.__feel.teeAim = G.aim;
    return { mode: G.mode, par: h.par, len: h.len, stimp: h.stimp, swingLen: T.swingLen(), size: T.size() };
  }
  function prep(ci, x, z, aim) {
    const h = G.hole;
    G.ball.place(h, x, z); G.ball.state = 'rest'; G.lie = h.surface(x, z); G.club = ci; G.mode = 'aim'; G.strokes = 0;
    G.shot = G.swing = G.press = G.pendingShot = null; CV.shot = null; CV.phase = 'address'; CV.a = CV.v = CV.b = 0; G.camFrom = null; G.sinkS = null;
    G.camYaw = null; G.camLock = false; G.aimCoast = null; G.aimDrag = null;
    G.aim = aim != null ? aim : window.__feel.teeAim;
    T.setupClub(ci); for (let i = 0; i < 20; i++) step(); T.snap(); for (let i = 0; i < 60; i++) step();
  }
  const V = new (T.world.group.position.constructor)();
  function ndc(x, y, z) { camera.updateMatrixWorld(); V.set(x, y, z).project(camera); return [+V.x.toFixed(3), +V.y.toFixed(3), +V.z.toFixed(4)]; }
  // one swing by a scripted thumb: an eased pull over 600 ms, a hold at the bottom, then an accelerating flick up past the start
  // line in `up` ms. Touch samples at TOUCH Hz, each handled at its own time between frames. follow: keep going to the next address
  function swing(q) {
    HZ = q.hz || 60; TOUCH = q.touch || 60;
    const tee = q.at || { x: 0, z: 0.6 };
    prep(q.ci, tee.x, tee.z, q.aim);
    const L = T.swingLen(), X = 196, Y = 520, D = L * q.pull, hold = q.hold == null ? 100 : q.hold, up = q.up, tP = 600;
    const yAt = (ms) => ms < tP ? Y + D * (0.5 - 0.5 * Math.cos(Math.PI * ms / tP)) : ms < tP + hold ? Y + D : Y + D - D * ((ms - tP - hold) / up) ** 2;
    const xAt = (ms) => X + (q.dx || 0) * Math.max(0, ms - tP - hold) / up;   // optional sideways flick (px over the flick)
    log.length = 0; timers.length = 0;
    const t0 = sim.t, fms = 1000 / HZ, tms = 1000 / TOUCH, shot0 = G.shot, fr = [];
    ev('pointerdown', X, Y);
    let nt = 1, ci = -1, fired = -1, released = false, still = 0, aimAgain = -1;
    const maxF = Math.round((q.follow ? 40 : 3) * HZ);
    for (let i = 1; i <= maxF; i++) {
      const tf = i * fms;
      while (nt * tms <= tf + 1e-6) { const ts = nt * tms; nt++; if (fired < 0 && (G.press || G.swing)) { sim.t = t0 + ts; ev('pointermove', xAt(ts), yAt(ts)); } }
      sim.t = t0 + tf; T.tick(1 / HZ, false);
      if (fired < 0 && G.mode === 'impact') fired = i;
      if (ci < 0 && G.shot && G.shot !== shot0) ci = i;
      if (!released && fired >= 0) { ev('pointerup', xAt(tf), yAt(tf)); released = true; }
      // the club head on screen (CSS px), as a phone recording would show it
      let hx = null, hy = null; const cm = T.clubModels[q.ci];
      if (cm && cm.flex && cm.flex.tip) { cm.flex.tip.updateWorldMatrix(true, false); V.setFromMatrixPosition(cm.flex.tip.matrixWorld); camera.updateMatrixWorld(); V.project(camera); const sz = T.size(); hx = +((V.x + 1) / 2 * sz.VW).toFixed(1); hy = +((1 - V.y) / 2 * sz.VH).toFixed(1); }
      const b = G.ball, row = { i, t: tf, hx, hy, ty: yAt(Math.min(tf, tP + hold + up * 1.6)), a: +CV.a.toFixed(3), b: +CV.b.toFixed(3), ph: CV.phase, m: G.mode, bt: +b.t.toFixed(5), bs: b.state, bn: b.bounces };
      if (q.follow || ci >= 0) {
        row.p = [+b.x.toFixed(3), +b.y.toFixed(3), +b.z.toFixed(3)]; row.c = [camera.position.x, camera.position.y, camera.position.z].map((v) => +v.toFixed(3));
        row.l = [cam.look.x, cam.look.y, cam.look.z].map((v) => +v.toFixed(3)); row.q = [camera.quaternion.x, camera.quaternion.y, camera.quaternion.z, camera.quaternion.w].map((v) => +v.toFixed(6)); row.fov = +camera.fov.toFixed(3); row.n = ndc(G.bd.x, G.bd.y + (G.ballVis || 0), G.bd.z);
        row.land = !!(G.shot && G.shot !== shot0 && G.shot.landed); row.sink = !!G.sinkS; row.hole = G.holeIdx;
      }
      fr.push(row);
      if (!q.follow && ci >= 0 && i - ci > 1.6 * HZ) break;
      if (q.follow && ci >= 0) {
        if (aimAgain < 0 && G.mode === 'aim') aimAgain = i;
        if (aimAgain >= 0) { const p = fr[fr.length - 2]; const v = p ? Math.hypot(row.c[0] - p.c[0], row.c[1] - p.c[1], row.c[2] - p.c[2]) * HZ : 9; still = v < 0.02 ? still + 1 : 0; if (still >= 10 || i - aimAgain > 8 * HZ) break; }
        if (q.untilHoled && (G.mode === 'holed' || i - ci > 6 * HZ)) break;
      }
      if (ci < 0 && i * fms > tP + hold + up + 3000) break;   // never fired
    }
    if (!released) ev('pointerup', X, Y);
    return { hz: HZ, touch: TOUCH, size: T.size(), L, D, hold, up, tCross: tP + hold + up, aTop: CV.spec ? CV.spec.aTop : null, fired, ci, frames: fr, sounds: log.map((e) => ({ t: e.t - t0, s: e.s })), timers: timers.map((e) => ({ t: e.t - t0, ms: e.ms, src: e.src })), shot: G.shot && G.shot !== shot0 ? { label: G.shot.label, power: G.shot.power, carry: G.shot.carry, putt: G.shot.putt } : null };
  }
  // a spot on hole 1's green d m from the pin along a direction that stays on the green, and the aim toward a point `side` m beside
  // the pin (so it does not drop); straight at the pin when side is 0
  function greenSpot(d, side) {
    const h = G.hole, P = h.pin, S = T.E.S, base = Math.atan2(-P.x, -P.z);
    let best = null;
    for (let k = 0; k < 24; k++) {
      const a = base + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * Math.PI / 12, ux = Math.sin(a), uz = Math.cos(a);
      let ok = true, slope = 0;
      for (let s = 0; s <= 1.0001; s += 0.1) { const x = P.x + ux * d * s, z = P.z + uz * d * s; if (h.surface(x, z) !== S.GREEN) { ok = false; break; } }
      if (!ok) continue;
      const x = P.x + ux * d, z = P.z + uz * d; slope = Math.abs(h.height(x, z) - P.y) / d;
      if (!best || slope < best.slope) best = { x, z, slope, a };
    }
    if (!best) return null;
    const ax = P.x - best.x, az = P.z - best.z, L = Math.hypot(ax, az), tx = P.x + (-az / L) * side, tz = P.z + (ax / L) * side;
    return { x: best.x, z: best.z, aim: Math.atan2(tx - best.x, tz - best.z), slope: best.slope, greenRoll: h.greenRoll };
  }
  function cardNext() { const b = document.getElementById('cardNext'); if (b) b.click(); }
  // after a hole-out: the holed score, the card, then (tapping at once) the next hole's intro until the player can aim
  function transition() {
    const t0 = sim.t, out = { card: null, intro: null, aim: null }; HZ = HZ || 60;
    for (let i = 0; i < 20 * HZ; i++) {
      step();
      if (out.card == null && G.mode === 'card') { out.card = sim.t - t0; cardNext(); }
      if (out.card != null && out.intro == null && G.mode === 'intro') out.intro = sim.t - t0;
      if (out.intro != null && G.mode === 'aim') { out.aim = sim.t - t0; break; }
    }
    out.sounds = log.filter((e) => e.t >= t0).map((e) => ({ t: e.t - t0, s: e.s }));
    return out;
  }
  function feelInfo() { const F = T.FEEL; return { blur: F.blur, contact: F.contact, commit: F.commit, follow: F.follow, hold: F.hold, settle: { full: 1.3, putt: 0.8 }, holedT: 2.9, introT: 3.6 }; }
  window.__feel = { begin, swing, greenSpot, transition, feelInfo, log };
}

/* ===================== analysis of one swing's frames ===================== */
function analyseSwing(r, putter) {
  const F = r.frames, fms = 1000 / r.hz, out = { hz: r.hz, pull: +(r.D / r.L).toFixed(2), up: r.up, hold: r.hold };
  if (r.ci < 0) { out.error = 'no contact'; return out; }
  const C = F[r.ci - 1];
  const tContact = C.t - C.bt * 1000;                       // the ball has run bt seconds by the end of the contact frame
  out.contactFrame = r.ci; out.tContact = tContact;
  // top: the last frame before the downswing (CV phase down / commit)
  let k = F.findIndex((f) => f.ph === 'down' || f.ph === 'commit'); if (k < 0) k = r.ci - 1;
  const top = Math.max(0, k - 1), tTop = F[top].t;
  const aMax = Math.max(...F.slice(0, r.ci).map((f) => f.a));
  out.topDeg = +aMax.toFixed(1);
  out.transitionMs = +(F[k].t - (600 + r.hold)).toFixed(1);   // the thumb reverses at 600 + hold ms; the club's first frame going down
  out.topHoldMs = +(F.slice(0, r.ci).filter((f) => f.a >= 0.97 * aMax).length * fms).toFixed(1);
  // round 22: the heavy club. Thumb parks (600 ms) -> the club within 3% of its top; the head folding past the top (deg of hinge
  // above where it sits at the turn); thumb starts up (600 + hold) -> contact
  { const j = F.findIndex((f) => f.a >= 0.97 * aMax); out.topAfterParkMs = j >= 0 ? +(F[j].t - 600).toFixed(1) : null;
    const back = F.slice(0, k).filter((f) => f.ph === 'back'); out.headOvershootDeg = back.length ? +(Math.max(...back.map((f) => f.b)) - F[Math.max(0, k - 1)].b).toFixed(1) : null; }
  out.upToContactMs = +(tContact - (600 + r.hold)).toFixed(1);
  // backswing lag behind the thumb: when the club reaches a share c of its pull-scaled top, the thumb got there t(c) earlier
  if (r.aTop) {
    const lag = [];
    for (const f of F) { if (f.t < 100 || f.t > 550 || f.ph !== 'back') continue; const c = Math.min(1, Math.max(0, f.a / (r.aTop * r.D / r.L))); if (c > 0.03 && c < 0.97) lag.push(f.t - 600 / Math.PI * Math.acos(1 - 2 * c)); }
    out.backLagMs = lag.length ? +K.q(lag, 0.5).toFixed(1) : null;
  }
  out.downswingMs = +(tContact - tTop).toFixed(1);
  out.downswingFrames = r.ci - 1 - top;                     // frame steps from the top frame to the contact frame
  out.crossToContactMs = +(tContact - r.tCross).toFixed(1);
  out.fireToContactMs = r.fired > 0 ? +(tContact - F[r.fired - 1].t).toFixed(1) : null;
  // what a recording shows: the head's path on screen from the top frame to contact. The visible downswing starts when the head
  // has covered 10% of that path (the first part of ours barely moves on screen), interpolated between frames
  if (F[0].hx != null) {
    const seg = []; for (let i = top + 1; i < r.ci; i++) seg.push(Math.hypot(F[i].hx - F[i - 1].hx, F[i].hy - F[i - 1].hy));
    const tot = seg.reduce((x, y) => x + y, 0); let cum = 0, t10 = F[top].t;
    for (let k = 0; k < seg.length; k++) { if (cum + seg[k] >= 0.1 * tot) { t10 = F[top + k].t + fms * (0.1 * tot - cum) / Math.max(1e-6, seg[k]); break; } cum += seg[k]; }
    out.visibleDownswingMs = +(tContact - t10).toFixed(1);
    out.headPathPx = +tot.toFixed(0);
    const sz = r.size || { VW: 393, VH: 852 }, off = (f) => f.hx < 0 || f.hx > sz.VW || f.hy < 0 || f.hy > sz.VH;
    out.headOffTop = off(F[top]); out.headOffDownPct = +(100 * F.slice(top + 1, r.ci).filter(off).length / Math.max(1, r.ci - 1 - top)).toFixed(0);
    out.headMaxPxFrame = +Math.max(...F.slice(top + 1, r.ci).map((f, i) => Math.hypot(f.hx - F[top + i].hx, f.hy - F[top + i].hy))).toFixed(0);
  }
  const ab = F.map((f) => f.a + f.b), d = ab.map((v, i) => (i ? Math.abs(v - ab[i - 1]) : 0));
  out.maxJumpDownDeg = +Math.max(...d.slice(top + 1, r.ci + 1)).toFixed(1);
  const fin = F.findIndex((f, i) => i >= r.ci - 1 && f.ph === 'finish');
  out.followMs = fin >= 0 ? +(F[fin].t - tContact).toFixed(1) : null;
  const tot = Math.max(...ab.slice(r.ci - 1).map(Math.abs)); let half = r.ci - 1; while (half < F.length - 1 && Math.abs(ab[half]) < tot / 2) half++;
  out.halfFollowFrames = half - (r.ci - 1);
  const wh = r.sounds.find((s) => s.s === 'whoosh'), im = r.sounds.find((s) => /^impact/.test(s.s));
  out.whooshMs = wh ? +(wh.t - tContact).toFixed(1) : null; out.impactSoundMs = im ? +(im.t - tContact).toFixed(1) : null;
  out.label = r.shot && r.shot.label; out.power = r.shot && +r.shot.power.toFixed(3);
  return out;
}
// camera, landing, rest and sound timing for a swing followed to the next address
function analyseFollow(r) {
  const F = r.frames, hz = r.hz, out = {}, s = analyseSwing(r); if (s.error) return s;
  const c0 = r.ci - 1, tC = s.tContact, ms = (i) => +(F[i].t - tC).toFixed(1);
  const camV = (i) => (i ? Math.hypot(F[i].c[0] - F[i - 1].c[0], F[i].c[1] - F[i - 1].c[1], F[i].c[2] - F[i - 1].c[2]) * hz : 0);
  const ballV = (i) => (i ? Math.hypot(F[i].p[0] - F[i - 1].p[0], F[i].p[2] - F[i - 1].p[2]) * hz : 0);
  const camHd = (i) => Math.hypot(F[i].p[0] - F[i].c[0], F[i].p[2] - F[i].c[2]);
  let i;
  for (i = c0 + 1; i < F.length && camV(i) < 0.3; i++);
  out.camMoveMs = i < F.length ? ms(i) : null;
  // the camera catches the ball: the first frame its horizontal distance to the ball stops growing
  for (i = c0 + 2; i < F.length && camHd(i) > camHd(i - 1) - 1e-4; i++);
  out.camCatchMs = i < F.length ? ms(i) : null;
  const land = F.findIndex((f, j) => j >= c0 && f.land), rest = F.findIndex((f, j) => j >= c0 && f.bs !== 'air' && f.bs !== 'roll'), aim = F.findIndex((f, j) => j > c0 && f.m === 'aim');
  out.landMs = land >= 0 ? ms(land) : null; out.restMs = rest >= 0 ? ms(rest) : null; out.aimMs = aim >= 0 ? ms(aim) : null;
  out.holdAfterRestMs = rest >= 0 && aim >= 0 ? +(F[aim].t - F[rest].t).toFixed(1) : null;
  // the address camera settles: speed under 0.02 m/s for good
  let set = -1; for (let j = F.length - 1; j > aim && aim >= 0; j--) if (camV(j) >= 0.02) { set = j + 1; break; }
  out.restToAddressMs = rest >= 0 && set > 0 && set < F.length ? +(F[set].t - F[rest].t).toFixed(1) : null;
  const air = F.filter((f, j) => j >= c0 && (f.bs === 'air') && f.n), on = air.filter((f) => f.n[2] < 1 && Math.abs(f.n[0]) <= 1 && Math.abs(f.n[1]) <= 1);
  out.ballOnScreenPct = air.length ? +(100 * on.length / air.length).toFixed(1) : null;
  out.ballMaxUpNdc = air.length ? Math.max(...air.map((f) => f.n[1])) : null;
  // round 19: where the ball sits on screen in flight (share of the screen height from the top) at 25/50/75/100% of the hang time,
  // as read off the Golf Dreams clips (its chase camera keeps the ball in the lower middle, sliding from ~0.49 to ~0.75)
  if (land >= 0) for (const pc of [25, 50, 75, 100]) { const tt = tC + (F[land].t - tC) * pc / 100, f = F.find((g, j) => j >= c0 && g.t >= tt - 1e-6); if (f && f.n) { out['ballY' + pc] = +((1 - f.n[1]) / 2).toFixed(3); out['ballX' + pc] = +((1 + f.n[0]) / 2).toFixed(3); } }
  // round 19: the camera's turn rate per frame (deg/s, from its drawn orientation, tilt included) from contact to the next address.
  // A smooth move changes it by a few deg/s a frame; a jump of tens of deg/s in one frame reads as a hitch (round 18.1: the flight
  // tilt switched on at 41 deg/s in one frame on a sand wedge, and the look stepped on the first frame after the hold)
  const qa = (i) => { const a = F[i].q, b = F[i - 1].q; if (!a || !b) return 0; const d = Math.min(1, Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3])); return 2 * Math.acos(d) * 180 / Math.PI * hz; };
  const endT = F.length - 1, turn = []; for (let j = c0 + 1; j <= endT; j++) turn.push(qa(j));
  // the change in turn rate between frames, scaled to a 60 fps frame (x hz / 60), split into the shot (contact -> the player can aim)
  // and the move back to the next address (a critically damped spring: it starts turning at its full acceleration)
  const stepIn = (a, b) => { let m = 0, at = null; for (let j = Math.max(1, a); j < Math.min(turn.length, b); j++) { const dd = Math.abs(turn[j] - turn[j - 1]) * hz / 60; if (dd > m) { m = dd; at = ms(c0 + 1 + j); } } return [+m.toFixed(1), at]; };
  const aimJ = aim >= 0 ? aim - (c0 + 1) : turn.length;
  [out.camTurnStepDps, out.camTurnStepAtMs] = stepIn(1, aimJ); [out.camTurnStepBackDps, out.camTurnStepBackAtMs] = stepIn(aimJ, turn.length);
  out.camTurnMaxDps = turn.length ? +Math.max(...turn).toFixed(1) : null;
  let vstep = 0, vAt = null, vBack = 0; for (let j = c0 + 2; j <= endT; j++) { const dv = Math.abs(camV(j) - camV(j - 1)) * hz / 60; if (dv > vstep) { vstep = dv; vAt = ms(j); } if (aim >= 0 && j > aim) vBack = Math.max(vBack, dv); }
  out.camSpeedStepMps = +vstep.toFixed(2); out.camSpeedStepAtMs = vAt; out.camSpeedStepBackMps = +vBack.toFixed(2);   // round 20: where, and in the move back alone
  out.contactToAddressMs = aim >= 0 ? ms(aim) : null;
  // sounds against the events
  const bounceF = []; for (let j = c0 + 1; j < F.length; j++) if (F[j].bn > F[j - 1].bn || (F[j].land && !F[j - 1].land)) bounceF.push(j);
  const lands = r.sounds.filter((x) => /^land/.test(x.s));
  out.firstBounceMs = bounceF.length ? ms(bounceF[0]) : null;
  out.landSoundAfterBounceMs = bounceF.length && lands.length ? +(lands[0].t - F[bounceF[0]].t).toFixed(1) : null;
  out.landSounds = lands.length;
  out.sounds = r.sounds.map((x) => ({ s: x.s, ms: +(x.t - tC).toFixed(1) }));
  out.timers = r.timers;
  out.carryGame = r.shot ? r.shot.carry * 1.0936 : null; out.label = r.shot && r.shot.label;
  return Object.assign(s, out);
}
function analysePutt(r) {
  const s = analyseSwing(r, true); if (s.error) return s;
  const F = r.frames, c0 = r.ci - 1, tC = s.tContact;
  const rest = F.findIndex((f, j) => j >= c0 && f.bs !== 'roll' && f.bs !== 'air');
  const st = F[c0].p, pts = F.slice(c0, rest >= 0 ? rest + 1 : F.length);
  const dist = pts.map((f) => Math.hypot(f.p[0] - st[0], f.p[2] - st[2])), D = dist[dist.length - 1] || 0;
  const v = pts.map((f, j) => (j ? (dist[j] - dist[j - 1]) * r.hz : 0));
  const tAt = (fd) => { const j = dist.findIndex((x) => x >= fd * D); return j >= 0 ? pts[j].t - tC : null; };
  s.rollS = rest >= 0 ? +((F[rest].t - tC) / 1000).toFixed(3) : null;
  s.distFt = +(D * 3.28084).toFixed(2); s.v0 = +Math.max(...v.slice(1, 4)).toFixed(3);
  s.halfDistFrac = s.rollS ? +(tAt(0.5) / 1000 / s.rollS).toFixed(3) : null;
  s.last10S = s.rollS ? +(s.rollS - tAt(0.9) / 1000).toFixed(3) : null;
  // the end of the roll: deceleration over the last 0.5 s and the speed in the last frame that moves
  const n = Math.round(0.5 * r.hz), vv = v.filter((x) => x > 1e-4);
  s.endDecel = vv.length > n ? +((vv[vv.length - n] - vv[vv.length - 1]) / ((n - 1) / r.hz)).toFixed(3) : null;
  s.lastMoveMps = vv.length ? +vv[vv.length - 1].toFixed(3) : null;
  s.profile = pts.filter((_, j) => j % Math.max(1, Math.round(r.hz / 10)) === 0).map((f, j) => [+((f.t - tC) / 1000).toFixed(2), +(dist[j * Math.max(1, Math.round(r.hz / 10))] * 3.28084).toFixed(2)]);
  const aim = F.findIndex((f, j) => j > c0 && f.m === 'aim');
  s.restToAimMs = rest >= 0 && aim >= 0 ? +(F[aim].t - F[rest].t).toFixed(1) : null;
  s.strokeToAimMs = aim >= 0 ? +(F[aim].t - tC).toFixed(1) : null;
  // round 19: Golf Dreams' camera drops behind the ball at the stroke and rides along with it on longer putts; ours stays at the
  // address spot and turns to watch. Share of the ball's travel the camera moves along with it, contact -> rest
  if (rest >= 0) { const c0p = F[c0].c, cr = F[rest].c; s.camTravelShare = D > 0.3 ? +(Math.hypot(cr[0] - c0p[0], cr[2] - c0p[2]) / D).toFixed(2) : null; }
  s.holed = F.some((f) => f.bs === 'holed');
  return s;
}

/* ===================== compare with the reference ===================== */
function compare() {
  let ref = {};
  if (fs.existsSync(opt.ref)) { try { ref = JSON.parse(fs.readFileSync(opt.ref, 'utf8')); } catch (e) { R.error('reference file: ' + e.message); } }
  else R.find('info', 'feel-no-ref', 'no reference file at ' + opt.ref + '; measured only');
  const rows = [], filled = [], needed = [];
  for (const [key, rf] of Object.entries(ref)) {
    if (key.startsWith('_') || !rf || typeof rf !== 'object') continue;
    const variants = [key + '@60', key + '@30', key].filter((k) => M[k]);
    if (rf.value == null) { needed.push(key); continue; }
    filled.push(key);
    if (!variants.length) { rows.push({ key, ref: rf.value, ours: null, note: 'not measured headless' }); continue; }
    for (const k of variants) {
      const ours = M[k].value, tol = rf.tol || 0;
      if (typeof rf.value === 'boolean' || typeof ours === 'boolean') {
        const ok = !!ours === !!rf.value; rows.push({ key: k, ref: rf.value, ours, ok });
        R.find(ok ? 'info' : 'med', 'feel-' + k, `${k}: ours ${ours}, Golf Dreams ${rf.value} (${rf.source})`, { where: k, ours, ref: rf.value }); continue;
      }
      const diff = ours - rf.value, x = tol > 0 ? Math.abs(diff) / tol : (diff === 0 ? 0 : Infinity);
      // round 19: `decision` marks a difference Taylor chose (e.g. round 16.2's continuous camera move): never a bug, shown as info
      const sev = rf.decision ? 'info' : x <= 1 ? 'info' : x <= 2 ? 'low' : x <= 4 ? 'med' : 'high';
      rows.push({ key: k, ref: rf.value, tol, ours, diff: +diff.toFixed(2), sev, decision: rf.decision || undefined });
      R.find(sev, 'feel-' + k, `${k}: ours ${ours} ${M[k].unit || ''}, Golf Dreams ${rf.value} ± ${tol} (${rf.source}${rf.note ? '; ' + rf.note : ''}); ${diff > 0 ? '+' : ''}${diff.toFixed(1)}${rf.decision ? ' — by design: ' + rf.decision : ''}`, { where: k, ours, ref: rf.value, tol, score: x, decision: rf.decision });
    }
  }
  R.metric('compare', rows); R.metric('refFilled', filled); R.metric('refNeeded', needed);
  return { rows, filled, needed, ref };
}

/* ===================== --record: a short clip of our game for feel-extract.py ===================== */
async function record(base) {
  const dir = path.join(o.out, 'rec'); fs.mkdirSync(dir, { recursive: true });
  for (const f of fs.readdirSync(dir)) if (/^f\d+\.png$/.test(f)) fs.unlinkSync(path.join(dir, f));
  const g = await K.openGame(o.site, { sim: true, dpr: 1, W: 393, H: 852 });
  try {
    await g.pg.evaluate(pageLib); await g.pg.evaluate(() => window.__feel.begin());
    // the swing is stepped from Node so each frame can be drawn and captured: same thumb as the tests (full pull, 180 ms flick)
    await g.pg.evaluate(() => {
      const T = window.__tempo, G = T.G, CV = T.CV, sim = window.__sim, HZ = 30;
      const h = G.hole; G.ball.place(h, 0, 0.6); G.ball.state = 'rest'; G.lie = h.surface(0, 0.6); G.club = 0; G.mode = 'aim'; G.shot = G.swing = G.press = G.pendingShot = null; CV.shot = null; CV.phase = 'address'; CV.a = CV.v = CV.b = 0; T.setupClub(0); T.snap();
      for (let i = 0; i < 30; i++) { sim.t += 1000 / HZ; T.tick(1 / HZ, false); }
      const L = T.swingLen(), X = 196, Y = 520, D = L;
      const yAt = (ms) => ms < 600 ? Y + D * (0.5 - 0.5 * Math.cos(Math.PI * ms / 600)) : ms < 700 ? Y + D : Y + D - D * ((ms - 700) / 180) ** 2;
      const ev = (type, x, y) => (type === 'pointerdown' ? document.getElementById('touch') : window).dispatchEvent(new PointerEvent(type, { pointerId: 5, clientX: x, clientY: y, button: 0, bubbles: true, isPrimary: true, pointerType: 'touch' }));
      window.__rec = { i: 0, pre: 12, nt: 1, t0: null, shot0: G.shot, fired: false, ev, yAt, X, events: {}, ft: [] };
      window.__feel.log.length = 0;
    });
    const N = o.quick ? 110 : 150;
    for (let i = 0; i < N; i++) {
      const st = await g.pg.evaluate(() => {
        const T = window.__tempo, G = T.G, sim = window.__sim, R = window.__rec, HZ = 30, i = R.i++;
        if (i === R.pre) { R.t0 = sim.t; R.ev('pointerdown', R.X, 520); R.events.press = i; }
        if (R.t0 != null) {
          const tf = sim.t + 1000 / HZ - R.t0;
          while (R.nt * 1000 / 60 <= tf + 1e-6) { const ts = R.nt * 1000 / 60; R.nt++; if (!R.fired && (G.press || G.swing)) { sim.t = R.t0 + ts; R.ev('pointermove', R.X, R.yAt(ts)); } }
          sim.t = R.t0 + tf;
        } else sim.t += 1000 / HZ;
        T.tick(1 / HZ, true); R.ft[i] = sim.t;
        if (!R.fired && G.mode === 'impact') { R.fired = true; R.ev('pointerup', R.X, 400); }
        const ph = T.CV.phase;
        if (R.events.backStart == null && ph === 'back' && T.CV.a > 0.5) R.events.backStart = i;
        if (R.events.downStart == null && (ph === 'down' || ph === 'commit')) { R.events.downStart = i; R.events.top = i - 1; }
        if (R.events.contact == null && G.shot && G.shot !== R.shot0) R.events.contact = i;
        if (R.events.land == null && G.shot && G.shot !== R.shot0 && G.shot.landed) R.events.land = i;
        if (R.events.rest == null && G.shot && G.shot !== R.shot0 && G.mode === 'settle') R.events.rest = i;
        return { i, mode: G.mode };
      });
      await g.pg.screenshot({ path: path.join(dir, 'f' + String(i).padStart(4, '0') + '.png') });
    }
    const ev = await g.pg.evaluate(() => window.__rec.events);
    // the game's sounds as clicks at the frame each was asked for (headless Chrome has no audio output to record): the strike loud,
    // landings medium, ticks quiet, so the extractor's audio onsets can be checked too
    const snd = await g.pg.evaluate(() => { const R = window.__rec; return window.__feel.log.map((e) => ({ s: e.s, f: R.ft.indexOf(e.t) })).filter((e) => e.f >= 0); });
    const SR = 16000, dur = (N / 30) + 0.5, pcm = new Int16Array(Math.ceil(dur * SR));
    for (const e of snd) {
      const amp = /^impact/.test(e.s) ? 0.8 : /^land|cup|rattle/.test(e.s) ? 0.4 : /tick/.test(e.s) ? 0.08 : 0; if (!amp) continue;
      const k0 = Math.round(e.f / 30 * SR); for (let m = 0; m < 400 && k0 + m < pcm.length; m++) pcm[k0 + m] += Math.round(32767 * amp * Math.exp(-m / 60) * Math.sin(2 * Math.PI * 1800 * m / SR));
    }
    for (let k = 0; k < pcm.length; k++) pcm[k] += Math.round((Math.random() * 2 - 1) * 60);
    const wav = Buffer.alloc(44 + pcm.length * 2); wav.write('RIFF', 0); wav.writeUInt32LE(36 + pcm.length * 2, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(SR, 24); wav.writeUInt32LE(SR * 2, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(pcm.length * 2, 40);
    for (let k = 0; k < pcm.length; k++) wav.writeInt16LE(pcm[k], 44 + 2 * k);
    fs.writeFileSync(path.join(dir, 'sounds.wav'), wav);
    // 30 app frames a second into a 60 fps recording: every frame twice (as a phone records a Low Power Mode page)
    const mp4 = path.join(dir, 'ours-driver.mp4');
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '30', '-i', path.join(dir, 'f%04d.png'), '-i', path.join(dir, 'sounds.wav'), '-vf', 'fps=60,scale=392:852', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', '-c:a', 'aac', '-shortest', mp4]);
    const truth = { clip: 'ours-driver.mp4', recFps: 60, appFps: 30, sounds: snd.map((e) => ({ s: e.s, recFrame: e.f * 2 })), note: 'frame numbers in the 60 fps recording (app frame i shows as recording frames 2i and 2i+1); events are the first app frame showing them', events: {} };
    for (const [k, v] of Object.entries(ev)) truth.events[k] = v * 2;
    fs.writeFileSync(path.join(dir, 'truth.json'), JSON.stringify(truth, null, 1));
    for (const f of fs.readdirSync(dir)) if (/^f\d+\.png$/.test(f)) fs.unlinkSync(path.join(dir, f));
    R.metric('recording', { file: mp4, truth: truth.events });
    // check feel-extract.py on it: the events it finds against the true frames
    try {
      const det = path.join(dir, 'detail.json');
      execFileSync('python3', [path.join(__dirname, 'feel-extract.py'), mp4, '--shot', 'driver_full', '--game', 'ours', '--detail', det, '-o', path.join(dir, 'numbers.json')], { stdio: 'ignore' });
      const D = JSON.parse(fs.readFileSync(det, 'utf8')), got = D.auto_events, cmp = {};
      for (const [k, tk] of [['backswing_start', 'backStart'], ['top', 'top'], ['contact', 'contact']]) cmp[k] = { found: got[k], truth: truth.events[tk] };
      R.metric('extractCheck', { appFps: D.app_fps, events: cmp });
      R.find('info', 'feel-extract-check', `feel-extract.py on our own recording: app ${D.app_fps} fps (truth 30); backswing start frame ${got.backswing_start} (truth ${truth.events.backStart}), contact ${got.contact} (truth ${truth.events.contact}), top ${got.top} (club clock's top ${truth.events.top}; on screen the first ~100 ms of our downswing barely moves, so the visible top is later)`);
    } catch (e) { R.error('feel-extract check: ' + e.message); }
    if (g.errs.length) R.error('record page: ' + g.errs.slice(0, 3).join(' | '));
  } finally { await g.close(); }
}

/* ===================== main ===================== */
(async () => {
  const t0 = Date.now();
  try {
    const eng = engineFlight(); R.metric('engine', { clubs: eng.clubs, putt: eng.putt });
  } catch (e) { R.error(e); }
  let g;
  try {
    g = await K.openGame(o.site, { sim: true });
    await g.pg.evaluate(pageLib);
    const info = await g.pg.evaluate(() => window.__feel.begin());
    R.metric('page', info);
    const FI = await g.pg.evaluate(() => window.__feel.feelInfo()); R.metric('feelConsts', FI);
    put('swing.driver.streak', !!(FI.blur && FI.blur.alpha > 0), 'bool', 'FEEL.blur.alpha > 0 (the streak behind the head, round 9)');
    const table = [];
    for (const hz of opt.fps) {
      // round 19: a fresh page for each frame rate, so the 30 fps pass doesn't inherit the 60 fps pass's state (its saved swings,
      // clock, hole 2 after the hole-out)
      if (hz !== opt.fps[0]) { if (g.errs.length) R.error('page: ' + g.errs.slice(0, 5).join(' | ')); await g.close(); g = await K.openGame(o.site, { sim: true }); await g.pg.evaluate(pageLib); }
      await g.pg.evaluate(() => window.__feel.begin());   // hole 1 again (the hole-out below moves on to hole 2)
      // swing table: every club, pull and flick
      for (const [name, ci] of Object.entries(CLUBS)) for (const pull of PULLS) for (const up of FLICKS) {
        const r = await g.pg.evaluate((q) => window.__feel.swing(q), { ci, pull, up, hold: STD.hold, hz });
        const a = analyseSwing(r, name === 'putter'); a.club = name; table.push(a);
        if (a.error) R.find('high', `feel-noswing-${name}-${hz}`, `${name} at ${hz} fps, pull ${pull}, flick ${up} ms: ${a.error}`, { where: name });
        if (pull === STD.pull && up === STD.up && a.headOffDownPct > 0) R.find('low', `feel-head-off-${name}-${hz}`, `${name} at ${hz} fps: the club head is outside the view in ${a.headOffDownPct}% of downswing frames${a.headOffTop ? ', including the top' : ''} (393x852, Standard camera)`, { where: name });
        if (pull === STD.pull && up === STD.up) {
          const sx = '@' + hz, how = `scripted thumb, full pull, ${STD.hold} ms hold, ${STD.up} ms flick, ${hz} fps`;
          put(`swing.${name}.back_lag_ms${sx}`, a.backLagMs, 'ms', how + ': median time the club trails the thumb in the backswing');
          put(`swing.${name}.transition_ms${sx}`, a.transitionMs, 'ms', how + ': thumb turns at the bottom -> first frame the club comes down');
          put(`swing.${name}.top_hold_ms${sx}`, a.topHoldMs, 'ms', how + ': time the club is within 3% of its top');
          put(`swing.${name}.top_after_park_ms${sx}`, a.topAfterParkMs, 'ms', how + ': thumb parks at the bottom -> club within 3% of its top');
          put(`swing.${name}.head_overshoot_deg${sx}`, a.headOvershootDeg, 'deg', how + ': the head folding past the top (hinge above where it sits at the turn)');
          put(`swing.${name}.up_to_contact_ms${sx}`, a.upToContactMs, 'ms', how + ': thumb starts up -> contact');
          put(`swing.${name}.downswing_ms${sx}`, a.downswingMs, 'ms', how + ': top frame -> contact');
          put(`swing.${name}.downswing_frames${sx}`, a.downswingFrames, 'frames', how + ': frame steps from the top frame to the contact frame');
          put(`swing.${name}.cross_to_contact_ms${sx}`, a.crossToContactMs, 'ms', how + ': thumb crosses the start line -> contact');
          put(`swing.${name}.follow_ms${sx}`, a.followMs, 'ms', how + ': contact -> finish pose');
          put(`swing.${name}.visible_downswing_ms${sx}`, a.visibleDownswingMs, 'ms', how + ': contact minus the time the club head has covered 10% of its on-screen path from the top (what a recording shows)');
          put(`swing.${name}.head_off_screen_down_pct${sx}`, a.headOffDownPct, '%', how + ': downswing frames with the club head outside the view');
          put(`swing.${name}.head_max_px_frame${sx}`, a.headMaxPxFrame, 'px', how + ': biggest head jump on screen between two frames in the downswing (CSS px, 393x852)');
          if (hz === 60 && a.visibleDownswingMs != null) put(`swing.${name}.visible_downswing_frames_gd`, Math.round(a.visibleDownswingMs * 50 / 1000), 'frames', 'visible downswing at Golf Dreams\' measured ~50 fps');
          if (hz === 60 && a.downswingMs != null) put(`swing.${name}.downswing_frames_gd`, Math.round(a.downswingMs * 50 / 1000), 'frames', 'ours at Golf Dreams\' measured ~50 fps: downswing_ms@60 x 50 / 1000');
          put(`swing.${name}.max_jump_deg${sx}`, a.maxJumpDownDeg, 'deg', how + ': biggest club angle change between two frames in the downswing');
          put(`sound.${name}.whoosh_ms${sx}`, a.whooshMs, 'ms', 'whoosh start relative to contact');
          put(`sound.${name}.impact_ms${sx}`, a.impactSoundMs, 'ms', 'strike sound relative to contact (frame of contact)');
        }
        if (name !== 'putter' && pull === 1 && up === FLICKS[0]) put(`swing.${name}.quick_cross_to_contact_ms@${hz}`, a.crossToContactMs, 'ms', `quick ${up} ms flick: thumb crosses -> contact (the commit floor waits)`);
      }
      // a full shot followed to the next address: camera, landing, sounds
      for (const name of ['driver', '7iron', 'wedge']) {
        const r = await g.pg.evaluate((q) => window.__feel.swing(q), { ci: CLUBS[name], pull: 1, up: STD.up, hold: STD.hold, hz, follow: true });
        const a = analyseFollow(r); a.club = name; R.metric(`follow.${name}@${hz}`, a);
        if (a.error) { R.find('high', `feel-nofollow-${name}-${hz}`, `${name} follow at ${hz} fps: ${a.error}`); continue; }
        const sx = '@' + hz;
        put(`camera.${name}.move_ms${sx}`, a.camMoveMs, 'ms', 'contact -> camera position starts moving (> 0.3 m/s)');
        put(`camera.${name}.catch_ms${sx}`, a.camCatchMs, 'ms', 'contact -> camera stops falling behind the ball (horizontal distance stops growing)');
        put(`camera.${name}.ball_on_screen_pct${sx}`, a.ballOnScreenPct, '%', 'share of in-air frames with the ball inside the view');
        put(`camera.${name}.hold_after_rest_ms${sx}`, a.holdAfterRestMs, 'ms', 'ball at rest -> camera leaves for the next address');
        put(`camera.${name}.rest_to_address_ms${sx}`, a.restToAddressMs, 'ms', 'ball at rest -> address camera settled');
        put(`camera.${name}.contact_to_address_ms${sx}`, a.contactToAddressMs, 'ms', 'in game, hole 1 tee: contact -> the player can aim the next shot');
        for (const pc of [25, 50, 75, 100]) put(`camera.${name}.ball_y_${pc}${sx}`, a['ballY' + pc], 'share', `ball on screen at ${pc}% of the hang time: share of the screen height from the top`);
        put(`camera.${name}.turn_max_dps${sx}`, a.camTurnMaxDps, 'deg/s', 'fastest camera turn, contact -> next address settled');
        put(`camera.${name}.turn_step_dps${sx}`, a.camTurnStepDps, 'deg/s', 'biggest change in the camera\'s turn rate between two frames (scaled to a 60 fps frame), contact -> the player can aim: a hitch above ~15');
        put(`camera.${name}.turn_step_back_dps${sx}`, a.camTurnStepBackDps, 'deg/s', 'the same, for the camera\'s move back to the next address');
        put(`camera.${name}.speed_step_mps${sx}`, a.camSpeedStepMps, 'm/s', 'biggest change in the camera\'s speed between two frames (per 60 fps frame)');
        if (a.camTurnStepDps > TURN_STEP_MAX) R.find('med', `feel-cam-hitch-${name}-${hz}`, `${name} at ${hz} fps: the camera's turn rate jumps ${a.camTurnStepDps} deg/s in one frame at ${a.camTurnStepAtMs} ms after contact (smooth moves stay under ${TURN_STEP_MAX})`, { where: name });
        if (a.camTurnStepBackDps > TURN_STEP_MAX) R.find('low', `feel-cam-back-${name}-${hz}`, `${name} at ${hz} fps: the move back to the next address starts turning abruptly (${a.camTurnStepBackDps} deg/s more each frame at ${a.camTurnStepBackAtMs} ms; a spring starts at its full acceleration); Golf Dreams cuts here instead`, { where: name });
        put(`flight.${name}.game_land_ms${sx}`, a.landMs, 'ms', 'in game, hole 1 tee: contact -> landing frame');
        put(`flight.${name}.game_rest_ms${sx}`, a.restMs, 'ms', 'in game: contact -> ball at rest');
        put(`sound.${name}.land_after_bounce_ms${sx}`, a.landSoundAfterBounceMs, 'ms', 'first landing sound relative to the first bounce frame');
      }
      // putts on hole 1's green, aimed 0.5 m beside the pin so they don't drop
      for (const ft of PUTTS_FT) {
        const d = ft / 3.28084, spot = await g.pg.evaluate((d) => window.__feel.greenSpot(d, 0.5), d);
        if (!spot) { R.find('info', `feel-putt-${ft}-nogreen`, `no straight ${ft} ft line on hole 1's green; ${ft} ft putt measured on the engine only`); continue; }
        const pull = Math.sqrt(d / 24) * 1.0;   // puttRoll(p) = 24 m x p^2 on flat ground
        const r = await g.pg.evaluate((q) => window.__feel.swing(q), { ci: CLUBS.putter, pull, up: 250, hold: 100, hz, follow: true, at: { x: spot.x, z: spot.z }, aim: spot.aim });
        const a = analysePutt(r); a.ft = ft; a.slope = spot.slope; R.metric(`putt.${ft}ft@${hz}`, a);
        if (a.error) { R.find('med', `feel-putt-${ft}-${hz}`, `${ft} ft putt at ${hz} fps: ${a.error}`); continue; }
        const sx = '@' + hz;
        put(`putt.${ft}ft.roll_s${sx}`, a.rollS, 's', `in game, hole 1 green (slope ${(spot.slope * 100).toFixed(1)}%): contact -> stop`);
        put(`putt.${ft}ft.stroke_ms${sx}`, a.crossToContactMs, 'ms', 'thumb crosses the start line -> putter meets the ball');
        put(`putt.${ft}ft.rest_to_address_ms${sx}`, a.restToAimMs, 'ms', 'ball stops -> next address');
        put(`putt.${ft}ft.game_dist_ft${sx}`, a.distFt, 'ft', 'in game: distance rolled');
        put(`putt.${ft}ft.stroke_to_address_ms${sx}`, a.strokeToAimMs, 'ms', 'in game: putter meets the ball -> the player can aim again');
        put(`putt.${ft}ft.cam_travel_share${sx}`, a.camTravelShare, 'share', 'camera travel along with the ball / ball travel, contact -> rest (0: the camera stays where it was)');
      }
      // a short putt straight at the pin that drops, then the hole-to-hole transition (card tapped at once)
      {
        let holed = null;
        for (const dd of [0.6, 0.9, 0.45, 1.2]) {
          const spot = await g.pg.evaluate((d) => window.__feel.greenSpot(d, 0), dd); if (!spot) continue;
          const r = await g.pg.evaluate((q) => window.__feel.swing(q), { ci: CLUBS.putter, pull: Math.sqrt((dd + 0.6) / 24), up: 250, hold: 100, hz, follow: true, untilHoled: true, at: { x: spot.x, z: spot.z }, aim: spot.aim });
          if (r.frames.some((f) => f.m === 'holed')) { holed = { r, dd }; break; }
        }
        if (!holed) R.find('low', `feel-holeout-${hz}`, `no short putt dropped on hole 1 at ${hz} fps; cup sound and hole transition not measured`);
        else {
          const r = holed.r, C = r.frames[r.ci - 1], tC = C.t - C.bt * 1000;
          const sinkF = r.frames.find((f) => f.sink), holedF = r.frames.find((f) => f.bs === 'holed' || f.m === 'holed');
          const cup = r.sounds.find((x) => x.s === 'cup');
          const tr = await g.pg.evaluate(() => window.__feel.transition());
          const a = { dd: holed.dd, tContact: tC, dropMs: sinkF ? sinkF.t - tC : null, holedMs: holedF ? holedF.t - tC : null, cupSoundMs: cup ? cup.t - tC : null, transition: tr, timers: r.timers };
          R.metric(`holeout@${hz}`, a);
          const sx = '@' + hz;
          if (cup && sinkF) put(`sound.cup_after_drop_ms${sx}`, cup.t - sinkF.t, 'ms', 'cup sound relative to the first frame of the drop');
          const chime = r.timers.find((x) => /Snd\.play\(sound\)/.test(x.src));
          if (chime) put(`sound.score_after_holed_ms${sx}`, chime.ms, 'ms', 'score chime: setTimeout delay after the hole-out (real time)');
          if (tr.card != null) put(`camera.holed_to_card_ms${sx}`, tr.card, 'ms', 'ball holed -> score card (in game, from the end of the putt run)');
          if (tr.aim != null && tr.intro != null) { put(`camera.next_hole_intro_ms${sx}`, tr.aim - tr.intro, 'ms', 'card tapped -> next hole address (intro fly-in)'); put(`camera.hole_transition_ms${sx}`, tr.aim, 'ms', 'ball holed -> next hole address, card tapped at once'); }
        }
      }
    }
    R.metric('swingTable', table);
    // frame pacing: the downswing at 30 against 60 fps, every club and flick (full pull)
    if (opt.fps.length > 1) for (const name of Object.keys(CLUBS)) for (const up of FLICKS) {
      const a60 = table.find((x) => x.club === name && x.hz === 60 && x.pull === 1 && x.up === up), a30 = table.find((x) => x.club === name && x.hz === 30 && x.pull === 1 && x.up === up);
      if (!a60 || !a30 || a60.error || a30.error) continue;
      const f = R.find('info', `feel-frames-${name}-${up}`, `${name}, ${up} ms flick: downswing ${a60.downswingFrames} frames at 60 fps, ${a30.downswingFrames} at 30 (${a60.downswingMs} / ${a30.downswingMs} ms); biggest jump ${a60.maxJumpDownDeg} / ${a30.maxJumpDownDeg} deg`, { where: name });
      if (name !== 'putter' && a30.downswingFrames < 6) { f.sev = 'med'; f.what += ' — under 6 frames at 30 fps reads as a jump'; }
      else if (name !== 'putter' && a30.maxJumpDownDeg > 90) { f.sev = 'low'; f.what += ' — one frame at 30 fps turns the club more than 90 deg (round 9 got a quick flick to 69)'; }
    }
    if (g.errs.length) R.error('page: ' + g.errs.slice(0, 5).join(' | '));
  } catch (e) { R.error(e); }
  finally { if (g) await g.close(); }
  if (opt.record) { try { await record(); } catch (e) { R.error(e); } }
  // the numbers round 9 read off the clips of OUR game on the phone (Low Power Mode): not measurable headless
  R.find('info', 'feel-phone-fps', 'phone frame rate cannot be measured headless: round 9 clips showed our page at a steady 30 fps in Low Power Mode, Golf Dreams about 50 (an installed app). Record both with Low Power Mode off (RECORDINGS.md)');
  R.metric('measured', M);
  const cmp = compare();
  R.metric('seconds', Math.round((Date.now() - t0) / 1000));
  const rep = R.write();
  // a readable table of every measurement next to the report
  const L = ['# Feel measurements', '', `Build ${rep.build.hash} (${rep.build.label}). Reference: ${path.relative(K.REPO, opt.ref)} (${cmp.filled.length} filled, ${cmp.needed.length} needed).`, '',
    '| key | ours | unit | Golf Dreams | how |', '|---|---|---|---|---|'];
  for (const k of Object.keys(M).sort()) { const base = k.replace(/@\d+$/, ''), rf = cmp.ref[base]; L.push(`| ${k} | ${M[k].value} | ${M[k].unit || ''} | ${rf ? (rf.value == null ? 'needed' : rf.value + ' ± ' + rf.tol + (rf.decision ? ' (by design)' : '')) : '–'} | ${M[k].how || ''} |`); }
  fs.writeFileSync(path.join(o.out, 'measurements.md'), L.join('\n') + '\n');
})();
