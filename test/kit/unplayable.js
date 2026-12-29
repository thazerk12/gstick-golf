// Robot test kit (round 33): unplayable rest spots. Engine only, no browser.
// node test/kit/unplayable.js [--site DIR] [--out DIR] [--courses k1,k2] [--quick] [--shard i/n]
// For every hole of every real course, wild shots (power 60-110%, aim +-25 deg off the line, hooks and slices, a few clubs) from
// the tee and from two spots down the line of play, and every resting spot classed. A spot that the game calls in play (not
// water, not out of bounds) is suspicious when:
//  edge   it lies within EDGE_M of the survey grid's edge, or past it (the ground beyond is the edge row stretched out)
//  nan    height() is not a number there
//  cliff  the ground under it is steeper than CLIFF_DEG over 1 m (a cliff face: no stance, no swing)
//  pit    ground within PIT_R m stands more than PIT_RISE m above it and there is a slope of PIT_DEG+ within 3 m (the foot of a cliff
//         or a canyon floor under a wall: Taylor's "down off a cliff" on Torrey Pines)
//  beach  below BEACH_H m on a sea course, outside the water outlines (the beach under the bluffs)
//  bld    inside a building's footprint (the game gives a free drop there already: counted, not a fault)
//  time   the ball never settled (the 40 s time-out)
// It also scans every hole's in-play ground on a GRID_M grid with the same tests (and the game's own surface() before and after a
// change, when run on two sites) so a rule change can be measured on all the ground, not just where the shots went.
// Writes report.json/md and spots.json (every suspicious spot: course, hole, x, z in the hole frame, e, n in the map frame, why).
'use strict';
const K = require('./lib.js'), fs = require('fs'), path = require('path');
const o = K.args('unplayable'), rep = new K.Report('unplayable', o), E = K.engine(o.site), S = E.S;

const EDGE_M = 6, CLIFF_DEG = 45, PIT_R = 20, PIT_RISE = 8, PIT_DEG = 30, BEACH_H = 1.6, GRID_M = 4;
const AIMS = o.quick ? [-25, -12, 0, 12, 25] : [-25, -20, -15, -10, -5, 0, 5, 10, 15, 20, 25];
const POWERS = o.quick ? [0.6, 1.0, 1.1] : [0.6, 0.8, 1.0, 1.1];
const DEVS = o.quick ? [-1.4, 0, 1.4] : [-1.5, -0.7, 0, 0.7, 1.5];
const SEA = new Set(['pebble-beach', 'cypress-point', 'torrey-south', 'torrey-north', 'old-course', 'royal-melbourne-west', 'royal-melbourne-composite', 'sawgrass-stadium', 'grey-oaks-palm']);
const club = (id) => E.CLUBS.findIndex((c) => c.id === id);

const deg = (t) => Math.atan(t) * 180 / Math.PI;
function slopeAt(h, x, z, d) { const hx = (h.height(x + d, z) - h.height(x - d, z)) / (2 * d), hz = (h.height(x, z + d) - h.height(x, z - d)) / (2 * d); return Math.hypot(hx, hz); }
function classify(h, x, z, grid, sea) {
  const why = [], y = h.height(x, z);
  if (!isFinite(y)) return { why: ['nan'], y };
  const m = h.real.toMap(x, z), e = m[0], n = m[1], ext = grid.n * grid.cell;
  const edge = Math.min(e, ext - e, n, ext - n);
  if (edge < EDGE_M) why.push('edge');
  const s1 = deg(slopeAt(h, x, z, 0.5));
  if (s1 > CLIFF_DEG) why.push('cliff');
  let rise = -1e9; for (const r of [5, 10, 15, 20]) for (let a = 0; a < 16; a++) rise = Math.max(rise, h.height(x + Math.sin(a * 0.3927) * r, z + Math.cos(a * 0.3927) * r) - y);
  let s3 = s1; if (rise > PIT_RISE) for (const r of [1.5, 3]) for (let a = 0; a < 8; a++) s3 = Math.max(s3, deg(slopeAt(h, x + Math.sin(a * 0.785) * r, z + Math.cos(a * 0.785) * r, 0.5)));
  if (rise > PIT_RISE && s3 > PIT_DEG) why.push('pit');
  if (sea && y < BEACH_H) why.push('beach');
  if (h.inBuilding && h.inBuilding(x, z)) why.push('bld');
  return { why, y, e, n, s1: K.r1(s1), s3: K.r1(s3), rise: K.r1(rise), edge: K.r1(edge) };
}

function shot(h, x, z, lie, ci, aim, power, dev) {
  const c = E.CLUBS[ci], sp = E.shotParams(c, power, dev, lie), b = new E.Ball(); b.place(h, x, z);
  b.launch(sp.speed, sp.launch, aim + sp.aimOff, sp.spin, sp.side);
  const ev = []; let n = 0;
  while (b.state === 'air' || b.state === 'roll') { ev.length = 0; b.step(h, E.DT, ev); if (++n > 20000) break; }
  return b;
}

