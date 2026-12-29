// round 27 (Career & Economy): the ball ladder, the new pros, their lines, the rival and the money pace. Plain Node:
//   node test/career27.js
// The game's side (cutscene lines on screen, the shop's locked balls, the rival on the board and the results screen) is checked
// by the browser test test/rig27/game.js.
const path = require('path'), ROOT = path.join(__dirname, '..');
const C = require(path.join(ROOT, 'career.js')), B = require(path.join(ROOT, 'bag.js')), P = require(path.join(ROOT, 'pros.js'));
let fails = 0;
const ok = (name, cond, info) => { if (!cond) fails++; console.log((cond ? 'ok   ' : 'FAIL ') + name + (info !== undefined ? '  ' + JSON.stringify(info) : '')); };
const P18 = [4, 5, 4, 3, 4, 3, 4, 5, 4, 4, 4, 3, 5, 4, 5, 3, 4, 4];

// 1. the ball ladder
const L = B.BALLS;
ok('every ball has a shelf place (a tour stop index, in ladder order; round 31: it orders the shelf, it no longer locks it)', L.every((b, i) => b.opensAt >= 0 && b.opensAt < C.STOPS.length && (!i || b.opensAt >= L[i - 1].opensAt)));
ok('the pink U.S. Kids stays the Franklin Bridge prize', B.BALL['uskids-4'].prize === 'tn-junior-pga' && C.STOPS[C.stopIdx('tn-junior-pga')].prize === 'uskids-4' && C.STOPS[1].course === 'franklin-bridge');
ok('the green-jacket Pro V1x is the Masters prize', C.STOPS[C.stopIdx('masters')].prize === 'tl-prov1x' && B.BALL['tl-prov1x'].prize === 'masters');
ok('Noodle, Srixon Soft Feel, Chrome Soft, TP5 and Pro V1 open in that order as you climb', ['tm-noodle', 'srixon-softfeel', 'cw-chrome-tt', 'tm-tp5', 'tl-prov1'].map((id) => B.BALL[id].opensAt).every((v, i, a) => !i || v > a[i - 1]));
ok('those five each beat the one before at spin or distance', ['uskids-4', 'tm-noodle', 'srixon-softfeel', 'cw-chrome-tt', 'tm-tp5', 'tl-prov1', 'tl-prov1x'].map((id) => B.BALL[id].fx).every((f, i, a) => !i || f.carryMul > a[i - 1].carryMul || f.spinMul > a[i - 1].spinMul));
{ const s = { coins: 1000, eq: B.kidsEq(), career: C.newCareer() };
  ok('round 31: a new career: every ball for sale is open (only money stands in the way)', L.every((b) => B.ballOpen(s, b)));
  ok('a Noodle can be bought at once', B.buyBall(s, 'tm-noodle') === null && B.ballOf(s.eq).id === 'tm-noodle' && s.coins === 960);
  ok('the prizes are still not for sale', B.buyBall(s, 'uskids-4') === 'Win it on the tour' && B.buyBall(s, 'tl-prov1x') === 'Win it on the tour');
  ok('an old save with no career sees the same shop', B.ballOpen({ coins: 9 }, 'tm-noodle') && B.ballOpen({}, 'range')); }

// 2. the pros
const NEW = { fleetwood: 'aus-open', schauffele: 'pga', morikawa: 'cypress' };
ok('four new pros with their own looks', ['schauffele', 'morikawa', 'matsuyama', 'fleetwood'].every((k) => P.LOOKS[k] && P.LOOKS[k].col.shirt != null));
{ const keys = Object.keys(P.LOOKS).filter((k) => k !== 'george' && k !== 'wesley');
  const sig = keys.map((k) => { const o = P.LOOKS[k]; return [o.hat, o.col.shirt, o.col.pants, o.col.hat].join('/'); });
  ok('no two pros dress alike (hat, shirt, trousers, cap colour)', new Set(sig).size === sig.length, sig); }
