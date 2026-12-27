// Round 19: how sensitive the swing is, with Taylor's own bag (the kids set the game starts on, 75 mph) on his iPhone's screen.
// RIG_W=402 RIG_H=874 node test/r19/sens.js SITE out.json [replay.json]
//  full: flick angle / sideways thumb drift -> dev -> start line, curve, offline (engine Ball on its FLAT hole, no wind)
//  check: the scripted thumb (test/kit/feel.js) through the real gesture at a few drifts, to confirm the mapping
//  lie: the lie's own random scatter (SP[lie].ld) on its own: label and offline rates
//  chip / putt: pull px for 5, 10, 20 yd chips and 3, 5, 8, 12 m putts, and distance per px
//  mine: for each of his logged part swings, the pull that would have reached the pin, against his pull (needs replay.json)
'use strict';
const fs = require('fs'), vm = require('vm');
const boot = require('../rig16/boot');
const src = fs.readFileSync(boot.KIT, 'utf8').split('\n');
(async () => {
  const [site, outF, repF] = process.argv.slice(2);
  const g = boot(site); await new Promise((r) => setTimeout(r, 300));
  const w = g.win; w.__sim = g.sim;
  vm.runInContext('(' + src.slice(95, 198).join('\n').replace(/^function pageLib\(\) \{/, 'function () {').replace('window.__feel = { begin, swing,', 'window.__feel = { prep, begin, swing,') + ')()', w);
  const F = w.__feel, T = w.__tempo, G = T.G, E = T.E, FEEL = T.FEEL, S = E.S;
  F.begin();
  const FLATG = Object.assign({}, E.FLAT, { surface: () => S.GREEN, greenRoll: G.hole.greenRoll });
  function fly(sp, H) { const b = new E.Ball(); H = H || E.FLAT; b.place(H, 0, 0); b.launch(sp.speed, sp.launch, sp.aimOff, sp.spin, sp.side); const ev = []; let n = 0, land = null;
    while (b.state === 'air' || b.state === 'roll') { b.step(H, E.DT, ev); if (!land && b.landed) land = { x: b.x, z: b.z }; if (++n > 80000) break; }
    land = land || { x: b.x, z: b.z }; return { carry: Math.hypot(land.x, land.z), offLand: -land.x, total: Math.hypot(b.x, b.z), offRest: -b.x, startDeg: -sp.aimOff * 180 / Math.PI }; }
  const P = FEEL.path, pathMap = (f) => { const a = Math.abs(f); return a <= P.dead ? 0 : Math.sign(f) * Math.min(P.max, (a - P.dead) / P.span); };
  const label = (dev) => { const a = Math.abs(dev); return a < 0.12 ? 'STRAIGHT' : dev > 0 ? (a > 0.42 ? 'SLICE' : 'FADE') : (a > 0.42 ? 'HOOK' : 'DRAW'); };
  const ci = (id) => E.CLUBS.findIndex((c) => c.id === id);
  const swingL = (c) => { G.club = c; return T.swingLen(); };
  const out = { screen: T.size(), stimp: G.hole.stimp, greenRoll: G.hole.greenRoll, bag: {}, full: {}, check: [], lie: {}, chip: {}, putt: {}, mine: [] };
  const clubs = ['DR', '4H', '6I', '7I', 'PW', 'SW'];
  for (const id of clubs) { const c = E.CLUBS[ci(id)]; out.bag[id] = { carryM: +c.fullCarry.toFixed(1), L: +swingL(ci(id)).toFixed(1), empty: !!c.empty, dev: c.dev, curve: c.curve, loft: c.loft }; }
  // full swings: f from -0.6 to +0.6 (f = tan of the flick's angle from the pull line; + = right)
  for (const id of clubs) {
    const c = E.CLUBS[ci(id)], rows = [];
    for (let f = -0.6; f <= 0.6001; f += 0.02) { const dev = -pathMap(f), r = fly(E.shotParams(c, 1, dev, S.TEE, null));
      rows.push({ f: +f.toFixed(2), deg: +(Math.atan(f) * 180 / Math.PI).toFixed(1), dev: +dev.toFixed(3), label: label(dev), startDeg: +r.startDeg.toFixed(2), offLand: +r.offLand.toFixed(2), offRest: +r.offRest.toFixed(2), carry: +r.carry.toFixed(1) }); }
    out.full[id] = rows;
  }
  // the real gesture: a straight-down pull to the full length, then a flick that drifts dx px sideways (no learned line)
  for (const dx of [-60, -45, -30, -20, -12, 0, 12, 20, 30, 45, 60]) {
    T.save().flickLearn = [];
    const r = F.swing({ ci: 0, pull: 1.2, up: 180, hold: 100, hz: 60, touch: 60, dx }); const L = G.shot && G.shot.log;
    out.check.push({ dx, f: L && L.f, dev: L && L.dev, label: G.shot && G.shot.label, startDeg: L && L.launch && L.launch.startDeg, L: r.L, D: r.D });
  }
  T.save().flickLearn = [];
  // the lie's own scatter: dev = N(0, ld x the club's keep) on a full swing and a 30% chip
  let seed = 99; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, gauss = () => Math.sqrt(-2 * Math.log(rnd() || 1e-9)) * Math.cos(2 * Math.PI * rnd());
  for (const lie of [S.ROUGH, S.FAIRWAY, S.FRINGE, S.SAND]) for (const id of clubs) for (const pw of [1, 0.3]) {
    const c = E.CLUBS[ci(id)], ld = E.SP[lie].ld * (c.sand && lie === S.SAND ? 0.5 : 1) * E.lieKeep(c, lie).ld; if (!ld) continue;
    let lab = 0; const off = [];
    for (let i = 0; i < 400; i++) { const dev = gauss() * ld; if (Math.abs(dev) >= 0.12) lab++; off.push(Math.abs(fly(E.shotParams(c, pw, dev, lie, null)).offLand)); }
    off.sort((a, b) => a - b);
    out.lie[E.SURF_NAMES[lie] + ' ' + id + ' ' + pw] = { ld: +ld.toFixed(3), shapeLabelPct: +(lab / 4).toFixed(1), offP50: +off[200].toFixed(2), offP90: +off[360].toFixed(2), carry: +fly(E.shotParams(c, pw, 0, lie, null)).carry.toFixed(1) };
  }
  // chips: the pull for a total of 5, 10, 20 yd on a flat green, from the fairway and the rough, and metres per px around it
  const pullPow = (id, p) => (ci(id) >= 8 ? Math.pow(p, FEEL.power.wedgeExp) : Math.pow(p, FEEL.power.exp));
  const chipTotal = (id, pull, lie) => { const c = E.CLUBS[ci(id)]; return fly(E.shotParams(c, pullPow(id, Math.min(pull, 1)), 0, lie, null), FLATG); };
  const solvePull = (id, d, lie) => { let lo = 0.03, hi = 1; for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (chipTotal(id, m, lie).total < d) lo = m; else hi = m; } return (lo + hi) / 2; };
  for (const id of ['SW', 'PW']) for (const lie of [S.FAIRWAY, S.ROUGH]) for (const yd of [5, 10, 20, 30]) {
    const d = yd / E.M2YD, L = swingL(ci(id)), p = solvePull(id, d, lie), px = p * L, a = chipTotal(id, p - 1 / L, lie), b = chipTotal(id, p + 1 / L, lie), r0 = chipTotal(id, p, lie);
    out.chip[id + ' ' + E.SURF_NAMES[lie] + ' ' + yd + 'yd'] = { pull: +p.toFixed(3), px: +px.toFixed(1), mPerPx: +((b.total - a.total) / 2).toFixed(3), pctPerPx: +(100 * (b.total - a.total) / 2 / d).toFixed(2), carry: +r0.carry.toFixed(1), total: +r0.total.toFixed(1), tenPctPullGives: +(chipTotal(id, p * 1.1, lie).total / d).toFixed(2) };
  }
  { const L = swingL(ci('PT')), dMax = FEEL.putt.dMax;
    for (const d of [1, 2, 3, 5, 8, 12, 15]) { const p = Math.sqrt(d / dMax), px = p * L; out.putt[d + 'm'] = { pull: +p.toFixed(3), px: +px.toFixed(1), mPerPx: +(2 * d / px).toFixed(3), pctPerPx: +(200 / px).toFixed(2), tenPctPullGives: 1.21 }; }
    out.putt.L = +L.toFixed(1); }
  // his part swings: what pull would have finished at the pin (flat green, his lie), against his
  if (repF) {
    const R = JSON.parse(fs.readFileSync(repF, 'utf8'));
    for (const s of R.shots) {
      if (s.club === 'PT' || !s.now || s.logged.pull >= 0.9) continue;
      const lie = E.SURF_NAMES.indexOf(s.lie), need = solvePull(s.club, s.pinM, lie < 0 ? S.FAIRWAY : lie);
      out.mine.push({ club: s.club, lie: s.lie, pinM: s.pinM, pull: s.now.pull, need: +need.toFixed(3), ratio: +(s.now.pull / need).toFixed(3), totalNow: +chipTotal(s.club, s.now.pull, lie < 0 ? S.FAIRWAY : lie).total.toFixed(2), alongLogged: s.logged.alongM });
    }
  }
  fs.writeFileSync(outF, JSON.stringify(out, null, 1));
  console.log(JSON.stringify({ bag: out.bag, check: out.check }));
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
