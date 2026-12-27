// Visual tester: what the player sees, driven by the playtest feedback of Dec 26 (see /mnt/project-files/gstick-golf/feedback/).
//   node test/kit/visual.js [--site DIR] [--out DIR] [--courses k1,k2] [--quick] [--holes 1,2,9 | --every N]
// Checks (each finding carries a screenshot path when it is visual):
//   1. mark-cup   ball marks that read like a cup beside the ball at the next putt address (screenshot 1: dark spot by the ball)
//   2. readouts   every distance on screen at full-swing address, while pulling, at putt address and while pulling a putt
//   3. divot      close-up of iron divots: contrast, edge softness, fill, shape (feedback: divots don't look very good)
//   4. power      the power shown after a full pull past the start (the game caps the pull at 1.12; screenshot 2: POWER 112%)
//   5. ground     per hole, tee view and a high (in-flight) view: (a) bare uniform land under the horizon, (b) long straight
//                 colour edges in the painted ground (tee boxes / fairways drawn as rectangles, thin straight double lines)
//   6. ref-photo  colour-histogram distance of tee views to test/kit/ref/visual/photos/<course-key>/*.jpg, when there are any
// --quick: holes 1, 2 and the middle hole of each course, divots on the first course only. Default: every hole, real courses
// and the four generated courses (about 20 min on 4 shared CPUs). Rendering is SwiftShader; ground checks hide the club, ball
// and tracer for the measured frame (and the trees too for the straight-edge frame). The power and full-pull readout checks
// run once, on the first course's first hole; marks and putt readouts once per course (its first two holes).
// Env: VISUAL_REF=<dir> reads reference photos from <dir>/<course-key>/*.jpg instead; VISUAL_DEBUG=1 writes every view's
// band and segments to <out>/debug.jsonl (for tuning the thresholds below).
'use strict';
const path = require('path'), fs = require('fs');
const K = require('./lib.js');

/* ---- thresholds (CSS px at 393x852 unless noted) ----
   Bare horizon: the band from the skyline (first non-sky pixel from the top of each column) down BAND_FRAC of the height.
   "bare" is the share of the band that is both beyond the course (the camera ray through the band's middle meets no ground
   inside the hole's bounds, or meets out of bounds) and smooth (|dL/dx| + |dL/dy| < SMOOTH_MAG, luminance 0-255 per CSS px):
   an untextured plain past the course. Trees, mountains, sea swell and the course itself don't count. The older measure,
   "uniform" (share within UNIFORM_TOL RGB of the band's median colour), is kept in the numbers. */
const BAND_FRAC = 0.08, SMOOTH_MAG = 4, UNIFORM_TOL = 14;
// bare share of the band at or above BARE_MIN is reported: med when at least BARE_TAN of the band is tan (the feedback picture),
// low for an empty plain of another colour. Blue-green pixels (sea) are not counted as bare.
const BARE_MIN = 0.7, BARE_TAN = 0.5;
/* Straight edges: Sobel on luminance; an edge pixel needs gradient magnitude >= EDGE_MAG (Sobel, 0-255 luminance). Hough
   lines with >= HOUGH_MIN votes are walked for the longest run of matching edge pixels (gaps <= RUN_GAP px). A segment counts
   when it is at least SEG_MIN px long, not within VERT_DEG of vertical (trunks, flagsticks), at least SKY_PAD px under the
   skyline, and the colour differs across it by >= SEG_CONTRAST (RGB distance between the two sides, 3 px out). Natural
   (curved) fairway and bunker outlines rarely stay straight for 60 px; tee boxes and polygon fairways do. */
const EDGE_MAG = 36, HOUGH_MIN = 45, RUN_GAP = 4, SEG_MIN = 60, VERT_DEG = 15, SKY_PAD = 6, SEG_CONTRAST = 14;
// a shorter segment (>= SEG_MIN_SHORT px) still counts when its ends lie >= SEG_MIN_M metres apart on the ground (far views)
const SEG_MIN_SHORT = 30, SEG_MIN_M = 15;
// a segment within SHADOW_DEG of the sun's azimuth on the ground is a painted tree shadow's side and is not counted
const SHADOW_DEG = 12;
// counted straight outline segments (different surfaces on the two sides) in one view, [med, low]. A tee view always has the
// player's own tee box edge (1-2), so its limits are higher; the high (landing) view should show none.
const STRAIGHT_TEE = [6, 3], STRAIGHT_HIGH = [3, 1];
// Thin straight lines: two opposite-polarity edges of one straight run no more than THIN_W px apart; double lines: two such thin
// lines parallel within 2 deg and DOUBLE_GAP px of each other over SEG_MIN px.
const THIN_W = 5, DOUBLE_GAP = [3, 24];
// thin lines are found in a second pass with a lower edge threshold (a 1-2 px line only dips a little at CSS resolution)
const EDGE_MAG_THIN = 8, HOUGH_MIN_THIN = 30, THIN_MIN = 40;
/* Ball mark vs cup, measured on screen at the next putt address: the mark counts as cup-like when its centre is within
   MARK_NEAR_BALLS ball diameters of the ball, its dark core is at least MARK_SIZE_RATIO of the cup's diameter on screen, and it
   is at least MARK_DARK_RATIO as dark (contrast against the green round it, relative to the cup's contrast). */
const MARK_NEAR_BALLS = 4, MARK_SIZE_RATIO = 0.6, MARK_DARK_RATIO = 0.5;
/* Divots (close-in view about 2.1 m away): contrast is 1 - L(inside)/L(around); edge softness is the 10-90% luminance
   transition across the outline as a share of the divot's radius on screen; fill std is the luminance spread inside (0-1).
   A divot with softness < DIVOT_SOFT, fill std < DIVOT_FILL_STD and no relief reads as a flat sticker; contrast under
   DIVOT_MIN_CONTRAST reads as invisible. At the play view a divot under DIVOT_MIN_PX across can't be seen. */
const DIVOT_SOFT = 0.12, DIVOT_FILL_STD = 0.03, DIVOT_MIN_CONTRAST = 0.06, DIVOT_MIN_PX = 3;
const DIVOT_MIN_COVER = 0.9;                       // share of the divot's outline (inner 80%) that should be drawn dark
// Power: the readouts must not show more than POWER_MAX_SHOWN percent.
const POWER_MAX_SHOWN = 100;
/* Readouts: more than READOUT_MAX distances visible at once is clutter (med); two different readouts in the same unit
   within NEAR_EQ of each other read as a disagreement (20 ft vs 19 ft); the club button's full-pull distance next to the
   live pull distance is redundant. */
const READOUT_MAX = 2, NEAR_EQ = 0.15;
// Reference photos: Bhattacharyya distance of 8x8x8 RGB histograms (0 same, 1 disjoint); above REF_FAR is reported low.
const REF_FAR = 0.6;

const o = K.args('visual'), rep = new K.Report('visual', o);
const REFDIR = process.env.VISUAL_REF || path.join(__dirname, 'ref/visual/photos');
const DEFAULT_COURSES = null;   // all
// --holes 1,2,9 picks the holes per course (those a course has); --every N takes holes 1, 1+N, ... (a faster full sweep)
const xi = (k) => { const i = o.extra.indexOf(k); return i >= 0 ? o.extra[i + 1] : null; };
const HOLES = xi('--holes') ? xi('--holes').split(',').map(Number) : null, EVERY = +xi('--every') || 0;

