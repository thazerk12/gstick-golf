// Robot test kit (round 19): the bot squad. Thousands of shots on every hole of every course, on the build's own engine (Node),
// with the scenery files loaded as the phone loads them (lib.engine). Several players, each many times per hole:
//   aim     the game's own club and aim (autoClub / autoAim with clearAim, copied from game.js), a thumb error of sd 0.14 and
//           4% on power, putts read by trying lines; the main player (BOT_AIM plays a hole)
//   pro     the same with a small error (sd 0.05, 2%)
//   slice / hook   a swipe that leans right / left (dev +-0.35, sd 0.1) on every full shot
//   short / long   70% / 112% of the power for the distance (the long one overswings)
//   hack    a wide error (sd 0.32, 10% power)
//   trouble the tee shot (and every third shot after it) aimed straight at trouble: a tree, a pond, a bunker or out of bounds
// Several pin days per real course (the tour seeds), four rounds of each generated course.
// Every shot is checked: never settles (step cap), NaN, under the ground, faster after a bounce, the 40 s time-out (and in what
// state), stuck in a canopy (air for 15 s or 40+ tree hits), resting off the ground (on a canopy), inside a trunk, inside a
// building, in water without the water penalty, in the cup without holing out. Every water drop is checked (on dry land, not in
// a pond, not out of bounds, not in a trunk or building, near where the ball went in) and every out-of-bounds replay spot.
// A hole the main player can't finish in CAP strokes is counted.
// node test/kit/bots.js [--site DIR] [--out DIR] [--courses k1,k2] [--quick] [--seeds N]
// node test/kit/bots.js --merge DIR1,DIR2,... --out DIR   (one report from several runs split by --courses)
'use strict';
const K = require('./lib.js'), fs = require('fs'), path = require('path');
const o = K.args('bots');

const PLAYERS = {   // n: plays per hole per pin day
  aim: { n: 50, sd: 0.14, pw: 0.04 }, pro: { n: 8, sd: 0.05, pw: 0.02 },
  slice: { n: 10, sd: 0.1, pw: 0.04, bias: 0.35 }, hook: { n: 10, sd: 0.1, pw: 0.04, bias: -0.35 },
  short: { n: 6, sd: 0.1, pw: 0.04, pmul: 0.7 }, long: { n: 6, sd: 0.1, pw: 0.04, pmul: 1.12 },
  hack: { n: 10, sd: 0.32, pw: 0.10 }, trouble: { n: 12, sd: 0.08, pw: 0.03, trouble: true },
};
const CAP = 15;                 // strokes before the player picks up
const STEP_CAP = 60000;         // physics steps for one shot (DT 1/240: 250 s, far past the 40 s time-out)
const CANOPY_T = 15, CANOPY_HITS = 40;
const REST_DY = 0.03;           // a ball at rest more than 3 cm off its ground height
const DROP_FAR = 45;            // a water drop more than 45 m from where the ball went in
const SEEDS = +(o.extra[o.extra.indexOf('--seeds') + 1]) || (o.quick ? 1 : 3);
const scale = o.quick ? 0.2 : 1;
const TRACE = !!process.env.BOTS_TRACE, ONLY_HOLES = process.env.BOTS_HOLES ? process.env.BOTS_HOLES.split(',').map(Number) : null, ONLY_PLAYERS = process.env.BOTS_PLAYERS ? process.env.BOTS_PLAYERS.split(',') : null;   // debugging: print picked-up plays; only these holes / players

if (o.extra.includes('--merge')) { merge(o.extra[o.extra.indexOf('--merge') + 1].split(',')); process.exit(0); }

