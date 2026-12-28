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
ok('every ball opens at a tour stop that exists, in ladder order', L.every((b, i) => b.opensAt >= 0 && b.opensAt < C.STOPS.length && (!i || b.opensAt >= L[i - 1].opensAt)));
ok('the pink U.S. Kids stays the Franklin Bridge prize', B.BALL['uskids-4'].prize === 'tn-junior-pga' && C.STOPS[C.stopIdx('tn-junior-pga')].prize === 'uskids-4' && C.STOPS[1].course === 'franklin-bridge');
ok('the green-jacket Pro V1x is the Masters prize', C.STOPS[C.stopIdx('masters')].prize === 'tl-prov1x' && B.BALL['tl-prov1x'].prize === 'masters');
ok('Noodle, Srixon Soft Feel, Chrome Soft, TP5 and Pro V1 open in that order as you climb', ['tm-noodle', 'srixon-softfeel', 'cw-chrome-tt', 'tm-tp5', 'tl-prov1'].map((id) => B.BALL[id].opensAt).every((v, i, a) => !i || v > a[i - 1]));
ok('those five each beat the one before at spin or distance', ['uskids-4', 'tm-noodle', 'srixon-softfeel', 'cw-chrome-tt', 'tm-tp5', 'tl-prov1', 'tl-prov1x'].map((id) => B.BALL[id].fx).every((f, i, a) => !i || f.carryMul > a[i - 1].carryMul || f.spinMul > a[i - 1].spinMul));
{ const s = { coins: 1000, eq: B.kidsEq(), career: C.newCareer() };
  ok('a new career: only the Range Ball is open in the shop', L.every((b) => B.ballOpen(s, b) === (b.opensAt === 0)));
  ok('a Noodle opens once Legends North is open', B.buyBall(s, 'tm-noodle') === 'Not open yet' && ((s.career.open = 2), B.buyBall(s, 'tm-noodle') === null) && B.ballOf(s.eq).id === 'tm-noodle' && s.coins === 980);
  s.career.open = 0; ok('a ball you own stays yours and in play when the ladder says it isn\'t open', B.useBall(s.eq, 'tm-noodle') === null);
  ok('an old save with no career opens only the Range Ball', !B.ballOpen({ coins: 9 }, 'tm-noodle') && B.ballOpen({}, 'range')); }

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
{ const pro = C.STOPS.map((s, i) => i).filter((i) => C.STOPS[i].level !== 'local');
  const inAll = pro.every((i) => [1, 2, 3].every((k) => { const ev = C.startEvent(i, 'r' + k, 'normal'); ev.pars = P18; return C.board(ev, [], 0, 0).some((r) => r.name === C.RIVAL); }));
  ok('he plays every pro stop, the development stops and the Masters too', inAll); }
{ const c = C.newCareer(); c.open = 4;
  const play = (i, tot, seed) => { const ev = C.startEvent(i, seed, 'normal'); ev.pars = P18; const sc = P18.slice(); let left = tot; for (let h = 0; left !== 0; h = (h + 1) % 18) { if (left > 0) { sc[h]++; left--; } else if (sc[h] > 2) { sc[h]--; left++; } } let o; do { o = C.endRound(ev, sc); } while (o.next === 'round'); if (o.next === 'playoff') { for (;;) { const r = C.playoffHole(ev, 2); if (r.done) break; } } const res = C.result(ev); return { res, rec: C.record(c, ev, res) }; };
  const a = play(4, -12, 'g1');
  ok('first meeting at Grey Oaks: the score starts and he has a line', a.rec.rival && a.rec.rival.first && a.rec.rival.met === 1 && !!P.rivalLine(a.rec.rival, 'grey-oaks', 'g1'), a.rec.rival);
  ok('you shot -12 and beat him: he noticed', a.rec.rival.beat && c.rival.wins === 1 && /first pro event/.test(P.rivalLine(a.rec.rival, 'grey-oaks', 'g1')));
  const b = play(5, 12, 's1');
  ok('a bad week: he beat you and says so', b.rec.rival.lost && c.rival.losses === 1 && P.RIVAL.lost.indexOf(P.rivalLine(b.rec.rival, 'santaluz', 's1')) >= 0);
  const d = play(5, -14, 's2');
  ok('beat him again: a new line that knows it\u2019s twice', d.rec.rival.beat && c.rival.wins === 2 && P.rivalLine(d.rec.rival, 'santaluz', 's2') === P.RIVAL.beat[1]);
  ok('his Sawgrass intro knows you lead the head-to-head', P.line('fowler', 'intro', 'x', null, c.rival) === P.LINES.fowler.introAhead[0]);
  { const ev = C.startEvent(5, 'po', 'normal'); ev.pars = P18; ev.you = [P18]; ev.r = 0; ev.phase = 'done'; ev.po = { holes: [17, 0], k: 1, left: [C.RIVAL], out: [], log: [{ hole: 18, you: 5, others: { [C.RIVAL]: 4 } }], won: false, winner: C.RIVAL };
    const res = C.result(ev), rm = C.rivalMeet({ rival: { met: 3, wins: 2, losses: 0 } }, ev, res);
    ok('review fix: losing a playoff to him counts as a loss', rm && rm.lost && !rm.beat, rm); }
  { const r = P.rivalLine({ bothCut: true, met: 4, wins: 1, losses: 1 }, 'us-open', 'x'); ok('both of you missed the cut: a line that says so', r === P.RIVAL.bothCut[0]); }
  ok('his Sawgrass walk-off agrees with the head-to-head (beat him: his "you got me" line)', P.line('fowler', 'walkoff', 's', { pos: 40, passed: false }, { beat: true }) === P.LINES.fowler.won[0]);
  const l = C.newCareer(), ev = C.startEvent(0, 'l', 'normal'); ev.pars = Array(9).fill(3); let o; do { o = C.endRound(ev, Array(9).fill(3)); } while (o.next === 'round');
  ok('no rival at the local events', C.record(l, ev, C.result(ev)).rival === null && !l.rival); }

// 4. the money pace: the purses climb, and an average bot affords the full adult bag around Grey Oaks
ok('from Sned\u2019s to the Australian Open each stop pays its winner more than the stop before (the U.S. Open aside)', C.STOPS.slice(0, C.stopIdx('aus-open') + 1).filter((s) => s.level !== 'major').every((s, i, a) => !i || s.win > a[i - 1].win), C.STOPS.map((s) => s.win));
{ const out = require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'tools/pacebot.js'), '120']).toString();
  const at = (sk) => { const m = out.split('\n' + sk + ' ')[1].match(/full adult bag: \d+% buy it, median at ([^(]+) \(/); return m && m[1].trim(); };
  const near = ['Mason Rudolph Championship', 'Grey Oaks Invitational', 'Santaluz Classic'];
  ok('pace bots: the average player buys the full adult bag around Grey Oaks', near.indexOf(at('average')) >= 0, at('average'));
  ok('pace bots: the casual player too', near.indexOf(at('casual')) >= 0, at('casual'));
  ok('pace bots: tour gear still waits for the big events', /tour gear: \d+% buy it, median at (U\.S\. Open|Royal Melbourne|Australian Open|THE PLAYERS|The Open|PGA)/.test(out.split('\naverage ')[1])); }

console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0);
