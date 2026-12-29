// Round 32, unplayable spots (Taylor, Dec 29: "you can kind of go off the map down to the right... I'm down off a cliff, not in
// the water though... on the side of a cliff"; if it's unplayable it should be out of bounds, without messing up the game).
// On every hole of every course (Node, the build's own engine and scenery), a fan of wild shots from the tee and from spots
// along the hole: driver and 7-iron at 60-112% power, aimed from 45 degrees left to 45 right of the line, with left and right
// swipes. Every ball that comes to rest in play (not out of bounds, not in water, not holed) is checked:
//   steep     the ground under it slopes more than STEEP_DEG (a cliff or canyon face, not a playable lie)
//   drop      the ground falls or rises more than DROP_M within 3 m of it (on the edge of a cliff)
//   edge      it lies outside or at the edge of the hole's built ground (off the map)
// Each spot is reported once per hole (clustered), worst first, with where it is. These must be out of bounds or a penalty area.
//   node test/qa/cliffs.js [--site DIR] [--out DIR] [--courses k] [--quick]
'use strict';
const Q = require('./qalib.js');
const o = Q.args('qa-cliffs'), rep = new Q.QAReport('qa-cliffs', o);
const E = Q.engine(o.site), S = E.S;
const STEEP_DEG = 32, DROP_M = 4, EDGE_M = 6, BELOW_M = 12, CLIFF_M = 6;
const CLUBS = ['DR', '7I'].map((id) => E.CLUBS.find((c) => c.id === id)).filter(Boolean);
const POWERS = o.quick ? [0.8, 1.1] : [0.6, 0.8, 1.0, 1.12], AIMS = o.quick ? [-40, -20, 0, 20, 40] : [-45, -35, -25, -15, -5, 5, 15, 25, 35, 45], DEVS = o.quick ? [0] : [-0.5, 0, 0.5];

function rest(h, x, z, club, power, aim, dev) {
  const lie = club.id === 'DR' ? S.TEE : S.FAIRWAY, sp = E.shotParams(club, Math.min(power, 1), dev, lie), b = new E.Ball();
  b.place(h, x, z); b.launch(sp.speed * (power > 1 ? 1.03 : 1), sp.launch, aim + (sp.aimOff || 0), sp.spin, sp.side);
  const ev = []; let n = 0;
  while ((b.state === 'air' || b.state === 'roll') && n++ < 60000) { ev.length = 0; b.step(h, E.DT, ev); }
  return b;
}
function check(h, b) {
  const sf = h.surface(b.x, b.z); if (b.state !== 'rest' || sf === S.OB || sf === S.WATER || h.pondAt(b.x, b.z)) return null;
  const nrm = h.normal(b.x, b.z, {}), steep = Math.acos(Math.min(1, Math.abs(nrm.y))) * 180 / Math.PI;
  const y0 = h.height(b.x, b.z); let drop = 0;
  for (let a = 0; a < 8; a++) { const dx = Math.cos(a * Math.PI / 4) * 3, dz = Math.sin(a * Math.PI / 4) * 3; drop = Math.max(drop, Math.abs(h.height(b.x + dx, b.z + dz) - y0)); }
  // down in a canyon: well below the line of play beside it (the centre line's ground at the nearest point)
  let below = 0; try { const ci = h.centerInfo(b.x, b.z, {}); if (ci && ci.s != null && h.pointAtS) { const P = h.pointAtS(Math.max(0, ci.s)); if (P) { below = h.height(P.x, P.z) - y0;
    // only a drop that goes over a cliff counts (Taylor: "down off a cliff"): somewhere between the line and the ball the ground falls
    // CLIFF_M within 10 m; a long gentle hillside is a real lie
    if (below > BELOW_M) { const L = Math.hypot(b.x - P.x, b.z - P.z), n = Math.max(2, Math.ceil(L)), hs = []; for (let i = 0; i <= n; i++) hs.push(h.height(P.x + (b.x - P.x) * i / n, P.z + (b.z - P.z) * i / n)); let cl = 0; const w = Math.max(1, Math.round(10 * n / Math.max(L, 1))); for (let i = 0; i + w < hs.length; i++) cl = Math.max(cl, hs[i] - hs[i + w]); if (cl < CLIFF_M) below = 0; } } } } catch (e) { below = 0; }
  const B = h.bounds, edge = B ? Math.min(b.x - B.minX, B.maxX - b.x, b.z - B.minZ, B.maxZ - b.z) : 1e9;
  const why = []; if (steep > STEEP_DEG) why.push('a ' + Math.round(steep) + '\u00b0 slope'); if (drop > DROP_M) why.push('a ' + drop.toFixed(1) + ' m drop within 3 m'); if (below > BELOW_M) why.push(Math.round(below) + ' m below the hole beside it'); if (edge < EDGE_M) why.push(edge < 0 ? 'off the built ground' : 'at the edge of the built ground');
  return why.length ? { below: Math.round(below), x: +b.x.toFixed(1), z: +b.z.toFixed(1), steep: Math.round(steep), drop: +drop.toFixed(1), edge: Math.round(edge), why, sf: E.SURF_NAMES ? E.SURF_NAMES[sf] : sf } : null;
}

