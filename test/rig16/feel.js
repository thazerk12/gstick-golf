// Swing / camera feel in the no-browser rig, with the test kit's own scripted thumb and analysis (test/kit/feel.js, branch claude/test-kit)
// node feel.js SITE OUT.json
'use strict';
const fs = require('fs'), vm = require('vm');
const site = process.argv[2], out = process.argv[3];
const boot0 = require('./boot'), src = fs.readFileSync(boot0.KIT, 'utf8').split('\n');
const grab = (a, b) => src.slice(a - 1, b).join('\n');
const pageLib = boot0.kitPart('pageLib'), analyse = boot0.kitPart('analyse');
const K = { q: (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * (s.length - 1)))]; } };
const { analyseSwing, analyseFollow } = new Function('K', analyse + '\nreturn { analyseSwing, analyseFollow };')(K);
const boot = require('./boot');
(async () => {
  const g = boot(site); await new Promise((r) => setTimeout(r, 300));
  const w = g.win; w.__sim = g.sim;
  vm.runInContext('(' + pageLib.replace(/^function pageLib\(\) \{/, 'function () {') + ')()', vm.createContext(w) === w ? w : w);
  const F = w.__feel; const info = F.begin();
  const T = w.__tempo, THREE = w.THREE, Vt = new THREE.Vector3(); let rec = null;
  const tick0 = T.tick; T.tick = function (dt, d) { tick0(dt, d); if (!rec) return; const cm = T.clubModels[T.G.club]; if (!cm || !cm.flex) { rec.push(null); return; } cm.flex.tip.updateWorldMatrix(true, false); Vt.setFromMatrixPosition(cm.flex.tip.matrixWorld); T.camera.updateMatrixWorld(); rec.push({ p: Vt.clone(), cam: T.camera.clone(), ph: T.CV.phase }); };
  const swing = (q) => { rec = []; const r = F.swing(q); const R = rec; rec = null; r.rec = R.slice(R.length - r.frames.length); return r; };
  // head speed in screen pt per 60 fps frame after contact: when it stays under 4 (the Golf Dreams measure)
  const headStop = (r) => { const R = r.rec, c = r.ci - 1, k = 60 / r.hz, cam = R[c].cam, sc = (p) => { const v = p.clone().project(cam); return [(v.x + 1) / 2 * 393, (1 - v.y) / 2 * 852]; };
    let last = null, prev = sc(R[c].p); const n = Math.min(R.length, c + Math.round(1.2 * r.hz)); r.headTrail = [];
    for (let i = c + 1; i < n; i++) { if (!R[i]) break; const q = sc(R[i].p), v = Math.hypot(q[0] - prev[0], q[1] - prev[1]) * k; r.headTrail.push(+v.toFixed(1)); if (v >= 4) last = i; prev = q; }
    return last == null ? 0 : +((last - c) * 1000 / r.hz).toFixed(1); };
  const share4 = (r) => { const fr = r.frames, c = r.ci; let k = fr.findIndex((f) => f.ph === 'down' || f.ph === 'commit'); const top = Math.max(0, k - 1); const seg = []; for (let i = top + 1; i <= c - 1; i++) seg.push(Math.hypot(fr[i].hx - fr[i - 1].hx, fr[i].hy - fr[i - 1].hy)); const tot = seg.reduce((a, b) => a + b, 0); const n = Math.round(4 * r.hz / 60); return +(100 * seg.slice(-n).reduce((a, b) => a + b, 0) / Math.max(1e-6, tot)).toFixed(0); };
  const res = { info, swings: {} };
  for (const [name, ci] of Object.entries({ driver: 0, '7iron': 5, wedge: 10 })) for (const hz of [60, 30]) {
    const r = swing({ ci, pull: 1, up: 180, hold: 100, hz, touch: 60, follow: true });
    const a = analyseFollow(r);
    res.swings[name + '@' + hz] = { downswingMs: a.downswingMs ?? null, visibleDownswingMs: null, ...pick(analyseSwing(r), ['downswingMs', 'downswingFrames', 'visibleDownswingMs', 'headPathPx', 'headMaxPxFrame', 'maxJumpDownDeg', 'topHoldMs', 'followMs', 'halfFollowFrames', 'label', 'power']),
      headStopMs: headStop(r), last4SharePct: share4(r), headTrail60: r.headTrail.slice(0, 40), camMoveMs: a.camMoveMs, camCatchMs: a.camCatchMs, ballOnScreenPct: a.ballOnScreenPct, fovRange: fovRange(r) };
    if (name === 'driver' && hz === 60) res.driverFrames = r.frames.slice(0, Math.min(r.frames.length, r.ci + 70)).map((f) => ({ t: f.t, hx: f.hx, hy: f.hy, a: f.a, b: f.b, ph: f.ph, c: f.c, fov: f.fov }));
  }
  function pick(o, ks) { const x = {}; for (const k of ks) x[k] = o[k]; return x; }
  function fovRange(r) { const f = r.frames.slice(0, r.ci + Math.round(0.8 * r.hz)).map((x) => x.fov).filter((x) => x != null); return f.length ? [Math.min(...f), Math.max(...f)].map((v) => +v.toFixed(2)) : null; }
  fs.writeFileSync(out, JSON.stringify(res, null, 1));
  for (const [k, v] of Object.entries(res.swings)) { const { headTrail60, ...rest } = v; console.log(k, JSON.stringify(rest)); if (k === 'driver@60') console.log('  head pt/frame after contact (camera frozen):', headTrail60.join(' ')); }
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
