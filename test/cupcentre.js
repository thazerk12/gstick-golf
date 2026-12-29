// Beta 1 gate (Taylor, Dec 29: "Lip outs happen a little too much if ball is center cup and not going toooo fast it should drop").
//   node test/cupcentre.js   (ENGINE=<site dir> to run another build)
// 1. Flat green (stimp 10), 3 m putts: every ball whose track is within 75% of the cup's radius of its middle and reaches the cup
//    at 1.8 m/s or slower drops; an edge hit (85-95% off the middle) at a firm 1.7 m/s still lips out somewhere; a centre ball at
//    2.4 m/s+ (rolling 5 m past) doesn't drop.
// 2. Real greens on every course: random 1-6 m putts; no ball that crosses the cup within 70% of the middle at 1.75 m/s or slower
//    lips out. Prints lip-outs by offset and speed.
'use strict';
const path = require('path');
const K = require('./kit/lib.js');
const E = K.engine(path.resolve(process.env.ENGINE || path.join(__dirname, '..'))), S = E.S;
let fails = 0;
const run = (h, b) => { const ev = []; let n = 0, lip = 0, f = null, v = 0; const pin = h.pin;
  while ((b.state === 'roll' || b.state === 'air') && n++ < 40000) {
    ev.length = 0; const px = b.x, pz = b.z, vx = b.vx, vz = b.vz; b.step(h, E.DT, ev);
    if (f == null && Math.hypot(b.x - pin.x, b.z - pin.z) < E.CUP_R) { v = Math.hypot(vx, vz) || 1e-9; f = Math.abs((px - pin.x) * vz - (pz - pin.z) * vx) / v / E.CUP_R; }
    for (const e of ev) if (e.type === 'lip') lip++;
  }
  return { holed: b.state === 'holed', lip, f, v };
};
// 1. flat
const flat = Object.assign({}, E.FLAT, { pin: { x: 0, z: 3, y: 0 }, greenRoll: (1.83 * 1.83) / (2 * 10 * 0.3048) / E.G, surface() { return S.GREEN; } });
const vFor = (vc) => Math.sqrt(vc * vc + 2 * flat.greenRoll * E.G * 3);
const putt = (off, vc) => { const b = new E.Ball(); b.place(flat, off * E.CUP_R, 0); b.putt(flat, vFor(vc), 0); return run(flat, b); };
let miss = [];
for (const off of [0, 0.15, 0.3, 0.45, 0.6, 0.7, 0.75]) for (const vc of [0.3, 0.6, 0.9, 1.2, 1.4, 1.6, 1.7, 1.75]) { const r = putt(off, vc); if (!r.holed) miss.push(off + 'R@' + vc); }
if (miss.length) { fails++; console.log('FAIL flat: centre balls that did not drop: ' + miss.join(' ')); } else console.log('ok   flat: every ball within 0.75 R of the middle at 1.75 m/s or slower drops (56 putts)');
const edge = [0.85, 0.9, 0.95].map((o) => putt(o, 1.7)); if (!edge.some((r) => r.lip && !r.holed)) { fails++; console.log('FAIL flat: no edge hit at 1.7 m/s lips out'); } else console.log('ok   flat: edge hits at 1.7 m/s still lip out (' + edge.filter((r) => r.lip && !r.holed).length + ' of 3)');
const fast = [0, 0.3].map((o) => putt(o, 2.4)); if (fast.some((r) => r.holed)) { fails++; console.log('FAIL flat: a 2.4 m/s ball dropped'); } else console.log('ok   flat: a 2.4 m/s ball through the middle does not drop');
// 2. real greens
const rnd = E.mulberry32(99), bins = {}; let n = 0, bad = 0;
for (const c of K.courseList(E)) for (const h of K.holesOf(E, c).slice(0, 18)) {
  const pin = h.pin;
  for (let t = 0; t < 40; t++) {
    const d = 1 + rnd() * 5, a = rnd() * 6.283, sx = pin.x + Math.sin(a) * d, sz = pin.z + Math.cos(a) * d;
    if (h.surface(sx, sz) !== S.GREEN) continue;
    const past = rnd() * 1.5, aim = Math.atan2(pin.x - sx, pin.z - sz) + (rnd() - 0.5) * 0.04;
    const b = new E.Ball(); b.place(h, sx, sz); b.putt(h, E.puttSpeedLine(h, sx, sz, aim, d + past), aim);
    const r = run(h, b); if (r.f == null) continue; n++;
    const key = 'off ' + (r.f < 0.5 ? '<0.5' : r.f < 0.75 ? '0.5-0.75' : '>0.75') + ' R, ' + (r.v < 1.2 ? '<1.2' : r.v < 1.6 ? '1.2-1.6' : '>1.6') + ' m/s';
    const q = bins[key] || (bins[key] = { in: 0, lip: 0 }); if (r.holed) q.in++; else if (r.lip) q.lip++;
    if (!r.holed && r.f <= 0.7 && r.v <= 1.75) { bad++; if (bad <= 5) console.log('  FAIL', c.key, h.num || '', 'lipped out ' + r.f.toFixed(2) + ' R off the middle at ' + r.v.toFixed(2) + ' m/s'); }
  }
}
for (const k of Object.keys(bins).sort()) console.log('     ', k.padEnd(26), JSON.stringify(bins[k]));
if (bad) { fails++; console.log('FAIL real greens: ' + bad + ' centre balls lipped out of ' + n); } else console.log('ok   real greens: ' + n + ' putts reached the cup; no centre ball at 1.75 m/s or slower lipped out');
console.log(fails ? 'FAIL ' + fails : 'PASS: centre-cup balls at moderate speed drop; edge hits and fast balls still lip out');
process.exit(fails ? 1 : 0);
