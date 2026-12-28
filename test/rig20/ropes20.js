// Round 20 (play): the gallery rope and its posts, measured and pictured (headless Chrome, the kit's openGame).
// usage: node test/rig20/ropes20.js SITE OUTDIR [key:hole[:side[:x:z]],...] [--metrics-only]   (x, z: the spot to picture, hole frame)
// Default views: augusta:1, sawgrass-stadium:1, little-course:1, old-course:1 (the Little Course has 10 patrons and no rope at its
// event, so it's played with the crowd raised to 300 for this test). Per hole: posts, runs, spans; post height above the drawn ground
// (top) and how far each foot is above it (floating) or under it; spacing between posts; the rope's height above the ground along
// every span (lowest, highest, the sag at mid-span); spans that pass over anything but rough or within 1.5 m of a cart path; posts
// with no rope. Two pictures a hole from the same spot on any build: close (eye height, 4 m from the rope) and wide (14 m back).
// Works on builds before round 20 (reads the rope from its meshes) and after (CR.ropes).
'use strict';
const fs = require('fs'), path = require('path');
const K = require('../kit/lib.js');
const argv = process.argv.slice(2), pos = argv.filter((a) => !a.startsWith('--'));
const site = path.resolve(pos[0] || '.'), out = path.resolve(pos[1] || '/tmp/ropes20');
const views = (pos[2] || 'augusta:1:-1,sawgrass-stadium:1:1,little-course:1:1,old-course:2:-1').split(',').map((v) => { const [key, h, sd, x, z] = v.split(':'); return { key, hole: +(h || 1), side: sd ? +sd : 0, at: x != null ? { x: +x, z: +z } : null }; });
const metricsOnly = argv.includes('--metrics-only');
fs.mkdirSync(out, { recursive: true });
(async () => {
  const E = K.engine(site);
  const g = await K.openGame(site, { dpr: 2 }), pg = g.pg, res = [];
  await pg.evaluate(() => { const T = window.__tempo; T.save().settings.flyover = false; T.save().seenHow = true; T.save().settings.crowd = 'full'; });
  for (const v of views) {
    const c = K.courseList(E, [v.key])[0];
    await pg.evaluate(({ ev, hole, little }) => { const T = window.__tempo, d = T.defFor('tour', ev); if (little) d.crowd = 300; T.G.manual = true; T.startRound(d, Array(hole - 1).fill(4)); }, { ev: c.ev, hole: v.hole, little: v.key === 'little-course' });
    await pg.waitForFunction(() => !window.__tempo.G.loadingCourse, null, { timeout: 180000 });
    const m = await pg.evaluate(({ want, at: spot }) => {
      const T = window.__tempo, G = T.G, h = G.hole, S = T.E.S;
      let n = 0; while (G.mode !== 'aim' && n++ < 3000) T.tick(1 / 60, false);
      // the ground as drawn (buildTerrain's grid, triangles (a, c, b), (b, c, d))
      const b = h.bounds, W = b.maxX - b.minX, D = b.maxZ - b.minZ, cell = Math.max(1.5, Math.sqrt(W * D / 72000));
      const at = (i, j) => h.height(Math.min(b.minX + i * cell, b.maxX), Math.min(b.minZ + j * cell, b.maxZ));
      const gy = (x, z) => { const fx = (x - b.minX) / cell, fz = (z - b.minZ) / cell, i = Math.floor(fx), j = Math.floor(fz), tx = fx - i, tz = fz - j, a = at(i, j), bb = at(i + 1, j), c = at(i, j + 1), d = at(i + 1, j + 1); return tx + tz <= 1 ? a + (bb - a) * tx + (c - a) * tz : d + (c - d) * (1 - tx) + (bb - d) * (1 - tz); };
      const cr = T.crowd(), R = cr.ropes;
      let posts = [], spans = [], foot = [];
      if (R) {   // round 20 on: posts (x, ground, z) and each span's cord points
        posts = R.posts.map((p) => ({ x: p[0], z: p[2], top: p[1] + R.post })); spans = R.spans;
      } else {   // before: the stakes (0.8 m cylinders) and the ribbon (24 vertices a span: 4 pieces x 6)
        let st = null, rope = null; T.world.group.traverse((o) => { if (o.isInstancedMesh && o.geometry.parameters && o.geometry.parameters.radiusTop === 0.018) st = o; });
        if (st) {
          const sib = st.parent.children, k = sib.indexOf(st); rope = sib[k + 1] && sib[k + 1].isMesh && !sib[k + 1].isInstancedMesh ? sib[k + 1] : null;
          const a = st.instanceMatrix.array; for (let i = 0; i < st.count; i++) { posts.push({ x: a[i * 16 + 12], z: a[i * 16 + 14], top: a[i * 16 + 13] + 0.8 }); foot.push(a[i * 16 + 13]); }
          if (rope) { const P = rope.geometry.attributes.position.array, T2 = 0.025; for (let s = 0; s + 72 <= P.length; s += 72) { const pts = []; for (let k2 = 0; k2 < 4; k2++) { const o = s + k2 * 18; pts.push([P[o], P[o + 1] + T2, P[o + 2]]); } const o = s + 3 * 18 + 3; pts.push([P[o], P[o + 1] + T2, P[o + 2]]); spans.push(pts); } }
        }
      }
      // numbers
      const st = { posts: posts.length, spans: spans.length };
      const tops = posts.map((p) => p.top - gy(p.x, p.z)); st.postTop = tops.length ? { min: Math.min(...tops), max: Math.max(...tops) } : null;
      if (foot.some((f) => f != null)) { const fl = posts.map((p, i) => foot[i] - gy(p.x, p.z)); st.footAboveGround = { min: Math.min(...fl), max: Math.max(...fl), floating: fl.filter((f) => f > 0.01).length }; }
      const len = spans.map((s) => Math.hypot(s[s.length - 1][0] - s[0][0], s[s.length - 1][2] - s[0][2]));
      if (len.length) { const mu = len.reduce((a, x) => a + x, 0) / len.length; st.spacing = { min: Math.min(...len), max: Math.max(...len), mean: mu, sd: Math.sqrt(len.reduce((a, x) => a + (x - mu) ** 2, 0) / len.length) }; }
      let lo = 1e9, hi = -1e9, bad = 0, badPath = 0; const sag = [];
      for (const s of spans) {
        let sb = false;
        for (let k = 0; k + 1 < s.length; k++) for (let u = 0; u < 1; u += 0.25) {
          const x = s[k][0] + (s[k + 1][0] - s[k][0]) * u, z = s[k][2] + (s[k + 1][2] - s[k][2]) * u, y = s[k][1] + (s[k + 1][1] - s[k][1]) * u, c = y - gy(x, z);
          lo = Math.min(lo, c); hi = Math.max(hi, c); if (h.surface(x, z) !== S.ROUGH) sb = true;
        }
        if (sb) bad++;
        const a = s[0], e = s[s.length - 1], mid = s[s.length >> 1]; sag.push((a[1] + e[1]) / 2 - mid[1]);
      }
      // cart paths and roads (scenery, map frame -> hole frame): spans passing within half the width + 0.3 m of one
      const SC = window.CourseScenery && window.CourseScenery[h.courseKey], segs = [], q = { x: 0, z: 0 };
      if (SC && h.real && h.real.frame) {
        const add = (P, half) => { for (let i = 0; i + 3 < P.length; i += 2) { T.map2hole(h, P[i], P[i + 1], q); const x0 = q.x, z0 = q.z; T.map2hole(h, P[i + 2], P[i + 3], q); segs.push([x0, z0, q.x, q.z, half + 0.3]); } };
        for (const P of SC.paths || []) if (P && P.length >= 4) add(P, ((SC.pathStyle && SC.pathStyle.w) || 2.4) / 2);
        for (const R2 of SC.roads || []) if (R2 && R2.p) add(R2.p, (R2.w || 7) / 2);
      }
      const onPath = (x, z) => segs.some((g2) => { const dx = g2[2] - g2[0], dz = g2[3] - g2[1], l2 = dx * dx + dz * dz || 1e-9, u = Math.max(0, Math.min(1, ((x - g2[0]) * dx + (z - g2[1]) * dz) / l2)); return Math.hypot(g2[0] + dx * u - x, g2[1] + dz * u - z) < g2[4]; });
      st.spansOverPath = spans.filter((sp) => { for (let k = 0; k + 1 < sp.length; k++) for (let u = 0; u < 1; u += 0.25) if (onPath(sp[k][0] + (sp[k + 1][0] - sp[k][0]) * u, sp[k][2] + (sp[k + 1][2] - sp[k][2]) * u)) return true; return false; }).length;
      if (spans.length) { st.ropeAboveGround = { min: lo, max: hi }; st.sagMid = { min: Math.min(...sag), max: Math.max(...sag) }; st.spansOverNonRough = bad; }
      // posts with no rope touching them (stray)
      const ends = []; for (const s of spans) { ends.push(s[0], s[s.length - 1]); }
      st.strayPosts = posts.filter((p) => !ends.some((e) => Math.hypot(e[0] - p.x, e[2] - p.z) < 0.3)).length;
      // a view spot: the post nearest 45% down the hole on the side with the most rope, the rope's direction there
      const L = h.len, cp = h.pointAtS(L * 0.45), cq = h.pointAtS(L * 0.45 + 1);
      let best = null; for (const p of posts) { const d = Math.hypot(p.x - cp.x, p.z - cp.z); if (!best || d < best.d) best = { p, d }; }
      // the same spot on any build: the old rope line's offset, on the side of the nearest post
      const side = want ? want : best && ((best.p.x - cp.x) * cp.nx + (best.p.z - cp.z) * cp.nz) < 0 ? -1 : 1, off = (Math.max(h.fwHalf(L * 0.45), 10) + (h.real ? 10 : 9)) * side;
      st.view = spot || { x: cp.x + cp.nx * off, z: cp.z + cp.nz * off };
      const by = posts.map((p) => ({ x: p.x, z: p.z, d: Math.hypot(p.x - st.view.x, p.z - st.view.z) })).sort((a, b2) => a.d - b2.d);
      if (by[0]) { st.near = by[0]; st.near2 = by.find((q) => q.d > by[0].d && Math.hypot(q.x - by[0].x, q.z - by[0].z) < 9) || null; }
      return { hole: G.holeIdx + 1, crowd: cr.size, st, cp: { x: cp.x, z: cp.z, nx: cp.nx, nz: cp.nz, tx: cq.x - cp.x, tz: cq.z - cp.z } };
    }, { want: v.side, at: v.at });
    console.log(v.key, v.hole, JSON.stringify(m.st));
    res.push(Object.assign({ key: v.key }, m));
    if (metricsOnly) continue;
    // pictures from a fixed spot: the line from the centre point toward the rope side, camera 4 m (close) and 14 m (wide) inside it
    // pictures: from the fairway side of that spot (the old rope line), looking down the hole along the rope (close: 5 m behind and 2.6 m in, eye height; wide: 12 m behind, 8 m in)
    for (const [tag, back, side, up, ahead] of [['close', 2.6, 5, 1.35, 1.5], ['wide', 8, 12, 3, 6]]) {
      await pg.evaluate(({ m, back, side, up, ahead }) => {
        const T = window.__tempo, G = T.G, h = G.hole, V = T.cam.pos.constructor, cp = m.cp, P = m.st.view;
        let ox = P.x - cp.x, oz = P.z - cp.z; const ol = Math.hypot(ox, oz) || 1; ox /= ol; oz /= ol;   // centre -> rope
        let ax = cp.tx, az = cp.tz; const al = Math.hypot(ax, az) || 1; ax /= al; az /= al;   // down the hole (the same spot on any build)
        const px = P.x - ox * back - ax * side, pz = P.z - oz * back - az * side, lx = P.x + ax * ahead, lz = P.z + az * ahead;
        G.freeCam = { pos: new V(px, h.height(px, pz) + up, pz), look: new V(lx, h.height(lx, lz) + 0.55, lz) };
        for (const id of ['hudTop', 'hudBot', 'hudStats', 'toast', 'banner', 'lieChip', 'fx', 'btnLook']) { const e = document.getElementById(id); if (e) e.style.visibility = 'hidden'; }
        for (let i = 0; i < 3; i++) T.tick(1 / 60, false); T.tick(0.0001, true);
        const c = T.camera.position; return [c.x, c.y, c.z, px, pz].map((v) => +v.toFixed(2));
      }, { m, back, side, up, ahead }).then((r) => { if (process.env.DBG) console.log(tag, JSON.stringify(r)); });
      await pg.screenshot({ path: path.join(out, `${v.key}_h${v.hole}${v.side < 0 ? "L" : ""}_${tag}.png`), timeout: 180000 });
    }
    await pg.evaluate(() => { window.__tempo.G.freeCam = null; });
  }
  fs.writeFileSync(path.join(out, 'ropes.json'), JSON.stringify(res, null, 1));
  if (g.errs.length) console.log('page errors', g.errs.slice(0, 3));
  await g.close();
})().catch((e) => { console.log('FAIL', e && e.stack); process.exit(1); });
