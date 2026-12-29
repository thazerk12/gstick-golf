// Beta 1 gate (Taylor, Dec 29): three stages. Targets open courses inside a stage; a stage's last event (the Mason Rudolph,
// Sage Valley) must be won to reach the next stage; old saves already past a stage final keep their progress. Plain Node.
'use strict';
const path = require('path'), C = require(path.join(__dirname, '..', 'career.js'));
let bad = 0; const ok = (n, v, x) => { if (!v) bad++; console.log((v ? 'ok   ' : 'FAIL ') + n + (v || x === undefined ? '' : '  ' + JSON.stringify(x))); };
const P18 = [4, 5, 4, 3, 4, 3, 4, 5, 4, 4, 4, 3, 5, 4, 5, 3, 4, 4];
const idx = (id) => C.stopIdx(id);
ok('stageOf names the three stages', C.stageOf(0).name === 'Amateur' && C.stageOf(3).final === 3 && C.stageOf(4).name === 'Korn Ferry Tour' && C.stageOf(6).final === 6 && C.stageOf(7).name === 'PGA Tour' && C.stageOf(15).name === 'PGA Tour', [C.stageOf(0), C.stageOf(4), C.stageOf(7)]);
const fresh = C.newCareer();
ok('stageLock: the Korn Ferry Tour waits on the Mason Rudolph', C.stageLock(4, fresh) === 'Win the Mason Rudolph to reach the Korn Ferry Tour' && C.stageLock(2, fresh) === null);
ok('stageLock: the PGA Tour waits on Sage Valley once the Mason Rudolph is won', C.stageLock(7, Object.assign(C.newCareer(), { open: 6, wins: { 'mason-rudolph': 1 } })) === 'Win at Sage Valley to earn your PGA Tour card');
ok('old saves past a stage final keep their progress', C.stageLock(9, Object.assign(C.newCareer(), { open: 9 })) === null && C.stageLock(15, Object.assign(C.newCareer(), { open: 15 })) === null);
// play one round at stop i with a total `tot` over par: returns { res, rec }
function play(c, i, tot, seed) {
  const ev = C.startEvent(i, seed, 'normal'); ev.pars = P18; const sc = P18.slice(); let left = tot;
  for (let h = 0; left !== 0; h = (h + 1) % 18) { if (left > 0) { sc[h]++; left--; } else if (sc[h] > 2) { sc[h]--; left++; } }
  let o; do { o = C.endRound(ev, sc); } while (o.next === 'round');
  while (o.next === 'playoff' || ev.phase === 'playoff') { const r = C.playoffHole(ev, 2); if (r.done) break; }
  const res = C.result(ev); return { res, rec: C.record(c, ev, res) };
}
{ const c = Object.assign(C.newCareer(), { open: idx('mason-rudolph') });
  let a = null; for (let k = 0; k < 40; k++) { const cc = JSON.parse(JSON.stringify(c)), t = play(cc, idx('mason-rudolph'), 7, 'g1-' + k); if (t.res.passed && !t.res.won) { a = play(c, idx('mason-rudolph'), 7, 'g1-' + k); break; } }   // matches the +7 target, not the winner
  ok('the Mason Rudolph: beating the target without winning opens nothing', a.res.passed && !a.res.won && a.rec.opened == null && c.open === 3 && a.rec.lock === 'Win the Mason Rudolph to reach the Korn Ferry Tour', [a.res.passed, a.res.pos, a.rec]);
  const b = play(c, idx('mason-rudolph'), -12, 'g2');
  ok('the Mason Rudolph: a win opens Grey Oaks', b.res.won && b.rec.opened === 4 && c.open === 4 && C.stageLock(4, c) === null, [b.res.pos, b.rec.opened]);
  const d = play(c, idx('grey-oaks'), 5, 'g3');
  ok('inside a stage the target still opens the next stop', d.res.passed && d.rec.opened === 5, [d.res, d.rec.opened]);
  c.open = 6; let e = null; for (let k = 0; k < 40; k++) { const cc = JSON.parse(JSON.stringify(c)), t = play(cc, idx('sage-valley'), 5, 'g4-' + k); if (t.res.passed && !t.res.won) { e = play(c, idx('sage-valley'), 5, 'g4-' + k); break; } }
  ok('Sage Valley: target without the win keeps the Farmers shut', e.res.passed && !e.res.won && c.open === 6 && C.stageLock(7, c) === 'Win at Sage Valley to earn your PGA Tour card');
  const f = play(c, idx('sage-valley'), -14, 'g5');
  ok('Sage Valley: a win earns the card and opens the Farmers', f.res.won && c.open === 7 && C.stageLock(7, c) === null); }
{ const c = Object.assign(C.newCareer(), { open: idx('farmers') });
  const a = play(c, idx('farmers'), 5, 'g6');
  ok('the PGA Tour stage runs on targets (the Farmers opens the U.S. Open on the target)', a.res.passed && a.rec.opened === idx('us-open')); }
console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
