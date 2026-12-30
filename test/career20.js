// career round: the tour, money in dollars, the leaderboard, majors, the 2019 Masters, Quick Play, trophies, sponsor letters and the
// green jacket, in plain Node (test/stubdom14.js; nothing to install): node test/career20.js
const path = require('path'), ROOT = path.join(__dirname, '..');
const C = require(path.join(ROOT, 'career.js')), boot = require('./stubdom14');
let fails = 0;
const ok = (name, cond, info) => { if (!cond) fails++; console.log((cond ? 'ok   ' : 'FAIL ') + name + (info !== undefined ? '  ' + JSON.stringify(info) : '')); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const sum = (a) => a.reduce((x, y) => x + y, 0);
(async () => {
  /* ---------- 1. career.js ---------- */
  ok('16 stops in Taylor\'s order, Sned\'s Tour Championship first, the Masters last', C.STOPS.length === 16 && C.STOPS[0].event === 'Sned\u2019s Tour Championship' && C.STOPS[15].course === 'augusta' &&
    C.STOPS.map((s) => s.course).join() === 'little-course,franklin-bridge,legends-north,legends-south,grey-oaks-palm,santaluz,sage-valley,torrey-north,torrey-south,royal-melbourne-west,royal-melbourne-composite,sawgrass-stadium,old-course,pebble-beach,cypress-point,augusta');
  ok('majors are four rounds: U.S. Open at Torrey South, The Open at the Old Course, PGA at Pebble, the Masters', ['us-open', 'open', 'pga', 'masters'].every((id) => C.STOPS[C.stopIdx(id)].rounds === 4) && C.STOPS.filter((s) => s.rounds === 4).length === 4);
  const M = C.data.masters19;
  ok('2019 Masters: 87 players, every card adds up, Tiger 70-68-67-70', M.field.length === 87 && M.field[0][0] === 'Tiger Woods' && M.field[0].slice(4).map((r) => sum(r.split('').map(Number))).join() === '70,68,67,70');
  ok('local field (round 31): Blades Brown and Jackson Herrington, your rivals; the Hays names are out', C.pickField(0, 'x').slice(0, 2).map((p) => p.name).join() === 'Blades Brown,Jackson Herrington' && !C.pickField(4, 'x').some((p) => /Hays/.test(p.name)) && C.pickField(4, 'x').some((p) => p.name === 'Blades Brown'));
  { const F = C.pickField(8, 'x').map((p) => p.name); ok('a major\'s field has Scheffler, McIlroy, Fowler, Rose and Tiger', ['Scottie Scheffler', 'Rory McIlroy', 'Rickie Fowler', 'Justin Rose', 'Tiger Woods'].every((n) => F.includes(n)), F.length); }
  // the Masters plays the real cards: a par golfer shoots 288 and Tiger wins; Scheffler (an extra) stays behind Tiger
  { const ev = C.startEvent(C.MASTERS, 't1', 'normal'), par = M.par;
    for (let r = 0; r < 4; r++) { const o = C.endRound(ev, par.slice()); if (o.next !== 'round') break; }
    const res = C.result(ev), lead = res.board[0];
    ok('Masters with a par round each day: Tiger leads at -13, you are not the winner', lead.name === 'Tiger Woods' && lead.rel === -13 && !res.won && res.pos > 30, [lead.name, lead.rel, res.pos]);
    const sch = res.board.find((r) => r.name === 'Scottie Scheffler');
    ok('Scheffler (added) never beats Tiger\'s real 275', sch && (sch.mc || sch.rel > -13), sch && sch.rel); }
  { const ev = C.startEvent(C.MASTERS, 't2', 'normal'), par = M.par, low = par.map((p, i) => p - (i % 3 === 0 ? 1 : 0));   // 6 under a day
    for (let r = 0; r < 4; r++) { const o = C.endRound(ev, low.slice()); if (o.next !== 'round') break; }
    const res = C.result(ev); ok('Masters at -24: you win, the jacket and the game', res.won && res.money === 10000, res.pos);
    const c = C.newCareer(); c.open = C.MASTERS; const rec = C.record(c, ev, res); ok('recording it: jacket, beaten, a Masters trophy', rec.jacket && c.jacket && c.beaten && c.wins.masters === 1); }
  // the cut: a round-2 total over the line ends a 4-round event
  { const ev = C.startEvent(8, 'cut', 'normal'); ev.pars = M.par.slice(); C.endRound(ev, M.par.map((p) => p + 1)); const o = C.endRound(ev, M.par.map((p) => p + 1));
    ok('U.S. Open: +36 after two rounds misses the cut', o.next === 'cut' && ev.missed && C.result(ev).money === 0, o); }
  // payouts: a win pays the stop's check; replays pay half unless you beat your best
  { const c = C.newCareer(), ev = C.startEvent(0, 'w', 'normal'); ev.pars = [3, 3, 3, 3, 3, 3, 3, 3, 3]; C.endRound(ev, [2, 2, 2, 2, 2, 2, 2, 2, 2]);
    const res = C.result(ev); ok('Sned\'s at -9: a win pays $600 (round 27) and opens Franklin Bridge', res.won && res.money === 600 && res.passed, { pos: res.pos, money: res.money, rel: res.rel });
    const rec = C.record(c, ev, res); ok('first win: full pay, stop 2 open', rec.pay === 600 && c.open === 1 && rec.opened === 1);
    const ev2 = C.startEvent(0, 'w2', 'normal'); ev2.pars = ev.pars; C.endRound(ev2, [3, 3, 3, 3, 3, 3, 3, 3, 4]); const res2 = C.result(ev2), rec2 = C.record(c, ev2, res2);
    ok('a replay that doesn\'t beat your best pays half', rec2.half && rec2.pay === Math.round(res2.money / 2), [res2.pos, res2.money, rec2.pay]); }
  // the target: shooting it exactly opens the next stop, one over doesn't
  { const S = C.STOPS[1], pars = Array(18).fill(4); pars[0] = 5; pars[1] = 3;
    const t = (over) => { const e = C.startEvent(1, 'tg' + over, 'normal'); e.pars = pars; C.endRound(e, pars.map((p, i) => p + (i < over ? 1 : 0))); return C.result(e); };
    ok('Franklin Bridge: +8 passes, +9 doesn\'t', t(S.target).passed && !t(S.target + 1).passed); }
  // a playoff resolves
  { let ran = 0; for (let k = 0; k < 40 && !ran; k++) { const ev = C.startEvent(0, 'po' + k, 'normal'); ev.pars = Array(9).fill(3);
      const F = C.field(ev), best = Math.min(...F.map((p) => sum(p.cards[0]))); const mine = Array(9).fill(3); mine[0] += best - 27;
      const o = C.endRound(ev, mine); if (o.next !== 'playoff') continue; ran = 1; let r; let n = 0; do { r = C.playoffHole(ev, 3); n++; } while (!r.done && n < 30);
      const res = C.result(ev); ok('a tie for the lead goes to a playoff that ends with a winner', r.done && (res.pos === 1 || res.pos === 2), [o.with, n, res.pos]); }
    ok('(a playoff came up)', ran); }
  // sponsors: a top 3 at a local stop brings a pro shop letter; a dev top 5 a staff offer from the maker you carry most
  { const c = C.newCareer(); const o = C.offer(c, 0, { pos: 2, passed: true }, {}, 's'); ok('local top 3: the pro shop writes', o && o.tier === 0 && o.brand === 'home');
    C.accept(c, o); const o2 = C.offer(c, 5, { pos: 4, passed: true }, { ping: 4, titleist: 1 }, 's'); ok('dev top 5 with mostly PING: a PING staff offer', o2 && o2.tier === 2 && o2.brand === 'ping', o2);
    C.accept(c, o2); const p = C.sponsorPay(c, { pos: 1, won: true }, true), p2 = C.sponsorPay(c, { pos: 30 }, false);
    ok('round 31: staff pays $200 an event with PING irons in the bag, nothing without, and takes 30% off PING', p.pay === 200 && p2.pay === 0 && C.discount(c).ping === 0.3, [p, p2]); }

  /* ---------- 2. the game ---------- */
  const r = boot({ courses: true }); await wait(100); const T = r.T, w = r.w, d = w.document;
  const S0 = T.save();
  ok('boot: no errors, $100, money is dollars, a fresh career', !r.errs.length && S0.coins === 100 && S0.usd && S0.career && S0.career.open === 0, r.errs.slice(0, 2).map(String));
  { const r2 = boot({ store: JSON.stringify(Object.assign({}, S0, { usd: undefined, coins: 3000 })) }); await wait(50); ok('an old save: 3,000 coins become $1,000 once', r2.T.save().coins === 1000 && r2.T.save().usd); }
  T.renderTour();
  ok('round 34: the tour opens on its home screen, Sned\'s next up', /th-hero/.test(d.getElementById('tourHome').innerHTML) && /Sned/.test(d.getElementById('tourHome').innerHTML) && (d.getElementById('tourHome').innerHTML.match(/th-node/g) || []).length >= 16);
  T.TR.all = true; T.renderTour();   // round 34: the list is the Full schedule
  const stopsHTML = d.getElementById('tourList').innerHTML;
  ok('tour list: 16 stops with Sned\'s first', (stopsHTML.match(/tr-stop/g) || []).length >= 16 && /Sned/.test(stopsHTML), stopsHTML.length);
  T.TR.all = false; T.TR.open = 0; T.renderTour();
  ok('the stop page: the prize, the target, your name box and Tee off', /\$600/.test(d.getElementById('tourEvent').innerHTML) && /Tee off/.test(d.getElementById('tourEvent').innerHTML));
  T.save().career.name = 'Taylor'; T.save().seenHow = true;
  // play Sned's: start, then finish every hole at par
  T.startStop(0); await wait(400);
  const G = T.G;
  ok('a tour round starts on The Little Course as kind career', G.def && G.def.kind === 'career' && G.def.stop === 0 && G.round.holes.length === 9, G.def);
  T.startHole(0); G.strokes = 2; G.shot = null; T.finishHole(2, false);
  ok('a birdie paid $10 on the spot', T.save().coins === 110 && G.bonus.length === 1, [T.save().coins, G.bonus]);
  // review fixes: quit part-way and tee off again: the round picks up where it was, and a hole that paid before you quit pays nothing again
  { const S = T.save(); S.round.paidHole = 1; const keep = S.round.scores.slice();
    T.startStop(0); await wait(200);
    ok('a quit tour round resumes from the Tour, not from hole 1', T.G.scores.length === keep.length && T.G.scores.length === 1, T.G.scores);
    const c0 = S.coins; T.startHole(1); T.G.strokes = 2; T.G.shot = null; T.finishHole(2, false);
    ok('the hole that had paid before the quit pays no second bonus', S.coins === c0, [c0, S.coins]);
    T.G.scores.length = 1; S.round.scores = T.G.scores.slice(); S.round.paidHole = undefined; T.G.noPayHole = -1; }
  for (let k = 1; k < 9; k++) { T.startHole(k); G.strokes = 2; G.shot = null; T.finishHole(k < 7 ? 2 : 3, false); }   // -7: clear of any local field
  T.showCard();
  ok('the scorecard shows the leaderboard', !d.getElementById('cardBoard').hidden && /PLAYER/.test(d.getElementById('cardBoard').innerHTML));
  T.finishRound();
  const res = d.getElementById('scrResults');
  ok('results: the leaderboard, prize money, no errors', !res.hidden && /lb/.test(d.getElementById('resBoard').innerHTML) && /Wallet/.test(d.getElementById('resEarn').innerHTML) && !r.errs.length, [d.getElementById('resVerdict').textContent, r.errs.slice(0, 2).map(String)]);
  ok('-7 at Sned\'s beats the +4 target: Franklin Bridge opens', T.save().career.open === 1, d.getElementById('resVerdict').textContent);
  T.renderCourses();
  ok('Quick Play lists the two opened courses, with front and back nines for Franklin Bridge', /Franklin Bridge/.test(d.getElementById('courseList').innerHTML) && /Back 9/.test(d.getElementById('courseList').innerHTML) && !/Augusta/.test(d.getElementById('courseList').innerHTML));
  T.startRound(T.quickDef(T.E.COURSES.findIndex((c) => c.key === 'franklin-bridge'), 'back')); await wait(300);
  ok('a back nine: 9 holes numbered 10 to 18', G.round.holes.length === 9 && T.holeNo(0) === 10 && T.holeNo(8) === 18, [G.round.holes.length, T.holeNo(0)]);
  const before = T.save().coins; T.startHole(0); G.strokes = 2; G.shot = null; T.finishHole(G.round.holes[0].par - 1, false);
  ok('Quick Play pays nothing', T.save().coins === before);
  T.renderTrophies(); ok('trophy room: 16 shelves, one won', (d.getElementById('trophyRoom').innerHTML.match(/tr-tile/g) || []).length === 16 && /Won/.test(d.getElementById('trophyRoom').innerHTML));
  T.save().career.letter = { tier: 0, brand: 'home', stop: 0 }; const m0 = T.save().coins; T.showLetter(() => {});
  ok('round 31: a letter shows the deal in one sentence and an Accept button', /% off the whole pro shop, plus \$40 each event you play/.test(d.getElementById('letterBody').innerHTML) && /id="letYes">Accept/.test(d.getElementById('letterBody').innerHTML));
  T.save().career.jacket = true; T.showJacket(); ok('the jacket screen and the Champions Dinner menu', /Champions Dinner/.test(d.getElementById('jacketBody').innerHTML));
  ok('no errors', !r.errs.length, r.errs.slice(0, 3).map(String));
  console.log(fails ? fails + ' failed' : 'all passed');
  process.exit(fails ? 1 : 0);
})();
