// Robot test kit: speed tester. Frame time, draw calls and triangles in three views on every hole of every course, against Augusta.
// usage: node test/kit/speed.js [--site DIR] [--out DIR] [--courses k1,k2] [--quick] [--shard i/n] [--frames N]
//   sharded: run `--shard 0/3 --out out/speed0`, `--shard 1/3 --out out/speed1`, ... at once (each measures Augusta's baseline
//   itself, so its ratios stand alone), then `node test/kit/speed.js --merge out/speed0,out/speed1,out/speed2 [--out DIR]` for one
//   ranking and one table. `--merge DIR` alone re-reads one run's report.json and rewrites its report (no browser).
// Views: tee address, the landing spot (look mode flown to the selected club's landing point), and a putting address on the green.
// Rendering is SwiftShader (software) on a shared CPU, so absolute ms are noise-prone. Three guards:
//  1. every game frame is paired with a fixed probe frame (a set scene drawn by the same renderer right after it); the view's cost
//     is the median of game/probe, so load from other processes that slows both cancels out (NORM 'probe');
//  2. Augusta National's baseline holes are measured at the start and the end of the run (every shard measures its own);
//  3. one Augusta reference view is re-measured before each course (NORM 'ref' uses it as a drift factor).
// Each view is reported as a ratio to Augusta's median for the same view; the raw ms ratio is kept too.
'use strict';
const L = require('./lib');

// ---- constants (tune here) ----
const VIEW = { W: 393, H: 852, dpr: 2 };          // as round 11's courses11.js
const FRAMES = 8, FRAMES_QUICK = 5;                 // measured frames per view
const WARM = 2, WARM_MOVED = 1;                     // drawn frames before measuring: at the tee (the first after a build compiles and uploads), after a camera move
const CPU_TICKS = 12, CPU_TICKS_QUICK = 6;          // ticks without drawing per view (game update + 2D overlay, no WebGL)
const SETTLE = 90;                                  // undrawn ticks for the camera to settle at an address
const LOOK_TICKS = 75;                              // undrawn ticks for look mode to fly in (FEEL.look.inT 0.9 s)
const PUTT_D = [6, 4, 3, 2];                        // putting address: metres from the pin toward the tee, first that lies on the green
const BASE = 'augusta', BASE_HOLES = [1, 5, 10, 12, 13], BASE_HOLES_QUICK = [1, 12, 13];
const REF = { hole: 1, view: 'tee', frames: 8 };    // the drift reference, measured before every course
const NORM = 'probe';                               // rank by: 'probe' (game/probe pairs), 'ref' (drift in the reference view) or 'raw'
const PROBE = { grid: 96, balls: 40, detail: 3 };    // the probe scene: a ground grid (2*grid^2 tris) and lit spheres, with fog
const MED = 1.25, HIGH = 1.6;                       // view slower than Augusta's median for that view, x
const BUILD_LOW = 600;                              // ms to build a hole (engine + world)
const HITCH = 3;                                    // first drawn frame after a hole build or a new shot, x that view's median frame (low)
const IMG_TOP = 6;                                  // pictures of the heaviest views
const QUICK_HOLES = {                               // --quick: hole 1 plus the two heaviest from the round 11 report
  augusta: [1, 12, 13], 'pebble-beach': [1, 7, 18], 'cypress-point': [1, 16, 17], 'torrey-south': [1, 3, 4],
  'torrey-north': [1, 15, 14], 'sawgrass-stadium': [1, 17, 18], 'old-course': [1, 11, 17],
};
const VIEWS = ['tee', 'land', 'green'];

const o = L.args('speed'), rep = new L.Report('speed', o);
const fi = o.extra.indexOf('--frames'), NF = fi >= 0 ? +o.extra[fi + 1] : o.quick ? FRAMES_QUICK : FRAMES, NCPU = o.quick ? CPU_TICKS_QUICK : CPU_TICKS;
const baseHoles = o.quick ? BASE_HOLES_QUICK : BASE_HOLES;
const t0run = Date.now(), log = (...a) => console.log(((Date.now() - t0run) / 1000).toFixed(0).padStart(5) + 's', ...a);