const list = Q.courseList(E, o.courses); let shots = 0; const tot = {};
for (const c of list) {
  const holes = Q.holesOf(E, c); tot[c.key] = 0;
  holes.forEach((h, k) => {
    const where = c.name + ' hole ' + (k + 1), spots = [], pin = h.pin, tee = h.tee;
    // starts: the tee, then 40% and 70% of the way to the pin on the centre line
    const starts = [[tee.x, tee.z, true]]; for (const f of [0.4, 0.7]) starts.push([tee.x + (pin.x - tee.x) * f, tee.z + (pin.z - tee.z) * f, false]);
    for (const [sx, sz, isTee] of starts) {
      const line = Math.atan2(pin.x - sx, pin.z - sz);
      for (const club of CLUBS) { if (!isTee && club.id === 'DR') continue;
        for (const p of POWERS) for (const a of AIMS) for (const d of DEVS) { shots++; const b = rest(h, sx, sz, club, p, line + a * Math.PI / 180, d); const r = check(h, b); if (r) spots.push(Object.assign(r, { from: isTee ? 'tee' : 'fairway', club: club.id, power: p, aim: a })); }
      }
    }
    // cluster within 15 m, keep the worst of each
    const cl = []; for (const s of spots.sort((a, b) => (b.steep + b.drop * 5) - (a.steep + a.drop * 5))) if (!cl.some((x) => Math.hypot(x.x - s.x, x.z - s.z) < 15)) cl.push(Object.assign(s, { n: spots.filter((y) => Math.hypot(y.x - s.x, y.z - s.z) < 15).length }));
    for (const s of cl.slice(0, 5)) rep.add('solid', s.steep > 45 || s.drop > 8 || s.below > 20 ? 'blocker' : s.why.length === 1 && ((s.below > 0 && s.below < 18) || s.edge < EDGE_M) ? 'polish' : 'fix',   // past the hole's drawn area alone: the land there is drawn (far land), checked by picture (Pebble 6), so polish 'unplayable-spot', 'a ball can stop in play ' + s.why.map((w) => /below|off the built|at the edge/.test(w) ? w : 'on ' + w).join(' and ') + ' (' + s.n + ' of the wild shots; e.g. ' + s.club + ' at ' + Math.round(s.power * 100) + '% aimed ' + (s.aim > 0 ? s.aim + '\u00b0 right' : -s.aim + '\u00b0 left') + ' from the ' + s.from + '): it should be out of bounds or a penalty area', { where, numbers: s, integrity: false });
    tot[c.key] += cl.length;
  });
}
rep.metric('shots', shots); rep.metric('spots_per_course', tot);
rep.add('solid', 'note', 'cliffs-summary', shots + ' wild shots; unplayable resting spots (clustered) per course: ' + Object.entries(tot).map(([k, v]) => k + ' ' + v).join(', '));
rep.write();
