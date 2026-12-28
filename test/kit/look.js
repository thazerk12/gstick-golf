// Look tester (round 20, "the bots' eyes"): what the player sees on every hole of every real course, and how it compares with the
// real place. Test files only: it changes nothing in the game.
//   node test/kit/look.js [--site DIR] [--out DIR] [--courses k1,k2] [--holes 1,5] [--shard i/n] [--quick] [--every N]
//        [--ref DIR] [--no-truth] [--no-views] [--retruth (re-score an earlier run's top-down renders, no browser)]
// Per hole:
//   1. the opening: hole 1's course flyover plus the hole intro (holes 2+: the intro), every frame on the simulated 60 fps clock.
//      The camera every frame: turn (yaw) rate and its jumps, pitch, roll (horizon tilt), height, speed, acceleration,
//      direction reversals, flying backwards, ground rush (speed over height), how long it takes; every Nth frame (--every,
//      default 4) is drawn and looked at (sky-only frames, bare land past the edge of the survey, colour oddities below) and
//      a contact sheet is made (img/<course>_h<N>_opening.png).
//   2. stills: tee (address), landing (look mode), approach (~130 m out), green (putt address) and a high overhead view of the
//      whole hole with ~400 m round it.
//   3. oddities in every picture: bare flat land past the course (the brown field), saturated / unnatural colours (hot pink,
//      magenta, pure primaries; each blob is ray-picked so flags and patrons are excused and flowering trees named), big
//      flat single-colour blobs, pale grey spikes on the skyline, sky colour below the horizon (holes in the ground / the
//      world's edge), z-fighting (each still drawn twice with only the near plane moved: any pixel that changes is two
//      surfaces fighting for depth), objects floating or buried (every instanced tree / shrub base against the ground),
//      the camera inside a tree crown or under the ground.
//   4. truth: four straight-down orthographic renders of the hole and ~400 m round it (everything; trees only; buildings only;
//      ground only), compared by test/kit/look_truth.py with public reference data cached by test/kit/look_ref.py
//      (Sentinel-2 true colour, Meta canopy height, Overture buildings, OpenStreetMap golf outlines via Overture):
//      tree cover where there is none and none where there are trees, ground colours against the real place, fairway /
//      green / bunker / water shapes, missing buildings. Side-by-side pictures in img/<course>_h<N>_truth.png.
//   5. report.json / report.md (lib.js Report), course-ranked, and courses/<course>.md: one page per course, its worst 10.
// --quick: hole 1 (flyover) and three more holes per course. Thresholds are named constants below, with the reason.
'use strict';
const path = require('path'), fs = require('fs'), cp = require('child_process');
const K = require('./lib.js');

/* ---- camera thresholds (the opening). Rates are over 0.25 s windows (15 frames), so one-frame noise doesn't count. ----
   Turn (yaw) rate: drone and broadcast camera work keeps pans under ~30 deg/s (a pan faster than the eye can track smears the
   picture); VR / game comfort studies put unasked-for turns above ~60 deg/s as disorienting. low 30, med 60, high 120. */
const YAW_RATE = [30, 60, 120];
// spin: the yaw turning while the view looks more than 60 deg down rotates the whole picture (a roll, to the eye): deg/s, low
// 20 (a slow drift you notice), med 45, high 120
const SPIN = [20, 45, 120];
// a turn that starts or stops hard: the turn rate changing by more than YAW_JERK deg/s within 0.25 s (a whip pan)
const YAW_JERK = [40, 80];
// pitch rate (deg/s), the same reasoning as yaw but tilting is less tolerated: low 25, med 50
const PITCH_RATE = [25, 50];
// roll: the game's camera always looks with world up, so any roll is a horizon tilt the player can see (deg): low 1, med 4
const ROLL_DEG = [1, 4];
// acceleration of the camera's own travel (m/s^2): > 15 m/s^2 (1.5 g) is a lurch on screen; > 30 is a jolt
const ACCEL = [15, 30];
// ground rush: horizontal speed over height above the ground (rad/s, the angle the ground beneath sweeps per second).
// above 0.9 rad/s (~50 deg/s) the ground streams past faster than the eye follows (motion-sickness range for passengers)
const RUSH = [0.9, 1.6];
// direction reversals: the turn (yaw) changing sign with at least REV_MIN deg/s either side within REV_WINDOW s: "swings back"
const REV_MIN = 10, REV_WINDOW = 2.0, REVERSALS = [1, 2];
// flying backwards: the view more than BACK_DEG from the way the camera travels, while it travels faster than BACK_SPEED m/s
const BACK_DEG = 120, BACK_SPEED = 12;
// one-frame jumps: a step > JUMP_M metres or a turn > JUMP_DEG degrees in one 60 fps frame that is also 2.5x the average of the
// five steps before it (a cut the eye reads as a glitch; a fast smooth move is not one)
const JUMP_M = 4, JUMP_DEG = 6;
// how long the opening takes (s): the flyover is capped at 20 s by design; the hole intro is 3.6 s. info only, low above these
const LONG_FLY = 22, LONG_INTRO = 5;
/* ---- picture thresholds (analysis at a third of CSS resolution, 131 x 284 for the 393 x 852 phone) ----
   sky-only: a drawn frame with more than SKY_ONLY of its area sky; seconds of it in the opening: low > 0.3 s, med > 1 s */
const SKY_ONLY = 0.8, SKY_SECS = [0.3, 1.0];
// bare land past the edge of the course: pixels whose ground lies outside the surveyed square and that are smooth (luminance
// gradient under SMOOTH per analysis pixel) and not water. share of the frame: low 0.12, med 0.25, high 0.4 (the round 19
// Augusta flyover picture is ~0.35)
const SMOOTH = 5, BARE = [0.12, 0.25, 0.4];
// colour oddities (HSV): pink / magenta: hue 285-345 deg, saturation >= 0.35, value >= 0.45. Pure primaries: saturation >= 0.85
// and value >= 0.6 within 12 deg of red, green, blue, yellow, cyan. A blob is >= BLOB_MIN analysis pixels (~27 CSS px^2 each).
// Flags and poles, patrons and the ball are excused by the ray pick. "flat" when its luminance std is under FLAT_STD (0-255).
const PINK_HUE = [285, 345], PINK_S = 0.35, PINK_V = 0.45, PRIM_S = 0.85, PRIM_V = 0.6, PRIM_TOL = 12, BLOB_MIN = 4, FLAT_STD = 6;
// big flat single-colour blobs: connected smooth pixels within FLATBLOB_TOL RGB of their seed, at least FLATBLOB of the frame
const FLATBLOB = [0.06, 0.15], FLATBLOB_TOL = 10;
// pale spikes on the skyline: narrow (<= 3 analysis px) pale low-saturation columns standing out of the skyline by >= 3 px
const SPIKE_L = 150, SPIKE_S = 0.16, SPIKES = [6, 15];
// sky colour below the horizon (looking down at least 2 deg, sky coloured, not water): share of the frame: low 0.002, med 0.01
const BELOW = [0.002, 0.01];
// z-fighting: share of the frame that changes when only the near plane moves (x4): low 0.0015, med 0.006 (0.15% ~ 50 px)
const ZF = [0.0015, 0.006];
// floating / buried: an instance's base above the ground by > FLOAT_M (and 6% of its height), or more than BURY_K of its height below
const FLOAT_M = 0.6, BURY_K = 0.4;

const o = K.args('look'), rep = new K.Report('look', o);
const xi = (k) => { const i = o.extra.indexOf(k); return i >= 0 ? o.extra[i + 1] : null; };
const HOLES = xi('--holes') ? xi('--holes').split(',').map(Number) : null, EVERY = +xi('--every') || 4;
const REF = xi('--ref') || process.env.LOOK_REF || '/mnt/project-files/gstick-golf/round-20/eyes/refcache';
const NO_TRUTH = o.extra.includes('--no-truth'), NO_VIEWS = o.extra.includes('--no-views');
const TRUTH_PY = path.join(__dirname, 'look_truth.py');
fs.mkdirSync(path.join(o.out, 'courses'), { recursive: true });
fs.mkdirSync(path.join(o.out, 'truth'), { recursive: true });