ok('Aberg is not in the cast', !Object.keys(P.LOOKS).some((k) => /aberg/i.test(k + P.LOOKS[k].full)));
for (const [k, st] of Object.entries(NEW)) ok(P.LOOKS[k].full + ' meets you at ' + C.STOPS[C.stopIdx(st)].event + ' and nowhere else', P.cast(st, 'x', 'intro') === k && Object.entries(P.CAST).filter(([, v]) => v === k).length === 1);
ok('Matsuyama welcomes you to Augusta, after Tiger\u2019s first-tee scene', P.cast('masters', 'x', 'intro') === 'tiger' && P.cast('masters', 'x', 'welcome') === 'matsuyama' && /Welcome to Augusta/.test(P.line('matsuyama', 'welcome', 's')));
ok('Tiger says "Big dog." on the first tee at Augusta', P.line('tiger', 'intro', 'any') === 'Big dog.');
ok('Tiger has a line for the jacket', !!P.line('tiger', 'jacket', 's'));
ok('the biggest new names are saved for majors: Schauffele at the PGA, Matsuyama at the Masters', C.STOPS[C.stopIdx('pga')].level === 'major' && C.STOPS[C.stopIdx('masters')].level === 'masters');
ok('every cast pro has an intro and won / good / poor walk-off lines', Object.values(P.CAST).flat().every((k) => P.line(k, 'intro', 's') && ['won', 'good', 'poor'].every((h) => P.LINES[k][h] && P.LINES[k][h].length)));
ok('lines are short (one or two sentences, 70 characters at most)', Object.values(P.LINES).every((L) => Object.values(L).flat().every((t) => t.length <= 70 && (t.replace(/U\.S\./g, 'US').match(/[.!?](\s|$)/g) || []).length <= 2)), Object.values(P.LINES).map((L) => Object.values(L).flat()).flat().filter((t) => t.length > 70));
ok('the walk-off line follows how you did', P.line('rose', 'walkoff', 's', { won: true }) === P.LINES.rose.won[0] && P.line('rose', 'walkoff', 's', { pos: 25, passed: false }) === P.LINES.rose.poor[0] && P.line('rose', 'walkoff', 's', { pos: 6 }) === P.LINES.rose.good[0]);
for (const [st, name] of [['aus-open', 'Tommy Fleetwood'], ['pga', 'Xander Schauffele'], ['cypress', 'Collin Morikawa'], ['masters', 'Hideki Matsuyama']]) {
  const all = [1, 2, 3, 4, 5].every((k) => { const ev = C.startEvent(C.stopIdx(st), 'seed' + k, 'normal'); ev.pars = P18; return C.board(ev, [], 0, 0).some((r) => r.name === name); });
  ok(name + ' is always in the field at his stop', all);
}

