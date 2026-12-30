// Player-eye view sets for test/kit/closeups.js --views (Little Course clean-up round, Dec 30).
// For each hole: a low view from behind the tee and one from mid-fairway, both at eye height looking at the green.
//   node test/qa/viewset.js --courses little-course [--holes 1,6] [--azaleas N] > views.json
// --azaleas N adds N close-ups of Augusta's azaleas (8-10 m away, eye height) near holes 10, 12, 13, 16.
'use strict';
const K = require('../kit/lib.js');
const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : d; };
const E = K.engine(K.REPO), courses = K.courseList(E, opt('--courses', 'little-course').split(','));
const only = opt('--holes', null) ? opt('--holes').split(',').map(Number) : null, nAz = +opt('--azaleas', 0);
const out = [];
for (const c of courses) {
  K.holesOf(E, c); const R = E.realCourse(c.idx), D = R.d;
  D.holes.forEach((H, i) => {
    const hn = i + 1; if (only && !only.includes(hn)) return;
    const L = H.line, n = L.length / 2, t = [L[0], L[1]], g = [L[2 * n - 2], L[2 * n - 1]];
    let dx = L[2] - L[0], dz = L[3] - L[1]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    const back = [t[0] - dx * 3, t[1] - dz * 3];
    out.push({ key: c.key, hole: hn, from: [back[0], back[1], 1.7], look: [g[0], g[1], 1.0], file: c.key + '_h' + hn + '_tee.png', what: 'hole ' + hn + ' from the tee' });
    // mid-fairway: halfway along the line of play
    let tot = 0; const seg = []; for (let k = 0; k < n - 1; k++) { const s = Math.hypot(L[2 * k + 2] - L[2 * k], L[2 * k + 3] - L[2 * k + 1]); seg.push(s); tot += s; }
    let want = tot * 0.5, k = 0; while (k < seg.length - 1 && want > seg[k]) { want -= seg[k]; k++; }
    const u = seg[k] ? want / seg[k] : 0, m = [L[2 * k] + (L[2 * k + 2] - L[2 * k]) * u, L[2 * k + 1] + (L[2 * k + 3] - L[2 * k + 1]) * u];
    out.push({ key: c.key, hole: hn, from: [m[0], m[1], 1.7], look: [g[0], g[1], 1.0], file: c.key + '_h' + hn + '_mid.png', what: 'hole ' + hn + ' from mid-fairway' });
  });
  if (nAz && c.key === 'augusta') {
    const az = []; R.trees2.forEach((tr, j) => { if (R.kit[j] === 'gorse' || R.kit[j] === 'azalea') az.push(tr); });
    const near = (h, k2) => { const L = D.holes[h - 1].line, g = [L[L.length - 2], L[L.length - 1]]; return az.filter((tr) => Math.hypot(tr[0] - g[0], tr[1] - g[1]) < 140).slice(0, k2); };
    let picks = []; for (const h of [13, 10, 12, 16]) picks = picks.concat(near(h, 2));
    picks.slice(0, nAz).forEach((tr, j) => {
      const ang = j * 1.3, d = 9;
      out.push({ key: 'augusta', hole: 13, from: [tr[0] + Math.sin(ang) * d, tr[1] + Math.cos(ang) * d, 1.6], look: [tr[0], tr[1], 0.9], file: 'augusta_azalea_' + (j + 1) + '.png', what: 'azalea close-up ' + (j + 1) });
    });
  }
}
process.stdout.write(JSON.stringify(out, null, 1));
