// Robot test kit: the default-aim sweep (round 20, engine only, no browser, about a minute a course).
// node test/kit/aim.js [--site DIR] [--out DIR] [--courses k1,k2] [--quick] [--r19] [--bag kids|house]
// For every hole of every real course, built as the tour builds it, the ball is put on the tee and on a grid of places a ball
// really comes to rest (down the line of play and either side of it, rings round the pin, every bunker near the green), and the
// game's own opening club and aim are worked out there (game.js autoClub, copied below; the aim from E.autoAim, the engine's
// copy of game.js autoAim since round 20; --r19 or a build without E.autoAim uses round 19's autoAim, copied below). Each place
// records the aim against the bearing to the pin and why the aim is where it is:
//   putt      the putter: straight at the hole
//   pin       a club, aimed at the pin
//   flag-layup  out of reach, but the full shot along the flag's line is a safe lay-up (round 20): at the flag
//   layup     the pin is out of the club's reach: aimed down the line of play (E.autoAim / round 19: carry x 1.05 + 12 m)
//   layup-tree  ... and turned off a tree (E.clearAim)
//   tree      the pin is in reach but the aim was turned off a tree (round 19 only: E.clearAim flew a FULL swing with the club, so
//             a chip with a 62 m lob wedge "hit" the trees 40 m behind the green and was turned up to 25 deg off the flag)
// A place counts as "should aim at the pin" when the club's reach covers it (the putter, or carry x 1.05 + 12 m) or it is near
// the green (within NEAR m of the pin).
'use strict';
const K = require('./lib.js'), fs = require('fs'), path = require('path');
const o = K.args('aim'), E = K.engine(o.site), S = E.S;
const r19 = process.argv.includes('--r19') || !E.autoAim;
// --bag kids (a new player's U.S. Kids seven-club set, the game's start) | house (the 13-club adult bag at 105 mph, E.BASE). Default kids
const bagArg = (() => { const i = o.extra.indexOf('--bag'); return i >= 0 ? o.extra[i + 1] : 'kids'; })();
{ const B = require(require('path').join(o.site, 'bag.js')), eq = bagArg === 'house' ? B.houseEq() : B.kidsEq(); E.calibrateBag(B.bagSpec(eq), B.speedMuls(eq.ss)); }
console.log('bag', bagArg + ':', E.CLUBS.filter((c) => !c.empty && !c.putter).map((c) => c.id + ' ' + Math.round(c.fullCarry)).join(', '));
const rep = new K.Report('aim', o);

const NEAR = 60;            // m from the pin: chips and pitches, always at the flag (Taylor, Dec 27)
const OFF_DEG = 0.5;        // an aim within this of the pin's bearing counts as at the pin
const MAXDEG = 25;          // FEEL.clearAim.maxDeg
const STEP = o.quick ? 40 : 25, OFFS = o.quick ? [-15, 0, 15] : [-28, -14, 0, 14, 28];
const RINGS = o.quick ? [6, 15, 30, 50] : [4, 8, 14, 22, 32, 45, 60], RING_N = o.quick ? 8 : 16;
const PT = E.CLUBS.length - 1;

