// Round 20: the course flyover and the hole intros, measured and pictured in the no-browser rig (headless-gl under Xvfb).
// usage: xvfb-run -a node test/rig20/fly20.js SITE OUTDIR [course keys...] [--holes N] [--nopics]
//   GL= the headless-gl package, NAPI_CANVAS= @napi-rs/canvas (as rig17/18/19).
// Per course: the flyover (first hole of a new round) and hole 1's intro as one camera move, then hole 2..N's intros alone.
// Per move, at 60 fps: duration, heading (yaw) and pitch rate (deg/s, max and 95th percentile), the biggest one-frame jump,
// heading reversals (the look swinging back and forth), camera speed and climb (m/s), height above the ground (min / max),
// and how far the heading strays from the line to the hole being played (deg). Pictures: a strip of 10 frames of the flyover
// + intro (OUT/<key>-strip.png) and two high views of the land round the course (OUT/<key>-high-club.png, -high-tee.png).
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const boot = require('../rig16/boot');
const NC = require(process.env.NAPI_CANVAS || '/opt/node-tools/node_modules/@napi-rs/canvas');
const argv = process.argv.slice(2), flags = new Set(argv.filter((a) => a.startsWith('--')));
const hi = argv.indexOf('--holes'), NH = hi >= 0 ? +argv[hi + 1] : 3;
const pos = argv.filter((a, i) => !a.startsWith('--') && argv[i - 1] !== '--holes');
const site = path.resolve(pos[0] || '.'), out = path.resolve(pos[1] || '/tmp/fly20');
const W = 393, H = 852;
fs.mkdirSync(out, { recursive: true });
const gl = require(process.env.GL || '/tmp/r19perf-tools/node_modules/gl')(W, H, { preserveDrawingBuffer: true, antialias: false });
if (!gl) { console.log('FAIL no GL context (run under xvfb-run)'); process.exit(1); }
const errs = []; console.error = (...a) => { errs.push(a.map((x) => (x && x.stack) ? x.stack.split('\n').slice(0, 3).join(' / ') : String(x)).join(' ').slice(0, 400)); };
console.warn = () => {};
const g = boot(site, { gl, glW: W, glH: H, seed: 20 }), T = g.T, w = g.win, E = T.E, G = T.G;
const keys = pos.slice(2).length ? pos.slice(2) : E.COURSES.filter((c) => c.real).map((c) => c.key);
let scene = T.ballMesh; while (scene.parent) scene = scene.parent;
const R = T.renderer, cam = T.camera, THREE = w.THREE;
const DT = 1 / 60;
const tick = (n, dt) => { for (let i = 0; i < n; i++) { g.sim.t += (dt || DT) * 1000; T.tick(dt || DT, false); } };
const draw = () => { if (T.cullFrame) T.cullFrame(); R.render(scene, cam); gl.finish(); };
function grab() {
  const px = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px);
  const c = NC.createCanvas(W, H), x = c.getContext('2d'), id = x.createImageData(W, H);
  for (let y = 0; y < H; y++) id.data.set(px.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4);
  x.putImageData(id, 0, 0); return c;
}
const save = (c, file) => fs.writeFileSync(path.join(out, file), c.toBuffer('image/png'));
function strip(frames, labels, file) {
  const s = 0.34, fw = Math.round(W * s), fh = Math.round(H * s), c = NC.createCanvas(fw * frames.length, fh + 16), x = c.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
  frames.forEach((f, i) => { x.drawImage(f, i * fw, 0, fw, fh); x.fillStyle = '#000'; x.font = '11px sans-serif'; x.fillText(labels[i], i * fw + 3, fh + 12); });
  save(c, file);
}
const d = (r) => r * 180 / Math.PI, wrap = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
const pct = (a, p) => { const s = a.slice().sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : 0; };
const r1 = (v) => Math.round(v * 10) / 10;
// one camera move, sampled every frame until the address ('aim'); pics: times (s) to grab frames at
function record(picsAt) {
  const S = [], pics = [], labels = []; let t = 0, guard = 0, pi = 0; const fwd = new THREE.Vector3();
  while (G.mode !== 'aim' && guard++ < 60 * 40) {
    tick(1);  t += DT;
    cam.updateMatrixWorld(); cam.getWorldDirection(fwd);
    const h = G.hole, p = cam.position;
    const ph = G.mode === 'intro' && G.introP ? (G.timer < G.introP.Tg ? 'glide' : 'land') : G.mode;
    S.push({ t, mode: G.mode, ph, x: p.x, y: p.y, z: p.z, yaw: Math.atan2(fwd.x, fwd.z), pitch: Math.asin(Math.max(-1, Math.min(1, fwd.y))), agl: p.y - h.height(p.x, p.z), toPin: Math.atan2(h.pin.x - p.x, h.pin.z - p.z), fov: cam.fov });
    if (picsAt && pi < picsAt.length && t >= picsAt[pi]) { draw(); pics.push(grab()); labels.push(G.mode + ' ' + t.toFixed(1) + 's'); pi++; }
  }
  if (picsAt) { draw(); pics.push(grab()); labels.push('address ' + t.toFixed(1) + 's'); }
  return { S, pics, labels, T: t };
}
function stats(S) {
  const yr = [], pr = [], sp = [], cl = [], away = []; let yj = 0, pj = 0, rev = 0, lastSign = 0, aglMin = 1e9, aglMax = -1e9, acc = [];
  let cuts = 0;
  for (let i = 1; i < S.length; i++) {
    const a = S[i - 1], b = S[i];
    if (a.ph !== b.ph && (a.ph === 'glide' || b.ph === 'land')) { cuts++; continue; }   // round 20's dip-cut from the glide to the landing: counted, not a jump
    const dy = wrap(b.yaw - a.yaw), dp = b.pitch - a.pitch;
    yr.push(Math.abs(d(dy)) / DT); pr.push(Math.abs(d(dp)) / DT); yj = Math.max(yj, Math.abs(d(dy))); pj = Math.max(pj, Math.abs(d(dp)));
    const v = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) / DT; sp.push(v); cl.push(Math.abs(b.y - a.y) / DT);
    if (i > 1 && S[i - 2].ph === a.ph) { const a0 = S[i - 2]; acc.push(Math.abs(v - Math.hypot(a.x - a0.x, a.y - a0.y, a.z - a0.z) / DT) / DT); }
    const rate = d(dy) / DT; if (Math.abs(rate) > 4) { const sg = Math.sign(rate); if (lastSign && sg !== lastSign) rev++; lastSign = sg; }
    aglMin = Math.min(aglMin, b.agl); aglMax = Math.max(aglMax, b.agl);
    if (b.mode === 'intro' && b.ph !== 'land' && b.pitch > -1.2) away.push(Math.abs(d(wrap(b.yaw - b.toPin))));
  }
  return { secs: r1(S.length * DT), cuts, yawMax: r1(Math.max(0, ...yr)), yawP95: r1(pct(yr, 0.95)), yawJumpMax: r1(yj), pitchMax: r1(Math.max(0, ...pr)), pitchJumpMax: r1(pj), reversals: rev,
    speedMax: r1(Math.max(0, ...sp)), accelMax: r1(pct(acc, 0.99)), climbMax: r1(Math.max(0, ...cl)), aglMin: r1(aglMin), aglMax: r1(aglMax), awayMax: away.length ? r1(Math.max(...away)) : null };
}
const all = {};
for (const key of keys) {
  const ci = E.COURSES.findIndex((c) => c.key === key); if (ci < 0) { console.log('no course', key); continue; }
  const C = E.COURSES[ci];
  if (C.file) { w.RealCourses = w.RealCourses || {}; if (!w.RealCourses[key]) vm.runInContext(fs.readFileSync(path.join(site, C.file), 'utf8'), w, { filename: C.file }); }
  const sf = path.join(site, 'scenery', key + '.js'); w.CourseScenery = w.CourseScenery || {};
  if (fs.existsSync(sf) && !w.CourseScenery[key]) vm.runInContext(fs.readFileSync(sf, 'utf8'), w, { filename: sf });
  const ev = E.EVENTS.findIndex((e) => e.course === ci && E.TOUR.indexOf(e.idx) >= 0);
  const s = T.save(); s.settings.flyover = true; s.settings.scenery = 'full'; s.seenHow = true;
  const e0 = errs.length, res = { key };
  T.startRound(T.defFor('tour', ev));
  const flyT = G.mode === 'flyover' ? T.fly.P.T : 0; res.flyT = r1(flyT);
  // estimate the whole move's length for the picture times: flyover + the intro (3.6 s before round 20)
  const iT = (G.mode === 'flyover' && T.fly.P.intro) ? T.fly.P.intro.T : 3.6, picsAt = flags.has('--nopics') ? null : [...Array.from({ length: 6 }, (_, i) => 0.3 + i * (flyT - 0.6) / 5).filter(() => flyT > 0), ...Array.from({ length: 5 }, (_, i) => flyT + 0.15 + i * (iT - 0.3) / 4)];
  const m1 = record(picsAt); res.first = stats(m1.S); res.first.flyover = stats(m1.S.filter((x) => x.mode === 'flyover')); res.first.intro = stats(m1.S.filter((x) => x.mode === 'intro'));
  if (process.env.DUMP) fs.writeFileSync(path.join(out, key + '-track.json'), JSON.stringify(m1.S.map((x) => [x.t, x.ph, x.x, x.y, x.z, x.yaw, x.pitch, x.agl].map((v) => (typeof v === 'number' ? +v.toFixed(3) : v)))));
  if (picsAt) strip(m1.pics, m1.labels, key + '-strip.png');
  // the high views (free camera): behind the flyover's first point, pulled back and up; and high behind hole 1's tee
  if (!flags.has('--nopics')) {
    const h = G.hole, S = w.CourseScenery[key], q = { x: 0, z: 0 }, scn = T.scn();
    const fc = (px, py, pz, lx, ly, lz, file) => { G.freeCam = { pos: new THREE.Vector3(px, py, pz), look: new THREE.Vector3(lx, ly, lz) }; tick(1, 0.0001); draw(); save(grab(), file); G.freeCam = null; };
    if (S && S.intro) {
      const w0 = S.intro.path[0]; T.map2hole(h, w0.p[0], w0.p[1], q); const px = q.x, pz = q.z; T.map2hole(h, w0.look[0], w0.look[1], q);
      const dx = px - q.x, dz = pz - q.z, l = Math.hypot(dx, dz) || 1, bx = px + dx / l * 120, bz = pz + dz / l * 120;
      fc(bx, h.height(px, pz) + 110, bz, q.x, h.height(q.x, q.z), q.z, key + '-high-club.png');
    }
    const p = h.pin, l = Math.hypot(p.x, p.z) || 1;
    fc(-p.x / l * 260, h.height(0, 0) + 120, -p.z / l * 260, p.x * 0.3, h.height(0, 0), p.z * 0.3, key + '-high-tee.png');
  }
  // holes 2..N: the intro alone
  res.holes = [];
  const nh = Math.min(NH, G.round.holes.length);
  for (let i = 1; i < nh; i++) {
    T.startHole(i); const pics = i === 1 && !flags.has('--nopics'), iT2 = 3.6, m = record(pics ? Array.from({ length: 7 }, (_, k) => 0.1 + k * (iT2 - 0.2) / 6) : null);
    if (pics) strip(m.pics, m.labels, key + '-strip-hole2.png');
    res.holes.push(Object.assign({ hole: i + 1 }, stats(m.S)));
  }
  res.errors = errs.slice(e0).slice(0, 5);
  all[key] = res; console.log(JSON.stringify(res));
}
fs.writeFileSync(path.join(out, 'fly20.json'), JSON.stringify(all, null, 1));
