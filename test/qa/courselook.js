// Course look checks (Dec 30, after Taylor's Little Course notes: "It's not flat enough ... I see a mound on the left", "There's
// also a tree in the fairway on 6", "There's no road that should get in the way on hole 8", "There is no bunker on hole 9",
// "Clearly the checks are not really working"). The earlier checks tested that the game runs; these test what a golfer sees.
//
//   node test/qa/courselook.js [--courses k1,k2] [--holes 1,6] [--out DIR] [--json]
//
// For every hole of every real course, as the tour builds it (the scenery files applied):
//  (a) bumps: the ground across each fairway's full width and the tee-to-green landing corridor, every 2 m, against a smooth
//      local fit (a quadratic over 15 m round each point). A bump or dip over 1 ft (0.3 m) is flagged. Tee pads: level within 0.3 m.
//  (b) in play: no tree crown, bunker, water, road, cart path, cart, building or other structure inside the hole's fairway, tee or
//      green, or across the direct tee-to-green line (4 m either side), unless course-rules.json lists it as a hazard Taylor asked for.
//      course-rules.json can also say a course has no carts at all (Augusta).
//  (c) overlaps: no hole's tee, fairway or green on another's, and no hole's line of play over another hole's tee or green.
// Results: findings per hole. A course listed in course-rules.json "clean" must show zero findings for the checks named there
// (bumps, objects, overlap, carts, or all): those are blocking (sev high). Every other course's findings are listed (sev med / info)
// for later rounds. When a round cleans another course, add it to "clean" so it stays clean.
'use strict';
const fs = require('fs'), path = require('path');
const K = require('../kit/lib.js');
const o = K.args('courselook'), rep = new K.Report('courselook', o);
const xi = (k) => { const i = o.extra.indexOf(k); return i >= 0 ? o.extra[i + 1] : null; };
const RULES = JSON.parse(fs.readFileSync(path.join(__dirname, 'course-rules.json'), 'utf8'));
const onlyHoles = xi('--holes') ? xi('--holes').split(',').map(Number) : null;