/* ===================== in the page ===================== */
const PAGE = () => {
  const T = window.__tempo, G = T.G, E = T.E, cam = T.camera, R = T.renderer, gl = R.getContext(), KK = window.__lookK;
  const V = window.__look = {};
  const sim = window.__sim; sim.base = performance.now(); sim.on = true; let k = 0;
  V.tick = (n, draw) => { for (let i = 0; i < n; i++) { k++; sim.t = sim.base + k * 1000 / 60; T.tick(1 / 60, !!draw && i === n - 1); } };
  const root = () => { let s = T.world.group; while (s.parent) s = s.parent; return s; };
  V.root = root;
  const matName = (o) => { const m = Array.isArray(o.material) ? o.material[0] : o.material; return (m && m.name) || (o.isInstancedMesh ? 'inst?' : '?'); };
  const SCN = () => T.scn();
  // hole frame <-> course map (e, n metres)
  V.toMap = (x, z) => { const F = G.hole.real.frame; return [F.oE - x * F.fN + z * F.fE, F.oN + x * F.fE + z * F.fN]; };
  V.toHole = (e, n) => { const q = { x: 0, z: 0 }; T.map2hole(G.hole, e, n, q); return [q.x, q.z]; };
  const groundAt = (x, z) => {
    const h = G.hole, B = h.bounds;
    if (x > B.minX && x < B.maxX && z > B.minZ && z < B.maxZ) return T.hFast(x, z);
    const S = SCN(); if (S && S.ready && S.ground && h.real) { const m = V.toMap(x, z); return S.ground(m[0], m[1]); }
    return T.hFast(x, z);
  };
  V.groundAt = groundAt;
  const inSurvey = (x, z) => { const S = SCN(); if (!S || !S.size || !G.hole.real) return true; const m = V.toMap(x, z); return m[0] >= 0 && m[1] >= 0 && m[0] <= S.size && m[1] <= S.size; };
  // read the drawn frame (call in the same task as the render) at 1/f of CSS resolution: { w, h, r, g, b } Float32 0-255
  V.read = (f) => {
    const W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, px = new Uint8Array(W * H * 4);
    gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px);
    const s = T.size(), w = Math.floor(s.VW / f), h = Math.floor(s.VH / f), kx = W / w, ky = H / h, r = new Float32Array(w * h), g = new Float32Array(w * h), b = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let sr = 0, sg = 0, sb = 0, n = 0;
      for (let yy = Math.floor(y * ky); yy < Math.floor((y + 1) * ky); yy++) for (let xx = Math.floor(x * kx); xx < Math.floor((x + 1) * kx); xx++) {
        const oo = ((H - 1 - yy) * W + xx) * 4; sr += px[oo]; sg += px[oo + 1]; sb += px[oo + 2]; n++;
      }
      const i = y * w + x; r[i] = sr / n; g[i] = sg / n; b[i] = sb / n;
    }
    return { w, h, r, g, b, f };
  };
  V.png = () => R.domElement.toDataURL('image/png').split(',')[1];   // same task as the render
  // thumbnails for the contact sheet
  V.sheet = null;
  V.thumb = (label, bad) => {
    const tw = 98, th = 213, c = document.createElement('canvas'); c.width = tw; c.height = th; const x = c.getContext('2d');
    x.drawImage(R.domElement, 0, 0, tw, th);
    x.fillStyle = 'rgba(0,0,0,0.55)'; x.fillRect(0, th - 15, tw, 15); x.fillStyle = bad ? '#ff6060' : '#fff'; x.font = '10px sans-serif'; x.fillText(label, 3, th - 4);
    if (bad) { x.strokeStyle = '#ff3030'; x.lineWidth = 3; x.strokeRect(1.5, 1.5, tw - 3, th - 3); }
    return c;
  };
  V.makeSheet = (thumbs, cols, title) => {
    const tw = 98, th = 213, rows = Math.ceil(thumbs.length / cols), c = document.createElement('canvas'); c.width = cols * (tw + 2) + 2; c.height = rows * (th + 2) + 22; const x = c.getContext('2d');
    x.fillStyle = '#222'; x.fillRect(0, 0, c.width, c.height); x.fillStyle = '#fff'; x.font = '12px sans-serif'; x.fillText(title, 4, 15);
    thumbs.forEach((t, i) => x.drawImage(t, 2 + (i % cols) * (tw + 2), 22 + Math.floor(i / cols) * (th + 2)));
    return c.toDataURL('image/png').split(',')[1];
  };
  // the camera now: position, view direction, right vector (its y is the roll), fov
  V.camState = () => {
    cam.updateMatrixWorld(); const e = cam.matrixWorld.elements;
    return { p: [cam.position.x, cam.position.y, cam.position.z], d: [-e[8], -e[9], -e[10]], rt: [e[0], e[1], e[2]], fov: cam.fov, mode: G.mode, gh: groundAt(cam.position.x, cam.position.z), ins: inSurvey(cam.position.x, cam.position.z) };
  };
  // ray from the camera through a CSS pixel; march to the drawn ground. { x, z, t, out (past the survey), surf } or null
  const _v = new THREE.Vector3();
  V.ray = (sx, sy) => { const s = T.size(); _v.set((sx / s.VW) * 2 - 1, -(sy / s.VH) * 2 + 1, 0.5).unproject(cam); const o = cam.position; const d = _v.sub(o).normalize(); return [o.x, o.y, o.z, d.x, d.y, d.z]; };
  V.march = (sx, sy, maxT) => {
    const [ox, oy, oz, dx, dy, dz] = V.ray(sx, sy); let t = 0.5, prev = 0;
    for (let i = 0; i < 1500 && t < (maxT || 4000); i++) {
      const x = ox + dx * t, y = oy + dy * t, z = oz + dz * t;
      if (y <= groundAt(x, z)) {
        let a = prev, b = t; for (let j = 0; j < 6; j++) { const m = (a + b) / 2; if (oy + dy * m <= groundAt(ox + dx * m, oz + dz * m)) b = m; else a = m; }
        const xx = ox + dx * b, zz = oz + dz * b, h = G.hole, B = h.bounds, inB = xx > B.minX && xx < B.maxX && zz > B.minZ && zz < B.maxZ;
        return { x: xx, z: zz, t: b, out: !inSurvey(xx, zz), inB, water: inB ? h.surface(xx, zz) === E.S.WATER : false, dy };
      }
      prev = t; t += Math.max(0.3, t * 0.012);
    }
    return { miss: true, dy };
  };
  // ray pick: the first visible object under a CSS pixel (material name, distance, instanced?)
  const rc = new THREE.Raycaster();
  V.pick = (sx, sy) => {
    const s = T.size(); rc.setFromCamera({ x: (sx / s.VW) * 2 - 1, y: -(sy / s.VH) * 2 + 1 }, cam);
    const hits = [];
    const walk = (o) => { if (!o.visible) return; if ((o.isMesh || o.isInstancedMesh) && o.layers.mask) { try { const before = hits.length; o.raycast(rc, hits); for (let i = before; i < hits.length; i++) hits[i].mat = matName(o); } catch (e) { } } for (const c of o.children) walk(c); };
    walk(root());
    hits.sort((a, b) => a.distance - b.distance);
    return hits.slice(0, 3).map((h) => ({ mat: h.mat, d: Math.round(h.distance * 10) / 10, inst: h.instanceId != null }));
  };
  const rgb2hsv = (r, g, b) => { r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; let h = 0; if (d > 1e-6) { if (mx === r) h = ((g - b) / d) % 6; else if (mx === g) h = (b - r) / d + 2; else h = (r - g) / d + 4; h *= 60; if (h < 0) h += 360; } return [h, mx > 0 ? d / mx : 0, mx]; };
  const skyLike = (r, g, b) => (b > r + 6 && b >= g - 4) || (Math.min(r, g, b) > 212 && Math.max(r, g, b) - Math.min(r, g, b) < 34);
  const lum = (I, i) => 0.299 * I.r[i] + 0.587 * I.g[i] + 0.114 * I.b[i];
  // connected components of a mask (4-neighbour): [{ n, x0, y0, x1, y1, cx, cy, idx: [...] }]
  const comps = (w, h, M, min) => {
    const lab = new Int32Array(w * h), out = []; let nl = 0; const st = [];
    for (let i = 0; i < w * h; i++) {
      if (!M[i] || lab[i]) continue; nl++; lab[i] = nl; st.push(i); const c = { n: 0, x0: 1e9, y0: 1e9, x1: -1, y1: -1, sx: 0, sy: 0, idx: [] };
      while (st.length) { const j = st.pop(), x = j % w, y = (j / w) | 0; c.n++; c.idx.push(j); c.sx += x; c.sy += y; if (x < c.x0) c.x0 = x; if (x > c.x1) c.x1 = x; if (y < c.y0) c.y0 = y; if (y > c.y1) c.y1 = y;
        for (const q of [j - 1, j + 1, j - w, j + w]) { if (q < 0 || q >= w * h) continue; if ((q === j - 1 && x === 0) || (q === j + 1 && x === w - 1)) continue; if (M[q] && !lab[q] && (M[q] === M[j] || M[q] === 1)) { lab[q] = nl; st.push(q); } } }
      if (c.n >= min) { c.cx = c.sx / c.n; c.cy = c.sy / c.n; out.push(c); }
    }
    return out;
  };
  /* one picture: I from V.read (the frame just drawn, camera as drawn). opts: { rays: grid step (analysis px), pick: true } */
  V.analyse = (I, opts) => {
    opts = opts || {}; const w = I.w, h = I.h, f = I.f, N = w * h, out = {};
    const sky = new Uint8Array(N), L = new Float32Array(N), hsv = new Float32Array(N * 3);
    let nsky = 0;
    for (let i = 0; i < N; i++) { const r = I.r[i], g = I.g[i], b = I.b[i]; L[i] = 0.299 * r + 0.587 * g + 0.114 * b; const q = rgb2hsv(r, g, b); hsv[i * 3] = q[0]; hsv[i * 3 + 1] = q[1]; hsv[i * 3 + 2] = q[2]; }
    // skyline per column: the sky runs from the top down; first non-sky pixel
    const skyl = new Int32Array(w);
    for (let x = 0; x < w; x++) { let y = 0; while (y < h && skyLike(I.r[y * w + x], I.g[y * w + x], I.b[y * w + x])) { sky[y * w + x] = 1; y++; } skyl[x] = y; }
    for (let i = 0; i < N; i++) nsky += sky[i];
    out.sky = nsky / N;
    // gradient magnitude
    const grad = new Float32Array(N);
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; grad[i] = Math.abs(L[i + 1] - L[i - 1]) / 2 + Math.abs(L[i + w] - L[i - w]) / 2; }
    // rays on a grid: ground beyond the survey, water, below-horizon directions
    const st = opts.rays || 6, gw = Math.ceil(w / st), gh_ = Math.ceil(h / st), RG = new Array(gw * gh_);
    let nOut = 0, nGround = 0;
    for (let gy = 0; gy < gh_; gy++) for (let gx = 0; gx < gw; gx++) {
      const x = Math.min(w - 1, gx * st + (st >> 1)), y = Math.min(h - 1, gy * st + (st >> 1)), i = y * w + x;
      if (y < skyl[x]) { RG[gy * gw + gx] = null; continue; }
      const m = V.march((x + 0.5) * f, (y + 0.5) * f, 6000); RG[gy * gw + gx] = m;
      if (!m.miss) { nGround++; if (m.out) nOut++; }
    }
    const rayAt = (x, y) => RG[Math.min(gh_ - 1, Math.floor(y / st)) * gw + Math.min(gw - 1, Math.floor(x / st))];
    out.beyond = nGround ? nOut / nGround : 0;
    // bare land: smooth ground that is either past the surveyed square (any colour but sea blue), or tan / brown / olive and
    // outside the hole's own bounds (the course-wide ground between holes and round the clubhouse: the round 19 brown field)
    let bare = 0, bareTan = 0, below = 0; const tanS = [0, 0, 0]; const bareM = new Uint8Array(N), belowM = new Uint8Array(N); let bs = [0, 0, 0], bx = 0, by = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x, m = rayAt(x, y);
      if (sky[i] || !m || m.miss || m.water || grad[i] >= KK.SMOOTH || I.b[i] > I.g[i] + 5) continue;
      const tan = I.r[i] >= I.g[i] * 0.92 && I.r[i] > I.b[i] + 25 && hsv[i * 3 + 1] > 0.2;
      if (m.out || (tan && !m.inB)) { if (tan && !m.inB) { out.nTan = (out.nTan || 0) + 1; tanS[0] += I.r[i]; tanS[1] += I.g[i]; tanS[2] += I.b[i]; } bare++; bareM[i] = 1; bs[0] += I.r[i]; bs[1] += I.g[i]; bs[2] += I.b[i]; bx += x; by += y; if (tan) bareTan++; }
    }
    if (bare) { const m = rayAt(bx / bare, by / bare); if (m && !m.miss) out.bareAt = V.toMap(m.x, m.z).map(Math.round); }
    // sky colour below the horizon: a sky-coloured pixel (anywhere, not only the top run) whose ray points down >= 2 deg, not water
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x; if (!skyLike(I.r[i], I.g[i], I.b[i])) continue;
      const rr = V.ray((x + 0.5) * f, (y + 0.5) * f); if (rr[4] > -0.035) continue;
      const m = rayAt(x, y); if (m && !m.miss && m.water) continue;
      if (m && !m.miss && m.t > 1400) continue;   // far ground fogged to the sky colour is not a hole
      below++; belowM[i] = 1;
    }
        if (below) {
      // a sky-coloured patch looking down is a hole only when nothing but the sky is under it (roofs and water are blue-grey too)
      const C = comps(w, h, belowM, 3).sort((a, b) => b.n - a.n).slice(0, 4); out.belowBlobs = []; let real = 0;
      for (const c of C) { const pk = V.pick(c.cx * f, c.cy * f), top = pk[0] ? pk[0].mat : 'nothing'; const hole = !pk.length || /^(skyMat|matCloud)$/.test(top); if (hole) real += c.n; out.belowBlobs.push({ n: c.n, at: [Math.round(c.cx * f), Math.round(c.cy * f)], under: top, hole }); }
      out.belowRaw = below / N; below = real;
    }
    out.bare = bare / N; out.brown = (out.nTan || 0) / N; out.brownRGB = out.nTan ? tanS.map((v) => Math.round(v / out.nTan)) : null; out.bareTan = bare ? bareTan / bare : 0; out.bareRGB = bare ? bs.map((v) => Math.round(v / bare)) : null; out.below = below / N;
    // colour oddities
    const CM = new Uint8Array(N); const primHue = [0, 60, 120, 180, 240];
    for (let i = 0; i < N; i++) {
      const H = hsv[i * 3], S = hsv[i * 3 + 1], Vv = hsv[i * 3 + 2];
      if (H >= KK.PINK_HUE[0] && H <= KK.PINK_HUE[1] && S >= KK.PINK_S && Vv >= KK.PINK_V) CM[i] = 2;
      else if (S >= KK.PRIM_S && Vv >= KK.PRIM_V && primHue.some((p) => Math.min(Math.abs(H - p), 360 - Math.abs(H - p)) <= KK.PRIM_TOL)) CM[i] = 3;
    }
    const blobs = [];
    for (const kind of [2, 3]) {
      const M = new Uint8Array(N); for (let i = 0; i < N; i++) if (CM[i] === kind) M[i] = 1;
      for (const c of comps(w, h, M, KK.BLOB_MIN)) {
        let sr = 0, sg = 0, sb = 0, sl = 0, sl2 = 0; for (const j of c.idx) { sr += I.r[j]; sg += I.g[j]; sb += I.b[j]; sl += L[j]; sl2 += L[j] * L[j]; }
        const n = c.n, mean = [sr / n, sg / n, sb / n].map(Math.round), std = Math.sqrt(Math.max(0, sl2 / n - (sl / n) ** 2));
        const q = rgb2hsv(mean[0], mean[1], mean[2]);
        blobs.push({ kind: kind === 2 ? 'pink' : 'primary', n, share: n / N, at: [Math.round(c.cx * f), Math.round(c.cy * f)], box: [c.x0, c.y0, c.x1, c.y1].map((v) => Math.round(v * f)), rgb: mean, hue: Math.round(q[0]), std: Math.round(std * 10) / 10 });
      }
    }
    blobs.sort((a, b) => b.n - a.n);
    // pick what each of the biggest few blobs is
    if (opts.pick !== false) for (const b of blobs.slice(0, 6)) { if (opts.lite && !(b.kind === 'pink' || b.n >= 22)) continue; b.what = V.pick(b.at[0], b.at[1]); }
    out.blobs = blobs.slice(0, 12); out.pinkShare = blobs.filter((b) => b.kind === 'pink').reduce((s, b) => s + b.share, 0);
    // big flat single-colour regions (not sky): flood fill smooth pixels within FLATBLOB_TOL of the seed colour
    {
      const seen = new Uint8Array(N), flat = []; const st2 = [];
      for (let i0 = 0; i0 < N; i0 += 7) {
        if (seen[i0] || sky[i0] || grad[i0] >= 2.5) continue;
        const r0 = I.r[i0], g0 = I.g[i0], b0 = I.b[i0]; let n = 0, x0 = 1e9, x1 = -1, y0 = 1e9, y1 = -1, sx = 0, sy = 0; st2.push(i0); seen[i0] = 1;
        while (st2.length) { const j = st2.pop(), x = j % w, y = (j / w) | 0; n++; sx += x; sy += y; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
          for (const q of [j - 1, j + 1, j - w, j + w]) { if (q < 0 || q >= N || seen[q] || sky[q]) continue; if ((q === j - 1 && x === 0) || (q === j + 1 && x === w - 1)) continue;
            if (grad[q] < 2.5 && Math.abs(I.r[q] - r0) + Math.abs(I.g[q] - g0) + Math.abs(I.b[q] - b0) < KK.FLATBLOB_TOL * 1.7) { seen[q] = 1; st2.push(q); } } }
        if (n / N >= KK.FLATBLOB[0] * 0.5) { const cx = sx / n, cy = sy / n, m = rayAt(cx, cy); if (m && !m.miss && m.inB && !m.out) continue; flat.push({ share: n / N, rgb: [r0, g0, b0].map(Math.round), at: [Math.round(cx * f), Math.round(cy * f)], box: [x0, y0, x1, y1].map((v) => Math.round(v * f)), out: m && !m.miss ? m.out : null, water: m && !m.miss ? m.water : null, dist: m && !m.miss ? Math.round(m.t) : null }); }
      }
      flat.sort((a, b) => b.share - a.share); out.flat = flat.slice(0, 4);
      if (opts.pick !== false) for (const b of out.flat.slice(0, 2)) { if (opts.lite && b.share < KK.FLATBLOB[0]) continue; b.what = V.pick(b.at[0], b.at[1]); }
    }
    // pale spikes on the skyline: in the 30 rows under the skyline, columns that are pale, grey and stand out of their
    // neighbours (narrow vertical runs >= 3 px, with sky-coloured or much darker pixels 2-3 px either side)
    {
      let spikes = 0; const at = [];
      const med = skyl.slice().sort((a, b) => a - b)[w >> 1];
      for (let x = 3; x < w - 3; x++) {
        let run = 0;
        for (let y = Math.max(1, skyl[x] - 25); y < Math.min(h - 1, med + 6); y++) {
          const i = y * w + x, S = hsv[i * 3 + 1];
          const pale = L[i] >= KK.SPIKE_L && S <= KK.SPIKE_S && !skyLike(I.r[i], I.g[i], I.b[i]);
          const l2 = i - 3, r2 = i + 3, stand = Math.abs(L[l2] - L[i]) > 8 && Math.abs(L[r2] - L[i]) > 8;
          if (pale && stand) { run++; if (run === 3) { spikes++; if (at.length < 5) at.push([Math.round(x * f), Math.round(y * f)]); } } else run = 0;
        }
      }
      out.spikes = spikes; out.spikeAt = at;
      if (opts.pick !== false && at.length && (!opts.lite || spikes >= 6)) out.spikeWhat = V.pick(at[0][0], at[0][1]);
    }
    out.skyline = { med: skyl.slice().sort((a, b) => a - b)[w >> 1] * f };
    return out;
  };
  // the camera inside a tree crown (instanced layers' bounding spheres) or under the ground
  V.clip = () => {
    const p = cam.position; let worst = null;
    for (const e of T.CULL.list) {
      if (!e.c) continue; const nm = matName(e.m); if (!/Leaf|Pine|Shrub|Palm|Inst/.test(nm)) continue;   // crowns (a trunk's sphere is mostly air)
      for (let i = 0; i < e.n; i++) { const dx = p.x - e.c[i * 3], dy = p.y - e.c[i * 3 + 1], dz = p.z - e.c[i * 3 + 2], d = Math.hypot(dx, dy, dz), q = d / Math.max(0.5, e.r[i] - e.swPad - e.pad); if (q < 0.6 && (!worst || q < worst.q)) worst = { q: Math.round(q * 100) / 100, mat: nm, d: Math.round(d * 10) / 10 }; }
    }
    return { tree: worst, under: p.y < groundAt(p.x, p.z) + 0.2 };
  };
  // two renders of the same view, the near plane x4 in the second: the share of the frame that changes is z-fighting
  const rawRender = () => { cam.updateMatrixWorld(); if (T.cullFrame) T.cullFrame(); R.render(root(), cam); };
  // (the game's screen-space overlays, the slope grid, the target ring, the aim beam, are hidden: their widths follow the projection)
  const UI = /^(matGrid|matRing|matBeam|matTrace|matLie|matBall|matShadow)$/;
  V.zfight = () => {
    const off = []; root().traverse((o) => { if ((o.isMesh || o.isInstancedMesh) && o.visible && UI.test(matName(o))) { o.visible = false; off.push(o); } });
    rawRender(); const A = V.read(3);
    const n0 = cam.near; cam.near = n0 * 4; cam.updateProjectionMatrix(); rawRender(); const B = V.read(3); cam.near = n0; cam.updateProjectionMatrix();
    for (const o of off) o.visible = true; rawRender();
    const N = A.w * A.h, M = new Uint8Array(N); let n = 0;
    for (let i = 0; i < N; i++) if (Math.abs(A.r[i] - B.r[i]) + Math.abs(A.g[i] - B.g[i]) + Math.abs(A.b[i] - B.b[i]) > 45) { M[i] = 1; n++; }
    const C = comps(A.w, A.h, M, 3).sort((a, b) => b.n - a.n).slice(0, 3);
    return { share: n / N, blobs: C.map((c) => ({ n: c.n, at: [Math.round(c.cx * 3), Math.round(c.cy * 3)], what: V.pick(c.cx * 3, c.cy * 3) })) };
  };
  // a still from the current camera: drawn raw (camera as set), analysed, saved
  V.still = (opts) => {
    rawRender(); const png = V.png(); const I = V.read(3); const a = V.analyse(I, opts); a.cam = V.camState(); a.clip = V.clip(); a.zf = V.zfight(); return { png, a };
  };
  // floating / buried instances: every instanced layer's base against the ground under it (from the unculled matrices)
  V.floaters = () => {
    const out = [], M4 = new THREE.Matrix4(), p = new THREE.Vector3(), s = new THREE.Vector3(), q = new THREE.Quaternion();
    const h = G.hole, B = h.bounds;
    for (const e of T.CULL.list) {
      const nm = matName(e.m); if (/Patron|Rope|matLeaf|matPine/.test(nm)) continue;   // crowns sit on trunks (matWood), not on the ground
      const g = e.m.geometry; if (!g.boundingBox) g.computeBoundingBox(); const bb = g.boundingBox; e.m.updateWorldMatrix(true, false);
      let nf = 0, nb = 0, n = 0; const ex = [];
      for (let i = 0; i < e.n; i++) {
        M4.fromArray(e.src, i * 16).premultiply(e.m.matrixWorld); M4.decompose(p, q, s);
        const base = p.y + bb.min.y * s.y, top = p.y + bb.max.y * s.y, ht = Math.max(0.3, top - base); if (!inSurvey(p.x, p.z)) continue;
        const gy = groundAt(p.x, p.z); n++;
        const gap = base - gy;
        if (gap > KK.FLOAT_M && gap > 0.06 * ht) { nf++; if (ex.length < 4) ex.push({ kind: 'floating', gap: Math.round(gap * 10) / 10, ht: Math.round(ht), at: V.toMap(p.x, p.z).map(Math.round), hole: [Math.round(p.x), Math.round(p.z)] }); }
        else if (-gap > KK.BURY_K * ht) { nb++; if (ex.length < 4) ex.push({ kind: 'buried', gap: Math.round(gap * 10) / 10, ht: Math.round(ht), at: V.toMap(p.x, p.z).map(Math.round), hole: [Math.round(p.x), Math.round(p.z)] }); }
      }
      if (nf || nb) out.push({ mat: nm, n, floating: nf, buried: nb, ex });
    }
    return out;
  };
  /* ---- orthographic top-down renders for the truth comparison: course map square [e0, e1] x [n0, n1], north up, px square ---- */
  const TREE = /^(matLeaf|matPine|matShrub|matPalm|matWood|matInst|matFarTree|matBackTree|inst\?)$/, BLD = /^(matStruct|matEstate_bld)$/;
  const HIDE_ALWAYS = /^(skyMat|matCloud|matTrace|matBeam|matRing|matBall|matShadow|matLie|matGrid|matPatronFar|matPatronNear|matRope|matMark|matScuff|matDivot|matDivotV|matCrater|matNet)$/;
  V.ortho = (e0, n0, e1, n1, px) => {
    const S = root(), saved = [], keep = (o, v) => { saved.push([o, o.visible]); o.visible = v; };
    const fog = S.fog, bg = S.background, cc = R.getClearColor(new THREE.Color()).getHex(), ca = R.getClearAlpha();
    // every instance drawn (undo the culling's packing)
    for (const e of T.CULL.list) { const D = e.m.instanceMatrix.array; for (let i = 0; i < e.n * 16; i++) D[i] = e.src[i]; e.m.instanceMatrix.updateRange.offset = 0; e.m.instanceMatrix.updateRange.count = -1; e.m.instanceMatrix.needsUpdate = true;
      if (e.col) { const DC = e.m.instanceColor.array; for (let i = 0; i < e.n * 3; i++) DC[i] = e.col[i]; e.m.instanceColor.updateRange.offset = 0; e.m.instanceColor.updateRange.count = -1; e.m.instanceColor.needsUpdate = true; }
      e.m.count = e.n; e.m.layers.mask = 1; e.vis.fill(2); }
    const ce = (e0 + e1) / 2, cn = (n0 + n1) / 2, c = V.toHole(ce, cn), nrt = V.toHole(ce, cn + 1), hw = (e1 - e0) / 2;
    const oc = new THREE.OrthographicCamera(-hw, hw, hw, -hw, 1, 8000);
    oc.position.set(c[0], 4000, c[1]); oc.up.set(nrt[0] - c[0], 0, nrt[1] - c[1]).normalize(); oc.lookAt(c[0], 0, c[1]); oc.updateMatrixWorld(); oc.updateProjectionMatrix();
    const rt = new THREE.WebGLRenderTarget(px, px), buf = new Uint8Array(px * px * 4), out = {};
    const all = []; S.traverse((o) => { if (o.isMesh || o.isInstancedMesh || o.isPoints || o.isLine || o.isSprite) all.push(o); });
    const pass = (name, show, white) => {
      for (const o of all) { const nm = matName(o); keep(o, show(nm, o)); }
      S.fog = null; S.background = null; R.setClearColor(0x000000, 1);
      const ov = S.overrideMaterial; if (white) S.overrideMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide });
      R.setRenderTarget(rt); R.clear(); R.render(S, oc); R.readRenderTargetPixels(rt, 0, 0, px, px, buf); R.setRenderTarget(null);
      S.overrideMaterial = ov;
      for (let i = saved.length - 1; i >= 0; i--) saved[i][0].visible = saved[i][1]; saved.length = 0;
      const c2 = document.createElement('canvas'); c2.width = px; c2.height = px; const x = c2.getContext('2d'), id = x.createImageData(px, px);
      for (let y = 0; y < px; y++) for (let xx = 0; xx < px; xx++) { const s = ((px - 1 - y) * px + xx) * 4, d = (y * px + xx) * 4; id.data[d] = buf[s]; id.data[d + 1] = buf[s + 1]; id.data[d + 2] = buf[s + 2]; id.data[d + 3] = 255; }
      x.putImageData(id, 0, 0); out[name] = c2.toDataURL('image/png').split(',')[1];
    };
    const vis0 = new Map(all.map((o) => [o, o.visible]));
    pass('full', (nm, o) => vis0.get(o) && !HIDE_ALWAYS.test(nm));
    pass('trees', (nm, o) => vis0.get(o) && TREE.test(nm), true);
    pass('bld', (nm, o) => vis0.get(o) && BLD.test(nm), true);
    pass('ground', (nm, o) => vis0.get(o) && !HIDE_ALWAYS.test(nm) && !TREE.test(nm) && !BLD.test(nm));
    S.fog = fog; S.background = bg; R.setClearColor(cc, ca); rt.dispose();
    T.CULL.moved = true;
    out.mats = [...new Set(all.map(matName))];
    return out;
  };
};

