// Dec 30 Little Course clean-up: Taylor's notes, applied to scenery/little-course.js as it stood before Beta 1.2's two hole 1 and 6
// rounds (main 1f95f62; the studio started over from that version, DECISIONS.md). His words (Dec 29, late):
//   hole 1 "needs to just be pretty flat" (no mound), without touching hole 3
//   hole 6 "It's downhill, but it's not flat enough. I see a mound on the left" / "There's also a tree in the fairway on 6":
//     a smooth even downhill from a raised tee, a flat wide fairway, no mounds, no tree in play, about 158 yd, a pond left (pretty
//     big, not huge) with a tree line behind it, trees up the left outside the fairway, a bunker right, clear of hole 5's bunkers
//   hole 7 "downhill. The tee box needs to be higher with a bit of a flat, just up a little bit with a flat fairway underneath
//     leading up to the hole", clear of the 6th green
//   hole 8 "There's no road that should get in the way on hole 8"   hole 9 "There is no bunker on hole 9"
// and the course look checks (test/qa/courselook.js): no bump over 1 ft in any fairway, nothing in play, no hole on another.
// Rerunnable: it drops what it wrote before (terrain entries with dec30, the holeEdits keys listed in each hole's dec30 list).
//   node tools/dec30_little.js [--dry]
'use strict';
const fs = require('fs'), path = require('path');
const REPO = path.resolve(__dirname, '..'), FILE = path.join(REPO, 'scenery/little-course.js');
const src = fs.readFileSync(FILE, 'utf8'), a = src.indexOf('const d = ') + 10, b = src.indexOf(';\n  if (typeof module');
const d = JSON.parse(src.slice(a, b));

// ---- drop what an earlier run wrote
d.terrain = (d.terrain || []).filter((q) => !q.dec30);
for (const h in d.holeEdits || {}) { const X = d.holeEdits[h]; for (const k of X.dec30 || []) delete X[k]; delete X.dec30; if (!Object.keys(X).length) delete d.holeEdits[h]; }
d.tees.remove = (d.tees.remove || []).filter((q) => !q[2]);
const edit = (h, k, v) => { const X = d.holeEdits[h] = d.holeEdits[h] || {}; if (X[k] !== undefined && !(X.dec30 || []).includes(k)) throw new Error('hole ' + h + ' already has ' + k); X[k] = v; (X.dec30 = X.dec30 || []).includes(k) || X.dec30.push(k); };

// ---- heights from the engine, with the file as it is now (without this tool's edits)
globalThis.CourseScenery = {};
for (const f of fs.readdirSync(path.join(REPO, 'scenery'))) if (f.endsWith('.js')) { const q = require(path.join(REPO, 'scenery', f)); if (q && q.key) globalThis.CourseScenery[q.key] = q; }
globalThis.CourseScenery['little-course'] = d;
const E = require(path.join(REPO, 'engine.js')); E.calibrate();
const idx = E.COURSES.findIndex((c) => c.key === 'little-course'), ev = E.EVENTS.find((e) => e.course === idx);
E.makeRound('tour-' + ev.idx, ev.tier, idx).holes.map((cfg) => E.buildHole(cfg));
const R = E.realCourse(idx), D = R.d, g = E.realGround(idx);
const r1 = (v) => Math.round(v * 10) / 10, r2 = (v) => Math.round(v * 100) / 100;
const bbox = (p) => { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); z0 = Math.min(z0, p[i + 1]); z1 = Math.max(z1, p[i + 1]); } return { x0, x1, z0, z1, cx: (x0 + x1) / 2, cz: (z0 + z1) / 2 }; };
const greensM = D.greens.map((q) => q.map((v) => v / 10)), teesM = D.tees.map((q) => q.map((v) => v / 10)), bunkM = R.bunkers.map((q) => q.map((v) => v / 10));
const ellipse = (cx, cy, ax, by, k, wob) => { const o = []; for (let i = 0; i < k; i++) { const t = 2 * Math.PI * i / k, r = 1 + (wob || 0) * Math.sin(3 * t + 0.7); o.push(r1(cx + ax * r * Math.cos(t)), r1(cy + by * r * Math.sin(t))); } return o; };
// hole 6's green as this tool redraws it (the survey's ran 80 m), for every keep outline below
const G6 = [445, 353], G6P = ellipse(G6[0], G6[1], 12.5, 10.5, 24, 0.04); greensM[5] = G6P;
const green = (h) => greensM[h - 1], bunkerNear = (e, n) => bunkM.filter((q) => { const B = bbox(q); return Math.hypot(B.cx - e, B.cz - n) < 25; });
// a corridor grade that keeps the hole's own fall: the line from the tee's front to the green's front at heights fitted (least
// squares, a straight line) to the ground along it, so a hump or a dip goes and the hole's slope stays
function fitGrade(h, from, to, w, keep, note) {
  const n = 40, xs = [], ys = [];
  for (let i = 0; i <= n; i++) { const u = i / n, e = from[0] + (to[0] - from[0]) * u, nn = from[1] + (to[1] - from[1]) * u; xs.push(u); ys.push(g(e, nn)); }
  const mx = xs.reduce((s, v) => s + v, 0) / xs.length, my = ys.reduce((s, v) => s + v, 0) / ys.length;
  let sxy = 0, sxx = 0; xs.forEach((x, i) => { sxy += (x - mx) * (ys[i] - my); sxx += (x - mx) * (x - mx); });
  const k = sxy / sxx, h0 = my - k * mx, h1 = h0 + k;
  d.terrain.push({ note: 'Dec 30: Little Course ' + h + ' ' + note, dec30: true, grade: [r1(from[0]), r1(from[1]), r2(h0), r1(to[0]), r1(to[1]), r2(h1)], w, fall: 8, keep });
  return [h0, h1];
}
const along = (L, t) => [L[0] + (L[2] - L[0]) * t, L[1] + (L[3] - L[1]) * t];
const toward = (p, q, m) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]); return [p[0] + (q[0] - p[0]) * m / l, p[1] + (q[1] - p[1]) * m / l]; };
const line = (h) => { const L = D.holes[h - 1].line; return [L[0], L[1], L[L.length - 2], L[L.length - 1]]; };
const out = [];

