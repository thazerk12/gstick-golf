// round 14: can a new player make event 1's cut with the U.S. Kids starter set at 75 mph? The round 2 bot (test/bot.js's swing
// model, skill = swipe spread) plays Willow Creek Open many times with the kids bag and with the House set at 105 mph.
// node test/starter14.js [runs=40] [skill=0.16]
const path = require('path'), E = require('../engine.js'), B = require('../bag.js'), S = E.S;
const RUNS = +(process.argv[2] || 40), SKILL = +(process.argv[3] || 0.16);
let rnd = E.mulberry32(7);
const gauss = () => { let u = 0; while (!u) u = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rnd()); };
function playHole(hole) {
  const b = new E.Ball(); b.place(hole, 0, 0); let strokes = 0, lie = S.TEE; const ev = [];
  while (strokes < 12) {
    const dx = hole.pin.x - b.x, dz = hole.pin.z - b.z, dist = Math.hypot(dx, dz); let aim = Math.atan2(dx, dz); const sx = b.x, sz = b.z; strokes++;
    if (lie === S.GREEN || (lie === S.FRINGE && dist < 15)) { b.putt(hole, E.puttSpeed(hole, dist + 0.35) * (1 + gauss() * 0.07), aim + gauss() * 0.02); }
    else {
      const L = E.SP[lie], clubs = E.CLUBS.filter((c) => !c.putter && !c.empty && (lie === S.TEE || c.id !== 'DR'));
      let club = null; for (let i = clubs.length - 1; i >= 0; i--) if (clubs[i].fullCarry * (lie === S.SAND && clubs[i].sand ? 0.88 : L.ls) >= dist * 0.97) { club = clubs[i]; break; }
      let target = dist;
      if (!club) { club = clubs[0]; const ci = hole.centerInfo(b.x, b.z, {}); const p = hole.pointAtS(ci.s + club.fullCarry * L.ls * 0.95); aim = Math.atan2(p.x - b.x, p.z - b.z); target = club.fullCarry; }
      const ls = lie === S.SAND && club.sand ? 0.88 : L.ls, power = Math.min(1, E.powerFor(club, target / ls * 0.97));
      const sp = E.shotParams(club, power, gauss() * SKILL + gauss() * L.ld, lie); b.launch(sp.speed, sp.launch, aim + sp.aimOff, sp.spin, sp.side);
    }
    let n = 0; while (b.state === 'air' || b.state === 'roll') { ev.length = 0; b.step(hole, E.DT, ev); if (++n > 60000) break; }
    if (b.state === 'holed') return strokes;
    if (b.state === 'water') { strokes++; const d = E.findDrop(hole, b); b.place(hole, d.x, d.z); lie = hole.surface(b.x, b.z); continue; }
    lie = hole.surface(b.x, b.z);
    if (lie === S.OB) { strokes++; b.place(hole, sx, sz); lie = hole.surface(sx, sz); continue; }
    b.state = 'rest';
  }
  return 12;
}
const ev = E.EVENTS[0], round = E.makeRound('tour-0', ev.tier, ev.course), holes = round.holes.map((h) => E.buildHole(h)), cut = round.par + ev.cutRel;
for (const [name, eq] of [['U.S. Kids at 75 mph', B.kidsEq()], ['House set at 105 mph', B.houseEq()]]) {
  E.calibrateBag(B.bagSpec(eq), B.speedMuls(eq.ss));
  let made = 0, tot = 0; const scores = [];
  for (let r = 0; r < RUNS; r++) { const t = holes.reduce((a, h) => a + playHole(h), 0); scores.push(t); tot += t; if (t <= cut) made++; }
  console.log(name.padEnd(22) + ' ' + ev.name + ': par ' + round.par + ', cut ' + cut + ' · average ' + (tot / RUNS).toFixed(1) + ' · made the cut ' + Math.round(100 * made / RUNS) + '% of ' + RUNS);
}
