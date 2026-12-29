// Round 29 visual QA: close-up pictures of spots that glitch.js flagged (objects floating above or sunk into the ground).
//   node test/rig29/closeup.js SPOTS.json OUTDIR
// SPOTS.json: [{ course, hole, x, z, tag, dist (m, default 9), h (camera height over ground, default 1.6), yaw (deg, default from the hole's tee) }]
// Each picture: the game's camera put at `dist` from the spot at eye height, looking at it; the UI overlays hidden. Also a second
// picture with the sky and clear colour magenta and the far-tree/estate layers as drawn, to show any gap under the object.
'use strict';
const path = require('path'), fs = require('fs');
const K = require('../kit/lib.js');
const spots = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')), OUT = path.resolve(process.argv[3] || '/tmp/r29/closeup');
fs.mkdirSync(OUT, { recursive: true });
(async () => {
  const E = K.engine(K.REPO); let br = null;
  const byCourse = {}; for (const s of spots) (byCourse[s.course] = byCourse[s.course] || []).push(s);
  for (const ck of Object.keys(byCourse)) {
    const c = K.courseList(E, [ck])[0];
    const g = await K.openGame(K.REPO, { W: 390, H: 844, dpr: 2, sim: true, br }); br = g.br;
    let curHole = null;
    for (const s of byCourse[ck]) {
      if (curHole !== s.hole) {
        await g.pg.evaluate(({ ev, hole }) => { const T = window.__tempo; window.__sim.on = true; window.__sim.t = 1e6; T.save().seenHow = true; T.save().settings.flyover = false; T.G.manual = true; T.startRound(T.defFor('tour', ev), Array(hole - 1).fill(4)); }, { ev: c.ev, hole: s.hole });
        await g.pg.waitForFunction(() => !window.__tempo.G.loadingCourse, null, { timeout: 240000 });
        await g.pg.evaluate(() => { const T = window.__tempo, G = T.G; let n = 0; while (G.mode !== 'aim' && n++ < 3000) { window.__sim.t += 16.7; T.tick(1 / 60, false); } for (let i = 0; i < 30; i++) { window.__sim.t += 16.7; T.tick(1 / 60, false); } });
        curHole = s.hole;
      }
      const png = await g.pg.evaluate((s) => {
        const T = window.__tempo, G = T.G, cam = T.camera, R = T.renderer; let root = T.world.group; while (root.parent) root = root.parent;
        const h = G.hole, B = h.bounds, S = T.scn();
        const gy = (x, z) => { if (x > B.minX && x < B.maxX && z > B.minZ && z < B.maxZ) return T.hFast(x, z); const F = h.real.frame; return S.ground(F.oE - x * F.fN + z * F.fE, F.oN + x * F.fE + z * F.fN); };
        const yaw = s.yaw != null ? s.yaw * Math.PI / 180 : Math.atan2(s.x - h.tee.x, s.z - h.tee.z), d = s.dist || 9;
        const cx = s.x - Math.sin(yaw) * d, cz = s.z - Math.cos(yaw) * d, ty = gy(s.x, s.z);
        const off = []; root.traverse((o) => { const m = o.material && [].concat(o.material)[0]; if ((o.isMesh || o.isInstancedMesh) && o.visible && m && /^(matGrid|matRing|matBeam|matTrace|matLie)$/.test(m.name)) { o.visible = false; off.push(o); } });
        cam.position.set(cx, Math.max(gy(cx, cz), ty) + (s.h || 1.6), cz); cam.lookAt(s.x, ty + (s.look || 0.8), s.z); cam.updateMatrixWorld();
        if (T.cullFrame) T.cullFrame(); R.render(root, cam);
        const a = R.domElement.toDataURL('image/png').split(',')[1];
        for (const o of off) o.visible = true;
        return a;
      }, s);
      const f = path.join(OUT, ck + '_h' + s.hole + '_' + (s.tag || (s.x + '_' + s.z)) + '.png'); fs.writeFileSync(f, Buffer.from(png, 'base64')); console.log(f);
    }
    await g.ctx.close(); g.srv.close();
  }
  if (br) await br.close();
})().catch((e) => { console.error(e); process.exit(1); });
