// round 10: what the thumb's direction, an overswing, a long hold and a quick flick do to the shot, through the real gesture code.
// Angles are from straight up, + right: back = the pull line, up = the flick. The first four are the ones read off the owner's phone clips.
// usage: node test/thumb10.js <page.html>
const { chromium } = require('playwright'), path = require('path');
(async () => {
  const br = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), pg = await (await br.newContext({ viewport: { width: 393, height: 852 }, hasTouch: true, isMobile: true })).newPage(), errs = [];
  pg.on('pageerror', (e) => errs.push(e.message));
  await pg.addInitScript(() => { const real = performance.now.bind(performance); window.__sim = { on: false, t: 0 }; performance.now = () => window.__sim.on ? window.__sim.t : real(); });
  await pg.route(/^https?:/, (r) => /three\.min/.test(r.request().url()) ? r.fulfill({ path: path.join(__dirname, '../three.min.js'), contentType: 'application/javascript' }) : r.abort());
  await pg.goto('file://' + path.resolve(process.argv[2])); await pg.waitForFunction(() => window.__tempo && window.__tempo.G.mode === 'menu', null, { timeout: 60000 });
  const out = await pg.evaluate(() => {
    const T = __tempo, G = T.G, CV = T.CV, E = T.E, sim = __sim; T.save().seenHow = true; T.startRound({ kind: 'quick', seed: 'fluid', tier: 2, course: 0 }); G.manual = true; sim.t = performance.now(); sim.on = true;
    const base = sim.t; let k = 0; const step = () => { k++; sim.t = base + k * 1000 / 60; T.tick(1 / 60, false); };
    const ev = (type, x, y) => (type === 'pointerdown' ? document.getElementById('touch') : window).dispatchEvent(new PointerEvent(type, { pointerId: 5, clientX: x, clientY: y, button: 0, bubbles: true, isPrimary: true, pointerType: 'touch' }));
    for (let i = 0; i < 300; i++) { G.timer = 9; step(); }
    const h = G.hole, D = Math.PI / 180; h.wind.speed = 0; let last = null;
    const swing = (ci, pull, back, up, hold, ms) => {
      G.ball.place(h, 0, 0.6); G.ball.state = 'rest'; G.lie = 0; G.lie = h.surface(0, 0.6); G.club = ci; G.mode = 'aim'; G.shot = G.swing = G.press = G.pendingShot = null; CV.shot = null; CV.phase = 'address'; CV.a = CV.v = CV.b = 0; T.setupClub(ci); T.snap(); for (let i = 0; i < 30; i++) step();
      const L = T.swingLen() * pull, X = 200, Y = 500, xl = X + L * Math.tan(back * D), t0 = 600 + hold; ev('pointerdown', X, Y); const m0 = G.shot; let pw = 0;
      for (let i = 1; i < 400 && G.shot === m0; i++) { const t = i * 1000 / 60, u = t < 600 ? 0.5 - 0.5 * Math.cos(Math.PI * t / 600) : t < t0 ? 1 : 1 - ((t - t0) / ms) ** 2; if (G.swing || G.press) ev('pointermove', t < t0 ? X + (xl - X) * u : xl + L * (1 - u) * Math.tan(up * D), Y + L * u); step(); }
      const s = G.shot, b = new E.Ball(), sp = E.shotParams(E.CLUBS[ci], 1, 0, 1), v = G.ball, q = []; if (!s || s === m0) return null;
      // carry on flat ground from the ball's launch
      const V = [v.vx, v.vy, v.vz], a = G.aim; b.place(E.FLAT, 0, 0); Object.assign(b, { state: v.state, vx: V[0], vy: V[1], vz: V[2] }); for (const n of ['wx', 'wy', 'wz', 'spin', 'side']) if (n in v) b[n] = v[n];
      const dir = (Math.atan2(V[0], V[2]) - a) / D; let n = 0; while (!b.landed && n++ < 20000 && b.state === 'air') b.step(E.FLAT, E.DT, q);
      const f = b.x * Math.sin(a) + b.z * Math.cos(a), l = b.x * Math.cos(a) - b.z * Math.sin(a);
      G.mode = 'aim'; return { label: s.label, dev: s.dev, power: s.power, startR: -dir, right: -l * 1.0936, carry: f * 1.0936 };
    };
    const run = (name, n, ...a) => { const R = []; for (let i = 0; i < n; i++) { const r = swing(...a); if (r) R.push(r); } const m = (k) => R.reduce((s, r) => s + r[k], 0) / R.length, sd = Math.sqrt(R.reduce((s, r) => s + (r.right - m('right')) ** 2, 0) / R.length); return { name, label: R[0].label, dev: +m('dev').toFixed(2), power: Math.round(m('power') * 100), startRightDeg: +m('startR').toFixed(1), landRightYd: +m('right').toFixed(1), spreadYd: +sd.toFixed(1), carryYd: Math.round(m('carry')) }; };
    const o = [];
    for (const [b, u] of [[2, -7], [6, -9], [4, -7], [9, -8]]) { o.push(run(`driver, clip ${b}R/${-u}L`, 1, 0, 1, b, u, 100, 180)); o.push(run(`same, overswing`, 12, 0, 1.12, b, u, 100, 180)); }
    for (const u of [0, -6, -12, -20, 6, 12, 20]) for (const c of [0, 5, 10]) o.push(run(`${['driver', 0, 0, 0, 0, '7-iron', 0, 0, 0, 0, 'wedge'][c]}, straight pull, flick ${u}`, 1, c, 1, 0, u, 100, 220));
    for (const hold of [100, 600, 1200, 2500, 4000]) o.push(run(`driver, held ${hold} ms`, 1, 0, 1, 0, 0, hold, 180));
    for (const ms of [80, 130, 180, 300, 450, 700]) o.push(run(`driver, flick ${ms} ms`, 1, 0, 1, 0, 0, 100, ms));
    return o;
  });
  console.table(out); console.log('errors', errs); await br.close();
})();
