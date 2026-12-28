// Round 20 (course looks): fairway outlines that OpenStreetMap mappers drew as ruler-straight boxes (Torrey Pines South has
// sides of 100-200 m and square corners; real fairways are smooth curving ribbons) are rounded off and given a gentle
// natural edge. Only outlines with a straight side of at least MIN_SIDE m are touched; the area is kept (the edge moves out
// or in by the area lost to the rounding), and an outline with no such side is left exactly as it is, so a second run
// changes nothing. Edits courses/<key>.js in place (the repo copy; the project-files originals stay as they were).
//   node tools/fair_smooth.js KEY [KEY...] [--dry]   (run once per course: round 20 ran it on torrey-south, torrey-north, santaluz)
'use strict';
const fs = require('fs'), path = require('path');
const MIN_SIDE = 22;      // m: a side this long and straight is a mapper's ruler line, not a mown edge
const STEP = 2;           // m: resample spacing
const SIGMA = 6;          // m: rounding (a square corner ends up with a ~9 m radius, as a mown fairway's turn)
const WOBBLE = 1.1;       // m: the natural edge along what was a straight side (two long waves, 45 and 19 m)
const TOL = 0.12;         // m: simplify back to this

function area(P) { let a = 0; for (let i = 0, n = P.length; i < n; i++) { const p = P[i], q = P[(i + 1) % n]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; }
function perim(P) { let s = 0; for (let i = 0, n = P.length; i < n; i++) { const p = P[i], q = P[(i + 1) % n]; s += Math.hypot(q[0] - p[0], q[1] - p[1]); } return s; }
function normals(P, sgn) {   // outward unit normals (sgn: +1 for counter-clockwise)
  const n = P.length, N = [];
  for (let i = 0; i < n; i++) { const a = P[(i - 1 + n) % n], b = P[(i + 1) % n]; let dx = b[0] - a[0], dy = b[1] - a[1]; const l = Math.hypot(dx, dy) || 1; N.push([sgn * dy / l, -sgn * dx / l]); }
  return N;
}
function dp(P, tol) {   // Douglas-Peucker on a closed ring (split at the two farthest-apart points)
  const n = P.length; if (n < 8) return P;
  let ia = 0, ib = 0, best = -1; for (let i = 0; i < n; i++) { const d = Math.hypot(P[i][0] - P[0][0], P[i][1] - P[0][1]); if (d > best) { best = d; ib = i; } }
  const keep = new Uint8Array(n); keep[ia] = keep[ib] = 1;
  const rec = (i, j) => {   // i < j (indices into an unrolled ring)
    const A = P[i % n], B = P[j % n]; let md = -1, mk = -1;
    for (let k = i + 1; k < j; k++) { const C = P[k % n], dx = B[0] - A[0], dy = B[1] - A[1], l2 = dx * dx + dy * dy; let t = l2 ? ((C[0] - A[0]) * dx + (C[1] - A[1]) * dy) / l2 : 0; t = Math.max(0, Math.min(1, t)); const d = Math.hypot(C[0] - A[0] - t * dx, C[1] - A[1] - t * dy); if (d > md) { md = d; mk = k; } }
    if (md > tol) { keep[mk % n] = 1; rec(i, mk); rec(mk, j); }
  };
  rec(ia, ib); rec(ib, ia + n);
  return P.filter((_, i) => keep[i]);
}
function smooth(P, seed) {
  const n0 = P.length, sgn = area(P) > 0 ? 1 : -1, A0 = Math.abs(area(P));
  // resample, remembering how straight and long the original side under each point was
  const Q = [], straight = [];
  for (let i = 0; i < n0; i++) {
    const a = P[i], b = P[(i + 1) % n0], L = Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.max(1, Math.round(L / STEP));
    for (let j = 0; j < k; j++) { Q.push([a[0] + (b[0] - a[0]) * j / k, a[1] + (b[1] - a[1]) * j / k]); straight.push(Math.min(1, Math.max(0, (L - 12) / (MIN_SIDE - 12)))); }
  }
  const n = Q.length, s = [0]; for (let i = 1; i < n; i++) s.push(s[i - 1] + Math.hypot(Q[i][0] - Q[i - 1][0], Q[i][1] - Q[i - 1][1]));
  const tot = s[n - 1] + Math.hypot(Q[0][0] - Q[n - 1][0], Q[0][1] - Q[n - 1][1]);
  // Gaussian along the outline (closed), wide enough to round corners
  const R = [], W = []; const win = Math.ceil(3 * SIGMA / STEP) + 2;
  for (let i = 0; i < n; i++) {
    let x = 0, y = 0, w = 0, ws = 0;
    for (let d = -win; d <= win; d++) {
      const j = (i + d + n) % n; let ds = Math.abs(s[j] - s[i]); ds = Math.min(ds, tot - ds);
      const k = Math.exp(-ds * ds / (2 * SIGMA * SIGMA)); x += Q[j][0] * k; y += Q[j][1] * k; ws += straight[j] * k; w += k;
    }
    R.push([x / w, y / w]); W.push(ws / w);
  }
  // a natural edge where the side was a ruler line
  const N = normals(R, sgn), ph = seed * 1.618;
  for (let i = 0; i < n; i++) {
    const u = s[i], o = WOBBLE * W[i] * (0.7 * Math.sin(u / 45 * 6.2832 + ph) + 0.45 * Math.sin(u / 19 * 6.2832 + ph * 2.3));
    R[i] = [R[i][0] + N[i][0] * o, R[i][1] + N[i][1] * o];
  }
  // keep the area: move the edge out by what the rounding took
  const A1 = Math.abs(area(R)), d = (A0 - A1) / perim(R), N2 = normals(R, sgn);
  for (let i = 0; i < n; i++) R[i] = [R[i][0] + N2[i][0] * d, R[i][1] + N2[i][1] * d];
  return dp(R, TOL);
}
function maxSide(P) { let m = 0; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; m = Math.max(m, Math.hypot(b[0] - a[0], b[1] - a[1])); } return m; }