// in-page helpers (installed once on the open page)
const PAGE = () => {
  const T = window.__tempo, G = T.G, E = T.E, CV = T.CV, cam = T.camera, R = T.renderer, gl = R.getContext();
  const V = window.__vis = {};
  const sim = window.__sim; sim.base = performance.now(); sim.on = true; let k = 0;
  V.tick = (n, draw) => { for (let i = 0; i < n; i++) { k++; sim.t = sim.base + k * 1000 / 60; T.tick(1 / 60, !!draw && i === n - 1); } };
  const scene = () => { let s = T.world.group; while (s.parent) s = s.parent; return s; };
  // hide everything but the world, the sky and the lights (club, ball, shadows, tracer, beam, particles, lie decal)
  let hidden = [];
  V.hide = (on, veg) => {
    if (on) { hidden = []; for (const c of scene().children) if (c !== T.world.group && !c.isLight && c.renderOrder !== -100 && c.visible) { c.visible = false; hidden.push(c); }
      if (veg) for (const c of T.world.group.children) if (c.isInstancedMesh && c.visible) { c.visible = false; hidden.push(c); } }
    else { for (const c of hidden) c.visible = true; hidden = []; }
  };
  // the next draw (one game frame, or a plain render) read back at CSS resolution: { w, h, r, g, b } Float32 0-255
  let want = null, got = null;
  const orig = R.render.bind(R);
  R.render = (s, c) => { if (want && want.hide) V.hide(true, want.veg); orig(s, c); if (want) { got = read(); if (want.hide) V.hide(false); want = null; } };
  const read = () => {
    const W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, px = new Uint8Array(W * H * 4);
    gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px);
    const s = T.size(), w = s.VW, h = s.VH, kx = W / w, ky = H / h, r = new Float32Array(w * h), g = new Float32Array(w * h), b = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let sr = 0, sg = 0, sb = 0, n = 0;
      for (let yy = Math.floor(y * ky); yy < Math.floor((y + 1) * ky); yy++) for (let xx = Math.floor(x * kx); xx < Math.floor((x + 1) * kx); xx++) {
        const oo = ((H - 1 - yy) * W + xx) * 4; sr += px[oo]; sg += px[oo + 1]; sb += px[oo + 2]; n++;
      }
      const i = y * w + x; r[i] = sr / n; g[i] = sg / n; b[i] = sb / n;
    }
    const I = { w, h, r, g, b };
    if (want.full) { const n = W * H, F = { w: W, h: H, k: kx, r: new Float32Array(n), g: new Float32Array(n), b: new Float32Array(n) }; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const oo = ((H - 1 - y) * W + x) * 4, i = y * W + x; F.r[i] = px[oo]; F.g[i] = px[oo + 1]; F.b[i] = px[oo + 2]; } I.full = F; }
    return I;
  };
  V.grab = (hide, raw, full, veg) => { want = { hide, full, veg }; got = null; if (raw) { cam.updateMatrixWorld(); if (window.__tempo.cullFrame) window.__tempo.cullFrame(); R.render(scene(), cam); } else V.tick(1, true); return got; };
  V.img = null;
  const lum = (I, i) => 0.299 * I.r[i] + 0.587 * I.g[i] + 0.114 * I.b[i];
  const skyLike = (r, g, b) => (b > r + 6 && b >= g - 4) || (Math.min(r, g, b) > 212 && Math.max(r, g, b) - Math.min(r, g, b) < 34);
  V.skyline = (I) => { const s = new Int32Array(I.w); for (let x = 0; x < I.w; x++) { let y = 0; while (y < I.h && skyLike(I.r[y * I.w + x], I.g[y * I.w + x], I.b[y * I.w + x])) y++; s[x] = y; } return s; };
  // (a) bare land below the horizon
  V.band = (I, sky) => {
    const KK = window.__visK, bh = Math.round(KK.BAND_FRAC * I.h), rs = [], gs = [], bs = [], idx = [], h = G.hole, B = h.bounds;
    // per column: is the band's middle beyond the course (no ground hit inside the hole's bounds, or out of bounds)?
    const beyond = new Uint8Array(I.w);
    for (let x = 0; x < I.w; x += 3) { const p = V.ground(x + 0.5, sky[x] + bh / 2); const out = !p || p.x < B.minX || p.x > B.maxX || p.z < B.minZ || p.z > B.maxZ || h.surface(p.x, p.z) === E.S.OB; for (let k = 0; k < 3 && x + k < I.w; k++) beyond[x + k] = out ? 1 : 0; }
    let nb = 0, smooth = 0;
    for (let x = 0; x < I.w; x++) { if (sky[x] > I.h * 0.9) continue; for (let y = sky[x] + 1; y < Math.min(I.h - 1, sky[x] + 1 + bh); y++) { const i = y * I.w + x; rs.push(I.r[i]); gs.push(I.g[i]); bs.push(I.b[i]); idx.push(i);
      if (beyond[x] && x > 0 && x < I.w - 1 && !(I.b[i] > I.g[i] + 5)) { nb++; const gx = lum(I, i + 1) - lum(I, i - 1), gy = lum(I, i + I.w) - lum(I, i - I.w); if (Math.abs(gx) + Math.abs(gy) < KK.SMOOTH_MAG) smooth++; } } }
    if (!idx.length) return null;
    const med = (a) => Float32Array.from(a).sort()[a.length >> 1], m = [med(rs), med(gs), med(bs)];
    let uni = 0, tan = 0, gsum = 0;
    for (let j = 0; j < idx.length; j++) {
      if (Math.hypot(rs[j] - m[0], gs[j] - m[1], bs[j] - m[2]) <= window.__visK.UNIFORM_TOL) uni++;
      if (rs[j] > gs[j] * 0.92 && rs[j] > bs[j] + 25) tan++;
    }
    const sorted = Array.from(sky).filter((v) => v < I.h * 0.9).sort((a, b) => a - b);
    return { n: idx.length, bare: smooth / idx.length, beyond: nb / idx.length, smoothBeyond: nb ? smooth / nb : 0, uniform: uni / idx.length, tan: tan / idx.length, median: m.map(Math.round), skylineMed: sorted[sorted.length >> 1], cols: sorted.length / I.w };
  };
  // (b) straight colour edges in the ground
  V.lines = (I, sky, edgeMag, houghMin) => {
    const KK = window.__visK, w = I.w, h = I.h, L = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) L[i] = lum(I, i);
    const mag = new Float32Array(w * h), ang = new Float32Array(w * h);
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      if (y < sky[x] + KK.SKY_PAD) continue;
      const i = y * w + x;
      const gx = (L[i - w + 1] + 2 * L[i + 1] + L[i + w + 1]) - (L[i - w - 1] + 2 * L[i - 1] + L[i + w - 1]);
      const gy = (L[i + w - 1] + 2 * L[i + w] + L[i + w + 1]) - (L[i - w - 1] + 2 * L[i - w] + L[i - w + 1]);
      const m = Math.hypot(gx, gy) / 4; if (m >= edgeMag) { mag[i] = m; ang[i] = Math.atan2(gy, gx); }
    }
    const NT = 180, diag = Math.ceil(Math.hypot(w, h)), NR = 2 * diag + 1, acc = new Uint16Array(NT * NR);
    const cs = new Float32Array(NT), sn = new Float32Array(NT); for (let t = 0; t < NT; t++) { cs[t] = Math.cos(t * Math.PI / NT); sn[t] = Math.sin(t * Math.PI / NT); }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x; if (!mag[i]) continue;
      let t0 = Math.round(((ang[i] % Math.PI) + Math.PI) % Math.PI * NT / Math.PI);
      for (let dt = -3; dt <= 3; dt++) { const t = (t0 + dt + NT) % NT, rr = Math.round(x * cs[t] + y * sn[t]) + diag; acc[t * NR + rr]++; }
    }
    // peaks with non-max suppression
    const peaks = [];
    for (let t = 0; t < NT; t++) for (let rr = 0; rr < NR; rr++) {
      const v = acc[t * NR + rr]; if (v < houghMin) continue;
      let best = true;
      for (let dt = -3; dt <= 3 && best; dt++) for (let dr = -4; dr <= 4; dr++) { if (!dt && !dr) continue; const tt = (t + dt + NT) % NT, r2 = rr + dr; if (r2 < 0 || r2 >= NR) continue; const u = acc[tt * NR + r2]; if (u > v || (u === v && (dt < 0 || (dt === 0 && dr < 0)))) { best = false; break; } }
      if (best) peaks.push([v, t, rr - diag]);
    }
    peaks.sort((a, b) => b[0] - a[0]); peaks.length = Math.min(peaks.length, 120);
    const segs = [];
    for (const [v, t, rho] of peaks) {
      const th = t * Math.PI / NT, nx = Math.cos(th), ny = Math.sin(th), dx = -ny, dy = nx;
      // the line's direction: within VERT_DEG of vertical is a trunk or a pole
      const vert = Math.abs(dx) < Math.sin(KK.VERT_DEG * Math.PI / 180);
      // walk the line across the image
      const x0 = rho * nx, y0 = rho * ny; let run = 0, gap = 0, best = null, cur = null;
      for (let s = -diag; s <= diag; s++) {
        const x = x0 + dx * s, y = y0 + dy * s, xi = Math.round(x), yi = Math.round(y);
        if (xi < 1 || yi < 1 || xi >= w - 1 || yi >= h - 1) { if (cur) { gap = 99; } continue; }
        let hit = false, pol = 0;
        for (let o = -1; o <= 1 && !hit; o++) { const xx = Math.round(x + nx * o), yy = Math.round(y + ny * o), i = yy * w + xx; if (mag[i]) { const d = Math.abs(Math.sin(ang[i] - th)); if (d < 0.11) { hit = true; pol = Math.cos(ang[i] - th) > 0 ? 1 : -1; } } }
        if (hit) { if (!cur || gap > KK.RUN_GAP) cur = { s0: s, s1: s, n: 0, pol: 0 }; cur.s1 = s; cur.n++; cur.pol += pol; gap = 0; if (!best || cur.s1 - cur.s0 > best.s1 - best.s0) best = cur; }
        else gap++;
      }
      if (!best) continue;
      const len = best.s1 - best.s0;
      // colour on each side, 3 px out
      const side = (sg) => { let r = 0, g = 0, b = 0, n = 0; for (let s = best.s0; s <= best.s1; s += 2) { const xx = Math.round(x0 + dx * s + nx * 3 * sg), yy = Math.round(y0 + dy * s + ny * 3 * sg); if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue; const i = yy * w + xx; r += I.r[i]; g += I.g[i]; b += I.b[i]; n++; } return n ? [r / n, g / n, b / n] : [0, 0, 0]; };
      const A = side(1), B = side(-1), con = Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]);
      const mid = (best.s0 + best.s1) / 2;
      segs.push({ votes: v, theta: t, rho, len, vert, con: Math.round(con), pol: best.pol / best.n, a: [Math.round(x0 + dx * best.s0), Math.round(y0 + dy * best.s0)], b: [Math.round(x0 + dx * best.s1), Math.round(y0 + dy * best.s1)], mid: [x0 + dx * mid, y0 + dy * mid], nrm: [nx, ny], cA: A.map(Math.round), cB: B.map(Math.round) });
    }
    return segs;
  };
  // world point under a screen point (CSS px): march the camera ray to the drawn ground
  V.ground = (sx, sy) => {
    const s = T.size(), v = new THREE.Vector3((sx / s.VW) * 2 - 1, -(sy / s.VH) * 2 + 1, 0.5).unproject(cam), o = cam.position.clone(), d = v.sub(o).normalize();
    let t = 0.5, prev = null;
    for (let i = 0; i < 4000 && t < 3000; i++) { const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t; if (y <= T.hFast(x, z)) return { x, z, t }; t += Math.max(0.25, t * 0.01); }
    return null;
  };
  const inPoly = (a, x, z) => { let c = false; for (let i = 0, j = a.length - 2; i < a.length; j = i, i += 2) { const xi = a[i], zi = a[i + 1], xj = a[j], zj = a[j + 1]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; };
  V.what = (x, z) => {
    const h = G.hole, R = h.real;
    if (R) {
      if (R.tees.some((P) => inPoly(P.p, x, z))) return 'tee box';
      if (inPoly(R.green.p, x, z)) return 'green';
      if (R.others.some((P) => inPoly(P.p, x, z))) return 'other green';
      if (R.sand.some((P) => inPoly(P.p, x, z))) return 'bunker';
      if (R.fair.some((P) => inPoly(P.p, x, z)) && !R.fairHoles.some((P) => inPoly(P.p, x, z))) return 'fairway';
      if (R.water.some((P) => inPoly(P.p, x, z))) return 'water';
      if (R.woods.some((P) => inPoly(P.p, x, z))) return 'woods';
    }
    const sf = h.surface(x, z); if (R && sf === E.S.OB) return 'rough';   // a real hole paints rough past its out-of-bounds line
    return E.SURF_NAMES[sf].toLowerCase();
  };
  V.sides = (sg) => {
    const out = [];
    for (const s of [1, -1]) { const p = V.ground(sg.mid[0] + sg.nrm[0] * 4 * s, sg.mid[1] + sg.nrm[1] * 4 * s); out.push(p ? V.what(p.x, p.z) + ' @' + Math.round(p.t) + 'm' : 'sky'); }
    return out;
  };
  // painted shapes this hole draws (real courses): rectangle-like tee boxes and thin fairway slivers
  V.shapes = () => {
    const R = G.hole.real; if (!R) return null;
    const area = (a) => { let s = 0; for (let i = 0, j = a.length - 2; i < a.length; j = i, i += 2) s += a[j] * a[i + 1] - a[i] * a[j + 1]; return Math.abs(s) / 2; };
    const per = (a) => { let s = 0; for (let i = 0, j = a.length - 2; i < a.length; j = i, i += 2) s += Math.hypot(a[i] - a[j], a[i + 1] - a[j + 1]); return s; };
    const rect = (a) => { // area over the smallest bounding rectangle along any edge
      let best = 1e18; for (let i = 0, j = a.length - 2; i < a.length; j = i, i += 2) { const ex = a[i] - a[j], ez = a[i + 1] - a[j + 1], l = Math.hypot(ex, ez); if (l < 1e-6) continue; const ux = ex / l, uz = ez / l; let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9; for (let q = 0; q < a.length; q += 2) { const u = a[q] * ux + a[q + 1] * uz, v = -a[q] * uz + a[q + 1] * ux; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); } best = Math.min(best, (u1 - u0) * (v1 - v0)); }
      return area(a) / best;
    };
    const longEdges = (a, m) => { let n = 0; for (let i = 0, j = a.length - 2; i < a.length; j = i, i += 2) if (Math.hypot(a[i] - a[j], a[i + 1] - a[j + 1]) >= m) n++; return n; };
    const tees = R.tees.map((P) => ({ a: area(P.p), rect: rect(P.p), d: Math.hypot((P.x0 + P.x1) / 2, (P.z0 + P.z1) / 2) }));
    const fair = R.fair.map((P) => ({ a: area(P.p), w: 2 * area(P.p) / per(P.p), long: longEdges(P.p, 25), n: P.p.length / 2 }));
    return { tees: tees.length, rectTees: tees.filter((t) => t.rect > 0.9).length, aheadTees: tees.filter((t) => t.d > 25).length, teeArea: Math.round(tees.reduce((s, t) => s + t.a, 0)),
      fair: fair.length, slivers: fair.filter((f) => f.w < 4 && f.a > 20).length, longFairEdges: fair.reduce((s, f) => s + f.long, 0) };
  };
  // screen projection helpers
  V.proj = (x, y, z) => { cam.updateMatrixWorld(); const v = new THREE.Vector3(x, y, z).project(cam), s = T.size(); return [(v.x * 0.5 + 0.5) * s.VW, (0.5 - v.y * 0.5) * s.VH, v.z]; };
  V.pxPerM = (x, y, z) => { const s = T.size(), d = cam.position.distanceTo(new THREE.Vector3(x, y, z)); return s.VH / (2 * Math.tan(cam.fov * Math.PI / 360) * d); };
  // mean luminance and std inside a screen polygon, and in a ring between two scaled copies of it about c
  V.polyStats = (I, poly, c, ring, keep) => {
    const inP = (pp, x, y) => { let q = false; for (let i = 0, j = pp.length - 1; i < pp.length; j = i++) { const [xi, yi] = pp[i], [xj, yj] = pp[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) q = !q; } return q; };
    const sc = (k) => poly.map(([x, y]) => [c[0] + (x - c[0]) * k, c[1] + (y - c[1]) * k]);
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; const outer = sc(ring ? ring[1] : 1); for (const [x, y] of outer) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const inner = ring ? sc(ring[0]) : null; let n = 0, s = 0, s2 = 0;
    for (let y = Math.max(0, Math.floor(y0)); y <= Math.min(I.h - 1, Math.ceil(y1)); y++) for (let x = Math.max(0, Math.floor(x0)); x <= Math.min(I.w - 1, Math.ceil(x1)); x++) {
      if (!inP(outer, x + 0.5, y + 0.5)) continue; if (inner && inP(inner, x + 0.5, y + 0.5)) continue;
      const v = lum(I, y * I.w + x) / 255; if (keep && !keep(v)) continue; n++; s += v; s2 += v * v;
    }
    return n ? { n, mean: s / n, std: Math.sqrt(Math.max(0, s2 / n - (s / n) ** 2)) } : { n: 0, mean: NaN, std: NaN };
  };
  // edge softness along rays from c through each outline point: 10-90% transition width over the radius
  V.soft = (I, poly, c) => {
    const ws = [];
    for (const [px, py] of poly) {
      const rx = px - c[0], ry = py - c[1], rl = Math.hypot(rx, ry); if (rl < 3) continue;
      const prof = []; for (let k = 0.4; k <= 1.6; k += 0.02) { const x = Math.round(c[0] + rx * k), y = Math.round(c[1] + ry * k); if (x < 0 || y < 0 || x >= I.w || y >= I.h) { prof.length = 0; break; } prof.push(lum(I, y * I.w + x)); }
      if (prof.length < 10) continue;
      const a = prof.slice(0, 10).reduce((s, v) => s + v, 0) / 10, b = prof.slice(-10).reduce((s, v) => s + v, 0) / 10; if (Math.abs(b - a) < 4) continue;
      const f = (q) => { const tgt = a + (b - a) * q; for (let i = 0; i < prof.length; i++) if ((b > a) ? prof[i] >= tgt : prof[i] <= tgt) return i; return prof.length - 1; };
      ws.push(Math.max(1, Math.abs(f(0.9) - f(0.1))) * 0.02);   // in units of the radius (profile steps are 0.02 of it)
    }
    ws.sort((x, y) => x - y); return ws.length ? ws[ws.length >> 1] : NaN;
  };
  V.histo = (I) => { const hh = new Float64Array(512); let n = 0; for (let i = 0; i < I.w * I.h; i++) { hh[(Math.min(7, I.r[i] >> 5) << 6) | (Math.min(7, I.g[i] >> 5) << 3) | Math.min(7, I.b[i] >> 5)]++; n++; } for (let i = 0; i < 512; i++) hh[i] /= n; return Array.from(hh); };
  V.photoHisto = async (b64) => { const im = new Image(); im.src = 'data:image/jpeg;base64,' + b64; await im.decode(); const c = document.createElement('canvas'); const s = Math.min(1, 512 / Math.max(im.width, im.height)); c.width = Math.round(im.width * s); c.height = Math.round(im.height * s); const g = c.getContext('2d'); g.drawImage(im, 0, 0, c.width, c.height); const d = g.getImageData(0, 0, c.width, c.height).data, I = { w: c.width, h: c.height, r: [], g: [], b: [] }; for (let i = 0; i < d.length; i += 4) { I.r.push(d[i]); I.g.push(d[i + 1]); I.b.push(d[i + 2]); } return V.histo(I); };
  // DOM distance readouts that show now
  V.readouts = () => {
    const out = [], re = /(\d+(?:\.\d+)?)\s*(yd|ft|m)\b/;
    for (const el of document.querySelectorAll('body *')) {
      if (el.closest('#toast, #banner')) continue;   // transient cards (timed in real time, which this clock doesn't run)
      if (el.children.length && [...el.children].some((c) => re.test(c.textContent) && !/^(SMALL|I)$/.test(c.tagName))) continue;   // the deepest element holding the number
      const t = el.textContent.replace(/\s+/g, ' ').trim(), m = re.exec(t); if (!m || t.length > 40) continue;
      if (!el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) continue;
      const r = el.getBoundingClientRect(); if (r.width < 1 || r.height < 1 || r.bottom < 0 || r.top > innerHeight) continue;
      let op = 1; for (let e = el; e; e = e.parentElement) op *= +getComputedStyle(e).opacity; if (op < 0.2) continue;
      out.push({ id: el.id || (el.parentElement && el.parentElement.id) || el.className, text: t, v: +m[1], unit: m[2], box: [r.left, r.top, r.right, r.bottom].map(Math.round) });
    }
    const L = T.distLabel(); if (L && L.a > 0.2) { const m = re.exec(L.text); if (m) out.push({ id: 'canvas:distLabel', text: L.text, v: +m[1], unit: m[2] }); }
    return out;
  };
  // the real gesture: press at the chevron, pull to `pull` x swingLen (bx px of drift), flick up. stopAtBottom leaves it pulled
  const ev = (type, x, y) => (type === 'pointerdown' ? document.getElementById('touch') : window).dispatchEvent(new PointerEvent(type, { pointerId: 7, clientX: x, clientY: y, button: 0, bubbles: true, isPrimary: true, pointerType: 'touch' }));
  V.pull = (pull) => { const L = T.swingLen(), x0 = Math.round(T.size().VW / 2), y0 = Math.round(T.chevronAt()[1]), D = L * pull; ev('pointerdown', x0, y0); for (let i = 1; i <= 27; i++) { const q = 1 - Math.pow(1 - i / 27, 2); ev('pointermove', x0, y0 + D * q); V.tick(1); } V.g = { x0, y0, D }; return { mode: G.mode, pull: G.swing && G.swing.pull, power: G.swing && G.swing.power, L }; };
  V.flick = () => { const { x0, y0, D } = V.g, n2 = 12; for (let i = 1; i <= n2 + 4; i++) { const q = Math.min(1.2, Math.pow(i / n2, 2)); ev('pointermove', x0, y0 + D - (D + 20) * q); V.tick(1); if (G.mode === 'flight') break; } ev('pointerup', x0, y0 - 20); for (let i = 0; i < 30 && G.mode !== 'flight'; i++) V.tick(1); return G.mode; };
  V.cancel = () => { window.dispatchEvent(new PointerEvent('pointercancel', { pointerId: 7, bubbles: true, pointerType: 'touch' })); V.tick(2); };
  V.clubIdx = (id) => E.CLUBS.findIndex((c) => c.id === id);
  V.setBall = (x, z, club) => {
    const h = G.hole; for (const id of ['toast', 'banner']) { const e = document.getElementById(id); if (e) e.classList.remove('show'); }
    G.after.length = 0; G.ball.place(h, x, z); G.ball.state = 'rest'; G.lie = h.surface(x, z); G.club = club; G.mode = 'aim'; G.swing = null; G.press = null; G.shot = null; G.pendingShot = null; G.camYaw = null; G.camLock = false;
    G.aim = Math.atan2(h.pin.x - x, h.pin.z - z);
    Object.assign(CV, { a: 0, v: 0, b: 0, phase: 'address', t: 0, alpha: 0, alphaT: 0, shot: null, hit: false, bend: 0, bendV: 0, flexInit: false }); T.setupClub(club); V.tick(1); T.snap(); V.tick(40);
  };
  V.toAim = (max) => { let i = 0; while (G.mode !== 'aim' && i++ < (max || 2400)) V.tick(1); V.tick(40); T.updateHUD(true); return { mode: G.mode, i }; };
  V.markMeasure = (mk) => {
    const h = G.hole;
  for (const id of ['toast', 'banner']) { const e = document.getElementById(id); if (e) e.classList.remove('show'); }
    T.snap(); V.tick(20); T.snap(); T.updateHUD(true);
    const b = G.ball, dm = Math.hypot(mk.position.x - b.x, mk.position.z - b.z);
    const I = V.grab(false, false, true), F = I.full, S = (pp) => pp.map(([x, y]) => [x * F.k, y * F.k]);
    const c0 = V.proj(mk.position.x, mk.position.y, mk.position.z), poly = [];
    for (let a = 0; a < 16; a++) { const v = new THREE.Vector3(Math.sin(a / 16 * 6.2832) * 0.62, 0, Math.cos(a / 16 * 6.2832) * 0.62); mk.localToWorld(v); poly.push(V.proj(v.x, v.y, v.z).slice(0, 2)); }
    const C0 = [c0[0] * F.k, c0[1] * F.k], markIn = V.polyStats(F, S(poly), C0), markRing = V.polyStats(F, S(poly), C0, [1.8, 3.0]);
    const pin = h.pin, py = h.height(pin.x, pin.z), cc = V.proj(pin.x, py, pin.z), cp = [];
    for (let a = 0; a < 16; a++) cp.push(V.proj(pin.x + Math.sin(a / 16 * 6.2832) * E.CUP_R, py, pin.z + Math.cos(a / 16 * 6.2832) * E.CUP_R).slice(0, 2));
    const CC = [cc[0] * F.k, cc[1] * F.k], cupIn = V.polyStats(F, S(cp).map(([x, y]) => [CC[0] + (x - CC[0]) * 0.75, CC[1] + (y - CC[1]) * 0.75]), CC), cupRing = V.polyStats(F, S(cp), CC, [1.6, 2.6]);
    const eqD = (pp) => { let s = 0; for (let i = 0, j = pp.length - 1; i < pp.length; j = i++) s += pp[j][0] * pp[i][1] - pp[i][0] * pp[j][1]; return 2 * Math.sqrt(Math.abs(s) / 2 / Math.PI); };
    const bs = T.ballScreen(), bpx = 2 * T.ballMesh.scale.x * V.pxPerM(T.ballMesh.position.x, T.ballMesh.position.y, T.ballMesh.position.z), sz = T.size();
    const on = (q) => q[2] < 1 && q[0] > 0 && q[0] < sz.VW && q[1] > 0 && q[1] < sz.VH;
    const screen = { markOn: on(c0), cupOn: on(cc), mark: c0.slice(0, 2).map(Math.round), markD: eqD(poly), cup: cc.slice(0, 2).map(Math.round), cupD: eqD(cp), ball: bs.map(Math.round), ballD: bpx,
      markC: 1 - markIn.mean / markRing.mean, cupC: 1 - cupIn.mean / cupRing.mean, nIn: [markIn.n, cupIn.n] };
    return { dm, pin: Math.hypot(pin.x - b.x, pin.z - b.z), markPin: Math.hypot(pin.x - mk.position.x, pin.z - mk.position.z), ok: true, screen,
        nearBalls: Math.hypot(c0[0] - bs[0], c0[1] - bs[1]) / Math.max(1, bpx), ro: V.readouts() };
  };
  V.probe = (pred) => { for (const c of scene().children) if (c.isMesh && !c.visible && pred(c)) return c; return null; };
};