/* ===================== Node side ===================== */
const deg = (r) => r * 180 / Math.PI;
const wrap = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
function writePng(file, b64) { fs.writeFileSync(file, Buffer.from(b64, 'base64')); return file; }

// camera metrics over the opening's per-frame records (60 fps)
function cameraMetrics(F) {
  const dt = 1 / 60, W = 15, n = F.length, m = { frames: n, secs: K.r2(n * dt) };
  const yaw = [], pitch = [], roll = [];
  for (const f of F) { const [dx, dy, dz] = f.d; yaw.push(Math.atan2(dx, dz)); pitch.push(Math.asin(Math.max(-1, Math.min(1, dy)))); roll.push(Math.asin(Math.max(-1, Math.min(1, f.rt[1])))); }
  const uy = [yaw[0]]; for (let i = 1; i < n; i++) uy.push(uy[i - 1] + wrap(yaw[i] - yaw[i - 1]));
  const rate = (a, i) => (a[Math.min(n - 1, i + W)] - a[i]) / (Math.min(n - 1, i + W) - i || 1) / dt;
  const yr = [], pr = [], vel = [], sp = [], hs = [], vs = [], rush = [], back = [], hy = [], spin = [];
  for (let i = 0; i < n - 1; i++) {
    // the turn the viewer sees: the angle the view direction sweeps (3D); spin: the yaw turning while the view looks more than
    // 60 deg down, which rotates the whole picture about its middle; hy: the yaw rate alone (for reversals)
    { const j = Math.min(n - 1, i + W), a = F[i].d, b = F[j].d, c = a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
      const lookTurn = deg(Math.acos(Math.max(-1, Math.min(1, c)))) / ((j - i) * dt || dt);
      // a straight-down view spinning about the vertical rotates the whole picture: add that roll-like spin, weighted by how
      // far down the view looks
      yr.push(lookTurn * Math.sign(rate(uy, i) || 1)); hy.push(deg(rate(uy, i)) * Math.cos(pitch[i]));
      spin.push(Math.abs(F[i].d[1]) > 0.87 ? Math.abs(deg(rate(uy, i))) : 0); }
    pr.push(deg(rate(pitch, i)));
    const j = Math.min(n - 1, i + W), d = (j - i) * dt || dt, p0 = F[i].p, p1 = F[j].p, v = [(p1[0] - p0[0]) / d, (p1[1] - p0[1]) / d, (p1[2] - p0[2]) / d];
    vel.push(v); const h = Math.hypot(v[0], v[2]); hs.push(h); vs.push(v[1]); sp.push(Math.hypot(h, v[1]));
    const ag = Math.max(2, F[i].p[1] - F[i].gh); rush.push(h / ag);
    if (h > BACK_SPEED) { const dd = Math.hypot(F[i].d[0], F[i].d[2]) || 1; const c = (v[0] * F[i].d[0] + v[2] * F[i].d[2]) / (h * dd); back.push(deg(Math.acos(Math.max(-1, Math.min(1, c))))); } else back.push(0);
  }
  const acc = [], jerkY = [];
  for (let i = 0; i + W < vel.length; i++) { const a = vel[i], b = vel[i + W]; acc.push(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / (W * dt)); jerkY.push(Math.abs(yr[i + W] - yr[i])); }
  // one-frame jumps: a step much bigger than the steps just before it (a fast but smooth move is not a jump)
  let jm = 0, jd = 0, jAt = null; const st = [], sd = [];
  for (let i = 1; i < n; i++) { const p0 = F[i - 1].p, p1 = F[i].p; st.push(Math.hypot(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2])); const a0 = F[i - 1].d, a1 = F[i].d; sd.push(deg(Math.acos(Math.max(-1, Math.min(1, a0[0] * a1[0] + a0[1] * a1[1] + a0[2] * a1[2]))))); }
  for (let i = 5; i < st.length; i++) {
    const mp = (st[i - 1] + st[i - 2] + st[i - 3] + st[i - 4] + st[i - 5]) / 5, md = (sd[i - 1] + sd[i - 2] + sd[i - 3] + sd[i - 4] + sd[i - 5]) / 5;
    const xm = st[i] - 2.5 * mp, xd = sd[i] - 2.5 * md;
    if (xm > jm) { jm = xm; if (st[i] > JUMP_M && xm > 0) jAt = K.r2((i + 1) * dt); }
    if (xd > jd) { jd = xd; if (sd[i] > JUMP_DEG && xd > 0) jAt = K.r2((i + 1) * dt); }
  }
  // yaw reversals
  let rev = 0, lastSign = 0, lastT = -99; const revAt = [];
  for (let i = 0; i < hy.length; i++) { const r = hy[i]; if (Math.abs(r) < REV_MIN) continue; const s = Math.sign(r); if (lastSign && s !== lastSign && i * dt - lastT < REV_WINDOW) { rev++; revAt.push(K.r2(i * dt)); } lastSign = s; lastT = i * dt; }
  const peak = (a) => a.length ? a.reduce((x, y) => Math.max(x, Math.abs(y)), 0) : 0, at = (a) => { let b = 0, bi = 0; a.forEach((v, i) => { if (Math.abs(v) > b) { b = Math.abs(v); bi = i; } }); return K.r2(bi * dt); };
  const secsOver = (a, t) => K.r2(a.filter((v) => Math.abs(v) > t).length * dt);
  Object.assign(m, {
    yawRate: K.r1(peak(yr)), yawRateAt: at(yr), yawSecsOver: YAW_RATE.map((t) => secsOver(yr, t)), yawTotal: Math.round(deg(uy[n - 1] - uy[0])), yawTravel: Math.round(yr.reduce((s, v) => s + Math.abs(v) * dt, 0)),
    spin: K.r1(Math.min(9999, peak(spin))), spinAt: at(spin), spinDeg: Math.round(spin.reduce((s2, v) => s2 + v * dt, 0)),
    yawJerk: K.r1(peak(jerkY)), yawJerkAt: at(jerkY), pitchRate: K.r1(peak(pr)), pitchRateAt: at(pr), roll: K.r2(peak(roll.map(deg))),
    speedMax: K.r1(peak(sp)), speedAt: at(sp), climbMax: K.r1(Math.max(0, ...vs)), diveMax: K.r1(-Math.min(0, ...vs)), accel: K.r1(peak(acc)), accelAt: at(acc),
    rush: K.r2(peak(rush)), rushAt: at(rush), rushSecs: K.r2(rush.filter((v) => v > RUSH[0]).length * dt), reversals: rev, revAt,
    backSecs: K.r2(back.filter((v) => v > BACK_DEG).length * dt), jumpM: K.r1(jm), jumpDeg: K.r1(jd), jumpAt: jAt,
    heightMin: K.r1(Math.min(...F.map((f) => f.p[1] - f.gh))), heightMax: K.r1(Math.max(...F.map((f) => f.p[1] - f.gh))), outSecs: K.r2(F.filter((f) => !f.ins).length * dt),
  });
  m.series = { yaw: yr.filter((_, i) => i % 6 === 0).map(Math.round), speed: sp.filter((_, i) => i % 6 === 0).map(Math.round), height: F.filter((_, i) => i % 6 === 0).map((f) => Math.round(f.p[1] - f.gh)) };
  return m;
}
const sevOf = (v, T) => (T.length > 2 && v >= T[2] ? 'high' : v >= T[1] ? 'med' : v >= T[0] ? 'low' : null);

