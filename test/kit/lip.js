// Round 20 (play): the ball at the lip. Many human-like putts (speed off by up to +-25%, line off by up to +-2 deg, 0.6-8 m) on
// every real green and the flat test green, on the build's own engine (Node). Counts: holed; stopped with the ball overhanging the
// cup's edge (centre within one ball radius outside it: "on the lip"), by how much it overhangs; held at the lip (round 20's pause)
// and whether it then dropped; how long the pause was. Seeded, so two runs of one build match exactly.
//   node test/kit/lip.js [--site DIR] [--courses k1,k2] [--n PUTTS_PER_GREEN] [--json OUT]
'use strict';
const path = require('path'), fs = require('fs');
const K = require('./lib.js');
const argv = process.argv.slice(2), arg = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
const site = path.resolve(arg('--site', path.join(__dirname, '..', '..'))), N = +arg('--n', 400), only = arg('--courses', '') ? arg('--courses').split(',') : null;
const E = K.engine(site), S = E.S, R = E.GREEN_R, C = E.CUP_R;   // the ball as drawn on the green (1.25x), as round 8 rules the cup
const rnd = E.mulberry32(20), tot = { putts: 0, holed: 0, lip: 0, lipBins: [0, 0, 0, 0], hang: 0, hangDrop: 0, hangT: [], holedFromHang: 0, near: 0, timeout: 0 };
function putt(h, x, z, speedK, lineErr) {
  const d = Math.hypot(h.pin.x - x, h.pin.z - z), b = new E.Ball(); b.place(h, x, z);
  b.putt(h, E.puttSpeed(h, (d + 0.4) * speedK), Math.atan2(h.pin.x - x, h.pin.z - z) + lineErr);
  const ev = []; let n = 0, hangT = 0, hung = false;
  while (b.state === 'air' || b.state === 'roll') { ev.length = 0; b.step(h, E.DT, ev); if (b.hangE > 0) { hung = true; hangT = b.hangE; } if (++n > 200000) break; }
  tot.putts++;
  if (b.t > 40) tot.timeout++;
  if (hung) { tot.hang++; tot.hangT.push(hangT); if (b.state === 'holed') tot.hangDrop++; }
  if (b.state === 'holed') { tot.holed++; return; }
  const dc = Math.hypot(b.x - h.pin.x, b.z - h.pin.z);
  if (dc >= C && dc < C + R) { tot.lip++; tot.lipBins[Math.min(3, Math.floor((1 - (dc - C) / R) * 4))]++; }   // overhang 0-25, 25-50, 50-75, 75-100%
  if (dc < C + 0.15) tot.near++;
}
const greens = [];
for (const c of K.courseList(E, only).filter((q) => q.real)) for (const h of K.holesOf(E, c)) greens.push(h);
greens.push(E.FLAT);
for (const h of greens) {
  for (let k = 0; k < N; k++) {
    const d = 0.6 + rnd() * 7.4, a = rnd() * 6.2832, x = h.pin.x + Math.sin(a) * d, z = h.pin.z + Math.cos(a) * d;
    if (h !== E.FLAT && h.surface(x, z) !== S.GREEN) continue;
    putt(h, x, z, 0.75 + rnd() * 0.5, (rnd() - 0.5) * 4 * Math.PI / 180);
  }
}
const pc = (v) => +(v / tot.putts * 100).toFixed(2), hT = tot.hangT.sort((a, b) => a - b);
const out = { site, greens: greens.length, putts: tot.putts, holedPct: pc(tot.holed), onLipPct: pc(tot.lip), onLip: tot.lip, lipByOverhang: { '0-25%': tot.lipBins[0], '25-50%': tot.lipBins[1], '50-75%': tot.lipBins[2], '75-100%': tot.lipBins[3] },
  held: tot.hang, heldDropped: tot.hangDrop, heldDropPct: tot.hang ? +(tot.hangDrop / tot.hang * 100).toFixed(1) : 0,
  pauseS: hT.length ? { min: +hT[0].toFixed(2), median: +hT[hT.length >> 1].toFixed(2), max: +hT[hT.length - 1].toFixed(2) } : null,
  restWithin15cmPct: pc(tot.near), timeouts: tot.timeout };
console.log(JSON.stringify(out, null, 1));
if (arg('--json')) fs.writeFileSync(arg('--json'), JSON.stringify(out, null, 1));
