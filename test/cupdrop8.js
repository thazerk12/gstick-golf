// Round 8 Task 4: does it drop? Every putt whose ball centre passes over the cup, by speed at the cup and how much of the cup it
// catches, and what the player sees: seeded putts on real greens. No rendering.
// usage: node test/cupdrop8.js <before-engine.js> [after-engine.js]
const path = require('path');
const engines = process.argv.slice(2).map(f => { const E = require(path.resolve(f)); E.calibrate(); return [f, E]; });
const run = (E, hole, b) => { const ev = []; let lip = 0, n = 0; while ((b.state === 'roll' || b.state === 'air') && n < 40000) { ev.length = 0; b.step(hole, E.DT, ev); for (const e of ev) if (e.type === 'lip') lip++; n++; } return b.state === 'holed' ? 'in' : lip ? 'lip' : 'miss'; };
for (const [f, E] of engines) {
  console.log('\n' + f + '\n1. flat green, stimp 10, 3 m putts; ball centre 0-6.7 cm off the cup\'s centre (1 mm steps, both cup and ball drawn 1.25x). % holed / % lipped out');
  console.log('  speed at cup (rolls past) |   middle half    |   outer half     |   last 1 cm of the edge');
  for (const v of [0.2, 0.4, 0.6, 0.8, 1.0, 1.2, 1.4, 1.6, 1.8, 2.0, 2.2]) {
    const mu = (1.83 * 1.83) / (2 * 10 * 0.3048) / E.G, hole = Object.assign({}, E.FLAT, { pin: { x: 0, z: 3, y: 0 }, greenRoll: mu, surface() { return E.S.GREEN; } });
    const c = { mid: [0, 0, 0], out: [0, 0, 0], edge: [0, 0, 0] };
    for (let o = 0; o <= 67; o++) { const b = new E.Ball(); b.place(hole, o / 1000, 0); b.putt(hole, Math.sqrt(v * v + 2 * mu * E.G * 3), 0); const r = run(E, hole, b); for (const k of [o < 34 ? 'mid' : 'out', o >= 57 ? 'edge' : null]) if (k) { c[k][0]++; if (r === 'in') c[k][1]++; if (r === 'lip') c[k][2]++; } }
    const s = (a) => (Math.round(100 * a[1] / a[0]) + '% / ' + Math.round(100 * a[2] / a[0]) + '%').padStart(13);
    console.log('  ' + (v.toFixed(1) + ' m/s (' + (v * v / (2 * mu * E.G) * 3.2808).toFixed(1) + ' ft)').padEnd(25) + ' | ' + s(c.mid) + '    | ' + s(c.out) + '    | ' + s(c.edge));
  }
}
// 2. real greens: the same 6,000 putts for every engine, on the green of the last one given (so only the cup check differs)
const mulberry = engines[0][1].mulberry32, H = engines[engines.length - 1][1];
const holes = []; for (let i = 0; i < 24; i++) { const E = H, ev = E.EVENTS[i], r = E.makeRound('tour-' + i, ev.tier, ev.course); holes.push(E.buildHole(r.holes[i % 6])); }
console.log('\n2. 6,000 seeded putts of 1-6 m on 24 tour greens, aimed by a player who reads the line (+-1.5 deg) and misjudges pace');
for (const [f, E] of engines) {
  const rnd = mulberry(77), C = { gentle: [0, 0, 0], firm: [0, 0, 0] };
  for (let i = 0; i < 6000; i++) {
    const h = holes[i % 24], d = 1 + rnd() * 5, a = rnd() * 6.283, x = h.pin.x + Math.sin(a) * d, z = h.pin.z + Math.cos(a) * d, past = (i & 1 ? 0.1 + rnd() * 0.8 : 1.2 + rnd() * 1.6), aim = Math.atan2(h.pin.x - x, h.pin.z - z), err = (rnd() - 0.5) * 3 * Math.PI / 180;
    if (h.greenQ(x, z) > 0.97) continue;
    // the line that reaches the cup's middle at this pace, found with the cup taken away
    const nc = Object.assign(Object.create(h), { pin: { x: 1e6, z: 1e6, y: 0 } }), v = E.puttSpeed(h, d + past + (h.pin.y - h.height(x, z)) / h.greenRoll);
    if (!(v > 0.5)) continue;
    let off = 0; for (let k = 0; k < 5; k++) { const b = new E.Ball(); b.place(nc, x, z); b.putt(nc, v, aim + off); let best = 1e9, side = 0; const ev = []; for (let n = 0; n < 4000 && b.state === 'roll'; n++) { b.step(nc, E.DT, ev); const dx = b.x - h.pin.x, dz = b.z - h.pin.z, q = Math.hypot(dx, dz); if (q < best) { best = q; side = dx * Math.cos(aim) - dz * Math.sin(aim); } } off -= side / d; }
    const b = new E.Ball(); b.place(h, x, z); b.putt(h, v, aim + off + err); const r = run(E, h, b), c = C[i & 1 ? 'gentle' : 'firm']; c[0]++; if (r === 'in') c[1]++; if (r === 'lip') c[2]++;
  }
  for (const k in C) console.log('  ' + f.padEnd(28) + k.padEnd(7) + (k === 'gentle' ? '(0.3-3 ft past)' : '(4-9 ft past)  ') + ' holed ' + (100 * C[k][1] / C[k][0]).toFixed(1) + '%, lipped out ' + (100 * C[k][2] / C[k][0]).toFixed(1) + '%, of ' + C[k][0]);
}