const E = K.engine(o.site), S = E.S, YD = E.M2YD;
// round 31: BOTS_BAG plays a bag from bag.js instead of the game's plain adult set: kids (the U.S. Kids start), or a step 1-4
// bag (one current head per slot from that step), or kids+DR<step> (the kids set with a step's driver). Empty slots are skipped
if (process.env.BOTS_BAG) { const B = require(path.join(o.site, 'bag.js')); E.calibrateBag(B.bagSpec(botBag(B, process.env.BOTS_BAG)), B.speedMuls()); }
function botBag(B, spec) {
  const PICK = { 1: { DR: 'ping-g440k-dr', '3W': 'taylormade-qi4dmaxlite-fw', '4H': 'callaway-quantummaxfast-4h', IR: 'callaway-quantummaxos-irons', WG: 'callaway-quantummax-wedges' },
    2: { DR: 'ping-g440max-dr', '3W': 'taylormade-qi4dmax-3w', '4H': 'ping-g440-4h', IR: 'ping-g440-irons', WG: 'callaway-cb12' },
    3: { DR: 'titleist-gts3-dr', '3W': 'titleist-gts3-3w', '4H': 'titleist-gt3-4h', IR: 'titleist-t150-irons', WG: 'titleist-vokey-sm11' },
    4: { DR: 'titleist-gts4-dr', '3W': 'taylormade-qi4dtour-3w', '4H': 'callaway-apex-ui-4h', IR: 'titleist-620cb-irons', WG: 'taylormade-mg5' } };
  const eq = B.kidsEq(); if (process.env.BOTS_SS) eq.ss = +process.env.BOTS_SS;   // BOTS_SS: an old build's swing speed (before round 31)
  const m = /^kids(\+DR(\d))?$/.exec(spec);
  const put = (id, sl) => { const h = B.HEAD[id]; if (!h || h.slots.indexOf(sl) < 0) return; const uid = 'b' + sl; eq.inv.push({ uid, item: id, slot: sl, shaft: h.shafts[0], flex: B.bestFlex(B.SHAFT[h.shafts[0]]) }); eq.bag[sl] = uid; };
  if (m) { if (m[2]) put(PICK[m[2]].DR, 'DR'); return eq; }
  const P = PICK[spec]; if (!P) throw new Error('BOTS_BAG: ' + spec);
  for (const sl of B.SLOTS) { if (sl === 'PT') continue; const g = sl === 'DR' || sl === '3W' || sl === '4H' ? sl : ['GW', 'SW', 'LW'].indexOf(sl) >= 0 ? 'WG' : 'IR'; put(P[g], sl); if (!eq.bag[sl] && g === 'WG') put(PICK[2].WG, sl); }
  return eq;
}
const rep = new K.Report('bots', o);
const SC = globalThis.CourseScenery || {};

// game.js autoClub / autoAim for a ball at (x, z) with lie `lie` (no upgrades, the default bag)
const PT = E.CLUBS.findIndex((c) => c.putter);
const lieMul = (c, lie) => { const L = E.SP[lie]; let ls = L.ls; if (lie === S.SAND && c.sand) ls = 0.88; if (c.id === 'DR' && lie !== S.TEE) ls *= 0.9; return ls * E.lieKeep(c, lie).ls; };
function autoClub(h, x, z, lie) {
  const dist = Math.hypot(h.pin.x - x, h.pin.z - z);
  if (lie === S.GREEN || (lie === S.FRINGE && dist < 16) || (lie !== S.SAND && lie !== S.ROUGH && dist < 5)) return PT;
  const n = E.CLUBS.length - 1;
  for (let i = n - 1; i >= 0; i--) { if (E.CLUBS[i].empty || (i === 0 && lie !== S.TEE)) continue; if (E.CLUBS[i].fullCarry * lieMul(E.CLUBS[i], lie) >= dist * 0.96) return i; }
  for (let i = lie === S.TEE ? 0 : 1; i < n; i++) if (!E.CLUBS[i].empty) return i;   // round 31: the longest club in the bag
  return lie === S.TEE ? 0 : 1;
}
const ci = { d: 0, s: 0, side: 1 };
function autoAim(h, x, y, z, club, lie) {
  const dx = h.pin.x - x, dz = h.pin.z - z, dist = Math.hypot(dx, dz); let aim = Math.atan2(dx, dz);
  const c = E.CLUBS[club]; if (c.putter) return aim;
  const reach = c.fullCarry * lieMul(c, lie) * 1.05;
  // gate R2-12: as the engine's autoAim, a flag in reach is laid up short of when the full swing at it comes down short in water
  const lay = dist > reach + 12 || dist > 60 && E.shortWet && E.shortWet(h, x, y, z, c, lie, aim, dist);
  if (lay) { h.centerInfo(x, z, ci); const p = h.pointAtS(Math.min(Math.max(ci.s, 0) + reach * 0.95, h.len)); aim = Math.atan2(p.x - x, p.z - z); }
  const a2 = E.clearAim(h, x, y, z, c, lie, null, aim, 25);
  // gate R2-12: as the engine's autoAim, a lay-up whose full swing finds water turns to the nearest dry line
  if (lay && E.dryAim && E.shortWet(h, x, y, z, c, lie, a2)) { const a3 = E.dryAim(h, x, y, z, c, lie, a2, 25); if (a3 != null) return a3; }
  return a2;
}

