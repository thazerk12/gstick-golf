// Robot test kit (round 33): what the off-the-course rule changes. Engine only.
// node test/kit/offcourse.js --before DIR [--site DIR] [--courses k1,k2] [--out DIR]
// Every hole of every real course, on a 2 m grid over the hole's in-play ground (within obDist of the line, s -45 .. Ls + 48): the lie
// in the build under test against the lie in the build at --before. Counts every cell whose lie changed, by its old lie, and the
// share of each course's rough that went out of bounds; lists the holes with the most changed ground. Fairway, tee, green, fringe
// and water cells must never change (a high finding if any do).
'use strict';
const K = require('./lib.js'), fs = require('fs'), path = require('path');
const o = K.args('offcourse'); let before = null;
for (let i = 0; i < o.extra.length; i++) if (o.extra[i] === '--before') before = path.resolve(o.extra[i + 1]);
if (!before) { console.error('--before DIR'); process.exit(1); }
const rep = new K.Report('offcourse', o), E1 = K.engine(o.site), S = E1.S;
if (process.env.OFF_JSON && E1.OFF) Object.assign(E1.OFF, JSON.parse(process.env.OFF_JSON));   // try other thresholds
const C1 = K.courseList(E1, o.courses).filter((c) => c.real);
const H1 = C1.map((c) => K.holesOf(E1, c));
const E0 = K.engine(before), H0 = C1.map((c) => K.holesOf(E0, c));
const STEP = 2, per = {};
C1.forEach((c, ci) => {
  const pc = per[c.key] = { name: c.name, cells: 0, changed: {}, rough: 0, roughOff: 0, sand: 0, sandOff: 0, holes: {} };
  H1[ci].forEach((h, hi) => {
    const g = H0[ci][hi], B = h.bounds, hn = hi + 1, ci0 = {}; let ch = 0;
    for (let x = Math.ceil(B.minX / STEP) * STEP; x <= B.maxX; x += STEP) for (let z = Math.ceil(B.minZ / STEP) * STEP; z <= B.maxZ; z += STEP) {
      const a = g.surface(x, z); if (a === S.OB) continue;
      pc.cells++;
      const b = h.surface(x, z);
      if (a === S.ROUGH) { pc.rough++; if (b === S.OB) pc.roughOff++; }
      if (a === S.SAND) { pc.sand++; if (b === S.OB) pc.sandOff++; }
      if (a === b) continue;
      const k = E1.SURF_NAMES[a] + '->' + E1.SURF_NAMES[b]; pc.changed[k] = (pc.changed[k] || 0) + 1; ch++;
      if (a !== S.ROUGH && a !== S.SAND) rep.find('high', 'lie-changed', E1.SURF_NAMES[a] + ' became ' + E1.SURF_NAMES[b] + ' at x ' + x + ', z ' + z, { where: c.name + ' ' + hn, course: c.key, hole: hn });
    }
    if (ch) pc.holes[hn] = ch * STEP * STEP;
  });
  const top = Object.entries(pc.holes).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([n, m]) => n + ':' + m + 'm2').join(' ');
  console.log(c.key.padEnd(26), 'in-play cells', pc.cells, 'rough->OB', pc.roughOff, '(' + (100 * pc.roughOff / (pc.rough || 1)).toFixed(2) + '% of rough)', 'sand->OB', pc.sandOff + '/' + pc.sand, JSON.stringify(pc.changed), 'top', top);
  rep.find('info', 'off-course', (pc.roughOff * STEP * STEP) + ' m2 of rough and ' + (pc.sandOff * STEP * STEP) + ' m2 of sand now out of bounds', { where: c.name, course: c.key, holes: pc.holes });
});
rep.metric('perCourse', per);
rep.write();