const keys = process.argv.slice(2).filter((a) => !a.startsWith('--')), dry = process.argv.includes('--dry');
for (const key of keys) {
  const f = path.join(__dirname, '..', 'courses', key + '.js'), src = fs.readFileSync(f, 'utf8'), lines = src.split('\n');
  const li = lines.findIndex((l) => l.startsWith('(function (r) { const d = ')); if (li < 0) throw new Error('format: ' + f);
  const pre = '(function (r) { const d = ', json = lines[li].slice(pre.length, lines[li].lastIndexOf(';')), d = JSON.parse(json);
  const fa = json.indexOf('"fair":[['), fb = json.indexOf(']]', fa) + 2; if (fa < 0 || JSON.stringify(d.fair) !== json.slice(fa + 7, fb)) throw new Error('format (fair): ' + key);
  let n = 0, a0 = 0, a1 = 0;
  d.fair = d.fair.map((p, i) => {
    const P = []; for (let k = 0; k < p.length; k += 2) P.push([p[k] / 10, p[k + 1] / 10]);
    if (maxSide(P) < MIN_SIDE) return p;
    const S = smooth(P, i + 1); n++; a0 += Math.abs(area(P)); a1 += Math.abs(area(S));
    const out = []; for (const q of S) out.push(Math.round(q[0] * 10), Math.round(q[1] * 10)); return out;
  });
  console.log(key + ': ' + n + ' of ' + d.fair.length + ' fairway outlines rounded; area ' + Math.round(a0) + ' -> ' + Math.round(a1) + ' m2');
  if (!dry) { lines[li] = pre + json.slice(0, fa + 7) + JSON.stringify(d.fair) + json.slice(fb) + ';'; fs.writeFileSync(f, lines.join('\n')); }
}
