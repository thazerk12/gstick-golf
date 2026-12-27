// Round 19: the tee club the game picks (autoClub: the shortest club whose full CARRY reaches 96% of the pin) against one picked by
// where a full swing STOPS (carry + roll on a flat green), for Taylor's par-3 tee shots (onhole.js output). His bag, no wind.
// RIG_W=402 RIG_H=874 node test/r19/clubpick.js SITE onhole.json
'use strict';
const fs = require('fs'), boot = require('../rig16/boot');
(async () => {
  const [site, ohF] = process.argv.slice(2); const g = boot(site); await new Promise((r) => setTimeout(r, 300));
  const T = g.win.__tempo, E = T.E, S = E.S; T.startRound(T.defFor('quick')); const gr = T.G.hole.greenRoll;
  const FLATG = Object.assign({}, E.FLAT, { surface: () => S.GREEN, greenRoll: 0.0509 });
  const fly = (c) => { const sp = E.shotParams(c, 1, 0, S.TEE, null), b = new E.Ball(); b.place(FLATG, 0, 0); b.launch(sp.speed, sp.launch, sp.aimOff, sp.spin, sp.side); const ev = []; let n = 0, land = null;
    while (b.state === 'air' || b.state === 'roll') { b.step(FLATG, E.DT, ev); if (!land && b.landed) land = Math.hypot(b.x, b.z); if (++n > 80000) break; } return { carry: land, total: Math.hypot(b.x, b.z) }; };
  const clubs = E.CLUBS.map((c, i) => ({ i, id: c.id, empty: c.empty, putter: c.putter })).filter((c) => !c.empty && !c.putter).map((c) => Object.assign(c, fly(E.CLUBS[c.i])));
  console.log(clubs.map((c) => `${c.id} carry ${c.carry.toFixed(1)} total ${c.total.toFixed(1)}`).join(' | '));
  const oh = JSON.parse(fs.readFileSync(ohF, 'utf8')).shots.filter((s) => s.now && s.club !== 'PT' && s.stroke === 1 && s.pinM < 200);
  const rows = [];
  for (const s of oh) {
    const byCarry = clubs.slice().reverse().find((c) => c.carry >= s.pinM * 0.96) || clubs[0];
    const byTotal = clubs.slice().reverse().find((c) => c.total >= s.pinM * 0.98) || clubs[0];
    rows.push({ pin: s.pinM, his: s.club, hisPast: +(s.now.alongM - s.pinM).toFixed(1), autoNow: byCarry.id, autoNowPast: +(byCarry.total - s.pinM).toFixed(1), byTotal: byTotal.id, byTotalPast: +(byTotal.total - s.pinM).toFixed(1) });
  }
  const med = (v) => v.slice().sort((a, b) => a - b)[Math.floor(v.length / 2)];
  console.log(JSON.stringify(rows));
  console.log(JSON.stringify({ n: rows.length, hisPastMed: med(rows.map((r) => r.hisPast)), hisPast8: rows.filter((r) => r.hisPast > 8).length, autoPastMed: med(rows.map((r) => r.autoNowPast)), autoPast8: rows.filter((r) => r.autoNowPast > 8).length, byTotalPastMed: med(rows.map((r) => r.byTotalPast)), byTotalPast8: rows.filter((r) => r.byTotalPast > 8).length, byTotalShort8: rows.filter((r) => r.byTotalPast < -8).length }));
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
