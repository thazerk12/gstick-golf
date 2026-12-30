/* Tempo Golf — engine: course generation + ball physics (no rendering) */
(function (root) {
  'use strict';

  const G = 9.81, BALL_R = 0.02135, CUP_R = 0.0675, M2YD = 1.0936133;   // cup 1.25x regulation (round 4)
  // round 8: on the green the ball is drawn BALL_GREEN_K x real (round 7), so the cup check uses the same ball, GREEN_R.
  // CUP: how much of that ball must have dropped below the rim, as a share of GREEN_R, when it gets back to the cup's edge:
  // nothing at `gentle` m/s or slower (it topples in), rising to `need` at `firm` m/s; faster than `max` it always rides out
  const BALL_GREEN_K = 1.25, GREEN_R = BALL_R * BALL_GREEN_K;
  // Beta 1 gate (Taylor, Dec 29: "if ball is center cup and not going toooo fast it should drop"): a ball whose track crosses the
  // cup within centre x the cup's radius of its middle, at centreV m/s or slower when it gets there, drops; lip-outs are left to edge
  // hits and fast balls
  // Beta 1.2 (Taylor: "some putts that are dead on are still lipping out when they don't need to"): centre 0.75 -> 0.85, centreV 1.85 -> 2.2
  const CUP = { gentle: 1.0, firm: 1.6, need: 0.7, max: 2.05, centre: 0.85, centreV: 2.2 };
  // round 20: the ball at the lip: the wait t0..t1 s (real golf allows ~10 s), the drop chance k x the share of the ball over the cup,
  // the nudge (m/s) it topples in with
  const LIP = { t0: 0.5, t1: 1.5, k: 1, nudge: 0.08 };
  // round 33: ground off the course on a real course (realHole's offCourse): ds, dO the (s, o) grid's steps along and across the line
  // of play (m); a cliff top is where the ground falls `drop` m within `run` m; past it, ground more than `face` m below the top is off
  // the course until it climbs back up, when that stretch gets `deep` m below both the top and the line of play (or, `beachH`, under
  // 1.6 m and `beachDrop` m below both: the beach under the bluffs); `edge`: m inside the survey's edge; `still`: a ball rolling slower
  // than this (m/s) on such ground stops there (it crept down cliff faces for the 40 s time-out)
  // below, belowOut: (Beta 1 gate) ground more than `below` m under the line of play beside it and at least `belowOut` m out from it is
  // down a canyon wall too, however gradual the wall (Torrey's canyon sides fall 20-30 m at 25-30 degrees, under the cliff test's 6 m in 10)
  const OFF = { ds: 2, dO: 2, run: 10, drop: 6, face: 2, deep: 8, beachH: 1.6, beachDrop: 3, chasm: 80, span: 12, edge: 4, still: 0.25, below: 18, belowOut: 15,
    sea: ['pebble-beach', 'cypress-point', 'torrey-south', 'torrey-north'] };   // sea: the courses with a beach under bluffs (the beach rule)
  const RHO = 1.225, AREA = Math.PI * BALL_R * BALL_R, MASS = 0.04593;
  const KAIR = 0.5 * RHO * AREA / MASS;
  const RPM = 2 * Math.PI / 60;
  const DT = 1 / 240;

  const S = { TEE: 0, FAIRWAY: 1, ROUGH: 2, SAND: 3, GREEN: 4, FRINGE: 5, WATER: 6, OB: 7 };
  const SURF_NAMES = ['Tee', 'Fairway', 'Rough', 'Bunker', 'Green', 'Fringe', 'Water', 'Out of bounds'];
  // e: restitution, mu: impact friction, turf: tangential loss per hard landing,
  // roll: rolling resistance (x g), grip: how much backspin bites,
  // ls/lsp/ld: lie effect on next shot (speed, spin, random deviation)
  const SP = [
    { e: 0.34, mu: 0.55, turf: 0.45, roll: 0.125, grip: 1.3, ls: 1.00, lsp: 1.00, ld: 0.00 }, // tee (round 16.2: mu 0.42 -> 0.55, see fairway)
    { e: 0.34, mu: 0.55, turf: 0.45, roll: 0.125, grip: 1.3, ls: 1.00, lsp: 1.00, ld: 0.00 }, // fairway (round 16.2: mu 0.42 -> 0.55: part-swing wedges ran 10-17 m)
    { e: 0.18, mu: 0.60, turf: 0.62, roll: 0.30, rollV: 0.035, grip: 0.3, ls: 0.84, lsp: 0.50, ld: 0.13 }, // rough (round 16.2: long grass drags harder the faster the ball goes: 0.30 + 0.035 per m/s, was a flat 0.42)
    { e: 0.04, mu: 0.90, turf: 0.92, roll: 1.80, grip: 0.1, ls: 0.62, lsp: 0.55, ld: 0.20 }, // sand
    { e: 0.30, mu: 0.90, turf: 0.52, roll: 0.050, grip: 1.75, ls: 1.00, lsp: 1.00, ld: 0.00 }, // green (round 4: more bounce, less grab; Beta 1.2, Taylor: "if I hit an approach shot, it's hard to keep it on the green": e 0.38 -> 0.30, turf 0.45 -> 0.52, grip 1.45 -> 1.75, a struck iron checks sooner)
    { e: 0.24, mu: 0.80, turf: 0.45, roll: 0.15, grip: 1.2, ls: 0.97, lsp: 0.90, ld: 0.02 }, // fringe (round 16.2: 0.17 -> 0.15, a collar about stimp 7)
    { e: 0, mu: 1, turf: 1, roll: 5, grip: 0, ls: 0.5, lsp: 0.5, ld: 0.3 }, // water
    { e: 0.18, mu: 0.60, turf: 0.62, roll: 0.30, rollV: 0.035, grip: 0.3, ls: 0.84, lsp: 0.50, ld: 0.13 }, // ob
  ];

  // carry targets (yards) at 100% power; speeds are calibrated at load
  const CLUBS = [
    { id: 'DR', name: 'Driver', carry: 245, loft: 12.0, spin: 2600, dev: 1.00, curve: 1.15 },
    { id: '3W', name: '3 Wood', carry: 226, loft: 13.0, spin: 3400, dev: 0.95, curve: 1.05 },
    { id: '4H', name: '4 Hybrid', carry: 206, loft: 15.0, spin: 4200, dev: 0.90, curve: 0.95 },
    { id: '5I', name: '5 Iron', carry: 191, loft: 16.0, spin: 5000, dev: 0.85, curve: 0.90 },
    { id: '6I', name: '6 Iron', carry: 178, loft: 18.0, spin: 5800, dev: 0.82, curve: 0.85 },
    { id: '7I', name: '7 Iron', carry: 165, loft: 20.0, spin: 6600, dev: 0.80, curve: 0.80 },
    { id: '8I', name: '8 Iron', carry: 152, loft: 22.5, spin: 7400, dev: 0.78, curve: 0.75 },
    { id: '9I', name: '9 Iron', carry: 138, loft: 25.5, spin: 8100, dev: 0.75, curve: 0.70 },
    { id: 'PW', name: 'Pitching Wedge', carry: 124, loft: 29.0, spin: 8800, dev: 0.72, curve: 0.62 },
    { id: 'GW', name: 'Gap Wedge', carry: 107, loft: 33.0, spin: 9300, dev: 0.70, curve: 0.55 },
    { id: 'SW', name: 'Sand Wedge', carry: 88, loft: 38.0, spin: 9700, dev: 0.70, curve: 0.50, sand: true },
    { id: 'LW', name: 'Lob Wedge', carry: 68, loft: 44.0, spin: 10000, dev: 0.70, curve: 0.45, sand: true },
    { id: 'PT', name: 'Putter', putter: true },
  ];

  /* ---------- utils ---------- */
  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      let t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function hashStr(s) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const lerp = (a, b, t) => a + (b - a) * t;
  function smoothstep(a, b, x) { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }

  // smooth value noise (quintic fade => continuous slopes)
  function makeNoise(rand) {
    const perm = new Uint16Array(512), vals = new Float32Array(256);
    const p = []; for (let i = 0; i < 256; i++) { p.push(i); vals[i] = rand() * 2 - 1; }
    for (let i = 255; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); const t = p[i]; p[i] = p[j]; p[j] = t; }
    for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
    return function (x, y) {
      const xi = Math.floor(x), yi = Math.floor(y);
      const xf = x - xi, yf = y - yi;
      const u = xf * xf * xf * (xf * (xf * 6 - 15) + 10);
      const v = yf * yf * yf * (yf * (yf * 6 - 15) + 10);
      const X = xi & 255, Y = yi & 255;
      const a = vals[perm[perm[X] + Y]], b = vals[perm[perm[X + 1] + Y]];
      const c = vals[perm[perm[X] + Y + 1]], d = vals[perm[perm[X + 1] + Y + 1]];
      return lerp(lerp(a, b, u), lerp(c, d, u), v);
    };
  }

  /* ---------- themes / courses ---------- */
  const COURSES = [
    { key: 'meadow', name: 'Willow Creek', hills: 6, dunes: 0.25, teeElev: 3, trees: 1.0, water: 1.0 },
    { key: 'links', name: 'Saltmarsh Links', hills: 3.2, dunes: 1.1, teeElev: 2, trees: 0.25, water: 0.8 },
    { key: 'desert', name: 'Red Mesa', hills: 5, dunes: 0.6, teeElev: 6, trees: 0.45, water: 0.7 },
    { key: 'autumn', name: 'Pinecrest', hills: 10, dunes: 0.3, teeElev: 8, trees: 1.35, water: 0.9 },
    { key: 'augusta', name: 'Augusta National', real: true },   // round 8: the 18 real holes (augusta.js, realHole below)
    // round 11: six more real courses, each in its own file under courses/ (loaded when first played; `par` for the tour list
    // before then). Append only: a save stores the course by its index here
    { key: 'pebble-beach', name: 'Pebble Beach', real: true, par: 72, file: 'courses/pebble-beach.js' },
    { key: 'cypress-point', name: 'Cypress Point', real: true, par: 72, file: 'courses/cypress-point.js' },
    { key: 'torrey-south', name: 'Torrey Pines South', real: true, par: 72, file: 'courses/torrey-south.js' },
    // greenK: the greens' slopes at this share of the survey's (round 11: the 2014 survey predates the 2016 rebuild of the North
    // greens, and several of its greens are steeper than a green can be at stimp 11)
    { key: 'torrey-north', name: 'Torrey Pines North', real: true, par: 72, greenK: 0.5, file: 'courses/torrey-north.js' },
    { key: 'sawgrass-stadium', name: 'TPC Sawgrass', real: true, par: 72, file: 'courses/sawgrass-stadium.js' },
    { key: 'old-course', name: 'The Old Course', real: true, par: 72, file: 'courses/old-course.js' },
    // round 13: nine more real courses, same way (append only). The Little Course is nine par 3s, the tutorial-sized course:
    // its event is tier 1 with a cut of +4 (`tier`, `cut`; the others take the real-course defaults, tier 6 and +8)
    { key: 'little-course', name: 'The Little Course', real: true, par: 27, tier: 1, cut: 4, file: 'courses/little-course.js' },
    { key: 'legends-north', name: 'Legends North', real: true, par: 72, file: 'courses/legends-north.js' },
    { key: 'legends-south', name: 'Legends South', real: true, par: 71, file: 'courses/legends-south.js' },
    { key: 'franklin-bridge', name: 'Franklin Bridge', real: true, par: 70, file: 'courses/franklin-bridge.js' },
    { key: 'grey-oaks-palm', name: 'Grey Oaks Palm', real: true, par: 72, file: 'courses/grey-oaks-palm.js' },
    { key: 'sage-valley', name: 'Sage Valley', real: true, par: 72, file: 'courses/sage-valley.js' },
    { key: 'santaluz', name: 'Santaluz', real: true, par: 71, file: 'courses/santaluz.js' },
    // Royal Melbourne: no lidar there, so its ground is a 30 m elevation model, and its greens come out as tilted planes up to 14%;
    // greenK 0.4 brings the steepest to Augusta's steepest (about 5.5%)
    { key: 'royal-melbourne-west', name: 'Royal Melbourne West', real: true, par: 72, greenK: 0.4, file: 'courses/royal-melbourne-west.js' },
    { key: 'royal-melbourne-composite', name: 'Royal Melbourne Composite', real: true, par: 72, greenK: 0.4, file: 'courses/royal-melbourne-composite.js' },
  ];
  const REAL = 4, REAL_TIER = 6;
  const isReal = (idx) => !!(COURSES[idx] && COURSES[idx].real);
  // a real course's data: Augusta from augusta.js (window.AugustaData), the others from window.RealCourses[key]; in Node, required
  const realData = (idx) => {
    const C = COURSES[idx];
    if (C.key === 'augusta') return root.AugustaData || (typeof require === 'function' ? (root.AugustaData = require('./augusta.js')) : null);
    const RC = root.RealCourses || (root.RealCourses = {});
    if (!RC[C.key] && typeof require === 'function' && typeof window === 'undefined') RC[C.key] = require('./' + C.file);
    return RC[C.key] || null;
  };
  const realReady = (idx) => !isReal(idx) || !!(COURSES[idx].key === 'augusta' ? root.AugustaData : root.RealCourses && root.RealCourses[COURSES[idx].key]);

  const PAR_PATTERNS = [
    [4, 3, 5, 4, 3, 4], [4, 4, 3, 5, 3, 4], [5, 4, 3, 4, 4, 3], [4, 3, 4, 5, 4, 3],
    [3, 4, 5, 3, 4, 4], [4, 5, 3, 4, 3, 4],
  ];

  function makeRound(seedStr, tier, courseIdx) {
    if (isReal(courseIdx)) {
      const H = realData(courseIdx).holes;
      const holes = H.map((h, i) => ({ seed: hashStr(seedStr + ':h' + i), par: h.par, tier, course: courseIdx, index: i }));
      return { seedStr, tier, course: courseIdx, holes, par: H.reduce((a, h) => a + h.par, 0) };
    }
    const rand = mulberry32(hashStr(seedStr));
    const pars = PAR_PATTERNS[Math.floor(rand() * PAR_PATTERNS.length)].slice();
    const holes = pars.map((par, i) => ({
      seed: hashStr(seedStr + ':h' + i), par, tier, course: courseIdx, index: i,
    }));
    return { seedStr, tier, course: courseIdx, holes, par: pars.reduce((a, b) => a + b, 0) };
  }

  /* ---------- hole generation ---------- */
  const GREEN_K = 0.7;   // round 8: greens 30% smaller across
  // Beta 1.2 (Taylor, Dec 29: "Greens also roll really fast across the board"): the real courses' green speed was 11 everywhere.
  // Now about 1.5 slower on average and rising through the tour, from 7.5 at the Little Course to 10.8 at Augusta (links a little slower)
  const REAL_STIMP = { 'little-course': 7.5, 'franklin-bridge': 8, 'legends-north': 8.3, 'legends-south': 8.3, 'grey-oaks-palm': 8.6, santaluz: 8.8,
    'sage-valley': 9.2, 'torrey-north': 9.5, 'torrey-south': 9.6, 'royal-melbourne-west': 9.8, 'royal-melbourne-composite': 9.9, 'sawgrass-stadium': 10.2,
    'old-course': 9.4, 'pebble-beach': 10.2, 'cypress-point': 10.2, augusta: 10.8 };
  function buildHole(cfg) {
    if (isReal(cfg.course)) return realHole(cfg);
    const rand = mulberry32(cfg.seed);
    const tier = cfg.tier, par = cfg.par;
    const C = COURSES[cfg.course];
    const tf = clamp((tier - 1) / 8, 0, 1); // 0..1 difficulty
    // career round: the driving range (cfg.range): one long, wide, straight, nearly flat fairway, no sand, water or wind, and trees
    // only well off to the sides. The game puts its yardage flags along the line (game.js, "driving range")
    const RG = !!cfg.range, RF = RG ? 0.06 : 1;

    const n1 = makeNoise(rand), n2 = makeNoise(rand), n3 = makeNoise(rand);
    const ox = rand() * 100, oz = rand() * 100;

    // length
    let yds;
    if (par === 3) yds = 125 + rand() * 70 + tf * 25;
    else if (par === 4) yds = 330 + rand() * 85 + tf * 45;
    else yds = 480 + rand() * 60 + tf * 40;
    if (RG) yds = 400;   // driving range: room for the longest drive and its roll
    const len = yds / M2YD;

    // centerline: quadratic bezier tee -> green
    const dogSign = rand() < 0.5 ? -1 : 1;
    const dogAmt = RG ? 0 : par === 3 ? 0 : (rand() < 0.75 ? (0.05 + rand() * 0.13) : 0) * len;
    const gx = RG ? 0 : (par === 3 ? (rand() - 0.5) * 0.12 : dogSign * (0.02 + rand() * 0.1)) * len;
    const P1x = dogSign * dogAmt * 1.6, P1z = len * (0.5 + rand() * 0.15);
    const gzApprox = len;
    const pts = []; // {x,z,s}
    const NSEG = 96;
    let sAcc = 0, px = 0, pz = 0;
    for (let i = 0; i <= NSEG; i++) {
      const t = i / NSEG, mt = 1 - t;
      const x = 2 * mt * t * P1x + t * t * gx;
      const z = 2 * mt * t * P1z + t * t * gzApprox;
      if (i > 0) sAcc += Math.hypot(x - px, z - pz);
      pts.push({ x, z, s: sAcc }); px = x; pz = z;
    }
    // rescale so arc length == len
    const k = len / sAcc;
    for (const p of pts) { p.x *= k; p.z *= k; p.s *= k; }
    const Ls = len;
    const green = { x: pts[NSEG].x, z: pts[NSEG].z };

    // widths
    const W = RG ? 42 : clamp(25 - tf * 10, 14, 25) * (C.key === 'links' ? 1.15 : 1);
    const fwPhase = rand() * 6.28;
    const fwStart = RG ? 12 : par === 3 ? Ls - 32 : clamp(Ls * 0.27, 85, 150);
    const obDist = RG ? W + 90 : W + 46 - tf * 6;

    // green shape
    const gr = clamp(13.5 - tf * 3.2 + rand() * 3, 9, 17);
    // round 8: the green is GREEN_K x as far across as the footprint the hole was laid out around (grx0, grz0). The ground, bunkers,
    // water, trees and fairway still use the footprint, so only the putting surface (and its fringe and pin) changed
    const grx0 = gr, grz0 = gr * (1.05 + rand() * 0.3);
    const grx = grx0 * GREEN_K, grz = grz0 * GREEN_K;
    const grot = Math.atan2(green.x - pts[NSEG - 6].x, green.z - pts[NSEG - 6].z) + (rand() - 0.5) * 0.6;
    const gc = Math.cos(grot), gs = Math.sin(grot);
    const fringeW = 1.8;
    const footEdge = 1 + fringeW / Math.min(grx0, grz0);   // the footprint's collar

    // segment geometry helpers
    function centerInfo(x, z, out) {
      let best = 1e18, bs = 0, bside = 1;
      for (let i = 0; i < NSEG; i++) {
        const a = pts[i], b = pts[i + 1];
        const dx = b.x - a.x, dz = b.z - a.z;
        const l2 = dx * dx + dz * dz;
        let t = ((x - a.x) * dx + (z - a.z) * dz) / l2;
        if (i === 0 && t < 0) { /* extend behind tee */ } else if (i === NSEG - 1 && t > 1) { /* extend past green */ } else t = clamp(t, 0, 1);
        const qx = a.x + dx * t, qz = a.z + dz * t;
        const ddx = x - qx, ddz = z - qz;
        const d2 = ddx * ddx + ddz * ddz;
        if (d2 < best) {
          best = d2; bs = a.s + t * Math.sqrt(l2);
          bside = (dx * ddz - dz * ddx) > 0 ? -1 : 1;
        }
      }
      out.d = Math.sqrt(best); out.s = bs; out.side = bside;
      return out;
    }

    function fwHalf(s) {
      if (s < fwStart || s > Ls + 2) return 0;
      if (RG) return W * Math.sqrt(clamp((s - fwStart) / 14, 0, 1));
      let w = W * (1 + 0.16 * Math.sin(s * 0.024 + fwPhase));
      if (par === 3) w = Math.min(w * 0.55, grx0 * 0.8);
      if (s > Ls - 70 && par !== 3) w *= lerp(1, 0.72, smoothstep(Ls - 70, Ls - 20, s));
      const st = clamp((s - fwStart) / 14, 0, 1);
      return w * Math.sqrt(st);
    }

    // hazards ---------------------------------------------------
    const bunkers = [], ponds = [];
    function pointAtS(s) {
      s = clamp(s, 0, Ls);
      for (let i = 0; i < NSEG; i++) {
        if (pts[i + 1].s >= s) {
          const a = pts[i], b = pts[i + 1];
          const t = (s - a.s) / (b.s - a.s || 1);
          const x = lerp(a.x, b.x, t), z = lerp(a.z, b.z, t);
          const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1;
          return { x, z, tx: dx / l, tz: dz / l, nx: dz / l, nz: -dx / l };
        }
      }
      const a = pts[NSEG - 1], b = pts[NSEG];
      const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1;
      return { x: b.x, z: b.z, tx: dx / l, tz: dz / l, nx: dz / l, nz: -dx / l };
    }

    // greenside bunkers
    const nGB = RG ? 0 : 1 + Math.floor(rand() * (2 + tf * 1.5));
    const frontAng = Math.atan2(-(green.x - pts[NSEG - 8].x), -(green.z - pts[NSEG - 8].z));
    for (let i = 0; i < nGB; i++) {
      // angle around green avoiding dead-front opening (+-25deg) unless hard
      let ang = frontAng + (rand() < 0.5 ? -1 : 1) * (0.55 + rand() * 1.9);
      if (tf > 0.5 && i === 0 && rand() < 0.5) ang = frontAng + (rand() - 0.5) * 0.4;
      const rr = Math.max(grx0, grz0) + 3.5 + rand() * 2.5;
      bunkers.push({
        x: green.x + Math.sin(ang) * rr, z: green.z + Math.cos(ang) * rr,
        rx: 4 + rand() * 3, rz: 2.5 + rand() * 2.2, rot: ang + Math.PI / 2 + (rand() - 0.5) * 0.5,
        depth: 0.7 + rand() * 0.4,
      });
    }
    // fairway bunkers
    if (par !== 3 && !RG) {
      const nFB = Math.floor(rand() * (1.6 + tf * 2.2));
      for (let i = 0; i < nFB; i++) {
        const s = clamp(205 + rand() * 60 + (par === 5 && rand() < 0.5 ? 150 : 0), fwStart + 20, Ls - 60);
        const p = pointAtS(s); const side = rand() < 0.5 ? -1 : 1;
        const off = side * (fwHalf(s) * (0.7 + rand() * 0.5));
        bunkers.push({
          x: p.x + p.nx * off, z: p.z + p.nz * off, rx: 4 + rand() * 4, rz: 7 + rand() * 7,
          rot: Math.atan2(p.tx, p.tz) + (rand() - 0.5) * 0.4, depth: 0.6 + rand() * 0.3,
        });
      }
    }
    // water
    const waterChance = (0.18 + tf * 0.5) * C.water;
    if (!RG && rand() < waterChance) {
      const type = par === 3 ? 'front' : (rand() < 0.5 ? 'side' : (rand() < 0.6 ? 'cross' : 'front'));
      if (type === 'front') {
        const p = pointAtS(Ls - Math.max(grx0, grz0) - 13 - rand() * 6);
        ponds.push({ x: p.x, z: p.z, rx: Math.max(grx0, grz0) + 6 + rand() * 6, rz: 7 + rand() * 4, rot: Math.atan2(p.tx, p.tz) });
      } else if (type === 'cross') {
        const s = clamp(150 + rand() * 30, fwStart - 20, Ls - 120);
        const p = pointAtS(s);
        ponds.push({ x: p.x, z: p.z, rx: W + 26, rz: 9 + rand() * 6, rot: Math.atan2(p.tx, p.tz) });
      } else {
        const s = clamp(190 + rand() * 90, fwStart + 10, Ls - 50);
        const p = pointAtS(s); const side = rand() < 0.5 ? -1 : 1;
        const rx = 14 + rand() * 10;
        const off = side * (fwHalf(s) + rx * 0.75 + 3);
        ponds.push({ x: p.x + p.nx * off, z: p.z + p.nz * off, rx, rz: 35 + rand() * 30, rot: Math.atan2(p.tx, p.tz) });
      }
    }
    for (const b of bunkers) { b.c = Math.cos(b.rot); b.s = Math.sin(b.rot); }
    for (const p of ponds) { p.c = Math.cos(p.rot); p.s = Math.sin(p.rot); }
    // drop bunkers that overlap ponds
    for (let i = bunkers.length - 1; i >= 0; i--) {
      for (const p of ponds) if (ellQ(p, bunkers[i].x, bunkers[i].z) < 1.6) { bunkers.splice(i, 1); break; }
    }

    function ellQ(e, x, z) { // elliptical radius (1 == edge)
      const dx = x - e.x, dz = z - e.z;
      const u = dx * e.c - dz * e.s, v = dx * e.s + dz * e.c;
      return Math.sqrt((u * u) / (e.rx * e.rx) + (v * v) / (e.rz * e.rz));
    }
    function greenQ(x, z) {
      const dx = x - green.x, dz = z - green.z;
      const u = dx * gc - dz * gs, v = dx * gs + dz * gc;
      return Math.sqrt((u * u) / (grx * grx) + (v * v) / (grz * grz));
    }
    function footQ(x, z) {   // the same, for the layout footprint
      const dx = x - green.x, dz = z - green.z;
      const u = dx * gc - dz * gs, v = dx * gs + dz * gc;
      return Math.sqrt((u * u) / (grx0 * grx0) + (v * v) / (grz0 * grz0));
    }

    // heights -------------------------------------------------
    const tmpCI = { d: 0, s: 0, side: 1 };
    const teeElev = C.teeElev * (0.4 + rand() * 0.8) * (par === 3 ? 1.4 : 1) * RF;
    function baseH(x, z, d) {
      let h = RF * C.hills * (n1(x * 0.0055 + ox, z * 0.0055 + oz) * 0.72 + n1(x * 0.014 + 7.3, z * 0.014 - 3.1) * 0.28);
      const corr = 1 - smoothstep(W * 0.5, W + 40, d);
      h *= (1 - 0.55 * corr);
      h += RF * C.dunes * n2(x * 0.045 + 3, z * 0.045 + 9) * (1 - 0.75 * corr);
      h += RF * 0.35 * n3(x * 0.03 + 11, z * 0.03 + 4) * corr;
      h += teeElev * Math.exp(-(x * x + z * z) / (2 * 42 * 42));
      return h;
    }
    const gBase = baseH(green.x, green.z, 0) + 0.45;
    // green tilt: mostly back-to-front (higher at back)
    const tiltMag = 0.008 + tf * 0.016 + rand() * 0.006;
    const tiltAng = Math.atan2(green.x - pts[NSEG - 10].x, green.z - pts[NSEG - 10].z) + (rand() - 0.5) * 1.6;
    const tiltX = Math.sin(tiltAng) * tiltMag, tiltZ = Math.cos(tiltAng) * tiltMag;
    const undAmp = 0.06 + tf * 0.08 + rand() * 0.03;
    const n4 = makeNoise(rand);
    const und0 = n4(green.x * 0.06, green.z * 0.06);
    function greenH(x, z) {
      return gBase + tiltX * (x - green.x) + tiltZ * (z - green.z) + undAmp * (n4(x * 0.06, z * 0.06) - und0);
    }
    const teeH = baseH(0, 0, 0) + 0.4;
    const teeRot = Math.atan2(pts[3].x, pts[3].z), tc = Math.cos(teeRot), ts = Math.sin(teeRot);

    // pond levels: below surrounding banks
    for (const p of ponds) {
      let mn = 1e9;
      for (let a = 0; a < 24; a++) {
        const an = a / 24 * Math.PI * 2;
        const u = Math.cos(an) * p.rx * 1.35, v = Math.sin(an) * p.rz * 1.35;
        const x = p.x + u * p.c + v * p.s, z = p.z - u * p.s + v * p.c;
        centerInfo(x, z, tmpCI);
        mn = Math.min(mn, baseH(x, z, tmpCI.d));
      }
      p.y = mn - 0.35;
    }

    function height(x, z) {
      const qg = footQ(x, z);
      if (qg < 1.05) return greenH(x, z);
      centerInfo(x, z, tmpCI);
      let h = baseH(x, z, tmpCI.d);
      // tee pad
      const tu = x * tc - z * ts, tv = x * ts + z * tc;
      const tq = Math.max(Math.abs(tu) / 6, Math.abs(tv) / 9);
      if (tq < 1.6) h = lerp(h, teeH, 1 - smoothstep(1.0, 1.6, tq));
      if (qg < 1.8) h = lerp(h, greenH(x, z), 1 - smoothstep(1.05, 1.8, qg));
      for (let i = 0; i < bunkers.length; i++) {
        const b = bunkers[i]; const q = ellQ(b, x, z);
        if (q < 1.25) h -= b.depth * (1 - smoothstep(0.45, 1.08, q)) - 0.18 * Math.max(0, 1 - Math.abs(q - 1.12) / 0.13);
      }
      for (let i = 0; i < ponds.length; i++) {
        const p = ponds[i]; const q = ellQ(p, x, z);
        if (q < 1.3) h = lerp(h, p.y - 1.4, 1 - smoothstep(0.75, 1.3, q));
      }
      return h;
    }

    function surface(x, z) {
      for (let i = 0; i < ponds.length; i++) {
        const p = ponds[i];
        if (ellQ(p, x, z) < 1.3 && height(x, z) < p.y) return S.WATER;
      }
      const qg = greenQ(x, z);
      if (qg < 1) return S.GREEN;
      if (qg < 1 + fringeW / Math.min(grx, grz)) return S.FRINGE;
      if (footQ(x, z) >= footEdge) for (let i = 0; i < bunkers.length; i++) if (ellQ(bunkers[i], x, z) < 1) return S.SAND;   // round 8: the bunkers keep the outline they had
      const tu = x * tc - z * ts, tv = x * ts + z * tc;
      if (Math.abs(tu) < 6 && Math.abs(tv) < 9) return S.TEE;
      centerInfo(x, z, tmpCI);
      if (tmpCI.d > obDist || tmpCI.s < -45 || tmpCI.s > Ls + 48) return S.OB;
      if (tmpCI.d < fwHalf(tmpCI.s)) return S.FAIRWAY;
      return S.ROUGH;
    }

    function pondAt(x, z) {
      for (let i = 0; i < ponds.length; i++) if (ellQ(ponds[i], x, z) < 1.3) return ponds[i];
      return null;
    }

    const NE = 0.06;
    function normal(x, z, out) {
      const hx = (height(x + NE, z) - height(x - NE, z)) / (2 * NE);
      const hz = (height(x, z + NE) - height(x, z - NE)) / (2 * NE);
      const l = Math.sqrt(hx * hx + 1 + hz * hz);
      out.x = -hx / l; out.y = 1 / l; out.z = -hz / l;
      return out;
    }

    // pin: low slope spot on green. pick() scales the spots to the given radii. The first search runs on the layout footprint and
    // only keeps the hole's random sequence as it was (the trees, wind and green speed come after it); the pin itself is
    // searched for on the green with its own sequence
    const pinR = 0.4 + tf * 0.35;
    const tmpN = { x: 0, y: 0, z: 0 };
    function pick(rnd, rx, rz) {
      let best = null, bestSl = 1e9;
      for (let i = 0; i < 40; i++) {
        const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * pinR;
        const u = Math.cos(a) * r * rx, v = Math.sin(a) * r * rz;
        const x = green.x + u * gc + v * gs, z = green.z - u * gs + v * gc;
        normal(x, z, tmpN);
        const sl = Math.sqrt(1 - tmpN.y * tmpN.y) / tmpN.y;
        if (sl < 0.022) return { x, z };
        if (sl < bestSl) { bestSl = sl; best = { x, z }; }
      }
      return best;
    }
    pick(rand, grx0, grz0);
    const pin = pick(mulberry32(cfg.seed ^ 0x9137), grx, grz);
    pin.y = height(pin.x, pin.z);

    // trees ----------------------------------------------------
    const trees = [];
    const treeGrid = new Map();
    const tcell = 12;
    function addTree(t) {
      trees.push(t);
      const key = Math.floor(t.x / tcell) + ',' + Math.floor(t.z / tcell);
      let a = treeGrid.get(key); if (!a) { a = []; treeGrid.set(key, a); } a.push(t);
    }
    const nTrees = Math.floor((60 + Ls * 0.32 + tf * 60) * C.trees * (RG ? 0.7 : 1));
    let tries = 0;
    while (trees.length < nTrees && tries < nTrees * 12) {
      tries++;
      const s = -30 + rand() * (Ls + 70);
      const p = pointAtS(s);
      const side = rand() < 0.5 ? -1 : 1;
      const fh = Math.max(fwHalf(s), W * 0.55);
      const minOff = fh + 9 + (s < 70 ? 10 : 0) + (RG ? 40 : 0);   // driving range: the trees stand well off the hitting line
      const off = side * (minOff + Math.pow(rand(), 0.8) * (obDist + 40 - minOff));
      const x = p.x + p.nx * off + (rand() - 0.5) * 6, z = p.z + p.nz * off + (rand() - 0.5) * 6;
      if (footQ(x, z) < 2.3) continue;
      if (x * x + z * z < 22 * 22) continue;
      if (pondAt(x, z)) continue;
      let bad = false;
      for (const b of bunkers) if (ellQ(b, x, z) < 1.6) { bad = true; break; }
      if (bad) continue;
      centerInfo(x, z, tmpCI);
      if (tmpCI.d < fwHalf(tmpCI.s) + 7) continue;
      if (tmpCI.s < 60 && tmpCI.d < 26) continue; // keep tee chute clear
      const sc = 0.75 + rand() * 0.6;
      const kind = rand();
      let t;
      if (C.key === 'links') t = { x, z, kind: 'shrub', trunkH: 0, trunkR: 0, cy: 0.9 * sc, cr: 1.6 * sc };
      else if (C.key === 'desert') t = kind < 0.6 ? { x, z, kind: 'cactus', trunkH: 4.2 * sc, trunkR: 0.45 * sc, cy: 0, cr: 0 } : { x, z, kind: 'round', trunkH: 2.2 * sc, trunkR: 0.25 * sc, cy: 3.6 * sc, cr: 2.4 * sc };
      else if (C.key === 'autumn') t = kind < 0.45 ? { x, z, kind: 'pine', trunkH: 2.2 * sc, trunkR: 0.3 * sc, cy: 6.5 * sc, cr: 2.8 * sc, ch: 10 * sc } : { x, z, kind: 'round', trunkH: 3.4 * sc, trunkR: 0.32 * sc, cy: 6.2 * sc, cr: 3.6 * sc };
      else t = kind < 0.25 ? { x, z, kind: 'pine', trunkH: 2 * sc, trunkR: 0.3 * sc, cy: 6 * sc, cr: 2.6 * sc, ch: 9 * sc } : { x, z, kind: 'round', trunkH: 3.2 * sc, trunkR: 0.32 * sc, cy: 6 * sc, cr: 3.5 * sc };
      t.sc = sc; t.y = height(x, z); t.rnd = rand();
      addTree(t);
    }
    function treesNear(x, z) {
      const cx = Math.floor(x / tcell), cz = Math.floor(z / tcell);
      const out = [];
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
        const a = treeGrid.get((cx + i) + ',' + (cz + j)); if (a) for (const t of a) out.push(t);
      }
      return out;
    }

    // conditions
    const windMax = Math.min(1.5 + tf * 5.5 + rand() * 1.2, 7);
    const windSpd = RG ? 0 : rand() * windMax;   // driving range: calm, so the numbers are the club's
    const windDir = rand() * Math.PI * 2;
    // Beta 1.2 (Taylor: "Greens also roll really fast across the board"): about 1.5 slower everywhere, still rising through the career
    // (was 9 + tf x 3, 8.5-12.2)
    const stimp = clamp(7.5 + tf * 3.2 + (rand() - 0.5) * 0.6, 7.2, 10.9);
    const greenRoll = (1.83 * 1.83) / (2 * stimp * 0.3048) / G;

    // bounds for mesh
    let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
    for (const p of pts) { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z); }
    const pad = obDist + 40;
    const bounds = { minX: minX - pad, maxX: maxX + pad, minZ: minZ - 70, maxZ: maxZ + 75 };

    return {
      cfg, par, tier, course: cfg.course, courseKey: C.key, len: Ls, yards: Math.round(Ls * M2YD),
      pts, green, grx, grz, grx0, grz0, footEdge, grot, gc, gs, fringeW, pin, tee: { x: 0, z: 0, y: teeH, rot: teeRot },
      bunkers, ponds, trees, bounds, W, obDist, fwStart,
      wind: { x: Math.sin(windDir) * windSpd, z: Math.cos(windDir) * windSpd, speed: windSpd, dir: windDir },
      stimp, greenRoll,
      height, surface, normal, centerInfo, fwHalf, greenQ, footQ, ellQ, pondAt, treesNear, greenH,
      pointAtS,
    };
  }

  /* ---------- real holes (round 8) ----------
     augusta.js holds the surveyed ground, outlines and trees in one map frame (metres east, north). Each hole gets its own frame, as the
     generated ones have: tee at the origin, +z down the first of the line of play, +x to its left (which is how the game's camera
     sees them, so nothing is mirrored). Returns the same interface as buildHole */
  const RD = {};   // round 11: decoded data, one per course key (was a single cache for Augusta)
  function realLoad(idx) {
    const key = COURSES[idx].key;
    if (RD[key]) return RD[key];
    const d = realData(idx);
    // round 19: the course tools wrote most ponds and creeks twice (the same outline and levels: two OSM tags for one water). Each
    // copy cost every height, lie and air step near the water a second outline test, drew a second mesh, and the ground's even-odd
    // "outside the water" clip cancelled inside a doubled pond. One of each
    if (d.water && !d.waterDedup) { const seen = new Set(); d.water = d.water.filter((w) => { const k = w.p.join(',') + '|' + w.lev.join(','); if (seen.has(k)) return false; seen.add(k); return true; }); d.waterDedup = true; }
    const bytes = (b64) => { const s = atob(b64), a = new Uint8Array(s.length); for (let i = 0; i < a.length; i++) a[i] = s.charCodeAt(i); return a; };
    const grid = (b64, nx, ny, h0, unit) => {   // running sums of byte steps: down the first column, then along each row
      const st = new Int8Array(bytes(b64).buffer), h = new Float32Array(nx * ny);
      for (let j = 0, c = 0; j < ny; j++) { c += st[j * nx]; let v = c; h[j * nx] = h0 + v * unit; for (let i = 1; i < nx; i++) { v += st[j * nx + i]; h[j * nx + i] = h0 + v * unit; } }
      return h;
    };
    const g = d.grid, t16 = new Uint16Array(bytes(d.trees).buffer), tb = bytes(d.treeBase), trees = [];
    for (let i = 0; i < tb.length; i++) { const k = t16[i * 3 + 2]; trees.push([t16[i * 3] / 10, t16[i * 3 + 1] / 10, (k & 255) / 5, (k >> 8) / 10, tb[i] / 5]); }
    return (RD[key] = { d, g: { h: grid(g.b, g.n, g.n, g.h0, g.unit), nx: g.n, ny: g.n, x: 0, y: 0, cell: g.cell },
      patches: d.patches.map((p) => ({ h: grid(p.b, p.nx, p.ny, p.h0, p.unit), nx: p.nx, ny: p.ny, x: p.x, y: p.y, cell: 1 })), trees });
  }
  // smooth (quadratic B-spline) lookup, so slopes are continuous
  function splineH(g, e, n) {
    const fx = (e - g.x) / g.cell - 0.5, fy = (n - g.y) / g.cell - 0.5;
    const i = clamp(Math.round(fx), 1, g.nx - 2), j = clamp(Math.round(fy), 1, g.ny - 2);
    const u = clamp(fx - i, -0.5, 0.5), v = clamp(fy - j, -0.5, 0.5), k = j * g.nx + i, h = g.h;
    const a0 = 0.5 * (0.5 - u) * (0.5 - u), a1 = 0.75 - u * u, a2 = 0.5 * (0.5 + u) * (0.5 + u);
    return 0.5 * (0.5 - v) * (0.5 - v) * (a0 * h[k - g.nx - 1] + a1 * h[k - g.nx] + a2 * h[k - g.nx + 1]) +
      (0.75 - v * v) * (a0 * h[k - 1] + a1 * h[k] + a2 * h[k + 1]) + 0.5 * (0.5 + v) * (0.5 + v) * (a0 * h[k + g.nx - 1] + a1 * h[k + g.nx] + a2 * h[k + g.nx + 1]);
  }
  // signed distance to an outline (m, negative inside); anything past `far` outside its box just returns a distance beyond far
  function sdPoly(P, x, z, far) {
    if (x < P.x0 - far || x > P.x1 + far || z < P.z0 - far || z > P.z1 + far) return far + 1;
    const p = P.p, n = p.length; let best = 1e18, inside = false;
    for (let i = 0, j = n - 2; i < n; j = i, i += 2) {
      const ax = p[j], az = p[j + 1], bx = p[i], bz = p[i + 1], dx = bx - ax, dz = bz - az;
      if ((az > z) !== (bz > z) && x < dx * (z - az) / dz + ax) inside = !inside;
      let t = ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1); t = t < 0 ? 0 : t > 1 ? 1 : t;
      const qx = x - ax - t * dx, qz = z - az - t * dz, d2 = qx * qx + qz * qz; if (d2 < best) best = d2;
    }
    return inside ? -Math.sqrt(best) : Math.sqrt(best);
  }
  // round 18: a course's scenery file (scenery/<key>.js, window.CourseScenery[key]) changes the real course's data once per load:
  // its hole edits (added trees and bunkers, removed trees), survey "trees" that are really roofs (inside a building or a
  // footprint) dropped, and every tree given a kit (its species' model) by the file's rules, first match wins, the share drawn
  // from a hash of the tree's place. Map frame: e east, n north, metres. The kit decides the collision shape (kitShape)
  const scenery = (key) => (root.CourseScenery && root.CourseScenery[key]) || null;
  const KITS = ['oak-round', 'sycamore', 'magnolia', 'flowering', 'willow', 'cedar-column', 'pine-cone', 'pine-tall', 'monterey-pine', 'cypress-windswept',
    'torrey-pine', 'live-oak', 'eucalyptus', 'tea-tree', 'palm-sabal', 'palm-royal', 'palm-coconut', 'palm-fan', 'gorse', 'shrub'];
  function mapPoly(a, k) {   // a flat [e, n, ...] list (k: its unit in m) as an sdPoly outline
    const p = new Float32Array(a.length); let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (let i = 0; i < a.length; i += 2) { const x = p[i] = a[i] * k, z = p[i + 1] = a[i + 1] * k; x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    return { p, x0, x1, z0, z1 };
  }
  function boxPoly(s, extra) {   // a structure's rotated box (w across, d deep) as an outline
    const r = (s.rot || 0) * Math.PI / 180, c = Math.cos(r), sn = Math.sin(r), w = (s.w || 10) / 2 + (extra || 0), d = (s.d || 10) / 2 + (extra || 0), o = [];
    for (const [u, v] of [[-w, -d], [w, -d], [w, d], [-w, d]]) o.push(s.e + u * c + v * sn, s.n - u * sn + v * c);
    return mapPoly(o, 1);
  }
  // round 33: a scenery file's `terrain` reshapes the surveyed ground (Taylor's Mark it notes: a hole that should play uphill or
  // downhill, a plateau mound along a fairway; the lidar can predate the course). Each edit is a polyline `p` [e, n, ...] (one point:
  // a round mound), raised `dh` m across `w` m (its flat top, default 0) and easing back to the survey over `fall` m either side
  // (smoothstep, so slopes stay continuous); `dh1` makes it a ramp, `dh` at the first point to `dh1` at the last. Edits add up. The
  // survey grid and every hole's patch are edited once, from a kept copy, so the ground, the lies, the scenery and the land round
  // the course all follow; water levels move with the ground under them. `holeEdits[h].addWater`: [{ p: [e, n, ...], lev }] adds a
  // pond (lev: its surface height, default the lowest edited ground round its edge less 0.35 m)
  // `poly` [e, n, ...] instead of `p`: an outline raised `dh` all over inside (a green on its plateau), easing out from its edge.
  // `keep`: outlines [[e, n, ...], ...] the edit fades out round (6 m), so a neighbouring green keeps its own slopes. Edits with the
  // same `group` don't add up: the larger one wins at each spot (a ramp up to a green and the green's plateau)
  // Beta 1.2: `dhs` [dh, ...], one per point of `p`, raises each point by its own amount (between points it's linear), so one edit
  // can level a bumpy line of play (Taylor: Little Course 1 "needs to just be pretty flat")
  function terrainDelta(T) {
    const E = T.map((q, qi) => {
      const p = q.poly || q.p || [q.e, q.n], segs = [], dh0 = q.dh || 0, dh1 = q.dh1 != null ? q.dh1 : dh0, hw = (q.w || 0) / 2, fall = Math.max(1, q.fall || 20);
      const closed = !!q.poly, m = p.length;
      let L = 0; for (let i = 0; i + 3 < m + (closed ? 2 : 0); i += 2) { const ax = p[i], az = p[i + 1], bx = p[(i + 2) % m], bz = p[(i + 3) % m], l = Math.hypot(bx - ax, bz - az); segs.push([ax, az, bx, bz, L, l]); L += l; }
      const reach = hw + fall; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
      for (let i = 0; i < m; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); z0 = Math.min(z0, p[i + 1]); z1 = Math.max(z1, p[i + 1]); }
      const keep = (q.keep || []).map((k) => mapPoly(k, 1));
      return { p, segs, L, dh0, dh1, dhs: q.dhs || null, hw, fall, closed, keep, P: closed ? mapPoly(p, 1) : null, grp: q.group != null ? 'g' + q.group : 'i' + qi, x0: x0 - reach, x1: x1 + reach, z0: z0 - reach, z1: z1 + reach };
    });
    const best = new Map();
    return (e, n) => {
      best.clear();
      for (const q of E) {
        if (e < q.x0 || e > q.x1 || n < q.z0 || n > q.z1) continue;
        let bd = 1e18, bs = 0, bi = 0, bt = 0;
        if (q.closed) { bd = Math.max(0, sdPoly(q.P, e, n, q.hw + q.fall + 1)); }
        else if (!q.segs.length) { bd = Math.hypot(e - q.p[0], n - q.p[1]); }
        else for (let si = 0, ii = 0; ii < q.segs.length; ii++) { const [ax, az, bx, bz, s0, l] = q.segs[ii];
          const dx = bx - ax, dz = bz - az; let t = ((e - ax) * dx + (n - az) * dz) / (l * l || 1); t = clamp(t, 0, 1);
          const d = Math.hypot(e - ax - t * dx, n - az - t * dz); if (d < bd) { bd = d; bs = s0 + t * l; bi = si; bt = t; }
          si++;
        }
        let k = 1 - smoothstep(q.hw, q.hw + q.fall, bd); if (k <= 0) continue;
        for (const P of q.keep) { const d = sdPoly(P, e, n, 7); if (d < 6) k *= smoothstep(0, 6, d); }
        const v = k * (q.dhs && !q.closed ? lerp(q.dhs[bi], q.dhs[Math.min(bi + 1, q.dhs.length - 1)], bt) : q.closed || !(q.L > 0) ? q.dh0 : lerp(q.dh0, q.dh1, bs / q.L)), b = best.get(q.grp);
        if (b === undefined || Math.abs(v) > Math.abs(b)) best.set(q.grp, v);
      }
      let sum = 0; for (const v of best.values()) sum += v; return sum;
    };
  }
  function terrainApply(R, SC) {
    const T = SC && SC.terrain, want = T && T.length ? T : null;
    if (R.terrFor === want) return;
    // round 33: the untouched heights are copied only once a course has edits (a phone keeps every course it loaded)
    const D = R.d, own = D.water1 || D.water;   // the course's own ponds, not the ones a scenery file adds
    if (!want && !R.g.h0) { R.terrFor = want; return; }
    const keep = (G) => { if (!G.h0) G.h0 = G.h.slice(); else G.h.set(G.h0); return G; };
    const grids = [keep(R.g)].concat(R.patches.map(keep));
    if (!D.water0) D.water0 = own.map((w) => w.lev.map((v) => v.slice()));
    own.forEach((w, i) => { if (D.water0[i]) w.lev = D.water0[i].map((v) => v.slice()); });
    R.terrFor = want; if (!want) return;
    const rel = want.filter((q) => !q.grade), f = rel.length ? terrainDelta(rel) : () => 0;
    for (const G of grids) for (let j = 0; j < G.ny; j++) for (let i = 0; i < G.nx; i++) { const d = f(G.x + (i + 0.5) * G.cell, G.y + (j + 0.5) * G.cell); if (d) G.h[j * G.nx + i] += d; }
    for (const w of own) for (const v of w.lev) v[2] += f(v[0], v[1]);
    // Dec 30 (Taylor: Little Course 6 "It's downhill, but it's not flat enough. I see a mound"): `grade` edits set the ground itself,
    // not a raise. grade [e, n, h, e, n, h, ...] (m; h absolute) is a line of play with the height wanted at each point (linear
    // between them, level across); everything within w/2 of it is that height, easing back to the ground over `fall` m. `keep`
    // outlines fade it out (6 m) round a neighbour's green or tee. Applied after the raises, in order
    for (const q of want.filter((q2) => q2.grade)) {
      const P = q.grade, hw = (q.w || 0) / 2, fall = Math.max(1, q.fall || 8), keep = (q.keep || []).map((k) => mapPoly(k, 1));
      let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < P.length; i += 3) { x0 = Math.min(x0, P[i]); x1 = Math.max(x1, P[i]); z0 = Math.min(z0, P[i + 1]); z1 = Math.max(z1, P[i + 1]); }
      const reach = hw + fall; x0 -= reach; x1 += reach; z0 -= reach; z1 += reach;
      const at = (e, n) => {   // [weight, target]
        if (e < x0 || e > x1 || n < z0 || n > z1) return null;
        let bd = 1e18, bh = 0;
        if (P.length === 3) { bd = Math.hypot(e - P[0], n - P[1]); bh = P[2]; }
        else for (let i = 0; i + 5 < P.length; i += 3) {
          const ax = P[i], az = P[i + 1], dx = P[i + 3] - ax, dz = P[i + 4] - az, l2 = dx * dx + dz * dz || 1; const t = clamp(((e - ax) * dx + (n - az) * dz) / l2, 0, 1);
          const d = Math.hypot(e - ax - t * dx, n - az - t * dz); if (d < bd) { bd = d; bh = lerp(P[i + 2], P[i + 5], t); }
        }
        let k = 1 - smoothstep(hw, hw + fall, bd); if (k <= 0) return null;
        for (const K of keep) { const d = sdPoly(K, e, n, 7); if (d < 6) k *= smoothstep(0, 6, d); }
        return k > 0 ? [k, bh] : null;
      };
      for (const G of grids) for (let j = 0; j < G.ny; j++) for (let i = 0; i < G.nx; i++) { const r = at(G.x + (i + 0.5) * G.cell, G.y + (j + 0.5) * G.cell); if (r) G.h[j * G.nx + i] = lerp(G.h[j * G.nx + i], r[1], r[0]); }
    }
  }
  function sceneryApply(R, key) {
    const SC = scenery(key);
    if (R.scFor === SC && R.trees2) return R;
    R.scFor = SC; const D = R.d;
    // round 33: ponds a scenery file adds (Mark it: Little Course 7), dropped again if the file changes; then the ground's edits
    if (!D.water1) D.water1 = D.water.slice(); D.water = D.water1.slice();
    terrainApply(R, SC);
    // round 33: tee pads that belong to no hole in the game (another course's, or a map artefact) dropped: `tees.remove` [[e, n], ...]
    // (a pad whose middle is within 4 m of a point). Every pad left is a real tee for a hole in the game and is drawn as one
    if (!D.tees1) D.tees1 = D.tees.slice();
    { const rm = (SC && SC.tees && SC.tees.remove) || []; D.tees = D.tees1.filter((t) => { let e = 0, n = 0; for (let i = 0; i < t.length; i += 2) { e += t[i]; n += t[i + 1]; } e /= t.length * 5; n /= t.length * 5; for (const q of rm) if (Math.hypot(e - q[0], n - q[1]) < 4) return false; return true; }); }
    if (SC && SC.holeEdits) for (const h in SC.holeEdits) for (const W of SC.holeEdits[h].addWater || []) {
      let lev = W.lev;
      if (lev == null) {   // the lowest ground round its edge, every metre, less 0.4 m
        lev = 1e9; const m = W.p.length;
        for (let i = 0; i < m; i += 2) { const ax = W.p[i], az = W.p[i + 1], bx = W.p[(i + 2) % m], bz = W.p[(i + 3) % m], k = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az))); for (let j = 0; j < k; j++) lev = Math.min(lev, splineH(R.g, lerp(ax, bx, j / k), lerp(az, bz, j / k))); }
        lev -= 0.4;
      }
      const c = [0, 0]; for (let i = 0; i < W.p.length; i += 2) { c[0] += W.p[i]; c[1] += W.p[i + 1]; }
      D.water.push({ p: W.p.map((v) => Math.round(v * 10)), lev: [[c[0] / (W.p.length / 2), c[1] / (W.p.length / 2), lev]], added: true });
    }
    // Beta 1.2: a hole's tee moved back by a scenery file (Taylor: Little Course 6 "a decent bit longer"): `holeEdits[h].tee` [e, n]
    // replaces the line of play's first point (`card` its scorecard yards); `addTees` [[e, n, ...]] adds tee pads (m). Reset first
    D.holes.forEach((H) => { if (!H.line1) { H.line1 = H.line.slice(); H.card1 = H.card; } H.line = H.line1.slice(); H.card = H.card1; });
    if (!D.greens1) D.greens1 = D.greens.slice(); D.greens = D.greens1.slice();
    if (SC && SC.holeEdits) for (const h in SC.holeEdits) {
      const X = SC.holeEdits[h], H = D.holes[+h - 1]; if (!H) continue;
      if (X.tee) { H.line[0] = X.tee[0]; H.line[1] = X.tee[1]; } if (X.card) H.card = X.card;
      // Dec 30: `green` { p: [e, n, ...] (m), at: [e, n] }: the hole's green redrawn (Little Course 6's ran 80 m), its middle the line's end
      if (X.green) { D.greens[+h - 1] = X.green.p.map((v) => Math.round(v * 10)); if (X.green.at) { H.line[H.line.length - 2] = X.green.at[0]; H.line[H.line.length - 1] = X.green.at[1]; } }
      for (const P of X.addTees || []) D.tees.push(P.map((v) => Math.round(v * 10)));
    }
    // Beta 1.2: fairway a scenery file adds to a hole (Taylor: Little Course 6 "a pretty wide open fairway"): `holeEdits[h].addFair`
    // [[e, n, ...], ...] (m), drawn and played as fairway and counted as that hole's own; dropped again if the file changes
    if (!D.fair1) { D.fair1 = D.fair.slice(); D.holes.forEach((H) => { H.fair1 = H.fair.slice(); }); }
    D.fair = D.fair1.slice(); D.holes.forEach((H) => { H.fair = H.fair1.slice(); });
    // Dec 30 (Little Course 6 and 7): `holeEdits[h].replaceFair` { index: [e, n, ...] (m) } redraws a survey fairway outline (the
    // index into the data's fairways stays, so every hole that lists it keeps it); `fair` [index, ...] sets which are the hole's own
    if (SC && SC.holeEdits) for (const h in SC.holeEdits) {
      const X = SC.holeEdits[h], H = D.holes[+h - 1];
      for (const i in X.replaceFair || {}) D.fair[+i] = X.replaceFair[i].map((v) => Math.round(v * 10));
      if (H && X.fair) H.fair = X.fair.slice();
    }
    if (SC && SC.holeEdits) for (const h in SC.holeEdits) for (const F of SC.holeEdits[h].addFair || []) {
      D.fair.push(F.map((v) => Math.round(v * 10))); const H = D.holes[+h - 1]; if (H) H.fair.push(D.fair.length - 1);
    }
    let trees = R.trees.slice(); const bunkers = D.bunkers.slice();
    if (SC && SC.holeEdits) for (const h in SC.holeEdits) {
      const H = SC.holeEdits[h];
      for (const q of H.removeTrees || []) trees = trees.filter((t) => Math.hypot(t[0] - q[0], t[1] - q[1]) > (q[2] || 1.5));
      for (const t of H.addTrees || []) trees.push([t[0], t[1], t[2], t[3], t[4] != null ? t[4] : t[2] * 0.2, h === 'canopy' ? 0 : 1]);   // round 33: [5] = placed by hand (never cleared below); gate R2-2: the canopy fill's trees are not, so the way off the tee is cleared of them again (Augusta 11, RM West 15)
      for (const b of H.addBunkers || []) bunkers.push(b.map((v) => Math.round(v * 10)));   // the data's outlines are in dm
    }
    // Dec 30 (Taylor: "There is no bunker on hole 9"): `holeEdits[h].removeBunkers` [[e, n, r]] drops a bunker whose middle is within r m
    if (SC && SC.holeEdits) for (const h in SC.holeEdits) for (const q of SC.holeEdits[h].removeBunkers || []) for (let i = bunkers.length - 1; i >= 0; i--) {
      const b = bunkers[i]; let e = 0, n = 0; for (let k = 0; k < b.length; k += 2) { e += b[k]; n += b[k + 1]; } e /= b.length * 5; n /= b.length * 5;
      if (Math.hypot(e - q[0], n - q[1]) < (q[2] || 3)) bunkers.splice(i, 1);
    }
    const blds = [];
    if (SC) for (const s of SC.structures || []) {
      if (s.kind === 'footprint' && s.p && s.p.length >= 6) blds.push(mapPoly(s.p, 1));
      else if ((s.kind === 'building' || s.kind === 'shelter' || s.kind === 'grandstand') && s.e != null) {
        blds.push(boxPoly(s, 0.5));
        for (const W of s.wings || []) { const r = (s.rot || 0) * Math.PI / 180, c = Math.cos(r), sn = Math.sin(r); blds.push(boxPoly({ e: s.e + W.dx * c + W.dz * sn, n: s.n - W.dx * sn + W.dz * c, w: W.w, d: W.d, rot: s.rot }, 0.5)); }
      }
    }
    if (blds.length) trees = trees.filter((t) => { for (const P of blds) if (sdPoly(P, t[0], t[1], 0) < 0) return false; return true; });
    const rules = (SC && SC.trees) || [], kit = new Array(trees.length), rule = new Int16Array(trees.length).fill(-1);
    if (rules.length) {
      const water = D.water.map((w) => mapPoly(w.p, 0.1)), woods = D.woods.map((w) => mapPoly(w, 0.1));
      const sPts = SC.structures ? SC.structures.filter((s) => s.kind === 'building' || s.kind === 'footprint' || s.kind === 'shelter').map((s) => (s.p ? [s.p[0], s.p[1]] : [s.e, s.n])) : [];
      const lines = D.holes.map((H) => H.line);
      const lineD = (L, e, n) => { let b = 1e18; for (let i = 0; i + 3 < L.length; i += 2) { const ax = L[i], az = L[i + 1], dx = L[i + 2] - ax, dz = L[i + 3] - az, l2 = dx * dx + dz * dz || 1; let t = ((e - ax) * dx + (n - az) * dz) / l2; t = clamp(t, 0, 1); const qx = e - ax - t * dx, qz = n - az - t * dz; b = Math.min(b, qx * qx + qz * qz); } return Math.sqrt(b); };
      const g = R.g, gh = (e, n) => splineH(g, e, n);
      for (let i = 0; i < trees.length; i++) {
        const [e, n, h, r] = trees[i]; let wd = null;
        const wDist = () => { if (wd == null) { wd = 1e9; for (const P of water) wd = Math.min(wd, sdPoly(P, e, n, 400)); } return wd; };
        for (let k = 0; k < rules.length; k++) {
          const Q = rules[k], w = Q.when || {};
          if (w.hMin != null && h < w.hMin || w.hMax != null && h > w.hMax || w.rMin != null && r < w.rMin || w.rMax != null && r > w.rMax) continue;
          const ratio = h / Math.max(0.3, 2 * r);
          if (w.ratioMin != null && ratio < w.ratioMin || w.ratioMax != null && ratio > w.ratioMax) continue;
          if (w.nearWater != null && wDist() > w.nearWater || w.farWater != null && wDist() < w.farWater) continue;
          if (w.inWoods != null) { let inn = false; for (const P of woods) if (sdPoly(P, e, n, 0) < 0) { inn = true; break; } if (inn !== !!w.inWoods) continue; }
          if (w.near && Math.hypot(e - w.near.e, n - w.near.n) > w.near.r) continue;
          if (w.holes) { let ok = false; for (const hn of w.holes) { const L = lines[hn - 1]; if (L && lineD(L, e, n) < 120) { ok = true; break; } } if (!ok) continue; }
          if (w.nearStructure != null) { let ok = false; for (const q of sPts) if (Math.abs(q[0] - e) < w.nearStructure + 40 && Math.abs(q[1] - n) < w.nearStructure + 40 && Math.hypot(q[0] - e, q[1] - n) < w.nearStructure + 15) { ok = true; break; } if (!ok) continue; }
          if (w.seaSide != null) { let ok = false; for (let a = 0; a < 8 && !ok; a++) for (const f of [0.5, 1]) if (gh(e + Math.cos(a * 0.785) * w.seaSide * f, n + Math.sin(a * 0.785) * w.seaSide * f) < 3) { ok = true; break; } if (!ok) continue; }
          if (Q.share != null && Q.share < 1 && hash01(e * 1.37 + k * 17.1, n * 0.91 - k * 5.3) >= Q.share) continue;
          kit[i] = KITS.indexOf(Q.kit) >= 0 ? Q.kit : 'oak-round'; rule[i] = k; break;
        }
      }
    }
    R.trees2 = trees; R.kit = kit; R.rule = rule; R.bunkers = bunkers; R.blds = blds;   // round 19: blds, for drops and free relief
    return R;
  }
  // round 18: a kit's crown from the survey's height h, crown radius r and lowest branch `base` (m): a sphere (ey 1), a flattened
  // sphere (ey < 1) or a cone ('pine'), so a ball bounces off what is drawn. Without a kit: the round 8 rule (tall ones are pines)
  function kitShape(kit, x, z, h, r, base) {
    const ball = (cr, ey, trunkR) => ({ x, z, kind: 'round', kit, ey, trunkR, cr, cy: h - cr * ey, trunkH: Math.max(0.6, h - cr * ey * 1.7) });
    const cone = (cr, trunkR) => ({ x, z, kind: 'pine', kit, trunkH: base, trunkR, cy: (base + h) / 2, cr, ch: h - base });
    switch (kit) {
      case 'cedar-column': return cone(Math.min(r, h * 0.2 + 0.6, 3.2), clamp(h * 0.012, 0.12, 0.3));
      case 'pine-cone': return cone(Math.min(r, 5, h * 0.34), clamp(h * 0.012, 0.15, 0.4));
      case 'pine-tall': { const cr = Math.min(r, h * 0.24, 5); return ball(cr, 0.75, clamp(h * 0.011, 0.15, 0.35)); }
      case 'live-oak': case 'cypress-windswept': case 'torrey-pine': return ball(Math.min(r * 1.05, h * 0.75, 11), 0.55, 0.32);
      case 'tea-tree': return ball(Math.min(r, h * 0.7, 6), 0.6, 0.18);
      case 'eucalyptus': return ball(Math.min(r, h * 0.33, 7), 0.95, 0.26);
      case 'monterey-pine': return ball(Math.min(r, h * 0.42, 8), 0.8, 0.3);
      case 'palm-sabal': case 'palm-royal': case 'palm-coconut': case 'palm-fan': { const cr = Math.min(r, kit === 'palm-fan' ? 2 : 3.4, h * 0.28); return ball(cr, 0.5, kit === 'palm-royal' ? 0.24 : 0.18); }
      case 'gorse': case 'shrub': { const hh = Math.min(h, 4.5), cr = Math.min(r, Math.max(1, hh * 0.9)); return { x, z, kind: 'round', kit, ey: Math.min(1, hh / (2 * cr) + 0.1), trunkR: 0, cr, cy: Math.min(1, hh / (2 * cr) + 0.1) * cr, trunkH: 0 }; }
      case undefined: case null: break;
      default: {   // round 18: broadleaves: the crown fills from the lowest branch (at least a quarter of the way up) to the top
        const b0 = clamp(base, h * 0.22, h * 0.45), vr = (h - b0) / 2, cr = Math.min(r, h * 0.6, 12), ey = clamp(vr / Math.max(0.5, cr), 0.7, 1.45);
        return { x, z, kind: 'round', kit, ey, trunkR: clamp(h * 0.016, 0.16, 0.45), cr, cy: h - cr * ey, trunkH: Math.max(0.6, h - cr * ey * 1.7) };
      }
    }
    const pine = h > 13 || h > r * 4;   // the survey has no species: tall ones are drawn as pines
    return pine ? { x, z, kind: 'pine', trunkH: base, trunkR: clamp(h * 0.012, 0.15, 0.4), cy: (base + h) / 2, cr: Math.min(r, 5), ch: h - base }
      : { x, z, kind: 'round', trunkH: Math.max(0.6, h - 1.7 * Math.min(r, h * 0.42)), trunkR: 0.2, cr: Math.min(r, h * 0.42), cy: h - Math.min(r, h * 0.42) };
  }
  function realHole(cfg) {
    const R = sceneryApply(realLoad(cfg.course), COURSES[cfg.course].key), D = R.d, H = D.holes[cfg.index], rand = mulberry32(cfg.seed), par = H.par, tier = cfg.tier;
    const oE = H.line[0], oN = H.line[1];
    const i1 = Math.min(24, H.line.length - 2); let fE = H.line[i1] - oE, fN = H.line[i1 + 1] - oN; { const l = Math.hypot(fE, fN); fE /= l; fN /= l; }
    const X = (e, n) => -(e - oE) * fN + (n - oN) * fE, Z = (e, n) => (e - oE) * fE + (n - oN) * fN;
    const cl = [0, 0];
    const toMap = (x, z) => { cl[0] = oE - x * fN + z * fE; cl[1] = oN + x * fE + z * fN; return cl; };
    // the line of play
    const pts = []; let acc = 0;
    for (let i = 0; i < H.line.length; i += 2) {
      const x = X(H.line[i], H.line[i + 1]), z = Z(H.line[i], H.line[i + 1]), q = pts[pts.length - 1];
      if (q) { const l = Math.hypot(x - q.x, z - q.z); if (l < 0.01) continue; acc += l; }
      pts.push({ x, z, s: acc });
    }
    if (pts.length < 9) { const a = pts[0], b = pts[pts.length - 1]; pts.length = 0; for (let i = 0; i <= 24; i++) pts.push({ x: lerp(a.x, b.x, i / 24), z: lerp(a.z, b.z, i / 24), s: acc * i / 24 }); }
    const Ls = acc, N = pts.length - 1, obDist = 85, W = 22, fringeW = 1.8;
    const pad = obDist + 35;
    let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
    for (const p of pts) { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z); }
    const bounds = { minX: minX - pad, maxX: maxX + pad, minZ: minZ - 70, maxZ: maxZ + 75 };
    const poly = (r) => {
      const p = new Float32Array(r.length); let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
      for (let i = 0; i < r.length; i += 2) { const x = p[i] = X(r[i] / 10, r[i + 1] / 10), z = p[i + 1] = Z(r[i] / 10, r[i + 1] / 10); x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
      return { p, x0, x1, z0, z1 };
    };
    const inView = (P) => P.x1 > bounds.minX && P.x0 < bounds.maxX && P.z1 > bounds.minZ && P.z0 < bounds.maxZ;
    const list = (a) => a.map(poly).filter(inView);
    const fair = list(D.fair), fairHoles = list(D.fairHoles), tees = list(D.tees), sand = list(R.bunkers), woods = list(D.woods);   // round 18: R.bunkers (a scenery file can add some)
    // every other hole's green in view is cut turf here, not a putting surface
    const others = list(D.greens.filter((_, i) => i !== cfg.index).concat(D.others)), own = H.fair.map((i) => poly(D.fair[i]));
    const GP = poly(D.greens[cfg.index]), green = { x: pts[N].x, z: pts[N].z };
    let gR = 0; for (let i = 0; i < GP.p.length; i += 2) gR = Math.max(gR, Math.hypot(GP.p[i] - green.x, GP.p[i + 1] - green.z));
    const inAny = (L, x, z) => { for (let i = 0; i < L.length; i++) if (sdPoly(L[i], x, z, 0) < 0) return true; return false; };
    // q as buildHole's: 1 on the green's edge, 1 + metres/gR outside it
    const greenQ = (x, z) => { const d = sdPoly(GP, x, z, gR); return d > gR ? Math.max(2, Math.hypot(x - green.x, z - green.z) / gR) : 1 + d / gR; };

    // water: outline plus its surface height (one level for a pond, sampled along a creek)
    const water = D.water.map((w) => { const P = poly(w.p); P.lev = w.lev.map((v) => [X(v[0], v[1]), Z(v[0], v[1]), v[2]]); P.water = true; return P; }).filter(inView);
    const levelAt = (P, x, z) => {
      const L = P.lev; if (L.length === 1) return L[0][2];
      let a = 0, w = 0, bd = 1e18, bv = 0;
      for (let i = 0; i < L.length; i++) { const dx = x - L[i][0], dz = z - L[i][1], d2 = dx * dx + dz * dz; if (d2 < bd) { bd = d2; bv = L[i][2]; } if (d2 < 900) { const k = Math.exp(-d2 / 100); a += k * L[i][2]; w += k; } }
      return w > 1e-3 ? a / w : bv;
    };

    const patch = R.patches[cfg.index];
    const ground0 = (x, z) => {
      const m = toMap(x, z), e = m[0], n = m[1];
      const k = smoothstep(1.5, 8, Math.min(e - patch.x, patch.x + patch.nx - e, n - patch.y, patch.y + patch.ny - n));
      if (k >= 1) return splineH(patch, e, n);
      const h = splineH(R.g, e, n); return k > 0 ? lerp(h, splineH(patch, e, n), k) : h;
    };
    // round 11: a course's greenK flattens its green (tilt and contours) toward the green's mean height, fading out over 8 m round it
    const gK = COURSES[cfg.course].greenK, ground = gK == null ? ground0 : (() => {
      let n = 0, sh = 0;
      for (let x = GP.x0; x <= GP.x1; x += 1) for (let z = GP.z0; z <= GP.z1; z += 1) if (sdPoly(GP, x, z, 0) < 0) { n++; sh += ground0(x, z); }
      const mh = sh / n;
      return (x, z) => { const h = ground0(x, z), d = sdPoly(GP, x, z, 8); return d >= 8 ? h : h - (1 - gK) * (1 - smoothstep(0, 8, d)) * (h - mh); };
    })();
    const teeH = ground(0, 0), teeRot = Math.atan2(pts[3].x, pts[3].z), tc = Math.cos(teeRot), ts = Math.sin(teeRot);
    function height(x, z) {
      let h = ground(x, z);
      if (x * x + z * z < 64) {   // level the ground the player stands on (two of the tees were built after the survey)
        const q = Math.max(Math.abs(x * tc - z * ts) / 2.5, Math.abs(x * ts + z * tc) / 3); if (q < 2) h = lerp(h, teeH, 1 - smoothstep(1, 2, q));
      }
      for (let i = 0; i < water.length; i++) {   // the survey stops at the water's surface: the bed is ours
        const d = sdPoly(water[i], x, z, 0.8);
        if (d < 0.8) { const y = levelAt(water[i], x, z); h = d < 0 ? Math.min(h, y - Math.min(1.4, 0.15 - d * 0.6)) : lerp(Math.min(h, y - 0.15), h, d / 0.8); }
      }
      return h;
    }

    const tmpCI = { d: 0, s: 0, side: 1 };
    function centerInfo(x, z, out) {
      let best = 1e18, bs = 0, bside = 1;
      for (let i = 0; i < N; i++) {
        const a = pts[i], b = pts[i + 1], dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz;
        let t = ((x - a.x) * dx + (z - a.z) * dz) / l2;
        if (!(i === 0 && t < 0) && !(i === N - 1 && t > 1)) t = clamp(t, 0, 1);
        const ex = x - a.x - dx * t, ez = z - a.z - dz * t, d2 = ex * ex + ez * ez;
        if (d2 < best) { best = d2; bs = a.s + t * Math.sqrt(l2); bside = (dx * ez - dz * ex) > 0 ? -1 : 1; }
      }
      out.d = Math.sqrt(best); out.s = bs; out.side = bside; return out;
    }
    function pointAtS(s) {
      s = clamp(s, 0, Ls); let i = 0; while (i < N - 1 && pts[i + 1].s < s) i++;
      const a = pts[i], b = pts[i + 1], t = (s - a.s) / (b.s - a.s), dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz);
      return { x: lerp(a.x, b.x, t), z: lerp(a.z, b.z, t), tx: dx / l, tz: dz / l, nx: dz / l, nz: -dx / l };
    }
    // half width of the hole's own fairway, for the tools that ask (the outline itself decides the lie)
    const fwT = []; let fwStart = -1;
    for (let s = 0; s <= Ls + 4; s += 4) {
      const p = pointAtS(s); let w = 0;
      if (inAny(own, p.x, p.z)) for (const sd of [-1, 1]) { let o = 0; while (o < 45 && inAny(own, p.x + p.nx * sd * o, p.z + p.nz * sd * o)) o += 1.5; w += o / 2; }
      fwT.push(w); if (w > 0 && fwStart < 0) fwStart = s;
    }
    if (fwStart < 0) fwStart = Math.max(0, Ls - 30);
    const fwHalf = (s) => (s < 0 || s > Ls + 2 ? 0 : fwT[Math.min(fwT.length - 1, Math.round(s / 4))]);

    // round 33: ground no one plays from is out of bounds (Taylor, Torrey Pines: "I'm down off a cliff, not in the water though, but
    // I'm like on the side of a cliff"): rough below a cliff (a canyon floor, the face under its top, the foot of a bluff), the beach
    // under the bluffs (bunker or rough), and anything past the survey's edge (the ground there is its last row stretched out). Torrey's
    // canyons and Pebble's beach are penalty areas on the real courses; the engine's only dry penalty is out of bounds. Found once per
    // hole on an (s, o) grid: s along the line of play from -45 to Ls + 48 (the OB ends), o across it out to obDist, sampled every
    // OFF.ds by OFF.dO m. Walking out from the line at each s, and along each column forward and back, a cliff top is where the ground
    // falls OFF.drop m within OFF.run m; past it, ground more than OFF.face m below the top is off the course until it climbs back up,
    // when that stretch gets OFF.deep m below both the top and the line of play (or the beach rule). Banks, dunes and hillsides that
    // don't fall that far below the line keep their lie; fairways, tees, greens and fringes always do. surface() reads it with the
    // centerInfo it already has, so a lie costs one lookup more
    const offS0 = -45, offNs = Math.ceil((Ls + 48 - offS0) / OFF.ds) + 1, offNo = Math.ceil(obDist / OFF.dO), offW = 2 * offNo + 1;
    let offM = null;
    function offBuild() {
      const ns = offNs, no = offNo, nw = offW, hs = new Float32Array(ns * nw), M = new Uint8Array(ns * nw), E = new Uint8Array(ns * nw), gr = R.g, ext = gr.nx * gr.cell;
      const href = new Float32Array(ns), sea = OFF.sea.indexOf(COURSES[cfg.course].key) >= 0;
      for (let i = 0; i < ns; i++) {
        const s = offS0 + i * OFF.ds, sc = clamp(s, 0, Ls), p = pointAtS(sc), bx = p.x + p.tx * (s - sc), bz = p.z + p.tz * (s - sc);
        for (let j = -no; j <= no; j++) {
          const x = bx + p.nx * j * OFF.dO, z = bz + p.nz * j * OFF.dO, k = i * nw + j + no, m = toMap(x, z);
          hs[k] = ground(x, z);
          if (Math.min(m[0], ext - m[0], m[1], ext - m[1]) < OFF.edge) E[k] = 1;   // past the survey
        }
      }
      // the line's level: its lowest ground within OFF.run m along it, so a raised tee box doesn't lift it
      const rr = Math.round(OFF.run / OFF.ds);
      for (let i = 0; i < ns; i++) { let v = 1e9; for (let q = Math.max(0, i - rr); q <= Math.min(ns - 1, i + rr); q++) v = Math.min(v, hs[q * nw + no]); href[i] = v; }
      // one walk: n cells from k0 by step dk (stepM m each); sh(t): the line of play's height for the walk's t-th cell. A stretch below a
      // cliff top is marked 1 (off over rough), 2 (over rough and sand: the beach). Along the line (closed) only a chasm the hole
      // crosses counts: at most OFF.chasm m long, climbing OFF.drop m within OFF.run m out of it, so a downhill hole below its tee or a
      // hole that dips and climbs again keeps its lies
      const walk = (k0, dk, n, stepM, sh, closed) => {
        const rn = Math.max(1, Math.round(OFF.run / stepM));
        for (let t = 0; t < n - 1; t++) {
          const top = hs[k0 + t * dk]; let lo = 1e9;
          for (let u = 1; u <= rn && t + u < n; u++) lo = Math.min(lo, hs[k0 + (t + u) * dk]);
          if (top - lo < Math.min(OFF.drop, OFF.beachDrop)) continue;
          let u = t + 1; while (u < n && hs[k0 + u * dk] >= top - OFF.face) u++;
          let e = u, mn = 1e9; while (e < n && hs[k0 + e * dk] < top - OFF.face) { mn = Math.min(mn, hs[k0 + e * dk]); e++; }
          // along the line, a chasm: short (OFF.chasm m) and walled both sides, not the valley of a hole that dips and climbs again
          let ok = u < e;
          if (ok && closed) { ok = e < n && (e - u) * stepM <= OFF.chasm; if (ok) { let lo2 = 1e9; for (let q = Math.max(u, e - rn); q < e; q++) lo2 = Math.min(lo2, hs[k0 + q * dk]); ok = hs[k0 + e * dk] - lo2 >= OFF.drop; } }
          if (ok) {
            const ref = Math.min(top, sh(t)), cliff = top - lo >= OFF.drop && mn < ref - OFF.deep, beach = sea && mn < OFF.beachH && mn < ref - OFF.beachDrop;
            // down the face to the bottom, then back up its far side only while still OFF.deep below (a lower field across a creek from a
            // raised tee is not a canyon floor)
            if (cliff || beach) {
              let qm = u; for (let q = u; q < e; q++) if (hs[k0 + q * dk] < hs[k0 + qm * dk]) qm = q;
              for (let q = u; q < e; q++) { const kk = k0 + q * dk, hk = hs[kk]; if (q > qm && hk >= ref - OFF.deep && !(beach && hk < OFF.beachH)) break; if (!M[kk]) M[kk] = beach && hk < OFF.beachH ? 2 : 1; }
              t = e - 1;
            }
          }
        }
      };
      for (let i = 0; i < ns; i++) { const h0 = href[i], sh = () => h0; walk(i * nw + no, 1, no + 1, OFF.dO, sh, false); walk(i * nw + no, -1, no + 1, OFF.dO, sh, false); }   // out from the line
      for (let j = 0; j < nw; j++) { walk(j, nw, ns, OFF.ds, (t) => href[t], true); walk((ns - 1) * nw + j, -nw, ns, OFF.ds, (t) => href[ns - 1 - t], true); }   // along it, both ways
      // well below the line of play beside it (Beta 1 gate: Torrey South 3, 6, 13, North 12, 17; Pebble 9, 13): down a canyon wall or on
      // the beach under a bluff. Out from the line only (OFF.belowOut m on), so a hole that dips doesn't mark its own valley
      const jo = Math.ceil(OFF.belowOut / OFF.dO);
      for (let i = 0; i < ns; i++) for (let j = 0; j < nw; j++) { if (Math.abs(j - no) < jo) continue; const k = i * nw + j; if (!M[k] && hs[k] < href[i] - OFF.below) M[k] = sea && hs[k] < OFF.beachH ? 2 : 1; }
      // a spot marked by only a walk or two (a stripe one row wide) is noise in the survey: keep a mark with 4 of its 9 neighbours marked
      const K = M.slice();
      for (let i = 0; i < ns; i++) for (let j = 0; j < nw; j++) {
        const k = i * nw + j; if (!K[k]) continue; let c = 0;
        for (let a = Math.max(0, i - 1); a <= Math.min(ns - 1, i + 1); a++) for (let b = Math.max(0, j - 1); b <= Math.min(nw - 1, j + 1); b++) if (K[a * nw + b]) c++;
        if (c < 4) M[k] = 0;
      }
      // and a patch shorter than OFF.span m along the line is a slope right at the threshold for a stride or two (a bar across the
      // rough), not a cliff or a canyon, which run on: dropped
      const st = new Int32Array(ns * nw), seen = new Uint8Array(ns * nw), minSpan = Math.ceil(OFF.span / OFF.ds);
      for (let k0 = 0; k0 < M.length; k0++) {
        if (!M[k0] || seen[k0]) continue;
        let n = 0, top = 0, i0 = 1e9, i1 = -1; st[top++] = k0; seen[k0] = 1; const comp = [];
        while (top) { const k = st[--top], i = (k / nw) | 0, j = k - i * nw; comp.push(k); n++; i0 = Math.min(i0, i); i1 = Math.max(i1, i);
          if (i > 0 && M[k - nw] && !seen[k - nw]) { seen[k - nw] = 1; st[top++] = k - nw; } if (i < ns - 1 && M[k + nw] && !seen[k + nw]) { seen[k + nw] = 1; st[top++] = k + nw; }
          if (j > 0 && M[k - 1] && !seen[k - 1]) { seen[k - 1] = 1; st[top++] = k - 1; } if (j < nw - 1 && M[k + 1] && !seen[k + 1]) { seen[k + 1] = 1; st[top++] = k + 1; } }
        if (i1 - i0 + 1 < minSpan) for (const k of comp) M[k] = 0;
      }
      // the walks end row by row, so a canyon's edge comes out ragged (a comb of stripes): a 5 x 5 majority vote smooths it, keeping the
      // mark's kind (1 or 2) from the cells that voted for it
      const P = M.slice();
      for (let i = 0; i < ns; i++) for (let j = 0; j < nw; j++) {
        let c = 0, b2 = 0;
        for (let a = Math.max(0, i - 2); a <= Math.min(ns - 1, i + 2); a++) for (let q = Math.max(0, j - 2); q <= Math.min(nw - 1, j + 2); q++) { const v = P[a * nw + q]; if (v) { c++; if (v === 2) b2++; } }
        M[i * nw + j] = c >= 13 ? (b2 * 2 > c ? 2 : 1) : 0;
      }
      for (let k = 0; k < M.length; k++) if (E[k]) M[k] = 2;
      return M;
    }
    // 0 in play, 1 off the course over rough, 2 off it over rough or sand (the beach, past the survey); ci: centerInfo of (x, z)
    function offAt(ci) {
      if (!offM) offM = offBuild();
      const i = Math.round((ci.s - offS0) / OFF.ds), j = Math.round(ci.side * ci.d / OFF.dO) + offNo;
      return i < 0 || i >= offNs || j < 0 || j >= offW ? 0 : offM[i * offW + j];
    }
    const offCourse = (x, z) => { const sf = surface(x, z); return sf === S.OB && centerInfo(x, z, tmpCI).d <= obDist && tmpCI.s >= -45 && tmpCI.s <= Ls + 48; };

    function waterAt(x, z, out) { for (let i = 0; i < water.length; i++) if (sdPoly(water[i], x, z, out) < out) return water[i]; return null; }
    function surface(x, z) {
      const w = waterAt(x, z, 0); if (w) return S.WATER;
      const g = sdPoly(GP, x, z, fringeW);
      if (g < 0) return S.GREEN;
      if (inAny(sand, x, z)) {   // round 33: the beach under the bluffs, sand on a canyon floor; past the OB line too (Pebble 9, 13's beach)
        if (offAt(centerInfo(x, z, tmpCI))) return S.OB;
        if (tmpCI.d > obDist) { const sc = clamp(tmpCI.s, 0, Ls), p = pointAtS(sc); if (ground(x, z) < ground(p.x, p.z) - OFF.below) return S.OB; }
        return S.SAND;
      }
      if (g < fringeW) return S.FRINGE;
      centerInfo(x, z, tmpCI);
      if (tmpCI.d > obDist || tmpCI.s < -45 || tmpCI.s > Ls + 48) return S.OB;
      if (inAny(tees, x, z) || Math.abs(x) < 1.5 && Math.abs(z) < 2) return x * x + z * z < 400 ? S.TEE : S.FAIRWAY;
      if (inAny(fair, x, z) && !inAny(fairHoles, x, z) || inAny(others, x, z)) return S.FAIRWAY;
      return offAt(tmpCI) ? S.OB : S.ROUGH;   // round 33: below a cliff, on the beach, past the survey
    }
    const pondAt = (x, z) => { const w = waterAt(x, z, 0.5); if (w) w.y = levelAt(w, x, z); return w; };
    const NE = 0.06;
    function normal(x, z, out) {
      const hx = (height(x + NE, z) - height(x - NE, z)) / (2 * NE), hz = (height(x, z + NE) - height(x, z - NE)) / (2 * NE);
      const l = Math.sqrt(hx * hx + 1 + hz * hz); out.x = -hx / l; out.y = 1 / l; out.z = -hz / l; return out;
    }

    // pin: ours (the club moves it daily): at least 4 m on, on ground gentle enough to stop a ball for a metre around
    const tn = { x: 0, y: 0, z: 0 }, prnd = mulberry32(cfg.seed ^ 0x9137);
    const slopeAt = (x, z) => { normal(x, z, tn); return Math.sqrt(1 - tn.y * tn.y) / tn.y; };
    let pin = null, bestSl = 1e9;
    for (let i = 0; i < 160; i++) {
      const x = lerp(GP.x0, GP.x1, prnd()), z = lerp(GP.z0, GP.z1, prnd()); if (sdPoly(GP, x, z, 0) > -4) continue;
      let sl = 0; for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) sl = Math.max(sl, slopeAt(x + a, z + b));
      if (sl < bestSl) { bestSl = sl; pin = { x, z }; }
      if (sl < 0.025) break;
    }
    pin = pin || { x: green.x, z: green.z }; pin.y = height(pin.x, pin.z);

    // trees: every crown the survey found near the hole, at its real place, height, width and lowest branch
    let cleared = 0; const trees = [], treeGrid = new Map(), tcell = 12;
    for (let ti = 0; ti < R.trees2.length; ti++) {
      const [e, n, h, r, base] = R.trees2[ti];
      const x = X(e, n), z = Z(e, n);
      if (x < bounds.minX + 4 || x > bounds.maxX - 4 || z < bounds.minZ + 4 || z > bounds.maxZ - 4 || x * x + z * z < 25) continue;
      // the way off the tee is clear today: the 2018 survey still has the trees that stood where the 5th and 13th tees were moved back to
      // round 33: never a tree a scenery file placed on purpose (Little Course 4's tree in front of the bunker was cleared by this, since
      // on a short par 3 the first 80 m is the whole hole)
      centerInfo(x, z, tmpCI); if (!R.trees2[ti][5] && tmpCI.s < Math.max(fwStart, 60) + 20 && tmpCI.d < 6 + Math.min(r, 5)) { cleared++; continue; }
      const t = kitShape(R.kit[ti], x, z, h, r, base);   // round 18: the kit's shape (the round 8 rule without a scenery file)
      t.rule = R.rule[ti]; t.h = h; t.e = e; t.n = n;
      t.sc = 1; t.y = height(x, z); t.rnd = hash01(e, n); trees.push(t);
      const key = Math.floor(x / tcell) + ',' + Math.floor(z / tcell); let a = treeGrid.get(key); if (!a) treeGrid.set(key, a = []); a.push(t);
    }
    function treesNear(x, z) {
      const cx = Math.floor(x / tcell), cz = Math.floor(z / tcell), out = [];
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const a = treeGrid.get((cx + i) + ',' + (cz + j)); if (a) for (const t of a) out.push(t); }
      return out;
    }

    // round 19: the scenery's buildings in this hole's frame (their box plus 0.5 m, as the roof filter above uses), so a drop or a
    // replay never lands inside one and a ball that stops inside one gets a free drop (the engine has no walls: balls fly through them)
    const blds = [];
    for (const B of R.blds || []) {
      const p = new Float32Array(B.p.length); let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
      for (let i = 0; i < p.length; i += 2) { const x = p[i] = X(B.p[i], B.p[i + 1]), z = p[i + 1] = Z(B.p[i], B.p[i + 1]); x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
      const P = { p, x0, x1, z0, z1 }; if (inView(P)) blds.push(P);
    }
    const inBuilding = (x, z) => { for (let i = 0; i < blds.length; i++) if (sdPoly(blds[i], x, z, 0) < 0) return true; return false; };
    const windSpd = rand() * 4, windDir = rand() * Math.PI * 2, stimp = REAL_STIMP[COURSES[cfg.course].key] || 9.5, greenRoll = (1.83 * 1.83) / (2 * stimp * 0.3048) / G;
    // gate R2-5: what the lie card calls a rough lie painted as the scenery file's native band or woods floor (`native.name`,
    // `woodsName`: Augusta's pine straw), so the card and the ground agree. The lie plays as rough either way
    const SCn = scenery(COURSES[cfg.course].key) || {}, natN = SCn.native && SCn.native.name, woodN = SCn.woodsName, ciL = { d: 0, s: 0, side: 1 };
    const lieName = (natN || woodN) ? (x, z) => {
      if (surface(x, z) !== S.ROUGH) return null;
      if (woodN && inAny(woods, x, z)) return woodN;
      if (natN) { centerInfo(x, z, ciL); if (ciL.d >= (SCn.native.from || 40) && ciL.s > -60 && ciL.s < Ls + 70) return natN; }
      return null;
    } : null;
    return {
      cfg, par, tier, course: cfg.course, courseKey: COURSES[cfg.course].key, len: Ls, yards: Math.round(Ls * M2YD), lieName,
      real: { green: GP, fair, fairHoles, tees, sand, woods, others, water, levelAt, cleared, toMap, frame: { oE, oN, fE, fN }, blds }, inBuilding, offCourse,   // round 18: frame, the map frame to hole frame transform   // round 11: toMap (hole frame to the data's map frame) for the coastline
      pts, green, grx: gR, grz: gR, grx0: gR, grz0: gR, footEdge: 1, grot: 0, gc: 1, gs: 0, fringeW, pin, tee: { x: 0, z: 0, y: teeH, rot: teeRot },
      bunkers: [], ponds: [], trees, bounds, W, obDist, fwStart,
      wind: { x: Math.sin(windDir) * windSpd, z: Math.cos(windDir) * windSpd, speed: windSpd, dir: windDir }, stimp, greenRoll,
      height, surface, normal, centerInfo, fwHalf, greenQ, footQ: greenQ, ellQ: () => 9, pondAt, treesNear, greenH: height, pointAtS,
    };
  }
  const hash01 = (a, b) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); };

  /* ---------- ball physics ---------- */
  function Ball() {
    this.x = 0; this.y = 0; this.z = 0;
    this.vx = 0; this.vy = 0; this.vz = 0;
    this.wx = 0; this.wy = 0; this.wz = 0;
    this.state = 'rest'; this.t = 0; this.bounces = 0; this.path = [];
    this.cupT = 0; this.drop = 0; this.lipped = 0; this.canopyN = 0; this.hangE = 0; this.hangT = 0; this.hangDrop = false; this.hung = 0; this.obT = 0; this.obK = 0; this.obAsked = 0; this.obC = null; this.obGo = 0; this.obFx = this.obFz = null;
    this.maxY = 0; this.landed = false; this.carry = 0;
    this.sx = 0; this.sz = 0;
  }
  const _n = { x: 0, y: 0, z: 0 };

  Ball.prototype.place = function (hole, x, z) {
    this.x = x; this.z = z; this.y = hole.height(x, z) + BALL_R;
    this.vx = this.vy = this.vz = 0; this.wx = this.wy = this.wz = 0;
    this.state = 'rest';
  };

  // aim: radians (0 = +z). spinRpm backspin, sideRpm (+ = slice/right)
  Ball.prototype.launch = function (speed, launchDeg, aim, spinRpm, sideRpm) {
    const la = launchDeg * Math.PI / 180;
    const dx = Math.sin(aim), dz = Math.cos(aim);
    this.vx = dx * Math.cos(la) * speed; this.vz = dz * Math.cos(la) * speed; this.vy = Math.sin(la) * speed;
    // right vector = d x up = (dx,0,dz)x(0,1,0) = (-dz, 0, dx)
    const rx = -dz, rz = dx;
    const b = spinRpm * RPM, s = sideRpm * RPM;
    this.wx = rx * b; this.wz = rz * b; this.wy = -s;
    this.state = 'air'; this.t = 0; this.bounces = 0; this.landed = false;
    this.sx = this.x; this.sz = this.z; this.maxY = this.y; this.carry = 0;
    this.cupT = 0; this.drop = 0; this.lipped = 0; this.canopyN = 0; this.hangE = 0; this.hangT = 0; this.hangDrop = false; this.hung = 0; this.obT = 0; this.obK = 0; this.obAsked = 0; this.obC = null; this.obGo = 0; this.obFx = this.obFz = null;
    this.y += 0.01;
    this.path = [[this.x, this.y, this.z]]; this.pk = 0;
  };
  Ball.prototype.putt = function (hole, speed, aim) {
    this.vx = Math.sin(aim) * speed; this.vz = Math.cos(aim) * speed; this.vy = 0;
    this.wx = this.wy = this.wz = 0;
    this.state = 'roll'; this.t = 0; this.bounces = 0; this.landed = true;
    this.sx = this.x; this.sz = this.z; this.maxY = this.y; this.carry = 0;
    this.cupT = 0; this.drop = 0; this.lipped = 0; this.canopyN = 0; this.hangE = 0; this.hangT = 0; this.hangDrop = false; this.hung = 0; this.obT = 0; this.obK = 0; this.obAsked = 0; this.obC = null; this.obGo = 0; this.obFx = this.obFz = null;
  };

  function windAt(hole, hag, out) {
    const f = clamp(0.35 + 0.65 * (hag / 18), 0.35, 1.1);
    out.x = hole.wind.x * f; out.z = hole.wind.z * f;
  }
  const _w = { x: 0, z: 0 };

  function airAcc(b, vx, vy, vz, wnx, wnz, out) {
    const rx = vx - wnx, ry = vy, rz = vz - wnz;
    const sp = Math.sqrt(rx * rx + ry * ry + rz * rz) || 1e-6;
    const om = Math.sqrt(b.wx * b.wx + b.wy * b.wy + b.wz * b.wz);
    const Sp = BALL_R * om / sp;
    const CD = 0.215 + 0.19 * Math.min(Sp, 0.5);
    let ax = -KAIR * CD * sp * rx, ay = -KAIR * CD * sp * ry - G, az = -KAIR * CD * sp * rz;
    if (om > 1) {
      const CL = Math.min(0.36, 0.52 * Math.pow(Sp, 0.42));
      let cx = b.wy * rz - b.wz * ry, cy = b.wz * rx - b.wx * rz, cz = b.wx * ry - b.wy * rx;
      const cm = Math.sqrt(cx * cx + cy * cy + cz * cz) || 1e-6;
      const L = KAIR * CL * sp * sp / cm;
      ax += cx * L; ay += cy * L; az += cz * L;
    }
    out[0] = ax; out[1] = ay; out[2] = az;
  }
  const _a1 = [0, 0, 0], _a2 = [0, 0, 0];

  // ev: array to push events into. returns nothing.
  Ball.prototype.step = function (hole, dt, ev) {
    if (this.state === 'rest' || this.state === 'holed' || this.state === 'water' || this.state === 'ob') return;
    this.t += dt;
    if (this.state === 'air') this.stepAir(hole, dt, ev);
    else if (this.state === 'roll') this.stepRoll(hole, dt, ev);
    if (this.path && ++this.pk >= 3) { this.pk = 0; if (this.path.length < 4000) this.path.push([this.x, this.y, this.z]); }
    if (this.t > 40 && (this.state === 'air' || this.state === 'roll')) { this.timeOut(hole, ev); return; }
    if (this.landed && OBEND.on && !this.noObEnd && (this.state === 'roll' || this.state === 'air')) this.obWatch(hole, dt, ev);
  };
  // round 29: the 40 s time-out. It used to stop the ball wherever it was, so one caught mid-hop on a steep bank (Pebble Beach 5)
  // rested 0.22 m in the air and the next shot was played from there. Now it's set down on the ground under it, and the lie there
  // decides: water is water (the game's penalty drop), anything else is a rest (out of bounds and buildings are judged by the game)
  Ball.prototype.timeOut = function (hole, ev) {
    this.vx = this.vy = this.vz = 0; this.wx = this.wy = this.wz = 0; this.hangE = 0;
    if (hole.surface(this.x, this.z) === S.WATER) {
      const w = hole.pondAt(this.x, this.z); if (w) this.y = w.y;
      this.state = 'water'; ev.push({ type: 'water', timeout: true }); return;
    }
    this.y = hole.height(this.x, this.z) + BALL_R; this.state = 'rest'; ev.push({ type: 'rest', timeout: true });
  };
  // round 29: out of bounds is called once the ball stops. On a few slopes past the boundary (Torrey Pines South 4's bluff) a ball
  // kept rolling 15-40 s first. Once a landed ball has been out of bounds for OBEND.t s straight, a copy of it is played on to where
  // it would finish, with the same steps (the physics has no randomness, so the copy's finish is the real one). The copy runs
  // OBEND.steps steps for each of the ball's own (about a second of real time at most), so no frame waits on it. If the copy
  // finishes out of bounds, the shot ends at the ball's next step out of bounds and on the ground (or within OBEND.hop of it), where
  // it is, with state 'ob'; if it would come back in, end in water or drop in, nothing changes and it isn't asked again this shot.
  // Only the wait changes: the call is always the one the full roll makes
  const OBEND = { on: true, t: 2, hop: 0.05, steps: 40 };
  Ball.prototype.obWatch = function (hole, dt, ev) {
    if (this.obAsked === 2) return;   // 2: the copy finished in bounds (or in water, or in the cup): let it roll
    const c = this.obC;
    if (c) {   // the copy is running
      for (let n = 0; n < OBEND.steps && (c.state === 'air' || c.state === 'roll'); n++) { c.ev.length = 0; c.step(hole, dt, c.ev); }
      if (c.state === 'air' || c.state === 'roll') return;
      this.obC = null;
      if (c.state === 'ob' || c.state === 'rest' && hole.surface(c.x, c.z) === S.OB) { this.obGo = c.t; this.obFx = c.x; this.obFz = c.z; } else { this.obAsked = 2; return; }   // round 29 review: obFx/obFz, where it would have stopped (the shot log and the range use it)
    }
    if (!this.obGo) {
      if (this.obAsked || (this.obK = (this.obK || 0) + 1) < 8) return;   // looked at every 8th step (1/30 s): it's on every rolling ball
      this.obK = 0;
      if (hole.surface(this.x, this.z) !== S.OB) { this.obT = 0; return; }
      if ((this.obT = (this.obT || 0) + 8 * dt) < OBEND.t) return;
      this.obAsked = 1;
      const k = this.obC = Object.assign(Object.create(Ball.prototype), this); k.path = null; k.noObEnd = true; k.ev = [];
      return;
    }
    // the copy finished out of bounds: end it here, once the ball is out of bounds and down
    if (hole.surface(this.x, this.z) !== S.OB || this.state === 'air' && this.y - BALL_R - hole.height(this.x, this.z) > OBEND.hop) return;
    this.vx = this.vy = this.vz = 0; this.wx = this.wy = this.wz = 0;
    this.y = hole.height(this.x, this.z) + BALL_R; this.state = 'ob'; ev.push({ type: 'ob', early: true, t: this.obGo });
  };

  Ball.prototype.stepAir = function (hole, dt, ev) {
    const gh0 = hole.height(this.x, this.z);
    windAt(hole, this.y - gh0, _w);
    // RK2 midpoint
    airAcc(this, this.vx, this.vy, this.vz, _w.x, _w.z, _a1);
    const mvx = this.vx + _a1[0] * dt * 0.5, mvy = this.vy + _a1[1] * dt * 0.5, mvz = this.vz + _a1[2] * dt * 0.5;
    airAcc(this, mvx, mvy, mvz, _w.x, _w.z, _a2);
    this.x += mvx * dt; this.y += mvy * dt; this.z += mvz * dt;
    this.vx += _a2[0] * dt; this.vy += _a2[1] * dt; this.vz += _a2[2] * dt;
    const decay = Math.exp(-dt / 22);
    this.wx *= decay; this.wy *= decay; this.wz *= decay;
    if (this.y > this.maxY) this.maxY = this.y;

    // trees
    if (hole.trees.length) this.treeCollide(hole, ev, true);

    const gh = hole.height(this.x, this.z);
    // water surface
    const pond = this.y < gh + 3 ? hole.pondAt(this.x, this.z) : null;
    if (pond && this.y - BALL_R < pond.y && hole.surface(this.x, this.z) === S.WATER) {
      this.state = 'water'; this.y = pond.y; ev.push({ type: 'water' }); return;
    }
    if (this.y - BALL_R >= gh) return;

    // ground contact
    hole.normal(this.x, this.z, _n);
    this.y = gh + BALL_R;
    const vn = this.vx * _n.x + this.vy * _n.y + this.vz * _n.z;
    if (vn >= 0) return;
    const surf = hole.surface(this.x, this.z);
    if (!this.landed) {
      this.landed = true;
      this.carry = Math.hypot(this.x - this.sx, this.z - this.sz);
      ev.push({ type: 'land', surf, x: this.x, z: this.z });
    }
    // dunk
    const pdx = this.x - hole.pin.x, pdz = this.z - hole.pin.z;
    if (pdx * pdx + pdz * pdz < CUP_R * CUP_R * 1.1) { this.holeOut(hole, ev); return; }
    if (surf === S.WATER) { this.state = 'water'; ev.push({ type: 'water' }); return; }

    const impact = -vn;
    const sp = SP[surf];
    // tangential velocity
    let tx = this.vx - vn * _n.x, ty = this.vy - vn * _n.y, tz = this.vz - vn * _n.z;
    let tm = Math.sqrt(tx * tx + ty * ty + tz * tz);
    if (impact < 1.1) {
      this.vx = tx; this.vy = ty; this.vz = tz;
      this.state = 'roll';
      this.wx *= 0.2; this.wy *= 0.2; this.wz *= 0.2;
      return;
    }
    this.bounces++;
    const e = sp.e * clamp(1 - impact / 38, 0.3, 1);
    // backspin relative to tangential direction: axis = t x n
    let bs = 0;
    if (tm > 1e-4) {
      const ux = tx / tm, uy = ty / tm, uz = tz / tm;
      const ax = uy * _n.z - uz * _n.y, ay = uz * _n.x - ux * _n.z, az = ux * _n.y - uy * _n.x;
      bs = this.wx * ax + this.wy * ay + this.wz * az; // rad/s, + = backspin
      // target tangential speed (rolling w/o slip): (5v - 2*w*r*grip)/7
      const vRoll = (5 * tm - 2 * bs * BALL_R * sp.grip) / 7;
      const maxDv = sp.mu * (1 + e) * impact;
      let vNew = Math.min(tm, Math.max(tm - maxDv, vRoll));
      // turf softness
      vNew *= (1 - sp.turf * clamp(impact / 16, 0, 1));
      if (vNew < 0) vNew = Math.max(vNew, -Math.min(0.12 * tm, 2.2));
      const f = vNew / tm;
      tx *= f; ty *= f; tz *= f;
      ev.push({ type: 'bounce', surf, impact, spinBack: vNew < 0 });
    }
    this.vx = tx + _n.x * impact * e; this.vy = ty + _n.y * impact * e; this.vz = tz + _n.z * impact * e;
    this.wx *= 0.25; this.wy *= 0.25; this.wz *= 0.25;
    if (surf === S.SAND && impact > 6) { // plug-ish
      this.vx *= 0.25; this.vz *= 0.25; this.vy *= 0.2;
    }
  };

  Ball.prototype.stepRoll = function (hole, dt, ev) {
    if (this.hangE > 0) {   // round 20: hanging on the lip (state stays 'roll' until it drops or settles)
      this.hangT += dt; this.vx = this.vy = this.vz = 0;
      if (this.hangT < this.hangE) return;
      this.hangE = 0;
      if (this.hangDrop) {   // it topples in: a nudge toward the centre, then the drop as any other
        const cx = hole.pin.x - this.x, cz = hole.pin.z - this.z, l = Math.hypot(cx, cz) || 1;
        this.vx = cx / l * LIP.nudge; this.vz = cz / l * LIP.nudge; this.holeOut(hole, ev); return;
      }
      this.state = 'rest'; ev.push({ type: 'rest' }); return;
    }
    hole.normal(this.x, this.z, _n);
    const surf = hole.surface(this.x, this.z);
    if (surf === S.WATER) { this.state = 'water'; ev.push({ type: 'water' }); return; }
    // remove normal velocity
    const vn = this.vx * _n.x + this.vy * _n.y + this.vz * _n.z;
    if (vn < 0) { this.vx -= vn * _n.x; this.vy -= vn * _n.y; this.vz -= vn * _n.z; }
    // gravity along surface (rolling sphere: 5/7)
    const gx = G * _n.y * _n.x, gy = -G + G * _n.y * _n.y, gz = G * _n.y * _n.z;
    const k57 = 5 / 7;
    const sp = Math.sqrt(this.vx * this.vx + this.vy * this.vy + this.vz * this.vz);
    // round 33: a ball creeping on ground off the course (a cliff face) is out of bounds wherever it stops: stop it there
    if (surf === S.OB && sp < OFF.still && hole.offCourse && hole.offCourse(this.x, this.z)) { this.vx = this.vy = this.vz = 0; this.state = 'rest'; ev.push({ type: 'rest' }); return; }
    const rollC = rollRes(hole, surf, sp) * G;
    const gmag = Math.sqrt(gx * gx + gy * gy + gz * gz) * k57;
    // round 19: stop wherever the slope can't beat the grass. It was gmag < 0.95 x rollC, which left a dead band (0.95-1.0) where a ball
    // could neither stop nor roll: friction zeroed it each step, the slope nudged it again, and it crept a few cm for up to the 40 s
    // time-out with the camera waiting (13 of 30,000 bot putts; 67 over 20 s)
    if (sp < 0.05 && gmag < rollC) {
      // round 19: a ball that stops with its centre over the cup drops in (it stopped on top of the hole 60 times in 295,000 bot shots)
      { const cx = this.x - hole.pin.x, cz = this.z - hole.pin.z; if (cx * cx + cz * cz < CUP_R * CUP_R) { this.holeOut(hole, ev); return; }
        // round 20: a ball that stops hanging over the lip (its centre within one drawn ball radius outside the cup's edge) waits a
        // moment, then drops in with a chance that rises with how far it hangs over (LIP: 0 just touching, 50% half over, all of it
        // with the centre on the edge). Seeded from where it stopped, so a replay of the same putt does the same
        const o = 1 - (Math.sqrt(cx * cx + cz * cz) - CUP_R) / GREEN_R;
        if (o > 0 && !this.hung) {
          this.hung = 1; this.hangT = 0; this.hangE = LIP.t0 + (LIP.t1 - LIP.t0) * hash01(this.z * 7919 + 0.37, this.x * 7919 - 0.71);
          this.hangDrop = hash01(this.x * 7919 + 1.3, this.z * 7919 + 2.9) < LIP.k * Math.min(1, o);
          this.vx = this.vy = this.vz = 0; this.y = hole.height(this.x, this.z) + BALL_R;
          ev.push({ type: 'hang', o, drop: this.hangDrop, T: this.hangE }); return;
        } }
      this.vx = this.vy = this.vz = 0; this.state = 'rest';
      this.y = hole.height(this.x, this.z) + BALL_R;
      ev.push({ type: 'rest' }); return;
    }
    let ax = gx * k57, ay = gy * k57, az = gz * k57;
    if (sp > 1e-5) { ax -= rollC * this.vx / sp; ay -= rollC * this.vy / sp; az -= rollC * this.vz / sp; }
    const ovx = this.vx, ovz = this.vz;
    this.vx += ax * dt; this.vy += ay * dt; this.vz += az * dt;
    // friction can't reverse direction on its own
    if (sp > 1e-5 && (this.vx * ovx + this.vz * ovz) < 0 && gmag < rollC) {
      this.vx = this.vy = this.vz = 0;
    }
    this.x += this.vx * dt; this.z += this.vz * dt; this.y += this.vy * dt;
    const gh = hole.height(this.x, this.z);
    const gap = this.y - BALL_R - gh;
    if (gap > 0.004 + 0.6 * G * dt * dt && sp > 2.5) {
      this.state = 'air'; // launched off a crest
    } else {
      this.y = gh + BALL_R;
    }
    // trees (trunks)
    if (hole.trees.length) this.treeCollide(hole, ev, false);
    // cup
    const pdx = this.x - hole.pin.x, pdz = this.z - hole.pin.z;
    const pd = Math.sqrt(pdx * pdx + pdz * pdz);
    if (pd < CUP_R) {
      if (!(this.cupT > 0)) {   // Beta 1 gate: where its track crosses the cup (share of the radius off the middle) and how fast
        const v = Math.hypot(this.vx, this.vz) || 1e-9; this.cupV = v; this.cupF = Math.abs(pdx * this.vz - pdz * this.vx) / v / CUP_R;
      }
      this.cupT += dt;
      this.drop = 0.5 * G * this.cupT * this.cupT;
      if (this.drop > GREEN_R) { this.holeOut(hole, ev); return; }   // round 8: the ball as drawn
    } else if (this.cupT > 0) {
      const sev = clamp(this.drop / GREEN_R, 0, 1);
      const spd = Math.hypot(this.vx, this.vz);
      // round 8: a gentle ball topples in however little of the cup it caught; a firm one has to have dropped far enough to hit
      // the back wall below its equator (CUP)
      if (spd < CUP.max && sev >= CUP.need * clamp((spd - CUP.gentle) / (CUP.firm - CUP.gentle), 0, 1)) { this.holeOut(hole, ev); return; }
      if (this.cupF <= CUP.centre && this.cupV <= CUP.centreV) { this.holeOut(hole, ev); return; }   // Beta 1 gate: centre of the cup
      // otherwise it rides the lip
      const nx = pdx / (pd || 1), nz = pdz / (pd || 1);
      // deflect away from cup center, lose speed
      const keep = 1 - 0.55 * sev;
      const dirx = this.vx / (spd || 1), dirz = this.vz / (spd || 1);
      let ndx = dirx + nx * 0.6 * sev, ndz = dirz + nz * 0.6 * sev;
      const nl = Math.hypot(ndx, ndz) || 1;
      this.vx = ndx / nl * spd * keep; this.vz = ndz / nl * spd * keep;
      this.cupT = 0; this.drop = 0; this.lipped++;
      ev.push({ type: 'lip', sev });
    }
  };

  // tree response (round 4). Canopy: a bouncy surface: the velocity reflects about the canopy's outward normal, keeping
  // e of the normal speed and keepT of the tangential speed, turned by up to scatterDeg (seeded from the tree), spin x spin.
  // Trunk: a hard bounce (normal restitution trunkE, then x trunkKeep). The same tree is ignored for `ignore` s after a hit.
  // keepT is 0.55, not the brief's 0.75: with 0.75 a glancing hit keeps up to 75% of its speed (the round 4 target is 25-55%)
  // round 19: maxCanopy: after this many crown hits in one shot the leaves stop holding the ball and it drops through to the ground
  // (trunks still stop it). Slow balls used to sit on a crown, or pinball between two overlapping ones, for 7 s on average and up to
  // the 40 s time-out (141 of 9,380 bot shots fired into trees: 10 to 118 crown hits each). 97% of tree hits take 4 or fewer
  const TREE = { e: 0.3, keepT: 0.55, scatterDeg: 8, spin: 0.5, ignore: 0.25, trunkE: 0.5, trunkKeep: 0.7, maxCanopy: 6 };
  Ball.prototype.treeCollide = function (hole, ev, air) {
    const near = hole.treesNear(this.x, this.z);
    for (let i = 0; i < near.length; i++) {
      const t = near[i];
      // just bounced off this tree (this shot): let it get clear
      if (t === this.tIgn && this.sx === this.tIgnSx && this.sz === this.tIgnSz && this.t >= this.tIgnT && this.t < this.tIgnT + TREE.ignore) continue;
      const dx = this.x - t.x, dz = this.z - t.z;
      const hd = Math.sqrt(dx * dx + dz * dz);
      const hy = this.y - t.y;
      // trunk
      if (t.trunkR > 0 && hy < t.trunkH + (t.kind === 'cactus' ? 0 : 0.5) && hd < t.trunkR + BALL_R) {
        const nx = dx / (hd || 1), nz = dz / (hd || 1);
        const vn = this.vx * nx + this.vz * nz;
        if (vn < 0) {
          const vin = Math.sqrt(this.vx * this.vx + this.vy * this.vy + this.vz * this.vz);
          this.vx -= (1 + TREE.trunkE) * vn * nx; this.vz -= (1 + TREE.trunkE) * vn * nz;
          this.vx *= TREE.trunkKeep; this.vz *= TREE.trunkKeep;
          this.x = t.x + nx * (t.trunkR + BALL_R + 0.01); this.z = t.z + nz * (t.trunkR + BALL_R + 0.01);
          this.tIgn = t; this.tIgnT = this.t; this.tIgnSx = this.sx; this.tIgnSz = this.sz;
          ev.push({ type: 'tree', hard: true, vin, vout: Math.sqrt(this.vx * this.vx + this.vy * this.vy + this.vz * this.vz) });
          continue;
        }
      }
      if (!air || t.cr <= 0 || this.canopyN >= TREE.maxCanopy) continue;
      // canopy: round trees a sphere; pines a cone (approximated by a shrinking circle at the ball's height) over a short cylinder
      let cr = t.cr, nx, ny, nz, px, py, pz;
      if (t.kind === 'pine') {
        const top = t.trunkH + t.ch; if (hy > top) continue;
        const q = (top - hy) / t.ch; cr = t.cr * clamp(q, 0, 1.1);
        if (hd >= cr) continue;
        const ux = dx / (hd || 1), uz = dz / (hd || 1), k = q < 1.1 ? t.cr / t.ch : 0, l = Math.sqrt(1 + k * k);
        nx = ux / l; ny = k / l; nz = uz / l;
        px = t.x + ux * (cr + 0.02); py = this.y; pz = t.z + uz * (cr + 0.02);
      } else {
        const ey = t.ey || 1, ddy = (this.y - (t.y + t.cy)) / ey, d2 = dx * dx + ddy * ddy + dz * dz;   // round 18: ey < 1, a flattened crown
        if (d2 >= cr * cr) continue;
        const d = Math.sqrt(d2) || 1, ux = dx / d, uy = ddy / d, uz = dz / d, gl = Math.sqrt(ux * ux + uy * uy / (ey * ey) + uz * uz) || 1;
        nx = ux / gl; ny = uy / ey / gl; nz = uz / gl;
        px = t.x + ux * (cr + 0.02); py = t.y + t.cy + uy * (cr + 0.02) * ey; pz = t.z + uz * (cr + 0.02);
      }
      const vn = this.vx * nx + this.vy * ny + this.vz * nz;
      if (vn >= 0) continue;   // already on its way out
      const vin = Math.sqrt(this.vx * this.vx + this.vy * this.vy + this.vz * this.vz);
      // reflection: tangential part kept x keepT, normal part reversed x e
      let rx = (this.vx - vn * nx) * TREE.keepT - vn * TREE.e * nx;
      let ry = (this.vy - vn * ny) * TREE.keepT - vn * TREE.e * ny;
      let rz = (this.vz - vn * nz) * TREE.keepT - vn * TREE.e * nz;
      // scatter: turn the exit by up to scatterDeg about a direction picked from the tree's seed
      const rs = Math.sqrt(rx * rx + ry * ry + rz * rz) || 1, r = t.rnd * 1000 + this.t * 37.1;
      const ang = TREE.scatterDeg * Math.PI / 180 * Math.abs(Math.sin(r * 2.1)), az = r * 1.7;
      let ax = ry * 0 - rz * 1, ay = rz * 0 - rx * 0, azz = rx * 1 - ry * 0;          // exit x up
      if (ax * ax + azz * azz < 1e-9 * rs * rs) { ax = 1; ay = 0; azz = 0; }
      let al = Math.sqrt(ax * ax + ay * ay + azz * azz); ax /= al; ay /= al; azz /= al;
      const ex = rx / rs, ey = ry / rs, ez = rz / rs;
      const bx = ey * azz - ez * ay, by = ez * ax - ex * azz, bz = ex * ay - ey * ax;     // exit x a
      const kx = ax * Math.cos(az) + bx * Math.sin(az), ky = ay * Math.cos(az) + by * Math.sin(az), kz = azz * Math.cos(az) + bz * Math.sin(az);
      const ca = Math.cos(ang), sa = Math.sin(ang);
      let sx = (ex * ca + kx * sa) * rs, sy = (ey * ca + ky * sa) * rs, sz = (ez * ca + kz * sa) * rs;
      // never scattered back into the leaves
      const sn = sx * nx + sy * ny + sz * nz;
      if (sn < 0) { sx -= 2 * sn * nx; sy -= 2 * sn * ny; sz -= 2 * sn * nz; }
      this.vx = sx; this.vy = sy; this.vz = sz;
      this.wx *= TREE.spin; this.wy *= TREE.spin; this.wz *= TREE.spin;
      this.x = px; this.y = py; this.z = pz;
      this.tIgn = t; this.tIgnT = this.t; this.tIgnSx = this.sx; this.tIgnSz = this.sz; this.canopyN++;
      ev.push({ type: 'tree', hard: false, vin, vout: rs, nx, ny, nz, rx: ex, ry: ey, rz: ez });
    }
  };

  Ball.prototype.holeOut = function (hole, ev) {
    this.sink = { x: this.x, y: this.y - (this.drop || 0), z: this.z, vx: this.vx, vz: this.vz };
    this.state = 'holed'; this.x = hole.pin.x; this.z = hole.pin.z;
    this.y = hole.pin.y - 0.06; this.vx = this.vy = this.vz = 0;
    ev.push({ type: 'holed' });
  };

  /* ---------- flat test hole + calibration ---------- */
  const FLAT = {
    pin: { x: 0, z: 1e6, y: 0 }, wind: { x: 0, z: 0 }, trees: [], greenRoll: 0.05,
    height() { return 0; }, surface() { return S.FAIRWAY; }, pondAt() { return null; },
    normal(x, z, o) { o.x = 0; o.y = 1; o.z = 0; return o; }, treesNear() { return []; },
  };

  function simCarry(club, speed, power, spinMul, hole, startX, startZ, aim, opts) {
    hole = hole || FLAT;
    const b = new Ball();
    b.place(hole, startX || 0, startZ || 0);
    const p = power;
    b.launch(speed * p, club.loft, aim || 0, club.spin * spinMul * partialSpin(club, p), 0);   // round 16.2: shotParams' part-swing spin
    const ev = [];
    let n = 0;
    while (b.state === 'air' && !b.landed && n < 20000) { b.step(hole, DT, ev); n++; }
    const res = { carry: b.carry || Math.hypot(b.x - b.sx, b.z - b.sz), apex: b.maxY - (hole.height(startX || 0, startZ || 0) + BALL_R), x: b.x, z: b.z, t: b.t };
    if (opts && opts.full) {
      while (b.state === 'air' || b.state === 'roll') { b.step(hole, DT, ev); if (++n > 60000) break; }
      res.total = Math.hypot(b.x - b.sx, b.z - b.sz); res.fx = b.x; res.fz = b.z; res.state = b.state;
    }
    return res;
  }

  // round 14: the adult baseline bag (the carries above, at 105 mph with neutral clubs), kept so a bag can be rebuilt from it
  const BASE = CLUBS.map((c) => Object.assign({}, c));
  // solve the head speed for a full swing's carry, and the swing meter's linear-in-carry table (the round 1 calibration, per club)
  const SOLVED = {};   // round 14: by carry | loft | spin, so rebuilding a bag only re-solves the clubs that changed
  function solveClub(c) {
    const target = c.carry / M2YD, key = c.carry.toFixed(2) + '|' + c.loft.toFixed(3) + '|' + Math.round(c.spin);
    c.fullCarry = target;
    const hit = SOLVED[key];
    if (hit) { c.speed = hit.speed; c.table = hit.table; return; }
    let lo = 10, hi = 95;
    for (let i = 0; i < 24; i++) {
      const mid = (lo + hi) / 2;
      const r = simCarry(c, mid, 1, 1);
      if (r.carry < target) lo = mid; else hi = mid;
    }
    c.speed = (lo + hi) / 2;
    c.table = []; // [speedFraction, carry]
    for (let sf = 0.1; sf <= 1.1301; sf += 0.03) c.table.push([sf, simCarry(c, c.speed, sf, 1).carry]);
    SOLVED[key] = { speed: c.speed, table: c.table };
  }
  let calibrated = false;
  function calibrate() {
    if (calibrated) return;
    for (const c of CLUBS) if (!c.putter) solveClub(c);
    calibrated = true;
  }
  // round 14: build the bag. spec[i] (one per slot, null = empty) gives the final multipliers for that slot's club: carryMul (swing
  // speed, head, shaft and flex fit already multiplied in), launchDelta, spinMul, devMul, curveMul, drawBias, mishitKeep; the putter's
  // puttDevMul, torqueFree, moi; plus name / item for display. The CLUBS entries are changed in place, so every index-based caller
  // keeps working. An empty slot keeps a neutral club (scaled by speed) so nothing breaks if it is ever reached, flagged empty
  function calibrateBag(spec, speedMul) {
    for (let i = 0; i < CLUBS.length; i++) {
      const b = BASE[i], c = CLUBS[i], f = spec && spec[i];
      for (const k of Object.keys(c)) delete c[k];
      Object.assign(c, b);
      c.empty = !f;
      if (b.putter) {
        c.puttDevMul = f && f.puttDevMul != null ? f.puttDevMul : 1; c.torqueFree = !!(f && f.torqueFree); c.moi = (f && f.moi) || 'mid';
        // round 15: off-centre pace (null = the House putter, which keeps the old behaviour), fitting, the grip's line and lean
        c.speedNoiseMul = f && f.speedNoiseMul != null ? f.speedNoiseMul : null; c.fitted = !!(f && f.fitted); c.lineMul = (f && f.lineMul) || 1; c.puttLaunch = (f && f.puttLaunch) || 0;
      } else {
        const sm = f && f.carryMul != null ? f.carryMul : (speedMul ? speedMul[i] : 1);
        c.carry = b.carry * sm;
        c.loft = b.loft + (f ? f.launchDelta || 0 : 0);
        c.spin = b.spin * (f ? f.spinMul || 1 : 1);
        c.dev = b.dev * (f ? f.devMul || 1 : 1);
        c.curve = b.curve * (f ? f.curveMul || 1 : 1);
        c.drawBias = f ? f.drawBias || 0 : 0;
        c.mishitKeep = f && f.mishitKeep != null ? f.mishitKeep : 0.95;
        // round 15: a wedge's grind and bounce (distance and contact kept from sand, rough and tight lies), a specialty club's own lie
        // numbers (PING's BunkR from sand) and a chipper's carry cap
        c.keeps = (f && f.keeps) || null; c.lieFx = (f && f.lieFx) || null;
        if (f && f.maxCarry) c.carry = Math.min(c.carry, f.maxCarry);
        solveClub(c);
      }
      if (f) { c.item = f.item || null; if (f.label) c.label = f.label; c.vis = f.vis || null; }
    }
    calibrated = true;
  }
  // round 14: a poor-tempo strike keeps more (mishitKeep up) or less of its distance; 0.95 is today's club (no change)
  function tempoKeep(club, tempoMul) {
    if (!(tempoMul < 1)) return tempoMul;
    const k = club.mishitKeep != null ? clamp((1 - club.mishitKeep) / 0.05, 0.3, 2) : 1;
    return 1 - (1 - tempoMul) * k;
  }
  function tableInv(t, dist) {
    if (dist <= t[0][1]) return t[0][0] * dist / t[0][1];
    for (let i = 1; i < t.length; i++) if (t[i][1] >= dist) {
      const a = t[i - 1], b = t[i]; return lerp(a[0], b[0], (dist - a[1]) / (b[1] - a[1]));
    }
    return t[t.length - 1][0];
  }
  function tableFwd(t, sf) {
    if (sf <= t[0][0]) return t[0][1] * sf / t[0][0];
    for (let i = 1; i < t.length; i++) if (t[i][0] >= sf) {
      const a = t[i - 1], b = t[i]; return lerp(a[1], b[1], (sf - a[0]) / (b[0] - a[0]));
    }
    return t[t.length - 1][1];
  }
  // power: swing meter value. <=1 maps linearly to carry; >1 (overswing) adds raw speed.
  function speedFrac(club, power) { return power > 1 ? power : tableInv(club.table, power * club.fullCarry); }
  function carryFor(club, power) { return power <= 1 ? power * club.fullCarry : tableFwd(club.table, power); }
  function powerFor(club, dist) { return dist <= club.fullCarry ? dist / club.fullCarry : tableInv(club.table, dist); }

  // round 15: what a club's sole keeps from a lie (wedge grind and bounce; BunkR's sand numbers): ls distance, lsp spin, ld contact
  // scatter multipliers, all 1 for a club without them. Tight lies (fairway, fringe) count half as much as sand and rough
  function lieKeep(club, lie) {
    const k = club.keeps, out = { ls: 1, lsp: 1, ld: 1 };
    let v = null, w = 1;
    if (k) { if (lie === S.SAND) v = k.sand; else if (lie === S.ROUGH) v = k.rough; else if (lie === S.FAIRWAY || lie === S.FRINGE) { v = k.tight; w = 0.5; } }
    if (v != null) { const d = (v - 1) * w; out.ls = 1 + d; out.lsp = 1 + d * 1.5; out.ld = Math.max(0.3, 1 - d * 4); }
    const lf = club.lieFx && lie === S.SAND ? club.lieFx.sand : null;
    if (lf) { out.ls *= lf.carryMul || 1; out.ld *= lf.devMul || 1; }
    return out;
  }
  // full-swing launch parameters
  // round 16.2: a part swing keeps more of its spin the more lofted the club (a half wedge still spins hard; a half 5-iron doesn't).
  // Round 16.1 and before: 0.55 + 0.45 x speed for every club, so part-swing wedges and short irons landed with little bite and ran out
  const ROLL = { keepLo: 0.55, keepHi: 0.82, loftLo: 18, loftHi: 34 };
  function partialSpin(club, sf) { const k = ROLL.keepLo + (ROLL.keepHi - ROLL.keepLo) * smoothstep(ROLL.loftLo, ROLL.loftHi, club.loft); return k + (1 - k) * Math.min(sf, 1); }
  // round 22 (Taylor: "A right leaning slant is a draw and a fade is left leaning. The degree of the spin is determine by the degree of
  // slant"): a shaped shot. shape > 0 = draw, < 0 = fade, 1 = a full shape. Its curve is SHAPE.k of a swipe's (dev) curve; it starts
  // out on the other side so it bends back across the aim and finishes past it by `past` of its bend (so a draw finishes a little left).
  // The start angle comes from one flight per club on the flat hole (cached): the bend at landing / carry
  const SHAPE = { k: 0.26, past: 0.38 }, SHAPED = {};
  function shapeBend(club, sf) {
    sf = Math.round(clamp(sf == null ? 1 : sf, 0.2, 1.2) * 20) / 20;   // round 22 review: per swing speed (5% steps), so a part swing's shape also bends back across
    const key = club.id + '|' + club.speed + '|' + club.loft + '|' + club.curve + '|' + club.spin + '|' + sf;
    if (SHAPED[key] != null) return SHAPED[key];
    const F = (1900 + 900 * smoothstep(13, 16, club.loft)) * club.curve, b = new Ball();
    b.place(FLAT, 0, 0); b.launch(club.speed * sf, club.loft, 0, club.spin * partialSpin(club, sf), -SHAPE.k * F);
    const ev = []; let n = 0; while (b.state === 'air' && !b.landed && n < 20000) { b.step(FLAT, DT, ev); n++; }
    const d = Math.hypot(b.x, b.z);
    return (SHAPED[key] = d > 1 ? b.x / d : 0);   // + = bends left (a draw)
  }
  function shotParams(club, power, dev, lie, upg, shape) {
    upg = upg || { power: 0, control: 0, spin: 0 };
    const L = SP[lie];
    let ls = L.ls, lsp = L.lsp;
    if (lie === S.SAND && club.sand) { ls = 0.88; lsp = 0.8; }
    if (club.id === 'DR' && lie !== S.TEE) ls *= 0.9;
    { const kp = lieKeep(club, lie); ls *= kp.ls; lsp *= kp.lsp; }
    const sf = speedFrac(club, power);
    const ctl = 1 - 0.11 * upg.control;
    const out = {
      speed: club.speed * sf * ls * (1 + 0.022 * upg.power),
      launch: club.loft + (lie === S.ROUGH ? 1.5 : 0) + (lie === S.SAND ? 2.5 : 0),
      spin: club.spin * partialSpin(club, sf) * lsp * (1 + 0.12 * upg.spin),
      // round 10: real ball flight. The face sends the ball most of the way toward the swipe, the gap between face and path curves it back:
      // swipe left = starts left, fades right. The start angle grows less than the curve, so a wild swipe still ends up offline
      // irons curve a little more for the same swipe than a wood would; the lofted clubs hardly curve and go where they are swiped
      // round 14: drawBias is the club's own lean, a constant curve (positive = draw, which curves left like a negative swipe)
      side: (dev * ctl - (club.drawBias || 0)) * (1900 + 900 * smoothstep(13, 16, club.loft)) * club.curve,
      aimOff: dev * (4.6 + 8 * smoothstep(22, 38, club.loft)) / (1 + 0.45 * Math.abs(dev)) * club.dev * ctl * Math.PI / 180,
    };
    // round 22: a shaped shot adds its own bend and start line
    if (shape) { const r = shotParamsShape(club, shape, sf); out.side += r.side; out.aimOff += r.aimOff; }
    return out;
  }
  function shotParamsShape(club, shape, sf) {
    const F = (1900 + 900 * smoothstep(13, 16, club.loft)) * club.curve;
    return { side: -shape * SHAPE.k * F, aimOff: -shape * (1 - SHAPE.past) * Math.atan(shapeBend(club, sf)) };
  }
  function puttSpeed(hole, dist) { return Math.sqrt(2 * hole.greenRoll * G * Math.max(dist, 0.05)); }
  // round 16.2: rolling resistance (x g) on a surface at speed v: the green from its stimp, other grass from SP (rough adds rollV per m/s)
  function rollRes(hole, surf, v) { const q = SP[surf]; return surf === S.GREEN ? hole.greenRoll : q.roll + (q.rollV || 0) * v; }
  // round 16.2: the start speed that rolls `dist` m along `aim` from (x, z) as if the ground were flat but with the surfaces it
  // really crosses (fringe, green, rough). Before, every putt was paced for the green's stimp, so from the fringe it died ~25% short.
  // Integrated back from the stopping point in 5 cm steps (rough's drag depends on speed)
  function puttSpeedLine(hole, x, z, aim, dist) {
    dist = Math.max(dist, 0.05);
    const dx = Math.sin(aim), dz = Math.cos(aim), ds = 0.05, n = Math.ceil(dist / ds), st = dist / n;
    let v2 = 0;
    for (let i = n; i > 0; i--) { const s = (i - 0.5) * st, su = hole.surface(x + dx * s, z + dz * s); v2 += 2 * rollRes(hole, su === S.WATER || su === S.SAND ? S.FRINGE : su, Math.sqrt(v2)) * G * st; }
    return Math.sqrt(v2);
  }
  // round 16.2: what a putt from (x, z) to (tx, tz) plays like: the flat green roll needing the same start speed once the rise or fall
  // along the straight line and the surfaces on it are counted (break isn't: the ball's curved path is a little longer).
  // Returns { plays (m), rise (m, + = uphill), dist (m) }
  function puttPlays(hole, x, z, tx, tz) {
    const L = Math.hypot(tx - x, tz - z) || 1e-3, dx = (tx - x) / L, dz = (tz - z) / L, n = Math.max(1, Math.ceil(L / 0.05)), st = L / n;
    let v2 = 0, hN = hole.height(tx, tz);
    for (let i = n; i > 0; i--) {
      const s = (i - 1) * st, px = x + dx * s, pz = z + dz * s, hP = hole.height(px, pz), su = hole.surface(px + dx * st * 0.5, pz + dz * st * 0.5);
      v2 = Math.max(0, v2 + 2 * (rollRes(hole, su === S.WATER || su === S.SAND ? S.FRINGE : su, Math.sqrt(v2)) * G * st + (5 / 7) * G * (hN - hP)));
      hN = hP;
    }
    // in the same units as the putt's roll card: the length puttSpeedLine would pace at this speed along this line (fringe counted once)
    const aim = Math.atan2(dx, dz), v0 = Math.sqrt(v2);
    let lo = 0, hi = Math.max(1, v2 / (2 * hole.greenRoll * G) * 1.5 + 1);
    while (puttSpeedLine(hole, x, z, aim, hi) < v0 && hi < 400) hi *= 1.6;
    for (let k = 0; k < 22; k++) { const m = (lo + hi) / 2; if (puttSpeedLine(hole, x, z, aim, m) < v0) lo = m; else hi = m; }
    return { plays: (lo + hi) / 2, rise: hole.height(tx, tz) - hole.height(x, z), dist: L, speed: v0 };
  }
  // round 25: how a putt reads by eye: slope = the share of extra roll the rise to the hole asks for (+ uphill, 0.2 = plays 20% longer;
  // the same sum as puttPlays, without the fringe), and the length of the line off the green (fringe, collar)
  function puttRead(hole, x, z, tx, tz) {
    const L = Math.hypot(tx - x, tz - z) || 1e-3, rise = hole.height(tx, tz) - hole.height(x, z), n = Math.max(1, Math.ceil(L / 0.1));
    let off = 0; for (let i = 0; i < n; i++) { const u = (i + 0.5) / n; if (hole.surface(x + (tx - x) * u, z + (tz - z) * u) !== S.GREEN) off += L / n; }
    return { slope: (5 / 7) * rise / (hole.greenRoll * L), rise, dist: L, off };
  }
  const PUTT_SCALES = [3, 6, 10, 16, 24, 34];
  function puttMax(dist) { for (const m of PUTT_SCALES) if (m >= dist * 1.3 + 0.4) return m; return 44; }

  // where to drop after finding water: last dry point on the path, backed up toward the shot origin
  // round 19: never inside a trunk or a building, and not at the foot of a wall below the green: on the cliff holes (Pebble Beach 5,
  // 6 and 8, Cypress Point) a ball that went over the edge was dropped on the beach under a 10-17 m cliff, where no club gets it
  // back up (the bots re-hit into the sea until they picked up: 13 of 100 plays on Pebble Beach 6). Such a spot is passed over for
  // the next dry stretch of the path back toward the shot (the clifftop it went over), up to DROP.back m of path; if none, as before
  // and at least DROP.shore m from the water: the bank's last 0.8 m sits below the water's surface (height() lowers it), so a ball dropped
  // 0.5 m from the edge (pondAt's margin) went straight back in on any shot that crossed the edge low (Legends North 2: 7 times running)
  const DROP = { look: [3, 6, 9, 12, 15], rise: 5, below: 4, back: 150, trunk: 0.3, shore: 1.5, line: 100, lat: 2.3, near: 25 };
  function dropBlocked(hole, x, z) {
    if (hole.inBuilding && hole.inBuilding(x, z)) return true;
    for (let k = 0; k < 8; k++) if (hole.surface(x + Math.sin(k * 0.785) * DROP.shore, z + Math.cos(k * 0.785) * DROP.shore) === S.WATER) return true;
    const T = hole.treesNear ? hole.treesNear(x, z) : [];
    for (let i = 0; i < T.length; i++) { const t = T[i]; if (t.trunkR > 0 && Math.hypot(x - t.x, z - t.z) < t.trunkR + BALL_R + DROP.trunk) return true; }
    return false;
  }
  function dropWalled(hole, x, z) {
    const y = hole.height(x, z); if (hole.pin.y - y < DROP.below) return false;
    const dx = hole.pin.x - x, dz = hole.pin.z - z, L = Math.hypot(dx, dz) || 1;
    for (const t of DROP.look) { if (t > L) break; if (hole.height(x + dx / L * t, z + dz / L * t) - y > DROP.rise) return true; }
    return false;
  }
  // Beta 1 gate (FAILS item 4): the drop follows the rules of golf and is never nearer the hole than where the ball last crossed
  // into the water. It walked back to the last dry point and then up to 40 m toward the tee, which from the back of an island green
  // (Sawgrass 17) put the ball on the green 10 ft from the cup. Now, from that crossing point C (refined between the last dry and the
  // first wet path points; a walled-in spot under a cliff counts as part of the hazard, as the beach below Pebble Beach's bluffs is):
  //  1. back on the line: on the line from the hole through C, going back from C (C stays between the drop and the hole), up to
  //     DROP.line m; the first clear spot that isn't walled in or on the green;
  //  2. lateral relief: within DROP.lat m of C (two club lengths), no nearer the hole than C, not on the green; the one nearest C;
  //  3. stroke and distance: the spot the shot was played from (kind 'replay').
  // Returns { x, z, kind: 'line' | 'lateral' | 'replay' }
  function findDrop(hole, ball) {
    const P = ball.path || [], pin = hole.pin;
    const wet = (x, z) => { const s = hole.surface(x, z); return s === S.WATER || s === S.OB; };
    const clear = (x, z) => !wet(x, z) && !hole.pondAt(x, z) && !dropBlocked(hole, x, z) && hole.surface(x, z) !== S.GREEN && !dropWalled(hole, x, z);
    let cx = null, cz = 0, nx = null, nz = 0, walked = 0, px = null, pz = 0;
    for (let i = P.length - 1; i >= 0; i -= 1) {
      const x = P[i][0], z = P[i][2];
      if (px != null) { walked += Math.hypot(x - px, z - pz); if (walked > DROP.back) break; }
      if (wet(x, z)) { nx = x; nz = z; if (px != null) { px = x; pz = z; } continue; }
      if (px == null) { px = x; pz = z; }
      if (dropWalled(hole, x, z)) { nx = x; nz = z; px = x; pz = z; i -= 3; continue; }   // under a wall: part of the hazard
      cx = x; cz = z; break;
    }
    const replay = { x: ball.sx, z: ball.sz, kind: 'replay' };
    if (cx == null) return replay;
    if (nx != null) {
      // the edge between the last dry point and the next wet one (wet() alone, so a walled stretch keeps its dry point)
      let ax = cx, az = cz, bx = nx, bz = nz;
      if (wet(bx, bz)) for (let k = 0; k < 10; k++) { const mx = (ax + bx) / 2, mz = (az + bz) / 2; if (wet(mx, mz)) { bx = mx; bz = mz; } else { ax = mx; az = mz; } }
      cx = ax; cz = az;
    }
    // Beta 1 gate (round 2 item 13): the line walk went up to DROP.line m back, so where the line behind the crossing ran over more
    // water the drop landed 60-90 m back (145 m from the splash). Now the search stays close: the line a club length or two back,
    // then the nearest clear spot round C no nearer the hole (rings out to DROP.near m), sand only if nothing else is near
    const d0 = Math.hypot(cx - pin.x, cz - pin.z), ux = d0 > 1e-3 ? (cx - pin.x) / d0 : 0, uz = d0 > 1e-3 ? (cz - pin.z) / d0 : 0;
    for (const sand of [false, true]) {
      const ok = (x, z) => clear(x, z) && (sand || hole.surface(x, z) !== S.SAND);
      if (d0 > 1e-3) for (let k = 1; k <= DROP.lat * 2; k += 0.5) { const qx = cx + ux * k, qz = cz + uz * k; if (ok(qx, qz)) return { x: qx, z: qz, kind: 'line' }; }
      for (let r = 0.5; r <= DROP.near; r += r < 6 ? 0.5 : 1) {
        let best = null, bd = -1e9; const n = Math.max(24, Math.round(r * 6));
        for (let k = 0; k < n; k++) {
          const a = k / n * Math.PI * 2, qx = cx + Math.sin(a) * r, qz = cz + Math.cos(a) * r;
          const dp = Math.hypot(qx - pin.x, qz - pin.z); if (dp < d0) continue;
          if (!ok(qx, qz)) continue;
          const back = (qx - cx) * ux + (qz - cz) * uz; if (back > bd) { bd = back; best = { x: qx, z: qz, kind: r <= DROP.lat ? 'lateral' : 'near' }; }   // the one most behind C
        }
        if (best) return best;
      }
    }
    if (d0 > 1e-3) for (let k = DROP.near; k <= DROP.line; k += 0.5) { const qx = cx + ux * k, qz = cz + uz * k; if (clear(qx, qz)) return { x: qx, z: qz, kind: 'line' }; }
    return replay;
  }
  // round 19: a ball that stops inside a building (the engine has no walls) gets a free drop: the nearest spot outside it (and clear of
  // trunks, water and out of bounds) that is no nearer the hole, as the rules give relief from an immovable obstruction. null if none
  function reliefSpot(hole, x, z) {
    if (!hole.inBuilding || !hole.inBuilding(x, z)) return null;
    const d0 = Math.hypot(hole.pin.x - x, hole.pin.z - z);
    for (let r = 1; r <= 80; r += 0.75) {
      let best = null, bd = 1e9;
      for (let k = 0; k < 32; k++) {
        const a = k / 32 * Math.PI * 2, qx = x + Math.sin(a) * r, qz = z + Math.cos(a) * r, dp = Math.hypot(hole.pin.x - qx, hole.pin.z - qz);
        if (dp < d0 - 0.01) continue;
        const sf = hole.surface(qx, qz); if (sf === S.WATER || sf === S.OB || hole.pondAt(qx, qz) || dropBlocked(hole, qx, qz)) continue;
        if (dp < bd) { bd = dp; best = { x: qx, z: qz }; }
      }
      if (best) return best;
    }
    return null;
  }

  /* ---------- tour definition ---------- */
  const EVENTS = [];
  for (let i = 0; i < 24; i++) {
    const course = Math.floor(i / 6);
    const tier = 1 + i * 0.36;
    const cutRel = Math.max(-1, 4 - Math.floor(i / 4));
    EVENTS.push({ idx: i, course, tier, cutRel, name: COURSES[course].name + ' ' + ['Open', 'Classic', 'Invitational', 'Championship', 'Masters', 'Grand Final'][i % 6] });
  }

  // round 8: Augusta National, all 18 holes, open from the start. The tour lists TOUR; the other events stay defined so an old save's
  // results and a round left half played still work
  EVENTS.push({ idx: 24, course: REAL, tier: REAL_TIER, cutRel: 8, name: COURSES[REAL].name });
  // round 11: one 18-hole event per new real course, open from the start like Augusta (tier and cut as Augusta's)
  // round 13: the same loop adds EVENTS[31..39] for COURSES[11..19]; a course's own `tier` and `cut` win (the Little Course only)
  for (let c = 5; c < COURSES.length; c++) EVENTS.push({ idx: EVENTS.length, course: c, tier: COURSES[c].tier || REAL_TIER, cutRel: COURSES[c].cut != null ? COURSES[c].cut : 8, name: COURSES[c].name });
  // the tour: the nine six-hole events in order, then the real courses (open from the start), easiest first by slope rating
  // round 13: the Little Course first, then Legends North and South, then the other new ones (Franklin Bridge, Santaluz, Royal
  // Melbourne West and Composite, Grey Oaks Palm, Sage Valley), then round 11's real courses in their old order
  const TOUR = [0, 3, 6, 9, 12, 15, 18, 21, 23, 31, 32, 33, 34, 37, 38, 39, 35, 36, 28, 27, 29, 30, 25, 26, 24];

  // round 13.1: an aim whose full-power shot (no wind, no error) flies clear of every tree. The default aim follows the line of play,
  // which on a real hole can run straight through the trees at a dogleg's corner (Pebble Beach 3). Returns aim0 when that shot is
  // clear; otherwise the nearest aim within maxDeg (tried 1 degree at a time, either side) whose shot is clear and lands on the tee,
  // fairway, fringe or green, else the nearest clear one that lands anywhere but water or out of bounds, else aim0
  // the full-power shot (no wind, no error) along aim: { tree: true } if it touches a tree before it first lands, else where it
  // lands { tree: false, surf, x, z } (round 20: shared by clearAim and autoAim)
  // roll: also run it on to where it stops (rest: { surf, x, z }; a tree touched after landing doesn't count)
  function flyFull(hole, x, y, z, club, lie, upg, roll) {
    const sim = Object.create(hole); sim.wind = { x: 0, z: 0, speed: 0 }; sim.pin = { x: 1e9, z: 1e9, y: 0 };
    const sp = shotParams(club, 1, 0, lie, upg), b = new Ball(), ev = [];
    const surf = () => (b.state === 'water' ? S.WATER : b.state === 'ob' ? S.OB : hole.surface(b.x, b.z));
    return (a) => {
      b.x = x; b.y = y; b.z = z; b.tIgn = null; b.launch(sp.speed, sp.launch, a + (sp.aimOff || 0), sp.spin, sp.side || 0); b.path = null;
      for (let n = 0; n < 6000 && b.state === 'air' && !b.landed; n++) {
        ev.length = 0; b.step(sim, DT * 2, ev);
        for (let i = 0; i < ev.length; i++) if (ev[i].type === 'tree') return { tree: true };
      }
      const r = { tree: false, surf: surf(), x: b.x, z: b.z };
      if (roll) { for (let n = 0; n < 20000 && (b.state === 'air' || b.state === 'roll'); n++) { ev.length = 0; b.step(sim, DT, ev); } r.rest = { surf: surf(), x: b.x, z: b.z }; }
      return r;
    };
  }
  function clearAim(hole, x, y, z, club, lie, upg, aim0, maxDeg) {
    const fly = flyFull(hole, x, y, z, club, lie, upg);
    if (!fly(aim0).tree) return aim0;
    const good = (sf) => sf === S.FAIRWAY || sf === S.GREEN || sf === S.FRINGE || sf === S.TEE;
    let fallback = null;
    for (let k = 1; k <= (maxDeg || 25); k++) for (const sd of [1, -1]) {
      const a = aim0 + sd * k * Math.PI / 180, r = fly(a);
      if (r.tree || r.surf === S.WATER || r.surf === S.OB) continue;
      if (good(r.surf)) return a;
      if (fallback == null) fallback = a;
    }
    return fallback == null ? aim0 : fallback;
  }

  // round 20: the opening aim at address (game.js autoAim calls this, and test/kit/aim.js sweeps it over every course). Taylor
  // (Dec 27): "sometimes off the tee, but sometimes near the green, you're aimed not at the flag". The rule now: at the flag whenever
  // the club reaches it, and on a lay-up whenever the flag's line is as good a lay-up as the line of play.
  //  - the putter: at the hole
  //  - a club that reaches (the pin within carry x 1.05 + 12 m, which is past every club's full roll-out) or anything within NEAR_PIN
  //    of the pin: at the flag, tree or no tree on the line (the player sees it and turns). Round 19 ran clearAim here too, and
  //    clearAim flies a FULL swing: a 14 m chip with a 60 m wedge "hit" the trees 40 m behind the green and opened turned up to
  //    25 deg off the flag (Augusta 1; about 1 place in 25 that a club reaches, on every course but the Old Course)
  //  - out of reach: at the flag if the full shot along the flag's line misses every tree, lands on this hole's own fairway or green
  //    with short grass LAY_SIDE m either side, and stops on it too (a par 3: anywhere but water or out of bounds, as its line of play runs at the green anyway). Round 19 always
  //    aimed at the line of play's point at the club's carry, a few degrees off the flag even on a straight hole and on a par 3
  //    the club can't reach (the line ends at the green's middle, not the pin). Otherwise that lay-up, turned off a tree (clearAim,
  //    round 13.1: Pebble Beach 3)
  // Returns { aim, why: 'putt' | 'pin' | 'flag-layup' | 'layup' | 'layup-tree' }
  const NEAR_PIN = 60, LAY_SIDE = 6;
  // gate R2-12: a full swing at aim `a` lands (or ends) in water or out of bounds
  // (or 4 degrees either side of it: a real swing's miss)
  const WET_MARGIN = 4 * Math.PI / 180;
  // `short`: count only a ball that comes down short of that many metres (a flag shot that flies the green is played at less power)
  function shortWet(hole, x, y, z, club, lie, a, short) {
    const fly = flyFull(hole, x, y, z, club, lie, null, true), wet = (sf) => sf === S.WATER || sf === S.OB;
    for (const d of [0, -WET_MARGIN, WET_MARGIN]) {
      const f = fly(a + d); if (f.tree || short && Math.hypot(f.x - x, f.z - z) > short - 2) continue;
      if (wet(f.surf) || (f.rest && wet(f.rest.surf))) return true;
    }
    return false;
  }
  // the aim nearest a0 (1-degree steps out to maxDeg either side) whose full swing clears the trees and lands and stops dry; null if none
  function dryAim(hole, x, y, z, club, lie, a0, maxDeg) {
    const fly = flyFull(hole, x, y, z, club, lie, null, true), wet = (sf) => sf === S.WATER || sf === S.OB;
    for (let k = 1; k <= (maxDeg || 25); k++) for (const sd of [1, -1]) {
      const a = a0 + sd * k * Math.PI / 180;
      if ([0, -WET_MARGIN, WET_MARGIN].every((d) => { const r = fly(a + d); return !r.tree && !wet(r.surf) && !(r.rest && wet(r.rest.surf)); })) return a;
    }
    return null;
  }
  function autoAim(hole, x, y, z, club, lie, carry, maxDeg) {
    const dx = hole.pin.x - x, dz = hole.pin.z - z, dist = Math.hypot(dx, dz), pin = Math.atan2(dx, dz);
    if (club.putter) return { aim: pin, why: 'putt' };
    const reach = carry * 1.05;
    // gate R2-12: a flag in (or just past) the club's reach is aimed at only if the full swing at it doesn't come down short in water
    // or out of bounds (Legends North 2: from the drop by the lake a 3-wood or 5-iron from the rough flies ~8% shorter than the
    // carry rule says, every shot found the lake and the player picked up); otherwise the lay-up below
    if (dist <= NEAR_PIN || dist <= reach + 12 && !shortWet(hole, x, y, z, club, lie, pin, dist)) return { aim: pin, why: 'pin' };
    const fly = flyFull(hole, x, y, z, club, lie, null, true), f = fly(pin);
    const ci = hole.centerInfo(x, z, {});
    if (!f.tree && f.surf !== S.WATER && f.surf !== S.OB) {
      if (hole.par === 3) return { aim: pin, why: 'flag-layup' };
      // short grass either side, and the landing on this hole's own green or fairway (another hole's fairway reads as fairway too:
      // Augusta 9's flag line from the 1st fairway)
      const short = (sf) => sf === S.FAIRWAY || sf === S.GREEN || sf === S.FRINGE;
      const own = (q) => { if (q.surf === S.GREEN || q.surf === S.FRINGE) return true; const fc = hole.centerInfo(q.x, q.z, {}); return q.surf === S.FAIRWAY && fc.d <= hole.fwHalf(fc.s) + 1; };
      if (own(f) && own(f.rest) && short(hole.surface(f.x + dz / dist * LAY_SIDE, f.z - dx / dist * LAY_SIDE)) && short(hole.surface(f.x - dz / dist * LAY_SIDE, f.z + dx / dist * LAY_SIDE))) return { aim: pin, why: 'flag-layup' };
    }
    const p = hole.pointAtS(Math.min(Math.max(ci.s, 0) + reach * 0.95, hole.len));
    const aim = Math.atan2(p.x - x, p.z - z), a2 = clearAim(hole, x, y, z, club, lie, null, aim, maxDeg);
    // gate R2-12: a lay-up whose full swing finds water turns to the nearest line that stays dry
    if (shortWet(hole, x, y, z, club, lie, a2)) { const a3 = dryAim(hole, x, y, z, club, lie, a2, maxDeg); if (a3 != null) return { aim: a3, why: 'layup-water' }; }
    return { aim: a2, why: a2 !== aim ? 'layup-tree' : 'layup' };
  }

  const api = {
    G, BALL_R, BALL_GREEN_K, GREEN_R, CUP, CUP_R, LIP, M2YD, DT, S, SURF_NAMES, SP, CLUBS, COURSES, EVENTS, TOUR, REAL, RPM, isReal, realReady,
    // round 18: the course's data with its scenery applied, and its ground (map frame, absolute heights)
    realCourse: (idx) => (isReal(idx) && realReady(idx) ? sceneryApply(realLoad(idx), COURSES[idx].key) : null),
    realGround: (idx) => { const R = realLoad(idx); terrainApply(R, scenery(COURSES[idx].key)); return (e, n) => splineH(R.g, e, n); }, KITS, sdPoly, mapPoly,
    mulberry32, hashStr, makeNoise, clamp, lerp, smoothstep,
    ROLL, TREE, SHAPE, OFF, shapeBend, makeRound, buildHole, Ball, calibrate, calibrateBag, tempoKeep, lieKeep, BASE, carryFor, powerFor, speedFrac, shotParams, puttSpeed, puttSpeedLine, puttPlays, puttRead, rollRes, puttMax, findDrop, shortWet, dryAim, reliefSpot, simCarry, FLAT, clearAim, autoAim,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Engine = api;
})(typeof window !== 'undefined' ? window : globalThis);