// buildings of a real course in the hole's frame (the scenery file's building / shelter / grandstand boxes and footprints)
function buildingsOf(h) {
  if (!h.real || !h.real.frame) return [];
  const s = SC[h.courseKey]; if (!s || !s.structures) return [];
  const { oE, oN, fE, fN } = h.real.frame, X = (e, n) => -(e - oE) * fN + (n - oN) * fE, Z = (e, n) => (e - oE) * fE + (n - oN) * fN, out = [];
  const add = (pts, name) => { const a = []; for (let i = 0; i < pts.length; i += 2) a.push(X(pts[i], pts[i + 1]), Z(pts[i], pts[i + 1])); const P = E.mapPoly(a, 1); P.name = name; out.push(P); };
  for (const st of s.structures) {
    if (st.kind === 'footprint' && st.p) add(st.p, st.name || 'a building');
    else if ((st.kind === 'building' || st.kind === 'shelter' || st.kind === 'grandstand') && st.e != null) {
      const r = (st.rot || 0) * Math.PI / 180, c = Math.cos(r), sn = Math.sin(r), w = (st.w || 10) / 2, d = (st.d || 10) / 2, p = [];
      for (const [u, v] of [[-w, -d], [w, -d], [w, d], [-w, d]]) p.push(st.e + u * c + v * sn, st.n - u * sn + v * c);
      add(p, st.name || st.kind);
    }
  }
  return out.filter((P) => P.x1 > h.bounds.minX && P.x0 < h.bounds.maxX && P.z1 > h.bounds.minZ && P.z0 < h.bounds.maxZ);
}

// trouble targets for the 'trouble' player: trees, ponds, bunkers and out of bounds within reach of (x, z)
function troubleAim(h, x, z, rnd) {
  const opts = [], R = 250;
  for (const t of h.trees) { const d = Math.hypot(t.x - x, t.z - z); if (d > 25 && d < R) opts.push({ k: 'tree', x: t.x, z: t.z, d }); }
  const polys = (L, k) => { for (const P of L || []) { const cx = (P.x0 + P.x1) / 2, cz = (P.z0 + P.z1) / 2, d = Math.hypot(cx - x, cz - z); if (d > 20 && d < R) opts.push({ k, x: cx, z: cz, d }); } };
  if (h.real) { polys(h.real.water, 'water'); polys(h.real.sand, 'sand'); }
  else { for (const p of h.ponds || []) { const d = Math.hypot(p.x - x, p.z - z); if (d > 20 && d < R) opts.push({ k: 'water', x: p.x, z: p.z, d }); } for (const b of h.bunkers || []) { const d = Math.hypot(b.x - x, b.z - z); if (d > 20 && d < R) opts.push({ k: 'sand', x: b.x, z: b.z, d }); } }
  // out of bounds: well off the line of play, 150-230 m out
  h.centerInfo(x, z, ci); const p = h.pointAtS(Math.min(ci.s + 150 + rnd() * 80, h.len)), sd = rnd() < 0.5 ? -1 : 1;
  opts.push({ k: 'ob', x: p.x + p.nx * sd * (h.obDist + 10), z: p.z + p.nz * sd * (h.obDist + 10), d: 200 });
  const byK = {}; for (const q of opts) (byK[q.k] = byK[q.k] || []).push(q);
  const ks = Object.keys(byK), k = ks[Math.floor(rnd() * ks.length)], L = byK[k], t = L[Math.floor(rnd() * L.length)];
  return { kind: k, aim: Math.atan2(t.x - x, t.z - z), dist: t.d };
}

