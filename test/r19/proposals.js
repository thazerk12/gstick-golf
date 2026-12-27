// Round 19: predicted before / after numbers for the feel proposals, on Taylor's own logged swings (replay.js output), his bag.
// RIG_W=402 RIG_H=874 node test/r19/proposals.js SITE replay.json out.json
// Full and part swings (not putts): thumb dev from this build's replay (tee, no lie), plus the lie's random scatter (SP[lie].ld) drawn
// 400 times per swing from his logged lie; flight on the engine's flat hole from that lie. Options:
//   now        today's rules
//   A1 lieByPow the lie's scatter scaled by smoothstep(0.3, 0.9, power) (a chip from the rough stays on its line)
//   A2 labelThumb the shape label (FADE / DRAW ...) from the thumb's dev only; the ball still takes the lie's scatter
//   A3 labelBall  the shape label only when the ball finishes >= max(3 m, 3% of its carry) off line
//   A4 dead09     the straight zone round the (learned) line 0.06 -> 0.09
// Chips (part swings to a pin <= 30 m): total on a flat green from his lie with his exact pull, for the wedge curve now (pull^1.55), pull^1.3,
// pull^1.8, and the wedges' pull length x1.15 (clubK 1.3 -> 1.5)
'use strict';
const fs = require('fs'), vm = require('vm');
const boot = require('../rig16/boot');
const src = fs.readFileSync(boot.KIT, 'utf8').split('\n');
(async () => {
  const [site, repF, outF] = process.argv.slice(2);
  const g = boot(site); await new Promise((r) => setTimeout(r, 300));
  const w = g.win; w.__sim = g.sim;
  vm.runInContext('(' + src.slice(95, 198).join('\n').replace(/^function pageLib\(\) \{/, 'function () {') + ')()', w);
  const F = w.__feel, T = w.__tempo, G = T.G, E = T.E, FEEL = T.FEEL, S = E.S;
  F.begin();
  const FLATG = Object.assign({}, E.FLAT, { surface: () => S.GREEN, greenRoll: G.hole.greenRoll });
  function fly(sp, H) { const b = new E.Ball(); H = H || E.FLAT; b.place(H, 0, 0); b.launch(sp.speed, sp.launch, sp.aimOff, sp.spin, sp.side); const ev = []; let n = 0, land = null;
    while (b.state === 'air' || b.state === 'roll') { b.step(H, E.DT, ev); if (!land && b.landed) land = { x: b.x, z: b.z }; if (++n > 80000) break; }
    land = land || { x: b.x, z: b.z }; return { carry: Math.hypot(land.x, land.z), offLand: -land.x, total: Math.hypot(b.x, b.z) }; }
  const pm = (f, dead) => { const a = Math.abs(f); return a <= dead ? 0 : Math.sign(f) * Math.min(1.6, (a - dead) / 0.9); };
  const shaped = (dev) => Math.abs(dev) >= 0.12;
  let seed = 4242; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, gauss = () => Math.sqrt(-2 * Math.log(rnd() || 1e-9)) * Math.cos(2 * Math.PI * rnd());
  const R = JSON.parse(fs.readFileSync(repF, 'utf8'));
  const ci = (id) => E.CLUBS.findIndex((c) => c.id === id);
  const opts = ['now', 'A1', 'A2', 'A3', 'A4'], acc = {};
  const groups = (s) => [s.logged.pull >= 0.9 ? 'full' : 'part', 'all'];
  const N = +(process.env.N || 120);
  for (const s of R.shots) {
    if (s.club === 'PT' || !s.now) continue;
    const c = E.CLUBS[ci(s.club)], lie = Math.max(0, E.SURF_NAMES.indexOf(s.lie)), pw = Math.min(1, s.now.power);
    const ld = E.SP[lie].ld * (c.sand && lie === S.SAND ? 0.5 : 1) * E.lieKeep(c, lie).ld;
    const d0 = s.now.dev, f = s.now.f, d09 = -pm(f, 0.09);
    for (const o of opts) {
      let lab = 0, off5 = 0, off10 = 0, thumbOff = 0;
      for (let i = 0; i < N; i++) {
        const z = gauss(), thumb = o === 'A4' ? d09 : d0;
        const scat = z * ld * (o === 'A1' ? E.smoothstep(0.3, 0.9, pw) : 1), dev = thumb + scat;
        const r = fly(E.shotParams(c, pw, dev, lie, null));
        const isLab = o === 'A2' ? shaped(thumb) : o === 'A3' ? Math.abs(r.offLand) >= Math.max(3, 0.03 * r.carry) : shaped(dev);
        if (isLab) lab++; if (Math.abs(r.offLand) > 5) off5++; if (Math.abs(r.offLand) > 10) off10++; if (Math.abs(thumb) > 0.02) thumbOff++;
      }
      for (const gk of groups(s)) { const k = o + '|' + gk; const a = acc[k] || (acc[k] = { n: 0, shapeLabel: 0, off5: 0, off10: 0, thumbOffLine: 0 }); a.n++; a.shapeLabel += lab / N; a.off5 += off5 / N; a.off10 += off10 / N; a.thumbOffLine += thumbOff / N; }
    }
  }
  for (const a of Object.values(acc)) for (const k of ['shapeLabel', 'off5', 'off10', 'thumbOffLine']) a[k] = +a[k].toFixed(1);
  // chips
  const chips = [], maps = { now: { exp: 1.55, k: 1 }, exp13: { exp: 1.3, k: 1 }, exp18: { exp: 1.8, k: 1 }, len15: { exp: 1.55, k: 1.3 / 1.5 } };
  for (const s of R.shots) {
    if (s.club === 'PT' || !s.now || s.logged.pull >= 0.9 || s.pinM > 30) continue;
    const c = E.CLUBS[ci(s.club)], lie = Math.max(0, E.SURF_NAMES.indexOf(s.lie)), row = { club: s.club, lie: s.lie, pinM: s.pinM, pull: s.now.pull };
    for (const [m, M] of Object.entries(maps)) { const p = Math.pow(Math.min(1, s.now.pull * M.k), M.exp); row[m] = +(fly(E.shotParams(c, p, 0, lie, null), FLATG).total / s.pinM).toFixed(3); }
    chips.push(row);
  }
  const qs = (v) => { v = v.slice().sort((a, b) => a - b); const q = (p) => v[Math.floor(p * (v.length - 1))]; const lg = v.map(Math.log), mu = lg.reduce((a, b) => a + b, 0) / lg.length; return { p10: +q(0.1).toFixed(2), p50: +q(0.5).toFixed(2), p90: +q(0.9).toFixed(2), long15: v.filter((x) => x > 1.15).length, short15: v.filter((x) => x < 0.85).length, logSd: +Math.sqrt(lg.reduce((a, b) => a + (b - mu) ** 2, 0) / lg.length).toFixed(3), n: v.length }; };
  const chipSum = {}; for (const m of Object.keys(maps)) chipSum[m] = qs(chips.map((r) => r[m]));
  fs.writeFileSync(outF, JSON.stringify({ swings: acc, chips, chipSum }, null, 1));
  console.log(JSON.stringify({ swings: acc, chipSum }, null, 1));
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