async function main() {
  const E = K.engine(o.site), t0 = Date.now();
  const courses = K.shard(K.courseList(E, o.courses || DEFAULT_COURSES), o.shard);   // --shard i/n splits courses across processes
  rep.metric('courses', courses.map((c) => c.key)); rep.metric('quick', o.quick);
  const g = await K.openGame(o.site, { sim: true });
  const pg = g.pg;
  await pg.evaluate((k) => { window.__visK = k; }, { UNIFORM_TOL, EDGE_MAG, HOUGH_MIN, RUN_GAP, SKY_PAD, VERT_DEG, BAND_FRAC, SMOOTH_MAG, SEG_MIN_SHORT, SHADOW_DEG, EDGE_MAG_THIN, HOUGH_MIN_THIN, THIN_MIN });
  await pg.evaluate(`(${PAGE.toString()})()`);
  const shot = async (name) => { const p = rep.img(name); await pg.evaluate(() => { for (const id of ['toast', 'banner']) { const e = document.getElementById(id); if (e) e.classList.remove('show'); } }); await pg.screenshot({ path: p }); return p; };
  const photos = loadPhotos();
  const views = [];   // per view ground metrics, for the summary
  let firstDone = false;
  for (const c of courses) {
    const tc = Date.now();
    try {
      const nh = K.holesOf(E, c).length;
      const holes = HOLES ? HOLES.filter((h) => h >= 1 && h <= nh) : o.quick ? [...new Set([1, 2, Math.ceil(nh / 2)])].filter((h) => h <= nh)
        : Array.from({ length: nh }, (_, i) => i + 1).filter((h) => !EVERY || (h - 1) % EVERY === 0);
      if (!holes.length) continue;
      for (const hn of holes) {
        const where = c.name + ' ' + hn;
        const hi = await K.playHole(pg, c.ev, hn);
        if (hi.mode !== 'aim') { rep.find('med', 'visual-no-address', 'hole never reached the address view', { where, numbers: hi }); continue; }
        // (5) tee view, and (2) the readouts at full-swing address on the course's first hole
        const ro = hn === holes[0] ? await pg.evaluate(() => { window.__tempo.updateHUD(true); return window.__vis.readouts(); }) : null;
        const teeImg = await groundView(pg, c, hn, 'tee', views, shot, photos);
        if (ro) { readoutFinding('full-swing address', c, hn, ro, teeImg); views.push({ kind: 'readouts', state: 'address', course: c.key, hole: hn, ro }); }
        // (4) power and pull readouts once, on the first hole played: the real gesture, a 115% pull (the game caps at 112%)
        if (!firstDone) { firstDone = true; await powerCheck(pg, c, hn, shot, views); }
        else {
          // (5) high view: a full drive from the tee, caught on its way down (the in-flight camera, as feedback 2)
          await pg.evaluate(() => { const T = window.__tempo, G = T.G, V = window.__vis; T.takeShot(1.0, 0, 1); let n = 0; while (n++ < 600 && !(G.ball.state === 'air' && G.ball.vy < -5)) V.tick(1); V.tick(10); });
        }
        await groundView(pg, c, hn, 'high', views, shot, null);
      }
      // (1) ball mark beside the ball at the next putt address, (2) putt readouts
      await markCheck(pg, c, holes, shot, views);
      // (3) divots: every course in the full run, the first in --quick
      if (!o.quick || c === courses[0]) await divotCheck(pg, c, holes[0], shot);
    } catch (e) { rep.error(c.key + ': ' + (e && e.stack || e)); }
    rep.metric('time_' + c.key + '_s', Math.round((Date.now() - tc) / 1000));
    console.log(c.key, Math.round((Date.now() - tc) / 1000) + ' s');
  }
  summarize(views, courses);
  if (!photos.any) rep.find('info', 'visual-ref-photos', 'no reference photos (put JPEGs in test/kit/ref/visual/photos/<course-key>/ to compare tee-view colours)', { where: path.relative(K.REPO, REFDIR) });
  rep.metric('page_errors', g.errs.slice(0, 20));
  if (g.errs.length) rep.find('med', 'visual-page-errors', g.errs.length + ' page errors during the run', { numbers: { first: g.errs.slice(0, 5) } });
  rep.metric('wall_s', Math.round((Date.now() - t0) / 1000));
  await g.close();
}