// one shot to rest, with every check. Returns { ev counts, problems[] }
function runShot(b, h, P, ctx) {
  const ev = []; let n = 0, airT = 0, trees = 0, timeoutState = null, under = 0, gain = 0, maxUnder = 0;
  while (b.state === 'air' || b.state === 'roll') {
    const v0 = Math.hypot(b.vx, b.vy, b.vz), st0 = b.state; ev.length = 0; b.step(h, E.DT, ev);
    if (st0 === 'air') airT += E.DT;
    for (const e of ev) {
      if (e.type === 'tree') trees++;
      if (e.type === 'bounce' && Math.hypot(b.vx, b.vy, b.vz) > v0 * 1.02 + 0.05) gain++;
      if (e.type === 'rest' && b.t > 40) timeoutState = st0;
    }
    if (!isFinite(b.x + b.y + b.z + b.vx + b.vy + b.vz)) { P('nan', 'high', 'The ball\'s position became NaN.', ctx); return { bad: true }; }
    if (b.state !== 'holed' && b.state !== 'water') { const gh = h.height(b.x, b.z), u = gh - b.y; if (u > 0.05) { under++; maxUnder = Math.max(maxUnder, u); } }
    if (++n > STEP_CAP) { P('never-settles', 'high', 'The ball was still moving after ' + STEP_CAP + ' steps.', ctx); return { bad: true }; }
  }
  if (under) P('under-ground', 'high', 'The ball went ' + K.r2(maxUnder) + ' m under the ground (' + under + ' steps).', Object.assign({ x: b.x, z: b.z }, ctx));
  if (gain) P('bounce-gain', 'high', 'The ball sped up on a bounce.', ctx);
  if (timeoutState) P('timeout-' + timeoutState, timeoutState === 'air' ? 'high' : 'med', 'The ball was still ' + (timeoutState === 'air' ? 'in the air' : 'rolling') + ' at the 40 s time-out.', Object.assign({ x: K.r1(b.x), z: K.r1(b.z), trees }, ctx));
  if (airT > CANOPY_T || trees > CANOPY_HITS) P('canopy-stuck', 'high', 'The ball spent ' + K.r1(airT) + ' s in the air with ' + trees + ' tree hits (caught in a crown).', Object.assign({ x: K.r1(b.x), z: K.r1(b.z) }, ctx));
  return { trees, airT };
}

function restChecks(b, h, P, ctx, blds) {
  if (b.state === 'holed' || b.state === 'water') return;
  const gh = h.height(b.x, b.z), sf = h.surface(b.x, b.z);
  if (Math.abs(b.y - gh - E.BALL_R) > REST_DY) P('rest-off-ground', 'high', 'The ball came to rest ' + K.r2(b.y - gh - E.BALL_R) + ' m off the ground.', Object.assign({ x: K.r1(b.x), z: K.r1(b.z) }, ctx));
  if (sf === S.WATER) P('rest-in-water', 'high', 'The ball came to rest in water without the water penalty (state ' + b.state + ').', Object.assign({ x: K.r1(b.x), z: K.r1(b.z) }, ctx));
  if (Math.hypot(b.x - h.pin.x, b.z - h.pin.z) < E.CUP_R) P('rest-in-cup', 'med', 'The ball stopped over the cup without dropping.', ctx);
  for (const t of h.treesNear(b.x, b.z)) if (t.trunkR > 0 && Math.hypot(b.x - t.x, b.z - t.z) < t.trunkR) { P('rest-in-trunk', 'high', 'The ball came to rest inside a tree trunk.', Object.assign({ x: K.r1(b.x), z: K.r1(b.z) }, ctx)); break; }
  for (const B of blds) if (E.sdPoly(B, b.x, b.z, 0) < 0) { P('rest-in-building', sf === S.OB ? 'low' : 'med', 'The ball came to rest inside ' + B.name + ' (' + E.SURF_NAMES[sf] + ').', Object.assign({ x: K.r1(b.x), z: K.r1(b.z), building: B.name, ob: sf === S.OB }, ctx)); break; }
}