// ---- game.js, copied (round 19 / 20: unchanged) ----
function lieMul(c, lie) {
  const kp = E.lieKeep(c, lie).ls;
  if (lie === S.SAND && c.sand) return 0.88 * kp;
  return E.SP[lie].ls * (c.id === 'DR' && lie !== S.TEE ? 0.9 : 1) * kp;
}
const effCarry = (c, lie) => c.fullCarry * lieMul(c, lie);
function autoClub(h, x, z, lie) {
  const dist = Math.hypot(h.pin.x - x, h.pin.z - z);
  if (lie === S.GREEN || (lie === S.FRINGE && dist < 16) || (lie !== S.SAND && lie !== S.ROUGH && dist < 5)) return PT;
  const n = E.CLUBS.length - 1; let longest = -1;
  for (let i = n - 1; i >= 0; i--) {
    if (E.CLUBS[i].empty) continue;
    if (i === 0 && lie !== S.TEE) { if (longest < 0) longest = i; continue; }
    longest = i;
    if (effCarry(E.CLUBS[i], lie) >= dist * 0.96) return i;
  }
  if (lie === S.TEE && !E.CLUBS[0].empty) return 0;
  for (let i = 1; i < n; i++) if (!E.CLUBS[i].empty) return i;
  return longest >= 0 ? longest : PT;
}
// round 19's game.js autoAim (the "before")
function autoAim19(h, x, y, z, ci, lie) {
  const dx = h.pin.x - x, dz = h.pin.z - z, dist = Math.hypot(dx, dz), c = E.CLUBS[ci];
  let aim = Math.atan2(dx, dz), why = 'pin';
  if (c.putter) return { aim, why: 'putt' };
  const reach = effCarry(c, lie) * 1.05;
  if (dist > reach + 12) { const q = h.centerInfo(x, z, {}), p = h.pointAtS(Math.min(Math.max(q.s, 0) + reach * 0.95, h.len)); aim = Math.atan2(p.x - x, p.z - z); why = 'layup'; }
  const a2 = E.clearAim(h, x, y, z, c, lie, null, aim, MAXDEG);
  if (a2 !== aim) why = why === 'layup' ? 'layup-tree' : 'tree';
  return { aim: a2, why };
}
function gameAim(h, x, y, z, ci, lie) {
  if (r19) return autoAim19(h, x, y, z, ci, lie);
  const r = E.autoAim(h, x, y, z, E.CLUBS[ci], lie, effCarry(E.CLUBS[ci], lie), MAXDEG);
  return { aim: r.aim, why: r.why };
}
// where a full swing along aim first touches a tree (m from the ball), or null: what round 19's clearAim reacted to
function fullTreeHit(h, x, y, z, c, lie, aim, power) {
  const sim = Object.create(h); sim.wind = { x: 0, z: 0, speed: 0 }; sim.pin = { x: 1e9, z: 1e9, y: 0 };
  const sp = E.shotParams(c, power || 1, 0, lie, null), b = new E.Ball(), ev = [];
  b.x = x; b.y = y; b.z = z; b.launch(sp.speed, sp.launch, aim + (sp.aimOff || 0), sp.spin, sp.side || 0); b.path = null;
  for (let n = 0; n < 6000 && b.state === 'air' && !b.landed; n++) { ev.length = 0; b.step(sim, E.DT * 2, ev); for (const e of ev) if (e.type === 'tree') return Math.hypot(b.x - x, b.z - z); }
  return null;
}
const deg = (a) => a * 180 / Math.PI, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const nearTrunk = (h, x, z) => { for (const t of h.treesNear(x, z)) if (Math.hypot(t.x - x, t.z - z) < Math.max(1, (t.trunkR || 0) + 0.6)) return true; return false; };

function places(h) {
  const out = [{ x: 0, z: 0.6, kind: 'tee' }], pin = h.pin;
  for (let s = 40; s < h.len - 20; s += STEP) { const p = h.pointAtS(s); for (const o2 of OFFS) out.push({ x: p.x + p.nx * o2, z: p.z + p.nz * o2, kind: 'line' }); }
  for (const r of RINGS) for (let k = 0; k < RING_N; k++) { const a = (k + 0.5 * (r % 2)) / RING_N * Math.PI * 2; out.push({ x: pin.x + Math.sin(a) * r, z: pin.z + Math.cos(a) * r, kind: 'ring' }); }
  for (const P of (h.real ? h.real.sand : [])) {
    let cx = 0, cz = 0, n = P.p.length / 2; for (let i = 0; i < P.p.length; i += 2) { cx += P.p[i]; cz += P.p[i + 1]; } cx /= n; cz /= n;
    if (Math.hypot(cx - pin.x, cz - pin.z) < 90 && h.surface(cx, cz) === S.SAND) out.push({ x: cx, z: cz, kind: 'bunker' });
  }
  return out;
}