function loadPhotos() {
  const out = { any: false, by: {} };
  if (!fs.existsSync(REFDIR)) return out;
  for (const k of fs.readdirSync(REFDIR)) {
    const d = path.join(REFDIR, k); if (!fs.statSync(d).isDirectory()) continue;
    const f = fs.readdirSync(d).filter((n) => /\.jpe?g$/i.test(n)).map((n) => path.join(d, n)); if (f.length) { out.by[k] = f; out.any = true; }
  }
  return out;
}

// one ground view: measured frame (club, ball and tracer hidden), screenshot of that frame, bare-horizon and straight-edge checks
async function groundView(pg, c, hn, kind, views, shot, photos) {
  const where = c.name + ' ' + hn + ' (' + kind + ' view)';
  const m = await pg.evaluate(() => {
    const V = window.__vis, T = window.__tempo;
    for (const id of ['toast', 'banner']) { const e = document.getElementById(id); if (e) e.classList.remove('show'); }
    // the straight-edge frame: the same camera with the trees hidden too (low-poly cones and crowns are straight-edged)
    const J = V.grab(true, true, false, true), skyJ = V.skyline(J);
    const KK = window.__visK, segs = V.lines(J, skyJ, KK.EDGE_MAG, KK.HOUGH_MIN), thinSegs = V.lines(J, skyJ, KK.EDGE_MAG_THIN, KK.HOUGH_MIN_THIN).filter((s) => !s.vert && s.len >= KK.THIN_MIN);
    // the picture as played (club, ball and tracer hidden): the horizon band, the histogram and the screenshot
    const I = V.grab(true, true); V.img = I;
    const sky = V.skyline(I), band = V.band(I, sky);
    // painted tree shadows are long ellipses along the sun's direction (buildWorld's seeded azimuth): their sides are straight too
    const az = (() => { const sr = T.E.mulberry32(T.G.hole.cfg.seed ^ 0x51f3); return sr() * Math.PI * 2; })();
    for (const s of segs) { if (s.vert || s.len < window.__visK.SEG_MIN_SHORT) continue; s.sides = V.sides(s); const a = V.ground(s.a[0], s.a[1]), b = V.ground(s.b[0], s.b[1]); s.m = a && b ? Math.round(Math.hypot(a.x - b.x, a.z - b.z)) : null;
      if (a && b && s.m > 2) { let d = Math.abs(Math.atan2(b.x - a.x, b.z - a.z) - az) % Math.PI; d = Math.min(d, Math.PI - d); s.shadow = d < window.__visK.SHADOW_DEG * Math.PI / 180; } }
    for (const s of thinSegs) s.sides = V.sides(s);
    return { band, segs, thinSegs, shapes: V.shapes(), cam: window.__tempo.camera.position.toArray().map((v) => Math.round(v)), histo: V.histo(I) };
  });
  const img = await shot(c.key + '_h' + hn + '_' + kind + '.png');
  const long = m.segs.filter((s) => !s.vert && s.con >= SEG_CONTRAST && (s.len >= SEG_MIN || (s.len >= SEG_MIN_SHORT && s.m >= SEG_MIN_M)));
  // an edge between two different surfaces (tee box | rough, fairway | rough ...) is a drawn outline; one inside a surface is a
  // mowing stripe (by design) and is only counted in the numbers
  const label = (x) => x.replace(/ @.*/, ''), straight = long.filter((s) => s.sides && !s.shadow && !s.sides.includes('sky') && label(s.sides[0]) !== label(s.sides[1])), stripes = long.filter((s) => !s.shadow).length - straight.length, shadows = long.filter((s) => s.shadow).length;
  const thin = thinLines(m.thinSegs), dbl = doubleLines(thin);
  const v = { kind, course: c.key, hole: hn, img, hits: [], band: m.band, straight: straight.map(segOut), thin: thin.length, double: dbl.length, doubles: dbl.slice(0, 4), shapes: m.shapes };
  if (process.env.VISUAL_DEBUG) fs.appendFileSync(path.join(o.out, 'debug.jsonl'), JSON.stringify({ kind, course: c.key, hole: hn, band: m.band, segs: m.segs.filter((s) => !s.vert && s.len >= 30).map(segOut), thin: m.thinSegs.map(segOut), thinPairs: thin.length, dbl }) + '\n');
  views.push(v);
  // per-view results are gathered per course and check in summarize() (one finding each, with the worst view's picture)
  const vf = (sev, id, what, extra) => v.hits.push(Object.assign({ sev, id, what, where, hole: hn, kind }, extra));
  // (a) bare land under the horizon
  if (m.band) {
    const b = m.band, sev = b.bare >= BARE_MIN ? (b.tan >= BARE_TAN ? 'med' : 'low') : null;
    if (sev) vf(sev, 'visual-bare-horizon', 'bare land under the horizon: ' + Math.round(b.bare * 100) + '% of the band below the skyline is untextured ground past the course' + (b.tan > 0.5 ? ' (' + Math.round(b.tan * 100) + '% tan, median rgb(' + b.median.join(',') + '))' : ' (median rgb(' + b.median.join(',') + '))'), { where, img, score: b.bare, numbers: b });
  }
  // (b) straight edges
  const lim = kind === 'tee' ? STRAIGHT_TEE : STRAIGHT_HIGH, ns = straight.length, sev = ns >= lim[0] ? 'med' : ns >= lim[1] ? 'low' : null;
  if (sev) {
    const kinds = {}; for (const s of straight) { const k = s.sides.map((x) => x.replace(/ @.*/, '')).sort().join(' | '); kinds[k] = (kinds[k] || 0) + 1; }
    vf(sev, 'visual-straight-edges', ns + ' long straight colour edges in the drawn ground (' + Object.entries(kinds).map(([k, n]) => n + 'x ' + k).join('; ') + '), longest ' + Math.max(...straight.map((s) => s.len)) + ' px', { where, img, score: ns, numbers: { segments: straight.slice(0, 8).map(segOut), stripes, shadows, shapes: m.shapes } });
  }
  if (dbl.length) vf('low', 'visual-double-lines', dbl.length + ' pair(s) of thin straight parallel lines in the drawn ground (' + [...new Set(dbl.map((d) => d.sides.map((x) => x.replace(/ @.*/, '')).sort().join(' | ')))].join('; ') + ')', { where, img, score: dbl.length, numbers: { pairs: dbl.slice(0, 4), thinLines: thin.length } });
  // (6) reference photos
  if (photos && photos.by[c.key]) {
    const ds = [];
    for (const f of photos.by[c.key]) { const hh = await pg.evaluate((b) => window.__vis.photoHisto(b), fs.readFileSync(f).toString('base64')); ds.push({ photo: path.basename(f), d: K.r2(bhat(m.histo, hh)) }); }
    ds.sort((a, b) => a.d - b.d);
    rep.find(ds[0].d > REF_FAR ? 'low' : 'info', 'visual-ref-photo', 'tee view colour distance to the nearest reference photo ' + ds[0].d + ' (' + ds[0].photo + ')', { where, img, score: ds[0].d, numbers: { all: ds } });
  }
  return img;
}
const segOut = (s) => ({ sides: s.sides, shadow: s.shadow, len: s.len, m: s.m, con: s.con, deg: s.theta, a: s.a, b: s.b, cA: s.cA, cB: s.cB });
const bhat = (p, q) => { let s = 0; for (let i = 0; i < p.length; i++) s += Math.sqrt(p[i] * q[i]); return Math.sqrt(Math.max(0, 1 - s)); };
// a thin line: two segments within 2 deg, THIN_W px apart, opposite polarity, overlapping
function thinLines(segs) {
  const S = segs, out = [];
  for (let i = 0; i < S.length; i++) for (let j = i + 1; j < S.length; j++) {
    const a = S[i], b = S[j]; if (Math.min(Math.abs(a.theta - b.theta), 180 - Math.abs(a.theta - b.theta)) > 2) continue;
    const dr = Math.abs(a.rho - b.rho); if (dr < 1 || dr > THIN_W) continue;
    if (Math.sign(a.pol) === Math.sign(b.pol)) continue;
    out.push({ theta: a.theta, rho: (a.rho + b.rho) / 2, len: Math.min(a.len, b.len), a: a.a, b: a.b, sides: a.sides });
  }
  return out;
}
function doubleLines(th) {
  const out = [];
  for (let i = 0; i < th.length; i++) for (let j = i + 1; j < th.length; j++) {
    const a = th[i], b = th[j]; if (Math.min(Math.abs(a.theta - b.theta), 180 - Math.abs(a.theta - b.theta)) > 2) continue;
    const dr = Math.abs(a.rho - b.rho); if (dr < DOUBLE_GAP[0] || dr > DOUBLE_GAP[1]) continue;
    out.push({ deg: a.theta, gap: K.r1(dr), len: Math.min(a.len, b.len), a: a.a, b: a.b, sides: a.sides });
  }
  return out;
}