const courseFind = {};   // course key -> findings (for the one-page summaries)
function find(c, sev, id, what, extra) { const f = rep.find(sev, id, what, Object.assign({ where: c.name + (extra && extra.hole ? ' ' + extra.hole : ''), course: c.key }, extra || {})); (courseFind[c.key] = courseFind[c.key] || []).push(f); return f; }
const blobWhat = (b) => (b.what && b.what.length ? b.what[0].mat + (b.what[0].inst ? ' (instanced)' : '') + ' @' + b.what[0].d + 'm' : 'unknown');
const EXCUSED = /^(matFlag|matPole|matFerrule|matPatronFar|matPatronNear|matBall|matRing|matBeam|matTrace|matLie|matGrid|matRope)$/;
const TREEISH = /Leaf|Pine|Shrub|Palm|Inst|FarTree|BackTree/;

// findings from one analysed picture (a still, or a sampled opening frame summarised separately)
function pictureFindings(c, hn, view, a, img) {
  const ex = { hole: hn, view, img };
  // bare brown land away from the hole (the brown field), then untextured land past the survey of any colour
  const bs = sevOf(a.brown, BARE);
  if (bs) find(c, bs, 'look-bare-brown', view + ': ' + Math.round(a.brown * 100) + '% of the picture is flat untextured tan / brown ground away from the hole' + (a.bareAt ? ' (around map ' + a.bareAt.join(',') + ')' : '') + ', rgb ' + (a.brownRGB || []).join(','), Object.assign({ score: a.brown, numbers: { brown: K.r2(a.brown), bare: K.r2(a.bare), beyond: K.r2(a.beyond) } }, ex));
  else if (a.bare >= BARE[1]) find(c, 'low', 'look-bare-flat', view + ': ' + Math.round(a.bare * 100) + '% of the picture is flat untextured land past the edge of the surveyed course (rgb ' + (a.bareRGB || []).join(',') + ')', Object.assign({ score: a.bare, numbers: { bare: K.r2(a.bare), beyond: K.r2(a.beyond) } }, ex));
  // colour oddities
  for (const b of a.blobs || []) {
    const w = b.what && b.what[0]; if (w && EXCUSED.test(w.mat)) continue;
    const tree = w && TREEISH.test(w.mat), flat = b.std < FLAT_STD;
    const cssArea = b.n * 9;
    const sev = b.kind === 'pink' ? (cssArea >= 600 || (tree && flat && cssArea >= 150) ? 'med' : 'low') : (cssArea >= 1500 ? 'med' : 'low');
    if (b.kind !== 'pink' && cssArea < 200) continue;
    find(c, sev, b.kind === 'pink' ? 'look-pink' : 'look-saturated', view + ': ' + (b.kind === 'pink' ? 'hot pink / magenta' : 'pure saturated') + ' blob rgb(' + b.rgb.join(',') + ') ~' + cssArea + ' CSS px' + (flat ? ', flat (no shading)' : '') + ' at ' + b.at.join(',') + ', on ' + blobWhat(b) + (tree ? ': a flowering tree drawn as a flat-coloured blob' : ''), Object.assign({ score: cssArea, numbers: b }, ex));
  }
  // big flat blobs
  for (const fb of a.flat || []) {
    const sev = sevOf(fb.share, FLATBLOB); if (!sev || fb.water) continue;
    const w = fb.what && fb.what[0];
    find(c, sev, 'look-flat-blob', view + ': a flat single-colour area covers ' + Math.round(fb.share * 100) + '% of the picture, rgb(' + fb.rgb.join(',') + ')' + (fb.out ? ', past the surveyed course' : '') + (fb.dist ? ' ~' + fb.dist + ' m away' : '') + (w ? ', on ' + w.mat : ''), Object.assign({ score: fb.share, numbers: fb }, ex));
  }
  // spikes
  const ss = sevOf(a.spikes, SPIKES);
  if (ss) find(c, ss === 'med' ? 'med' : 'low', 'look-horizon-spikes', view + ': ' + a.spikes + ' pale grey spikes standing on the skyline' + (a.spikeWhat && a.spikeWhat[0] ? ' (' + a.spikeWhat[0].mat + ' @' + a.spikeWhat[0].d + ' m)' : ''), Object.assign({ score: a.spikes, numbers: { at: a.spikeAt } }, ex));
  // sky below the horizon
  const bl = sevOf(a.below, BELOW);
  if (bl) find(c, bl, 'look-sky-below-horizon', view + ': ' + K.r2(a.below * 100) + '% of the picture is sky colour while looking down (a hole in the ground or the edge of the world)', Object.assign({ score: a.below, numbers: { blobs: a.belowBlobs } }, ex));
  // z-fighting
  if (a.zf) { const zs = sevOf(a.zf.share, ZF); if (zs) find(c, zs, 'look-zfight', view + ': ' + K.r2(a.zf.share * 100) + '% of the picture flickers between two surfaces (z-fighting) at ' + a.zf.blobs.map((b) => b.at.join(',') + ' on ' + (b.what.map((w) => w.mat + '@' + w.d).join(' / ') || '?')).join('; '), Object.assign({ score: a.zf.share, numbers: a.zf }, ex)); }
  // clipping
  if (a.clip && (a.clip.tree || a.clip.under)) find(c, 'med', 'look-camera-clip', view + ': the camera is ' + (a.clip.under ? 'under the ground' : 'inside a tree crown (' + a.clip.tree.mat + ', ' + a.clip.tree.q + ' of its radius)'), Object.assign({ score: 1, numbers: a.clip }, ex));
}

