// Round 32, the simulated tour ("Feels like real golf", "Progress you earn"). Thousands of careers by players of four skills
// play the whole Road to the Stick Piece on the build's own career code (career.js, bag.js; Node, no browser): replaying a stop
// until they pass, earning purses and shot bonuses, buying gear when they can (as tools/pacebot.js). It checks:
//   - winning scores and cut lines at each stop against the real events (a golfer knows a U.S. Open is won near par and a
//     regular tour stop at -15 to -20); playoffs that happen far more or less than on tour
//   - where careers stall (a stop that takes many replays: a wall, not a light grind) and where they race (stops passed first try
//     by casual players everywhere: no challenge)
//   - the pace of money and gear: when each player can afford an adult bag and tour gear; money that piles up with nothing to
//     buy; prices nobody reaches
//   - how many finish the tour and win the jacket
//   node test/qa/simtour.js [--site DIR] [--out DIR] [--quick] [--careers N]
'use strict';
const path = require('path');
const Q = require('./qalib.js');
const o = Q.args('qa-simtour'), rep = new Q.QAReport('qa-simtour', o);
const req = (f) => { const p = path.join(o.site, f); delete require.cache[require.resolve(p)]; return require(p); };
const C = req('career.js'), B = req('bag.js');
const N = +(o.xi('--careers')) || (o.quick ? 200 : 1000);
const P18 = [4, 5, 4, 3, 4, 3, 4, 5, 4, 4, 4, 3, 5, 4, 5, 3, 4, 4], P9 = Array(9).fill(3);
// real winning scores (to par, 72 holes unless one round) and cut lines, by the level of the stop; from recent PGA Tour seasons
const REAL = {
  'us-open': { win: [-10, 0], cut: [2, 8] }, open: { win: [-17, -7], cut: [-1, 4] }, pga: { win: [-18, -8], cut: [-2, 4] }, masters: { win: [-20, -8], cut: [1, 6] },
  tour: { win: [-24, -10] }, dev: { win: [-14, -4] }, local: { win: [-10, 2] },
};
// gear prices, as pacebot (cheapest adult club per slot; dearest = tour). Guarded: the shop's catalogue can change shape.
let STEPS = [];
try {
  const H = B.HEADS.filter((h) => !h.hidden && !h.prev && h.maker !== 'uskids' && h.maker !== 'house');
  const price = (k) => H.filter((h) => (k === 'IR' ? h.kind === 'iron' && h.slots.length > 1 : h.slots[0] === k && !(h.kind === 'iron' && h.slots.length > 1))).map((h) => B.coinsFor(h.usd) * (k === 'IR' ? 6 : 1)).sort((a, b) => a - b);
  const P = {}; for (const k of ['DR', '3W', '4H', 'IR', 'GW', 'SW', 'PT']) P[k] = price(k);
  if (Object.values(P).every((v) => v.length)) STEPS = [['adult driver', P.DR[0], 0.8], ['full adult bag', P['3W'][0] + P['4H'][0] + P.IR[0] + P.GW[0] + P.SW[0] + P.PT[0], 1.5], ['tour gear', Object.values(P).reduce((a, v) => a + v[v.length - 1], 0), 0.7]];
} catch (e) { rep.add('earn', 'note', 'sim-gear-unread', 'the gear prices could not be read from bag.js (' + e.message + '); gear pace skipped'); }
const SKILLS = [['casual', 2.5], ['average', 0.5], ['good', -2.5], ['great', -5]];