// (4) power over 100% with the real gesture; (2) readouts while pulling a full swing
async function powerCheck(pg, c, hn, shot, views) {
  const where = c.name + ' ' + hn;
  const p = await pg.evaluate(() => {
    const V = window.__vis, T = window.__tempo, G = T.G; G.club = V.clubIdx('DR'); T.setupClub(G.club); V.tick(30); T.snap(); V.tick(10);
    const r = V.pull(1.15); T.updateHUD(true); V.tick(1, true);
    const pc = document.getElementById('pwPct');
    return { pull: r, card: pc.textContent, over: pc.classList.contains('over'), ro: V.readouts() };
  });
  const imgPull = await shot(c.key + '_h' + hn + '_pull_full.png');
  readoutFinding('full-swing pull at ' + p.card, c, hn, p.ro, imgPull);
  views.push({ kind: 'readouts', state: 'pull', course: c.key, hole: hn, ro: p.ro });
  const f = await pg.evaluate(() => {
    const V = window.__vis, T = window.__tempo, G = T.G; const mode = V.flick();
    V.tick(20); const pw = document.getElementById('stPowerV'); const st = T.stats();
    let n = 0; while (n++ < 600 && !(G.ball.state === 'air' && G.ball.vy < -5)) V.tick(1); V.tick(10);
    return { mode, strip: pw.textContent, warn: pw.classList.contains('warn'), statPower: st && st.power };
  });
  const imgFl = await shot(c.key + '_h' + hn + '_flight_after_full_pull.png');
  const shownCard = parseFloat(p.card), shownStrip = parseFloat(f.strip);
  rep.metric('power', { pull: p.pull, card: p.card, strip: f.strip, statPower: f.statPower });
  if (shownCard > POWER_MAX_SHOWN) rep.find('med', 'visual-power-over-100', 'power card reads ' + p.card + ' at a full pull (pull ' + K.r2(p.pull.pull) + ' x swingLen; the cap is 1.12)', { where, img: imgPull, score: shownCard, numbers: { pull: p.pull, card: p.card, over: p.over } });
  if (shownStrip > POWER_MAX_SHOWN) rep.find('med', 'visual-power-over-100', 'flight strip reads POWER ' + f.strip + ' after a full pull', { where, img: imgFl, score: shownStrip, numbers: f });
  if (!(shownCard > POWER_MAX_SHOWN) && !(shownStrip > POWER_MAX_SHOWN)) rep.find('info', 'visual-power-over-100', 'power readouts stay at or under 100% (card ' + p.card + ', strip ' + f.strip + ')', { where, img: imgPull, numbers: { p, f } });
  // the flight frame doubles as this hole's high view: put the camera back on the descending ball (no change)
}

