// Round 18: the course scenery in the no-browser rig with a REAL WebGL1 context (headless-gl under Xvfb; no browser).
// usage: xvfb-run -a node test/rig18/scenery18.js SITE OUTDIR [course keys...]   (GL= as rig17)
// For each course: loads its data and scenery files, starts its tour event, checks every shader compiles, plays the flyover and
// renders frames from it, renders the first tee, times the frame (CPU update + draw) and counts triangles and draw calls with the
// scenery and without it (the round 17 look), and prints one JSON line per course.
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const boot = require('../rig16/boot');
const NC = require(process.env.NAPI_CANVAS || '/opt/node-tools/node_modules/@napi-rs/canvas');
const site = path.resolve(process.argv[2] || '.'), out = path.resolve(process.argv[3] || '/tmp/scenery18');
const W = 393, H = 852;
fs.mkdirSync(out, { recursive: true });
const gl = require(process.env.GL || '/tmp/r17tools/node_modules/gl')(W, H, { preserveDrawingBuffer: true, antialias: false });
if (!gl) { console.log('FAIL no GL context (run under xvfb-run)'); process.exit(1); }
const errs = []; console.error = (...a) => { errs.push(a.map((x) => (x && x.stack) ? x.stack.split('\n').slice(0, 3).join(' / ') : String(x)).join(' ').slice(0, 600)); };
console.warn = (...a) => { errs.push('warn ' + a.map(String).join(' ').slice(0, 300)); };
const g = boot(site, { gl, glW: W, glH: H }), T = g.T, w = g.win, E = T.E;
const keys = process.argv.slice(4).length ? process.argv.slice(4) : E.COURSES.filter((c) => c.real).map((c) => c.key);
const tick = (n, dt) => { for (let i = 0; i < n; i++) { g.sim.t += (dt || 1 / 60) * 1000; T.tick(dt || 1 / 60, false); } };
function snap(file) {
  const px = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px);
  const c = NC.createCanvas(W, H), x = c.getContext('2d'), id = x.createImageData(W, H);
  for (let y = 0; y < H; y++) id.data.set(px.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4);
  x.putImageData(id, 0, 0);
  fs.writeFileSync(path.join(out, file), c.toBuffer('image/png'));
}
const render = () => T.tick(0.0001, true);
const info = () => { const r = T.renderer.info.render; return { tris: r.triangles, calls: r.calls }; };
function timeFrames(n) {   // CPU ms per frame: the update, then the draw (headless-gl draws in software: compare, don't read as phone ms)
  let up = 0, dr = 0;
  for (let i = 0; i < n; i++) { const a = process.hrtime.bigint(); g.sim.t += 1000 / 60; T.tick(1 / 60, false); const b = process.hrtime.bigint(); T.tick(0.0001, true); gl.finish && gl.finish(); const c = process.hrtime.bigint(); up += Number(b - a); dr += Number(c - b); }
  return { update: +(up / n / 1e6).toFixed(2), draw: +(dr / n / 1e6).toFixed(2) };
}
const scen = {};
for (const key of keys) {
  const ci = E.COURSES.findIndex((c) => c.key === key); if (ci < 0) { console.log('no course', key); continue; }
  const C = E.COURSES[ci];
  if (C.file) { w.RealCourses = w.RealCourses || {}; if (!w.RealCourses[key]) vm.runInContext(fs.readFileSync(path.join(site, C.file), 'utf8'), w, { filename: C.file }); }
  const sf = path.join(site, 'scenery', key + '.js');
  w.CourseScenery = w.CourseScenery || {};
  if (fs.existsSync(sf) && !w.CourseScenery[key]) vm.runInContext(fs.readFileSync(sf, 'utf8'), w, { filename: sf });
  scen[key] = w.CourseScenery[key];
  const ev = E.EVENTS.findIndex((e) => e.course === ci && E.TOUR.indexOf(e.idx) >= 0);
  const def = { kind: 'tour', idx: ev, seed: 'tour-' + ev, tier: E.EVENTS[ev].tier, course: ci };
  const e0 = errs.length, res = { key };
  // without the scenery (the round 17 look), for the cost comparison
  delete w.CourseScenery[key];
  T.save().settings.flyover = false; T.startRound(def); tick(260); render();
  const base = Object.assign(info(), timeFrames(30)); snap(key + '-0-before-tee.png');
  // with it
  w.CourseScenery[key] = scen[key]; T.save().settings.flyover = true;
  const t0 = Date.now(); T.startRound(def); res.buildMs = Date.now() - t0;
  const S = T.scn(); res.courseMs = Math.round(S.ms || 0); res.structTris = Math.round(S.tris || 0); res.mode = T.G.mode; res.farTrees = T.G.farTrees; res.kindTris = Object.fromEntries(Object.entries(S.kindTris || {}).map(([k, v]) => [k, Math.round(v)]));
  if (T.G.mode === 'flyover') {
    const FT = T.fly.P.T; res.flyT = +FT.toFixed(1);
    const shots = [0.4, FT * 0.2, FT * 0.4, FT * 0.6, FT * 0.8, FT - 0.4];
    let t = 0, k = 0;
    for (const s of shots) { const n = Math.round((s - t) * 30); tick(Math.max(1, n), 1 / 30); t = s; render(); snap(key + '-fly-' + (++k) + '.png'); }
    tick(Math.round((FT - t + 0.5) * 30), 1 / 30);
  }
  tick(260); render(); snap(key + '-1-tee.png');
  const full = Object.assign(info(), timeFrames(30));
  // Light
  T.save().settings.scenery = 'light'; T.save().settings.flyover = false; T.startRound(def); tick(260); render();
  const light = Object.assign(info(), timeFrames(30)); snap(key + '-2-light-tee.png');
  T.save().settings.scenery = 'full';
  res.before = base; res.full = full; res.light = light; res.geese = T.geese.list.length;
  res.errors = errs.slice(e0).filter((x) => !/^warn THREE.WebGLRenderer: (EXT|OES|WEBGL)/.test(x)).slice(0, 6);
  console.log(JSON.stringify(res));
}