// ---- in-page helpers ----
// start the course's tour event at a hole, timed (the course file must already be loaded), and run to the tee address
async function startAt(pg, ev, hole) {
  return pg.evaluate(({ ev, hole, SETTLE }) => {
    const T = window.__tempo, G = T.G, E = T.E; T.save().seenHow = true; G.manual = true;
    G.look = null;
    const a = performance.now(); T.startRound(T.defFor('tour', ev), Array(hole - 1).fill(4)); const build = performance.now() - a;
    if (G.loadingCourse || !G.hole || G.holeIdx !== hole - 1) return { ok: false, mode: G.mode };
    const b = performance.now(); E.buildHole(G.round.holes[hole - 1]); const eng = performance.now() - b;
    let n = 0; while (G.mode === 'intro' && n++ < 30) { G.timer = 9; T.tick(1 / 60, false); }
    n = 0; while (G.mode !== 'aim' && n++ < 2000) T.tick(1 / 60, false);
    for (let i = 0; i < SETTLE; i++) T.tick(1 / 60, false);
    return { ok: G.mode === 'aim', mode: G.mode, build, eng, par: G.hole.par, yards: G.hole.yards, trees: G.hole.trees.length };
  }, { ev, hole, SETTLE });
}
// move the current hole to a view: 'tee' (as started), 'land' (look mode in), 'green' (putting address near the pin)
async function toView(pg, view) {
  return pg.evaluate(({ view, LOOK_TICKS, SETTLE, PUTT_D }) => {
    const T = window.__tempo, G = T.G, E = T.E, h = G.hole;
    if (view === 'land') {
      if (G.mode !== 'aim') return { ok: false, why: 'mode ' + G.mode };
      T.toggleLook(); for (let i = 0; i < LOOK_TICKS; i++) T.tick(1 / 60, false);
      const lk = T.look(); return { ok: !!lk && lk.phase === 'on', why: lk ? lk.phase : 'no look' };
    }
    if (view === 'green') {
      const px = h.pin.x, pz = h.pin.z, l = Math.hypot(px, pz) || 1; let at = null;
      for (const d of PUTT_D) { const x = px - px / l * d, z = pz - pz / l * d; if (h.surface(x, z) === E.S.GREEN) { at = { x, z, d }; break; } }
      if (!at) at = { x: px - px / l * 1.5, z: pz - pz / l * 1.5, d: 1.5 };
      G.pending = { x: at.x, z: at.z }; G.ball.state = 'rest'; T.nextShot();
      for (let i = 0; i < SETTLE; i++) T.tick(1 / 60, false);
      return { ok: G.mode === 'aim', why: G.mode, d: at.d, club: E.CLUBS[G.club].name, lie: G.lie };
    }
    return { ok: G.mode === 'aim', why: G.mode };
  }, { view, LOOK_TICKS, SETTLE, PUTT_D });
}
// N finished frames (readPixels waits for the frame), each followed by a probe frame, then ticks without drawing; ms stats and renderer.info
async function measure(pg, nf, ncpu, warm, probe) {
  return pg.evaluate(({ nf, ncpu, warm, probe, PROBE }) => {
    const T = window.__tempo, R = T.renderer, gl = R.getContext(), px = new Uint8Array(4), sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    if (probe && !window.__probe) {   // a fixed scene: the same cost every time, drawn by the game's renderer at the game's size
      const TH = window.THREE, sc = new TH.Scene(); sc.background = new TH.Color(0x9cc4e4); sc.fog = new TH.Fog(0x9cc4e4, 30, 260);
      sc.add(new TH.HemisphereLight(0xffffff, 0x445533, 0.9)); const dl = new TH.DirectionalLight(0xffffff, 0.7); dl.position.set(1, 2, 1); sc.add(dl);
      const gg = new TH.PlaneGeometry(400, 400, PROBE.grid, PROBE.grid); gg.rotateX(-Math.PI / 2);
      const pos = gg.attributes.position; for (let i = 0; i < pos.count; i++) pos.setY(i, Math.sin(pos.getX(i) * 0.05) * Math.cos(pos.getZ(i) * 0.04) * 3); gg.computeVertexNormals();
      sc.add(new TH.Mesh(gg, new TH.MeshLambertMaterial({ color: 0x5f9f4f })));
      const im = new TH.InstancedMesh(new TH.IcosahedronGeometry(4, PROBE.detail), new TH.MeshLambertMaterial({ color: 0x2f6f3f }), PROBE.balls), m = new TH.Matrix4();
      for (let i = 0; i < PROBE.balls; i++) { m.makeTranslation(((i * 37) % 13 - 6) * 9, 4, 10 + (i % 8) * 18); im.setMatrixAt(i, m); } sc.add(im);
      const cam = new TH.PerspectiveCamera(40, R.domElement.width / R.domElement.height, 0.5, 600); cam.position.set(0, 6, -10); cam.lookAt(0, 0, 60);
      window.__probe = { sc, cam };
    }
    const P = window.__probe, probeFrame = () => { const a = performance.now(); R.render(P.sc, P.cam); sync(); return performance.now() - a; };
    const w = [];
    for (let i = 0; i < warm; i++) { const a = performance.now(); T.tick(1 / 60, true); sync(); w.push(performance.now() - a); }
    if (probe) probeFrame();
    const ft = [], pt = [], nr = []; let calls = 0, tris = 0;
    for (let i = 0; i < nf; i++) {
      const a = performance.now(); T.tick(1 / 60, true); sync(); const f = performance.now() - a; ft.push(f);
      calls = R.info.render.calls; tris = R.info.render.triangles;
      if (probe) { const p = probeFrame(); pt.push(p); nr.push(f / p); }
    }
    if (probe) { T.tick(1 / 60, true); sync(); }   // leave the game's frame on screen
    const ct = [];
    for (let i = 0; i < ncpu; i++) { const a = performance.now(); T.tick(1 / 60, false); ct.push(performance.now() - a); }
    const q = (v, p) => { const s = v.slice().sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : null; };
    const r1 = (v) => v == null ? null : Math.round(v * 10) / 10, r3 = (v) => v == null ? null : Math.round(v * 1000) / 1000;
    return { med: r1(q(ft, 0.5)), p90: r1(q(ft, 0.9)), min: r1(q(ft, 0)), first: r1(w[0]), probe: r1(q(pt, 0.5)), norm: r3(q(nr, 0.5)), cpu: r1(q(ct, 0.5)), calls, tris };
  }, { nf, ncpu, warm, probe: probe !== false, PROBE });
}
async function memInfo(pg) {
  return pg.evaluate(() => { const T = window.__tempo, M = T.renderer.info.memory, pm = performance.memory;
    return { geometries: M.geometries, textures: M.textures, programs: T.renderer.info.programs ? T.renderer.info.programs.length : null, heapMB: pm ? Math.round(pm.usedJSHeapSize / 1048576) : null }; });
}
// the course file, loaded the way the menu loads it (timed)
async function loadCourse(pg, ev) {
  await pg.evaluate((ev) => { const T = window.__tempo; T.save().seenHow = true; T.G.manual = true; window.__lt = performance.now(); T.startRound(T.defFor('tour', ev)); }, ev);
  await pg.waitForFunction(() => !window.__tempo.G.loadingCourse && window.__tempo.G.hole, null, { timeout: 120000 });
  return pg.evaluate(() => Math.round(performance.now() - window.__lt));
}