// (2) readouts: count, near-equal values, redundancy
function readoutFinding(state, c, hn, ro, img) {
  const where = c.name + ' ' + hn + ' (' + state + ')', issues = [];
  const live = ro.find((r) => r.id === 'pwPct'), club = ro.find((r) => r.id === 'clubCarry');
  if (live && club) issues.push('club button shows ' + club.text + ' next to the live ' + live.text);
  const toM = (r) => r.unit === 'yd' ? r.v * 0.9144 : r.unit === 'ft' ? r.v * 0.3048 : r.v;
  for (let i = 0; i < ro.length; i++) for (let j = i + 1; j < ro.length; j++) {
    const a = ro[i], b = ro[j]; if (a.unit !== b.unit || a.id === b.id) continue;
    const d = Math.abs(toM(a) - toM(b)) / Math.max(toM(a), toM(b), 1e-6);
    if (d > 0 && d <= NEAR_EQ) issues.push('"' + a.text + '" (' + a.id + ') and "' + b.text + '" (' + b.id + ') are ' + Math.round(d * 100) + '% apart and read as two answers to one question');
    if (d === 0) issues.push('"' + a.text + '" shown twice (' + a.id + ', ' + b.id + ')');
  }
  const n = ro.length, sev = n > READOUT_MAX ? 'med' : issues.length ? 'low' : 'info';
  const what = n + ' distance readouts at once: ' + ro.map((r) => r.text + ' [' + r.id + ']').join(', ') + (issues.length ? '. ' + issues.join('; ') : '');
  const f = rep.find(sev, 'visual-readouts', what, { where, img, score: n, numbers: { readouts: ro, issues } });
  return f;
}

// (1) ball mark beside the ball: approach shots that land hard on a green, then the next putt address, measured on screen
const MARK_DISTS = [40, 60, 90];
const MARK_TRY = (dist) => {
  const T = window.__tempo, G = T.G, E = T.E, V = window.__vis, h = G.hole;
  const markP = V.probe((m) => m.geometry.attributes.position.count === 33), markGeo = markP && markP.geometry;
  // a spot `dist` m short of the green on the hole line, on grass
  let p = null; for (const dd of [0, 6, -6, 12, -12]) { const q = h.pointAtS(Math.max(20, h.len - dist + dd)); const s = h.surface(q.x, q.z); if (s === E.S.FAIRWAY || s === E.S.ROUGH) { p = q; break; } }
  if (!p) return { dist, skip: 'no grass' };
  const aim = Math.atan2(h.pin.x - p.x, h.pin.z - p.z), lie = h.surface(p.x, p.z);
  // the longest club (down to LW) whose 50-100% swing lands on the green: a hard, steep landing that leaves a mark
  let pick = null;
  for (let ci = 5; ci <= 11 && !pick; ci++) { const cl = E.CLUBS[ci]; if (cl.fullCarry < dist * 0.8) continue; for (let k = 0.5; k <= 1.0 && !pick; k += 0.02) { const b = new E.Ball(), s = E.shotParams(cl, k, 0, lie, T.save().upg), ev = []; b.place(h, p.x, p.z); b.launch(s.speed, s.launch, aim, s.spin, 0); let n = 0; while (!b.landed && b.state === 'air' && n++ < 4000) b.step(h, E.DT, ev); if (h.surface(b.x, b.z) === E.S.GREEN && h.greenQ(b.x, b.z) < 0.7) pick = { ci, k }; } }
  if (!pick) return { dist, skip: 'no club lands on the green' };
  V.setBall(p.x, p.z, pick.ci); G.aim = aim; G.ballMarks = 0;
  T.takeShot(pick.k, 0, 1);
  V.toAim(2400);
  const marks = T.world.group.children.filter((m) => m.geometry === markGeo), mk = marks[marks.length - 1], shotClub = E.CLUBS[pick.ci].id;
  if (!mk || G.mode !== 'aim' || G.lie !== E.S.GREEN) return { dist, club: shotClub, k: pick.k, marks: marks.length, mode: G.mode, lie: G.lie, skip: !mk ? 'no mark' : 'ball not on the green at the next address' };
  return Object.assign({ dist, club: shotClub, k: Math.round(pick.k * 100) / 100 }, V.markMeasure(mk));
};

