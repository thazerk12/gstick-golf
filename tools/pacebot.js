// Career round: the money pace. Bots of three skills play the tour in order (replaying a stop until they pass), earn purses and shot
// bonuses, and buy gear when they can: an adult driver first, then a full adult bag, then tour-level gear.
// usage: node tools/pacebot.js [runs per skill]   Prints when each bot could buy each step, and money at the Masters.
'use strict';
const path = require('path'), ROOT = path.join(__dirname, '..');
const C = require(path.join(ROOT, 'career.js')), B = require(path.join(ROOT, 'bag.js'));
const N = +(process.argv[2] || 60);
const P18 = [4, 5, 4, 3, 4, 3, 4, 5, 4, 4, 4, 3, 5, 4, 5, 3, 4, 4], P9 = Array(9).fill(3);
// gear (round 31: clubs set the distance, money is the only lock): the bot buys up the steps. A step's bag is one club per slot
// group at that step's price (bag.js unitPrice): driver, 3 wood, hybrid, six irons (5 to PW, 5% off as a set) and two wedges.
// The strokes each buy is worth come from the robot golfers (test/kit/bots.js with BOTS_BAG, Franklin Bridge and Legends):
// kids -> an Easy driver about 2, the rest of an Easy bag about 3, the Max bag 2 to 3; at the targets, which round 31 set for
// the bag most players carry at each stop, that is worth about the old gear's 3 strokes in all, spread over five buys
const H = B.HEADS.filter((h) => !h.hidden && !h.prev && h.maker !== 'uskids' && h.maker !== 'house' && h.kind !== 'putter');
const cost = (st, g) => { const hs = H.filter((h) => B.stepOf(h) === st && (g === 'IR' ? h.kind === 'iron' && h.slots.length > 1 : g === 'WG' ? h.kind === 'wedge' : h.slots[0] === g && h.slots.length === 1 || (h.slots[0] === g && h.kind === 'wood'))); return hs.length ? Math.min(...hs.map((h) => B.unitPrice(h))) : B.STEP_PRICE[g === 'DR' || g === '3W' || g === '4H' ? g : g][st - 1]; };
const bagOf = (st, noDr) => (noDr ? 0 : cost(st, 'DR')) + cost(st, '3W') + cost(st, '4H') + Math.round(cost(st, 'IR') * 6 * 0.95) + Math.round(cost(st, 'WG') * 2 * 0.95);
const STEPS = [
  ['adult driver', cost(1, 'DR'), 0.6],
  ['full adult bag', bagOf(1, true), 0.8],
  ['easy-to-hit bag', bagOf(2), 0.7],
  ['good players bag', bagOf(3), 0.5],
  ['tour gear', bagOf(4), 0.4],
];
// skill: strokes against the target per 18 at the start; better with every round played and with gear
const SKILLS = [['casual', 2.5], ['average', 0.5], ['good', -2.5]];
function play(skill, seed) {
  const r = C.rng('pace' + seed); const g = () => { let u = 0; while (!u) u = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r()); };
  const c = C.newCareer(); let cash = 100, rounds = 0, step = 0, gear = 0, prac = 0;
  const log = { buys: [], atMasters: null, rounds: 0, wins: 0, replays: 0, bonus: 0 };
  for (let i = 0; i < C.STOPS.length; i++) {
    const S = C.STOPS[i], pars = S.course === 'little-course' ? P9 : P18, H = pars.length;
    let tries = 0;
    for (;;) {
      tries++; if (tries > 1) log.replays++;
      const ev = C.startEvent(i, 'p' + seed + '-' + i + '-' + tries, 'normal'); ev.pars = pars;
      let out;
      do {
        const tgt = S.target != null ? S.target : 3;
        const off = (skill + prac - gear) * H / 18 + g() * 3.2 * Math.sqrt(H / 18);
        const tot = Math.round(tgt + off);
        const sc = pars.slice(); let left = tot; while (left > 0) { sc[Math.floor(r() * H)]++; left--; } while (left < 0) { const k = Math.floor(r() * H); if (sc[k] > 2) { sc[k]--; left++; } }
        // shot bonuses: birdies (~2.5 a round at the target, more when better), pure swings, a long putt, a mark now and then
        const birdies = Math.max(0, Math.round((2.5 - off * 0.5 + g()) * H / 18)), bon = birdies * C.BONUS.birdie + Math.round(8 * H / 18) * C.BONUS.pure + (r() < 0.6 ? C.BONUS.longPutt : 0) + (r() < 0.15 ? C.BONUS.ld : 0) + (r() < 0.15 ? C.BONUS.ctp : 0);
        cash += bon; log.bonus += bon; rounds++; prac = Math.max(-3, prac - 0.06);
        out = C.endRound(ev, sc);
      } while (out.next === 'round');
      if (out.next === 'playoff') { let k = 0; for (;;) { const rr = C.playoffHole(ev, pars[ev.po.holes[k++ % ev.po.holes.length]] + (r() < 0.5 ? 0 : 1)); if (rr.done) break; } }
      const res = C.result(ev), rec = C.record(c, ev, res);
      cash += rec.pay; if (res.won) log.wins++;
      while (step < STEPS.length && cash >= STEPS[step][1]) { cash -= STEPS[step][1]; gear += STEPS[step][2]; log.buys.push([STEPS[step][0], C.STOPS[i].event, rounds]); step++; }
      if (i === C.STOPS.length - 1) { log.atMasters = { cash, rounds, jacket: !!c.jacket }; }
      if ((res.advance != null ? res.advance : res.passed) || i === C.STOPS.length - 1 || tries >= 6) break;   // Beta 1 gate: a stage's last event must be won
    }
  }
  log.rounds = rounds; return log;
}
const ord = C.STOPS.map((s) => s.event);
console.log('prices: ' + STEPS.map((q) => q[0] + ' $' + q[1]).join(', '));
for (const [nm, sk] of SKILLS) {
  const runs = []; for (let k = 0; k < N; k++) runs.push(play(sk, nm + k));
  const med = (a) => { const s = a.slice().sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
  console.log('\n' + nm + ' (' + N + ' careers): rounds to the end ' + med(runs.map((l) => l.rounds)) + ', replays ' + med(runs.map((l) => l.replays)) + ', wins ' + med(runs.map((l) => l.wins)) + ', bonuses $' + med(runs.map((l) => l.bonus)) + ', cash after the Masters $' + med(runs.map((l) => l.atMasters.cash)) + ', jacket ' + Math.round(runs.filter((l) => l.atMasters.jacket).length / N * 100) + '%');
  for (const st of STEPS) {
    const at = runs.map((l) => l.buys.find((b) => b[0] === st[0])).filter(Boolean);
    if (!at.length) { console.log('  ' + st[0] + ': never'); continue; }
    const idx = at.map((b) => ord.indexOf(b[1])).sort((a, b) => a - b), rr = at.map((b) => b[2]);
    console.log('  ' + st[0] + ': ' + Math.round(at.length / N * 100) + '% buy it, median at ' + ord[idx[Math.floor(idx.length / 2)]] + ' (round ' + med(rr) + ')');
  }
}