function play(skill, seed) {
  const r = C.rng('qa' + seed); const g = () => { let u = 0; while (!u) u = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r()); };
  const c = C.newCareer(); let cash = 100, rounds = 0, step = 0, gear = 0, prac = 0;
  const log = { buys: [], rounds: 0, wins: 0, tries: [], cash: [], jacket: false, boards: [] };
  for (let i = 0; i < C.STOPS.length; i++) {
    const St = C.STOPS[i], pars = St.course === 'little-course' ? P9 : P18, H = pars.length;
    let tries = 0;
    for (;;) {
      tries++;
      const ev = C.startEvent(i, 'q' + seed + '-' + i + '-' + tries, 'normal'); ev.pars = pars;
      let out;
      do {
        const tgt = St.target != null ? St.target : 3, off = (skill + prac - gear) * H / 18 + g() * 3.2 * Math.sqrt(H / 18), tot = Math.round(tgt + off);
        const sc = pars.slice(); let left = tot; while (left > 0) { sc[Math.floor(r() * H)]++; left--; } while (left < 0) { const k = Math.floor(r() * H); if (sc[k] > 2) { sc[k]--; left++; } }
        const birdies = Math.max(0, Math.round((2.5 - off * 0.5 + g()) * H / 18));
        cash += birdies * C.BONUS.birdie + Math.round(8 * H / 18) * C.BONUS.pure + (r() < 0.6 ? C.BONUS.longPutt : 0);
        rounds++; prac = Math.max(-3, prac - 0.06); out = C.endRound(ev, sc);
      } while (out.next === 'round');
      let po = false;
      if (out.next === 'playoff') { po = true; let k = 0; for (;;) { const rr = C.playoffHole(ev, pars[ev.po.holes[k++ % ev.po.holes.length]] + (r() < 0.5 ? 0 : 1)); if (rr.done) break; } }
      const res = C.result(ev), rec = C.record(c, ev, res);
      const win = res.board && res.board.length ? res.board[0] : null;
      log.boards.push({ i, winRel: win ? win.rel : null, youWon: !!res.won, cut: out.line != null ? out.line : null, po, passed: !!res.passed, rounds: St.rounds });
      cash += rec.pay || 0; if (res.won) log.wins++;
      while (step < STEPS.length && cash >= STEPS[step][1]) { cash -= STEPS[step][1]; gear += STEPS[step][2]; log.buys.push([STEPS[step][0], i, rounds]); step++; }
      if ((res.advance != null ? res.advance : res.passed) || i === C.STOPS.length - 1 || tries >= 8) break;   // Beta 1 gate: a stage's last event must be won
    }
    log.tries.push(tries); log.cash.push(cash);
  }
  log.rounds = rounds; log.jacket = !!c.jacket; return log;
}