// the same mark with the ball come to rest just short of it, BESIDE_M from its centre and a little to the side (as the feedback picture)
const BESIDE_M = [0.09, 0.05], BESIDE_PIN_M = 5.8;   // 19 ft from the pin, as the picture
const MARK_BESIDE = (off) => {
  const T = window.__tempo, G = T.G, E = T.E, V = window.__vis, h = G.hole;
  const markP = V.probe((m) => m.geometry.attributes.position.count === 33), marks = T.world.group.children.filter((m) => m.geometry === markP.geometry), mk = marks[marks.length - 1];
  if (!mk) return { skip: 'no mark' };
  const p = mk.position, d = Math.hypot(h.pin.x - p.x, h.pin.z - p.z), ux = (h.pin.x - p.x) / d, uz = (h.pin.z - p.z) / d, x = p.x - ux * off[0] - uz * off[1], z = p.z - uz * off[0] + ux * off[1];
  if (h.surface(x, z) !== E.S.GREEN) return { skip: 'not green beside the mark' };
  V.setBall(x, z, V.clubIdx('PT')); T.snap(); V.tick(20); T.snap(); T.updateHUD(true);
  return Object.assign({ ok: true, constructed: true }, V.markMeasure(mk));
};
async function markCheck(pg, c, holes, shot, views) {
  let best = null, shotTaken = null;
  const tryAt = async (hn, dist) => { const r = await pg.evaluate(`(${MARK_TRY.toString()})(${dist})`); r.hole = hn; return r; };
  const tries = [];
  outer: for (const hn of holes.slice(0, 2)) {
    await K.playHole(pg, c.ev, hn);
    for (const d of MARK_DISTS) {
      const r = await tryAt(hn, d); tries.push({ hole: hn, dist: d, skip: r.skip, dm: r.dm && K.r2(r.dm), markPin: r.markPin && K.r1(r.markPin), nearBalls: r.nearBalls && K.r1(r.nearBalls), club: r.club });
      if (!r.ok || !r.screen.markOn) continue;
      if (!best || r.nearBalls < best.nearBalls) { best = r; shotTaken = null; }
      if (r === best) shotTaken = await shot(c.key + '_h' + hn + '_putt_address_mark.png');
      if (r.nearBalls <= MARK_NEAR_BALLS) break outer;
    }
  }
  rep.metric('mark_tries_' + c.key, tries);
  const where = c.name + (best ? ' ' + best.hole : '');
  if (!best) { rep.find('info', 'visual-mark-cup', 'no approach left a ball mark on screen with the ball on the green at the next address (' + tries.length + ' tries)', { where, numbers: { tries } }); return; }
  // put the page back on the best one when a later try moved on
  if (!shotTaken || tries[tries.length - 1].dist !== best.dist || tries[tries.length - 1].hole !== best.hole) { await K.playHole(pg, c.ev, best.hole); const r = await tryAt(best.hole, best.dist); if (r.ok) best = r; shotTaken = await shot(c.key + '_h' + best.hole + '_putt_address_mark.png'); }
  const m = best, s = m.screen, hn = m.hole;
  m.sizeRatio = K.r2(s.markD / Math.max(0.5, s.cupD)); m.darkRatio = K.r2(s.markC / Math.max(0.01, s.cupC)); m.nearBalls = K.r1(m.nearBalls); m.img = shotTaken;
  const cupLike = m.nearBalls <= MARK_NEAR_BALLS && m.sizeRatio >= MARK_SIZE_RATIO && m.darkRatio >= MARK_DARK_RATIO;
  const what = 'ball mark ' + K.r2(m.dm) + ' m (' + m.nearBalls + ' ball widths on screen) from the ball, ' + K.r1(s.markD) + ' px across vs the cup ' + K.r1(s.cupD) + ' px (x' + m.sizeRatio + '), contrast ' + K.r2(s.markC) + ' vs the cup ' + K.r2(s.cupC) + (s.cupC < 0.05 ? ' (the cup barely shows)' : ' (x' + m.darkRatio + ')') + '; pin ' + Math.round(m.pin * 3.281) + ' ft away; ' + m.club + ' from ' + m.dist + ' m';
  rep.find(cupLike ? 'med' : (m.sizeRatio >= MARK_SIZE_RATIO && m.darkRatio >= MARK_DARK_RATIO && m.nearBalls <= MARK_NEAR_BALLS * 3) ? 'low' : 'info', 'visual-mark-cup', (cupLike ? 'ball mark reads like a cup beside the ball: ' : 'nearest mark in play: ') + what, { where, img: m.img, score: m.sizeRatio * m.darkRatio, numbers: Object.assign({}, m, { tries }) });

  // (2) putt readouts at address, then while pulling a putt
  readoutFinding('putt address', c, hn, m.ro, m.img);
  views.push({ kind: 'readouts', state: 'putt address', course: c.key, hole: hn, ro: m.ro });
  const pp = await pg.evaluate(() => { const V = window.__vis, T = window.__tempo; V.pull(0.5); T.updateHUD(true); V.tick(1, true); return { card: document.getElementById('pwPct').textContent, ro: V.readouts() }; });
  const imgP = await shot(c.key + '_h' + hn + '_putt_pull.png');
  readoutFinding('pulling a putt (' + pp.card + ')', c, hn, pp.ro, imgP);
  views.push({ kind: 'readouts', state: 'putt pull', course: c.key, hole: hn, ro: pp.ro });
  await pg.evaluate(() => window.__vis.cancel());
  // the case in the feedback picture, made on purpose: the ball at rest just short of its own mark
  const src = tries.filter((t) => t.markPin != null).sort((x, y) => Math.abs(x.markPin - BESIDE_PIN_M) - Math.abs(y.markPin - BESIDE_PIN_M))[0];
  if (!src) return;
  await K.playHole(pg, c.ev, src.hole); await tryAt(src.hole, src.dist);
  const z = await pg.evaluate(`(${MARK_BESIDE.toString()})(${JSON.stringify(BESIDE_M)})`);
  if (z.ok) {
    const zs = z.screen; z.sizeRatio = K.r2(zs.markD / Math.max(0.5, zs.cupD)); z.darkRatio = K.r2(zs.markC / Math.max(0.01, zs.cupC)); z.nearBalls = K.r1(z.nearBalls);
    z.img = await shot(c.key + '_h' + src.hole + '_mark_beside_ball.png');
    const like = zs.markOn && z.nearBalls <= MARK_NEAR_BALLS && z.sizeRatio >= MARK_SIZE_RATIO && z.darkRatio >= MARK_DARK_RATIO;
    rep.find(like ? 'med' : 'info', 'visual-mark-cup-beside', (like ? 'a ball at rest by its own mark shows a second cup: ' : 'ball at rest by its own mark: ') + 'mark ' + K.r1(zs.markD) + ' px across (x' + z.sizeRatio + ' the cup ' + K.r1(zs.cupD) + ' px), contrast ' + K.r2(zs.markC) + (zs.cupC < 0.05 ? ' while the cup itself barely shows (' + K.r2(zs.cupC) + ': its rim and the flagstick base are about as light as the green), ' : ' (x' + z.darkRatio + ' the cup ' + K.r2(zs.cupC) + '), ') + z.nearBalls + ' ball widths from the ball; pin ' + Math.round(z.pin * 3.281) + ' ft (constructed: ball placed ' + BESIDE_M[0] + ' m short of the mark)', { where: c.name + ' ' + src.hole, img: z.img, score: z.sizeRatio * z.darkRatio, numbers: z });
  } else rep.metric('mark_beside_' + c.key, z);
}

