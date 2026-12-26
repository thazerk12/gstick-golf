// round 9: how fluid the swing is. A scripted thumb (eased pull, short hold, accelerating flick) on the real gesture code, 60 frames a second.
// Reports: how far the club trails the thumb in the backswing, degrees and px the club head moves per frame, how unevenly, drawn blur.
// usage: node test/fluid9.js <page.html> [out.json] [frames per second: 60; 30 is an iPhone in Low Power Mode]
const { chromium } = require('playwright'), path = require('path'), fs = require('fs');
(async () => {
  const br = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), pg = await (await br.newContext({ viewport: { width: 393, height: 852 }, hasTouch: true, isMobile: true })).newPage(), errs = [];
  pg.on('pageerror', (e) => errs.push(e.message));
  await pg.addInitScript(() => { const real = performance.now.bind(performance); window.__sim = { on: false, t: 0 }; performance.now = () => window.__sim.on ? window.__sim.t : real(); });
  await pg.route(/^https?:/, (r) => /three\.min/.test(r.request().url()) ? r.fulfill({ path: path.join(__dirname, '../three.min.js'), contentType: 'application/javascript' }) : r.abort());
  await pg.goto('file://' + path.resolve(process.argv[2])); await pg.waitForFunction(() => window.__tempo && window.__tempo.G.mode === 'menu', null, { timeout: 60000 });
  const res = await pg.evaluate((HZ) => {
    const T = window.__tempo, G = T.G, CV = T.CV, sim = window.__sim, rows = []; T.save().seenHow = true; T.startRound({ kind: 'quick', seed: 'fluid', tier: 2, course: 0 }); G.manual = true; sim.t = performance.now(); sim.on = true;
    const base = sim.t; let k = 0; const step = () => { k++; sim.t = base + k * 1000 / HZ; T.tick(1 / HZ, false); };
    const ev = (type, x, y) => (type === 'pointerdown' ? document.getElementById('touch') : window).dispatchEvent(new PointerEvent(type, { pointerId: 5, clientX: x, clientY: y, button: 0, bubbles: true, isPrimary: true, pointerType: 'touch' }));
    for (let i = 0; i < 300; i++) { G.timer = 9; step(); }
    const h = G.hole, V = T.world.group.position.constructor;
    for (const [name, ci] of [['driver', 0], ['7-iron', 5], ['wedge', 10]]) for (const [pull, up] of [[1, 100], [1, 180], [1, 300], [0.5, 180]]) {
      G.ball.place(h, 0, 0.6); G.ball.state = 'rest'; G.lie = h.surface(0, 0.6); G.club = ci; G.mode = 'aim'; G.shot = null; G.swing = null; G.press = null; G.pendingShot = null; CV.shot = null; CV.phase = 'address'; CV.a = CV.v = CV.b = 0; T.setupClub(ci); T.snap(); for (let i = 0; i < 60; i++) step();
      const L = T.swingLen(), X = 196, Y = 520, D = L * pull, fr = [], t0 = k; ev('pointerdown', X, Y);
      const yAt = (ms) => ms < 600 ? Y + D * (0.5 - 0.5 * Math.cos(Math.PI * ms / 600)) : ms < 700 ? Y + D : Y + D - D * ((ms - 700) / up) ** 2; let hit = -1, lag = [];
      for (let i = 1; i < 130; i++) {
        const ms = i * 1000 / HZ; if (G.press || G.swing) ev('pointermove', X, yAt(ms)); const m0 = G.shot; step();
        T.clubModels[ci].flex.tip.updateWorldMatrix(true, false); const p = new V().setFromMatrixPosition(T.clubModels[ci].flex.tip.matrixWorld); T.camera.updateMatrixWorld(); p.project(T.camera);
        if (hit < 0 && G.shot && G.shot !== m0) hit = i; fr.push({ ab: CV.a + CV.b, a: CV.a, x: (p.x + 1) * 196.5, y: (1 - p.y) * 426, ph: CV.phase });
        if (ms > 100 && ms < 550) lag.push(ms - 600 / Math.PI * Math.acos(1 - 2 * Math.min(1, Math.max(0, CV.a / CV.spec.aTop / pull))));
      }
      const d = fr.map((f, i) => i ? Math.abs(f.ab - fr[i - 1].ab) : 0), px = fr.map((f, i) => i ? Math.hypot(f.x - fr[i - 1].x, f.y - fr[i - 1].y) : 0), j = d.map((v, i) => i > 1 ? Math.abs(v - 2 * d[i - 1] + d[i - 2]) : 0), n = (a, b) => Math.max(...d.slice(a, b));
      let end = hit; while (end < 129 && d[end] > 0.3) end++; const total = fr[hit] ? Math.max(...fr.slice(hit).map((f) => Math.abs(f.ab))) : 0; let half = hit; while (half < 129 && Math.abs(fr[half].ab) < total / 2) half++;
      rows.push({ name, pull, up, lagMs: Math.round(lag.sort((a, b) => a - b)[lag.length >> 1]), top: Math.round(Math.max(...fr.map((f) => f.ab))), downFrames: hit - Math.max(1, fr.findIndex((f) => f.ph === 'down')), afterCross: Math.round(hit * 1000 / HZ - 700 - up), degDown: Math.round(n(Math.round(0.71 * HZ), hit + 1)), degThrough: Math.round(n(hit + 1, 129)), halfThroughFrames: half - hit, throughFrames: end - hit, jerkBack: +Math.max(...j.slice(3, Math.round(0.69 * HZ))).toFixed(2) });
    }
    return rows;
  }, +process.argv[4] || 60);
  console.table(res); console.log('errors', errs); if (process.argv[3]) fs.writeFileSync(process.argv[3], JSON.stringify(res)); await br.close();
})();