// ---- analysis: scores against each run's own Augusta baseline, then one ranking over every run given ----
function scoreRun(d) {
  const { rows, basePass, refs } = d, bmed = {}, bworst = {}, bnorm = {}, spread = {};
  for (const v of VIEWS) {
    const V = basePass.filter((r) => r.view === v), A = V.filter((r) => r.pass === 'baseA'), B = V.filter((r) => r.pass === 'baseB');
    bmed[v] = L.q(V.map((r) => r.med), 0.5); bworst[v] = Math.max(...V.map((r) => r.med)); bnorm[v] = L.q(V.map((r) => r.norm), 0.5);
    const nA = L.q(A.map((r) => r.norm), 0.5), nB = L.q(B.map((r) => r.norm), 0.5), mA = L.q(A.map((r) => r.med), 0.5), mB = L.q(B.map((r) => r.med), 0.5);
    spread[v] = { passA: L.r1(mA), passB: L.r1(mB), change: L.r2(mB / mA), normA: nA, normB: nB, normChange: L.r2(nB / nA) };
  }
  // the reference as it ran next to the baseline passes: just after pass A (before the first course) and just after pass B ('end')
  const refBase = refs.length ? L.mean([refs[0].med, refs[refs.length - 1].med]) : null;
  for (const r of rows.concat(basePass)) {
    r.ratio = L.r2(r.med / bmed[r.view]);
    r.ratioWorst = L.r2(r.med / bworst[r.view]);
    r.ratioProbe = r.norm != null ? L.r2(r.norm / bnorm[r.view]) : null;
    r.drift = r.ref && refBase ? L.r2(r.ref / refBase) : 1;
    r.ratioRef = L.r2(r.ratio / r.drift);
    r.score = NORM === 'probe' && r.ratioProbe != null ? r.ratioProbe : NORM === 'ref' ? r.ratioRef : r.ratio;
    r.gpu = L.r1(r.med - r.cpu);
  }
  const probes = rows.concat(basePass).map((r) => r.probe).filter((x) => x != null);
  return { bmed, bworst, bnorm, spread, refBase, refMin: Math.min(...refs.map((r) => r.med)), refMax: Math.max(...refs.map((r) => r.med)),
    prMin: L.q(probes, 0.02), prMax: L.q(probes, 0.98), prMed: L.q(probes, 0.5) };
}
function analyse(runs, rep, minutes) {
  const S = runs.map(scoreRun), rows = [].concat(...runs.map((d) => d.rows)), builds = [].concat(...runs.map((d) => d.builds.filter((b) => b.pass === 'run')));
  const keys = [].concat(...runs.map((d) => d.courses)), names = {}; for (const r of rows) names[r.course] = r.name;
  const loads = Object.assign({}, ...runs.map((d) => d.loads));
  const ranked = rows.slice().sort((a, b) => b.score - a.score);
  rep.metric('baseline', runs.map((d, i) => ({ run: d.dir || i, course: BASE, holes: d.baseHoles, medianByView: S[i].bmed, worstByView: S[i].bworst, normByView: S[i].bnorm, passes: S[i].spread })));
  rep.metric('probe', runs.map((d, i) => ({ PROBE, median: S[i].prMed, p2: S[i].prMin, p98: S[i].prMax })));
  rep.metric('drift', runs.map((d, i) => ({ refView: REF, refBase: S[i].refBase, min: S[i].refMin, max: S[i].refMax, series: d.refs })));
  rep.metric('loads', loads); rep.metric('memory', runs.map((d) => d.mem)); rep.metric('builds', builds);
  rep.metric('views', rows); rep.metric('baseViews', [].concat(...runs.map((d) => d.basePass)));
  rep.metric('top', ranked.slice(0, 20).map((r) => ({ course: r.course, hole: r.hole, view: r.view, med: r.med, score: r.score, ratio: r.ratio, ratioProbe: r.ratioProbe, ratioRef: r.ratioRef, calls: r.calls, tris: r.tris })));
  // per-course means (as the round 11 report's table)
  const courses = [];
  for (const k of keys) {
    const R = rows.filter((r) => r.course === k); if (!R.length) continue;
    const by = {}; for (const v of VIEWS) { const V = R.filter((r) => r.view === v); by[v] = V.length ? { med: L.r1(L.mean(V.map((r) => r.med))), ratio: L.r2(L.mean(V.map((r) => r.score))) } : null; }
    const B = builds.filter((b) => b.course === k);
    courses.push({ course: k, name: names[k], holes: new Set(R.map((r) => r.hole)).size, by, all: L.r2(L.mean(R.map((r) => r.score))), worst: L.r2(Math.max(...R.map((r) => r.score))),
      calls: [Math.min(...R.map((r) => r.calls)), Math.max(...R.map((r) => r.calls))], ktris: [Math.round(Math.min(...R.map((r) => r.tris)) / 1000), Math.round(Math.max(...R.map((r) => r.tris)) / 1000)],
      build: { mean: Math.round(L.mean(B.map((b) => b.build))), max: Math.round(Math.max(...B.map((b) => b.build))) }, load: loads[k] });
  }
  rep.metric('courses', courses);
  // findings
  for (const r of ranked) {
    const sev = r.score > HIGH ? 'high' : r.score > MED ? 'med' : null; if (!sev) break;
    rep.find(sev, 'speed-heavy-view', r.view + ' view ' + r.score + 'x Augusta\'s ' + r.view + ' median (' + r.med + ' ms, p90 ' + r.p90 + '; ' + r.calls + ' draw calls, ' + Math.round(r.tris / 1000) + 'k triangles; update ' + r.cpu + ' ms)', { where: r.name + ' ' + r.hole + ' ' + r.view, score: r.score, course: r.course, hole: r.hole, view: r.view, img: r.img });
  }
  for (const b of builds.filter((b) => b.build > BUILD_LOW).sort((a, b) => b.build - a.build))
    rep.find('low', 'speed-slow-build', 'hole build ' + Math.round(b.build) + ' ms (engine ' + Math.round(b.eng) + ' ms), over ' + BUILD_LOW, { where: b.course + ' ' + b.hole, score: b.build / BUILD_LOW });
  runs.forEach((d, i) => {
    const s = S[i], dr = s.refMax / s.refMin, pr = s.prMax / s.prMin, tag = runs.length > 1 ? ' [' + (d.dir || i) + ']' : '';
    rep.find('info', 'speed-noise', 'load from other processes' + tag + ': the probe frame ran ' + L.r1(s.prMin) + ' to ' + L.r1(s.prMax) + ' ms (x' + L.r2(pr) + ', 2nd to 98th percentile), the reference view (Augusta ' + REF.hole + ' ' + REF.view + ') ' + s.refMin + ' to ' + s.refMax + ' ms (x' + L.r2(dr) + '). Augusta baseline, pass A then B: ' + VIEWS.map((v) => v + ' ' + s.spread[v].passA + '/' + s.spread[v].passB + ' ms (x' + s.spread[v].change + '), probe-normalised x' + s.spread[v].normChange).join('; ') + '. Ranking uses ' + NORM + (pr > 1.3 ? '. The machine was busy: read ratios as +-' + Math.round(Math.max(...VIEWS.map((v) => Math.abs(s.spread[v].normChange - 1))) * 100 + 5) + '% at best' : ''), { where: 'whole run' });
    // GPU objects: a leak keeps growing, so it shows at the end above every count seen during the run; lazy caches plateau
    const M = d.mem, m0 = M[0], m1 = M[M.length - 1], mid = M.slice(1, -1);
    if (m0 && m1 && m1 !== m0) {
      const gmax = Math.max(m0.geometries, ...mid.map((m) => m.geometries)), tmax = Math.max(m0.textures, ...mid.map((m) => m.textures));
      const grew = m1.geometries > m0.geometries * 1.05 + 5 || m1.textures > m0.textures * 1.05 + 3, still = m1.geometries > gmax || m1.textures > tmax;
      if (grew) rep.find(still ? 'med' : 'low', 'speed-gpu-objects', 'GPU objects on the same Augusta holes, start to end' + tag + ': geometries ' + m0.geometries + ' to ' + m1.geometries + ' (most during the run ' + gmax + '), textures ' + m0.textures + ' to ' + m1.textures + '; JS heap ' + m0.heapMB + ' to ' + m1.heapMB + ' MB. ' + (still ? 'Still growing at the end: likely a leak.' : 'Not above the run\'s peak, so more likely lazily built caches than a leak per hole.'), { where: 'whole run' });
    }
  });
  // hitches: the first frame drawn after a hole build (tee; hole 1 also opens the course) and after a new shot (green, via nextShot)
  const hitch = (sel) => { const v = rows.filter(sel).map((r) => r.first / r.med).filter((x) => isFinite(x)).sort((x, y) => x - y); return v.length ? { n: v.length, med: L.r1(L.q(v, 0.5)), p90: L.r1(L.q(v, 0.9)) } : null; };
  const H = { build: hitch((r) => r.view === 'tee' && r.hole !== 1), course: hitch((r) => r.view === 'tee' && r.hole === 1), shot: hitch((r) => r.view === 'green'), look: hitch((r) => r.view === 'land') };
  rep.metric('hitch', H);
  if (H.build && H.build.med > HITCH) rep.find('low', 'speed-hitch-build', 'the first frame after a hole build takes ' + H.build.med + 'x a normal frame (median over holes, p90 ' + H.build.p90 + 'x); on hole 1, which also opens the course, ' + (H.course && H.course.med) + 'x (likely texture uploads of the painted course and shader compiles; software numbers, check on a phone)', { where: 'every hole', score: H.build.med });
  if (H.shot && H.shot.med > HITCH * 0.6) rep.find(H.shot.med > HITCH ? 'low' : 'info', 'speed-hitch-shot', 'the first frame at a new address (nextShot, which repaints the ground round the ball) takes ' + H.shot.med + 'x a normal frame (median, p90 ' + H.shot.p90 + 'x)', { where: 'every shot', score: H.shot.med });
  for (const c of courses) rep.find('info', 'speed-course', c.name + ': mean ' + c.all + 'x Augusta (tee ' + (c.by.tee && c.by.tee.ratio) + ', land ' + (c.by.land && c.by.land.ratio) + ', green ' + (c.by.green && c.by.green.ratio) + '), worst ' + c.worst + 'x, ' + c.calls.join('-') + ' calls, ' + c.ktris.join('-') + 'k tris', { where: c.course, score: c.all });
  return { S, ranked, courses, md: () => {
    const md = [], c0 = runs[0].config || {};
    md.push('', '## Method', '', VIEW.W + 'x' + VIEW.H + ' at ' + VIEW.dpr + 'x, SwiftShader. Per view: ' + WARM + ' warm-up frames at the tee, ' + WARM_MOVED + ' after a camera move, then the median and p90 of ' + (c0.frames || '?') + ' frames (readPixels sync). Views: tee = the tee address; land = look mode flown in over the selected club\'s landing spot; green = a putting address ' + PUTT_D[0] + ' m (or less) from the pin. "update" = a tick without drawing (game update + 2D overlay). Ratios are to Augusta\'s median for the same view over its baseline holes (' + (runs[0].baseHoles || []).join(', ') + '), measured at the start and the end of each run' + (runs.length > 1 ? ' (each of the ' + runs.length + ' runs against its own)' : '') + '. "x Augusta" uses ' + NORM + ': probe = median of game frame / probe frame (a fixed scene drawn right after each frame, so load from other processes cancels); raw = plain ms; ref = ms corrected by a reference view (Augusta ' + REF.hole + ' ' + REF.view + ') measured before each course.' + (minutes ? ' Run time ' + minutes + ' min.' : ''), '');
    runs.forEach((d, i) => { const s = S[i]; md.push('Augusta baseline' + (runs.length > 1 ? ' [' + (d.dir || i) + ']' : '') + ' (ms, median of the views): ' + VIEWS.map((v) => v + ' ' + L.r1(s.bmed[v]) + ' (worst ' + L.r1(s.bworst[v]) + '; pass A ' + s.spread[v].passA + ', B ' + s.spread[v].passB + ')').join(', ') + '. Reference view ' + s.refMin + ' to ' + s.refMax + ' ms; probe frame ' + L.r1(s.prMin) + ' to ' + L.r1(s.prMax) + ' ms (median ' + L.r1(s.prMed) + ').', ''); });
    md.push('## Heaviest views', '', '| # | Course | Hole | View | Median ms | p90 | x Augusta | raw x | ref x | raw x worst | Calls | k tris | update ms |', '|---|---|---|---|---|---|---|---|---|---|---|---|---|');
    ranked.slice(0, 25).forEach((r, i) => md.push('| ' + (i + 1) + ' | ' + r.name + ' | ' + r.hole + ' | ' + r.view + ' | ' + r.med + ' | ' + r.p90 + ' | **' + r.score + '** | ' + r.ratio + ' | ' + r.ratioRef + ' | ' + r.ratioWorst + ' | ' + r.calls + ' | ' + Math.round(r.tris / 1000) + ' | ' + r.cpu + ' |'));
    md.push('', '## Per course (mean of the holes)', '', '| Course | Holes | Tee ms (x) | Land ms (x) | Green ms (x) | Mean x | Worst x | Calls | k tris | Build ms mean/max | Load ms |', '|---|---|---|---|---|---|---|---|---|---|---|');
    const cell = (b) => b ? b.med + ' (' + b.ratio + ')' : '-';
    for (const c of courses.slice().sort((a, b) => b.all - a.all)) md.push('| ' + c.name + ' | ' + c.holes + ' | ' + cell(c.by.tee) + ' | ' + cell(c.by.land) + ' | ' + cell(c.by.green) + ' | **' + c.all + '** | ' + c.worst + ' | ' + c.calls.join('-') + ' | ' + c.ktris.join('-') + ' | ' + c.build.mean + '/' + c.build.max + ' | ' + c.load + ' |');
    md.push('', 'First frame after a change, x the median frame (median / p90): hole build ' + (H.build ? H.build.med + ' / ' + H.build.p90 : '-') + ', hole 1 (opens the course) ' + (H.course ? H.course.med + ' / ' + H.course.p90 : '-') + ', new shot ' + (H.shot ? H.shot.med + ' / ' + H.shot.p90 : '-') + ', look mode ' + (H.look ? H.look.med + ' / ' + H.look.p90 : '-') + '.');
    md.push('', '## Memory', '', '| After | Geometries | Textures | Programs | JS heap MB |', '|---|---|---|---|---|');
    for (const M of runs.map((d) => d.mem)) for (const m of M) md.push('| ' + m.after + ' | ' + m.geometries + ' | ' + m.textures + ' | ' + m.programs + ' | ' + m.heapMB + ' |');
    md.push('', 'Pictures of the ' + IMG_TOP + ' heaviest views are in img/. Everything is in report.json (metrics.views has every view).');
    return md.join('\n') + '\n';
  } };
}
function writeAll(rep, A) {
  rep.write();
  require('fs').appendFileSync(require('path').join(o.out, 'report.md'), A.md());
}

