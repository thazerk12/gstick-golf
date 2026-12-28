// round 26: the far horizon from play cameras on every course (tee, approach, flyover-height) -> PNGs
//   node test/rig26/horizon.js --out DIR [--site DIR] [--courses k1,k2] [--holes 1,7] [--views tee,approach,high,wide]
const fs = require('fs'), path = require('path'), L = require('../kit/lib.js');
const A = process.argv.slice(2), arg = (k, d) => { const i = A.indexOf(k); return i >= 0 ? A[i + 1] : d; };
const OUT = arg('--out', '/tmp/r26h'), SITE = arg('--site', L.REPO), ONLY = arg('--courses') ? arg('--courses').split(',') : null;
const PRE = arg('--pre', ''), HIDE = arg('--hide', ''), PREFIX = arg('--tag', '');
const HOLES = (arg('--holes', '1,7,14')).split(',').map(Number), VIEWS = arg('--views', 'tee,approach,high').split(',');
fs.mkdirSync(OUT, { recursive: true });
(async () => {
  const E = L.engine(SITE), courses = L.courseList(E, ONLY).filter((c) => c.real);
  const g = await L.openGame(SITE, { sim: true }), pg = g.pg;
  await pg.evaluate(() => {
    const T = window.__tempo, sim = window.__sim; sim.base = performance.now(); sim.on = true; let k = 0;
    window.__h = {
      tick(n, draw) { for (let i = 0; i < n; i++) { k++; sim.t = sim.base + k * 1000 / 60; T.tick(1 / 60, !!draw && i === n - 1); } },
      shot() { window.__h.tick(1, true); return window.__h.grab(); },
      grab() { const c = T.camera, d = new THREE.Vector3(); c.getWorldDirection(d); d.y = 0; d.normalize(); const p = c.position.clone().addScaledVector(d, 3000).project(c); return { png: T.renderer.domElement.toDataURL('image/png').split(',')[1], hy: (1 - p.y) / 2 }; },
    };
  });
  const res = [];
  for (const c of courses) for (const hn of HOLES) {
    try {
      const info = await L.playHole(pg, c.ev, hn); if (info.hole !== hn) continue;
      for (const v of VIEWS) {
        const r = await pg.evaluate(([v, HIDE, PRE]) => {
          if (PRE) (new Function('T', 'THREE', PRE))(window.__tempo, THREE);
          const H = window.__h, hide = HIDE ? HIDE.split(',') : [];
          if (hide.length) window.__tempo.scene.traverse((o) => { const m = o.material; if (m && hide.includes(m.name)) o.visible = false; }); T = window.__tempo, G = T.G, h = G.hole, E = T.E, cam = T.camera;
          if (v === 'tee') { H.tick(30); return H.shot(); }
          const pts = h.pts, Ls = pts[pts.length - 1].s;
          if (v === 'approach') {
            const want = Math.max(20, Ls - Math.min(110, Ls * 0.55)); let i = 0; while (i < pts.length - 1 && pts[i + 1].s < want) i++;
            const a = pts[i], b = pts[Math.min(pts.length - 1, i + 1)], u = b.s > a.s ? (want - a.s) / (b.s - a.s) : 0, x = a.x + (b.x - a.x) * u, z = a.z + (b.z - a.z) * u;
            G.ball.place(h, x, z); G.ball.state = 'rest'; G.lie = h.surface(x, z); G.mode = 'aim'; G.swing = null; G.press = null; G.shot = null; G.camYaw = null; G.camLock = false; G.look = null;
            G.aim = Math.atan2(h.pin.x - x, h.pin.z - z); T.setupClub(G.club); H.tick(1); T.snap(); H.tick(40); T.snap(); H.tick(2); return H.shot();
          }
          // high: 120 m above the tee looking down the hole (as the flyover / hole intro sees it); wide: low, looking sideways off the hole
          const a = pts[0], b = pts[pts.length - 1], len = Math.hypot(b.x - a.x, b.z - a.z), dx = (b.x - a.x) / len, dz = (b.z - a.z) / len;
          const gy = T.hFast(a.x, a.z);
          if (v === 'bld') {   // round 26: above the structure nearest the pin, to see its shadow
            const S = T.scn(), q = { x: 0, z: 0 }; let best = null, bd = 600;
            for (const st of (S.S && S.S.structures) || []) {
              if (!/building|clubhouse|footprint|bridge|grandstand|shelter|tower/.test(st.kind)) continue;
              let e = st.e, n = st.n; if (e == null && st.p) { e = 0; n = 0; const m = st.p.length / 2; for (let k = 0; k < st.p.length; k += 2) { e += st.p[k] / m; n += st.p[k + 1] / m; } }
              if (e == null) continue; T.map2hole(h, e, n, q); const d = Math.hypot(q.x - h.pin.x, q.z - h.pin.z); if (d < bd) { bd = d; best = [q.x, q.z]; }
            }
            if (!best) return { png: '', hy: 0 };
            const gy = T.hFast(best[0], best[1]); cam.position.set(best[0] + 40, gy + 50, best[1] + 40); cam.lookAt(best[0], gy, best[1]);
          } else if (v === 'flight' || v.startsWith('pano')) {
            const want = Math.max(20, Ls - 115); let i = 0; while (i < pts.length - 1 && pts[i + 1].s < want) i++;
            const P = pts[i], gy0 = T.hFast(P.x, P.z), ax = h.pin.x - P.x, az = h.pin.z - P.z, al = Math.hypot(ax, az), ux = ax / al, uz = az / al;
            let yaw = 0; if (v.startsWith('pano')) yaw = +v.slice(4) * Math.PI / 180;
            const cx = Math.cos(yaw), sx = Math.sin(yaw), vx = ux * cx - uz * sx, vz = ux * sx + uz * cx;
            cam.position.set(P.x - ux * 25, gy0 + 16, P.z - uz * 25); cam.lookAt(P.x + vx * 400, gy0 - 4, P.z + vz * 400);
          } else if (v === 'high') { cam.position.set(a.x - dx * 60, gy + 120, a.z - dz * 60); cam.lookAt(a.x + dx * 500, gy, a.z + dz * 500); }
          else { cam.position.set(a.x, gy + 6, a.z); cam.lookAt(a.x + dz * 400, gy + 10, a.z - dx * 400); }
          cam.updateMatrixWorld(); G.mode = 'menu-hold';
          if (T.cullFrame) try { T.cullFrame(cam); } catch (e) {} T.renderer.render(T.scene, cam);
          const p = H.grab(); G.mode = 'aim'; return p;
        }, [v, HIDE, PRE]);
        if (!r.png) continue;
        const f = path.join(OUT, `${PREFIX}${c.key}_h${hn}_${v}.png`); fs.writeFileSync(f, Buffer.from(r.png, 'base64')); res.push({ f, hy: r.hy });
      }
      console.log(c.key, hn, 'ok');
    } catch (e) { console.log(c.key, hn, 'ERR', e.message.split('\n')[0]); }
  }
  fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify(res, null, 1));
  if (g.errs.length) console.log('page errors:', g.errs.slice(0, 5));
  await g.close();
})();
