// Round 8 Task 4: why putting looks choppy. Real gesture, frames stepped by hand at 60 Hz on a simulated clock, so nothing here
// is frame drops: whatever jumps in this log jumps on a phone holding a perfect 60 fps. Per frame of the stroke and the roll it
// logs the putter, the ball and a fixed point (the cup) on screen, how far the ball's texture turns, and the ball's state.
//   cam jerk   : largest frame-to-frame change of the cup's on-screen speed (px/frame^2): the camera lurching
//   ball jerk  : the same for the ball while it rolls
//   turn       : the ball's drawn turn per frame (deg); past 90 the markings strobe, near 180 they run backwards
//   lag        : ms from the finger crossing the start line to the ball moving; club/ball: putter head speed / ball speed at contact
//   air        : frames of the roll the engine had the ball off the ground
// usage: node test/puttsmooth8.js <page.html> <out.json>
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const path = require('path'), fs = require('fs');
const SRC = path.resolve(process.argv[2] || path.join(__dirname, '../tempo-golf.html')), OUTF = process.argv[3] || '/tmp/puttsmooth8.json';
(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1194/chrome-linux/chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })).newPage();
  const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/ERR_|Failed to load/.test(m.text())) errs.push(m.text()); });
  await page.addInitScript(() => { const real = performance.now.bind(performance); window.__sim = { on: false, t: 0 }; performance.now = () => (window.__sim.on ? window.__sim.t : real()); });
  await page.route('**/three.min.js', r => r.fulfill({ path: path.join(__dirname, '../three.min.js'), contentType: 'application/javascript' }));
  await require('./fontroute')(page);
  const f = path.join(path.dirname(OUTF), 'ps8_' + path.basename(path.dirname(SRC)) + '.html');
  fs.writeFileSync(f, '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"></head><body>' + fs.readFileSync(SRC, 'utf8') + '</body></html>');
  await page.goto('file://' + f);
  await page.waitForFunction(() => window.__tempo && window.__tempo.G.mode === 'menu', null, { timeout: 180000 });
  const res = await page.evaluate(() => {
    const T = window.__tempo, G = T.G, CV = T.CV, E = T.E, sim = window.__sim, cam = T.camera, V = THREE.Vector3;
    T.save().seenHow = true; T.save().shots = 99; T.save().settings.cam = 'std';
    T.startRound({ kind: 'quick', seed: 'sim-b', tier: 4, course: 0 }); G.manual = true;
    sim.base = performance.now(); sim.t = sim.base; sim.on = true; let k = 0;
    const tick = () => { k++; sim.t = sim.base + k * 1000 / 60; T.tick(1 / 60, false); };
    const ev = (type, x, y) => (type === 'pointerdown' ? document.getElementById('touch') : window).dispatchEvent(new PointerEvent(type, { pointerId: 5, clientX: x, clientY: y, button: 0, bubbles: true, isPrimary: true, pointerType: 'touch' }));
    const h = G.hole, P = E.CLUBS.length - 1, scr = (x, y, z) => { const v = new V(x, y, z).project(cam); return [(v.x * 0.5 + 0.5) * innerWidth, (0.5 - v.y * 0.5) * innerHeight]; };
    const rows = [];
    for (const d of [2, 5, 7]) for (const past of [0.4, 2.5]) for (const T0 of [150, 300]) {
      let s = null; for (let a = 0; a < 144 && !s; a++) { const t = a * Math.PI / 72, x = h.pin.x + Math.sin(t) * d, z = h.pin.z + Math.cos(t) * d; if (h.surface(x, z) === E.S.GREEN && h.greenQ(x, z) < 0.95) s = { x, z }; }
      if (!s) { rows.push({ d, past, skip: 'no spot' }); continue; }
      G.ball.place(h, s.x, s.z); G.ball.state = 'rest'; G.lie = 4; G.club = P; G.strokes = 0; G.sinkS = null; G.mode = 'aim'; G.swing = G.press = G.pendingShot = G.shot = null; G.camYaw = null; G.camLock = false;
      G.aim = Math.atan2(h.pin.x - s.x, h.pin.z - s.z) + 0.12;   // aimed past the cup's edge, so the whole roll is seen
      T.stepClub && Object.assign(CV, { a: 0, v: 0, b: 0, phase: 'address', t: 0, alpha: 0, alphaT: 0, shot: null, hit: false, bend: 0, bendV: 0, flexInit: false }); T.setupClub(P);
      for (let i = 0; i < 200; i++) tick();
      const X = 195, Y0 = 480, D = T.swingLen() * T.puttPull(d + past), up = T0 / 1000, fr = [], q0 = T.ballMesh.quaternion.clone();
      const snap = () => { cam.updateMatrixWorld(); const b = G.ball, bm = T.ballMesh, c = scr(h.pin.x, h.pin.y, h.pin.z), bs = scr(bm.position.x, bm.position.y, bm.position.z), turn = 2 * Math.acos(Math.min(1, Math.abs(q0.dot(bm.quaternion)))) * 180 / Math.PI; q0.copy(bm.quaternion);
        fr.push({ mode: G.mode, phase: CV.phase, a: CV.a, cup: c, ball: bs, turn, st: b.state, v: Math.hypot(b.vx, b.vz), wx: bm.position.x, wz: bm.position.z }); };
      ev('pointerdown', X, Y0);
      for (let i = 1; i <= 24; i++) { ev('pointermove', X, Math.round(Y0 + D * (1 - Math.pow(1 - i / 24, 2)))); tick(); snap(); }
      for (let i = 0; i < 6; i++) { ev('pointermove', X, Math.round(Y0 + D)); tick(); snap(); }
      const n = Math.round(up * 60); let cross = null, move = null;
      for (let i = 1; i < n + 40 && G.mode !== 'flight'; i++) { const y = Math.round(Y0 + D - D * Math.pow(i / n, 2)); if (G.swing || G.press) ev('pointermove', X, y); if (cross == null && G.mode === 'impact') cross = fr.length; tick(); snap(); }
      move = fr.length - 1; ev('pointerup', X, Y0 - 30);
      for (let i = 0; i < 900 && G.mode === 'flight'; i++) { tick(); snap(); }
      const roll = fr.slice(move), jerk = (key, a, b, ax) => { let m = 0, at = 0; for (let i = Math.max(2, a); i < b; i++) { const j = Math.abs(fr[i][key][ax] - 2 * fr[i - 1][key][ax] + fr[i - 2][key][ax]); if (j > m) { m = j; at = i; } } return { m: +m.toFixed(2), at: at - move }; };
      const onScreenEnd = fr.length - 2, aRad = Math.PI / 180 * T.clubModels[P].sp.rArm;
      const vHead = move > 1 ? Math.abs(fr[move].a - fr[move - 1].a) * 60 * Math.PI / 180 * (T.clubModels[P].sp.rArm + T.clubModels[P].sp.Ls) : 0;
      let jumpA = 0; for (let i = 2; i <= move + 12 && i < fr.length; i++) jumpA = Math.max(jumpA, Math.abs(fr[i].a - 2 * fr[i - 1].a + fr[i - 2].a));
      rows.push({ d, past, upMs: T0, lagMs: cross == null ? null : +((move - cross + 1) * 1000 / 60).toFixed(0), vBall: +fr[move].v.toFixed(2), vHead: +vHead.toFixed(2), puttJerkDeg: +jumpA.toFixed(2),
        camJerkContact: jerk('cup', move - 1, Math.min(move + 30, onScreenEnd), 1), camJerkLater: jerk('cup', move + 30, onScreenEnd, 1), ballJerk: jerk('ball', move + 1, onScreenEnd, 1),
        maxTurn: +Math.max(...roll.map(r => r.turn)).toFixed(0), framesTurnOver90: roll.filter(r => r.turn > 90).length, framesTurnOver30: roll.filter(r => r.turn > 30).length, rollFrames: roll.length, airFrames: roll.filter(r => r.st === 'air').length,
        cupY: roll.filter((r, i) => i < 40 && i % 4 === 0).map(r => +r.cup[1].toFixed(0)), ballY: roll.filter((r, i) => i < 40 && i % 4 === 0).map(r => +r.ball[1].toFixed(0)) });
      for (let i = 0; i < 200 && G.mode !== 'aim'; i++) tick();
    }
    return rows;
  });
  fs.writeFileSync(OUTF, JSON.stringify({ rows: res, errors: errs }, null, 1));
  for (const r of res) console.log(JSON.stringify(r));
  if (errs.length) console.log('errors', errs);
  await browser.close();
})();
