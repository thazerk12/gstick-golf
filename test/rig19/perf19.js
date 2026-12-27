// Round 19: where a frame's time goes, per course and view, in the no-browser rig with a REAL WebGL1 context (headless-gl under
// Xvfb, software rendering through Mesa; compare runs, don't read the ms as phone ms).
// usage: xvfb-run -a node test/rig19/perf19.js SITE OUTDIR [course keys...] [--layers] [--frames N] [--pics] [--light]
//   GL= the headless-gl package (npm i gl@8.1.6), NAPI_CANVAS= @napi-rs/canvas, as rig17/rig18. GLW/GLH env: the GL size (393x852).
// Views: tee (first address), flight (a full drive, 1.2 s after contact), land (the drive at rest), cam (the crowd cam on the
// drive), approach (the second shot's address), green (a putting address 4-6 m from the pin).
// Per view: the game's update (JS), the draw (three.js + GL, waited for with finish()), the FX canvas, draw calls, triangles,
// programs, uploads per frame (bytes sent to the GPU by bufferData / bufferSubData / texImage2D / texSubImage2D), and with
// --layers each material's share of the draw (the frame drawn with that layer hidden, against the full frame).
// Also: the first frame after the hole build (shader compiles and texture uploads) and after the shot, the near-ground repaint
// (paintNear) time, texture memory, objects in the scene. Prints one JSON line per course and writes OUTDIR/perf19.json.
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const boot = require('../rig16/boot');
const NC = require(process.env.NAPI_CANVAS || '/opt/node-tools/node_modules/@napi-rs/canvas');
const argv = process.argv.slice(2), flags = new Set(argv.filter((a) => a.startsWith('--')));
const pos = argv.filter((a, i) => !a.startsWith('--') && !(argv[i - 1] === '--frames'));
const site = path.resolve(pos[0] || '.'), out = path.resolve(pos[1] || '/tmp/perf19');
const fi = argv.indexOf('--frames'), NF = fi >= 0 ? +argv[fi + 1] : 7;
const W = +(process.env.GLW || 393), H = +(process.env.GLH || 852);
fs.mkdirSync(out, { recursive: true });
const gl = require(process.env.GL || '/tmp/r17tools/node_modules/gl')(W, H, { preserveDrawingBuffer: true, antialias: false });
if (!gl) { console.log('FAIL no GL context (run under xvfb-run)'); process.exit(1); }
// ---- upload counters (bytes the page sends to the GPU) ----
const UP = { buf: 0, tex: 0, texN: 0, bufN: 0, draws: 0, inst: 0, prog: 0 };
const ib = (d) => (d && d.byteLength) || (typeof d === 'number' ? d : 0);
{ const wrap = (k, f) => { const o = gl[k].bind(gl); gl[k] = function (...a) { f(a); return o(...a); }; };
  wrap('bufferData', (a) => { UP.buf += ib(a[1]); UP.bufN++; });
  wrap('bufferSubData', (a) => { UP.buf += ib(a[2]); UP.bufN++; });
  wrap('texImage2D', (a) => { UP.texN++; if (a.length >= 9) UP.tex += a[3] * a[4] * 4; else { const s = a[5]; UP.tex += s ? (s.width || 0) * (s.height || 0) * 4 : 0; } });
  wrap('texSubImage2D', (a) => { UP.texN++; if (a.length >= 9) UP.tex += a[4] * a[5] * 4; else { const s = a[6]; UP.tex += s ? (s.width || 0) * (s.height || 0) * 4 : 0; } });
  wrap('useProgram', () => { UP.prog++; });
  wrap('drawElements', () => { UP.draws++; }); wrap('drawArrays', () => { UP.draws++; });
  const ext = gl.getExtension('ANGLE_instanced_arrays');
  if (ext) { const de = ext.drawElementsInstancedANGLE.bind(ext), da = ext.drawArraysInstancedANGLE.bind(ext);
    ext.drawElementsInstancedANGLE = (...a) => { UP.draws++; UP.inst += a[4]; return de(...a); };
    ext.drawArraysInstancedANGLE = (...a) => { UP.draws++; UP.inst += a[3]; return da(...a); };
    const ge = gl.getExtension.bind(gl); gl.getExtension = (n) => (n === 'ANGLE_instanced_arrays' ? ext : ge(n)); }
}
const zeroUP = () => { for (const k in UP) UP[k] = 0; };
const errs = []; console.error = (...a) => { errs.push(a.map((x) => (x && x.stack) ? x.stack.split('\n').slice(0, 3).join(' / ') : String(x)).join(' ').slice(0, 400)); };
console.warn = () => {};
const g = boot(site, { gl, glW: W, glH: H, seed: 19 }), T = g.T, w = g.win, E = T.E, G = T.G;
if (process.env.NOCULL && T.CULL) T.CULL.on = false;   // the round 18 way, for before / after
const keys = pos.slice(2).length ? pos.slice(2) : E.COURSES.filter((c) => c.real).map((c) => c.key);
let scene = T.ballMesh; while (scene.parent) scene = scene.parent;
const R = T.renderer, cam = T.camera;
// CPU time of the whole process (every rasterizer thread too), so other programs on the machine don't move the numbers
const now = process.env.WALL ? () => Number(process.hrtime.bigint()) / 1e6 : () => { const u = process.cpuUsage(); return (u.user + u.system) / 1000; };
const med = (a) => { const s = a.slice().sort((x, y) => x - y); return s.length ? +s[s.length >> 1].toFixed(3) : 0; };
const tick = (n, dt) => { for (let i = 0; i < n; i++) { g.sim.t += (dt || 1 / 60) * 1000; T.tick(dt || 1 / 60, false); } };
const draw = () => { if (T.cullFrame) T.cullFrame(); R.render(scene, cam); gl.finish(); };   // as the game's runFrame
function snap(file) {
  const px = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px);
  const c = NC.createCanvas(W, H), x = c.getContext('2d'), id = x.createImageData(W, H);
  for (let y = 0; y < H; y++) id.data.set(px.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4);
  x.putImageData(id, 0, 0); const fxc = w.document.getElementById('fx'); if (fxc && fxc._nc) x.drawImage(fxc._nc, 0, 0, W, H);
  fs.writeFileSync(path.join(out, file), c.toBuffer('image/png'));
}
// a mesh's layer: its material's name (round 19 names them), else its kind
function layerOf(o) {
  const m = Array.isArray(o.material) ? o.material[0] : o.material;
  if (m.name) return m.name;
  if (o.isPoints) return 'points';
  if (m.isShaderMaterial) return 'shader' + (m.transparent ? '-tr' : '');
  return m.type.replace('Material', '').replace('Mesh', '') + (m.vertexColors ? '-vc' : '') + (m.map ? '-map' : '') + (m.transparent ? '-tr' : '');
}
function sceneStats() {
  let objs = 0, meshes = 0, visMeshes = 0, inst = 0; const tex = new Map(), lay = {};
  scene.traverse((o) => {
    objs++;
    if (!o.isMesh && !o.isPoints && !o.isLine) return; meshes++;
    let vis = true; for (let p = o; p; p = p.parent) if (!p.visible) vis = false;
    if (!vis) return; visMeshes++;
    if (o.isInstancedMesh) inst += o.count;
    const L = layerOf(o), geo = o.geometry, n = Math.min(geo.index ? geo.index.count : (geo.attributes.position ? geo.attributes.position.count : 0), geo.drawRange.count) / 3;
    const e = lay[L] || (lay[L] = { meshes: 0, tris: 0, inst: 0, culled: 0 }); e.meshes++; e.tris += n * (o.isInstancedMesh ? o.count : 1); if (o.isInstancedMesh) e.inst += o.count; if (o.frustumCulled) e.culled++;
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    for (const k of ['map', 'alphaMap']) { const t = m[k]; if (t && t.image && !tex.has(t)) tex.set(t, t.image.width * t.image.height * 4 * (t.generateMipmaps !== false && t.minFilter !== 1006 ? 4 / 3 : 1)); }
    if (m.uniforms) for (const u of Object.values(m.uniforms)) { const t = u && u.value; if (t && t.isTexture && t.image && !tex.has(t)) tex.set(t, t.image.width * t.image.height * 4 * 4 / 3); }
  });
  for (const e of Object.values(lay)) e.tris = Math.round(e.tris);
  let texMB = 0; for (const v of tex.values()) texMB += v;
  const big = [...tex.keys()].map((t) => t.image.width + 'x' + t.image.height).sort().reverse().slice(0, 6);
  return { objs, meshes, visMeshes, inst, texMB: +(texMB / 1048576).toFixed(1), texN: tex.size, bigTex: big, layers: lay };
}
// triangles that pass the frustum per layer (as three's own test, plus the instance counts the game set)
function drawnLayers() {
  const THREE = w.THREE; cam.updateMatrixWorld();
  const fr = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)), out = {}, calls = {};
  scene.traverse((o) => {
    if (!(o.isMesh || o.isPoints)) return; for (let p = o; p; p = p.parent) if (!p.visible) return;
    if (o.frustumCulled && !fr.intersectsObject(o)) return;
    const geo = o.geometry, n = Math.min(geo.index ? geo.index.count : geo.attributes.position.count, geo.drawRange.count) / 3 * (o.isInstancedMesh ? o.count : 1);
    const L = layerOf(o); out[L] = (out[L] || 0) + n; calls[L] = (calls[L] || 0) + 1;
  });
  return Object.fromEntries(Object.entries(out).filter((e) => e[1] >= 1000 || calls[e[0]] > 2).sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, Math.round(v / 100) / 10 + 'k/' + calls[k]]));
}
// N frames: update (advance, or a 0.1 ms tick that changes nothing), then the draw; PERF section timers on
function frames(n, advance) {
  const up = [], dr = [], fxm = [], crowd = [], hud = [], calls = [], tris = [], ups = [];
  T.PERF.on = true; T.PERF.log = [];
  for (let i = 0; i < n; i++) {
    // the page's clock runs on the rig's simulated time; inside this tick it also counts real time, so the game's own section
    // timers (PERF) read real ms
    g.sim.t += advance ? 1000 / 60 : 0.1; const st0 = g.sim.t, rt0 = performance.now(), P = w.performance; P.now = () => st0 + (performance.now() - rt0);
    const a = now(); T.tick(advance ? 1 / 60 : 0.0001, false); const b = now(); P.now = () => g.sim.t;
    zeroUP(); draw(); const c = now();
    up.push(b - a); dr.push(c - b); ups.push(UP.buf + UP.tex);
    const row = T.PERF.log[T.PERF.log.length - 1] || {}; fxm.push(row.drawFX || 0); crowd.push(row.crowd || 0); hud.push(row.updateHUD || 0);
    calls.push(R.info.render.calls); tris.push(R.info.render.triangles);
  }
  T.PERF.log = null; T.PERF.on = false;
  return { drawnK: drawnLayers(), update: med(up), draw: med(dr), fx: +med(fxm).toFixed(3), crowd: +med(crowd).toFixed(3), hud: +med(hud).toFixed(3), calls: med(calls), tris: Math.round(med(tris)), programs: R.info.programs.length, uploadKB: +(med(ups) / 1024).toFixed(1), mode: G.mode };
}
// each layer's share of the draw: hide it, draw, compare (alternating full / hidden frames, so drift cancels)
function layers(n) {
  const groups = new Map();
  scene.traverse((o) => { if (!(o.isMesh || o.isPoints || o.isLine) || !o.visible) return; const L = layerOf(o); if (!groups.has(L)) groups.set(L, []); groups.get(L).push(o); });
  const res = {};
  for (const [L, objs] of groups) {
    const full = [], hid = [];
    for (let i = 0; i < n; i++) {
      let a = now(); draw(); full.push(now() - a);
      for (const o of objs) o.visible = false; a = now(); draw(); hid.push(now() - a); for (const o of objs) o.visible = true;
    }
    res[L] = { ms: +(med(full) - med(hid)).toFixed(2), calls: 0 };
  }
  return Object.fromEntries(Object.entries(res).sort((a, b) => b[1].ms - a[1].ms));
}
const all = {};
for (const key of keys) {
  const ci = E.COURSES.findIndex((c) => c.key === key); if (ci < 0) { console.log('no course', key); continue; }
  const C = E.COURSES[ci];
  if (C.file) { w.RealCourses = w.RealCourses || {}; if (!w.RealCourses[key]) vm.runInContext(fs.readFileSync(path.join(site, C.file), 'utf8'), w, { filename: C.file }); }
  const sf = path.join(site, 'scenery', key + '.js'); w.CourseScenery = w.CourseScenery || {};
  if (fs.existsSync(sf) && !w.CourseScenery[key]) vm.runInContext(fs.readFileSync(sf, 'utf8'), w, { filename: sf });
  const ev = E.EVENTS.findIndex((e) => e.course === ci && E.TOUR.indexOf(e.idx) >= 0);
  const s = T.save();
  if (flags.has('--fly')) {   // the course flyover: frames at fixed times (pictures to compare, and the draw cost while flying)
    s.settings.flyover = true; s.settings.scenery = 'full'; T.startRound(T.defFor('tour', ev));
    if (G.mode === 'flyover') { const FT = T.fly.P.T, fl = []; let t = 0, k = 0;
      for (const at of [0.4, FT * 0.25, FT * 0.5, FT * 0.75, FT - 0.4]) { tick(Math.max(1, Math.round((at - t) * 30)), 1 / 30); t = at; zeroUP(); const p0 = R.info.programs.length, a = now(); draw(); fl.push(now() - a); const ua = UP.tex; const b2 = now(); draw(); fl.push(Math.round(now() - b2) + ' again, tex MB ' + (ua / 1048576).toFixed(1) + ', new programs ' + (R.info.programs.length - p0)); snap(key + '-fly-' + (++k) + '.png'); }
      console.log(JSON.stringify({ key, fly: fl.map((x) => (typeof x === 'number' ? Math.round(x) : x)), errors: errs.slice() })); }
    continue;
  }
  s.settings.flyover = false; s.settings.scenery = flags.has('--light') ? 'light' : 'full'; s.seenHow = true;
  const e0 = errs.length, res = { key, gl: [W, H] };
  let a = now(); T.startRound(T.defFor('tour', ev)); res.buildMs = Math.round(now() - a);
  // paintNear timing
  const W0 = T.world; const near0 = W0.near; let nearMs = [];
  if (near0) W0.near = (n) => { const t0 = now(); near0(n); nearMs.push(now() - t0); };
  let n = 0; while (G.mode !== 'aim' && n++ < 2000) tick(1);
  tick(90);
  zeroUP(); a = now(); draw(); res.firstFrame = { ms: Math.round(now() - a), texMB: +(UP.tex / 1048576).toFixed(1), bufMB: +(UP.buf / 1048576).toFixed(1), progs: R.info.programs.length };
  draw(); draw();
  res.scene = sceneStats();
  const V = res.views = {};
  V.tee = frames(NF, false); if (flags.has('--layers')) V.tee.layers = layers(Math.max(3, NF - 2));
  if (flags.has('--pics')) snap(key + '-tee.png');
  // a drive
  const ci0 = G.club; zeroUP(); a = now(); T.takeShot(1, 0, 1); tick(1); draw(); res.shotFrame = { ms: Math.round(now() - a), uploadKB: +((UP.buf + UP.tex) / 1024).toFixed(0) };
  tick(70); V.flight = frames(NF, true); if (flags.has('--pics')) snap(key + '-flight.png');
  n = 0; while (G.mode === 'flight' && n++ < 1200) tick(1);
  tick(30); V.land = frames(NF, false); if (flags.has('--pics')) snap(key + '-land.png');
  if (s.settings.chatter !== 'off' && T.CR.drawN) {
    T.Bub.offer('pure', { force: true }); tick(20);
    if (G.crowdCam) { V.cam = frames(NF, false); if (flags.has('--pics')) snap(key + '-cam.png'); T.Bub.skip(); }
  }
  n = 0; while (G.mode !== 'aim' && G.mode !== 'card' && n++ < 2000) tick(1);
  tick(60);
  if (G.mode === 'aim') { V.approach = frames(NF, false); if (flags.has('--layers')) V.approach.layers = layers(Math.max(3, NF - 2)); if (flags.has('--pics')) snap(key + '-approach.png'); }
  // a putting address near the pin
  const h = G.hole, px = h.pin.x, pz = h.pin.z, l = Math.hypot(px, pz) || 1; let at = null;
  for (const d of [6, 5, 4, 3, 2]) { const x = px - px / l * d, z = pz - pz / l * d; if (h.surface(x, z) === E.S.GREEN) { at = { x, z }; break; } }
  if (at && G.mode === 'aim') {
    G.pending = { x: at.x, z: at.z }; G.ball.state = 'rest'; T.nextShot(); tick(90);
    V.green = frames(NF, false); if (flags.has('--layers')) V.green.layers = layers(Math.max(3, NF - 2)); if (flags.has('--pics')) snap(key + '-green.png');
  }
  res.paintNearMs = nearMs.map((x) => Math.round(x));
  res.crowd = T.crowd().drawn; res.errors = errs.slice(e0).slice(0, 5);
  all[key] = res;
  console.log(JSON.stringify(res));
}
fs.writeFileSync(path.join(out, 'perf19.json'), JSON.stringify(all, null, 1));
process.exit(0);
