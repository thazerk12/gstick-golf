// round 8: the 18 real holes. Lengths, slopes, lies, trees, build time; then a crude bot plays them. node test/augusta8.js [rounds]
// round 11: COURSE=<index in COURSES> for another real course (5-10)
const E = require('../engine.js'); E.calibrate();
const CI = +(process.env.COURSE || E.REAL), R = E.makeRound('tour-' + E.EVENTS.find((e) => e.course === CI).idx, 6, CI), n = { x: 0, y: 0, z: 0 }, sl = (h, x, z) => { h.normal(x, z, n); return 100 * Math.sqrt(1 - n.y * n.y) / n.y; };
console.log('par', R.par, 'holes', R.holes.length);
let yds = 0;
for (const c of R.holes) {
  const t0 = Date.now(), h = E.buildHole(c), ms = Date.now() - t0; yds += h.yards;
  const G = [], bad = []; let a = 0;
  for (let x = h.green.x - h.grx; x < h.green.x + h.grx; x += 0.5) for (let z = h.green.z - h.grx; z < h.green.z + h.grx; z += 0.5) if (h.surface(x, z) === E.S.GREEN) { a++; G.push(sl(h, x, z)); }
  G.sort((p, q) => p - q);
  if (h.surface(0, 0.6) !== E.S.TEE) bad.push('tee lie ' + h.surface(0, 0.6));
  if (h.surface(h.pin.x, h.pin.z) !== E.S.GREEN) bad.push('pin off green');
  let cnt = Array(8).fill(0), N = 0; for (let s = 0; s < h.len; s += 5) for (let o = -80; o <= 80; o += 5) { const p = h.pointAtS(s); cnt[h.surface(p.x + p.nx * o, p.z + p.nz * o)]++; N++; }
  const near = h.trees.filter((t) => h.centerInfo(t.x, t.z, {}).d < 85).length;
  console.log(String(c.index + 1).padStart(2), 'par', h.par, String(h.yards).padStart(3), 'yd  tee->green', (h.height(h.green.x, h.green.z) - h.tee.y).toFixed(1).padStart(6), 'm  green', String(Math.round(a / 4)).padStart(4), 'm2, slope % median', G[G.length >> 1].toFixed(1), 'p90', G[Math.floor(G.length * .9)].toFixed(1), 'pin', sl(h, h.pin.x, h.pin.z).toFixed(1),
    ' trees', h.trees.length, '(' + near + ' in play, ' + h.real.cleared + ' cleared off the tee)  % fw/rough/sand/water', [1, 2, 3, 6].map((k) => (cnt[k] / N * 100).toFixed(0)).join('/'), ms + 'ms', bad.join('; '));
}
console.log('total yards', yds);

// a crude bot (aims at the pin or down the line of play, no reading of slopes, wind or trouble): is every hole playable?
{
  const S = E.S, rnd = E.mulberry32(7), gauss = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(6.2832 * rnd()), N = +process.argv[2] || 12;
  let tot = 0, line = '';
  for (const c of R.holes) {
    const h = E.buildHole(c); let st = 0, pu = 0, pen = 0, cap = 0, bad = 0, tree = 0;
    for (let k = 0; k < N; k++) {
      const b = new E.Ball(); b.place(h, 0, 0.6); let lie = S.TEE, n = 0, ev = [];
      for (;;) {
        const dx = h.pin.x - b.x, dz = h.pin.z - b.z, d = Math.hypot(dx, dz), sx = b.x, sz = b.z; let aim = Math.atan2(dx, dz); n++;
        if (lie === S.GREEN || (lie === S.FRINGE && d < 15)) { pu++; b.putt(h, E.puttSpeed(h, Math.max(0.3, d + 0.4 + (h.pin.y - b.y) / h.greenRoll)) * (1 + gauss() * 0.06), aim + gauss() * 0.015); }
        else {
          const ls = (q) => (lie === S.SAND && q.sand ? 0.88 : E.SP[lie].ls), can = E.CLUBS.filter((q) => !q.putter && (lie === S.TEE || q.id !== 'DR'));
          let q = can.slice().reverse().find((q) => q.fullCarry * ls(q) >= d * 0.97), t = d;
          if (!q) { q = can[0]; const p = h.pointAtS(h.centerInfo(b.x, b.z, {}).s + q.fullCarry * ls(q)); aim = Math.atan2(p.x - b.x, p.z - b.z); t = q.fullCarry; }
          const sp = E.shotParams(q, Math.min(1, E.powerFor(q, t / ls(q) * 0.97)), gauss() * 0.14, lie); b.launch(sp.speed, sp.launch, aim + sp.aimOff, sp.spin, sp.side);
        }
        let i = 0; while (b.state === 'air' || b.state === 'roll') { ev.length = 0; b.step(h, E.DT, ev); for (const e of ev) if (e.type === 'tree') tree++; if (++i > 60000 || !isFinite(b.x + b.y + b.z)) { bad++; break; } }
        if (b.state === 'holed') break;
        lie = h.surface(b.x, b.z);
        if (b.state === 'water') { n++; pen++; const q = E.findDrop(h, b); b.place(h, q.x, q.z); lie = h.surface(b.x, b.z); } else if (lie === S.OB) { n++; pen++; b.place(h, sx, sz); lie = h.surface(sx, sz); } else b.state = 'rest';
        if (n >= 12) { cap++; break; }
      }
      st += n;
    }
    tot += st / N; line += `${c.index + 1}:${(st / N).toFixed(1)}(${h.par}) putts ${(pu / N).toFixed(1)} pen ${(pen / N).toFixed(1)}${cap ? ' cap' + cap : ''}${bad ? ' BAD' + bad : ''} trees ${(tree / N).toFixed(1)} | `;
  }
  console.log('bot, ' + N + ' rounds: ' + tot.toFixed(1) + '\n' + line);
}