const BUMP = 0.3, TEE_BUMP = 0.3, FIT_R = 15, STEP = 2, CORR_W = 12, LINE_W = 4;
// geometry helpers (map frame, metres)
function polyM(a, k) { return a.map((v) => v * k); }
function inPoly(p, x, z) { let ins = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) { const ax = p[j], az = p[j + 1], bx = p[i], bz = p[i + 1]; if ((az > z) !== (bz > z) && x < (bx - ax) * (z - az) / (bz - az) + ax) ins = !ins; } return ins; }
function distSeg(x, z, ax, az, bx, bz) { const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1; let t = ((x - ax) * dx + (z - az) * dz) / l2; t = Math.max(0, Math.min(1, t)); return [Math.hypot(x - ax - t * dx, z - az - t * dz), t]; }
function distPoly(p, x, z) { let b = 1e9; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) b = Math.min(b, distSeg(x, z, p[j], p[j + 1], p[i], p[i + 1])[0]); return inPoly(p, x, z) ? -b : b; }
function bbox(p) { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); z0 = Math.min(z0, p[i + 1]); z1 = Math.max(z1, p[i + 1]); } return { x0, x1, z0, z1 }; }
// a polyline's distance and arc length at a point
function along(L, x, z) { let bd = 1e9, bs = 0, acc = 0; for (let i = 0; i + 3 < L.length; i += 2) { const l = Math.hypot(L[i + 2] - L[i], L[i + 3] - L[i + 1]); const [d, t] = distSeg(x, z, L[i], L[i + 1], L[i + 2], L[i + 3]); if (d < bd) { bd = d; bs = acc + t * l; } acc += l; } return { d: bd, s: bs, len: acc }; }
function polysTouch(a, b, pad) {   // two outlines overlap (sampled): any vertex of one inside the other, or edges within pad
  const A = bbox(a), B = bbox(b); if (A.x1 + pad < B.x0 || B.x1 + pad < A.x0 || A.z1 + pad < B.z0 || B.z1 + pad < A.z0) return false;
  for (let i = 0; i < a.length; i += 2) if (distPoly(b, a[i], a[i + 1]) < pad) return true;
  for (let i = 0; i < b.length; i += 2) if (distPoly(a, b[i], b[i + 1]) < pad) return true;
  return false;
}
function lineCrossesPoly(L, p, pad, sFrom, sTo) {   // a polyline (with arc range) passes within pad of / through an outline
  let acc = 0;
  for (let i = 0; i + 3 < L.length; i += 2) {
    const l = Math.hypot(L[i + 2] - L[i], L[i + 3] - L[i + 1]), n = Math.max(1, Math.ceil(l / 1));
    for (let k = 0; k <= n; k++) { const s = acc + l * k / n; if (s < sFrom || s > sTo) continue; const x = L[i] + (L[i + 2] - L[i]) * k / n, z = L[i + 1] + (L[i + 3] - L[i + 1]) * k / n; if (distPoly(p, x, z) < pad) return s; }
    acc += l;
  }
  return null;
}
function polylineHits(P, w, test) { for (let i = 0; i + 3 < P.length; i += 2) { const l = Math.hypot(P[i + 2] - P[i], P[i + 3] - P[i + 1]), n = Math.max(1, Math.ceil(l / 1.5)); for (let k = 0; k <= n; k++) { const x = P[i] + (P[i + 2] - P[i]) * k / n, z = P[i + 1] + (P[i + 3] - P[i + 1]) * k / n; const r = test(x, z, w); if (r) return r; } } return null; }
// least squares: a quadratic in (x, z) through points (centred), returns the value at the centre
function quadAt(pts, cx, cz) {
  const A = new Float64Array(36), b = new Float64Array(6);
  for (const [x0, z0, h] of pts) { const x = x0 - cx, z = z0 - cz, v = [1, x, z, x * x, x * z, z * z]; for (let i = 0; i < 6; i++) { b[i] += v[i] * h; for (let j = 0; j < 6; j++) A[i * 6 + j] += v[i] * v[j]; } }
  for (let i = 0; i < 6; i++) A[i * 6 + i] += 1e-6;
  // Gaussian elimination
  const M = Array.from({ length: 6 }, (_, i) => Array.from(A.slice(i * 6, i * 6 + 6)).concat([b[i]]));
  for (let c = 0; c < 6; c++) { let p = c; for (let r = c + 1; r < 6; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r; [M[c], M[p]] = [M[p], M[c]]; if (Math.abs(M[c][c]) < 1e-12) continue; for (let r = 0; r < 6; r++) if (r !== c) { const f = M[r][c] / M[c][c]; for (let k = c; k < 7; k++) M[r][k] -= f * M[c][k]; } }
  return M[0][6] / (M[0][0] || 1);
}
function planeResid(pts) {   // max |residual| of a plane fit
  const n = pts.length; if (n < 4) return 0; let sx = 0, sz = 0, sh = 0; for (const [x, z, h] of pts) { sx += x; sz += z; sh += h; } sx /= n; sz /= n; sh /= n;
  let a = 0, bb = 0, c = 0, d = 0, e = 0; for (const [x, z, h] of pts) { const X = x - sx, Z = z - sz, H = h - sh; a += X * X; bb += X * Z; c += Z * Z; d += X * H; e += Z * H; }
  const det = a * c - bb * bb || 1, gx = (d * c - e * bb) / det, gz = (a * e - bb * d) / det; let m = 0;
  for (const [x, z, h] of pts) m = Math.max(m, Math.abs(h - sh - gx * (x - sx) - gz * (z - sz))); return m;
}

function main() {
  const E = K.engine(o.site), courses = K.courseList(E, o.courses).filter((c) => c.real);
  const summary = {};
  for (const c of courses) {
    const holes = K.holesOf(E, c), R = E.realCourse(c.idx), D = R.d, SC = (globalThis.CourseScenery || {})[c.key] || {};
    const rules = RULES.courses[c.key] || {}, clean = (RULES.clean[c.key] || []), sevFor = (check) => clean.includes(check) || clean.includes('all') ? 'high' : 'med';
    const allow = rules.allow || [];
    const allowed = (hole, kind, x, z) => allow.some((a) => a.hole === hole && a.kind === kind && (a.near == null || Math.hypot(x - a.near[0], z - a.near[1]) < (a.r || 15)));
    const greens = D.greens.map((g) => polyM(g, 0.1)), fairs = D.fair.map((f) => polyM(f, 0.1)), tees = D.tees.map((t) => polyM(t, 0.1));
    const bunkers = R.bunkers.map((b) => polyM(b, 0.1)), water = D.water.map((w) => polyM(w.p, 0.1));
    // tee pads belong to the hole whose tee (line start) is nearest, within 35 m
    const teeOf = tees.map((t) => { const B = bbox(t), cx = (B.x0 + B.x1) / 2, cz = (B.z0 + B.z1) / 2; let bi = -1, bd = 35; D.holes.forEach((H, i) => { const d = Math.hypot(H.line[0] - cx, H.line[1] - cz); if (d < bd) { bd = d; bi = i; } }); return bi; });
    const roads = (SC.structures || []).filter((s) => s.kind === 'road').map((s) => ({ p: s.p, w: (s.w || 7) / 2, name: s.name || 'road' }));
    const paths = (SC.paths || []).map((p) => ({ p, w: ((SC.pathStyle && SC.pathStyle.w) || 2.4) / 2 }));
    const carts = SC.carts || [];
    const blds = (SC.structures || []).filter((s) => s.kind !== 'road').map((s) => ({ s, p: s.p && s.p.length > 4 ? s.p : s.e != null ? [s.e - (s.w || 4) / 2, s.n - (s.d || 4) / 2, s.e + (s.w || 4) / 2, s.n - (s.d || 4) / 2, s.e + (s.w || 4) / 2, s.n + (s.d || 4) / 2, s.e - (s.w || 4) / 2, s.n + (s.d || 4) / 2] : s.p }));
    const cs = summary[c.key] = { bumps: 0, inPlay: 0, overlap: 0, holes: {} };
    const add = (check, hn, id, what, extra) => {
      const sev = (extra && extra.sev) || sevFor(check); cs[check === 'bumps' ? 'bumps' : check === 'objects' || check === 'carts' ? 'inPlay' : 'overlap']++;
      (cs.holes[hn] = cs.holes[hn] || []).push(id + ': ' + what);
      rep.find(sev, 'look-' + id, what, Object.assign({ where: c.name + ' ' + hn, check, course: c.key, hole: hn }, extra || {}));
    };
    D.holes.forEach((H, hi) => {
      const hn = hi + 1; if (onlyHoles && !onlyHoles.includes(hn)) return;
      const h = holes[hi], L = H.line, G = greens[hi], gb = bbox(G), gc = [L[L.length - 2], L[L.length - 1]];
      const own = (H.fair || []).map((i) => fairs[i]), myTees = tees.filter((_, i) => teeOf[i] === hi);
      const total = along(L, gc[0], gc[1]).len;
      // the tee's far end and the green's front along the line
      let teeEnd = 0; for (const t of myTees) for (let i = 0; i < t.length; i += 2) { const a = along(L, t[i], t[i + 1]); if (a.d < 20) teeEnd = Math.max(teeEnd, a.s); }
      let greenFront = total; for (let i = 0; i < G.length; i += 2) { const a = along(L, G[i], G[i + 1]); if (a.d < 30) greenFront = Math.min(greenFront, a.s); }
      // map -> hole frame (realHole's)
      const oE = L[0], oN = L[1], i1 = Math.min(24, L.length - 2); let fE = L[i1] - oE, fN = L[i1 + 1] - oN; { const l = Math.hypot(fE, fN); fE /= l; fN /= l; }
      const hAt = (e, n) => h.height(-(e - oE) * fN + (n - oN) * fE, (e - oE) * fE + (n - oN) * fN);
      // ---- (a) bumps
      const B = bbox(L); for (const f of own) { const b = bbox(f); B.x0 = Math.min(B.x0, b.x0); B.x1 = Math.max(B.x1, b.x1); B.z0 = Math.min(B.z0, b.z0); B.z1 = Math.max(B.z1, b.z1); }
      const pts = [], near = (x, z, list, r) => list.some((p) => distPoly(p, x, z) < r);
      for (let x = Math.floor(B.x0 - CORR_W); x <= B.x1 + CORR_W; x += STEP) for (let z = Math.floor(B.z0 - CORR_W); z <= B.z1 + CORR_W; z += STEP) {
        const a = along(L, x, z); if (a.s < teeEnd + 8 || a.s > greenFront - 3) continue;
        const inF = own.some((f) => inPoly(f, x, z) && a.d < 35), inC = a.d < CORR_W; if (!inF && !inC) continue;
        // a tee pad's bank (pads are raised on purpose), a green's surround, a bunker's lip and a pond's bank are not the fairway's
        if (near(x, z, greens, 5) || near(x, z, bunkers, 3) || near(x, z, water, 4) || near(x, z, tees, 8)) continue;
        const cr = (gc[0] - L[0]) * (z - L[1]) - (gc[1] - L[1]) * (x - L[0]);   // > 0: left of the line looking down the hole
        pts.push([x, z, hAt(x, z), a.s, cr > 0 ? a.d : -a.d]);
      }
      let worst = null; const flagged = [];
      for (const p of pts) {
        const nb = pts.filter((q) => Math.abs(q[0] - p[0]) <= FIT_R && Math.abs(q[1] - p[1]) <= FIT_R && Math.hypot(q[0] - p[0], q[1] - p[1]) <= FIT_R);
        if (nb.length < 12) continue;
        const r = p[2] - quadAt(nb.map((q) => [q[0], q[1], q[2]]), p[0], p[1]);
        if (!worst || Math.abs(r) > Math.abs(worst.r)) worst = { r, p };
        if (Math.abs(r) > BUMP) flagged.push({ r, p });
      }
      if (flagged.length) {
        flagged.sort((a, b) => Math.abs(b.r) - Math.abs(a.r)); const f = flagged[0], side = f.p[4] > 0 ? 'left' : 'right';
        add('bumps', hn, 'bump', (f.r > 0 ? 'a mound ' : 'a dip ') + Math.round(Math.abs(f.r) * 3.28 * 10) / 10 + ' ft ' + (f.r > 0 ? 'high' : 'deep') + ' ' + Math.round(f.p[3] * 1.094) + ' yd from the tee, ' + Math.round(Math.abs(f.p[4])) + ' m ' + side + ' of the line (' + flagged.length + ' spots over 1 ft)', { at: [f.p[0], f.p[1]].map(Math.round), r: K.r2(f.r) });
      }
      rep.metric(c.key + '.h' + hn + '.bumpMaxFt', worst ? K.r1(Math.abs(worst.r) * 3.28) : 0);
      for (const t of myTees) {
        const b = bbox(t), tp = []; for (let x = b.x0; x <= b.x1; x += 1) for (let z = b.z0; z <= b.z1; z += 1) if (distPoly(t, x, z) < -0.8) tp.push([x, z, hAt(x, z)]);
        const m = planeResid(tp); if (m > TEE_BUMP) add('bumps', hn, 'tee-not-level', 'a tee pad is ' + Math.round(m * 3.28 * 10) / 10 + ' ft off level', { at: [Math.round(b.x0), Math.round(b.z0)] });
      }
      // ---- (b) objects in play
      const inPlayAt = (x, z, pad) => {   // what part of the hole a spot (with a radius) is on
        if (own.some((f) => distPoly(f, x, z) < -pad * 0.3 || distPoly(f, x, z) < 0)) return 'fairway';
        if (myTees.some((t) => distPoly(t, x, z) < pad)) return 'tee';
        if (distPoly(G, x, z) < pad) return 'green';
        const a = along(L, x, z); if (a.d < LINE_W + pad && a.s > teeEnd && a.s < greenFront) return 'line of play';
        return null;
      };
      // the ball's height over the line: the hole played in equal shots of at most 230 m, each a flight peaking at 18% of its
      // length (12-30 m) halfway. A tree is in play when its top reaches within 1 m of that and its crown is within 2 m of the line
      const nShots = Math.max(1, Math.ceil(total / 230)), shotL = total / nShots, apex = Math.max(12, Math.min(30, shotL * 0.18));
      const ballY = (s) => { const u = (s - Math.floor(Math.min(s, total - 1e-6) / shotL) * shotL) / shotL; return apex * 4 * u * (1 - u); };
      // a bunker or pond the ball flies over in mid-flight is a carry, as real holes are built; one in the last 40% of a shot is
      // where the ball comes down and runs
      const landing = (sx) => { const k = Math.min(nShots - 1, Math.floor(sx / shotL)); return (sx - k * shotL) / shotL > 0.6; };
      const ownNear = (x, z) => own.some((f) => inPoly(f, x, z)) && along(L, x, z).d < 30;
      h.trees.forEach((t) => {   // the hole's own trees, as the game plays it (after it clears the way off the tee)
        const e = t.e, n = t.n, th = t.h, r = t.cr, k = t.kit || t.kind || 'tree', what = th < 3.2 ? 'bush' : 'tree', a = along(L, e, n);
        let where = null;
        if (ownNear(e, n)) where = 'fairway';
        else if (myTees.some((tp) => distPoly(tp, e, n) < 0)) where = 'tee';
        else if (distPoly(G, e, n) < r * 0.5) where = 'green';
        else if (a.s > 2 && a.s < greenFront && a.d < r + 2 && th > ballY(a.s) - 1) where = 'line of play (' + Math.round(th) + ' m tall where the ball is about ' + Math.round(ballY(a.s)) + ' m up)';
        if (!where || allowed(hn, 'tree', e, n)) return;
        add('objects', hn, 'tree-in-play', 'a ' + what + ' (' + k + ') in the ' + where, { at: [Math.round(e), Math.round(n)] });
      });
      // bunkers: in the fairway (near this hole's line), on a tee or green, or across the line short of the green complex (a
      // bunker within 6 m of the green's edge is the green's own); course-rules "noBunkers" lists holes Taylor wants without any
      bunkers.forEach((b) => {
        const bb = bbox(b), cx = (bb.x0 + bb.x1) / 2, cz = (bb.z0 + bb.z1) / 2; if (Math.hypot(cx - gc[0], cz - gc[1]) > total + 60 && Math.hypot(cx - L[0], cz - L[1]) > total + 60) return;
        const greenside = polysTouch(G, b, 6);
        let where = own.some((f) => polysTouch(f, b, -0.5)) && along(L, cx, cz).d < 30 && !greenside ? 'fairway' : myTees.some((t) => polysTouch(t, b, 0)) ? 'tee' : polysTouch(G, b, -0.5) ? 'green' : null;
        if (!where && !greenside) { const sx = lineCrossesPoly(L, b, LINE_W * 0.5, teeEnd, greenFront - 2); if (sx != null && landing(sx)) where = 'line of play'; }
        if (!where && (rules.noBunkers || []).includes(hn) && (greenside || along(L, cx, cz).d < 20)) where = 'hole (Taylor: no bunker on this hole)';
        if (where && !allowed(hn, 'bunker', cx, cz)) add('objects', hn, 'bunker-in-play', 'a bunker in the ' + where, { at: [Math.round(cx), Math.round(cz)] });
      });
      water.forEach((w) => {
        const bb = bbox(w), cx = (bb.x0 + bb.x1) / 2, cz = (bb.z0 + bb.z1) / 2;
        let where = own.some((f) => polysTouch(f, w, -1)) ? 'fairway' : myTees.some((t) => polysTouch(t, w, 0)) ? 'tee' : polysTouch(G, w, -1) ? 'green' : null;
        if (!where) { const sx = lineCrossesPoly(L, w, 0, teeEnd, greenFront - 2); if (sx != null && landing(sx)) where = 'line of play'; }
        if (where && !allowed(hn, 'water', cx, cz)) add('objects', hn, 'water-in-play', 'water in the ' + where, { at: [Math.round(cx), Math.round(cz)] });
      });
      for (const rd of roads) { const hit = polylineHits(rd.p, rd.w, (x, z, w) => inPlayAt(x, z, w) && !allowed(hn, 'road', x, z) ? [inPlayAt(x, z, w), x, z] : null); if (hit) add('objects', hn, 'road-in-play', 'the road ("' + rd.name + '") crosses the ' + hit[0], { at: [Math.round(hit[1]), Math.round(hit[2])] }); }
      for (const pa of paths) { const hit = polylineHits(pa.p, pa.w, (x, z, w) => { const wh = inPlayAt(x, z, w); return wh && wh !== 'tee' && !allowed(hn, 'path', x, z) ? [wh, x, z] : null; }); if (hit) add('objects', hn, 'path-in-play', 'a cart path crosses the ' + hit[0], { at: [Math.round(hit[1]), Math.round(hit[2])] }); }
      for (const ct of carts) { const wh = inPlayAt(ct[0], ct[1], 1.5); if (wh) add('carts', hn, 'cart-in-play', 'a golf cart in the ' + wh, { at: [Math.round(ct[0]), Math.round(ct[1])] }); }
      for (const bl of blds) { if (!bl.p) continue; const bb = bbox(bl.p), cx = (bb.x0 + bb.x1) / 2, cz = (bb.z0 + bb.z1) / 2; if (Math.hypot(cx - gc[0], cz - gc[1]) > total + 60) continue; if ((own.some((f) => polysTouch(f, bl.p, 0)) || polysTouch(G, bl.p, 1) || lineCrossesPoly(L, bl.p, LINE_W, teeEnd, greenFront) != null) && !allowed(hn, 'structure', cx, cz)) add('objects', hn, 'structure-in-play', 'a ' + (bl.s.kind || 'structure') + (bl.s.name ? ' (' + bl.s.name + ')' : '') + ' in play', { at: [Math.round(cx), Math.round(cz)] }); }
      // ---- (c) overlaps with other holes
      D.holes.forEach((H2, hj) => {
        if (hj === hi) return; const hn2 = hj + 1;
        const own2 = (H2.fair || []).map((i) => fairs[i]), tees2 = tees.filter((_, i) => teeOf[i] === hj), G2 = greens[hj];
        if (hj > hi) {   // pairs once
          const shared = (H.fair || []).filter((i) => (H2.fair || []).includes(i)); if (shared.length) add('overlap', hn, 'shared-fairway', 'shares a fairway outline with hole ' + hn2 + ' (the survey draws one mown area for both)', { sev: 'info' });
          const mine = own.concat(myTees, [G]), theirs = own2.concat(tees2, [G2]);
          for (let a = 0; a < mine.length; a++) for (let b = 0; b < theirs.length; b++) if (!(H.fair || []).some((i) => (H2.fair || []).includes(i) && fairs[i] === mine[a]) && polysTouch(mine[a], theirs[b], -0.5)) {
            const ka = a < own.length ? 'fairway' : a < own.length + myTees.length ? 'tee' : 'green', kb = b < own2.length ? 'fairway' : b < own2.length + tees2.length ? 'tee' : 'green';
            add('overlap', hn, 'holes-overlap', 'its ' + ka + ' runs into hole ' + hn2 + "'s " + kb);
          }
        }
        // our line of play over their tee or green
        // over another hole's tee in mid-flight (past a quarter of the way and more than 25 m short of the green): a hole on top of
        // another. Next to its own tee or within 25 m of its own green it is a shared tee complex, as short courses are routed: listed
        for (const t2 of tees2) { const s = lineCrossesPoly(L, t2, 0, teeEnd, greenFront); if (s != null) { const mid = s > Math.max(teeEnd + 15, total * 0.25) && s < greenFront - 25; add('overlap', hn, 'line-over-tee', 'its line of play crosses hole ' + hn2 + "'s tee " + Math.round(s * 1.094) + ' yd out' + (mid ? '' : ' (beside its own ' + (s < total * 0.5 ? 'tee' : 'green') + ')'), mid ? null : { sev: 'info' }); } }
        { const s = lineCrossesPoly(L, G2, 0, teeEnd, greenFront); if (s != null) add('overlap', hn, 'line-over-green', 'its line of play crosses hole ' + hn2 + "'s green " + Math.round(s * 1.094) + ' yd out'); }
      });
      if (rules.noCarts && carts.length && hi === 0) add('carts', hn, 'carts-on-course', carts.length + ' golf carts on a course that has none (' + rules.noCarts + ')');
    });
    console.log(c.key + ': bumps ' + cs.bumps + ', in play ' + cs.inPlay + ', overlaps ' + cs.overlap);
  }
  rep.metric('summary', summary);
  // a plain table for the report
  const T = ['| Course | Bumps | In play | Overlaps | Blocking |', '|---|---|---|---|---|'];
  for (const [k, v] of Object.entries(summary)) T.push('| ' + k + ' | ' + v.bumps + ' | ' + v.inPlay + ' | ' + v.overlap + ' | ' + ((RULES.clean[k] || []).join(', ') || 'listed only') + ' |');
  fs.writeFileSync(path.join(o.out, 'summary.md'), T.join('\n') + '\n\n' + Object.entries(summary).map(([k, v]) => '## ' + k + '\n' + Object.entries(v.holes).map(([h, l]) => '- Hole ' + h + ': ' + l.join('; ')).join('\n')).join('\n\n') + '\n');
}
try { main(); } catch (e) { rep.error(e); console.error(e); }
const r = rep.write();
process.exitCode = r.counts.high || r.errors.length ? 1 : 0;