async function opening(pg, c, hn) {
  // start the round at this hole: hole 1 plays the course flyover (a new round), later holes the hole intro
  await pg.evaluate(({ ev, hn }) => { const T = window.__tempo; T.save().seenHow = true; T.save().settings.flyover = true; T.G.manual = true; T.startRound(T.defFor('tour', ev), Array(hn - 1).fill(4)); }, { ev: c.ev, hn });
  await pg.waitForFunction(() => !window.__tempo.G.loadingCourse, null, { timeout: 180000 });
  const F = [], S = [];
  let done = false, k = 0, fly = null;
  fly = await pg.evaluate(() => { const T = window.__tempo; return { mode: T.G.mode, T: T.fly.on && T.fly.P ? T.fly.P.T : 0, pts: T.fly.on && T.fly.P ? (T.fly.P.pts ? T.fly.P.pts.length : T.fly.P.caps ? T.fly.P.caps.length : T.fly.P.N) : 0 }; });
  while (!done && k < 60 * 45) {
    const r = await pg.evaluate(({ k0, every, n }) => {
      const V = window.__look, T = window.__tempo, G = T.G, F = [], S = []; let k = k0, done = false;
      for (let i = 0; i < n; i++) {
        const draw = k % every === 0; V.tick(1, draw); k++;
        F.push(V.camState());
        if (draw) {
          const I = V.read(3), a = V.analyse(I, { rays: 7, pick: true, lite: true }); a.t = Math.round(k / 60 * 100) / 100; a.mode = G.mode; a.clip = V.clip();
          const bad = a.sky > window.__lookK.SKY_ONLY || a.brown >= window.__lookK.BARE[1] || a.pinkShare > 0.002 || a.below > 0.01 || !!(a.clip.tree || a.clip.under);
          a.bad = bad; a.idx = S.length + (window.__lookS || 0);
          (window.__lookThumbs = window.__lookThumbs || []).push(V.thumb(a.t.toFixed(1) + 's ' + G.mode.slice(0, 3), bad));
          // keep a full-size picture of the worst frames
          const sc = a.brown * 3 + a.pinkShare * 50 + (a.sky > window.__lookK.SKY_ONLY ? 1 : 0) + a.below * 20;
          if (sc > (window.__lookBest ? window.__lookBest.sc : 0.2)) window.__lookBest = { sc, png: V.png(), t: a.t, bare: a.bare, pink: a.pinkShare };
          if (a.pinkShare > 0.0015 && (!window.__lookPink || a.pinkShare > window.__lookPink.pink)) window.__lookPink = { png: V.png(), t: a.t, pink: a.pinkShare };
          S.push(a);
        }
        if (G.mode === 'aim') { done = true; break; }
      }
      window.__lookS = (window.__lookS || 0) + S.length;
      return { F, S, k, done };
    }, { k0: k, every: EVERY, n: 120 });
    F.push(...r.F); S.push(...r.S); k = r.k; done = r.done;
  }
  // the contact sheet: up to 32 thumbs, evenly spread, every flagged frame kept first
  const pics = await pg.evaluate(({ title }) => {
    const V = window.__look, th = window.__lookThumbs || [], n = th.length, want = Math.min(32, n), pick = new Set();
    for (let i = 0; i < want; i++) pick.add(Math.round(i * (n - 1) / Math.max(1, want - 1)));
    const sheet = V.makeSheet([...pick].sort((a, b) => a - b).map((i) => th[i]), 8, title);
    const out = { sheet, best: window.__lookBest || null, pink: window.__lookPink || null };
    window.__lookThumbs = []; window.__lookBest = null; window.__lookPink = null; window.__lookS = 0;
    return out;
  }, { title: c.name + ' hole ' + hn + ': ' + (hn === 1 && fly.T ? 'course flyover + ' : '') + 'hole intro, ' + (F.length / 60).toFixed(1) + ' s (red: flagged frames)' });
  return { F, S, fly, pics, reachedAim: done };
}

