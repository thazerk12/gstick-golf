// Round 20: every hole's intro in the stub rig (no drawing): it reaches the address, the camera never goes NaN, and it ends on the
// address pose. usage: node test/rig20/intro20.js SITE [course keys...]   (made-up courses and real ones; real ones load their files)
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const boot = require('../rig16/boot');
const site = path.resolve(process.argv[2] || '.'), errs = [];
console.error = (...a) => errs.push(a.map(String).join(' ').slice(0, 200)); console.warn = () => {};
const g = boot(site), T = g.T, w = g.win, E = T.E, G = T.G;
const keys = process.argv.slice(3).length ? process.argv.slice(3) : E.COURSES.map((c) => c.key);
const out = [];
for (const key of keys) {
  const ci = E.COURSES.findIndex((c) => c.key === key), C = E.COURSES[ci];
  if (C.file) { w.RealCourses = w.RealCourses || {}; if (!w.RealCourses[key]) vm.runInContext(fs.readFileSync(path.join(site, C.file), 'utf8'), w, { filename: C.file }); }
  const sf = path.join(site, 'scenery', key + '.js'); w.CourseScenery = w.CourseScenery || {}; if (fs.existsSync(sf) && !w.CourseScenery[key]) vm.runInContext(fs.readFileSync(sf, 'utf8'), w, { filename: sf });
  T.save().settings.flyover = false;
  const def = { kind: 'quick', idx: -1, seed: 'q' + ci, tier: 3, course: ci };
  T.startRound(def); let bad = 0, worst = 0, n = 0;
  for (let i = 0; i < G.round.holes.length; i++) {
    if (i) T.startHole(i);
    let f = 0; while (G.mode === 'intro' && f++ < 600) { g.sim.t += 1000 / 60; T.tick(1 / 60, false); const p = T.camera.position; if (!isFinite(p.x + p.y + p.z)) bad++; }
    const A = T.addrFor(G.club), b = G.ball, ex = b.x - Math.sin(G.aim) * A.back, ez = b.z - Math.cos(G.aim) * A.back, d = Math.hypot(T.camera.position.x - ex, T.camera.position.z - ez);
    worst = Math.max(worst, d); n++; if (G.mode !== 'aim') bad++;
  }
  out.push({ key, holes: n, nan_or_stuck: bad, worstEndOffM: +worst.toFixed(3) });
}
console.log(JSON.stringify(out)); console.log('errors', errs.length, errs.slice(0, 3));
