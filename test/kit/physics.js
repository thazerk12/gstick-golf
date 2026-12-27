// Robot test kit: the physics tester. Thousands of scripted shots and putts on the build's own engine (Node), plus one small
// browser check of the game's pull -> power curve. node test/kit/physics.js [--site DIR] [--out DIR] [--courses k1,k2] [--quick] [--no-browser]
//  - power: the game's pullPower at and past a full pull (feedback: POWER 112% on a drive). A swing should top out at 100%.
//  - carry: every club at powers 0.3..1 on flat ground, no wind, against its target (power x the club's carry); spread with a
//    swipe error; flags carries off the target and clubs whose full carries overlap.
//  - sanity: every shot settles, never goes through the ground, never speeds up on a bounce, never takes the 40 s time-out.
//  - approach: wedge and iron shots at the right power at each real green: share that stays on, share that leaves it.
//  - putts: from 1 to 15 m on every green of every real course at the speed that rolls d + 0.4 m on the flat (the bot's putt):
//    holed, lipped out, left the green. And a flat-green capture grid (line offset x speed) for the cup.
'use strict';
const K = require('./lib.js');
const o = K.args('physics'), rep = new K.Report('physics', o), E = K.engine(o.site), S = E.S, YD = E.M2YD;
const CARRY_TOL = 0.03;          // carry within 3% of power x full carry
const SHOTS = o.quick ? 40 : 200; // per club per power step for the spread
const PUTTS = o.quick ? 40 : 160; // per green
const APPROACH = o.quick ? 10 : 30;
const rnd = E.mulberry32(11), gauss = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(6.2832 * rnd());
const t0 = Date.now(); let shots = 0;

function run(b, h, out) {   // step to rest; returns a sanity record
  const ev = []; let n = 0, through = 0, gain = 0, lip = 0, tree = 0, bounce = 0, timeout = false;
  while (b.state === 'air' || b.state === 'roll') {
    const v0 = Math.hypot(b.vx, b.vy, b.vz); ev.length = 0; b.step(h, E.DT, ev);
    for (const e of ev) { if (e.type === 'lip') lip++; if (e.type === 'tree') tree++; if (e.type === 'bounce') { bounce++; if (Math.hypot(b.vx, b.vy, b.vz) > v0 * 1.02 + 0.05) gain++; } if (e.type === 'rest' && b.t > 40) timeout = true; }
    if (b.state !== 'holed' && b.y < h.height(b.x, b.z) - 0.05) through++;
    if (++n > 100000 || !isFinite(b.x + b.y + b.z)) { out.stuck = true; break; }
  }
  shots++;
  Object.assign(out, { through, gain, lip, tree, bounce, timeout, t: b.t }); return out;
}

// 1. the pull -> power curve, from the game itself
async function powerCheck() {
  if (o.extra.includes('--no-browser')) return;
  let g;
  try {
    g = await K.openGame(o.site, { W: 393, H: 852, dpr: 1 });
    const r = await g.pg.evaluate(() => { const T = window.__tempo, out = []; for (const f of [0.5, 0.9, 1, 1.05, 1.12, 1.3, 2]) out.push([f, T.pullPower(f)]); return { rows: out, over: T.FEEL.over || null, cap: T.FEEL.power || null }; });
    rep.metric('pullPower', r);
    const max = Math.max(...r.rows.map((x) => x[1]));
    if (max > 1.0001) rep.find('med', 'power-over-100', 'A full swing can reach ' + Math.round(max * 100) + '% power (pullPower at a pull of ' + r.rows.find((x) => x[1] === max)[0] + '). A swing should top out at 100%.', { value: r.rows });
    else rep.find('info', 'power-cap', 'Power tops out at ' + Math.round(max * 100) + '%.', { value: r.rows });
  } catch (e) { rep.error('power check: ' + e.message); } finally { if (g) await g.close(); }
}