function openingFindings(c, hn, O, img) {
  const flyF = O.F.filter((f) => f.mode === 'flyover'), introF = O.F.filter((f) => f.mode === 'intro');
  const all = cameraMetrics(O.F), fm = flyF.length > 20 ? cameraMetrics(flyF) : null, im = introF.length > 20 ? cameraMetrics(introF) : null;
  const ex = { hole: hn, img };
  const part = (m, name) => {
    if (!m) return;
    let s;
    if ((s = sevOf(m.yawRate, YAW_RATE))) find(c, s, 'look-cam-turn', name + ': the camera turns at up to ' + m.yawRate + ' deg/s (at ' + m.yawRateAt + ' s; ' + m.yawSecsOver[0] + ' s over ' + YAW_RATE[0] + ' deg/s), ' + m.yawTravel + ' deg of turning in all', Object.assign({ score: m.yawRate }, ex));
    if ((s = sevOf(m.spin, SPIN))) find(c, s, 'look-cam-spin', name + ': the picture spins about its middle at up to ' + m.spin + ' deg/s while the camera looks straight down (at ' + m.spinAt + ' s; ' + m.spinDeg + ' deg of spin in all)', Object.assign({ score: m.spin }, ex));
    if ((s = sevOf(m.yawJerk, YAW_JERK))) find(c, s, 'look-cam-whip', name + ': the turn starts or stops hard: turn rate changes by ' + m.yawJerk + ' deg/s within 0.25 s (at ' + m.yawJerkAt + ' s)', Object.assign({ score: m.yawJerk }, ex));
    if ((s = sevOf(m.pitchRate, PITCH_RATE))) find(c, s, 'look-cam-tilt', name + ': the camera tilts up/down at ' + m.pitchRate + ' deg/s (at ' + m.pitchRateAt + ' s)', Object.assign({ score: m.pitchRate }, ex));
    if ((s = sevOf(m.roll, ROLL_DEG))) find(c, s, 'look-cam-roll', name + ': the horizon tilts by ' + m.roll + ' deg', Object.assign({ score: m.roll }, ex));
    if ((s = sevOf(m.accel, ACCEL))) find(c, s, 'look-cam-lurch', name + ': the camera speeds up / slows at ' + m.accel + ' m/s2 (at ' + m.accelAt + ' s; top speed ' + m.speedMax + ' m/s)', Object.assign({ score: m.accel }, ex));
    if ((s = sevOf(m.rush, RUSH))) find(c, s, 'look-cam-rush', name + ': the ground rushes past at ' + Math.round(deg(m.rush)) + ' deg/s (speed over height, at ' + m.rushAt + ' s, ' + m.rushSecs + ' s over ' + Math.round(deg(RUSH[0])) + ')', Object.assign({ score: m.rush }, ex));
    if ((s = sevOf(m.reversals, REVERSALS))) find(c, s, 'look-cam-reversal', name + ': the camera swings back the other way ' + m.reversals + ' time(s) (at ' + m.revAt.join(', ') + ' s)', Object.assign({ score: m.reversals }, ex));
    if (m.backSecs > 0.5) find(c, 'low', 'look-cam-backwards', name + ': the camera flies backwards (looking > ' + BACK_DEG + ' deg from where it travels) for ' + m.backSecs + ' s', Object.assign({ score: m.backSecs }, ex));
    if (m.jumpAt != null) find(c, 'med', 'look-cam-jump', name + ': a one-frame jump of ' + m.jumpM + ' m / ' + m.jumpDeg + ' deg (at ' + m.jumpAt + ' s)', Object.assign({ score: m.jumpM + m.jumpDeg }, ex));
  };
  part(fm, 'flyover'); part(im, 'hole intro');
  // the hand-over from the flyover to the intro: speed and turn rate either side of the switch (0.25 s windows)
  let hand = null;
  if (fm && im) {
    const i0 = O.F.findIndex((f) => f.mode === 'intro'), win = (a, b) => cameraMetrics(O.F.slice(Math.max(0, a), Math.min(O.F.length, b)));
    const pre = win(i0 - 20, i0), post = win(i0, i0 + 20);
    hand = { at: K.r2(i0 / 60), speedBefore: pre.speedMax, speedAfter: post.speedMax, yawBefore: pre.yawRate, yawAfter: post.yawRate, accel: win(i0 - 15, i0 + 15).accel };
    if (hand.accel >= ACCEL[0] || Math.abs(hand.yawAfter - hand.yawBefore) > YAW_JERK[0]) find(c, hand.accel >= ACCEL[1] ? 'med' : 'low', 'look-cam-handover', 'the flyover hands over to the hole intro with a lurch: ' + hand.accel + ' m/s2, turn ' + hand.yawBefore + ' -> ' + hand.yawAfter + ' deg/s (at ' + hand.at + ' s)', Object.assign({ score: hand.accel, numbers: hand }, ex));
  }
  if (fm && fm.secs > LONG_FLY) find(c, 'low', 'look-fly-long', 'the flyover takes ' + fm.secs + ' s', Object.assign({ score: fm.secs }, ex));
  if (im && im.secs > LONG_INTRO) find(c, 'low', 'look-intro-long', 'the hole intro takes ' + im.secs + ' s', Object.assign({ score: im.secs }, ex));
  if (!O.reachedAim) find(c, 'high', 'look-no-aim', 'the opening never reached the address view (45 s)', ex);
  // pictures: seconds of sky-only frames, seconds and peak of bare land beyond the course, pink, sky below the horizon, clipping
  const dtS = EVERY / 60, S = O.S;
  const skySecs = K.r2(S.filter((a) => a.sky > SKY_ONLY).length * dtS), bareSecs = K.r2(S.filter((a) => a.brown >= BARE[1]).length * dtS);
  const bareMax = S.reduce((b, a) => (a.brown > b.brown ? a : b), { brown: 0 });
  let s;
  if ((s = sevOf(skySecs, SKY_SECS))) find(c, s, 'look-sky-only', 'the camera looks at the sky alone (over ' + Math.round(SKY_ONLY * 100) + '% sky) for ' + skySecs + ' s', Object.assign({ score: skySecs }, ex));
  if ((s = sevOf(bareMax.brown, BARE))) find(c, bareSecs >= 1 && s !== 'high' ? 'med' : s, 'look-opening-brown', 'the opening shows flat untextured tan / brown ground away from the holes' + (bareMax.bareAt ? ' (around map ' + bareMax.bareAt.join(',') + ')' : '') + ': up to ' + Math.round(bareMax.brown * 100) + '% of the picture at ' + bareMax.t + ' s (' + bareMax.mode + '), rgb ' + (bareMax.brownRGB || []).join(',') + '; ' + bareSecs + ' s with over ' + Math.round(BARE[1] * 100) + '%', Object.assign({ score: bareMax.brown, numbers: { bareSecs, peakT: bareMax.t, rgb: bareMax.bareRGB, at: bareMax.bareAt } }, ex));
  const pinkF = S.filter((a) => (a.blobs || []).some((b) => b.kind === 'pink' && !(b.what && b.what[0] && EXCUSED.test(b.what[0].mat))));
  if (pinkF.length) {
    const bb = pinkF.flatMap((a) => a.blobs.filter((b) => b.kind === 'pink').map((b) => Object.assign({ t: a.t }, b))).sort((a, b) => b.n - a.n)[0];
    find(c, (bb.n * 9 >= 600 || (bb.what && bb.what[0] && TREEISH.test(bb.what[0].mat))) ? 'med' : 'low', 'look-opening-pink', 'hot pink / magenta blobs in ' + pinkF.length + ' opening frames; biggest ~' + bb.n * 9 + ' CSS px rgb(' + bb.rgb.join(',') + ') at ' + bb.t + ' s on ' + blobWhat(bb) + (bb.std < FLAT_STD ? ', flat-coloured' : ''), Object.assign({ score: bb.n, numbers: bb }, ex));
  }
  // pink on trees and on the ground, apart: flowering trees drawn as pink blobs vs flat pink paint on the ground
  const pinkOn = (re) => S.flatMap((a) => (a.blobs || []).filter((b) => b.kind === 'pink' && b.what && b.what[0] && re.test(b.what[0].mat)).map((b) => Object.assign({ t: a.t }, b)));
  const pt = pinkOn(TREEISH), pg = pinkOn(/^(matTerrain|matEstate|matGreen|matRoad)$/);
  if (pt.length) { const b = pt.sort((x, y) => y.n - x.n)[0]; find(c, 'low', 'look-pink-trees', 'flowering trees drawn as hot pink crowns in ' + new Set(pt.map((x) => x.t)).size + ' opening frames; biggest ~' + b.n * 9 + ' CSS px rgb(' + b.rgb.join(',') + ') at ' + b.t + ' s' + (b.std < FLAT_STD ? ', flat-coloured' : ', shaded'), Object.assign({ score: b.n, numbers: b }, ex)); }
  if (pg.length) { const b = pg.sort((x, y) => y.n - x.n)[0]; find(c, 'med', 'look-pink-ground', 'hot pink shapes painted flat on the ground (flower beds?) in ' + new Set(pg.map((x) => x.t)).size + ' opening frames; biggest ~' + b.n * 9 + ' CSS px rgb(' + b.rgb.join(',') + ') at ' + b.t + ' s on ' + b.what[0].mat + ' ' + b.what[0].d + ' m away', Object.assign({ score: b.n, numbers: b }, ex)); }
  const belowMax = S.reduce((b, a) => (a.below > b.below ? a : b), { below: 0 });
  if ((s = sevOf(belowMax.below, BELOW))) find(c, s, 'look-opening-sky-below', 'sky colour below the horizon in the opening: ' + K.r2(belowMax.below * 100) + '% of the picture at ' + belowMax.t + ' s', Object.assign({ score: belowMax.below }, ex));
  const clipF = S.filter((a) => a.clip && (a.clip.tree || a.clip.under));
  if (clipF.length) find(c, 'med', 'look-opening-clip', 'the opening camera passes inside a tree crown or under the ground in ' + clipF.length + ' sampled frames (first at ' + clipF[0].t + ' s: ' + (clipF[0].clip.under ? 'under ground' : clipF[0].clip.tree.mat) + ')', Object.assign({ score: clipF.length }, ex));
  const spk = S.reduce((b, a) => Math.max(b, a.spikes || 0), 0);
  if ((s = sevOf(spk, SPIKES))) find(c, s, 'look-opening-spikes', 'up to ' + spk + ' pale grey spikes on the skyline in the opening', Object.assign({ score: spk }, ex));
  const flatMax = S.flatMap((a) => (a.flat || []).filter((f) => !f.water).map((f) => Object.assign({ t: a.t }, f))).sort((a, b) => b.share - a.share)[0];
  if (flatMax && (s = sevOf(flatMax.share, FLATBLOB))) find(c, s, 'look-opening-flat', 'a flat single-colour area covers ' + Math.round(flatMax.share * 100) + '% of the picture at ' + flatMax.t + ' s, rgb(' + flatMax.rgb.join(',') + ')' + (flatMax.out ? ', past the surveyed course' : '') + (flatMax.what && flatMax.what[0] ? ', on ' + flatMax.what[0].mat : ''), Object.assign({ score: flatMax.share, numbers: flatMax }, ex));
  return { all: strip(all), fly: fm && strip(fm), intro: im && strip(im), hand, skySecs, bareSecs, bareMax: K.r2(bareMax.brown || 0), pinkFrames: pinkF.length, flyPlan: O.fly };
}
const strip = (m) => { const x = Object.assign({}, m); delete x.series; return x; };