function spotChecks(h, x, z, kind, P, ctx, blds, entry) {
  const sf = h.surface(x, z);
  if (sf === S.WATER || sf === S.OB || h.pondAt(x, z) && sf === S.WATER) P(kind + '-bad-lie', 'high', 'The ' + kind + ' spot is in ' + E.SURF_NAMES[sf] + '.', Object.assign({ x: K.r1(x), z: K.r1(z) }, ctx));
  if (!isFinite(h.height(x, z))) P(kind + '-nan', 'high', 'The ' + kind + ' spot has no ground height.', ctx);
  for (const t of h.treesNear(x, z)) if (t.trunkR > 0 && Math.hypot(x - t.x, z - t.z) < t.trunkR + E.BALL_R) { P(kind + '-in-trunk', 'high', 'The ' + kind + ' spot is inside a tree trunk.', Object.assign({ x: K.r1(x), z: K.r1(z) }, ctx)); break; }
  for (const B of blds) if (E.sdPoly(B, x, z, 0) < 0) { P(kind + '-in-building', 'high', 'The ' + kind + ' spot is inside ' + B.name + '.', Object.assign({ x: K.r1(x), z: K.r1(z) }, ctx)); break; }
  if (entry) {
    const d = Math.hypot(x - entry.x, z - entry.z); if (d > DROP_FAR) P('drop-far', 'med', 'The drop is ' + Math.round(d) + ' m from where the ball went in.', Object.assign({ x: K.r1(x), z: K.r1(z), d: Math.round(d) }, ctx));
    const dp = Math.hypot(x - h.pin.x, z - h.pin.z), de = Math.hypot(entry.sx - h.pin.x, entry.sz - h.pin.z);
    if (dp > de + 30 && !entry.trouble) P('drop-behind', 'low', 'The drop is ' + Math.round(dp - de) + ' m further from the pin than the shot that found the water.', ctx);
  }
}

