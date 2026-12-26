// Round 8 Task 5: greens 30% smaller across and nothing else moved. Compares every hole of the 24 tour events (and 40 quick
// rounds) between two engines: green width and depth, the ground at 400 points, bunkers, water, trees, wind, green speed, fairway.
// usage: node test/greensize8.js <before-engine.js> [after-engine.js]
const path = require('path'), A = require(path.resolve(process.argv[2])), B = require(path.resolve(process.argv[3] || path.join(__dirname, '../engine.js')));
let n = 0, ratio = [], diff = {}, wa = [], wb = [], off = 0, slope = [0, 0], pinEdge = 1e9; const bad = (k) => { diff[k] = (diff[k] || 0) + 1; };
const rounds = []; for (let i = 0; i < 24; i++) rounds.push(['tour-' + i, A.EVENTS[i].tier, A.EVENTS[i].course]); for (let i = 0; i < 40; i++) rounds.push(['quick-' + i, 1.6 + i * 0.18, i % 4]);
for (const r of rounds) { const ra = A.makeRound(...r), rb = B.makeRound(...r); ra.holes.forEach((c, i) => {
  const a = A.buildHole(c), b = B.buildHole(rb.holes[i]); n++; ratio.push(b.grx / a.grx, b.grz / a.grz); wa.push(2 * a.grx); wb.push(2 * b.grx);
  for (const k of ['pts', 'bunkers', 'ponds', 'trees', 'wind', 'stimp', 'len', 'par', 'bounds', 'fwStart', 'tee']) if (JSON.stringify(a[k]) !== JSON.stringify(b[k])) bad(k);
  for (let q = 0; q < 400; q++) { const x = a.bounds.minX + (a.bounds.maxX - a.bounds.minX) * (q * 0.61803 % 1), z = a.bounds.minZ + (a.bounds.maxZ - a.bounds.minZ) * q / 400; if (a.height(x, z) !== b.height(x, z)) bad('height'); if (a.fwHalf(q) !== b.fwHalf(q)) bad('fairway'); }
  const nn = { x: 0, y: 0, z: 0 }; [a, b].forEach((h, j) => { h.normal(h.pin.x, h.pin.z, nn); slope[j] = Math.max(slope[j], Math.hypot(nn.x, nn.z) / nn.y); });
  pinEdge = Math.min(pinEdge, (1 - b.greenQ(b.pin.x, b.pin.z)) * b.grx); if (b.surface(b.pin.x, b.pin.z) !== B.S.GREEN) off++; }); }
const mm = (a) => Math.min(...a).toFixed(1) + '-' + Math.max(...a).toFixed(1) + ' m, mean ' + (a.reduce((p, q) => p + q, 0) / a.length).toFixed(1);
console.log(n + ' holes. green after/before: ' + Math.min(...ratio).toFixed(4) + '-' + Math.max(...ratio).toFixed(4) + '. width before ' + mm(wa) + ', after ' + mm(wb));
console.log('anything else that differs: ' + (Object.keys(diff).length ? JSON.stringify(diff) : 'nothing') + '. pins off the green: ' + off + ', nearest pin to the edge ' + pinEdge.toFixed(2) + ' m, steepest pin spot ' + (100 * slope[0]).toFixed(1) + '% -> ' + (100 * slope[1]).toFixed(1) + '%');
