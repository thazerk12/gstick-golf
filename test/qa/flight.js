// Round 32, ball flight against real launch-monitor numbers ("Feels like real golf"). Every club at full power on flat ground,
// no wind, on the build's own engine (Node). The game's player isn't a tour pro (the driver carries ~245 yd at full growth), so
// it compares the SHAPE of each shot, which a golfer reads at once, not the yardage:
//   land angle (how steeply it comes down), apex height as a share of carry, hang time, roll after landing as a share of carry,
//   each club's carry as a share of the driver's (gapping), and that loft, spin and land angle climb through the bag.
// Reference: TrackMan's published PGA Tour averages (driver to pitching wedge: launch, spin, max height, land angle, carry),
// with roll and hang times from TrackMan's own tour material. Tolerances are generous; a finding means a golfer would notice.
//   node test/qa/flight.js [--site DIR] [--out DIR]
'use strict';
const Q = require('./qalib.js');
const o = Q.args('qa-flight'), rep = new Q.QAReport('qa-flight', o);
const E = Q.engine(o.site), S = E.S, YD = E.M2YD;

// TrackMan PGA Tour averages (yd, deg, rpm): carry, max height, land angle; hang s and roll yd are typical tour values on firm turf
const REF = {
  DR: { carry: 282, apex: 35, land: 39, hang: 6.8, roll: 22 }, '3W': { carry: 249, apex: 32, land: 44, hang: 6.4, roll: 14 },
  '5W': { carry: 236, apex: 33, land: 48, hang: 6.3, roll: 9 }, '4H': { carry: 225, apex: 31, land: 47, hang: 6.1, roll: 8 },
  '3I': { carry: 218, apex: 30, land: 48, hang: 6.0, roll: 7 }, '4I': { carry: 209, apex: 31, land: 49, hang: 6.0, roll: 6 },
  '5I': { carry: 199, apex: 33, land: 50, hang: 6.0, roll: 5 }, '6I': { carry: 188, apex: 32, land: 50, hang: 5.9, roll: 4 },
  '7I': { carry: 176, apex: 32, land: 50, hang: 5.8, roll: 3 }, '8I': { carry: 164, apex: 31, land: 50, hang: 5.7, roll: 2 },
  '9I': { carry: 152, apex: 30, land: 51, hang: 5.6, roll: 1 }, PW: { carry: 142, apex: 29, land: 52, hang: 5.5, roll: 1 },
};
const TOL = { land: 9, apexShare: 0.4, hang: 0.3, roll: 0.06, gap: 0.08 };   // ± deg; ± share of the ref ratio; ± share; ± share of carry; ± share

function fly(c, power) {
  const lie = c.id === 'DR' ? S.TEE : S.FAIRWAY, sp = E.shotParams(c, power, 0, lie), b = new E.Ball();
  b.place(E.FLAT, 0, 0); b.launch(sp.speed, sp.launch, 0, sp.spin, sp.side);
  let apex = 0, land = null, n = 0; const ev = [];
  while ((b.state === 'air' || b.state === 'roll') && n++ < 100000) {
    const vx = b.vx, vy = b.vy, vz = b.vz, t = b.t; ev.length = 0; b.step(E.FLAT, E.DT, ev); apex = Math.max(apex, b.y);
    if (!land && ev.some((e) => e.type === 'land' || e.type === 'bounce')) land = { ang: Math.atan2(-vy, Math.hypot(vx, vz)) * 180 / Math.PI, t };
  }
  const carry = (b.carry || 0) * YD, total = Math.hypot(b.x, b.z) * YD;
  return { club: c.id, loft: c.loft, spin: Math.round(sp.spin), launch: +sp.launch.toFixed(1), carry: Math.round(carry), total: Math.round(total), roll: Math.round(total - carry), apexYd: +(apex * YD).toFixed(1), land: land ? +land.ang.toFixed(1) : null, hang: land ? +land.t.toFixed(2) : null };
}

