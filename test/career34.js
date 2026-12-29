// Round 34: the season numbers behind the tour home screen (career.js): the prize money log, old saves' estimate, the money
// list and the season summary. Plain Node:  node test/career34.js
// The screen itself is checked in the browser by test/rig34/tourhome.js.
const path = require('path'), C = require(path.join(__dirname, '..', 'career.js'));
let fails = 0;
const ok = (name, cond, info) => { if (!cond) fails++; console.log((cond ? 'ok   ' : 'FAIL ') + name + (info !== undefined ? '  ' + JSON.stringify(info) : '')); };
const P18 = [4, 5, 4, 3, 4, 3, 4, 5, 4, 4, 4, 3, 5, 4, 5, 3, 4, 4];

// 1. a new career and an old save
const n = C.fix(C.newCareer());
ok('a new career starts with no prize money and an empty log', n.earn === 0 && Array.isArray(n.log) && !n.log.length);
const old = C.fix({ open: 6, best: { sned: { pos: 1, rel: -3 }, 'grey-oaks': { pos: 4, rel: 2 }, santaluz: { pos: 30, rel: 9 } }, wins: { sned: 1 }, played: { sned: 1, 'grey-oaks': 1, santaluz: 1 } });
ok('an old save gets its prize money estimated from its best finishes (21st or worse pays nothing)', old.earn === 600 + Math.round(1500 * C.SHARE(4)), old.earn);
ok('a save that has prize money keeps it', C.fix({ earn: 1234, log: [] }).earn === 1234);
ok('fix runs twice without changing the estimate', C.fix(JSON.parse(JSON.stringify(old))).earn === old.earn);

// 2. finishing events logs them and adds the money
{ const c = C.fix(C.newCareer()); c.name = 'Test';
  for (let k = 0; k < 3; k++) {
    const ev = C.startEvent(0, 'cr34-' + k, 'normal'); ev.pars = [3, 3, 3, 3, 3, 3, 3, 3, 3];
    ev.you.push(ev.pars.map((p, h) => p + (h < k ? 1 : 0) - (h === 8 ? 1 : 0))); ev.r = 1; ev.phase = 'done';
    const res = C.result(ev), rec = C.record(c, ev, res);
    ok('event ' + (k + 1) + ' is logged with what it paid', c.log.length === k + 1 && c.log[k].pay === rec.pay && c.log[k].s === 'sned', c.log[k]);
  }
  ok('prize money is the sum of the log', c.earn === c.log.reduce((a, x) => a + x.pay, 0) && c.earn > 0, c.earn);
  const s = C.season(c); ok('the season counts events and wins', s.events === 3 && s.wins === (c.wins.sned || 0), s); }

// 3. the money list
{ const c = C.fix(C.newCareer());
  const M = C.moneyList(c);
  ok('before any event: the junior rankings, nobody has money', M.title === 'Junior rankings' && !M.pro && M.events === 0 && M.rows.every((r) => r.earn === 0));
  ok('with nothing played you sit at the bottom of the ties, not top', M.rows[M.rows.length - 1].you); }
{ const c = C.fix({ open: 7, best: { sned: { pos: 1, rel: -3 }, 'grey-oaks': { pos: 4, rel: 2 }, santaluz: { pos: 1, rel: -4 }, 'sage-valley': { pos: 3, rel: 0 } }, wins: { sned: 1, santaluz: 1 }, played: { sned: 1, 'grey-oaks': 1, santaluz: 1, 'sage-valley': 1 } });
  const M = C.moneyList(c), M2 = C.moneyList(c);
  ok('from the first pro stop it is the tour money list, over the pro events only', M.pro && M.title === 'Tour money list' && M.events === 3);
  ok('your money on it is your pro prize money', M.you === C.payFor(4, 4) + C.payFor(5, 1) + C.payFor(6, 3), M.you);
  ok('it is the same every time you open it', JSON.stringify(M.rows) === JSON.stringify(M2.rows));
  ok('it is sorted and ranked', M.rows.every((r, k) => !k || (M.rows[k - 1].earn >= r.earn && M.rows[k - 1].rank <= r.rank)));
  ok('every pro in the game is on it', M.of >= C.data.pros.length + 1 && C.data.pros.every((p) => M.rows.some((r) => r.name === p[0])), M.of); }
{ // the Masters counts the real 2019 finishes
  const c = C.fix({ open: 15, best: { masters: { pos: 1, rel: -14 } }, wins: { masters: 1 }, played: { masters: 1 } });
  const M = C.moneyList(c), dj = M.rows.find((r) => r.name === 'Dustin Johnson');
  ok('after the Masters, the 2019 runners-up are paid for 2nd and 3rd', dj && dj.earn === C.payFor(15, 2) || dj.earn === C.payFor(15, 3), dj); }
{ // review fix: replaying a stop doesn't climb the money list; your best finish counts, like everyone else's
  const c = C.fix({ open: 5, best: { 'grey-oaks': { pos: 2, rel: 0 } }, played: { 'grey-oaks': 1 }, wins: {} });
  const r1 = C.moneyList(c).rank; c.log = Array(12).fill(0).map(() => ({ s: 'grey-oaks', pos: 2, pay: 337 })); c.played['grey-oaks'] = 13;
  const M = C.moneyList(c); ok('replays at a stop do not climb the money list', M.rank === r1 && M.you === C.payFor(4, 2), [r1, M.rank, M.you]); }
{ // Taylor (Dec 29): the letter is the sponsor speaking: "our irons"; the game's own screens say "their"
  const sp = { tier: 2, brand: 'titleist' };
  ok('the sponsor\'s letter says "our irons", the game says "their irons"', /play our irons\.$/.test(C.dealLine(sp, null, 'our')) && /play their irons\.$/.test(C.dealLine(sp))); }
ok('every stop has a short name for the road', C.STOPS.every((S) => C.SHORT[S.id] && C.SHORT[S.id].length <= 12));
console.log(fails ? fails + ' FAILED' : 'all passed'); process.exit(fails ? 1 : 0);
