// round 27: the pros' lines on screen (before and after rounds only), the Augusta welcome, the rival on the board and the results
// screen, the ball ladder in the shop, the bag's names above the bars. Plain Node through the real frame loop (test/stubdom14.js):
//   node test/cutscene27.js
const boot = require('./stubdom14');
let fails = 0;
const ok = (name, cond, info) => { if (!cond) fails++; console.log((cond ? 'ok   ' : 'FAIL ') + name + (info !== undefined ? '  ' + JSON.stringify(info) : '')); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const cerr = []; console.error = (...a) => { cerr.push(a.map((x) => (x && x.stack) || String(x)).join(' ')); };
(async () => {
  const r = boot({ courses: true }); await wait(100);
  const T = r.T, G = T.G, d = r.w.document, CS = T.CAR.STOPS, S = T.save(), $ = (id) => d.getElementById(id), P = r.w.Pros;
  S.career.name = 'Taylor Hays'; S.seenHow = true;
  const tickS = (s) => { for (let k = 0; k < Math.round(s * 60); k++) T.tick(1 / 60, true); };
  const run = (maxS) => { let n = 0; while (T.CUT.on && n < maxS * 60) { T.tick(1 / 60, true); n++; } return n; };
  // step a scene and note when the speech card shows, and what it says
  const watch = () => { const seen = []; let n = 0, t0 = -1; while (T.CUT.on && n < 12 * 60) { T.tick(1 / 60, true); n++; if (T.CUT.t < t0) break; t0 = T.CUT.t; if ($('cutSay').classList.contains('on')) seen.push(T.CUT.t); } return { from: seen[0], to: seen[seen.length - 1], n: seen.length }; };   // round 29: stops where the next scene begins (Tiger's scene got shorter)
  ok('pros.js is in the game', !!P && T.CUT_PRO.fleetwood && T.CUT_PRO.fleetwood.hairLong === true);
  { const f = T.cutFigure(T.CUT_PRO.fleetwood), g = T.cutFigure(T.CUT_PRO.rose); ok('Fleetwood\u2019s long hair adds a few triangles', f.tris > g.tris && f.tris <= 600, [f.tris, g.tris]); }

  // 1. Augusta: Tiger says "Big dog." on the first tee, then Matsuyama welcomes you, then hole 1
  S.career.open = 15; S.career.ev = null; T.startStop(15); await wait(40);
  const t1 = { kind: T.CUT.kind, who: $('cutSayW').textContent, line: $('cutSayL').textContent }, w1 = watch();
  const t2 = { on: T.CUT.on, who: $('cutSayW').textContent, line: $('cutSayL').textContent, cap: $('cutS').textContent }, w2 = watch();
  ok('Augusta, first tee: Tiger says \u201CBig dog.\u201D as he daps you up', t1.kind === 'intro' && t1.who === 'T. Woods' && t1.line === '\u201CBig dog.\u201D' && w1.n > 60 && w1.from > 3, [t1, w1]);
  ok('then Matsuyama welcomes you to Augusta, in a scene of his own', t2.on && t2.who === 'H. Matsuyama' && /Welcome to Augusta/.test(t2.line) && /Augusta National/.test(t2.cap) && w2.n > 60, [t2, w2]);
  { S.career.ev = null; T.startStop(15); await wait(40); tickS(1); $('cutLayer').dispatch('pointerdown', { target: $('cutLayer') }); T.tick(1 / 60, true); $('cutSkip').click(); T.tick(1 / 60, true);
    ok('review fix: one Skip on Tiger\u2019s scene skips the welcome too', !T.CUT.on && T.CUT.last.why === 'skip' && G.mode === 'intro'); }
  tickS(4); ok('then hole 1 as usual, the card gone', !T.CUT.on && G.mode === 'aim' && !$('cutSay').classList.contains('on'));

  // 2. every cast stop: a line in the intro and in the walk-off, the card off again at the end
  for (const id of ['grey-oaks', 'farmers', 'us-open', 'aus-open', 'players', 'open', 'pga', 'cypress']) {
    const i = T.CAR.stopIdx(id); S.career.open = i; S.career.ev = null; T.startStop(i); await wait(40);
    const k = T.cutCast(i, S.career.ev.seed), a = $('cutSayL').textContent; watch(); run(12); tickS(3);
    T.cutscene('walkoff', { stop: i, seed: 'w', won: false, res: { won: false, pos: 30, passed: false } }, () => {});
    const b = $('cutSayL').textContent, wb = watch();
    ok(id + ': ' + T.CUT_PRO[k].name + ' has a line before round 1 and after the final round', a.length > 6 && b === '\u201C' + P.LINES[k].poor[0] + '\u201D' && wb.from >= 3.9 && !$('cutSay').classList.contains('on'), [a, b, wb]);
  }
  { const i = T.CAR.stopIdx('masters'); S.career.open = i; S.career.ev = null; T.startStop(i); await wait(40); run(12); run(12); tickS(3);
    T.cutscene('jacket', { stop: i }, () => {}); const j = $('cutSayL').textContent, wj = watch();
    ok('the green jacket: Tiger says \u201CWelcome to the club.\u201D as you shake hands', j === '\u201CWelcome to the club.\u201D' && wj.from >= 5.5, [j, wj]); }
  ok('no line during play: the card is only in cutscenes', !$('cutSay').classList.contains('on') && $('cutLayer').hidden);

  // 3. the rival: tagged on the board and always on it; his line on the results screen after an event you both played
  S.career.open = 4; S.career.ev = null; T.startStop(4); await wait(40); run(12); tickS(3);
  for (let k = 0; k < G.round.holes.length; k++) { T.startHole(k); G.strokes = 2; G.shot = null; T.finishHole(G.round.holes[k].par - 1, false); }
  T.showCard(); T.finishRound(); run(12);
  const rv = $('resRival'), bd = $('resBoard').innerHTML;
  // round 31: the development stops' rivals are the Bryan brothers (Rickie is the rival on the tour stops)
  ok('Beta 1 gate (Korn Ferry stage): Grey Oaks at -18: the results show the Korn Ferry rival noticed (first meeting, you beat him)', !rv.hidden && /Ross Steelman/.test(rv.innerHTML) && /Head to head: you 1, (Ross|Steelman) 0/.test(rv.innerHTML), rv.innerHTML);
  ok('the board tags the Korn Ferry rival RIVAL (not the Bryans or Rickie)', /Ross Steelman(<\/span>)? ?<span class="rv">RIVAL<\/span>/.test(bd) && !/Bryan(<\/span>)? ?<span class="rv">/.test(bd) && !/Rickie Fowler(<\/span>)? ?<span class="rv">/.test(bd), bd.length);
  ok('the save keeps the head-to-head for the Korn Ferry rival', S.career.rivals && S.career.rivals['Ross Steelman'] && S.career.rivals['Ross Steelman'].met === 1 && S.career.rivals['Ross Steelman'].wins === 1, S.career.rivals);
  { const lc = T.E.COURSES.findIndex((c) => c.key === 'little-course'); T.startRound(T.quickDef(lc)); await wait(300); run(12); tickS(2);
    for (let k = 0; k < G.round.holes.length; k++) { T.startHole(k); G.strokes = 2; G.shot = null; T.finishHole(G.round.holes[k].par, false); }
    T.showCard(); T.finishRound(); run(12);
    ok('review fix: a Quick Play round afterwards shows no leftover rival card', $('resRival').hidden && !$('scrResults').hidden); }
  { S.career.open = 0; S.career.ev = null; T.startStop(0); await wait(40); run(12); tickS(3);
    for (let k = 0; k < G.round.holes.length; k++) { T.startHole(k); G.strokes = 2; G.shot = null; T.finishHole(G.round.holes[k].par, false); }
    T.showCard(); T.finishRound(); run(12);
    ok('round 31: at the local events the rivals are Blades Brown and Jackson Herrington, not Rickie', /RIVAL/.test($('resBoard').innerHTML) && !/Rickie[^<]*<[^>]*>[^<]*RIVAL/.test($('resBoard').innerHTML) && /Blades Brown|Jackson Herrington/.test($('resBoard').innerHTML) && !/Keith Hays/.test($('resBoard').innerHTML)); }

  // 4. the shop's ball ladder and the bag's names
  { S.career.open = 4; T.renderShop && 0; $('mShop') && $('mShop').click(); await wait(10);
    const cat = $('shopCats') && $('shopCats').children.find((c) => c.textContent === 'Balls'); if (cat) cat.click();
    const cards = $('shopList').querySelectorAll('.citem'), txt = cards.map((c) => c.textContent);
    ok('round 31: the shelf at Grey Oaks: every bought ball is open, money is the only lock', cards.length === 12 && /Srixon Soft Feel/.test(txt[4]) && !cards[4].classList.contains('shut') && /Q-Star/.test(txt[5]) && !cards[5].classList.contains('shut'), txt.slice(3, 7));
    cards[5].dispatch('click', { target: cards[5] });
    const bb = $('shopClub').querySelectorAll('.buy').pop();
    ok('round 31: a ball further up the shelf can be bought with money alone', !bb.disabled && /Buy a dozen/.test(bb.textContent), bb.textContent);
    $('sBack').click(); $('sBack').click(); }
  { $('mBag').click(); await wait(10);
    const rows = $('bagList').children.filter((e) => !e.classList.contains('empty') && !e.classList.contains('ball'));
    const lab = (e) => (e.attrs && e.attrs['aria-label']) || '';
    const named = rows.every((e) => /class="nmx"/.test(e.innerHTML) && lab(e).length > 3);
    ok('the bag (round 35: tiles): every club has its name line and its full name', rows.length > 5 && named, rows.map((e) => e.innerHTML.slice(0, 80)).slice(0, 2));
    ok('round 31: the U.S. Kids pitching wedge reads plainly (brand and Pitching Wedge)', rows.some((e) => /U\.S\. Kids/.test(e.innerHTML) && /Pitching Wedge/.test(lab(e)) && !/UL7/.test(e.innerHTML + lab(e))), rows.map(lab)); }
  ok('no errors', !r.errs.length && !cerr.length, r.errs.concat(cerr).slice(0, 3));
  console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0);
})();