const list = K.courseList(E, o.courses).filter((c) => c.real), per = {}, cases = [];
const t0 = Date.now();
for (const c of list) {
  const holes = K.holesOf(E, c), pc = per[c.key] = { name: c.name, n: 0, should: 0, atPin: 0, shouldAtPin: 0, why: {}, near: 0, nearAtPin: 0, tee: 0, teeAtPin: 0, par3tee: 0, par3teeAtPin: 0, overfly: 0, lineTree: 0, holes: [] };
  for (const h of holes) {
    const hn = h.cfg.index + 1, hr = { n: hn, par: h.par, n0: 0, atPin: 0, off: [] };
    for (const p of places(h)) {
      const lie0 = p.kind === 'tee' ? S.TEE : h.surface(p.x, p.z);
      if (lie0 === S.WATER || lie0 === S.OB || (p.kind !== 'tee' && lie0 === S.TEE)) continue;
      if (h.inBuilding && h.inBuilding(p.x, p.z)) continue;
      if (h.pondAt(p.x, p.z) || nearTrunk(h, p.x, p.z)) continue;
      const ci0 = h.centerInfo(p.x, p.z, {}); if (ci0.s < 0 && p.kind !== 'tee') continue;
      const lie = lie0, y = h.height(p.x, p.z) + E.BALL_R, ci = autoClub(h, p.x, p.z, lie), club = E.CLUBS[ci];
      const dist = Math.hypot(h.pin.x - p.x, h.pin.z - p.z), bear = Math.atan2(h.pin.x - p.x, h.pin.z - p.z);
      const reach = club.putter ? 1e9 : effCarry(club, lie) * 1.05 + 12;
      const r = gameAim(h, p.x, y, p.z, ci, lie), off = deg(wrap(r.aim - bear)), at = Math.abs(off) <= OFF_DEG;
      const near = dist <= NEAR, should = club.putter || near || dist <= reach;
      pc.n++; hr.n0++; pc.why[r.why] = (pc.why[r.why] || 0) + 1;
      if (at) { pc.atPin++; hr.atPin++; }
      if (should) { pc.should++; if (at) pc.shouldAtPin++; }
      if (near) { pc.near++; if (at) pc.nearAtPin++; }
      if (p.kind === 'tee') { pc.tee++; if (at) pc.teeAtPin++; if (h.par === 3) { pc.par3tee++; if (at) pc.par3teeAtPin++; } }
      if (!should) {   // a lay-up: how far past the club's reach the pin is, how far off the pin's bearing it aims
        const ex = dist - reach; (pc.lay || (pc.lay = [])).push([Math.round(ex), K.r1(off), p.kind === 'tee' ? 1 : 0, h.par]);
      }
      if (should && !club.putter) {   // the shot the player will hit (the power that carries to the pin) along the pin's line: a tree in the way?
        const pw = Math.min(1, Math.max(0.05, E.powerFor(club, dist / lieMul(club, lie))));
        if (fullTreeHit(h, p.x, y, p.z, club, lie, bear, pw) != null) pc.blocked = (pc.blocked || 0) + 1;
      }
      if (should && !at) {
        // why round 19's clearAim turned it: the full swing's first tree touch beyond the pin (an over-fly) or short of it (a tree really on the line)
        const th = r.why === 'tree' ? fullTreeHit(h, p.x, y, p.z, club, lie, bear) : null, over = th != null && th > dist + 2;
        if (r.why === 'tree') { if (over) pc.overfly++; else pc.lineTree++; }
        const cs = { course: c.key, hole: hn, par: h.par, kind: p.kind, lie: E.SURF_NAMES[lie], x: K.r1(p.x), z: K.r1(p.z), distM: Math.round(dist), club: club.id, carryM: Math.round(effCarry(club, lie)), why: r.why, offDeg: K.r1(off), treeAtM: th == null ? null : Math.round(th), cause: r.why === 'tree' ? (over ? 'overfly' : 'line') : r.why };
        cases.push(cs); hr.off.push(cs);
      }
    }
    pc.holes.push({ n: hr.n, par: hr.par, places: hr.n0, atPin: hr.atPin, missed: hr.off.length });
  }
  const pct = (a, b) => (b ? Math.round(1000 * a / b) / 10 : null);
  pc.pctShould = pct(pc.shouldAtPin, pc.should); pc.pctNear = pct(pc.nearAtPin, pc.near); pc.pctAll = pct(pc.atPin, pc.n);
  console.log(c.key.padEnd(26), 'places', pc.n, 'should', pc.should, 'at pin', pc.pctShould + '%', 'near', pc.pctNear + '%', 'tees at flag', pc.teeAtPin + '/' + pc.tee, 'par3 tees', pc.par3teeAtPin + '/' + pc.par3tee, 'pin line blocked', pc.blocked || 0, JSON.stringify(pc.why), ((Date.now() - t0) / 1000).toFixed(0) + 's');
}
const tot = Object.values(per).reduce((a, p) => { for (const k of ['n', 'tee', 'teeAtPin', 'should', 'shouldAtPin', 'near', 'nearAtPin', 'par3tee', 'par3teeAtPin', 'atPin', 'overfly', 'lineTree', 'blocked']) a[k] = (a[k] || 0) + p[k]; return a; }, {});
tot.why = {}; for (const k in per) for (const w in per[k].why) tot.why[w] = (tot.why[w] || 0) + per[k].why[w];
console.log('ALL', JSON.stringify(tot), 'all places at flag', (100 * tot.atPin / tot.n).toFixed(1) + '%', 'should at pin', (100 * tot.shouldAtPin / tot.should).toFixed(1) + '%', 'near', (100 * tot.nearAtPin / tot.near).toFixed(1) + '%');
for (const cs of cases) rep.find(cs.cause === 'overfly' ? 'med' : cs.cause === 'line' ? 'low' : 'info', 'aim-off-pin', cs.club + ' from ' + cs.distM + ' m (' + cs.lie + ', ' + cs.kind + ') aims ' + cs.offDeg + ' deg off the pin: ' + cs.why + (cs.treeAtM != null ? ', a full swing touches a tree at ' + cs.treeAtM + ' m' : ''), { where: per[cs.course].name + ' ' + cs.hole, course: cs.course, hole: cs.hole });
rep.metric('mode', r19 ? 'r19' : 'game'); rep.metric('bag', bagArg); rep.metric('total', tot);
for (const k in per) rep.metric(k, { should: per[k].should, pctShould: per[k].pctShould, near: per[k].near, pctNear: per[k].pctNear, par3tee: per[k].par3tee + '/' + per[k].par3teeAtPin, why: per[k].why });
rep.write();
fs.writeFileSync(path.join(o.out, 'aim.json'), JSON.stringify({ mode: r19 ? 'r19' : 'game', bag: bagArg, total: tot, per, cases }, null, 1));
