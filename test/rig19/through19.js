// Round 19: how often a ball flies or rolls through something drawn solid that the physics doesn't know: a building (scenery
// footprints and boxes, up to its walls plus roof), a bridge deck (the scenery's bridges, the deck as game.js bridgeStruct lays it:
// ground at each end + 0.15 m + rise x sin), on every real course. The engine has no collision for structures (only trees), so a
// shot can pass through a clubhouse or drop through a bridge into the creek. Per hole: 40 tee shots (driver or the game's tee club,
// thumb error sd 0.2, aim spread +-6 deg) and 40 approaches from 60-200 yd short of the pin.
// usage: node test/rig19/through19.js [SITE] [--courses k1,k2] > out.json
'use strict';
const K = require('../kit/lib.js'), path = require('path');
const site = path.resolve(process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : K.REPO);
const ci = process.argv.indexOf('--courses'), only = ci > 0 ? process.argv[ci + 1].split(',') : null;
const E = K.engine(site), S = E.S, SC = globalThis.CourseScenery || {};
const out = {};
for (const c of K.courseList(E, only).filter((c) => c.real)) {
  const s = SC[c.key]; if (!s) continue;
  const G = E.realGround(c.idx), holes = K.holesOf(E, c), rnd = E.mulberry32(E.hashStr(c.key + 'thru'));
  const g = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(6.2832 * rnd());
  const cs = out[c.key] = { shots: 0, building: 0, bridge: 0, restBuilding: 0, where: {} };
  holes.forEach((h, hi) => {
    const { oE, oN, fE, fN } = h.real.frame, X = (e, n) => -(e - oE) * fN + (n - oN) * fE, Z = (e, n) => (e - oE) * fE + (n - oN) * fN;
    const solids = [];
    for (const st of s.structures || []) {
      let pts = null, top = 0;
      if (st.kind === 'footprint' && st.p) { pts = st.p; top = (st.h || 7) + (st.roofH || 0); }
      else if ((st.kind === 'building' || st.kind === 'shelter' || st.kind === 'grandstand') && st.e != null) {
        const r = (st.rot || 0) * Math.PI / 180, cc = Math.cos(r), sn = Math.sin(r), w = (st.w || 10) / 2, d = (st.d || 10) / 2; pts = [];
        for (const [u, v] of [[-w, -d], [w, -d], [w, d], [-w, d]]) pts.push(st.e + u * cc + v * sn, st.n - u * sn + v * cc);
        top = (st.h || 6) + (st.roofH || 0);
      } else if (st.kind === 'bridge' && st.p && st.p.length >= 4) {
        const e0 = st.p[0], n0 = st.p[1], e1 = st.p[st.p.length - 2], n1 = st.p[st.p.length - 1], L = Math.hypot(e1 - e0, n1 - n0) || 1, w = (st.w || 3) / 2;
        const ux = (e1 - e0) / L, un = (n1 - n0) / L, ya = G(e0, n0) + 0.15, yb = G(e1, n1) + 0.15, sty = st.style || 'flat';
        const rise = st.rise != null ? st.rise : sty === 'truss' ? 0.15 : sty === 'arch' ? Math.min(2.2, L * 0.09) : sty === 'stone' ? Math.min(2.6, L * 0.12) : 0.3;
        const a = [X(e0, n0), Z(e0, n0)], b = [X(e1, n1), Z(e1, n1)];
        if (Math.max(a[0], b[0]) < h.bounds.minX || Math.min(a[0], b[0]) > h.bounds.maxX || Math.max(a[1], b[1]) < h.bounds.minZ || Math.min(a[1], b[1]) > h.bounds.maxZ) continue;
        solids.push({ bridge: true, name: st.name || 'a bridge', ax: a[0], az: a[1], bx: b[0], bz: b[1], L, w, ya, yb, rise });
        continue;
      }
      if (!pts) continue;
      const q = []; for (let i = 0; i < pts.length; i += 2) q.push(X(pts[i], pts[i + 1]), Z(pts[i], pts[i + 1]));
      const P = E.mapPoly(q, 1); if (P.x1 < h.bounds.minX || P.x0 > h.bounds.maxX || P.z1 < h.bounds.minZ || P.z0 > h.bounds.maxZ) continue;
      P.top = top; P.name = st.name || 'a building'; solids.push(P);
    }
    if (!solids.length) return;
    const hit = (x, y, z) => {
      for (const P of solids) {
        if (P.bridge) {
          const dx = P.bx - P.ax, dz = P.bz - P.az, t = ((x - P.ax) * dx + (z - P.az) * dz) / (dx * dx + dz * dz); if (t < 0 || t > 1) continue;
          const off = Math.abs((x - P.ax) * dz - (z - P.az) * dx) / Math.hypot(dx, dz); if (off > P.w) continue;
          const yd = P.ya + (P.yb - P.ya) * t + P.rise * Math.sin(Math.PI * t); if (y < yd + E.BALL_R && y > yd - 0.6) return P;
        } else if (x > P.x0 && x < P.x1 && z > P.z0 && z < P.z1 && E.sdPoly(P, x, z, 0) < 0 && y < h.height(x, z) + P.top) return P;
      }
      return null;
    };
    const shoot = (x0, z0, club, aim, pw, lie) => {
      const sp = E.shotParams(club, pw, g() * 0.2, lie), b = new E.Ball(); b.place(h, x0, z0); b.launch(sp.speed, sp.launch, aim + sp.aimOff, sp.spin, sp.side);
      const ev = []; let n = 0, H = null;
      while ((b.state === 'air' || b.state === 'roll') && n++ < 40000) { ev.length = 0; b.step(h, E.DT, ev); if (!H && (n & 1) === 0) H = hit(b.x, b.y, b.z); }
      cs.shots++;
      if (H) { cs[H.bridge ? 'bridge' : 'building']++; const k = c.key + ' ' + (hi + 1) + ': ' + H.name; cs.where[k] = (cs.where[k] || 0) + 1; }
      if (b.state === 'rest' || b.state === 'roll') for (const P of solids) if (!P.bridge && E.sdPoly(P, b.x, b.z, 0) < 0) { cs.restBuilding++; break; }
    };
    const dist = Math.hypot(h.pin.x, h.pin.z);
    let tc = 0; for (let i = E.CLUBS.length - 2; i >= 0; i--) if (E.CLUBS[i].fullCarry >= dist * 0.96) { tc = i; break; }
    for (let k = 0; k < 40; k++) shoot(0, 0.6, E.CLUBS[tc], Math.atan2(h.pin.x, h.pin.z) + (rnd() - 0.5) * 0.21, h.par === 3 ? Math.min(1, E.powerFor(E.CLUBS[tc], dist)) : 1, S.TEE);
    for (let k = 0; k < 40; k++) {
      const p = h.pointAtS(Math.max(0, h.centerInfo(h.pin.x, h.pin.z, {}).s - (60 + rnd() * 140) / E.M2YD)); if (h.surface(p.x, p.z) === S.WATER) continue;
      const d = Math.hypot(h.pin.x - p.x, h.pin.z - p.z), cl = E.CLUBS.filter((q) => !q.putter && q.id !== 'DR').reverse().find((q) => q.fullCarry >= d * 0.97); if (!cl) continue;
      shoot(p.x, p.z, cl, Math.atan2(h.pin.x - p.x, h.pin.z - p.z) + (rnd() - 0.5) * 0.12, Math.min(1, E.powerFor(cl, d)), S.FAIRWAY);
    }
  });
  cs.where = Object.fromEntries(Object.entries(cs.where).sort((a, b) => b[1] - a[1]).slice(0, 12));
  console.error(c.key, JSON.stringify({ shots: cs.shots, building: cs.building, bridge: cs.bridge, restBuilding: cs.restBuilding }));
}
console.log(JSON.stringify(out, null, 1));
