// Round 17: the patrons in the no-browser rig with a REAL WebGL1 context (headless-gl under Xvfb; no browser).
// usage: xvfb-run -a node test/rig17/crowd17.js SITE OUTDIR [course keys...]
// GL=<path to the gl package> (default /tmp/r17tools/node_modules/gl), NAPI_CANVAS as rig16.
// For each course: starts its tour event, compiles every shader (a shader error fails the run), checks the gallery
// (size, legal ground, the camera corridor, tris), plays reactions, renders pictures (PNG) at the tee, the green and a cheer,
// times the crowd's frame work, and runs the bubble picker. Prints one JSON line per course and a summary.
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const boot = require('../rig16/boot');
const NC = require(process.env.NAPI_CANVAS || '/opt/node-tools/node_modules/@napi-rs/canvas');
const site = path.resolve(process.argv[2] || '.'), out = path.resolve(process.argv[3] || '/tmp/crowd17');
const W = 393, H = 852;
fs.mkdirSync(out, { recursive: true });
const gl = require(process.env.GL || '/tmp/r17tools/node_modules/gl')(W, H, { preserveDrawingBuffer: true, antialias: false });
if (!gl) { console.log('FAIL no GL context (run under xvfb-run)'); process.exit(1); }
const errs = []; const ce = console.error, cw = console.warn;
console.error = (...a) => { errs.push(a.map((x) => (x && x.stack) ? x.stack.split('\n').slice(0, 3).join(' / ') : String(x)).join(' ').slice(0, 600)); }; console.warn = (...a) => { const s = a.map(String).join(' '); if (/shader|program|GL/i.test(s)) errs.push(s.slice(0, 600)); };
const g = boot(site, { gl, glW: W, glH: H }), T = g.T, w = g.win, E = T.E;
const keys = process.argv.slice(4).length ? process.argv.slice(4) : ['little-course', 'franklin-bridge', 'legends-north', 'sawgrass-stadium', 'old-course', 'augusta', 'meadow'];
const tick = (n, dt) => { for (let i = 0; i < n; i++) { g.sim.t += (dt || 1 / 60) * 1000; T.tick(dt || 1 / 60, false); } };
function snap(file) {
  const r = T.renderer || null;
  const px = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px);
  const c = NC.createCanvas(W, H), x = c.getContext('2d'), id = x.createImageData(W, H);
  for (let y = 0; y < H; y++) id.data.set(px.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4);
  x.putImageData(id, 0, 0);
  const fxc = w.document.getElementById('fx'); if (fxc && fxc._nc) x.drawImage(fxc._nc, 0, 0, W, H);
  fs.writeFileSync(path.join(out, file), c.toBuffer('image/png'));
}
function render() { T.tick(0.0001, true); }
const S = E.S, res = [];
for (const key of keys) {
  const ci = E.COURSES.findIndex((c) => c.key === key); if (ci < 0) { console.log('no course', key); continue; }
  const C = E.COURSES[ci];
  if (C.file) { w.RealCourses = w.RealCourses || {}; if (!w.RealCourses[key]) vm.runInContext(fs.readFileSync(path.join(site, C.file), 'utf8'), vm.createContext ? w : w, { filename: C.file }); }
  const ev = E.EVENTS.findIndex((e) => e.course === ci && E.TOUR.indexOf(e.idx) >= 0);
  const def = { kind: 'tour', idx: ev, seed: 'tour-' + ev, tier: E.EVENTS[ev].tier, course: ci };
  const e0 = errs.length, t0 = Date.now();
  T.startRound(def);
  const cr = T.crowd(), h = T.G.hole, list = cr.list;
  // legal ground and spacing
  let badSurf = 0, tooClose = 0, onTreeTrunk = 0;
  for (let i = 0; i < list.length; i++) {
    const p = list[i]; if (h.surface(p.x, p.z) !== S.ROUGH) badSurf++;
    for (const t of h.treesNear(p.x, p.z)) if (Math.hypot(t.x - p.x, t.z - p.z) < (t.trunkR || 0.3) + 1.19) onTreeTrunk++;
    for (let j = i + 1; j < list.length; j++) if (Math.hypot(list[j].x - p.x, list[j].z - p.z) < 0.549) tooClose++;
  }
  const zones = {}; for (const p of list) zones[p.zone] = (zones[p.zone] || 0) + 1;
  // deterministic: rebuild the same hole and compare
  T.startRound(def); const again = T.crowd().list; let same = again.length === list.length; for (let i = 0; same && i < list.length; i++) same = again[i].x === list[i].x && again[i].z === list[i].z;
  tick(260); render(); snap(key + '-1-tee.png');
  const G = T.G;
  // address: hush, corridor (nobody within 1.2 m of the line from the camera back 12 m behind the ball)
  tick(40); const hush = T.crowd().hush;
  let corridor = 0; { const b = G.ball, a = G.aim, dx = -Math.sin(a), dz = -Math.cos(a); for (let i = 0; i < T.crowd().drawn; i++) { if (T.CR.fixed.has(i)) continue; const p = list[i], ex = p.x - b.x, ez = p.z - b.z, al = ex * dx + ez * dz, pe = Math.abs(ex * dz - ez * dx); if (al > 0 && al < 12 && pe < 1.2) corridor++; } }
  // crowd frame cost (CPU), with a reaction running
  T.crowdReact('applaud', G.ball.x, G.ball.z, { r: 30, fade: 60, min: 0.3 });
  const tA = process.hrtime.bigint(); tick(60); const msFrame = Number(process.hrtime.bigint() - tA) / 1e6 / 60;
  render(); snap(key + '-2-applaud.png');
  // the green: the camera at the pin looking back, then a cheer
  const V3 = w.THREE.Vector3, ap = h.pointAtS(Math.max(0, h.len - 26));
  T.G.freeCam = { pos: new V3(ap.x, h.height(ap.x, ap.z) + 2.2, ap.z), look: new V3(h.pin.x, h.pin.y + 0.8, h.pin.z) };
  tick(10); render(); snap(key + '-3-green.png');
  if (h.len > 260) { const lp = h.pointAtS(210), side = 1; T.G.freeCam = { pos: new V3(lp.x - lp.nx * 8, h.height(lp.x, lp.z) + 1.8, lp.z - lp.nz * 8), look: new V3(lp.x + lp.nx * 25, h.height(lp.x, lp.z) + 1, lp.z + lp.nz * 25) }; tick(5); render(); snap(key + '-3b-ropes.png'); }
  T.G.freeCam = { pos: new V3(ap.x, h.height(ap.x, ap.z) + 2.2, ap.z), look: new V3(h.pin.x, h.pin.y + 0.8, h.pin.z) };
  T.crowdReact('cheer', h.pin.x, h.pin.z, { r: 400, fade: 500, min: 1, then: 'applaud' }); tick(45); render(); snap(key + '-4-cheer.png');
  const info = T.renderer && T.renderer.info ? { calls: T.renderer.info.render.calls, tris: T.renderer.info.render.triangles } : null;
  // bubbles: the line picker for every key, and a forced bubble
  const keysAll = ['intro', 'idle', 'pure', 'water', 'birdie', 'putt_long_made', 'eagle', 'bunker'], picks = {};
  for (const k of keysAll) { const L = T.Bub.layers(k); picks[k] = L.map((l) => l[0].length).join('+'); }
  { const gp = list.filter((p) => p.zone === 'green'); if (gp.length) { let cx = 0, cz = 0; for (const p of gp.slice(0, 1)) { cx = p.x; cz = p.z; } const dx = cx - h.pin.x, dz = cz - h.pin.z, l = Math.hypot(dx, dz); T.G.freeCam = { pos: new V3(cx - dx / l * 9, h.height(cx, cz) + 1.6, cz - dz / l * 9), look: new V3(cx, h.height(cx, cz) + 1.1, cz) }; tick(5); render(); snap(key + '-3c-close.png'); } }
  T.G.freeCam = null;
  { const G2 = T.G; G2.ball.place(h, h.pin.x + 1.2, h.pin.z - 1.6); G2.lie = S.GREEN; G2.club = E.CLUBS.findIndex((c) => c.putter); G2.aim = Math.atan2(h.pin.x - G2.ball.x, h.pin.z - G2.ball.z); G2.mode = 'aim'; tick(80);
    G2.shot = { putt: false, sx: G2.ball.x - 40, sz: G2.ball.z, calls: [] }; G2.strokes = 2; G2.ball.place(h, h.pin.x, h.pin.z); T.finishHole(2, false); T.Bub.offer('eagle', { force: true, two: true, delay: 0.7 }); tick(85); render(); snap(key + '-5-bubble.png'); }
  const bub = T.Bub.state(); bub.dbg = JSON.stringify(bub).slice(0, 200);
  const r = { key, size: cr.size, placed: list.length, drawn: T.crowd().drawn, placeMs: +(cr.placeMs || 0).toFixed(1), zones, badSurf, tooClose, onTreeTrunk, deterministic: same, hush: +hush.toFixed(2), corridor, crowdMsPerFrame: +msFrame.toFixed(3), near: T.crowd().near, gl: info, picks, bubble: bub.cur.map((c) => c.text), shaderErrors: errs.slice(e0).length, secs: (Date.now() - t0) / 1000 };
  res.push(r); console.log(JSON.stringify(r));
  T.G.round = null;
}
console.error = ce;
const shaderErrs = errs.filter((e) => /shader|program|ERROR/i.test(e));
console.log('distinct', JSON.stringify([...new Set(errs.map((e) => e.slice(0, 300)))].slice(0, 12), null, 1));
console.log('summary', JSON.stringify({ courses: res.length, shaderErrors: shaderErrs.length, firstErrors: errs.slice(0, 4), illegal: res.reduce((a, r) => a + r.badSurf + r.tooClose + r.onTreeTrunk + r.corridor, 0) }));
process.exit(shaderErrs.length ? 2 : 0);
