// Round 29 sweep: does the scorecard camera ('card' mode: orbit r 14 m, pin.y + 7, looking at the pin) and the hole-out orbit
// ('holed': r 2.6 m, pin.y + 1.05) see the pin, or a wall of ground? Mirrors update() in game.js (cases 'holed' and 'card') and the
// 0.35 m ground clamp in updateCamera. Node, engine + scenery as the kit loads them. node test/rig29/cardcam.js
'use strict';
const K = require('../kit/lib.js');
const E = K.engine(K.REPO);
const rows = [];
for (const c of K.courseList(E).filter((c) => c.real)) {
  for (let sd = 0; sd < 12; sd++) {
  const holes = sd === 0 ? K.holesOf(E, c) : E.makeRound('quick-x' + sd, E.COURSES[c.idx].tier || 6, c.idx).holes.map((cfg) => E.buildHole(cfg));
  holes.forEach((h, i) => {
    for (const [mode, R, dy, lookDy] of [['card', 14, 7, 0], ['holed', 2.6, 1.05, 0.05]]) {
      let blocked = 0, buried = 0; const N = 72;
      for (let k = 0; k < N; k++) {
        const a = k / N * Math.PI * 2, p = h.pin;
        const cx = p.x + Math.sin(a) * R, cz = p.z + Math.cos(a) * R;
        let cy = p.y + dy; const gh = h.height(cx, cz) + 0.35; if (cy < gh) { cy = gh; buried++; }
        const ly = p.y + lookDy + 0.3;   // a little up the pole
        let bl = false;
        for (let s = 1; s < 40; s++) { const t = s / 40, x = cx + (p.x - cx) * t, z = cz + (p.z - cz) * t, y = cy + (ly - cy) * t; if (h.height(x, z) > y + 0.02) { bl = true; break; } }
        if (bl) blocked++;
      }
      if (blocked || buried > N * 0.25) rows.push({ course: c.key, seed: sd, hole: i + 1, pin: [+h.pin.x.toFixed(1), +h.pin.z.toFixed(1)], mode, blockedPct: Math.round(blocked / N * 100), clampedPct: Math.round(buried / N * 100) });
    }
  });
  }
}
rows.sort((a, b) => b.blockedPct - a.blockedPct);
console.log(JSON.stringify(rows, null, 0).replace(/\},\{/g, '},\n{'));
console.log('holes with the view of the pin blocked for some of the orbit:', rows.filter((r) => r.blockedPct > 0).length);
