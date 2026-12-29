// Round 29 sweep: Torrey Pines South 4, where bots.js saw 50 balls still rolling at the 40 s time-out (round 19 had 0).
// Where are those spots, what's the ground like, and does a ball set down there roll for 40 s? node test/rig29/torrey4.js
'use strict';
const K = require('../kit/lib.js'), E = K.engine(K.REPO), S = E.S, nm = (s) => Object.keys(S).find((k) => S[k] === s);
const c = K.courseList(E, ['torrey-south'])[0], h = K.holesOf(E, c)[3];
console.log('hole 4 par', h.par, 'len', Math.round(h.len), 'pin', h.pin.x.toFixed(1), h.pin.z.toFixed(1), 'obDist', h.obDist);
const spots = [[117.2, 374.9], [136.9, 383.7], [88.5, 212.9], [110.7, 367.6]];
for (const [x, z] of spots) {
  const g = h.height(x, z), sx = (h.height(x + 0.5, z) - h.height(x - 0.5, z)), sz = (h.height(x, z + 0.5) - h.height(x, z - 0.5));
  h.centerInfo(x, z, (globalThis.__ci = {}));
  console.log('spot', x, z, 'surface', nm(h.surface(x, z)), 'height', g.toFixed(2), 'slope', Math.hypot(sx, sz).toFixed(3), 'off centre', JSON.stringify(globalThis.__ci));
}
// roll test: a ball set down with a nudge at each spot; how long until it stops, how far
for (const [x, z] of spots) {
  for (const v of [0, 1, 3]) {
    const b = new E.Ball(); b.place(h, x, z); b.vx = v; b.vz = v * 0.3; b.state = 'roll';
    let n = 0; const ev = [], p0 = [x, z]; let path = [];
    while ((b.state === 'air' || b.state === 'roll') && n < 240 * 120) { ev.length = 0; b.step(h, E.DT, ev); n++; if (n % 480 === 0) path.push([+b.x.toFixed(1), +b.z.toFixed(1), +(Math.hypot(b.vx, b.vz)).toFixed(2), nm(h.surface(b.x, b.z))]); }
    console.log('roll from', p0, 'v', v, '->', b.state, 'after', (n * E.DT).toFixed(1), 's at', b.x.toFixed(1), b.z.toFixed(1), 'path', JSON.stringify(path.slice(0, 12)));
  }
}