// --merge d1,d2,...: one report from runs already made (no browser)
const mi = o.extra.indexOf('--merge');
if (mi >= 0) {
  const fs = require('fs'), path = require('path'), dirs = o.extra[mi + 1].split(',').map((d) => path.resolve(d));
  const runs = dirs.map((dir) => {
    const R = JSON.parse(fs.readFileSync(path.join(dir, 'report.json'), 'utf8')), M = R.metrics, one = (x) => Array.isArray(x) ? x[0] : x;
    const views = M.views.map((v) => {
      if (!v.img) { const f = (R.findings || []).find((x) => x.img && x.course === v.course && x.hole === v.hole && x.view === v.view); if (f) v.img = f.img; }
      if (v.img && !path.isAbsolute(v.img)) v.img = path.join(dir, v.img); return v; });
    for (const e of R.errors || []) rep.error(path.basename(dir) + ': ' + e);
    const mem = Array.isArray(M.memory) && Array.isArray(M.memory[0]) ? [].concat(...M.memory) : M.memory;
    const drift = one(M.drift), base = one(M.baseline);
    return { dir: path.basename(dir), secs: M.runSeconds, config: M.config, courses: M.config.courses, baseHoles: base.holes, rows: views, basePass: M.baseViews, refs: drift.series, builds: [].concat(M.builds || []).map((b) => Object.assign({ pass: 'run' }, b)), mem, loads: M.loads || {} };
  });
  rep.metric('config', Object.assign({}, runs[0].config, { merged: dirs }));
  if (runs[0].config && runs[0].config.build) rep.r.build = runs[0].config.build;
  if (runs.length === 1 && runs[0].secs) rep.metric('runSeconds', runs[0].secs);
  writeAll(rep, analyse(runs, rep, runs.length === 1 && runs[0].secs ? Math.round(runs[0].secs / 60) : null));
  return;
}

