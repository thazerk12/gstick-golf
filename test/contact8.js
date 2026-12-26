// Round 8 Task 1: contact, frame by frame. Real gesture at 60 Hz on a simulated clock. For the 12 frames from contact: how far the
// club and ball move (real time all the way through?), DOM changes, new particles, new meshes, popup, and the camera's lurch
// (largest change of its speed in one frame, m/s) and zoom. Also the peak shaft bend, how long the shaft rings, and any circle drawn
// (arc calls on the overlay and the course ring) while aiming, pulling and putting.
// usage: node test/contact8.js <page.html> <out.json>
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const path = require('path'), fs = require('fs');
const SRC = path.resolve(process.argv[2] || path.join(__dirname, '../tempo-golf.html')), OUTF = process.argv[3] || '/tmp/contact8.json';
(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1194/chrome-linux/chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })).newPage();
  const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/ERR_|Failed to load/.test(m.text())) errs.push(m.text()); });
  await page.addInitScript(() => { const real = performance.now.bind(performance); window.__sim = { on: false, t: 0 }; performance.now = () => (window.__sim.on ? window.__sim.t : real()); });
  await page.route('**/three.min.js', r => r.fulfill({ path: path.join(__dirname, '../three.min.js'), contentType: 'application/javascript' }));
  await require('./fontroute')(page);
  const f = path.join(path.dirname(OUTF), 'c8_' + path.basename(path.dirname(SRC)) + '.html');
  fs.writeFileSync(f, '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body>' + fs.readFileSync(SRC, 'utf8') + '</body></html>');
  await page.goto('file://' + f);
  await page.waitForFunction(() => window.__tempo && window.__tempo.G.mode === 'menu', null, { timeout: 180000 });
  const res = await page.evaluate(() => {
    const T = window.__tempo, G = T.G, CV = T.CV, E = T.E, sim = window.__sim, cam = T.cam, out = [];
    T.save().seenHow = true; T.save().shots = 99; T.startRound({ kind: 'quick', seed: 'sim-b', tier: 4, course: 0 }); G.manual = true;
    sim.base = performance.now(); sim.t = sim.base; sim.on = true; let k = 0; const tick = () => { k++; sim.t = sim.base + k * 1000 / 60; T.tick(1 / 60, false); };
    const ev = (type, x, y) => (type === 'pointerdown' ? document.getElementById('touch') : window).dispatchEvent(new PointerEvent(type, { pointerId: 5, clientX: x, clientY: y, button: 0, bubbles: true, isPrimary: true, pointerType: 'touch' }));
    let dom = 0; const mo = new MutationObserver(() => {}); mo.observe(document.body, { childList: true, subtree: true, attributes: true, characterData: true });
    let arcs = 0; const cp = CanvasRenderingContext2D.prototype, a0 = cp.arc; cp.arc = function (x, y, r, s, e) { if (Math.abs(e - s) > 6) arcs++; return a0.apply(this, arguments); }; const cl = cp.clip; let clips = 0; cp.clip = function () { clips++; return cl.apply(this, arguments); };
    const h = G.hole, scene = T.ballMesh.parent; let parts = null; scene.children.forEach(o => { if (o.isInstancedMesh) parts = o; });
    const ringMesh = scene.children.filter(o => o.isMesh && o.material && o.material.color && o.material.color.getHex && o.material.color.getHex() === 0xf4c531);
    for (const [name, ci, x, z, pull] of [['driver', 0, 0, 0.6, 1], ['7-iron', 5, 0, 0.6, 1], ['wedge 40%', 8, 0, 0.6, 0.48], ['putt', 12, null, null, 0.4]]) {
      let X0 = x, Z0 = z; if (x == null) for (let a = 0; a < 72; a++) { const t = a / 11.46, px = h.pin.x + Math.sin(t) * 5, pz = h.pin.z + Math.cos(t) * 5; if (h.greenQ(px, pz) < 0.95) { X0 = px; Z0 = pz; break; } }
      G.ball.place(h, X0, Z0); G.ball.state = 'rest'; G.lie = h.surface(X0, Z0); G.club = ci; G.strokes = 0; G.mode = 'aim'; G.swing = G.press = G.pendingShot = G.shot = null; G.camYaw = null; G.camLock = false; G.aim = Math.atan2(h.pin.x - X0, h.pin.z - Z0);
      Object.assign(CV, { a: 0, v: 0, b: 0, phase: 'address', t: 0, alpha: 0, alphaT: 0, shot: null, hit: false, bend: 0, bendV: 0, flexInit: false }); T.setupClub(ci); for (let i = 0; i < 200; i++) tick();
      arcs = 0; let ringSeen = 0; const seeRing = () => { if (ringMesh.some(m => m.visible)) ringSeen++; };
      T.G.beamT = 0; tick(); seeRing(); const beamRing = ringSeen; ringSeen = 0;
      const L = T.swingLen(), Y0 = 470, D = L * pull; ev('pointerdown', 195, Y0); let card = '', bmax = 0; clips = 0;
      for (let i = 1; i <= 27; i++) { ev('pointermove', 195, Math.round(Y0 + D * (1 - Math.pow(1 - i / 27, 2)))); tick(); seeRing(); bmax = Math.max(bmax, Math.abs(CV.bend)); } card = document.getElementById('lieChip').innerText.replace(/\s+/g, ' ');
      const pullArcs = arcs + clips;
      const n = 12, fr = []; let pv = null, prevParts = parts.count, prevKids = T.world.group.children.length, lastB = null, lastA = null, cont = -1, vis0 = document.getElementById('toast').classList.contains('show'); mo.takeRecords();
      let pp = cam.pos.clone(), pfov = cam.fov;
      for (let i = 1; i < 120; i++) { if (G.swing || G.press) ev('pointermove', 195, Math.round(Y0 + D - D * Math.pow(i / n, 2)));
        const a = CV.a + CV.b, bx = G.bd.x, by = G.bd.y, bz = G.bd.z; tick(); bmax = Math.max(bmax, Math.abs(CV.bend));
        if (cont < 0 && G.mode === 'flight') cont = i;
        const v = cam.pos.clone().sub(pp).multiplyScalar(60); pp = cam.pos.clone(); const recs = mo.takeRecords().length, on = document.getElementById('toast').classList.contains('show');
        if (cont >= 0) fr.push({ f: i - cont, club: +Math.abs(CV.a + CV.b - a).toFixed(1), ball: +Math.hypot(G.bd.x - bx, G.bd.y - by, G.bd.z - bz).toFixed(3), dom: recs, parts: Math.max(0, parts.count - prevParts), mesh: T.world.group.children.length - prevKids, popup: on, camDv: pv ? +v.clone().sub(pv).length().toFixed(2) : 0, fov: +(cam.fov - pfov).toFixed(2), ts: T.state().timeScale, bend: +(CV.bend * 1000).toFixed(0) });
        pv = v; prevParts = parts.count; prevKids = T.world.group.children.length; pfov = cam.fov; if (cont >= 0 && i - cont > 60) break; }
      ev('pointerup', 195, Y0 - 40);
      const ring = fr.filter(r => Math.abs(r.bend) > 10).map(r => r.f).pop();
      out.push({ name, card, circlesWhileAiming: beamRing, circlesWhilePulling: pullArcs, peakBendMm: +(bmax * 1000).toFixed(0), shaftStillAfterMs: ring == null ? 0 : Math.round((ring + 1) * 1000 / 60), minTimeScale: Math.min(...fr.map(r => r.ts)), maxCamDv: Math.max(...fr.map(r => r.camDv)), maxCamDvAt: fr.reduce((m, r) => r.camDv > m.camDv ? r : m).f, maxFov: Math.max(...fr.map(r => Math.abs(r.fov))), frames: fr.slice(0, 12) });
      for (let i = 0; i < 3000 && G.mode !== 'aim' && G.mode !== 'card'; i++) tick(); if (G.mode === 'card') break;
    }
    return out;
  });
  fs.writeFileSync(OUTF, JSON.stringify({ rows: res, errors: errs }, null, 1));
  for (const r of res) { const { frames, ...o } = r; console.log(JSON.stringify(o)); for (const q of frames) console.log('   +' + String(q.f).padEnd(3) + ' club ' + String(q.club).padStart(5) + '°  ball ' + q.ball.toFixed(3) + ' m  dom ' + String(q.dom).padStart(3) + '  bits ' + String(q.parts).padStart(3) + '  mesh ' + q.mesh + '  popup ' + (q.popup ? 'on ' : 'off') + '  time x' + q.ts.toFixed(2) + '  cam dv ' + q.camDv); }
  if (errs.length) console.log('errors', errs);
  await browser.close();
})();