// 3. the rival
ok('the rival is Rickie Fowler', C.RIVAL === 'Rickie Fowler' && P.RIVAL_NAME === C.RIVAL && P.LOOKS[P.RIVAL_KEY].full === C.RIVAL);
{ const pro = C.STOPS.map((s, i) => i).filter((i) => C.STOPS[i].level !== 'local' && C.STOPS[i].level !== 'dev');   // Beta 1 gate: no stars on the Korn Ferry Tour
  const inAll = pro.every((i) => [1, 2, 3].every((k) => { const ev = C.startEvent(i, 'r' + k, 'normal'); ev.pars = P18; return C.board(ev, [], 0, 0).some((r) => r.name === C.RIVAL); }));
  ok('he plays every PGA Tour stop and the Masters too (Beta 1 gate: not the Korn Ferry stops)', inAll);
  const noStars = [4, 5, 6].every((i) => [1, 2, 3].every((k) => { const ev = C.startEvent(i, 'r' + k, 'normal'); ev.pars = P18; return !C.board(ev, [], 0, 0).some((r) => C.MUST.indexOf(r.name) >= 0); }));
  ok('Beta 1 gate: no Tiger, Scheffler, Rickie or other stars on the Korn Ferry Tour', noStars); }
{ const c = C.newCareer(); c.open = 4;
  const play = (i, tot, seed) => { const ev = C.startEvent(i, seed, 'normal'); ev.pars = P18; const sc = P18.slice(); let left = tot; for (let h = 0; left !== 0; h = (h + 1) % 18) { if (left > 0) { sc[h]++; left--; } else if (sc[h] > 2) { sc[h]--; left++; } } let o; do { o = C.endRound(ev, sc); } while (o.next === 'round'); if (o.next === 'playoff') { for (;;) { const r = C.playoffHole(ev, 2); if (r.done) break; } } const res = C.result(ev); return { res, rec: C.record(c, ev, res) }; };
  const FA = C.stopIdx('farmers'), ME = C.stopIdx('melbourne');   // round 31: Rickie is the rival on the tour stops
  const a = play(FA, -12, 'g1');
  ok('first meeting at Grey Oaks: the score starts and he has a line', a.rec.rival && a.rec.rival.first && a.rec.rival.met === 1 && !!P.rivalLine(a.rec.rival, 'farmers', 'g1') && a.rec.rival.name === C.RIVAL, a.rec.rival);
  ok('you shot -12 and beat him: he noticed', a.rec.rival.beat && c.rival.wins === 1 && c.rivals[C.RIVAL].wins === 1 && /First time we play together/.test(P.rivalLine(a.rec.rival, 'farmers', 'g1')));
  const b = play(ME, 12, 's1');
  ok('a bad week: he beat you and says so', b.rec.rival.lost && c.rival.losses === 1 && P.RIVAL.lost.indexOf(P.rivalLine(b.rec.rival, 'santaluz', 's1')) >= 0);
  const d = play(ME, -14, 's2');
  ok('beat him again: a new line that knows it\u2019s twice', d.rec.rival.beat && c.rival.wins === 2 && P.rivalLine(d.rec.rival, 'santaluz', 's2') === P.RIVAL.beat[1]);
  ok('his Sawgrass intro knows you lead the head-to-head', P.line('fowler', 'intro', 'x', null, c.rival) === P.LINES.fowler.introAhead[0]);
  { const ev = C.startEvent(ME, 'po', 'normal'); ev.pars = P18; ev.you = [P18]; ev.r = 0; ev.phase = 'done'; ev.po = { holes: [17, 0], k: 1, left: [C.RIVAL], out: [], log: [{ hole: 18, you: 5, others: { [C.RIVAL]: 4 } }], won: false, winner: C.RIVAL };
    const res = C.result(ev), rm = C.rivalMeet(C.fix({ rival: { met: 3, wins: 2, losses: 0 } }), ev, res);
    ok('review fix: losing a playoff to him counts as a loss', rm && rm.lost && !rm.beat, rm); }
  { const r = P.rivalLine({ bothCut: true, met: 4, wins: 1, losses: 1 }, 'us-open', 'x'); ok('both of you missed the cut: a line that says so', r === P.RIVAL.bothCut[0]); }
  ok('his Sawgrass walk-off agrees with the head-to-head (beat him: his "you got me" line)', P.line('fowler', 'walkoff', 's', { pos: 40, passed: false }, { beat: true }) === P.LINES.fowler.won[0]);
  const l = C.newCareer(), ev = C.startEvent(0, 'l', 'normal'); ev.pars = Array(9).fill(3); let o; do { o = C.endRound(ev, Array(9).fill(3)); } while (o.next === 'round');
  const lr = C.record(l, ev, C.result(ev)).rival;
  ok('round 31: at the local events the rival is one of the juniors, and Rickie’s record is untouched', lr && C.JR_RIVALS.indexOf(lr.name) >= 0 && l.rivals[lr.name].met === 1 && !l.rival, lr); }