// a player plays a hole; returns { strokes, capped, penalties, trees, shots }
function playHole(h, pl, rnd, P, where, blds) {
  const g = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(6.2832 * rnd());
  const b = new E.Ball(); b.place(h, 0, 0.6); let lie = S.TEE, n = 0, pen = 0, trees = 0, shots = 0, water = 0, ob = 0; playHole.pit = null;
  const tr = TRACE ? [] : null, done = (r) => { if (tr && r.capped) console.log(where, pl.name, 'picked up:\n  ' + tr.join('\n  ')); return r; };
  for (;;) {
    const x0 = b.x, z0 = b.z, d = Math.hypot(h.pin.x - x0, h.pin.z - z0), ctx = { where, player: pl.name, stroke: n + 1, lie: E.SURF_NAMES[lie] };
    n++; shots++;
    const club = autoClub(h, x0, z0, lie), c = E.CLUBS[club];
    if (c.putter) {
      // read the green: the line (of 7 tried) and pace that finish nearest the hole, then the player's own error
      let best = null; const aim0 = Math.atan2(h.pin.x - x0, h.pin.z - z0), v0 = E.puttSpeedLine(h, x0, z0, aim0, Math.max(0.3, E.puttPlays(h, x0, z0, h.pin.x, h.pin.z).plays + 0.35));
      for (let k = -3; k <= 3; k++) {
        const a = aim0 + k * Math.min(0.05, 1 / Math.max(d, 1)), v = v0, t = new E.Ball(); t.path = null;
        t.place(h, x0, z0); t.putt(h, v, a); let m = 0; const ev = []; while ((t.state === 'air' || t.state === 'roll') && m++ < 20000) { ev.length = 0; t.step(h, E.DT, ev); }
        const r = t.state === 'holed' ? 0 : Math.hypot(t.x - h.pin.x, t.z - h.pin.z) + (t.state === 'water' ? 50 : 0);
        if (!best || r < best.r) best = { r, a, v };
      }
      b.putt(h, best.v * (1 + g() * (0.03 + pl.pw * 0.5)), best.a + g() * 0.008 * (pl.sd / 0.14));
    } else {
      let aim, pow, dev = (pl.bias || 0) + g() * pl.sd, lieC = lie;
      if (pl.trouble && (n === 1 || n % 3 === 0)) {
        const t = troubleAim(h, x0, z0, rnd); ctx.trouble = t.kind; aim = t.aim;
        const tc = E.CLUBS.slice().reverse().find((q) => !q.putter && (lie === S.TEE || q.id !== 'DR') && q.fullCarry * lieMul(q, lie) >= t.dist) || E.CLUBS[lie === S.TEE ? 0 : 1];
        pow = Math.min(1, E.powerFor(tc, t.dist / lieMul(tc, lie))); const sp = E.shotParams(tc, pow, dev, lieC); b.launch(sp.speed, sp.launch, aim + sp.aimOff, sp.spin, sp.side);
      } else {
        aim = autoAim(h, x0, b.y, z0, club, lie);
        const reach = c.fullCarry * lieMul(c, lie), want = Math.min(d, reach * 1.0);
        pow = E.powerFor(c, want / lieMul(c, lie) * 0.97) * (pl.pmul || 1) * (1 + g() * pl.pw);
        if (pl.pmul !== 1.12) pow = Math.min(1, pow);
        pow = Math.max(0.08, pow);
        const sp = E.shotParams(c, pow, dev, lieC); b.launch(sp.speed, sp.launch, aim + sp.aimOff, sp.spin, sp.side);
      }
    }
    const r = runShot(b, h, P, ctx);
    // a full swing that leaves the ball within 1 m, twice from the same spot: a pit (no club gets it out on the game's own aim)
    if (!c.putter && b.state !== 'water' && Math.hypot(b.x - x0, b.z - z0) < 1) { if (playHole.pit && Math.hypot(playHole.pit.x - x0, playHole.pit.z - z0) < 1.5) { if (!playHole.pit.told) { playHole.pit.told = true; P('pit', 'med', 'Two full swings in a row left the ball within 1 m (' + E.SURF_NAMES[lie] + ', ' + Math.round(d) + ' m from the pin).', Object.assign({ x: K.r1(x0), z: K.r1(z0) }, ctx)); } } else playHole.pit = { x: x0, z: z0 }; }
    if (tr) tr.push(n + ' ' + E.SURF_NAMES[lie] + ' ' + E.CLUBS[club].id + ' from ' + K.r1(x0) + ',' + K.r1(z0) + ' (' + Math.round(d) + ' m to pin) -> ' + K.r1(b.x) + ',' + K.r1(b.z) + ' ' + b.state + ' ' + (b.state === 'water' ? '' : E.SURF_NAMES[h.surface(b.x, b.z)]) + (ctx.trouble ? ' [aimed at ' + ctx.trouble + ']' : ''));
    if (r.bad) return done({ strokes: n, capped: true, bad: true, pen, trees, shots });
    trees += r.trees || 0;
    if (b.state === 'holed') return done({ strokes: n, capped: false, pen, trees, shots, water, ob });
    restChecks(b, h, P, ctx, blds);
    const sf = h.surface(b.x, b.z);
    if (b.state === 'water') {
      n++; pen++; water++; const q = E.findDrop(h, b);
      // where the ball last crossed into the water: the last dry point on its path (a ball can fly over several ponds)
      const entry = { x: b.x, z: b.z, sx: b.sx, sz: b.sz, trouble: !!ctx.trouble }; for (let i = b.path.length - 1; i >= 0; i--) { const sf2 = h.surface(b.path[i][0], b.path[i][2]); if (sf2 !== S.WATER && sf2 !== S.OB) { entry.x = b.path[i][0]; entry.z = b.path[i][2]; break; } }
      spotChecks(h, q.x, q.z, 'drop', P, ctx, blds, entry);
      b.place(h, q.x, q.z);
    } else if (sf === S.OB) { n++; pen++; ob++; spotChecks(h, x0, z0, 'replay', P, ctx, blds); b.place(h, x0, z0); }
    else { b.state = 'rest'; const rs = E.reliefSpot && E.reliefSpot(h, b.x, b.z); if (rs) { spotChecks(h, rs.x, rs.z, 'relief', P, ctx, blds); b.place(h, rs.x, rs.z); } }
    lie = h.surface(b.x, b.z);
    if (lie === S.WATER || lie === S.OB) { P('lie-after-' + (b.state === 'rest' ? 'shot' : 'drop'), 'high', 'The next shot would be played from ' + E.SURF_NAMES[lie] + '.', ctx); return done({ strokes: n, capped: true, pen, trees, shots }); }
    if (n >= CAP) return done({ strokes: CAP + 1, capped: true, pen, trees, shots, water, ob });
  }
}