const rows = E.CLUBS.filter((c) => !c.putter).map((c) => fly(c, 1));
rep.metric('flights', rows);
const dr = rows.find((r) => r.club === 'DR'), refDr = REF.DR;
for (const r of rows) {
  const ref = REF[r.club], where = r.club + ' full swing';
  if (!ref) continue;
  if (r.land != null && Math.abs(r.land - ref.land) > TOL.land) rep.add('golf', Math.abs(r.land - ref.land) > 15 ? 'fix' : 'polish', 'flight-land-angle', 'the ' + r.club + ' comes down at ' + r.land + '\u00b0; a real ' + r.club + ' lands at about ' + ref.land + '\u00b0 (' + (r.land < ref.land ? 'too flat, it will run like a line drive' : 'too steep, it drops out of the sky') + ')', { where, numbers: r });
  const share = r.apexYd / Math.max(1, r.carry), rs = ref.apex / ref.carry;
  if (Math.abs(share / rs - 1) > TOL.apexShare) rep.add('golf', 'polish', 'flight-apex', 'the ' + r.club + ' peaks at ' + r.apexYd + ' yd for ' + r.carry + ' yd of carry; real shots peak at about ' + Math.round(rs * 100) + '% of carry, this is ' + Math.round(share * 100) + '% (' + (share < rs ? 'too low and flat' : 'too high and floaty') + ')', { where, numbers: r });
  if (r.hang != null) { const hs = r.hang / (r.carry / ref.carry * ref.hang); if (Math.abs(hs - 1) > TOL.hang + 0.2) rep.add('golf', 'polish', 'flight-hang', 'the ' + r.club + ' is in the air ' + r.hang + ' s for ' + r.carry + ' yd; a real shot of that carry hangs about ' + (r.carry / ref.carry * ref.hang).toFixed(1) + ' s', { where, numbers: r }); }
  const rollShare = r.roll / Math.max(1, r.carry), rr = ref.roll / ref.carry;
  if (Math.abs(rollShare - rr) > TOL.roll) rep.add('golf', 'polish', 'flight-roll', 'the ' + r.club + ' rolls ' + r.roll + ' yd after a ' + r.carry + ' yd carry (' + Math.round(rollShare * 100) + '%); on firm turf a real one runs about ' + Math.round(rr * 100) + '%', { where, numbers: r });
  if (dr && r.club !== 'DR') { const g = r.carry / dr.carry, gr = ref.carry / refDr.carry; if (Math.abs(g / gr - 1) > TOL.gap) rep.add('golf', 'polish', 'flight-gapping', 'the ' + r.club + ' carries ' + Math.round(g * 100) + '% of the driver; in a real bag it carries about ' + Math.round(gr * 100) + '%', { where, numbers: r }); }
}
for (let i = 1; i < rows.length; i++) {
  const a = rows[i - 1], b = rows[i]; if (!REF[a.club] || !REF[b.club]) continue;
  if (b.carry >= a.carry) rep.add('golf', 'fix', 'flight-order', 'the ' + b.club + ' carries as far as the ' + a.club + ' (' + b.carry + ' vs ' + a.carry + ' yd)', { where: b.club });
  if (b.spin < a.spin * 0.98) rep.add('golf', 'polish', 'flight-spin-order', 'the ' + b.club + ' spins less than the ' + a.club + ' (' + b.spin + ' vs ' + a.spin + ' rpm)', { where: b.club });
}
// partial wedges keep their shape (a half wedge shouldn't be a line drive)
for (const id of ['PW', 'GW', 'SW', 'LW']) { const c = E.CLUBS.find((x) => x.id === id); if (!c) continue; const h = fly(c, 0.5); rep.metric('half_' + id, h); if (h.land != null && h.land < 35) rep.add('golf', 'polish', 'flight-half-wedge', 'a half ' + id + ' comes down at only ' + h.land + '\u00b0 (real half wedges land steep, 40\u00b0+)', { where: id + ' half swing', numbers: h }); }
rep.add('golf', 'note', 'flight-table', 'club, carry, total, apex, land angle, hang: ' + rows.map((r) => r.club + ' ' + r.carry + '/' + r.total + ' yd, ' + r.apexYd + ' yd high, ' + r.land + '\u00b0, ' + r.hang + ' s').join('; '));
rep.write();
