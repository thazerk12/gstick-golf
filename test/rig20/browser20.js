// Round 20: the flyover and the hole intro in headless Chrome (the real page): no page errors, the flyover hands over to hole 1's
// intro, the intro's dip layer (#introFade) rises to 1 at the cut and is gone at the address, a tap skips straight to the address.
// usage: node test/rig20/browser20.js SITE OUTDIR [course key]   (PW= / CHROME= as test/kit)
'use strict';
const fs = require('fs'), path = require('path');
const L = require('../kit/lib');
(async () => {
  const site = path.resolve(process.argv[2] || '.'), out = path.resolve(process.argv[3] || '/tmp/browser20'), key = process.argv[4] || 'augusta';
  fs.mkdirSync(out, { recursive: true });
  const G0 = await L.openGame(site, {});
  const { pg, errs } = G0;
  const res = await pg.evaluate(async (key) => {
    const T = window.__tempo, G = T.G, E = T.E, ci = E.COURSES.findIndex((c) => c.key === key), ev = E.EVENTS.findIndex((e) => e.course === ci && E.TOUR.indexOf(e.idx) >= 0);
    T.save().seenHow = true; T.save().settings.flyover = true; G.manual = true; T.startRound(T.defFor('tour', ev));
    const t0 = performance.now(); while (G.loadingCourse && performance.now() - t0 < 120000) await new Promise((r) => setTimeout(r, 200));
    const o = { mode0: G.mode, flyT: T.fly.P ? +T.fly.P.T.toFixed(1) : null, fade: [], modes: [] };
    let n = 0; while (G.mode === 'flyover' && n++ < 3000) T.tick(1 / 60, false);
    o.afterFly = G.mode;
    n = 0; while (G.mode === 'intro' && n++ < 600) { T.tick(1 / 60, false); const f = document.getElementById('introFade'); o.fade.push(f ? +f.style.opacity : -1); }
    o.afterIntro = G.mode; o.fadeMax = Math.max(...o.fade); o.fadeEnd = document.getElementById('introFade') ? +document.getElementById('introFade').style.opacity : null;
    // hole 2: tap (skip) a third of the way through
    T.startHole(1); for (let i = 0; i < 60; i++) T.tick(1 / 60, false); G.timer = 99; T.tick(1 / 60, false); o.skip = G.mode;
    o.scenery = !!(window.CourseScenery && window.CourseScenery[key]); o.scnKey = T.scn().key; o.course = G.hole.courseKey;
    return o;
  }, key);
  // a picture in the middle of the dip on hole 3 (one drawn frame: the 3D view under the haze layer, the HUD over it)
  await pg.evaluate(() => { const T = window.__tempo, G = T.G; T.startHole(2); let n = 0; while (G.mode === 'intro' && n++ < 600) { T.tick(1 / 60, false); const f = document.getElementById('introFade'); if (f && +f.style.opacity > 0.6) break; } T.tick(0.0001, true); });
  try { await pg.screenshot({ path: path.join(out, key + '-dip.png'), timeout: 150000 }); res.pic = key + '-dip.png'; } catch (e) { res.pic = 'screenshot timed out (machine busy)'; }
  res.errors = errs.slice(0, 5);
  console.log(JSON.stringify(res, (k, v) => (k === 'fade' ? v.filter((x, i) => i % 6 === 0).map((x) => +x.toFixed(2)) : v)));
  await G0.close();
})().catch((e) => { console.log('FAIL', e && e.stack); process.exit(1); });