// 2. carries on flat ground
function carries() {
  const tab = [];
  for (const c of E.CLUBS) {
    if (c.putter) continue;
    const row = { club: c.id, target: c.carry };
    for (const p of [0.3, 0.5, 0.75, 1]) {
      const lie = c.id === 'DR' ? S.TEE : S.FAIRWAY, sp = E.shotParams(c, p, 0, lie), b = new E.Ball(); b.place(E.FLAT, 0, 0); b.launch(sp.speed, sp.launch, 0, sp.spin, sp.side);
      const s = run(b, E.FLAT, {}), carry = (b.carry || 0) * YD, want = p * c.carry;   // the driver from a tee, the rest from the fairway
      row['c' + p] = Math.round(carry); row['tot' + p] = Math.round(Math.hypot(b.x, b.z) * YD);
      if (Math.abs(carry - want) / want > CARRY_TOL) rep.find('med', 'carry-off', c.id + ' at ' + p * 100 + '% carries ' + Math.round(carry) + ' yd (' + (c.id === 'DR' ? 'tee' : 'fairway') + '); expected ' + Math.round(want) + ' yd.', { where: c.id, value: { carry, want } });
      if (s.stuck || s.through || s.gain) rep.find('high', 'flat-sanity', c.id + ' at ' + p * 100 + '%: ' + JSON.stringify(s), { where: c.id });
    }
    // spread at full power with a swipe error (sd 0.14 as the bot)
    const lat = [], car = [];
    for (let i = 0; i < SHOTS; i++) {
      const sp = E.shotParams(c, 1, gauss() * 0.14, S.TEE), b = new E.Ball(); b.place(E.FLAT, 0, 0); b.launch(sp.speed, sp.launch, sp.aimOff, sp.spin, sp.side); run(b, E.FLAT, {});
      lat.push(b.x * YD); car.push(b.carry * YD);
    }
    row.sideP90 = Math.round(K.q(lat.map(Math.abs), 0.9)); row.carryP10 = Math.round(K.q(car, 0.1));
    tab.push(row);
  }
  for (let i = 1; i < tab.length; i++) if (tab[i].c1 >= tab[i - 1].c1) rep.find('med', 'club-gap', tab[i].club + ' carries as far as ' + tab[i - 1].club + ' at full power.', { where: tab[i].club });
  rep.metric('carries', tab);
  console.table(tab);
}

