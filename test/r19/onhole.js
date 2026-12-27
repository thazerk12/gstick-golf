// Round 19: Taylor's logged swings replayed on the holes he played them on, in this build (no-browser rig, test/rig16/boot.js).
// Tour events are seeded 'tour-<idx>', so the hole, pin and wind are the ones he had. Each ball position is rebuilt from the log:
// the tee, then each shot's logged end (alongM / offlineM along his logged aim); the next shot's logged pinM checks it.
// His exact thumb trace is then played from that spot with his aim, and the game plays the shot out on the real hole.
// RIG_W=402 RIG_H=874 node test/r19/onhole.js SITE out.json log1.json [log2.json ...]   (LEARN=carry|off as replay.js)
'use strict';
const fs = require('fs'), vm = require('vm'), path = require('path');
const boot = require('../rig16/boot');
const src = fs.readFileSync(boot.KIT, 'utf8').split('\n');
(async () => {
  const [siteArg, outF, ...logs] = process.argv.slice(2), site = path.resolve(siteArg);
  const LEARN = process.env.LEARN || 'carry';
  const g = boot(site); await new Promise((r) => setTimeout(r, 300));
  const w = g.win; w.__sim = g.sim;
  vm.runInContext('(' + src.slice(95, 198).join('\n').replace(/^function pageLib\(\) \{/, 'function () {').replace('window.__feel = { begin, swing,', 'window.__feel = { prep, begin, swing,') + ')()', w);
  const F = w.__feel, T = w.__tempo, G = T.G, E = T.E, sim = g.sim, save = T.save();
  F.begin();
  save.settings.chatter = 'off'; save.settings.flyover = false; save.settings.crowd = 'off';
  const loaded = {};
  function loadCourse(key) {
    if (loaded[key]) return; const ci = E.COURSES.findIndex((c) => c.key === key), C = E.COURSES[ci];
    if (C.file) { w.RealCourses = w.RealCourses || {}; vm.runInContext(fs.readFileSync(path.join(site, C.file), 'utf8'), w, { filename: C.file }); }
    w.CourseScenery = w.CourseScenery || {}; const sf = path.join(site, 'scenery', key + '.js'); if (fs.existsSync(sf)) vm.runInContext(fs.readFileSync(sf, 'utf8'), w, { filename: sf });
    loaded[key] = true;
  }
  const ev = (type, x, y) => (type === 'pointerdown' ? g.doc.getElementById('touch') : w).dispatchEvent(new w.PointerEvent(type, { pointerId: 5, clientX: x, clientY: y, button: 0, bubbles: true, isPrimary: true, pointerType: 'touch' }));
  const fms = 1000 / 60, tick = () => { sim.t += fms; T.tick(1 / 60, false); };
  const LOG_KEY = 'gstick-shotlog-v1', logN = () => JSON.parse(w.localStorage.getItem(LOG_KEY) || '[]');
  const ci = (id) => E.CLUBS.findIndex((c) => c.id === id);
  // one logged thumb trace through the real gesture code (as test/r19/replay.js), then the shot played out
  function play(s) {
    const X = s.press[0], Y = s.press[1], raw = s.raw.slice();
    { const ly = s.low[1]; if (!raw.some((r) => r[1] === ly && r[0] === s.low[0])) {
      let j = 0; for (let i = 1; i < raw.length; i++) if (raw[i][1] > raw[j][1]) j = i;
      const nb = j + 1 < raw.length && (j === 0 || raw[j + 1][1] >= raw[j - 1][1]) ? j + 1 : j - 1, lo = Math.min(j, nb);
      if (nb >= 0 && raw[lo + 1][2] - raw[lo][2] >= 2) raw.splice(lo + 1, 0, [s.low[0], ly, Math.round((raw[lo][2] + raw[lo + 1][2]) / 2)]); } }
    const n0 = logN().length, t0 = sim.t; let nf = 1;
    ev('pointerdown', X, Y);
    for (const r of raw) {
      const ts = Math.max(1, r[2]);
      while (nf * fms < ts) { sim.t = t0 + nf * fms; T.tick(1 / 60, false); nf++; }
      if (!(G.press || G.swing)) break;
      sim.t = t0 + ts; ev('pointermove', X + r[0], Y + r[1]);
    }
    const last = raw[raw.length - 1];
    if (G.swing && G.mode === 'swing') { sim.t = t0 + last[2] + 8; ev('pointerup', X + last[0], Y + last[1]); }
    let up = false;
    for (let j = 0; j < 60 * 60; j++) {
      sim.t = t0 + nf * fms; T.tick(1 / 60, false); nf++;
      if (!up && G.mode === 'impact') { ev('pointerup', X + last[0], Y + last[1]); up = true; }
      if (logN().length > n0) break;
      if (G.mode === 'aim' && !G.swing && !G.press && j > 5 && !G.shot) break;
    }
    const L = logN(); return L.length > n0 ? L[L.length - 1] : null;
  }
  const out = { shots: [] };
  for (const lf of logs) {
    const D = JSON.parse(fs.readFileSync(lf, 'utf8'));
    const shots = D.shots.filter((s) => s.kind === 'tour');
    let curEv = null, curHole = null, pos = null, prev = null;
    for (const s of shots) {
      if (LEARN === 'off') save.flickLearn = [];
      if (s.ev !== curEv) {
        loadCourse(s.course); save.eq.ss = s.ss;
        T.startRound(T.defFor('tour', s.ev)); curEv = s.ev; curHole = null;
      }
      if (s.hole !== curHole) { T.startHole(s.hole - 1); curHole = s.hole; pos = { x: 0, z: 0.6 }; prev = null; }
      const h = G.hole;
      // the next spot from the last shot's logged result
      if (prev) {
        const p = prev, a = p.aimRad, ax = Math.sin(a), az = Math.cos(a);
        if (p.s.end === 'Out of bounds') pos = { x: p.x, z: p.z };
        else {
          let x = p.x + ax * p.s.alongM - az * p.s.offlineM, z = p.z + az * p.s.alongM + ax * p.s.offlineM;
          if (p.s.end === 'water') { const b = new E.Ball(); b.place(h, p.x, p.z); b.x = x; b.z = z; b.sx = p.x; b.sz = p.z; try { const d = E.findDrop(h, b); x = d.x; z = d.z; } catch (e) { /* keep */ } }
          pos = { x, z };
        }
      }
      const dPin = Math.hypot(h.pin.x - pos.x, h.pin.z - pos.z), toPin = Math.atan2(h.pin.x - pos.x, h.pin.z - pos.z), aimRad = toPin - s.aimDeg * Math.PI / 180;
      const o = { log: path.basename(lf), course: s.course, hole: s.hole, stroke: s.stroke, club: s.club, lie: s.lie, pinM: s.pinM, posErr: +(dPin - s.pinM).toFixed(2), lieNow: E.SURF_NAMES[h.surface(pos.x, pos.z)], stimp: h.stimp, wind: +h.wind.speed.toFixed(2) };
      prev = { s, x: pos.x, z: pos.z, aimRad };
      if (Math.abs(o.posErr) > 1.5) { o.skip = 'position'; out.shots.push(o); continue; }
      const c = ci(s.club); F.prep(c, pos.x, pos.z, aimRad);
      const R = play(s);
      o.logged = { pull: s.pull, dev: s.dev, label: s.label, end: s.end, alongM: s.alongM, offlineM: s.offlineM, totalM: s.totalM, pinAfterM: s.pinAfterM, carryM: s.carryM };
      if (R) {
        o.now = { pull: R.pull, power: R.power, f: R.f, bias: R.bias, dev: R.dev, devIn: R.devIn, label: R.label, end: R.end, alongM: R.alongM, offlineM: R.offlineM, totalM: R.totalM, pinAfterM: R.pinAfterM, carryM: R.carryM, roll: R.roll, plays: R.plays, rise: R.rise, calls: R.calls };
        if (s.club === 'PT') { const pl = E.puttPlays(h, pos.x, pos.z, h.pin.x, h.pin.z); o.playsNow = +pl.plays.toFixed(2); o.riseNow = +pl.rise.toFixed(3); }
      }
      out.shots.push(o);
    }
  }
  fs.writeFileSync(outF, JSON.stringify(out, null, 1));
  const ok = out.shots.filter((s) => s.now);
  console.log('shots', out.shots.length, 'replayed', ok.length, 'position skips', out.shots.filter((s) => s.skip).length);
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
