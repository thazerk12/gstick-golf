// Robot test kit: the scenery placement tester (round 19). Node only, no browser: every real course's scenery file
// (scenery/<key>.js) against its survey (courses/<key>.js) and the holes the tour builds.
//   node test/kit/scenery.js [--site DIR] [--out DIR] [--courses k1,k2]
// Checks, per course:
//   1. on-play   buildings, footprints, grandstands, shelters, towers, statues, flagpoles, houses rows, nets and parked carts whose
//                footprint covers a green, a tee box, a bunker, water or fairway (sampled every SAMPLE m inside the footprint;
//                a cart's box is 1.3 x 2.6 m). Bridges, roads, walls, hedges and plazas are not checked (they cross the course by
//                design: the Swilcan Bridge, Granny Clark's Wynd, the Old Course wall on 17).
//   2. in-line   structures whose footprint comes within LINE_M of a hole's line of play between the tee and the green
//                (the survey's centre line), where a ball is aimed: buildings / grandstands / nets / carts
//   3. trees     surveyed trees (after the scenery file's edits) standing on a green, a tee box, a bunker or water
//   4. height    in each hole the tour builds: the drawn hole ground (hole.height, which carries the game's own green and bunker
//                shaping) against the survey ground the scenery stands on (realGround): a structure or cart inside the hole's box
//                whose footprint corners differ by more than FLOAT_M reads as floating or buried in the hole's ground
'use strict';
const path = require('path'), fs = require('fs');
const K = require('./lib.js');
const o = K.args('scenery'), rep = new K.Report('scenery', o);
const SAMPLE = 1.0;        // m between footprint samples
const LINE_M = 6;          // m from a hole's centre line, tee to green, that a structure should keep clear of
const FLOAT_M = 0.6;       // m between the hole's drawn ground and the survey ground under a structure's corner
const MIN_HIT = { green: 1, tee: 1, bunker: 1, water: 2, fairway: 3 };   // samples on a surface before it counts (one sample ~ 1 m2)

function inPoly(p, x, z) { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) { const xi = p[i], zi = p[i + 1], xj = p[j], zj = p[j + 1]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; }
const box = (o) => { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < o.length; i += 2) { x0 = Math.min(x0, o[i]); x1 = Math.max(x1, o[i]); z0 = Math.min(z0, o[i + 1]); z1 = Math.max(z1, o[i + 1]); } return { p: o, x0, x1, z0, z1 }; };
const dm = (a) => box(a.map((v) => v / 10));   // survey outlines are in decimetres
function rectPts(e, n, w, d, rot) { const r = (rot || 0) * Math.PI / 180, c = Math.cos(r), s = Math.sin(r), o = []; for (const [u, v] of [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]]) o.push(e + u * c + v * s, n - u * s + v * c); return o; }
function segD(L, e, n) { let b = 1e18, at = 0, run = 0, best = 0; for (let i = 0; i + 3 < L.length; i += 2) { const ax = L[i], az = L[i + 1], dx = L[i + 2] - ax, dz = L[i + 3] - az, l2 = dx * dx + dz * dz || 1, l = Math.sqrt(l2); let t = ((e - ax) * dx + (n - az) * dz) / l2; t = Math.max(0, Math.min(1, t)); const d = Math.hypot(e - ax - t * dx, n - az - t * dz); if (d < b) { b = d; best = run + t * l; } run += l; } return { d: b, s: best, len: run }; }