// 3. approaches and putts on every real green
function greens() {
  const list = K.courseList(E, o.courses).filter((c) => c.real), sum = {};
  for (const c of list) {
    const holes = K.holesOf(E, c), cs = sum[c.key] = { name: c.name, putts: 0, holed: 0, lip: 0, off: 0, appr: 0, stay: 0, stuck: 0, through: 0, gain: 0, timeout: 0 };
    holes.forEach((h, hi) => {
      const where = c.name + ' ' + (hi + 1); let hp = 0, hh = 0, hoff = 0, hl = 0;
      // putts
      for (let k = 0; k < PUTTS; k++) {
        const d = 1 + rnd() * 14, a = rnd() * 6.2832, x = h.pin.x + Math.sin(a) * d, z = h.pin.z + Math.cos(a) * d;
        if (h.surface(x, z) !== S.GREEN) continue;
        const b = new E.Ball(); b.place(h, x, z); b.putt(h, E.puttSpeed(h, d + 0.4), Math.atan2(h.pin.x - x, h.pin.z - z));
        const s = run(b, h, {}); hp++; cs.putts++;
        if (b.state === 'holed') { hh++; cs.holed++; } if (s.lip) { hl++; cs.lip++; }
        const sf = b.state === 'water' ? S.WATER : h.surface(b.x, b.z); if (b.state !== 'holed' && sf !== S.GREEN && sf !== S.FRINGE) { hoff++; cs.off++; }
        if (s.stuck) cs.stuck++; if (s.through) cs.through++; if (s.gain) cs.gain++; if (s.timeout) cs.timeout++;
      }
      if (hp && hoff / hp > 0.15) rep.find('med', 'putt-off-green', Math.round(hoff / hp * 100) + '% of straight putts (1-15 m, speed for d + 0.4 m) roll off the green.', { where, course: c.key, hole: hi + 1, score: hoff / hp });
      if (hh + hl >= 4 && hl / (hh + hl) > 0.35) rep.find('low', 'lip-outs', hl + ' lip-outs against ' + hh + ' holed putts.', { where, course: c.key, hole: hi + 1 });
      // approaches from 60-150 yd in front of the green, at the power for the distance
      let ha = 0, hs = 0;
      for (let k = 0; k < APPROACH; k++) {
        const dy = (60 + rnd() * 90) / YD, ci = h.centerInfo(h.pin.x, h.pin.z, {}), p = h.pointAtS(Math.max(0, ci.s - dy));
        const sf0 = h.surface(p.x, p.z); if (sf0 === S.WATER || sf0 === S.OB) continue;
        const d = Math.hypot(h.pin.x - p.x, h.pin.z - p.z), cl = E.CLUBS.filter((q) => !q.putter && q.id !== 'DR').reverse().find((q) => q.fullCarry >= d * 0.97); if (!cl) continue;
        const sp = E.shotParams(cl, Math.min(1, E.powerFor(cl, d * 0.97)), gauss() * 0.05, S.FAIRWAY), b = new E.Ball(); b.place(h, p.x, p.z); b.launch(sp.speed, sp.launch, Math.atan2(h.pin.x - p.x, h.pin.z - p.z) + sp.aimOff, sp.spin, sp.side);
        const ev = []; let first = null, n = 0;
        while (b.state === 'air' || b.state === 'roll') { ev.length = 0; b.step(h, E.DT, ev); for (const e of ev) if ((e.type === 'land' || e.type === 'bounce') && !first) first = h.surface(b.x, b.z); if (++n > 100000) break; }
        shots++;
        if (first === S.GREEN) { ha++; cs.appr++; const sf = b.state === 'holed' ? S.GREEN : h.surface(b.x, b.z); if (sf === S.GREEN || sf === S.FRINGE) { hs++; cs.stay++; } }
      }
      if (ha >= 5 && hs / ha < 0.6) rep.find('med', 'green-wont-hold', 'Only ' + hs + ' of ' + ha + ' approaches that land on this green stay on it.', { where, course: c.key, hole: hi + 1, score: 1 - hs / ha });
    });
    for (const k of ['stuck', 'through', 'gain', 'timeout']) if (cs[k]) rep.find(k === 'timeout' ? 'low' : 'high', 'putt-sanity-' + k, cs[k] + ' putts on ' + c.name + ' ' + { stuck: 'never settled', through: 'went below the ground', gain: 'sped up on a bounce', timeout: 'were still rolling at the 40 s time-out' }[k] + '.', { where: c.name, course: c.key });
    cs.holedPct = K.r1(cs.holed / cs.putts * 100); cs.offPct = K.r1(cs.off / cs.putts * 100); cs.stayPct = K.r1(cs.stay / (cs.appr || 1) * 100);
    console.log(c.name, JSON.stringify(cs));
  }
  rep.metric('greens', sum);
}

// 4. the cup on a flat green: offset from the centre line x speed (in metres past the hole)
function cupGrid() {
  const H = Object.assign({}, E.FLAT, { pin: { x: 0, z: 3, y: 0 }, greenRoll: E.FLAT.greenRoll, surface: () => S.GREEN });
  const grid = [];
  for (const past of [0, 0.3, 0.6, 1, 1.5, 2.5]) {
    const row = { pastM: past };
    for (const off of [0, 0.02, 0.04, 0.06]) {
      let holed = 0, lip = 0; const N = 6;
      for (let k = 0; k < N; k++) {
        const b = new E.Ball(); b.place(H, off + (k - 2.5) * 0.002, 0); b.putt(H, E.puttSpeed(H, 3 + past), 0); const s = run(b, H, {});
        if (b.state === 'holed') holed++; else if (s.lip) lip++;
      }
      row['off' + off * 100 + 'cm'] = holed + '/' + N + (lip ? ' lip' + lip : '');
    }
    grid.push(row);
  }
  rep.metric('cupGrid', grid); console.table(grid);
  const dead = grid[0].off0cm.startsWith('6/') && grid[1].off0cm.startsWith('6/');
  if (!dead) rep.find('med', 'cup-centre', 'A putt dead centre at the right speed does not always drop: ' + JSON.stringify(grid.slice(0, 2)));
}

(async () => {
  try { await powerCheck(); carries(); cupGrid(); greens(); } catch (e) { rep.error(e); }
  rep.metric('shots', shots); rep.metric('seconds', Math.round((Date.now() - t0) / 1000));
  rep.find('info', 'shots', shots + ' shots and putts simulated in ' + Math.round((Date.now() - t0) / 1000) + ' s.');
  rep.write();
})();