// the stills: tee, landing (look), approach, green, overhead
async function stills(pg, c, hn) {
  const res = {};
  const save = (name, r) => { const f = writePng(rep.img(c.key + '_h' + hn + '_' + name + '.png'), r.png); res[name] = { img: f, a: r.a }; pictureFindings(c, hn, name, r.a, f); };
  // tee (address) as the game sets it
  save('tee', await pg.evaluate(() => { const V = window.__look; V.tick(30); return V.still(); }));
  // landing: look mode, flown in
  save('landing', await pg.evaluate(() => { const V = window.__look, T = window.__tempo; T.toggleLook(); let n = 0; while (n++ < 240 && !(T.look() && T.look().phase === 'on')) V.tick(1); V.tick(5); const r = V.still(); T.toggleLook(); n = 0; while (n++ < 240 && T.look()) V.tick(1); return r; }));
  // approach: ~130 m from the pin along the line of play, the game's own club and aim
  const ap = await pg.evaluate(() => {
    const V = window.__look, T = window.__tempo, G = T.G, h = G.hole, E = T.E;
    const pts = h.pts, L = pts[pts.length - 1].s, want = Math.max(20, L - Math.min(130, L * 0.55));
    let i = 0; while (i < pts.length - 1 && pts[i + 1].s < want) i++;
    const a = pts[i], b = pts[Math.min(pts.length - 1, i + 1)], u = b.s > a.s ? (want - a.s) / (b.s - a.s) : 0, x = a.x + (b.x - a.x) * u, z = a.z + (b.z - a.z) * u;
    G.ball.place(h, x, z); G.ball.state = 'rest'; G.lie = h.surface(x, z); G.mode = 'aim'; G.swing = null; G.press = null; G.shot = null; G.camYaw = null; G.camLock = false; G.look = null;
    G.aim = Math.atan2(h.pin.x - x, h.pin.z - z);
    const d = Math.hypot(h.pin.x - x, h.pin.z - z); let best = 0, bd = 1e9; E.CLUBS.forEach((c, k) => { if (c.id === 'PT') return; const e = Math.abs((c.carry || 0) - d * 1.0936); if (e < bd) { bd = e; best = k; } });
    G.club = best; T.setupClub(best); V.tick(1); T.snap(); V.tick(40); T.snap(); V.tick(2);
    return V.still();
  });
  save('approach', ap);
  // green: putt address 8 m short of the pin
  save('green', await pg.evaluate(() => {
    const V = window.__look, T = window.__tempo, G = T.G, h = G.hole, E = T.E, pin = h.pin, gx = h.green.x, gz = h.green.z;
    let dx = gx - pin.x, dz = gz - pin.z; const l = Math.hypot(dx, dz); if (l < 1) { dx = -Math.sin(G.aim); dz = -Math.cos(G.aim); } else { dx /= l; dz /= l; }
    // from the pin back toward the tee if the green's middle is the pin
    // 8 m short of the pin toward the tee (then 5, 3 m), on the green
    const pl = Math.hypot(pin.x, pin.z) || 1; let x = pin.x, z = pin.z;
    for (const r of [8, 5, 3]) { x = pin.x - pin.x / pl * r; z = pin.z - pin.z / pl * r; if (h.surface(x, z) === E.S.GREEN) break; }
    if (h.surface(x, z) !== E.S.GREEN) { x = pin.x + dx * 4; z = pin.z + dz * 4; }
    G.ball.place(h, x, z); G.ball.state = 'rest'; G.lie = h.surface(x, z); G.mode = 'aim'; G.camYaw = null; G.camLock = false; G.look = null;
    G.aim = Math.atan2(pin.x - x, pin.z - z); const pt = E.CLUBS.findIndex((c) => c.id === 'PT'); G.club = pt; T.setupClub(pt); V.tick(1); T.snap(); V.tick(40); T.snap(); V.tick(2);
    return V.still();
  }));
  // overhead: high above the hole's middle, the hole along the screen's long side, ~400 m round it; fog pushed back for it
  save('overhead', await pg.evaluate(() => {
    const V = window.__look, T = window.__tempo, G = T.G, h = G.hole, cam = T.camera, S = V.root();
    const pts = h.pts, a = pts[0], b = pts[pts.length - 1], cx = (a.x + b.x) / 2, cz = (a.z + b.z) / 2, len = Math.hypot(b.x - a.x, b.z - a.z);
    const dir = [(b.x - a.x) / (len || 1), (b.z - a.z) / (len || 1)], s = T.size(), vf = cam.fov * Math.PI / 180, hf = 2 * Math.atan(Math.tan(vf / 2) * s.VW / s.VH);
    const H = Math.max((len + 800) / 2 / Math.tan(vf / 2), (400 + 60) / Math.tan(hf / 2)) * 0.98;
    const gy = V.groundAt(cx, cz);
    cam.position.set(cx - dir[0] * H * 0.05, gy + H, cz - dir[1] * H * 0.05); cam.up.set(dir[0], 0, dir[1]); cam.lookAt(cx, gy, cz); cam.up.set(0, 1, 0);
    const fog = [S.fog.near, S.fog.far]; S.fog.near = H + 600; S.fog.far = H + 4000;
    const r = V.still({ rays: 8 }); r.a.overheadH = Math.round(H);
    S.fog.near = fog[0]; S.fog.far = fog[1];
    return r;
  }));
  return res;
}

// truth: the orthographic renders, then look_truth.py against the cached reference
async function truth(pg, c, hn, holeCount) {
  const refDir = path.join(REF, c.key);
  if (!fs.existsSync(path.join(refDir, 'meta.json'))) return { skipped: 'no reference cache for ' + c.key + ' (run test/kit/look_ref.py)' };
  const meta = JSON.parse(fs.readFileSync(path.join(refDir, 'meta.json'), 'utf8')), G = meta.grid;
  const reg = await pg.evaluate(({ pad, lo, hi }) => {
    const V = window.__look, T = window.__tempo, h = T.G.hole; let e0 = 1e9, e1 = -1e9, n0 = 1e9, n1 = -1e9;
    for (const p of h.pts) { const m = V.toMap(p.x, p.z); e0 = Math.min(e0, m[0]); e1 = Math.max(e1, m[0]); n0 = Math.min(n0, m[1]); n1 = Math.max(n1, m[1]); }
    e0 -= pad; e1 += pad; n0 -= pad; n1 += pad; const s = Math.max(e1 - e0, n1 - n0), ce = (e0 + e1) / 2, cn = (n0 + n1) / 2;
    let E0 = ce - s / 2, N0 = cn - s / 2; E0 = Math.max(lo, Math.min(hi - s, E0)); N0 = Math.max(lo, Math.min(hi - s, N0));
    const tee = V.toMap(0, 0), pin = V.toMap(h.pin.x, h.pin.z), fr = h.real.frame;
    return { e0: Math.round(E0), n0: Math.round(N0), s: Math.round(Math.min(s, hi - lo)), tee, pin, frame: fr, line: h.pts.map((p) => V.toMap(p.x, p.z).map((v) => Math.round(v * 10) / 10)) };
  }, { pad: 400, lo: G.west, hi: G.size - G.west });
  reg.e1 = reg.e0 + reg.s; reg.n1 = reg.n0 + reg.s; reg.px = Math.min(1024, Math.round(reg.s / 1.5));
  const r = await pg.evaluate((g) => window.__look.ortho(g.e0, g.n0, g.e1, g.n1, g.px), reg);
  const dir = path.join(o.out, 'truth', c.key + '_h' + hn); fs.mkdirSync(dir, { recursive: true });
  for (const k of ['full', 'trees', 'bld', 'ground']) writePng(path.join(dir, k + '.png'), r[k]);
  reg.mats = r.mats; reg.course = c.key; reg.hole = hn; reg.name = c.name;
  fs.writeFileSync(path.join(dir, 'region.json'), JSON.stringify(reg));
  try {
    cp.execFileSync('python3', ['-I', TRUTH_PY, dir, refDir, rep.img(c.key + '_h' + hn + '_truth.png')], { stdio: ['ignore', 'pipe', 'pipe'], timeout: 300000 });
    return JSON.parse(fs.readFileSync(path.join(dir, 'truth.json'), 'utf8'));
  } catch (e) { rep.error(c.key + ' ' + hn + ' truth: ' + (e.stderr ? e.stderr.toString().slice(-800) : e.message)); return { error: true }; }
}
function truthFindings(c, hn, t) {
  if (!t || t.error || t.skipped) return;
  for (const f of t.findings || []) find(c, f.sev, f.id, f.what, { hole: hn, view: 'truth', img: t.img, score: f.score, numbers: f.numbers });
}

// --retruth: re-run look_truth.py on an earlier run's truth/ folders (no browser) and rebuild the report and course pages
function retruth() {
  const old = JSON.parse(fs.readFileSync(path.join(o.out, 'report.json'), 'utf8'));
  rep.r.findings = []; rep.r.metrics = old.metrics; rep.r.started = old.started; rep.r.build = old.build;
  const E = K.engine(o.site), byKey = {}; for (const c of K.courseList(E, null)) byKey[c.key] = c;
  for (const f of old.findings) { if (/^truth-/.test(f.id)) continue; if (/clip/.test(f.id) && /matWood/.test(f.what)) continue;   // trunks' spheres (fixed after the first Augusta run)
    rep.r.findings.push(f); if (f.course) (courseFind[f.course] = courseFind[f.course] || []).push(f); }
  for (const k of Object.keys(old.metrics).filter((x) => x.startsWith('holes_'))) {
    const key = k.slice(6), c = byKey[key], per = old.metrics[k];
    for (const r of per) {
      const dir = path.join(o.out, 'truth', key + '_h' + r.hole); if (!fs.existsSync(path.join(dir, 'region.json'))) continue;
      try { cp.execFileSync('python3', ['-I', TRUTH_PY, dir, path.join(REF, key), rep.img(key + '_h' + r.hole + '_truth.png')], { stdio: ['ignore', 'pipe', 'pipe'], timeout: 300000 }); r.truth = JSON.parse(fs.readFileSync(path.join(dir, 'truth.json'), 'utf8')); truthFindings(c, r.hole, r.truth); }
      catch (e) { rep.error(key + ' ' + r.hole + ' retruth: ' + (e.stderr ? e.stderr.toString().slice(-600) : e.message)); }
    }
    coursePage(c, per);
  }
  rep.write();
}