// round 31 (Taylor: "Don't want to stay stuck on one rival the whole time"): a rival for each stage, rising in skill, and a takeover
{ const at = (id) => C.rivalsAt(C.STOPS[C.stopIdx(id)], C.newCareer());
  ok('round 31 / Beta 1 gate: the juniors at the local stops, Ross Steelman on the Korn Ferry Tour, Rickie on tour, Scheffler at the majors, Tiger at Augusta',
    at('sned').join() === 'Blades Brown,Jackson Herrington' && at('grey-oaks').join() === C.KFT_RIVAL && at('sage-valley').join() === C.KFT_RIVAL && at('players').join() === C.RIVAL && at('us-open').join() === 'Scottie Scheffler' && at('masters').join() === 'Tiger Woods');
  const inDev = ['grey-oaks', 'santaluz', 'sage-valley'].every((id) => { const ev = C.startEvent(C.stopIdx(id), 'b', 'normal'); ev.pars = P18; const bd = C.board(ev, [], 0, 0); return bd.some((r) => r.name === C.KFT_RIVAL && r.rival) && bd.some((r) => r.name === 'George Bryan' && !r.rival) && bd.some((r) => r.name === 'Wesley Bryan' && !r.rival); });
  ok('Beta 1 gate: the Korn Ferry rival plays every Korn Ferry stop, tagged RIVAL; both Bryans still play there', inDev);
  // the takeover: a player who finishes just ahead of you three events running becomes the rival for the rest of the stage
  const c = C.fix({ open: 12 }), FA = C.stopIdx('farmers'); let who = null, took = null;
  for (let k = 0; k < 3; k++) {
    const ev = C.startEvent(FA, 'tk', 'normal'); ev.pars = P18; ev.you = [P18.slice()]; ev.r = 0; ev.phase = 'done';
    const res = C.result(ev), me = res.board.find((r) => r.you);
    if (!who) who = (res.board.filter((r) => !r.you && !r.mc && r.rel < me.rel && r.rel >= me.rel - 2 && r.name !== C.RIVAL)[0] || {}).name;
    const rm = C.rivalMeet(c, ev, res); if (rm && rm.took) took = rm;
  }
  ok('round 31: three events in a row just behind the same player: he takes over as your rival', who && took && took.name === who && c.rv.name === who && C.isRival(C.STOPS[FA], who, c) && !C.isRival(C.STOPS[FA], C.RIVAL, c), [who, took, c.rv]);
  ok('round 31: the takeover lasts only to the end of the stage', C.rivalsAt(C.STOPS[C.stopIdx('us-open')], c).join() === 'Scottie Scheffler');
  ok('review fix: the three events that made him your rival count in the head-to-head', c.rivals[who].losses >= 3 && c.rivals[who].met >= 3 && took.losses >= 3, c.rivals[who]);
  ok('round 31: his takeover line', /you and me now|we’re rivals/.test(P.rivalLine(took, 'farmers', 'x')));
  // older saves: Rickie's record and the juniors' move into career.rivals
  const o = C.fix({ rival: { met: 4, wins: 3, losses: 1 }, jr: { 'Blades Brown': { met: 2, wins: 1, losses: 1 } } });
  ok('round 31: an older save keeps every head-to-head', o.rivals[C.RIVAL].wins === 3 && o.rivals['Blades Brown'].met === 2 && o.rival.met === 4);
  C.fix(C.newCareer());   // clear the module's takeover for the tests below
}
// round 31 (Taylor: "Is that too complicated or no?"): a deal is one line, with one signature item that pays a check
{ const sp = { tier: 3, brand: 'titleist' };
  ok('round 31: a deal reads in one sentence', C.dealLine(sp) === '35% off Titleist gear, plus $350 each event you play their ball.', C.dealLine(sp));
  const c = { sponsor: Object.assign({ events: 0, earned: 0 }, sp) };
  const yes = C.sponsorPay(c, { pos: 5 }, true), no = C.sponsorPay(c, { pos: 5 }, false);
  ok('round 31: with their ball in the bag it pays the check; without it, one line says why', yes.pay === 350 && yes.lines[0][0] === 'Titleist bonus' && no.pay === 0 && /No Titleist bonus this week: their ball wasn’t in your bag/.test(no.lines[0][0]), [yes, no]);
  ok('round 31: PING has no ball, so its tour deal is its putter', C.dealItem({ tier: 3, brand: 'ping' }) === 'putter' && C.dealItem({ tier: 1, brand: 'ping' }) === 'driver' && C.dealItem({ tier: 2, brand: 'callaway' }) === 'irons');
}

// 4. the money pace: the purses climb, and an average bot affords the full adult bag around Grey Oaks
ok('from Sned\u2019s to the Australian Open each stop pays its winner more than the stop before (the U.S. Open aside)', C.STOPS.slice(0, C.stopIdx('aus-open') + 1).filter((s) => s.level !== 'major').every((s, i, a) => !i || s.win > a[i - 1].win), C.STOPS.map((s) => s.win));
{ const out = require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'tools/pacebot.js'), '120']).toString();
  // round 31: the steps. The bots buy an Easy driver, a full Easy bag, then the Easy-to-hit (step 2) bag, which plays the part the
  // old full adult bag did, and it still comes around Grey Oaks
  const at = (sk) => { const m = out.split('\n' + sk + ' ')[1].match(/easy-to-hit bag: \d+% buy it, median at ([^(]+) \(/); return m && m[1].trim(); };
  const near = ['Mason Rudolph Championship', 'Grey Oaks Classic', 'Santaluz Championship', 'Sage Valley Championship'];
  ok('pace bots: the average player buys the Easy-to-hit bag around Grey Oaks', near.indexOf(at('average')) >= 0, at('average'));
  ok('pace bots: the casual player a little later', near.concat(['Farmers Insurance Open']).indexOf(at('casual')) >= 0, at('casual'));
  ok('pace bots: tour gear still waits for the big events', /tour gear: \d+% buy it, median at (U\.S\. Open|Royal Melbourne|Australian Open|THE PLAYERS|The Open|PGA)/.test(out.split('\naverage ')[1])); }

console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0);
