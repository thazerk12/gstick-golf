// Round 8 Task 4: what a putting frame costs. JS time per frame (6x CPU throttle), garbage made per frame, how often the
// collector ran, and draw calls / triangles / software-GPU render time, for the putting roll against a full shot's flight and address.
// The render times are SwiftShader (a software GPU): only the ratios between the rows mean anything.
// usage: node test/puttcost8.js <page.html> <out.json>
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const path = require('path'), fs = require('fs');
const SRC = path.resolve(process.argv[2] || path.join(__dirname, '../tempo-golf.html')), OUTF = process.argv[3] || '/tmp/puttcost8.json';
(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1194/chrome-linux/chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--enable-precise-memory-info', '--js-flags=--expose-gc'] });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }), page = await ctx.newPage();
  await page.route('**/three.min.js', r => r.fulfill({ path: path.join(__dirname, '../three.min.js'), contentType: 'application/javascript' }));
  await require('./fontroute')(page);
  const f = path.join(path.dirname(OUTF), 'pc8_' + path.basename(path.dirname(SRC)) + '.html');
  fs.writeFileSync(f, '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body>' + fs.readFileSync(SRC, 'utf8') + '</body></html>');
  await page.goto('file://' + f);
  await page.waitForFunction(() => window.__tempo && window.__tempo.G.mode === 'menu', null, { timeout: 180000 });
  await page.evaluate(() => { const T = window.__tempo; T.save().seenHow = true; T.save().shots = 99; T.startRound({ kind: 'quick', seed: 'sim-b', tier: 4, course: 0 }); T.G.manual = true; for (let i = 0; i < 400; i++) T.tick(1 / 60, false); T.tick(1 / 60, true); });
  const cdp = await ctx.newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
  const res = await page.evaluate(() => {
    const T = window.__tempo, G = T.G, E = T.E, h = G.hole, R = T.renderer, scene = T.ballMesh.parent, gl = R.getContext(), px = new Uint8Array(4), out = [];
    const q = (a, f) => +a.slice().sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(f * a.length))].toFixed(2);
    const measure = (name, n, cond) => {
      if (window.gc) window.gc(); const js = []; let made = 0, drops = 0, m = performance.memory.usedJSHeapSize, k = 0;
      for (; k < n && cond(); k++) { const t = performance.now(); T.tick(1 / 60, false); js.push(performance.now() - t); const m2 = performance.memory.usedJSHeapSize; if (m2 < m) drops++; else made += m2 - m; m = m2; }
      const rn = []; for (let i = 0; i < 6; i++) { gl.finish(); const t = performance.now(); R.render(scene, T.camera); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); rn.push(performance.now() - t); }
      out.push({ name, frames: k, jsMed: q(js, 0.5), jsP95: q(js, 0.95), jsMax: q(js, 1), kbPerFrame: +(made / k / 1024).toFixed(1), gcRuns: drops, calls: R.info.render.calls, tris: R.info.render.triangles, renderMed: q(rn, 0.5) });
    };
    const P = E.CLUBS.length - 1;
    measure('address (drive)', 200, () => true);
    T.takeShot(1, 0.2, 1); measure('flight (drive)', 200, () => G.mode === 'flight');
    for (let i = 0; i < 3000 && G.mode !== 'aim'; i++) T.tick(1 / 60, false);
    let s = null; for (let a = 0; a < 72 && !s; a++) { const t = a * Math.PI / 36, x = h.pin.x + Math.sin(t) * 6, z = h.pin.z + Math.cos(t) * 6; if (h.greenQ(x, z) < 0.9) s = { x, z }; }
    G.ball.place(h, s.x, s.z); G.ball.state = 'rest'; G.lie = 4; G.club = P; G.strokes = 1; G.aim = Math.atan2(h.pin.x - s.x, h.pin.z - s.z) + 0.2; G.camYaw = null; G.camLock = false; G.mode = 'aim'; T.setupClub(P);
    for (let i = 0; i < 200; i++) T.tick(1 / 60, false);
    measure('address (putt)', 200, () => true);
    T.takeShot(T.puttPull(9), 0, 1); measure('roll (putt)', 200, () => G.mode === 'flight');
    // the same view without the grid and dots
    const W = T.world, g = W.grid, d = W.dots, rn = []; g.visible = d.visible = false; for (let i = 0; i < 6; i++) { const t = performance.now(); R.render(scene, T.camera); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); rn.push(performance.now() - t); } out.push({ name: 'roll view, no grid or dots', renderMed: q(rn, 0.5), calls: R.info.render.calls });
    // physics alone: 240 roll steps
    const b = new E.Ball(), ev = []; b.path = null; const st = []; let kb = 0; for (let j = 0; j < 40; j++) { b.place(h, s.x, s.z); b.putt(h, 2.5, G.aim); const m = performance.memory.usedJSHeapSize, t = performance.now(); for (let i = 0; i < 240; i++) { ev.length = 0; b.step(h, E.DT, ev); } st.push(performance.now() - t); kb = Math.max(kb, performance.memory.usedJSHeapSize - m); } out.push({ name: 'physics, 240 roll steps (1 s of roll)', ms: q(st, 0.5), kbPerS: +(kb / 1024).toFixed(0) });
    return out;
  });
  fs.writeFileSync(OUTF, JSON.stringify(res, null, 1)); for (const r of res) console.log(JSON.stringify(r));
  await browser.close();
})();