async function main() {
  const E = K.engine(o.site), t0 = Date.now();
  const courses = K.shard(K.courseList(E, o.courses).filter((c) => c.real), o.shard);
  rep.metric('courses', courses.map((c) => c.key)); rep.metric('quick', o.quick); rep.metric('every', EVERY); rep.metric('ref', REF);
  // the page can be killed under memory pressure (the shared sandbox's OOM killer took a renderer once): each hole runs against a
  // time limit, and a crashed or stuck page is replaced by a fresh one before the hole is tried once more
  let g = null, pg = null, crashed = false; const errs = [];
  const open = async () => {
    if (g) { try { await Promise.race([g.close(), new Promise((r) => setTimeout(r, 15000))]); } catch (e) { } }
    g = await K.openGame(o.site, { sim: true, dpr: 1 }); pg = g.pg; crashed = false; pg.on('crash', () => { crashed = true; });
    await pg.evaluate((k) => { window.__lookK = k; }, { SKY_ONLY, SMOOTH, BARE, PINK_HUE, PINK_S, PINK_V, PRIM_S, PRIM_V, PRIM_TOL, BLOB_MIN, FLATBLOB, FLATBLOB_TOL, SPIKE_L, SPIKE_S, FLOAT_M, BURY_K });
    await pg.evaluate(`(${PAGE.toString()})()`);
  };
  await open();
  const limit = (p, ms) => Promise.race([p, new Promise((_, rej) => { const t = setInterval(() => { if (crashed) { clearInterval(t); rej(new Error('page crashed')); } }, 1000); setTimeout(() => { clearInterval(t); rej(new Error('hole time limit')); }, ms); })]);
  const table = [];
  for (const c of courses) {
    const tc = Date.now(), nh = K.holesOf(E, c).length;
    const holes = HOLES ? HOLES.filter((h) => h >= 1 && h <= nh) : o.quick ? [...new Set([1, Math.ceil(nh / 3), Math.ceil(nh * 2 / 3), nh])] : Array.from({ length: nh }, (_, i) => i + 1);
    const per = [];
    for (const hn of holes) {
      const th = Date.now(); let rec = { hole: hn };
      for (let attempt = 0; attempt < 2; attempt++) {
      rec = { hole: hn };
      try { await limit((async () => {
        const O = await opening(pg, c, hn);
        const sheet = writePng(rep.img(c.key + '_h' + hn + '_opening.png'), O.pics.sheet);
        if (O.pics.best) rec.worstFrame = writePng(rep.img(c.key + '_h' + hn + '_opening_worst_' + O.pics.best.t + 's.png'), O.pics.best.png);
        if (O.pics.pink) rec.pinkFrame = writePng(rep.img(c.key + '_h' + hn + '_opening_pink_' + O.pics.pink.t + 's.png'), O.pics.pink.png);
        rec.opening = openingFindings(c, hn, O, rec.worstFrame || sheet); rec.sheet = sheet;
        table.push(Object.assign({ course: c.key, hole: hn }, rec.opening));
        if (!O.reachedAim) return;
        if (!NO_VIEWS) {
          const fl = await pg.evaluate(() => window.__look.floaters());
          for (const L of fl) { const sev = L.floating > 0.8 * L.n && L.n > 20 ? 'info' : (L.floating + L.buried) >= 10 ? 'med' : 'low'; find(c, sev, 'look-floating-buried', (sev === 'info' ? '(nearly the whole layer: anchored another way, unverified) ' : '') + L.floating + ' ' + L.mat + ' instances float above the ground and ' + L.buried + ' are buried (of ' + L.n + '), e.g. ' + L.ex.slice(0, 2).map((x) => x.kind + ' ' + x.gap + ' m at map ' + x.at.join(',')).join('; '), { hole: hn, score: L.floating + L.buried, numbers: L }); }
          rec.floaters = fl;
          const st = await stills(pg, c, hn); rec.stills = {}; for (const k in st) rec.stills[k] = { img: st[k].img, sky: K.r2(st[k].a.sky), bare: K.r2(st[k].a.bare), pink: K.r2(st[k].a.pinkShare * 1000) / 1000, zf: K.r2(st[k].a.zf.share * 1000) / 1000, spikes: st[k].a.spikes };
        }
        if (!NO_TRUTH) { const t = await truth(pg, c, hn, nh); rec.truth = t; truthFindings(c, hn, t); }
      })(), 420000); break; } catch (e) {
        rep.error(c.key + ' ' + hn + (attempt ? ' (second try)' : '') + ': ' + (e && e.stack || e));
        if (/crashed|time limit|Target|closed/.test(String(e && e.message))) { console.log(c.key, hn, 'page lost:', e.message, '- reopening'); try { await open(); } catch (e2) { rep.error('reopen: ' + e2); } }
        else break;
      }
      }
      rec.secs = Math.round((Date.now() - th) / 1000); per.push(rec);
      console.log(c.key, hn, rec.secs + ' s');
    }
    rep.metric('holes_' + c.key, per);
    rep.metric('time_' + c.key + '_s', Math.round((Date.now() - tc) / 1000));
    coursePage(c, per);
  }
  rep.metric('opening_table', table);
  fs.writeFileSync(path.join(o.out, 'flyover-metrics.md'), metricsTable(table));
  rep.metric('page_errors', g.errs.slice(0, 20));
  if (g.errs.length) rep.find('med', 'look-page-errors', g.errs.length + ' page errors during the run', { numbers: { first: g.errs.slice(0, 5) } });
  rep.metric('wall_s', Math.round((Date.now() - t0) / 1000));
  await g.close();
}

function metricsTable(rows) {
  const L = ['| Course | Hole | Part | Secs | Turn max deg/s | s >30 | Spin deg/s | Whip deg/s | Tilt deg/s | Roll | Speed max m/s | Accel m/s2 | Rush deg/s | Reversals | Backwards s | Jump | Sky-only s | Brown max % | Pink frames |', '|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|'];
  for (const r of rows) for (const [nm, m] of [['flyover', r.fly], ['intro', r.intro]]) {
    if (!m) continue;
    L.push('| ' + [r.course, r.hole, nm, m.secs, m.yawRate, m.yawSecsOver[0], m.spin, m.yawJerk, m.pitchRate, m.roll, m.speedMax, m.accel, Math.round(deg(m.rush)), m.reversals, m.backSecs, m.jumpAt != null ? m.jumpM + ' m/' + m.jumpDeg + ' deg' : '-', nm === 'flyover' || !r.fly ? r.skySecs : '', nm === 'flyover' || !r.fly ? Math.round(r.bareMax * 100) : '', nm === 'flyover' || !r.fly ? r.pinkFrames : ''].join(' | ') + ' |');
  }
  return '# Opening camera metrics (look.js)\n\nRates over 0.25 s windows at 60 fps (simulated clock). Thresholds: turn ' + YAW_RATE.join('/') + ' deg/s, whip ' + YAW_JERK.join('/') + ', tilt ' + PITCH_RATE.join('/') + ', roll ' + ROLL_DEG.join('/') + ' deg, accel ' + ACCEL.join('/') + ' m/s2, rush ' + RUSH.map((v) => Math.round(deg(v))).join('/') + ' deg/s (low/med[/high]).\n\n' + L.join('\n') + '\n';
}

// what a course fixer should see first, within a severity: what Taylor named (brown field, pink, the flyover), then the rest
const WEIGHT = [[/brown|bare/, 10], [/pink/, 9], [/cam-(turn|spin|whip|rush|lurch|handover|jump)/, 8], [/trees-|not-drawn|sky-below|holes?-in/, 7], [/clip|saturated|flat/, 6], [/cam-/, 5], [/building/, 4], [/shape|spikes|floating|zfight/, 3]];
const weight = (id) => { for (const [re, w] of WEIGHT) if (re.test(id)) return w; return 1; };
// one page per course: its worst 10 things, with pictures, for a course fixer
function coursePage(c, per) {
  const F = (courseFind[c.key] || []).slice().sort((a, b) => K.SEV[b.sev] - K.SEV[a.sev] || (b.score || 0) - (a.score || 0));
  // one line per kind and hole: same id on many holes is grouped
  const groups = new Map();
  for (const f of F) { if (f.sev === 'info') continue; const k = f.id; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(f); }
  const top = [...groups.values()].sort((a, b) => K.SEV[b[0].sev] - K.SEV[a[0].sev] || weight(b[0].id) - weight(a[0].id) || b.length - a.length || (b[0].score || 0) - (a[0].score || 0)).slice(0, 10);
  const rel = (p) => p ? path.relative(path.join(o.out, 'courses'), p) : null;
  const L = ['# ' + c.name + ': what looks off (look.js)', '', 'Holes looked at: ' + per.map((r) => r.hole).join(', ') + '. Findings: ' + F.filter((f) => f.sev === 'high').length + ' high, ' + F.filter((f) => f.sev === 'med').length + ' medium, ' + F.filter((f) => f.sev === 'low').length + ' low.', '', '## Worst 10', ''];
  top.forEach((g, i) => {
    const f = g[0], holes = [...new Set(g.map((x) => x.hole).filter(Boolean))];
    L.push((i + 1) + '. **' + f.sev + '** `' + f.id + '` on ' + (holes.length ? (holes.length > 1 ? 'holes ' : 'hole ') + holes.join(', ') : 'the course') + ': ' + f.what + (f.img ? ' ([picture](' + rel(f.img) + '))' : ''));
  });
  L.push('', '## Per hole', '', '| Hole | Opening s | Turn max | Brown max % | Pink frames | Sheet | Truth |', '|---|---|---|---|---|---|---|');
  for (const r of per) { const op = r.opening || {}; L.push('| ' + [r.hole, op.all ? op.all.secs : '', op.all ? op.all.yawRate : '', op.bareMax != null ? Math.round(op.bareMax * 100) : '', op.pinkFrames != null ? op.pinkFrames : '', r.sheet ? '[sheet](' + rel(r.sheet) + ')' : '', r.truth && r.truth.img ? '[truth](' + rel(r.truth.img) + ')' : (r.truth && r.truth.skipped) || ''].join(' | ') + ' |'); }
  fs.writeFileSync(path.join(o.out, 'courses', c.key + '.md'), L.join('\n') + '\n');
}

if (o.extra.includes('--retruth')) retruth();
else main().then(() => rep.write()).catch((e) => { rep.error(e); rep.write(); process.exit(1); });
