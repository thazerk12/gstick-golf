// Round 29: pictures of a career cutscene in the real game (Developer mode), frame by frame on the simulated clock, with an
// optional close camera on the pro. node test/rig29/cutpics.js [--stop masters] [--site DIR] [--out DIR] [--close] [--every 0.2]
'use strict';
const path = require('path'), fs = require('fs'), K = require('../kit/lib.js');
const A = process.argv.slice(2), arg = (k, d) => { const i = A.indexOf(k); return i >= 0 ? A[i + 1] : d; };
const SITE = path.resolve(arg('--site', K.REPO)), OUT = path.resolve(arg('--out', '/mnt/project-files/gstick-golf/round-29/cutscene/game')), STOP = arg('--stop', 'masters'), EVERY = +arg('--every', 0.2), CLOSE = A.includes('--close'), TAG = arg('--tag', 'x');
fs.mkdirSync(OUT, { recursive: true });
const INIT = () => { const real = performance.now.bind(performance); window.__sim = { on: false, t: 0 }; performance.now = () => (window.__sim.on ? window.__sim.t : real()); window.__realNow = real; window.__errs = []; const ce = console.error.bind(console); console.error = (...a) => { window.__errs.push(a.map(String).join(' ')); ce(...a); }; window.addEventListener('error', (e) => window.__errs.push(String(e.message))); };
(async () => {
  const g = await K.openGame(SITE, { dpr: 1, init: INIT, W: 390, H: 844 }), pg = g.pg;
  await pg.waitForTimeout(400);
  await pg.evaluate(() => { const n = document.getElementById('scrNotice'); if (n && !n.hidden) document.getElementById('nKeep').click(); });
  await pg.click('#mSet'); await pg.click('#tDev'); await pg.waitForTimeout(600);
  await pg.evaluate(() => { const n = document.getElementById('scrNotice'); if (n && !n.hidden) document.getElementById('nKeep').click(); const b = document.getElementById('mSetClose'); if (b) b.click(); });
  await pg.evaluate((stop) => { const T = window.__tempo, s = T.save(); s.seenHow = true; if (!s.career.name) s.career.name = 'Taylor Hays'; s.career.ev = null; s.round = null; T.G.manual = true; window.__sim.t = window.__realNow(); window.__sim.on = true; T.startStop(T.CAR.stopIdx(stop)); }, STOP);
  await pg.waitForFunction(() => !window.__tempo.G.loadingCourse, null, { timeout: 180000 });
  // run to the first cutscene
  await pg.evaluate(() => { const T = window.__tempo; for (let k = 0; k < 60 * 90 && !T.CUT.on; k++) { window.__sim.t += 1000 / 60; T.tick(1 / 60, false); } });
  const frames = []; let n = 0;
  for (;;) {
    const r = await pg.evaluate(({ every, close }) => {
      const T = window.__tempo; if (!T.CUT.on) return null; T.CUT.awake = 0;
      const steps = Math.round(every * 60); for (let k = 0; k < steps && T.CUT.on; k++) { window.__sim.t += 1000 / 60; T.tick(1 / 60, false); }
      if (!T.CUT.on) return null;
      if (close) { const sc = T.CUT.sc, f = sc.figs[1] || sc.figs[0], cam = T.camera, p = f.root.position, y = f.root.rotation.y; cam.position.set(p.x + Math.sin(y) * 1.5 + Math.cos(y) * 0.3, p.y + 1.55, p.z + Math.cos(y) * 1.5 - Math.sin(y) * 0.3); cam.lookAt(p.x, p.y + 1.35, p.z); cam.fov = 40; cam.updateProjectionMatrix(); }
      T.renderer.render(T.scene, T.camera);
      return { t: T.CUT.t, kind: T.CUT.kind, who: document.getElementById('cutSayW').textContent, url: T.renderer.domElement.toDataURL('image/png') };
    }, { every: EVERY, close: CLOSE });
    if (!r) break;
    const f = path.join(OUT, TAG + '-' + String(n++).padStart(3, '0') + '.png'); fs.writeFileSync(f, Buffer.from(r.url.split(',')[1], 'base64')); frames.push({ f, t: r.t, kind: r.kind, who: r.who });
    if (n > 200) break;
  }
  const errs = await pg.evaluate(() => window.__errs);
  fs.writeFileSync(path.join(OUT, TAG + '-frames.json'), JSON.stringify({ frames, errs }, null, 1));
  console.log(frames.length + ' frames, errors ' + JSON.stringify(errs));
  await g.close();
})().catch((e) => { console.error(e); process.exit(1); });