const list = K.shard(K.courseList(E, o.courses).filter((c) => c.real), o.shard), spots = [], per = {};
const t0 = Date.now();
for (const c of list) {
  const holes = K.holesOf(E, c), D = c.key === 'augusta' ? globalThis.AugustaData : globalThis.RealCourses[c.key], grid = D.grid, sea = SEA.has(c.key);
  const pc = per[c.key] = { name: c.name, shots: 0, rest: 0, ob: 0, water: 0, bySpot: {}, holes: {}, scan: { cells: 0, sus: {}, surf: {} } };
  for (const h of holes) {
    const hn = h.cfg.index + 1, ph = pc.holes[hn] = { shots: 0, sus: 0, why: {} };
    h.wind = { x: 0, z: 0, speed: 0, dir: 0 };
    // starts: the tee, and on a par 4 or 5 a spot 45% down (at most 230 m) and one 140 m out
    const starts = [{ x: 0, z: 0.6, lie: S.TEE, clubs: ['DR', '4H', '7I'], tag: 'tee' }];
    if (h.par >= 4) for (const [s, tag] of [[Math.min(h.len * 0.45, 230), 'mid'], [h.len - 140, 'app']]) {
      if (s < 60) continue; const p = h.pointAtS(s); let lie = h.surface(p.x, p.z); if (lie === S.OB || lie === S.WATER) continue;
      if (lie === S.TEE || lie === S.GREEN || lie === S.FRINGE) lie = S.FAIRWAY;
      starts.push({ x: p.x, z: p.z, lie, clubs: h.len - s > 190 ? ['3W', '6I', 'PW'] : ['6I', '9I', 'SW'], tag });
    }
    for (const st of starts) {
      const ci0 = h.centerInfo(st.x, st.z, {});
      for (const cid of st.clubs) {
        const ci = club(cid), C = E.CLUBS[ci], tp = h.pointAtS(Math.min(ci0.s + C.fullCarry, h.len)), base = Math.atan2(tp.x - st.x, tp.z - st.z);
        for (const a of AIMS) for (const p of POWERS) for (const dv of DEVS) {
          const b = shot(h, st.x, st.z, st.lie, ci, base + a * Math.PI / 180, p, dv); pc.shots++; ph.shots++;
          if (b.state === 'water') { pc.water++; continue; }
          if (b.state === 'holed') continue;
          const sf = h.surface(b.x, b.z); if (sf === S.OB) { pc.ob++; continue; }
          pc.rest++;
          const k = classify(h, b.x, b.z, grid, sea); if (b.t > 40) k.why.push('time');
          if (!k.why.length) continue;
          const key = Math.round(b.x / 3) + ',' + Math.round(b.z / 3);
          for (const w of k.why) ph.why[w] = (ph.why[w] || 0) + 1;
          ph.sus++;
          const sk = hn + ':' + key; if (pc.bySpot[sk]) { pc.bySpot[sk]++; continue; } pc.bySpot[sk] = 1;
          spots.push({ course: c.key, hole: hn, x: K.r1(b.x), z: K.r1(b.z), e: K.r1(k.e), n: K.r1(k.n), y: K.r1(k.y), surf: E.SURF_NAMES[sf], why: k.why, s1: k.s1, s3: k.s3, rise: k.rise, edge: k.edge,
            from: st.tag, club: cid, aim: a, power: p, dev: dv });
        }
      }
    }
    // the in-play ground on a grid: what the game calls each cell, and which the tests above call unplayable
    const B = h.bounds;
    for (let x = Math.ceil(B.minX / GRID_M) * GRID_M; x <= B.maxX; x += GRID_M) for (let z = Math.ceil(B.minZ / GRID_M) * GRID_M; z <= B.maxZ; z += GRID_M) {
      const sf = h.surface(x, z); pc.scan.surf[E.SURF_NAMES[sf]] = (pc.scan.surf[E.SURF_NAMES[sf]] || 0) + 1;
      if (sf === S.OB || sf === S.WATER) continue;
      pc.scan.cells++;
      const k = classify(h, x, z, grid, sea); for (const w of k.why) { const kk = w + ':' + E.SURF_NAMES[sf]; pc.scan.sus[kk] = (pc.scan.sus[kk] || 0) + 1; }
    }
  }
  const sus = Object.values(pc.holes).reduce((s, v) => s + v.sus, 0);
  console.log(c.key.padEnd(26), 'shots', pc.shots, 'rest', pc.rest, 'ob', pc.ob, 'water', pc.water, 'suspicious', sus, JSON.stringify(Object.values(pc.holes).reduce((a, v) => { for (const w in v.why) a[w] = (a[w] || 0) + v.why[w]; return a; }, {})), 'scan', JSON.stringify(pc.scan.sus), ((Date.now() - t0) / 1000).toFixed(0) + 's');
  delete pc.bySpot;
  const tot = {}; for (const v of Object.values(pc.holes)) for (const w in v.why) if (w !== 'bld') tot[w] = (tot[w] || 0) + v.why[w];
  for (const [hn, v] of Object.entries(pc.holes)) { const bad = Object.entries(v.why).filter(([w]) => w !== 'bld').reduce((s, [, n]) => s + n, 0); if (bad) rep.find(bad > 20 ? 'high' : 'med', 'unplayable-rest', bad + ' of ' + v.shots + ' wild shots rest somewhere unplayable but in play (' + Object.entries(v.why).map(([w, n]) => w + ' ' + n).join(', ') + ')', { where: c.name + ' ' + hn, course: c.key, hole: +hn, score: bad }); }
}
rep.metric('perCourse', per);
fs.writeFileSync(path.join(o.out, 'spots.json'), JSON.stringify(spots));
rep.write();
