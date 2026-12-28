// Round 19: replays Taylor's logged thumb traces (shot log `raw`: [dx, dy, ms] from the press) through this build's real gesture
// code in the no-browser rig (test/rig16/boot.js), on the game's own frame clock, and prints what this build does with each swing.
// RIG_W=402 RIG_H=874 node test/r19/replay.js SITE out.json log1.json [log2.json ...]
//   LEARN=carry (default): the learned line carries over from log to log in the order given (as on his phone); LEARN=fresh: empty per log;
//   LEARN=off: save.flickLearn emptied before every shot (no learned line)
//   LIE=tee (default): every shot from a flat tee spot (the thumb alone); the lie's own scatter is added afterwards in summary
// Full shots: the launch goes through the engine's Ball on its FLAT hole (no wind, no trees) to give offline at landing and at rest.
// Putts: the flat roll (FEEL.putt.dMax x pull^2) against pinM, and the side error at the hole from the aim offset.
'use strict';
const fs = require('fs'), vm = require('vm'), path = require('path');
const boot = require('../rig16/boot');
const src = fs.readFileSync(boot.KIT, 'utf8').split('\n');
(async () => {
  const [site, outF, ...logs] = process.argv.slice(2);
  const LEARN = process.env.LEARN || 'carry';
  const g = boot(site); await new Promise((r) => setTimeout(r, 300));
  const w = g.win; w.__sim = g.sim;
  const p0 = src.findIndex((l) => /^function pageLib\(\) \{/.test(l)), p1 = src.findIndex((l, i) => i > p0 && /^\}/.test(l));   // round 22: found, not line numbers
  vm.runInContext('(' + src.slice(p0, p1 + 1).join('\n').replace(/^function pageLib\(\) \{/, 'function () {').replace('window.__feel = { begin, swing,', 'window.__feel = { prep, begin, swing,') + ')()', w);
  const F = w.__feel, T = w.__tempo, G = T.G, E = T.E, sim = g.sim;
  const info = F.begin();
  const save = T.save();
  const ev = (type, x, y) => (type === 'pointerdown' ? g.doc.getElementById('touch') : w).dispatchEvent(new w.PointerEvent(type, { pointerId: 5, clientX: x, clientY: y, button: 0, bubbles: true, isPrimary: true, pointerType: 'touch' }));
  const step = (dt) => { sim.t += dt; T.tick(dt / 1000, false); };
  const ci = (id) => E.CLUBS.findIndex((c) => c.id === id);
  const tee = { x: 0, z: 0.6 };
  const FLATG = Object.assign({}, E.FLAT, { surface: () => E.S.GREEN, greenRoll: info.stimp ? null : null });
  FLATG.greenRoll = G.hole.greenRoll;   // hole 1's green speed (stimp in info)
  function flight(L, aim, H) {   // H: the flat hole to use (FLAT fairway by default)
    H = H || E.FLAT;   // a launch on the engine's flat hole: offline at landing and at rest (+ = right of the aim line)
    const b = new E.Ball(); b.place(H, 0, 0); const ev2 = [];
    const a0 = -(L.startDeg * Math.PI / 180);   // startDeg + = starts right; the aim is +z, right is -x
    b.launch(L.mps, L.deg, a0, L.rpm, L.side);
    let n = 0, land = null;
    while (b.state === 'air' || b.state === 'roll') { b.step(H, E.DT, ev2); if (!land && b.landed) land = { x: b.x, z: b.z }; if (++n > 80000) break; }
    if (!land) land = { x: b.x, z: b.z };
    return { carry: +Math.hypot(land.x, land.z).toFixed(2), offLand: +(-land.x).toFixed(2), total: +Math.hypot(b.x, b.z).toFixed(2), offRest: +(-b.x).toFixed(2) };
  }
  const out = { info, bag: E.CLUBS.map((c) => ({ id: c.id, item: c.item, empty: c.empty, carryM: c.fullCarry, L: null })), shots: [] };
  for (const lf of logs) {
    const D = JSON.parse(fs.readFileSync(lf, 'utf8'));
    if (LEARN === 'fresh') save.flickLearn = [];
    for (const [k, s] of D.shots.entries()) {
      if (LEARN === 'off') save.flickLearn = [];
      const c = ci(s.club); if (c < 0) { out.shots.push({ log: path.basename(lf), k, club: s.club, err: 'no club' }); continue; }
      F.prep(c, tee.x, tee.z, F.teeAim);
      const learn0 = (save.flickLearn || []).slice();
      const L0 = T.swingLen();
      const X = s.press[0], Y = s.press[1], raw = s.raw.slice();
      // the log keeps at most 40 samples (thinned evenly from up to 120): put the logged lowest point back if thinning dropped it
      let lowIns = false;
      { const ly = s.low[1]; if (!raw.some((r) => r[1] === ly && r[0] === s.low[0])) {
        let j = 0; for (let i = 1; i < raw.length; i++) if (raw[i][1] > raw[j][1]) j = i;
        const nb = j + 1 < raw.length && (j === 0 || raw[j + 1][1] >= raw[j - 1][1]) ? j + 1 : j - 1, lo = Math.min(j, nb);
        if (nb >= 0 && raw[lo + 1][2] - raw[lo][2] >= 2) { raw.splice(lo + 1, 0, [s.low[0], ly, Math.round((raw[lo][2] + raw[lo + 1][2]) / 2)]); lowIns = true; } } }
      const t0 = sim.t, shot0 = G.shot; let fired = -1, done = false, i = 0;
      ev('pointerdown', X, Y);
      // frames at 60 Hz; each touch sample handled at its own time between frames
      const fms = 1000 / 60; let nf = 1;
      for (const r of raw) {
        const ts = Math.max(1, r[2]);
        while (nf * fms < ts) { sim.t = t0 + nf * fms; T.tick(1 / 60, false); nf++; }
        if (!(G.press || G.swing)) break;
        sim.t = t0 + ts; ev('pointermove', X + r[0], Y + r[1]);
      }
      const last = raw[raw.length - 1];
      // the finger lifts just after its last logged sample (the game counts a fast flick released near the line, onUp)
      if (G.swing && G.mode === 'swing') { sim.t = t0 + last[2] + 8; ev('pointerup', X + last[0], Y + last[1]); fired = 0; }
      for (let j = 0; j < 400 && !done; j++) {
        sim.t = t0 + nf * fms; T.tick(1 / 60, false); nf++;
        if (fired < 0 && G.mode === 'impact') { fired = nf; ev('pointerup', X + last[0], Y + last[1]); }
        if (G.shot && G.shot !== shot0 && G.shot.log) done = true;
        if (G.mode === 'aim' && !G.swing && !G.press && j > 2) break;
      }
      if (fired < 0) ev('pointerup', X + last[0], Y + last[1]);
      const R = G.shot && G.shot !== shot0 ? G.shot.log : null;
      const o = { log: path.basename(lf), k, club: s.club, lie: s.lie, pinM: s.pinM, L: Math.round(L0), Llog: s.L, lowIns, nRaw: s.raw.length,
        logged: { pull: s.pull, pullRaw: s.pullRaw, f: s.f, fRaw: s.fRaw != null ? s.fRaw : s.f, bias: s.bias || 0, swipe: s.swipe, devIn: s.devIn, dev: s.dev, power: s.power, over: s.over, tempo: s.tempoMul, qk: s.qk, label: s.label, launch: s.launch, offlineM: s.offlineM, carryM: s.carryM, totalM: s.totalM, alongM: s.alongM, end: s.end, pinAfterM: s.pinAfterM } };
      if (R) {
        o.now = { pull: R.pull, pullRaw: R.pullRaw, f: R.f, fRaw: R.fRaw, bias: R.bias, swipe: R.swipe, devIn: R.devIn, dev: R.dev, power: R.power, over: R.over, tempo: R.tempoMul, qk: R.qk, label: G.shot.label, launch: R.launch, roll: R.roll };
        if (R.launch) {
          o.now.flat = flight(R.launch); if (s.launch) o.logged.flatNowPhysics = flight(s.launch);
          // the same swing from his logged lie (no lie scatter), landing and rolling on a flat green (chips) or fairway
          const lie = E.SURF_NAMES.indexOf(s.lie), cl = E.CLUBS[c], sp = E.shotParams(cl, Math.min(R.power, 1) * E.tempoKeep(cl, R.tempoMul), R.devIn, lie < 0 ? 0 : lie, null);
          const Ls = { mps: sp.speed, deg: sp.launch, rpm: sp.spin, side: sp.side, startDeg: -sp.aimOff * 180 / Math.PI };
          o.now.fromLie = { green: flight(Ls, 0, FLATG), fairway: flight(Ls) };
        }
        if (s.club === 'PT') {
          const k = T.FEEL.putt.dMax, roll = k * Math.min(R.pull, 1.12) ** 2, cl = E.CLUBS[c];
          const aimK = 1.7 * Math.PI / 180;   // takeShot: pAim = aim + dev x 1.7 deg x puttAimK
          o.now.rollFlat = +roll.toFixed(2); o.now.sideAtHoleM = +(-Math.sin(R.dev * aimK) * Math.min(roll, s.pinM)).toFixed(3);
        }
      } else o.now = null;
      o.learn0 = learn0.length;
      out.shots.push(o);
      // let the ball finish so the game is back at address for the next shot (prep resets it anyway)
      for (let j = 0; j < 30; j++) step(fms);
    }
  }
  fs.writeFileSync(outF, JSON.stringify(out, null, 1));
  console.log('shots', out.shots.length, 'replayed', out.shots.filter((s) => s.now).length);
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