// ---------- the run ----------
const t0 = Date.now(), list = K.courseList(E, o.courses), out = { courses: {} };
let totalShots = 0;
const probs = {};   // id -> { sev, what, n, examples[], where{} }
for (const c of list) {
  const evs = E.EVENTS.filter((e) => e.course === c.idx), seeds = [];
  for (let s = 0; s < SEEDS; s++) seeds.push(c.real ? 'tour-' + (s === 0 ? c.ev : c.ev + '-day' + s) : 'tour-' + evs[s % evs.length].idx + (s >= evs.length ? '-r' + s : ''));
  const cs = out.courses[c.key] = { name: c.name, real: c.real, holes: [], players: {}, shots: 0, problems: {}, seconds: 0 };
  const tc = Date.now();
  seeds.forEach((seed, si) => {
    const R = E.makeRound(seed, c.tier, c.idx);
    R.holes.forEach((cfg, hi) => {
      if (ONLY_HOLES && !ONLY_HOLES.includes(hi + 1)) return;
      const h = E.buildHole(cfg), where = c.name + ' ' + (hi + 1), blds = buildingsOf(h);
      const row = cs.holes[hi] = cs.holes[hi] || { n: hi + 1, par: h.par, yd: h.yards, plays: {}, capped: 0, pen: 0, trees: 0, problems: 0, pinOk: true };
      // pin and tee
      if (h.surface(h.pin.x, h.pin.z) !== S.GREEN) { row.pinOk = false; addP('pin-off-green', 'high', 'The pin is not on the green (pin day ' + si + ').', { where }); }
      if (h.surface(0, 0.6) !== S.TEE) addP('tee-off-tee', 'med', 'The tee spot is not on a tee (' + E.SURF_NAMES[h.surface(0, 0.6)] + ').', { where });
      const rnd = E.mulberry32(E.hashStr(seed + ':' + hi + ':bots'));
      for (const name in PLAYERS) {
        if (ONLY_PLAYERS && !ONLY_PLAYERS.includes(name)) continue;
        const pl = Object.assign({ name }, PLAYERS[name]), N = Math.max(1, Math.round(pl.n * scale));
        const pr = row.plays[name] = row.plays[name] || { n: 0, st: 0, capped: 0 };
        for (let k = 0; k < N; k++) {
          const P = (id, sev, what, ctx) => { row.problems++; addP(id, sev, what, ctx); };
          const r = playHole(h, pl, rnd, P, where, blds);
          pr.n++; pr.st += r.strokes; if (r.capped) { pr.capped++; if (name === 'aim') row.capped++; } row.pen += r.pen; row.trees += r.trees; cs.shots += r.shots; totalShots += r.shots;
        }
      }
    });
  });
  cs.seconds = Math.round((Date.now() - tc) / 1000);
  // per-player round score vs par
  for (const name in PLAYERS) { if (ONLY_PLAYERS && !ONLY_PLAYERS.includes(name)) continue; let st = 0, par = 0, cap = 0, n = 0; for (const row of cs.holes) { if (!row) continue; const p = row.plays[name]; st += p.st / p.n; par += row.par; cap += p.capped; n += p.n; } cs.players[name] = { score: K.r1(st), par, over: K.r1(st - par), cappedPct: K.r1(cap / n * 100) }; }
  fs.writeFileSync(path.join(o.out, 'partial-' + c.key + '.json'), JSON.stringify({ course: cs, problems: Object.fromEntries(Object.entries(probs).map(([k, p]) => [k, { n: p.n, where: Object.fromEntries(Object.entries(p.where).filter(([w]) => w.startsWith(c.name + ' '))) }])) }));
  console.log(c.name, 'shots', cs.shots, 'aim', JSON.stringify(cs.players.aim), 'problems', Object.values(cs.problems).reduce((a, b) => a + b, 0), cs.seconds + ' s');
  function addP(id, sev, what, ctx) {
    const p = probs[id] = probs[id] || { id, sev, what, n: 0, examples: [], where: {} };
    p.n++; p.where[ctx.where] = (p.where[ctx.where] || 0) + 1; if (p.examples.length < 12) p.examples.push(Object.assign({ what }, ctx));
    cs.problems[id] = (cs.problems[id] || 0) + 1;
  }
}
for (const p of Object.values(probs)) {
  const top = Object.entries(p.where).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([w, n]) => w + ' (' + n + ')').join(', ');
  rep.find(p.sev, p.id, p.n + ' times: ' + p.examples[0].what + ' Where: ' + top + '.', { score: p.n, value: { n: p.n, where: p.where, examples: p.examples } });
}
// holes the main player can't finish
for (const [key, cs] of Object.entries(out.courses)) for (const row of cs.holes) {
  if (!row) continue; const p = row.plays.aim; if (!p) continue; const cap = p.capped / p.n;
  if (cap > 0.02) rep.find(cap > 0.1 ? 'high' : 'med', 'cant-finish', 'The main bot picked up (' + CAP + '+ strokes) in ' + p.capped + ' of ' + p.n + ' plays.', { where: cs.name + ' ' + row.n, course: key, hole: row.n, score: cap });
  else if (p.st / p.n - row.par > 2.5) rep.find('low', 'bot-hard', 'The main bot averages ' + K.r1(p.st / p.n) + ' on this par ' + row.par + '.', { where: cs.name + ' ' + row.n, course: key, hole: row.n, score: p.st / p.n - row.par });
}
rep.metric('courses', out.courses); rep.metric('shots', totalShots); rep.metric('seconds', Math.round((Date.now() - t0) / 1000));
rep.find('info', 'shots', totalShots + ' shots on ' + list.length + ' courses (' + SEEDS + ' pin days or rounds each) in ' + Math.round((Date.now() - t0) / 1000) + ' s.');
rep.write();