const med = (a) => Q.q(a, 0.5), pct = (a, f) => Math.round(a.filter(f).length / Math.max(1, a.length) * 100);
const runs = {};
for (const [nm, sk] of SKILLS) { runs[nm] = []; for (let k = 0; k < N; k++) runs[nm].push(play(sk, nm + k)); }
const table = [];
// 1. winning scores and playoffs per stop (from every skill's boards: the field is the same code)
for (let i = 0; i < C.STOPS.length; i++) {
  const St = C.STOPS[i], bs = Object.values(runs).flat().flatMap((l) => l.boards.filter((b) => b.i === i));
  const wins = bs.filter((b) => !b.youWon && b.winRel != null).map((b) => b.winRel), ref = REAL[St.id] || REAL[St.level];
  const row = { stop: St.event, level: St.level, rounds: St.rounds, fieldWinMedian: wins.length ? med(wins) : null, fieldWinRange: wins.length ? [Q.q(wins, 0.1), Q.q(wins, 0.9)] : null, playoffs: pct(bs, (b) => b.po) };
  for (const [nm] of SKILLS) { const L = runs[nm]; row[nm + 'Tries'] = med(L.map((l) => l.tries[i])); row[nm + 'FirstTry'] = pct(L, (l) => l.tries[i] === 1); }
  table.push(row);
  const where = St.event;
  if (ref && ref.win && row.fieldWinMedian != null) {
    const w = row.fieldWinMedian * (St.rounds === 4 || St.rounds === 1 ? 1 : 1), lo = ref.win[0], hi = ref.win[1];
    const real = St.rounds === 1 && (St.level === 'tour' || St.level === 'dev') ? [Math.round(lo / 4), Math.round(hi / 4)] : [lo, hi];   // one-round tour stops: a quarter of a 72-hole total
    if (w < real[0] - 3 || w > real[1] + 3) rep.add('golf', 'polish', 'sim-winning-score', 'the field usually wins at ' + (w > 0 ? '+' : '') + w + '; the real ' + (St.level === 'local' ? 'event' : St.event) + ' is won between ' + real[0] + ' and ' + real[1] + (St.rounds === 1 ? ' over one round' : ''), { where, numbers: row });
  }
  if (row.playoffs > 20) rep.add('golf', 'polish', 'sim-playoffs', row.playoffs + '% of events here end in a playoff (on tour it is about 1 in 6)', { where });
  if (row.averageTries >= 3) rep.add('earn', 'fix', 'sim-wall', 'an average player needs ' + row.averageTries + ' tries to pass this stop (casual ' + row.casualTries + '): a wall, not a light grind', { where, numbers: row });
  if (i > 3 && i < C.STOPS.length - 1 && row.casualFirstTry > 85) rep.add('earn', 'polish', 'sim-too-easy', row.casualFirstTry + '% of casual players pass this stop first time: no challenge this far up the tour', { where, numbers: row });
}
// 2. careers: rounds to the end, jackets, money and gear pace
const sum = {};
for (const [nm] of SKILLS) {
  const L = runs[nm], s = sum[nm] = { careers: L.length, roundsToEnd: med(L.map((l) => l.rounds)), wins: med(L.map((l) => l.wins)), jacket: pct(L, (l) => l.jacket), cashAtEnd: med(L.map((l) => l.cash[l.cash.length - 1])) };
  for (const st of STEPS) { const at = L.map((l) => l.buys.find((b) => b[0] === st[0])).filter(Boolean); s[st[0]] = at.length ? { share: Math.round(at.length / L.length * 100), atStop: C.STOPS[med(at.map((b) => b[1]))].event, round: med(at.map((b) => b[2])) } : null; }
}
rep.metric('stops', table); rep.metric('careers', sum); rep.metric('prices', STEPS.map((s) => [s[0], s[1]]));
if (sum.great && sum.great.jacket < 50) rep.add('earn', 'polish', 'sim-jacket-hard', 'only ' + sum.great.jacket + '% of great players win the green jacket');
if (sum.casual && sum.casual.jacket > 25) rep.add('earn', 'polish', 'sim-jacket-easy', sum.casual.jacket + '% of casual players win the green jacket');
if (sum.casual && sum.casual.roundsToEnd > 70) rep.add('earn', 'fix', 'sim-long-grind', 'a casual player needs ' + sum.casual.roundsToEnd + ' rounds to finish the tour');
for (const [nm, s] of Object.entries(sum)) if (s.cashAtEnd > (STEPS.length ? STEPS[STEPS.length - 1][1] * 3 : 1e9)) rep.add('earn', 'polish', 'sim-nothing-to-buy', nm + ' players end the tour with $' + s.cashAtEnd + ', three times the price of a full tour bag: money stops meaning anything', { numbers: s });
if (STEPS.length && sum.casual && sum.casual['tour gear'] && sum.casual['tour gear'].share === 100 && C.STOPS.findIndex((x) => x.event === sum.casual['tour gear'].atStop) < 8) rep.add('earn', 'polish', 'sim-gear-too-fast', 'even casual players can buy tour gear by ' + sum.casual['tour gear'].atStop);
rep.add('earn', 'note', 'sim-summary', Object.entries(sum).map(([nm, s]) => nm + ': ' + s.roundsToEnd + ' rounds to the end, ' + s.wins + ' wins, jacket ' + s.jacket + '%, $' + s.cashAtEnd + ' at the end' + (s['full adult bag'] ? ', adult bag at ' + s['full adult bag'].atStop : '') + (s['tour gear'] ? ', tour gear at ' + s['tour gear'].atStop : '')).join('; '));
rep.write();
