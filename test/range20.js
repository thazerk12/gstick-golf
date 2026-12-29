// career round: the driving range, in plain Node (test/stubdom14.js; nothing to install): node test/range20.js
// the main menu's Driving Range button starts it (round 29; was Quick Play's first card); shots with three clubs through the real frame loop (T.takeShot, T.tick); each ball's carry is kept
// by club and the ball goes back to the tee; the card, the session sheet, pause and Done; no money, career, stats or save.round change,
// and the round that was in progress still continues afterwards
const path = require('path'), boot = require('./stubdom14');
let fails = 0;
const ok = (name, cond, info) => { if (!cond) fails++; console.log((cond ? 'ok   ' : 'FAIL ') + name + (info !== undefined ? '  ' + JSON.stringify(info) : '')); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const r = boot({ courses: true }); await wait(100); const T = r.T, w = r.w, d = w.document, G = T.G, E = T.E;
  ok('boot: no errors', !r.errs.length, r.errs.slice(0, 2).map(String));
  const S = T.save(); S.seenHow = true; S.settings.flyover = false;
  // a round in progress first (Quick Play on The Little Course, one hole played), left from the pause menu
  const lc = E.COURSES.findIndex((c) => c.key === 'little-course');
  T.startRound(T.quickDef(lc)); await wait(300);
  T.startHole(0); G.strokes = 3; G.shot = null; T.finishHole(3, false);
  const roundBefore = JSON.stringify(S.round);
  ok('a round in progress is saved (save.round, 1 hole played)', S.round && S.round.scores.length === 1, S.round && S.round.scores);
  G.round = null;
  const before = { coins: S.coins, career: JSON.stringify(S.career), rounds: S.stats.rounds, ss: S.eq.ss, events: JSON.stringify(S.events), longest: S.stats.longest };

  /* ---------- round 29: the range is its own main-menu entry, no longer in Quick Play ---------- */
  T.renderCourses();
  const list = d.getElementById('courseList');
  ok('Quick Play: no Driving Range card any more, the courses are listed', !/qp-range/.test(list.innerHTML) && !/Driving Range/.test(list.innerHTML) && /The Little Course/.test(list.innerHTML));
  const mr = d.getElementById('mRange'), html = require('fs').readFileSync(path.join(__dirname, '../game.src.html'), 'utf8');
  ok('the main menu has a Driving Range button (clubhouse style) right after Quick Play', /<span class="tx">Quick Play<small id="mQuickSub">[^<]*<\/small><\/span><span class="arr">›<\/span><\/button>\s*<button class="cm-btn" id="mRange">[\s\S]*?Driving Range<small/.test(html));
  mr.click();
  ok('the range starts: kind range, one hole, the range ground', G.def && G.def.kind === 'range' && G.round.holes.length === 1 && G.hole.cfg.range === true, G.def);
  const h = G.hole;
  let hmin = 1e9, hmax = -1e9; for (let z = 20; z <= 300; z += 10) for (let x = -40; x <= 40; x += 10) { const y = h.height(x, z); hmin = Math.min(hmin, y); hmax = Math.max(hmax, y); }
  const near = h.trees.reduce((m, t) => Math.min(m, Math.abs(t.x)), 1e9);
  ok('the ground: long, flat, calm, no sand or water, trees well off the line', h.len > 340 && hmax - hmin < 0.6 && h.wind.speed === 0 && !h.bunkers.length && !h.ponds.length && near > 60, { len: Math.round(h.len), relief: +(hmax - hmin).toFixed(2), near: Math.round(near) });
  ok('the line is fairway from 15 m to 250 yd, 30 m either side', [20, 100, 160, 228].every((z) => [0, -30, 30].every((x) => h.surface(x, z) === T.E.S.FAIRWAY)));
  const tg = T.rangeTargets();
  ok('five yardage targets at 50, 100, 150, 200 and 250 yd', tg.length === 5 && tg.map((t) => t.d).join() === '50,100,150,200,250' && Math.abs(tg[2].z - 150 / E.M2YD) < 0.01 && tg[0].unit === 'YD', tg.map((t) => Math.round(t.z)));
  ok('round 29: real range sizes: pins 2.1-2.4 m, flags about 0.5 m, boards 1-1.5 m wide, greens 5-15 m across the radius', tg.every((t) => t.pinH >= 2.1 && t.pinH <= 2.4 && t.flagW >= 0.45 && t.flagW <= 0.65 && t.flagH < t.flagW && t.boardW >= 1 && t.boardW <= 1.5 && t.boardH < t.boardW && t.greenR >= 5 && t.greenR <= 15),
    tg.map((t) => [t.pinH, t.flagW, +t.boardW.toFixed(2), +t.greenR.toFixed(1)]));
  ok('no crowd on the range', T.crowd().size === 0 || T.crowd().n === 0, [T.crowd().size, T.crowd().n]);
  ok('save.round untouched by starting the range', JSON.stringify(S.round) === roundBefore);

  // through the intro to address
  for (let i = 0; i < 400 && G.mode !== 'aim'; i++) T.tick(1 / 60, false);
  ok('at address on the tee', G.mode === 'aim' && Math.abs(G.ball.x) < 0.01 && Math.abs(G.ball.z - 0.6) < 0.01, [G.mode, G.ball.x, G.ball.z]);
  T.updateHUD(true);
  ok('the hole card gives way to the range card', d.getElementById('holeCard').hidden && /RANGE/.test(d.getElementById('rangeCard').innerHTML) && /No balls yet/.test(d.getElementById('rangeCard').innerHTML));
  ok('the range card shows at address', !d.getElementById('rangeCard').hidden);
  // the session sheet with nothing hit yet
  T.rangeSheet(true);
  ok('the session sheet opens (empty)', !d.getElementById('scrRange').hidden && /Hit a few balls/.test(d.getElementById('rgBody').innerHTML) && G.paused);
  d.getElementById('rgKeep').click();
  ok('Keep hitting closes it', d.getElementById('scrRange').hidden && !G.paused);

  /* ---------- shots with three clubs, through the real frame loop ---------- */
  const idx = (id) => E.CLUBS.findIndex((c) => c.id === id && !c.empty);
  const IDS = ['DR', '6I', 'PW'], clubs = IDS.map(idx).filter((i) => i >= 0);   // the starter bag's driver, 6-iron and pitching wedge
  ok('the bag has a driver, a 6-iron and a pitching wedge', clubs.length === 3, clubs);
  const res = [];
  for (const ci of clubs) {
    G.club = ci; T.setupClub(ci); T.updateHUD(true);
    for (let k = 0; k < 3; k++) {
      const devs = [0, 0.25, -0.25];
      T.takeShot(0.95, devs[k], 1, null, 0);
      let n = 0, toast = '';
      while (G.mode === 'flight' && n++ < 6000) T.tick(1 / 60, false);
      if (G.mode === 'settle') toast = d.getElementById('tQ').textContent + ' / ' + d.getElementById('tD').textContent;
      const settled = G.mode === 'settle', bx = G.ball.x, bz = G.ball.z;
      for (let i = 0; i < 400 && G.mode !== 'aim'; i++) T.tick(1 / 60, false);
      res.push({ club: E.CLUBS[ci].id, settled, toast, end: [Math.round(bx), Math.round(bz)], back: G.mode === 'aim' && Math.abs(G.ball.x) < 0.01 && Math.abs(G.ball.z - 0.6) < 0.01, sameClub: G.club === ci, strokes: G.strokes });
    }
  }
  ok('every ball settled with a toast giving carry, total and left or right of the line', res.every((x) => x.settled && /Carry \d+ yd · Total \d+ yd · (\d+ yd (left|right) of your line|right on your line)/i.test(x.toast)), res.map((x) => x.toast));
  ok('every ball went back to the tee, same club, no strokes counted', res.every((x) => x.back && x.sameClub && x.strokes === 0), res.map((x) => [x.back, x.sameClub, x.strokes]));
  ok('a pushed swing finishes right of the line and a pulled one left', /right of your line/.test(res[1].toast) && /left of your line/.test(res[2].toast), [res[1].toast, res[2].toast]);
  const RN = T.rangeSession(), st = (id) => RN.log[id] || [];
  ok('the session keeps every ball by club: 3 each, 9 in all', RN.n === 9 && IDS.every((id) => st(id).length === 3), Object.keys(RN.log).map((k) => k + ':' + st(k).length));
  const avg = (id) => st(id).reduce((a, x) => a + x.c, 0) / 3 * E.M2YD;
  const full = (id) => E.CLUBS[idx(id)].fullCarry * E.M2YD;
  ok('carries in order and near each club\'s full carry (driver > 6-iron > wedge)', avg('DR') > avg('6I') && avg('6I') > avg('PW') && IDS.every((id) => avg(id) > full(id) * 0.75 && avg(id) < full(id) * 1.1),
    IDS.map((id) => [id, Math.round(avg(id)), Math.round(full(id))]));
  ok('totals are at least the carries', IDS.every((id) => st(id).every((x) => x.t >= x.c - 0.01)));
  T.updateHUD(true);
  const rc = d.getElementById('rangeCard').innerHTML;
  ok('the range card: the club in hand, its average carry and last carries, the ball count', /PW/.test(rc) && /Avg carry/.test(rc) && /Last \d+ · \d+ · \d+/.test(rc) && /9 balls/.test(rc), rc.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' '));
  T.rangeSheet(true);
  const sh = d.getElementById('rgBody').innerHTML;
  ok('the session sheet: a row per club in bag order with its last carries and average', (sh.match(/<tr>/g) || []).length === 4 && sh.indexOf('>DR<') < sh.indexOf('>6I<') && sh.indexOf('>6I<') < sh.indexOf('>PW<') && /carry · total/.test(sh), d.getElementById('rgSub').textContent);
  d.getElementById('rgKeep').click();
  // the units: meters
  S.settings.units = 'm'; T.updateHUD(true);
  ok('in meters the card reads meters', / m</.test(d.getElementById('rangeCard').innerHTML) || /m<\/span>/.test(d.getElementById('rangeCard').innerHTML), d.getElementById('rangeCard').innerHTML.slice(0, 200));
  S.settings.units = 'yd'; T.updateHUD(true);

  /* ---------- pause ---------- */
  d.getElementById('btnPause').click();
  ok('pause: Driving Range, the ball count, no scorecard, Leave the range', G.paused && /Driving Range · 9 balls/.test(d.getElementById('pauseSub').textContent) && d.getElementById('pCard').hidden && /Leave the range/.test(d.getElementById('pQuit').textContent),
    [d.getElementById('pauseSub').textContent, d.getElementById('pQuit').textContent]);
  d.getElementById('pResume').click();
  ok('resume', !G.paused && G.mode === 'aim');

  /* ---------- nothing else changed ---------- */
  ok('no money, career, tour, swing speed, stats or longest drive change', S.coins === before.coins && JSON.stringify(S.career) === before.career && S.stats.rounds === before.rounds && S.eq.ss === before.ss && JSON.stringify(S.events) === before.events && S.stats.longest === before.longest,
    { coins: [before.coins, S.coins], rounds: [before.rounds, S.stats.rounds], ss: [before.ss, S.eq.ss], longest: [before.longest, S.stats.longest] });
  ok('save.round is still the round that was in progress', JSON.stringify(S.round) === roundBefore);
  const stored = JSON.parse(r.store['tempo-golf-v1'] || '{}');
  ok('the stored save has no range round in it', !stored.round || stored.round.def.kind === 'quick', stored.round && stored.round.def.kind);

  /* ---------- Done: back to the main menu (round 29) ---------- */
  d.getElementById('rgDone').click();
  ok('Done returns to the main menu', !d.getElementById('scrMenu').hidden && d.getElementById('scrCourses').hidden && G.round === null && G.mode === 'menu');
  // the round that was in progress continues
  T.G.manual = true; d.getElementById('mContinue').click(); await wait(300);
  ok('Continue resumes the Quick Play round at hole 2', G.def && G.def.kind === 'quick' && G.scores.length === 1 && G.holeIdx === 1, [G.def && G.def.kind, G.scores, G.holeIdx]);
  T.updateHUD(true); for (let i = 0; i < 5; i++) T.tick(1 / 60, false);
  ok('a normal round shows its hole card again, not the range card', !d.getElementById('holeCard').hidden && d.getElementById('rangeCard').hidden);
  G.round = null;

  /* ---------- the range again, then quit from the pause menu ---------- */
  d.getElementById('mRange').click();
  ok('a new session starts empty', G.def.kind === 'range' && T.rangeSession().n === 0);
  for (let i = 0; i < 400 && G.mode !== 'aim'; i++) T.tick(1 / 60, false);
  d.getElementById('btnPause').click(); d.getElementById('pQuit').click();
  ok('the second tap is asked for', /Tap again to leave the range/.test(d.getElementById('pQuit').textContent));
  d.getElementById('pQuit').click();
  ok('quit leaves the range for the menu', G.mode === 'menu' && !d.getElementById('scrMenu').hidden && !G.paused);
  ok('save.round still the round in progress', JSON.stringify(S.round) === JSON.stringify(JSON.parse(roundBefore)) || (S.round && S.round.def.kind === 'quick' && S.round.scores.length === 1));
  ok('no errors', !r.errs.length, r.errs.slice(0, 3).map(String));
  console.log(fails ? fails + ' failed' : 'all passed');
  process.exit(fails ? 1 : 0);
})();