function main() {
  const E = K.engine(o.site), t0 = Date.now();
  const all = K.courseList(E, o.courses).filter((c) => c.real), rows = [];
  for (const c of all) {
    const sf = path.join(o.site, 'scenery', c.key + '.js');
    if (!fs.existsSync(sf)) { rep.find('info', 'scenery-none', 'no scenery file', { where: c.name }); continue; }
    globalThis.CourseScenery = globalThis.CourseScenery || {}; delete require.cache[require.resolve(sf)]; globalThis.CourseScenery[c.key] = require(sf);
    const holes = K.holesOf(E, c);   // loads the course data
    const S = globalThis.CourseScenery[c.key], R = E.realCourse(c.idx), D = R.d, ground = E.realGround(c.idx);
    const surf = {
      green: D.greens.concat(D.others || []).map(dm), tee: D.tees.map(dm), bunker: R.bunkers.map(dm), water: D.water.map((w) => dm(w.p)),
      fairway: D.fair.map(dm), fairHole: (D.fairHoles || []).map(dm),
    };
    const what = (e, n) => {
      const hit = (L) => L.some((P) => e >= P.x0 && e <= P.x1 && n >= P.z0 && n <= P.z1 && inPoly(P.p, e, n));
      if (hit(surf.green)) return 'green'; if (hit(surf.tee)) return 'tee'; if (hit(surf.bunker)) return 'bunker'; if (hit(surf.water)) return 'water';
      if (hit(surf.fairway) && !hit(surf.fairHole)) return 'fairway'; return null;
    };
    // every checked thing: { kind, name, poly (map frame m), pts: sample points }
    const things = [];
    const add = (kind, name, poly, extra) => {
      const B = box(poly), pts = [];
      for (let x = B.x0 + SAMPLE / 2; x < B.x1; x += SAMPLE) for (let z = B.z0 + SAMPLE / 2; z < B.z1; z += SAMPLE) if (inPoly(poly, x, z)) pts.push([x, z]);
      for (let i = 0; i < poly.length; i += 2) pts.push([poly[i], poly[i + 1]]);
      things.push(Object.assign({ kind, name: name || '', poly, pts }, extra));
    };
    for (const s of S.structures || []) {
      const nm = s.name || '';
      if ((s.kind === 'building' || s.kind === 'clubhouse' || s.kind === 'grandstand' || s.kind === 'shelter') && s.e != null) {
        add(s.kind, nm, rectPts(s.e, s.n, s.w || 10, s.d || 10, s.rot));
        for (const W of s.wings || []) { const r = (s.rot || 0) * Math.PI / 180, cc = Math.cos(r), sn = Math.sin(r); add(s.kind + ' wing', nm, rectPts(s.e + W.dx * cc + W.dz * sn, s.n - W.dx * sn + W.dz * cc, W.w, W.d, s.rot)); }
      } else if (s.kind === 'footprint' && s.p && s.p.length >= 6) add('footprint', nm, s.p.slice());
      else if ((s.kind === 'tower' || s.kind === 'statue' || s.kind === 'flagpole') && s.e != null) { const r = s.r || (s.kind === 'statue' ? 0.8 : 0.4); add(s.kind, nm, rectPts(s.e, s.n, 2 * r, 2 * r, 0)); }
      else if (s.kind === 'net' && s.p) { for (let i = 0; i + 3 < s.p.length; i += 2) { const e0 = s.p[i], n0 = s.p[i + 1], e1 = s.p[i + 2], n1 = s.p[i + 3], l = Math.hypot(e1 - e0, n1 - n0); if (l < 0.5) continue; add('net', nm, rectPts((e0 + e1) / 2, (n0 + n1) / 2, 0.6, l, Math.atan2(e1 - e0, n1 - n0) * 180 / Math.PI)); } }
      else if (s.kind === 'houses' && s.p && !s.area) { for (let i = 0; i + 1 < s.p.length; i += 2) add('houses', nm, rectPts(s.p[i], s.p[i + 1], 8, 8, 0)); }
      else if (s.kind === 'houses' && s.p && s.area) add('houses area', nm, s.p.slice());
    }
    (S.carts || []).forEach((q, i) => add('cart', '#' + (i + 1), rectPts(q[0], q[1], 1.3, 2.6, q[2] || 0), { cart: q }));
    // 1. on the course's playing surfaces
    const onPlay = [];
    for (const t of things) {
      const n = {}; for (const [x, z] of t.pts) { const w = what(x, z); if (w) n[w] = (n[w] || 0) + 1; }
      const bad = Object.keys(n).filter((k) => n[k] >= MIN_HIT[k]);
      if (bad.length) onPlay.push({ kind: t.kind, name: t.name, at: [Math.round(t.poly[0]), Math.round(t.poly[1])], on: n, samples: t.pts.length });
    }
    // 2. near a hole's line of play
    const inLine = [];
    D.holes.forEach((H, hi) => {
      const L = H.line; if (!L || L.length < 4) return;
      for (const t of things) {
        if (!/^(building|clubhouse|grandstand|shelter|footprint|net|cart|tower|statue|flagpole|houses)/.test(t.kind)) continue;
        let best = null; for (const [x, z] of t.pts) { const q = segD(L, x, z); if (q.s > 25 && q.s < q.len - 5 && (!best || q.d < best.d)) best = q; }   // past the tee box, short of the green's back
        if (best && best.d < LINE_M) inLine.push({ hole: hi + 1, kind: t.kind, name: t.name, at: [Math.round(t.poly[0]), Math.round(t.poly[1])], d: K.r1(best.d), s: Math.round(best.s), len: Math.round(best.len) });
      }
    });
    // 3. trees
    const treeHits = {}; const treeList = [];
    for (const t of R.trees2) { const w = what(t[0], t[1]); if (w && w !== 'fairway') { treeHits[w] = (treeHits[w] || 0) + 1; if (treeList.length < 12) treeList.push({ on: w, at: [Math.round(t[0]), Math.round(t[1])], h: K.r1(t[2]), r: K.r1(t[3]) }); } else if (w === 'fairway') treeHits.fairway = (treeHits.fairway || 0) + 1; }
    // 4. heights in each hole the tour builds
    const floats = [];
    holes.forEach((h, hi) => {
      const F = h.real && h.real.frame; if (!F) return;
      const B = h.bounds, q = { x: 0, z: 0 }, m2h = (e, n) => { q.x = -(e - F.oE) * F.fN + (n - F.oN) * F.fE; q.z = (e - F.oE) * F.fE + (n - F.oN) * F.fN; return q; };
      for (const t of things) {
        let worst = 0, inside = 0, at = null;
        for (let i = 0; i < t.poly.length; i += 2) {
          const e = t.poly[i], n = t.poly[i + 1]; m2h(e, n); if (q.x < B.minX + 2 || q.x > B.maxX - 2 || q.z < B.minZ + 2 || q.z > B.maxZ - 2) continue;
          inside++; const d = h.height(q.x, q.z) - ground(e, n); if (Math.abs(d) > Math.abs(worst)) { worst = d; at = [Math.round(e), Math.round(n)]; }
        }
        if (inside && Math.abs(worst) > FLOAT_M) floats.push({ hole: hi + 1, kind: t.kind, name: t.name, at, dy: K.r2(worst), how: worst > 0 ? 'buried (hole ground above its base)' : 'floating (hole ground below its base)' });
      }
    });
    const row = { course: c.key, structures: things.filter((t) => t.kind !== 'cart').length, carts: (S.carts || []).length, onPlay: onPlay.length, inLine: inLine.length, trees: treeHits, floats: floats.length };
    rows.push(row); console.log(JSON.stringify(row));
    for (const x of onPlay) {
      const surfs = Object.keys(x.on), sev = surfs.some((s) => s === 'green' || s === 'tee' || s === 'bunker') || (x.kind === 'cart' && surfs.length) ? 'med' : 'low';
      rep.find(sev, 'scenery-on-play', x.kind + (x.name ? ' "' + x.name + '"' : '') + ' at map (' + x.at.join(', ') + ') stands on ' + surfs.map((s) => s + ' (' + x.on[s] + ' of ' + x.samples + ' samples)').join(', '), { where: c.name, numbers: x });
    }
    for (const x of inLine) rep.find(x.kind === 'cart' ? 'med' : 'low', 'scenery-in-line', x.kind + (x.name ? ' "' + x.name + '"' : '') + ' at map (' + x.at.join(', ') + ') is ' + x.d + ' m from hole ' + x.hole + "'s line of play, " + x.s + ' m from its tee (of ' + x.len + ' m)', { where: c.name + ' ' + x.hole, numbers: x });
    const badTrees = Object.keys(treeHits).filter((k) => k !== 'fairway');
    if (badTrees.length) rep.find('med', 'scenery-tree-on-play', badTrees.map((k) => treeHits[k] + ' on ' + k).join(', ') + ' (surveyed trees after the scenery edits)', { where: c.name, numbers: { hits: treeHits, first: treeList } });
    for (const x of floats) rep.find(Math.abs(x.dy) > 1.5 ? 'med' : 'low', 'scenery-height', x.kind + (x.name ? ' "' + x.name + '"' : '') + ' at map (' + x.at.join(', ') + ') in hole ' + x.hole + ': ' + x.how + ' by ' + Math.abs(x.dy) + ' m', { where: c.name + ' ' + x.hole, numbers: x });
  }
  rep.metric('courses', rows);
  rep.find('info', 'scenery', rows.length + ' courses checked: ' + rows.reduce((s, r) => s + r.structures, 0) + ' structures, ' + rows.reduce((s, r) => s + r.carts, 0) + ' carts', {});
  rep.metric('wall_s', Math.round((Date.now() - t0) / 1000));
}
try { main(); } catch (e) { rep.error(e); console.error(e); }
rep.write();
