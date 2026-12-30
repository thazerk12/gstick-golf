// Beta 1 gate (FAILS item 4, round 2 item 13): a water drop is never nearer the hole than where the ball last crossed into the water,
// and never far back from it (within FAR m of the crossing, unless it is a stroke-and-distance replay).
//   node test/drop-gate1.js [N per hole]   (ENGINE=<site dir> to run another build)
// Many random water balls on water holes (Sawgrass 17 first): shots from the tee and from random spots short of the green, with
// random aim and power; each one that finishes in the water is dropped with E.findDrop. Checks: the drop is dry, clear of the water
// and not in a building or trunk; it is no nearer the hole than the crossing point (the last dry point on the ball's path, refined
// against the first wet one) unless it is the replay spot (stroke and distance); it is on the green only when it is the replay spot.
'use strict';
const path = require('path');
const K = require('./kit/lib.js');
const site = path.resolve(process.env.ENGINE || path.join(__dirname, '..'));
const E = K.engine(site), S = E.S;
const N = +(process.argv[2] || 80), FAR = +(process.env.FAR || 26);   // round 2 item 13: never far back (DROP.near + a club length)
const CASES = [['sawgrass-stadium', 17], ['sawgrass-stadium', 18], ['sawgrass-stadium', 9], ['legends-north', 2], ['augusta', 12], ['augusta', 16], ['franklin-bridge', 2], ['grey-oaks-palm', 3], ['little-course', 7], ['sawgrass-stadium', 7], ['sawgrass-stadium', 14], ['sawgrass-stadium', 16], ['grey-oaks-palm', 4]];
const list = K.courseList(E);
const rnd = E.mulberry32(20261229);
const wet = (h, x, z) => { const s = h.surface(x, z); return s === S.WATER || s === S.OB; };
let fails = 0, total = 0;
const out = [];
for (const [key, hn] of CASES) {
  const c = list.find((q) => q.key === key); if (!c) { console.log('SKIP', key, '(no such course)'); continue; }
  const h = K.holesOf(E, c)[hn - 1]; if (!h) { console.log('SKIP', key, hn); continue; }
  const pin = h.pin, kinds = { line: 0, lateral: 0, replay: 0 }; let n = 0, tries = 0, bad = 0, worst = 0, onGreen = 0, far = 0, farRest = 0;
  const D = Math.hypot(pin.x, pin.z);
  while (n < N && tries < N * 60) {
    tries++;
    // start: the tee, or a random fairway/rough spot between the tee and the green
    let sx = 0, sz = 0.6;
    if (rnd() < 0.5) { const f = 0.2 + rnd() * 0.6; sx = pin.x * f + (rnd() - 0.5) * 30; sz = pin.z * f + (rnd() - 0.5) * 30; if (wet(h, sx, sz) || h.pondAt(sx, sz)) continue; }
    const d = Math.hypot(pin.x - sx, pin.z - sz);
    const clubs = E.CLUBS.filter((q) => !q.putter); let club = clubs[clubs.length - 1];
    for (let i = clubs.length - 1; i >= 0; i--) if (clubs[i].fullCarry >= d * 0.9) { club = clubs[i]; break; }
    const b = new E.Ball(); b.place(h, sx, sz);
    const aim = Math.atan2(pin.x - sx, pin.z - sz) + (rnd() - 0.5) * 0.5;
    const pow = Math.min(1, Math.max(0.2, E.powerFor(club, d * (0.7 + rnd() * 0.6))));
    const sp = E.shotParams(club, pow, (rnd() - 0.5) * 0.6, S.FAIRWAY);
    b.launch(sp.speed, sp.launch, aim + (sp.aimOff || 0), sp.spin, sp.side || 0);
    let k = 0; const ev = []; while ((b.state === 'air' || b.state === 'roll') && k++ < 60000) { ev.length = 0; b.step(h, E.DT, ev); }
    if (b.state !== 'water') continue;
    n++; total++;
    // the crossing point, found here on its own: the last dry path point, bisected against the next (wet) one
    const P = b.path; let cx = null, cz = 0, wx = null, wz = 0;
    for (let i = P.length - 1; i >= 0; i--) { if (wet(h, P[i][0], P[i][2])) { wx = P[i][0]; wz = P[i][2]; continue; } cx = P[i][0]; cz = P[i][2]; break; }
    if (cx != null && wx != null) { let ax = cx, az = cz, bx = wx, bz = wz; for (let j = 0; j < 12; j++) { const mx = (ax + bx) / 2, mz = (az + bz) / 2; if (wet(h, mx, mz)) { bx = mx; bz = mz; } else { ax = mx; az = mz; } } cx = ax; cz = az; }
    const q = E.findDrop(h, b), kind = q.kind || '?'; kinds[kind] = (kinds[kind] || 0) + 1;
    const dq = Math.hypot(q.x - pin.x, q.z - pin.z), dc = cx == null ? 0 : Math.hypot(cx - pin.x, cz - pin.z);
    const why = [];
    if (wet(h, q.x, q.z) || h.pondAt(q.x, q.z)) why.push('drop in the water / OB');
    if (kind !== 'replay') {
      if (dq < dc - 0.25) why.push('nearer the hole: drop ' + dq.toFixed(1) + ' m vs crossing ' + dc.toFixed(1) + ' m');
      if (h.surface(q.x, q.z) === S.GREEN) { why.push('on the green'); onGreen++; }
    } else if (Math.hypot(q.x - sx, q.z - sz) > 0.01) why.push('replay spot is not the shot origin');
    if (kind !== 'replay') worst = Math.max(worst, dc - dq);
    const fc = cx == null ? 0 : Math.hypot(q.x - cx, q.z - cz), fr = Math.hypot(q.x - b.x, q.z - b.z);
    if (kind !== 'replay') { far = Math.max(far, fc); farRest = Math.max(farRest, fr); if (fc > FAR) why.push('far from the crossing: ' + fc.toFixed(1) + ' m'); }
    if (why.length) { bad++; if (bad <= 3) console.log('  FAIL', key, hn, 'from', sx.toFixed(1), sz.toFixed(1), 'crossing', cx && cx.toFixed(1), cz.toFixed(1), '->', kind, q.x.toFixed(1), q.z.toFixed(1), why.join('; ')); }
  }
  fails += bad;
  const line = key + ' ' + hn + ': ' + n + ' water balls (' + tries + ' shots), drops ' + JSON.stringify(kinds) + ', fails ' + bad + (onGreen ? ', on green ' + onGreen : '') + ', worst (crossing - drop) to hole ' + worst.toFixed(2) + ' m, farthest from crossing ' + far.toFixed(1) + ' m (from the splash ' + farRest.toFixed(1) + ' m)';
  out.push(line); console.log(line);
  if (key === 'sawgrass-stadium' && hn === 17 && n < 20) { console.log('FAIL: too few water balls at Sawgrass 17 to judge'); fails++; }
}
console.log(fails ? 'FAIL ' + fails + ' of ' + total : 'PASS ' + total + ' water balls: every drop is no nearer the hole than where the ball crossed into the water');
process.exit(fails ? 1 : 0);
