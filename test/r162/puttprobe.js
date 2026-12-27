// round 16.2: putts on real greens. For start points 2..12 m from the pin on green and fringe, putt straight at the pin with the
// game's speed for a flat roll of the pin distance; report actual/target along the line. ENGINE= another engine. node puttprobe.js [course idx..]
const E = require(process.env.ENGINE || '../../engine.js'); E.calibrate();
const S = E.S, cs = process.argv.slice(2).map(Number); if (!cs.length) cs.push(11, 12, 14);
// PLAYS=1: pace each putt for the game's 'plays' number (E.puttPlays), as a player matching the roll card to it would
const speed = (h, b, d, aim) => { const t = process.env.PLAYS && E.puttPlays ? E.puttPlays(h, b.x, b.z, h.pin.x, h.pin.z).plays : d; return E.puttSpeedLine ? E.puttSpeedLine(h, b.x, b.z, aim, t) : E.puttSpeed(h, t); };
for (const CI of cs) {
  const R = E.makeRound('tour-' + E.EVENTS.find((e) => e.course === CI).idx, 6, CI);
  const out = { green: [], fringe: [] }, n = { x: 0, y: 0, z: 0 };
  for (const c of R.holes) {
    const h = E.buildHole(c);
    for (let a = 0; a < 6.283; a += 0.35) for (let r = 2; r <= 12; r += 1.5) {
      const x = h.pin.x + Math.sin(a) * r, z = h.pin.z + Math.cos(a) * r, su = h.surface(x, z);
      if (su !== S.GREEN && su !== S.FRINGE) continue;
      const b = new E.Ball(); b.place(h, x, z); const aim = Math.atan2(h.pin.x - x, h.pin.z - z);
      b.putt(h, speed(h, b, r, aim), aim);
      const ev = []; let i = 0; while (b.state === 'roll' || b.state === 'air') { b.step(h, E.DT, ev); if (++i > 40000) break; }
      const along = b.state === 'holed' ? r : ((b.x - x) * Math.sin(aim) + (b.z - z) * Math.cos(aim));
      h.normal(x, z, n);
      out[su === S.GREEN ? 'green' : 'fringe'].push({ r, k: along / r, dh: h.pin.y - h.height(x, z), holed: b.state === 'holed' });
    }
  }
  for (const k of ['green', 'fringe']) {
    const v = out[k].map((o) => o.k).sort((p, q) => p - q), q = (f) => v[Math.floor(f * (v.length - 1))] || 0;
    const mid = out[k].filter((o) => o.r >= 3.5 && o.r <= 9.5).map((o) => o.k).sort((p, q) => p - q), m = (f) => mid[Math.floor(f * (mid.length - 1))] || 0;
    console.log([E.COURSES[CI].key.padEnd(18), k.padEnd(6), 'n', String(v.length).padStart(4), 'actual/pin P10', 
      q(0.1).toFixed(2), 'P50', q(0.5).toFixed(2), 'P90', q(0.9).toFixed(2), '| 3.5-9.5 m', m(0.1).toFixed(2), m(0.5).toFixed(2), m(0.9).toFixed(2), '| holed %', Math.round(100 * out[k].filter((o) => o.holed).length / Math.max(1, v.length))].join(' '));
  }
}
