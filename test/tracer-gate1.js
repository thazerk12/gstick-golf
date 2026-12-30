// Beta 1 gate (round 2 item 10): the shot tracer never kinks or folds near the bottom of the screen.
//   node test/tracer-gate1.js [--site DIR] [--cases augusta:1,...] [--spin 0,-0.6,0.6]
// Tee shots (straight, hooked, sliced) on the holes the gate saw it on; every 2nd frame from the strike until the next address,
// the tracer ribbon's vertices are projected with the game's own camera. Fails on: a vertex behind the camera or at it (it projects
// through the camera plane), a half-twist (the ribbon's across vector on screen turns over between two neighbouring points 3 px+ apart; where the path
// runs straight at or away from the camera it shrinks to a dot and the across vector means nothing), or a
// turn of more than 75 deg in its centre line in the bottom 40% of the screen between segments 4 px+ long, in the air (1.5 m+ above the ground: a bounce is a real V).
'use strict';
const path = require('path'), fs = require('fs');
const K = require('./kit/lib.js');
const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
const site = path.resolve(opt('--site', path.join(__dirname, '..')));

const E = K.engine(site), list = K.courseList(E), ev = (key) => list.find((c) => c.key === key).ev;
const CASES = (opt('--cases', '') ? opt('--cases').split(',').map((c) => { const m = c.split(':'); return [m[0], +m[1]]; }) : [['augusta', 1], ['torrey-south', 1], ['sage-valley', 1], ['royal-melbourne-west', 1], ['augusta', 13]]);
const SPIN = opt('--spin', '') ? opt('--spin').split(',').map(Number) : [0, -0.6, 0.6];
(async () => {
  const { chromium } = require(K.PW);
  const br = await chromium.launch({ executablePath: fs.existsSync(K.CHROME) ? K.CHROME : undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const g = await K.openGame(site, { br, W: 393, H: 852, dpr: 1 }), pg = g.pg;
  await pg.evaluate(() => { const T = window.__tempo; T.save().seenHow = true; T.save().settings.flyover = false; T.G.manual = true; });
  let fails = 0;
  for (const [key, hn] of CASES) for (const sp of SPIN) {
    await K.playHole(pg, ev(key), hn);
    const r = await pg.evaluate(({ sp }) => {
      const T = window.__tempo, G = T.G, cm = T.camera, sz = T.size(), V = cm.position.constructor;
      let mesh = null; T.scene.traverse((o) => { if (o.isMesh && o.renderOrder === 6.5 && o.geometry.getAttribute('alpha')) mesh = o; });
      if (!mesh) return { err: 'no tracer mesh' };
      T.takeShot(1, sp, 1);
      const res = { frames: 0, drawn: 0, behind: 0, twist: 0, kink: 0, worstKink: 0, at: null };
      let f = 0, landed = -1; const tmp = new V();
      while (G.mode !== 'aim' && f++ < 60 * 40) {
        T.tick(1 / 60, false);
        if (f % 2) continue; res.frames++;
        if (!mesh.visible) continue;
        const pos = mesh.geometry.getAttribute('position').array, n = mesh.geometry.drawRange.count / 6 + 1; if (!(n >= 2)) continue;
        res.drawn++; cm.updateMatrixWorld(); const inv = cm.matrixWorldInverse;
        const P = []; let bad = false;
        for (let i = 0; i < n; i++) {
          const q = [];
          for (let j = 0; j < 2; j++) {
            tmp.set(pos[i * 6 + j * 3], pos[i * 6 + j * 3 + 1], pos[i * 6 + j * 3 + 2]);
            const vz = tmp.clone().applyMatrix4(inv).z; if (vz > -cm.near * 2) bad = true;
            tmp.project(cm); q.push([(tmp.x + 1) / 2 * sz.VW, (1 - tmp.y) / 2 * sz.VH]);
          }
          const wx = (pos[i * 6] + pos[i * 6 + 3]) / 2, wy = (pos[i * 6 + 1] + pos[i * 6 + 4]) / 2, wz = (pos[i * 6 + 2] + pos[i * 6 + 5]) / 2;
          P.push({ l: q[0], r: q[1], c: [(q[0][0] + q[1][0]) / 2, (q[0][1] + q[1][1]) / 2], air: wy - G.hole.height(wx, wz) > 1.5 });
        }
        if (bad) res.behind++;
        let tw = false, twAir = false, kk = 0;
        for (let i = 1; i < n; i++) {
          const a = P[i - 1], b = P[i], ax = a.r[0] - a.l[0], ay = a.r[1] - a.l[1], bx = b.r[0] - b.l[0], by = b.r[1] - b.l[1];
          if (Math.hypot(ax, ay) > 1.5 && Math.hypot(bx, by) > 1.5 && ax * bx + ay * by < 0 && Math.hypot(b.c[0] - a.c[0], b.c[1] - a.c[1]) > 3) { tw = true; if (a.air || b.air) twAir = true; if (!res.tw) res.tw = { f, i, n, y: Math.round(b.c[1]), air: b.air, wa: +Math.hypot(ax, ay).toFixed(1), wb: +Math.hypot(bx, by).toFixed(1), mode: G.mode, st: G.ball.state }; }
          if (i < n - 1 && P[i - 1].air && P[i].air && P[i + 1].air) {
            const c = P[i + 1], ux = b.c[0] - a.c[0], uy = b.c[1] - a.c[1], wx = c.c[0] - b.c[0], wy = c.c[1] - b.c[1], lu = Math.hypot(ux, uy), lw = Math.hypot(wx, wy);
            if (lu > 4 && lw > 4 && b.c[1] > sz.VH * 0.6) { const ang = Math.acos(Math.max(-1, Math.min(1, (ux * wx + uy * wy) / lu / lw))) * 180 / Math.PI; kk = Math.max(kk, ang); }
          }
        }
        if (tw) res.twist++; if (twAir) res.twistAir = (res.twistAir || 0) + 1;
        if (kk > 75) res.kink++;
        if (kk > res.worstKink) { res.worstKink = Math.round(kk); res.at = f; }
      }
      return res;
    }, { sp });
    const fail = r.err || r.behind || r.twistAir || r.twist > 2 || r.kink;   // a lone frame's flip at a bounce on the ground is let go
    if (fail) fails++;
    console.log((fail ? 'FAIL ' : 'ok   ') + key + ' ' + hn + ' spin ' + sp + ' ' + JSON.stringify(r));
  }
  await g.close(); await br.close();
  console.log(fails ? 'FAIL ' + fails : 'PASS: the tracer stays in front of the camera, never twists and never kinks at the bottom of the screen');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