(async () => {
  const E = L.engine(o.site), all = L.courseList(E, o.courses);
  const list = L.shard(all, o.shard), base = L.courseList(E, [BASE])[0];
  const holesFor = (c) => { const n = E.makeRound('x', c.tier, c.idx).holes.length; if (!o.quick) return Array.from({ length: n }, (_, i) => i + 1); return (QUICK_HOLES[c.key] || [1, 2, 3]).filter((h) => h <= n); };
  log('speed: build', rep.r.build.hash, rep.r.build.label, '| shard', o.shard.join('/'), '| courses', list.map((c) => c.key).join(','), '| frames', NF, o.quick ? '(quick)' : '');
  const config = { VIEW, frames: NF, warm: WARM, cpuTicks: NCPU, baseHoles, ref: REF, thresholds: { MED, HIGH, BUILD_LOW }, norm: NORM, probe: PROBE, shard: o.shard, quick: o.quick, courses: list.map((c) => c.key), build: rep.r.build };
  rep.metric('config', config);
  const g = await L.openGame(o.site, VIEW);
  const rows = [], basePass = [], refs = [], builds = [], mem = [], loads = {};
  const measureHole = async (c, hole, tag) => {
    const s = await startAt(g.pg, c.ev, hole);
    if (!s.ok) { rep.error(c.key + ' ' + hole + ': no address (' + s.mode + ')'); return []; }
    builds.push({ course: c.key, hole, build: L.r1(s.build), eng: L.r1(s.eng), pass: tag });
    const out = [];
    for (const v of VIEWS) {
      const tv = await toView(g.pg, v);
      if (!tv.ok) { rep.error(c.key + ' ' + hole + ' ' + v + ': ' + tv.why); continue; }
      const m = await measure(g.pg, NF, NCPU, v === 'tee' ? WARM : WARM_MOVED);
      const row = Object.assign({ course: c.key, name: c.name, hole, par: s.par, view: v, pass: tag, t: Math.round((Date.now() - t0run) / 1000) }, m);
      if (v === 'tee') row.build = L.r1(s.build);
      if (v === 'green') row.puttD = tv.d;
      out.push(row);
    }
    log(c.key.padEnd(17), ('h' + hole).padEnd(4), tag.padEnd(5), out.map((r) => r.view + ' ' + r.med + '/' + r.p90 + 'ms ' + r.calls + 'c ' + Math.round(r.tris / 1000) + 'kt cpu ' + r.cpu).join(' | '), '| build', Math.round(s.build));
    return out;
  };
  const refView = async (label) => {
    const s = await startAt(g.pg, base.ev, REF.hole); if (!s.ok) return null;
    await toView(g.pg, REF.view); const m = await measure(g.pg, REF.frames, 0, WARM);
    refs.push({ before: label, med: m.med, t: Math.round((Date.now() - t0run) / 1000) }); return m.med;
  };
  try {
    loads[base.key] = await loadCourse(g.pg, base.ev);
    // 1. Augusta's baseline holes (pass A)
    for (const h of baseHoles) basePass.push(...await measureHole(base, h, 'baseA'));
    mem.push(Object.assign({ after: 'baseline A' }, await memInfo(g.pg)));
    // 2. every course in the shard, each after the reference view
    for (const c of list) {
      const ref = await refView(c.key);
      if (!(c.key in loads)) loads[c.key] = await loadCourse(g.pg, c.ev);
      for (const h of holesFor(c)) rows.push(...(await measureHole(c, h, 'run')).map((r) => Object.assign(r, { ref })));
      mem.push(Object.assign({ after: c.key }, await memInfo(g.pg)));
    }
    // 3. Augusta's baseline holes again (pass B), then the reference once more
    for (const h of baseHoles) basePass.push(...await measureHole(base, h, 'baseB'));
    await refView('end');
    mem.push(Object.assign({ after: 'baseline B' }, await memInfo(g.pg)));

    const A = analyse([{ config, courses: list.map((c) => c.key), baseHoles, rows, basePass, refs, builds, mem, loads }], rep, Math.round((Date.now() - t0run) / 60000));
    // pictures of the heaviest views
    for (const r of A.ranked.slice(0, IMG_TOP)) {
      const s = await startAt(g.pg, L.courseList(E, [r.course])[0].ev, r.hole); if (!s.ok) continue;
      await toView(g.pg, r.view); await measure(g.pg, 1, 0, 1, false);
      const f = rep.img(r.course + '_h' + r.hole + '_' + r.view + '.png'); await g.pg.screenshot({ path: f }); r.img = rep.rel(f);
      const fi = rep.r.findings.find((x) => x.course === r.course && x.hole === r.hole && x.view === r.view); if (fi) fi.img = f;
    }
    rep.metric('runSeconds', Math.round((Date.now() - t0run) / 1000));
    for (const e of g.errs) rep.error(e);
    writeAll(rep, A);
  } catch (e) { rep.error(e); rep.write(); }
  await g.close();
})();
