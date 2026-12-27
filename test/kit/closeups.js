// Robot test kit: close-up pictures (round 19). A free camera (G.freeCam) on chosen spots, one picture each, to look at by eye:
// every real course's flag on hole 1 (readable? right colours?) and any map-frame views given in a JSON file.
//   node test/kit/closeups.js [--site DIR] [--out DIR] [--courses k1,k2] [--flags] [--views FILE.json]
// views: [{ key, hole, from: [e, n, h], look: [e, n, h], file }] (map frame, heights above the ground), as test/rig18/views18.js
'use strict';
const fs = require('fs');
const K = require('./lib.js');
const o = K.args('closeups'), rep = new K.Report('closeups', o);
const xi = (k) => { const i = o.extra.indexOf(k); return i >= 0 ? o.extra[i + 1] : null; };

async function main() {
  const E = K.engine(o.site), courses = K.courseList(E, o.courses).filter((c) => c.real);
  const views = xi('--views') ? JSON.parse(fs.readFileSync(xi('--views'), 'utf8')) : [];
  const g = await K.openGame(o.site, { dpr: 2 }), pg = g.pg;
  await pg.evaluate(() => { const T = window.__tempo; T.save().settings.flyover = false; T.save().seenHow = true; });
  const snap = async (file) => { const p = rep.img(file); await pg.screenshot({ path: p, timeout: 180000 }); return p; };
  const hide = (on) => pg.evaluate((on) => { for (const id of ['hudTop', 'hudBot', 'hudStats', 'toast', 'banner', 'lieChip']) { const e = document.getElementById(id); if (e) e.style.visibility = on ? 'hidden' : ''; } }, on);
  if (o.extra.includes('--flags')) {
    for (const c of courses) {
      await K.playHole(pg, c.ev, 1); await hide(true);
      const r = await pg.evaluate(() => {
        const T = window.__tempo, G = T.G, h = G.hole, p = h.pin, a = Math.atan2(p.x - h.pts[h.pts.length - 2].x, p.z - h.pts[h.pts.length - 2].z), V = T.cam.pos.constructor;
        const pos = new V(p.x - Math.sin(a) * 7, h.height(p.x, p.z) + 1.9, p.z - Math.cos(a) * 7), look = new V(p.x, h.height(p.x, p.z) + 2.0, p.z);
        G.freeCam = { pos, look }; T.tick(0.0001, true); return { pin: [p.x, p.z].map(Math.round) };
      });
      const img = await snap(c.key + '_flag_h1.png'); rep.find('info', 'closeup-flag', 'flag on hole 1', { where: c.name, img, numbers: r });
      await pg.evaluate(() => { window.__tempo.G.freeCam = null; }); await hide(false);
      console.log('flag', c.key);
    }
  }
  let cur = null;
  for (const v of views) {
    const c = K.courseList(E, [v.key])[0];
    if (!cur || cur.key !== v.key || cur.hole !== v.hole) { await K.playHole(pg, c.ev, v.hole); cur = { key: v.key, hole: v.hole }; }
    await hide(!v.hud);
    await pg.evaluate((v) => {
      const T = window.__tempo, G = T.G, h = G.hole, S = T.scn(), q = { x: 0, z: 0 }, V = T.cam.pos.constructor;
      if (v.from) {
        T.map2hole(h, v.from[0], v.from[1], q); const pos = new V(q.x, S.ground(v.from[0], v.from[1]) + v.from[2], q.z);
        T.map2hole(h, v.look[0], v.look[1], q); const look = new V(q.x, S.ground(v.look[0], v.look[1]) + v.look[2], q.z);
        G.freeCam = { pos, look };
      } else G.freeCam = null;
      for (let i = 0; i < 3; i++) T.tick(1 / 60, false); T.tick(0.0001, true);
    }, v);
    const img = await snap(v.file); rep.find('info', 'closeup-view', v.what || v.file, { where: v.key + ' ' + v.hole, img });
    await pg.evaluate(() => { window.__tempo.G.freeCam = null; }); await hide(false);
    console.log('view', v.file);
  }
  if (g.errs.length) rep.find('high', 'closeup-page-errors', g.errs.slice(0, 3).join(' | '));
  await g.close();
}
(async () => { try { await main(); } catch (e) { rep.error(e); console.error(e); } rep.write(); })();