// (3) divots: three iron shots from the fairway, then a close look
async function divotCheck(pg, c, hn, shot) {
  await K.playHole(pg, c.ev, hn);
  const r = await pg.evaluate(() => {
    const T = window.__tempo, G = T.G, E = T.E, V = window.__vis, h = G.hole;
    const dp = V.probe((m) => m.material && m.material.color && m.material.color.getHex() === 0x5a4630), geo = dp && dp.geometry;
    let p = null; for (let s = h.len * 0.45; s < h.len * 0.8 && !p; s += 6) { const q = h.pointAtS(s); if (h.surface(q.x, q.z) === E.S.FAIRWAY && h.surface(q.x + 3, q.z) === E.S.FAIRWAY) p = q; }
    if (!p) return { skip: 'no fairway' };
    const shots = [];
    for (const [ci, dx] of [[V.clubIdx('7I'), -1.2], [V.clubIdx('9I'), 0], [V.clubIdx('5I'), 1.2]]) {
      V.setBall(p.x + dx, p.z, ci); G.lie = E.S.FAIRWAY; T.takeShot(0.9, 0, 1); V.tick(12); shots.push(G.club);
    }
    const dv = T.world.group.children.filter((m) => m.geometry === geo);
    if (!dv.length) return { skip: 'no divot', shots };
    // the next address view: how big is a divot there
    V.setBall(p.x, p.z - 0.5, V.clubIdx('7I'));
    const d0 = dv[1] || dv[0], pxAddr = 2 * d0.scale.z * V.pxPerM(d0.position.x, d0.position.y, d0.position.z);
    // close in: 1.8 m behind and 1.1 m up (about 2.1 m away), looking at the middle divot
    for (const id of ['toast', 'banner']) { const e = document.getElementById(id); if (e) e.classList.remove('show'); }
    const cam = T.camera, aim = d0.rotation.y; cam.position.set(d0.position.x - Math.sin(aim) * 1.8, d0.position.y + 1.1, d0.position.z - Math.cos(aim) * 1.8); cam.lookAt(d0.position); cam.updateMatrixWorld();
    const I = V.grab(true, true);
    const each = dv.map((m) => {
      const c0 = V.proj(m.position.x, m.position.y, m.position.z), poly = [];
      for (let a = 0; a < 28; a++) { const v = new THREE.Vector3(Math.sin(a / 28 * 6.2832), 0, Math.cos(a / 28 * 6.2832)); m.localToWorld(v); poly.push(V.proj(v.x, v.y, v.z).slice(0, 2)); }
      const inPoly = poly.map(([x, y]) => [c0[0] + (x - c0[0]) * 0.8, c0[1] + (y - c0[1]) * 0.8]), inner = V.polyStats(I, inPoly, c0), ring = V.polyStats(I, poly, c0, [1.3, 1.9]);
      // the share of the outline's inside that is drawn divot-dark (a flat disc on a slope sinks partly under the turf), and the fill spread there
      const cut = (inner.mean + ring.mean) / 2, dark = V.polyStats(I, inPoly, c0, null, (v) => v < cut);
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const [x, y] of poly) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      return { onScreen: c0[2] < 1 && c0[0] > 0 && c0[1] > 0 && c0[0] < T.size().VW && c0[1] < T.size().VH, center: c0.slice(0, 2).map(Math.round), wPx: Math.round(x1 - x0), hPx: Math.round(y1 - y0), sizeM: [m.scale.x * 2, m.scale.z * 2].map((v) => Math.round(v * 100) / 100), aspect: Math.round(m.scale.z / m.scale.x * 100) / 100,
        contrast: 1 - dark.mean / ring.mean, fillStd: dark.std, coverage: dark.n / Math.max(1, inner.n), soft: V.soft(I, poly, c0), sides: m.geometry.attributes.position.count - 2, relief: (m.geometry.computeBoundingBox(), m.geometry.boundingBox.max.y - m.geometry.boundingBox.min.y) };
    });
    return { n: dv.length, pxAddr, each };
  });
  const where = c.name + ' ' + hn;
  if (r.skip) { rep.find('info', 'visual-divot', 'divot check skipped: ' + r.skip, { where }); return; }
  const img = await shot(c.key + '_h' + hn + '_divot_close.png');
  const on = r.each.filter((d) => d.onScreen && d.wPx > 6 && d.coverage != null);
  const med = (a) => a.slice().sort((x, y) => x - y)[a.length >> 1];
  const con = med(on.map((d) => d.contrast)), soft = med(on.map((d) => d.soft)), fill = med(on.map((d) => d.fillStd)), relief = Math.max(...r.each.map((d) => d.relief)), cov = Math.min(...on.map((d) => d.coverage));
  const nums = { divots: r.n, contrast: K.r2(con), soft: K.r2(soft), fillStd: K.r2(fill * 1000) / 1000, coverage: K.r2(cov), relief, sides: r.each[0].sides, sizeM: r.each.map((d) => d.sizeM), aspect: r.each[0].aspect, pxAtAddress: K.r1(r.pxAddr), each: r.each };
  if (!on.length || con < DIVOT_MIN_CONTRAST) rep.find('med', 'visual-divot-invisible', 'divots barely show: contrast ' + K.r2(con) + ' against the turf (min ' + DIVOT_MIN_CONTRAST + ')', { where, img, numbers: nums });
  else if (soft < DIVOT_SOFT && fill < DIVOT_FILL_STD && relief < 0.002) rep.find('med', 'visual-divot-sticker', 'divots read as flat stickers: one flat ' + r.each[0].sides + '-sided ' + nums.aspect + ':1 ellipse, hard outline (edge ' + K.r2(soft) + ' of the radius, < ' + DIVOT_SOFT + '), uniform fill (std ' + nums.fillStd + '), no relief; contrast ' + K.r2(con), { where, img, score: con, numbers: nums });
  else rep.find('info', 'visual-divot', 'divot contrast ' + K.r2(con) + ', edge ' + K.r2(soft) + ', fill std ' + nums.fillStd, { where, img, numbers: nums });
  if (on.length && cov < DIVOT_MIN_COVER) rep.find('low', 'visual-divot-buried', 'a divot is partly under the turf: only ' + Math.round(cov * 100) + '% of its outline is drawn (a flat disc laid on a slope)', { where, img, numbers: nums });
  if (r.pxAddr < DIVOT_MIN_PX) rep.find('low', 'visual-divot-small', 'a divot is ' + K.r1(r.pxAddr) + ' px long from the next address view', { where, img, numbers: nums });
}

// per course summary of the ground metrics (info), so a later round can compare
// one finding per course, view kind and check: how many views hit it, the holes, and the worst view (its picture and numbers)
const AGG = { 'visual-bare-horizon': 'bare land under the horizon', 'visual-straight-edges': 'straight outlines in the drawn ground', 'visual-double-lines': 'thin straight double lines' };
function aggregate(hits, name, kind, nViews) {
  const out = [];
  for (const id of Object.keys(AGG)) {
    const h = hits.filter((x) => x.id === id); if (!h.length) continue;
    h.sort((a, b) => K.SEV[b.sev] - K.SEV[a.sev] || (b.score || 0) - (a.score || 0));
    const w = h[0], holes = h.map((x) => x.hole).sort((a, b) => a - b), nMed = h.filter((x) => x.sev === 'med').length;
    out.push({ sev: w.sev, id, where: name + ' (' + kind + ' views)', img: w.img, score: h.length / nViews,
      what: AGG[id] + ' on ' + h.length + ' of ' + nViews + ' ' + kind + ' views' + (nMed && nMed < h.length ? ' (' + nMed + ' med)' : '') + ', holes ' + holes.join(',') + '. Worst, hole ' + w.hole + ': ' + w.what,
      numbers: { views: nViews, hits: h.map((x) => ({ hole: x.hole, sev: x.sev, score: x.score, img: x.img })), worst: w.numbers } });
  }
  return out;
}
function summarize(views, courses) {
  for (const c of courses) {
    for (const kind of ['tee', 'high']) { const vs = views.filter((v) => v.course === c.key && v.kind === kind && v.band); if (vs.length) for (const f of aggregate([].concat(...vs.map((v) => v.hits)), c.name, kind, vs.length)) rep.find(f.sev, f.id, f.what, f); }
    const vs = views.filter((v) => v.course === c.key && v.band);
    if (!vs.length) continue;
    const by = (k) => vs.filter((v) => v.kind === k);
    const s = {};
    for (const k of ['tee', 'high']) { const a = by(k); if (!a.length) continue; s[k] = { views: a.length, bareMean: K.r2(K.mean(a.map((v) => v.band.bare))), bareMax: K.r2(Math.max(...a.map((v) => v.band.bare))), straightMean: K.r1(K.mean(a.map((v) => v.straight.length))), straightMax: Math.max(...a.map((v) => v.straight.length)), doubleViews: a.filter((v) => v.double).length }; }
    const sh = vs.filter((v) => v.shapes).map((v) => v.shapes);
    if (sh.length) s.painted = { rectTeesPerHole: K.r1(K.mean(sh.map((x) => x.rectTees))), teesAheadPerHole: K.r1(K.mean(sh.map((x) => x.aheadTees))), fairSlivers: sh.reduce((a, x) => a + x.slivers, 0), longFairEdges: sh.reduce((a, x) => a + x.longFairEdges, 0) };
    rep.metric('ground_' + c.key, s);
    rep.find('info', 'visual-ground-summary', 'tee views: bare band ' + (s.tee ? s.tee.bareMean : '-') + ' mean / ' + (s.tee ? s.tee.bareMax : '-') + ' max, straight edges ' + (s.tee ? s.tee.straightMean : '-') + ' mean; high views: bare ' + (s.high ? s.high.bareMean : '-') + ' / ' + (s.high ? s.high.bareMax : '-') + ', straight ' + (s.high ? s.high.straightMean : '-') + (s.painted ? '; painted per hole: ' + s.painted.rectTeesPerHole + ' rectangular tee boxes (' + s.painted.teesAheadPerHole + ' over 25 m from the tee), ' + s.painted.fairSlivers + ' fairway slivers under 4 m wide' : ''), { where: c.name, numbers: s });
  }
}

if (require.main === module) main().then(() => rep.write()).catch((e) => { rep.error(e); rep.write(); process.exitCode = 1; });
module.exports = { aggregate };