function merge(dirs) {
  const R = dirs.map((d) => JSON.parse(fs.readFileSync(path.join(d, 'report.json'), 'utf8')));
  const rp = new K.Report('bots', o); let shots = 0, secs = 0; const courses = {};
  for (const r of R) { Object.assign(courses, r.metrics.courses); shots += r.metrics.shots || 0; secs += r.metrics.seconds || 0; for (const f of r.findings) if (f.id !== 'shots') rp.r.findings.push(f); rp.r.errors.push(...r.errors); }
  // the same problem id from two runs: one finding
  const by = {}; const keep = [];
  for (const f of rp.r.findings) { if (f.value && f.value.where && !f.course) { const b = by[f.id]; if (b) { b.value.n += f.value.n; for (const w in f.value.where) b.value.where[w] = (b.value.where[w] || 0) + f.value.where[w]; b.score = b.value.n; continue; } by[f.id] = f; } keep.push(f); }
  for (const f of Object.values(by)) { const top = Object.entries(f.value.where).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([w, n]) => w + ' (' + n + ')').join(', '); f.what = f.value.n + ' times: ' + f.value.examples[0].what + ' Where: ' + top + '.'; }
  rp.r.findings = keep; rp.metric('courses', courses); rp.metric('shots', shots); rp.metric('seconds', secs);
  rp.find('info', 'shots', shots + ' shots on ' + Object.keys(courses).length + ' courses (CPU ' + secs + ' s).');
  rp.write();
}
