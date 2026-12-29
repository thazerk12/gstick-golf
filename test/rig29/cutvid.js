// Round 29: page screenshots (3D + the speech card and captions) of the first career cutscene, every --every s, for a clip
'use strict';
const path = require('path'), fs = require('fs'), K = require('../kit/lib.js');
const A = process.argv.slice(2), arg = (k, d) => { const i = A.indexOf(k); return i >= 0 ? A[i + 1] : d; };
const SITE = path.resolve(arg('--site', K.REPO)), OUT = path.resolve(arg('--out', '/tmp/cutvid')), STOP = arg('--stop', 'masters'), EVERY = +arg('--every', 0.0667), MAXT = +arg('--max', 99);
fs.mkdirSync(OUT, { recursive: true });
const INIT = () => { const real = performance.now.bind(performance); window.__sim = { on: false, t: 0 }; performance.now = () => (window.__sim.on ? window.__sim.t : real()); window.__realNow = real; window.__errs = []; window.addEventListener('error', (e) => window.__errs.push(String(e.message))); };
(async () => {
  const g = await K.openGame(SITE, { dpr: 2, init: INIT, W: 390, H: 844 }), pg = g.pg;
  await pg.waitForTimeout(400);
  await pg.evaluate(() => { const n = document.getElementById('scrNotice'); if (n && !n.hidden) document.getElementById('nKeep').click(); });
  await pg.click('#mSet'); await pg.click('#tDev'); await pg.waitForTimeout(600);
  await pg.evaluate(() => { const n = document.getElementById('scrNotice'); if (n && !n.hidden) document.getElementById('nKeep').click(); const b = document.getElementById('mSetClose'); if (b) b.click(); });
  await pg.evaluate((stop) => { const T = window.__tempo, s = T.save(); s.seenHow = true; if (!s.career.name) s.career.name = 'Taylor Hays'; s.career.ev = null; s.round = null; T.G.manual = true; window.__sim.t = window.__realNow(); window.__sim.on = true; T.startStop(T.CAR.stopIdx(stop)); }, STOP);
  await pg.waitForFunction(() => !window.__tempo.G.loadingCourse, null, { timeout: 180000 });
  await pg.evaluate(() => { const T = window.__tempo; for (let k = 0; k < 60 * 90 && !T.CUT.on; k++) { window.__sim.t += 1000 / 60; T.tick(1 / 60, false); } });
  let n = 0; const who0 = await pg.evaluate(() => document.getElementById('cutSayW').textContent);
  for (;;) {
    const r = await pg.evaluate((every) => { const T = window.__tempo; if (!T.CUT.on) return null; T.CUT.awake = 0; const steps = Math.round(every * 60); for (let k = 0; k < steps && T.CUT.on; k++) { window.__sim.t += 1000 / 60; T.tick(1 / 60, k === steps - 1); } return T.CUT.on ? { t: T.CUT.t, who: document.getElementById('cutSayW').textContent } : null; }, EVERY);
    if (!r || r.who !== who0 || r.t > MAXT) break;
    await pg.screenshot({ path: path.join(OUT, String(n++).padStart(4, '0') + '.png'), timeout: 60000 });
  }
  console.log(n + ' frames', JSON.stringify(await pg.evaluate(() => window.__errs)));
  await g.close();
})().catch((e) => { console.error(e); process.exit(1); });
