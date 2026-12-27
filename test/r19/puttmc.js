// Round 19: how consistent putts are with a human-like thumb, by length, on real greens (engine only, as test/r162/puttprobe.js).
// The game's putt: roll = FEEL.putt.dMax (24 m) x pull^2, start speed E.puttSpeedLine for that roll along the aim, aim offset
// dev x 1.7 deg x puttAimK (Taylor's kids putter: puttDevMul 0.95, MOI high), a poor stroke (|dev| 0.15-0.5) loses up to 8.75% pace.
// Thumb models (pull = what the thumb gives, from the pull the readout asks for: sqrt((plays + past) / 24)):
//   card5 / card10: matches the "plays" card, then misses it by 5% / 10% of the pull (log-normal, unbiased)
//   taylor: his own logged putts (shot logs 15.1-16.1, 59 putts over 2.5 m replayed on the real greens: log pull = a + b log need + N(0, s))
// Line: his own logged putt flicks (dev values replayed through this build), with the aim either straight at the pin ('straight') or
// at the aim that holes a perfectly paced putt ('read', the break read).
// DEVS='[...]' (his putt devs) NDRAW=10 node test/r19/puttmc.js out.json [course idx ...]
'use strict';
const E = require('../../engine.js'); E.calibrate();
const S = E.S, fs = require('fs');
const outF = process.argv[2] || '/tmp/puttmc.json', cs = process.argv.slice(3).map(Number);
if (!cs.length) cs.push(11, 14, 15, 4, 10, 5);
let seed = 12345; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const gauss = () => { let u = 0, v = 0; while (u === 0) u = rnd(); v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
const DEVS = JSON.parse(process.env.DEVS || '[0]');   // his putt devs (from replay.js), passed in
const PAST = +(process.env.PAST || 0.4);              // a player aims to finish this far past the hole
const TAY = { a: +(process.env.TA || -0.121), b: +(process.env.TB || 0.707), s: +(process.env.TS || 0.212) };
const D2R = Math.PI / 180, K = 0.95, SNM = 1.05;
// proposals (CONFIGS=base,exp16,cup,assist): exp16 the putt curve roll = 24 m x pull^1.6 (today pull^2); cup the cup's capture speeds
// max 1.63 / firm 1.3 m/s (today 2.05 / 1.6); assist: a putt within 10% of the readout's pace is pulled half way onto it
// CONFIGS runs several in one go, sharing the spots and the break reads: base, exp16, cup, assist
const CUP0 = Object.assign({}, E.CUP);
const CONFIGS = { base: {}, exp16: { exp: 1.6 }, cup: { cup: { max: 1.63, firm: 1.3 } }, assist: { assist: [0.1, 0.5] } };
const RUN = (process.env.CONFIGS || 'base,exp16,cup,assist').split(',');
function roll1(h, x, z, aim, roll, dev) {
  const k = K * (1 + clamp((Math.abs(dev) - 0.15) / 0.35, 0, 1) * -0.06);   // high MOI
  const bad = clamp((Math.abs(dev) - 0.15) / 0.35, 0, 1); roll *= 1 - bad * 0.07 * clamp(SNM - 0.8, 0, 0.3) / 0.2;
  const pAim = aim + dev * 1.7 * D2R * k;
  const b = new E.Ball(); b.place(h, x, z); b.putt(h, E.puttSpeedLine(h, x, z, pAim, roll), pAim);
  const ev = []; let i = 0; while (b.state === 'roll' || b.state === 'air') { b.step(h, E.DT, ev); if (++i > 60000) break; }
  const dx = h.pin.x - x, dz = h.pin.z - z, D = Math.hypot(dx, dz);
  const along = ((b.x - x) * dx + (b.z - z) * dz) / D;
  return { holed: b.state === 'holed', leave: b.state === 'holed' ? 0 : Math.hypot(h.pin.x - b.x, h.pin.z - b.z), k: b.state === 'holed' ? 1 : along / D, side: ((b.z - z) * dx - (b.x - x) * dz) / D, lipped: !!b.lipped, state: b.state };
}
function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
const bands = [['2-4', [2, 3, 4]], ['5-8', [5, 6.5, 8]], ['10-15', [10, 12.5, 15]]];
const models = { card5: (need) => need * Math.exp(0.05 * gauss()), card10: (need) => need * Math.exp(0.10 * gauss()), taylor: (need) => Math.exp(TAY.a + TAY.b * Math.log(need) + TAY.s * gauss()) };
const NDRAW = +(process.env.NDRAW || 24);
const res = {}, spots = [];
for (const CI of cs) {
  const ev = E.EVENTS.find((e) => e.course === CI); const R = E.makeRound('tour-' + ev.idx, 6, CI);
  for (const c of R.holes) {
    const h = E.buildHole(c);
    for (const [band, ds] of bands) for (const d of ds) for (let a = 0; a < 6.283; a += +(process.env.ASTEP || 0.7)) {
      const x = h.pin.x + Math.sin(a) * d, z = h.pin.z + Math.cos(a) * d;
      let ok = true; for (let s = 0; s <= 1.0001; s += 0.1) if (h.surface(h.pin.x + Math.sin(a) * d * s, h.pin.z + Math.cos(a) * d * s) !== S.GREEN) { ok = false; break; }
      if (!ok) continue;
      const pl = E.puttPlays(h, x, z, h.pin.x, h.pin.z), aim0 = Math.atan2(h.pin.x - x, h.pin.z - z);
      // the break read: the aim (within +-10 deg) that holes, or comes closest with, a putt paced for plays + PAST
      let best = { e: 1e9, a: aim0 };
      const tryA = (da) => { const r = roll1(h, x, z, aim0 + da * D2R, pl.plays + PAST, 0); const e = r.holed ? -1 : Math.abs(r.side) + 0.2 * Math.abs(r.k - 1); if (e < best.e) best = { e, a: aim0 + da * D2R }; return e; };
      for (let da = -10; da <= 10; da += +(process.env.RSTEP || 1)) tryA(da);
      const c0 = (best.a - aim0) / D2R; for (let da = c0 - 0.9; da <= c0 + 0.9; da += 0.15) tryA(da);
      spots.push({ CI, hole: c.index, band, d, x, z, plays: pl.plays, rise: pl.rise, aim0, aimR: best.a, h });
    }
  }
}
for (const cn of RUN) {
  console.error('config', cn, new Date().toISOString());
  const cf = CONFIGS[cn], EXP = cf.exp || 2, ASSIST = cf.assist || null; Object.assign(E.CUP, CUP0, cf.cup || {}); seed = 777;
  for (const sp of spots) for (const [mn, M] of Object.entries(models)) for (const line of (process.env.LINES || 'straight,read').split(',')) {
    const key = cn + '|' + sp.band + '|' + mn + '|' + line; const o = res[key] || (res[key] = { n: 0, holed: 0, k: [], leave: [], three: 0, rise: [] });
    const tgt = sp.plays + PAST, need = Math.pow(tgt / 24, 1 / EXP);
    for (let i = 0; i < NDRAW; i++) {
      const pull = clamp(M(need), 0.03, 1.12), dev = DEVS[Math.floor(rnd() * DEVS.length)];
      let roll = 24 * Math.pow(pull, EXP);
      if (ASSIST && Math.abs(roll / tgt - 1) < ASSIST[0]) roll += (tgt - roll) * ASSIST[1];
      const q = roll1(sp.h, sp.x, sp.z, line === 'read' ? sp.aimR : sp.aim0, roll, dev);
      o.n++; if (q.holed) o.holed++; o.k.push(q.k); o.leave.push(q.leave); if (!q.holed && q.leave > 1.5) o.three++; o.rise.push(sp.rise);
    }
  }
}
Object.assign(E.CUP, CUP0);
const qf = (v, p) => { const s = v.slice().sort((a, b) => a - b); return s[Math.floor(p * (s.length - 1))]; };
const summary = {};
for (const [k, o] of Object.entries(res)) summary[k] = { n: o.n, holedPct: +(100 * o.holed / o.n).toFixed(1), k10: +qf(o.k, 0.1).toFixed(2), k50: +qf(o.k, 0.5).toFixed(2), k90: +qf(o.k, 0.9).toFixed(2), leaveP50: +qf(o.leave, 0.5).toFixed(2), leaveP90: +qf(o.leave, 0.9).toFixed(2), longLeavePct: +(100 * o.three / o.n).toFixed(1) };
fs.writeFileSync(outF, JSON.stringify({ spots: spots.length, bySpot: bands.map(([b]) => [b, spots.filter((s) => s.band === b).length]), summary }, null, 1));
for (const [k, v] of Object.entries(summary)) console.log(k.padEnd(24), JSON.stringify(v));
