// Round 18: pictures of chosen landmarks from a free camera (map-frame points), in the no-browser real-WebGL rig.
// usage: xvfb-run -a node test/rig18/views18.js SITE OUTDIR VIEWS.json   VIEWS: [{ key, hole, from: [e, n, h], look: [e, n, h], file, ff }]
// from/look heights are metres above the ground; ff: seconds to fast-forward first (geese settle, etc.)
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const boot = require('../rig16/boot');
const NC = require(process.env.NAPI_CANVAS || '/opt/node-tools/node_modules/@napi-rs/canvas');
const site = path.resolve(process.argv[2]), out = path.resolve(process.argv[3]), views = JSON.parse(fs.readFileSync(process.argv[4], 'utf8'));
const W = +(process.env.W || 393), H = +(process.env.H || 852);
fs.mkdirSync(out, { recursive: true });
const gl = require(process.env.GL || '/tmp/r17tools/node_modules/gl')(W, H, { preserveDrawingBuffer: true, antialias: false });
const g = boot(site, { gl, glW: W, glH: H }), T = g.T, w = g.win, E = T.E;
const tick = (n, dt) => { for (let i = 0; i < n; i++) { g.sim.t += (dt || 1 / 60) * 1000; T.tick(dt || 1 / 60, false); } };
function snap(file) {
  const px = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px);
  const c = NC.createCanvas(W, H), x = c.getContext('2d'), id = x.createImageData(W, H);
  for (let y = 0; y < H; y++) id.data.set(px.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4);
  x.putImageData(id, 0, 0); fs.writeFileSync(path.join(out, file), c.toBuffer('image/png'));
}
let curKey = null, curHole = -1;
for (const v of views) {
  const ci = E.COURSES.findIndex((c) => c.key === v.key), C = E.COURSES[ci];
  if (C.file) { w.RealCourses = w.RealCourses || {}; if (!w.RealCourses[v.key]) vm.runInContext(fs.readFileSync(path.join(site, C.file), 'utf8'), w, { filename: C.file }); }
  w.CourseScenery = w.CourseScenery || {}; const sf = path.join(site, 'scenery', v.key + '.js'); if (!w.CourseScenery[v.key] && fs.existsSync(sf)) vm.runInContext(fs.readFileSync(sf, 'utf8'), w, { filename: sf });
  if (curKey !== v.key) { const ev = E.EVENTS.findIndex((e) => e.course === ci && E.TOUR.indexOf(e.idx) >= 0); T.save().settings.flyover = false; T.startRound({ kind: 'quick', idx: ev, seed: 'view-' + v.key, tier: 6, course: ci }); curKey = v.key; curHole = 0; }
  if (v.hole - 1 !== curHole) { T.startHole(v.hole - 1); curHole = v.hole - 1; }
  tick(240);
  if (v.ff) tick(Math.round(v.ff * 60));
  const h = T.G.hole, S = T.scn(), q = { x: 0, z: 0 };
  T.map2hole(h, v.from[0], v.from[1], q); const pos = new (T.cam.pos.constructor)(q.x, S.ground(v.from[0], v.from[1]) + v.from[2], q.z);
  T.map2hole(h, v.look[0], v.look[1], q); const look = new (T.cam.pos.constructor)(q.x, S.ground(v.look[0], v.look[1]) + v.look[2], q.z);
  T.G.freeCam = { pos, look }; T.tick(0.0001, true); snap(v.file); T.G.freeCam = null;
  if (v.alarm) { T.geeseAlarm(v.alarm[0] != null ? (T.map2hole(h, v.alarm[0], v.alarm[1], q), q.x) : 0, q.z, 40); tick(Math.round(1.6 * 60)); T.G.freeCam = { pos, look }; T.tick(0.0001, true); snap(v.file.replace('.png', '-fly.png')); T.G.freeCam = null; }
  console.log('ok', v.file);
}
