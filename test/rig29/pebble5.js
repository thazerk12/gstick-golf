// Round 29 sweep: the Pebble Beach 5 ball that hung in the air 40 s and rested 0.22 m up (bots.js, player 'short', from a bunker).
// Probes the ground around (-22.9, 165) and drops / chips balls there. node test/rig29/pebble5.js
'use strict';
const K = require('../kit/lib.js'), E = K.engine(K.REPO);
const c = K.courseList(E, ['pebble-beach'])[0], h = K.holesOf(E, c)[4];
const X = +(process.argv[2] || -22.9), Z = +(process.argv[3] || 165);
const S = E.S, nm = (s) => Object.keys(S).find((k) => S[k] === s);
console.log('hole', h.par, Math.round(h.len), 'pin', h.pin.x.toFixed(1), h.pin.z.toFixed(1));
for (let dz = -1; dz <= 1; dz += 0.25) { const row = []; for (let dx = -1; dx <= 1; dx += 0.25) row.push(h.height(X + dx, Z + dz).toFixed(2)); console.log((Z + dz).toFixed(2), row.join(' ')); }
console.log('surface', nm(h.surface(X, Z)), 'trees near', h.trees.filter((t) => Math.hypot(t.x - X, t.z - Z) < 8).map((t) => [t.x.toFixed(1), t.z.toFixed(1), t.r, t.h])); 
// drop tests
let bad = 0;
for (let k = 0; k < 400; k++) {
  const b = new E.Ball(), x = X + (Math.random() - 0.5) * 3, z = Z + (Math.random() - 0.5) * 3;
  b.place(h, x, z); b.launch(2 + Math.random() * 25, 10 + Math.random() * 50, Math.random() * 6.28, 3000, 0); b.state = 'air';
  let n = 0, air = 0; const ev = [];
  while ((b.state === 'air' || b.state === 'roll') && n < 60000) { if (b.state === 'air') air += E.DT; ev.length = 0; b.step(h, E.DT, ev); n++; }
  const dy = b.y - h.height(b.x, b.z) - E.BALL_R;
  if (air > 15 || Math.abs(dy) > 0.03 && b.state !== 'holed' && b.state !== 'water') { bad++; if (bad < 8) console.log('BAD', { from: [x.toFixed(2), z.toFixed(2)], end: [b.x.toFixed(2), b.y.toFixed(2), b.z.toFixed(2)], state: b.state, air: air.toFixed(1), t: b.t && b.t.toFixed(1), dy: dy.toFixed(2), surf: nm(h.surface(b.x, b.z)) }); }
}
console.log('bad', bad, 'of 400');
// shots from the bunker side straight at the face, toward the pin
{
  let bad2 = 0; const S2 = [];
  for (let k = 0; k < 3000; k++) {
    const b = new E.Ball(), x = X - 2 - Math.random() * 18, z = Z + (Math.random() - 0.5) * 16;
    if (h.surface(x, z) !== S.SAND && k % 2) continue;
    b.place(h, x, z); const aim = Math.atan2(h.pin.x - x, h.pin.z - z) + (Math.random() - 0.5) * 0.4;
    b.launch(4 + Math.random() * 18, 15 + Math.random() * 45, aim, 2000 + Math.random() * 6000, (Math.random() - 0.5) * 800); b.state = 'air';
    let n = 0, air = 0; const ev = [];
    while ((b.state === 'air' || b.state === 'roll') && n < 60000) { if (b.state === 'air') air += E.DT; ev.length = 0; b.step(h, E.DT, ev); n++; }
    const dy = b.y - h.height(b.x, b.z) - E.BALL_R;
    if (air > 15 || (Math.abs(dy) > 0.03 && b.state !== 'holed' && b.state !== 'water')) { bad2++; if (S2.length < 6) S2.push({ from: [x.toFixed(2), z.toFixed(2), Object.keys(S).find((q) => S[q] === h.surface(x, z))], end: [b.x.toFixed(2), b.y.toFixed(2), b.z.toFixed(2)], state: b.state, air: air.toFixed(1), dy: dy.toFixed(2) }); }
  }
  console.log('face shots bad', bad2, JSON.stringify(S2, null, 0));
}