// ---- the drive to the Golf House: only its first stretch off Franklin Road stays (it crossed holes 2, 3, 7, 8 and 9)
const drv = d.structures.find((s) => s.kind === 'road' && s.name === 'The drive to the Golf House');
if (drv && drv.p.length > 8) { drv.p = [191, 344, 210, 337, 216, 336.5]; out.push('drive cut to its first 25 m off Franklin Road'); }
// ---- the cart path that ran across hole 7's tee shot ends by the 8th tee instead
const P0 = d.paths.find((p) => p[0] === 397 && p[1] === 437);
if (P0 && P0.length > 8) { d.paths[d.paths.indexOf(P0)] = [397, 437, 390.6, 424.4, 389.6, 421.4, 387.5, 406.8]; out.push('cart path by hole 7 ends short of its line'); }

// ---- holes 1, 2, 3, 4, 5, 8: their fairways smoothed (no hump or dip over 1 ft), each keeping its own fall; hole 1 without touching
// hole 3. First, so the fairways of 6 and 7 are graded over the ends of theirs
edit(1, 'removeTrees', [[306, 405, 2.5]]);   // a 20 m oak in front of the green, right on the line (the look check)
const smooth = { 1: { w: 40, note: 'pretty flat (Taylor), no mound' }, 2: { w: 36, note: 'smoothed' }, 3: { w: 26, from: 26, note: 'smoothed' }, 4: { w: 26, note: 'smoothed' }, 5: { w: 26, note: 'smoothed' }, 8: { w: 32, note: 'smoothed' } };
for (const h in smooth) {
  const L = line(+h), T = [L[0], L[1]], G = [L[2], L[3]], from = toward(T, G, smooth[h].from || 14);
  let gf = 0; const GB = bbox(green(+h)); gf = Math.max(8, Math.min(18, Math.max(GB.x1 - GB.x0, GB.z1 - GB.z0) / 2 + 3)); const to = toward(G, T, gf);
  const keep = greensM.filter((_, i) => i !== h - 1).concat([green(+h)]).concat(+h === 1 ? bunkerNear(341, 417) : []).map((q) => q.map(r1));
  const [h0, h1] = fitGrade(h, from, to, smooth[h].w, keep, smooth[h].note); out.push('hole ' + h + ': ' + r2(h0) + ' to ' + r2(h1));
}
// ---- hole 6: 158 yd, tee raised, the green redrawn, a pond left with trees behind, trees up the left, a bunker right
{
  const tee = [446, 208], gc = G6;
  // the old pads in the way (one sat in the fairway) go; one raised pad behind them
  for (const q of teesM) { const B = bbox(q); if (B.cx > 418 && B.cx < 470 && B.cz > 212 && B.cz < 290) d.tees.remove.push([r1(B.cx), r1(B.cz), 'dec30']); }
  edit(6, 'tee', tee); edit(6, 'card', 158); edit(6, 'addTees', [[437, 203, 455, 203, 455, 213, 437, 213]]);
  // the green: about 25 x 21 m (the survey's ran 80 m north and south, under hole 7's tee shot)
  edit(6, 'green', { p: G6P, at: gc });
  // the survey's two fairway outlines round the old green (they ran under the new pond and onto the new green) become hole 7's
  // fairway under its tee shot (below); hole 6's own is the fairway added here (hole 5's green surround was listed as 6's too)
  edit(6, 'fair', []);   // its addFair below is then its only fairway
  // fairway: wide and open, kept off hole 5's green and bunkers (5 m) on the left
  edit(6, 'addFair', [[438, 214, 454, 214, 459, 228, 461, 260, 461, 300, 460, 325, 456, 340, 446, 343, 435, 341, 431, 330, 432, 300, 440, 296, 441, 262, 437, 240]]);
  // pond left of the landing area, north of hole 5's green
  edit(6, 'addWater', [{ p: ellipse(419, 315, 12.5, 12, 22, 0.06) }]);
  // the green-side bunker, right
  edit(6, 'addBunkers', [[456, 338, 459.5, 336.6, 462.6, 338.2, 463.6, 342, 462.6, 346.4, 459.6, 348, 457, 346.6, 455.6, 342.6]]);
  // trees: every tree in the corridor, on the tee and round the new pond goes; a line behind the pond, more up the left
  const rm = []; for (const t of R.trees2) { const [e, n] = t; if ((e > 427 && e < 468 && n > 196 && n < 346) || Math.hypot(e - 419, n - 315) < 16) rm.push([r1(e), r1(n), 1]); }
  edit(6, 'removeTrees', rm);
  edit(6, 'addTrees', [[399, 300, 13.5, 4, 3.2], [397.5, 309.5, 12.5, 3.6, 3], [398.5, 319.5, 14, 4.2, 3.4], [400.5, 329, 12.5, 3.8, 3], [405.5, 336.5, 13, 3.9, 3.1],
    [425.5, 218, 12, 3.6, 2.9], [426.5, 229, 13, 4, 3.1], [427, 240.5, 12.5, 3.9, 3], [428, 252, 13.5, 4.2, 3.2], [429, 262.5, 12, 3.6, 2.9]]);
  // the ground: a raised tee, then an even fall to the green, level across, faded round hole 5's green and bunkers and the 7th green
  const keep = [green(5), green(7), ellipse(419, 315, 13.5, 13, 22, 0.06)].map((q) => q.map(r1));   // hole 5's bunkers rise with the fairway beside them
  const hg = g(gc[0], gc[1]);
  d.terrain.push({ note: 'Dec 30: Little Course 6 fairway, an even fall to the green', dec30: true, grade: [446, 224, r2(hg + 1.6), 445.2, 341, r2(hg - 0.1)], w: 34, fall: 10, keep });
  d.terrain.push({ note: 'Dec 30: Little Course 6 raised tee', dec30: true, grade: [446, 208, r2(hg + 2.9)], w: 24, fall: 9, keep: [] });
  out.push('hole 6: tee ' + r2(hg + 2.9) + ' m, fairway ' + r2(hg + 1.6) + ' to ' + r2(hg - 0.1) + ', green ' + r2(hg) + ' (ground at the old tee ' + r2(g(446, 208)) + ')');
}
// ---- hole 7: a raised tee of its own beside hole 2's (theirs stays as it is), a flat fairway falling to the green
{
  const tee = [363, 406.5], L = line(7), gc = [L[2], L[3]], front = toward(gc, tee, 11);
  edit(7, 'tee', tee); edit(7, 'addTees', [[359, 403, 367, 403, 367, 410, 359, 410]]);
  // "a flat fairway underneath leading up to the hole": 14 m wide from 15 m out to the green, in the survey's two outlines that
  // ran round the old 6th green (fairways 28 and 29, both hole 7's), kept 3 m off the 6th green and the 8th tee
  const u = [(gc[0] - tee[0]), (gc[1] - tee[1])], ul = Math.hypot(u[0], u[1]); u[0] /= ul; u[1] /= ul; const nrm = [-u[1], u[0]];
  const strip = (s0, s1, hw) => { const P = (s, o) => [r1(tee[0] + u[0] * s + nrm[0] * o), r1(tee[1] + u[1] * s + nrm[1] * o)]; return [...P(s0, -hw), ...P(s1, -hw), ...P(s1, hw), ...P(s0, hw)]; };
  const gf = ul - 11;
  edit(7, 'replaceFair', { 29: strip(15, 15 + (gf - 15) / 2 + 1, 7), 28: strip(15 + (gf - 15) / 2 - 1, gf + 2, 7) });
  const keep = [G6P].map((q) => q.map(r1));   // the tee pads beside it keep their own height (pad grades at the end)
  const ht = g(tee[0], tee[1]), hf = g(front[0], front[1]), st = toward(tee, gc, 12);
  d.terrain.push({ note: 'Dec 30: Little Course 7 fairway, flat and falling to the green', dec30: true, grade: [r1(st[0]), r1(st[1]), r2(ht - 0.5), r1(front[0]), r1(front[1]), r2(hf + 0.2)], w: 26, fall: 8, keep });
  d.terrain.push({ note: 'Dec 30: Little Course 7 raised tee', dec30: true, grade: [363, 406.5, r2(ht + 1.1)], w: 12, fall: 5, keep: [] });
  out.push('hole 7: tee ' + r2(ht + 1.1) + ', fairway ' + r2(ht - 0.5) + ' to ' + r2(hf + 0.2));
}
// ---- hole 9: no bunker
{ const L = line(9), bs = bunkM.map(bbox).filter((B) => Math.hypot(B.cx - L[2], B.cz - L[3]) < 25); edit(9, 'removeBunkers', bs.map((B) => [r1(B.cx), r1(B.cz), 4])); out.push('hole 9: ' + bs.length + ' bunker(s) out'); }
// ---- every tee pad near a graded fairway keeps its own height (a level pad at the ground's mean inside it), with a 7 m bank, so the
// grades round them never tilt another hole's tee. Hole 6's and 7's new raised pads have their own grades above
{
  const done = [[446, 208], [363, 406.5]], dropped = d.tees.remove.map((q) => [q[0], q[1]]);
  let n = 0;
  for (const q of teesM) {
    const B = bbox(q); if (done.some((p) => Math.hypot(p[0] - B.cx, p[1] - B.cz) < 6) || dropped.some((p) => Math.hypot(p[0] - B.cx, p[1] - B.cz) < 4)) continue;
    if (B.cx < 225 || B.cx > 480 || B.cz < 290 || B.cz > 470) continue;   // the Little Course's own ground only
    // the pad's long axis (principal axis of its corners) and its width across
    const m = q.length / 2; let mx = 0, mz = 0; for (let i = 0; i < q.length; i += 2) { mx += q[i] / m; mz += q[i + 1] / m; }
    let sxx = 0, sxz = 0, szz = 0; for (let i = 0; i < q.length; i += 2) { const x = q[i] - mx, z = q[i + 1] - mz; sxx += x * x; sxz += x * z; szz += z * z; }
    const ang = 0.5 * Math.atan2(2 * sxz, sxx - szz), ux = Math.cos(ang), uz = Math.sin(ang);
    let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9; for (let i = 0; i < q.length; i += 2) { const x = q[i] - mx, z = q[i + 1] - mz, s1 = x * ux + z * uz, s2 = -x * uz + z * ux; a0 = Math.min(a0, s1); a1 = Math.max(a1, s1); b0 = Math.min(b0, s2); b1 = Math.max(b1, s2); }
    const w = b1 - b0, c2 = (b0 + b1) / 2, e0 = a0 + w / 2 * 0, e1 = a1;
    let hs = 0, hn = 0; for (let t = 0.1; t < 1; t += 0.2) for (let k = 0.2; k < 1; k += 0.3) { const s1 = a0 + (a1 - a0) * t, s2 = b0 + (b1 - b0) * k; hs += g(mx + s1 * ux - s2 * uz, mz + s1 * uz + s2 * ux); hn++; }
    const P = (s1) => [r1(mx + s1 * ux - c2 * uz), r1(mz + s1 * uz + c2 * ux)];
    // hole 2's tee (its own now that hole 7 has one) a little lower: Taylor's Mark it 1 wants hole 2 "slightly uphill" and it rose
    // only 0.8 m (qa/marks-expect.json wants 1 m)
    const lower = Math.hypot(B.cx - 362.9, B.cz - 396) < 4 ? 0.4 : 0;
    d.terrain.push({ note: 'Dec 30: tee pad kept level at its height', dec30: true, grade: [...P(e0), r2(hs / hn - lower), ...P(e1), r2(hs / hn - lower)], w: r1(w), fall: 7, keep: [] }); n++;
  }
  out.push(n + ' tee pads kept level');
}
// hole 8's bunker is Taylor's (Mark it 9, Dec 28: "There should be a bunker near here")
if (!process.argv.includes('--dry')) fs.writeFileSync(FILE, src.slice(0, a) + JSON.stringify(d) + src.slice(b));
console.log(out.join('\n'));
