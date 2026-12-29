// round 14: the bag, the pro shop and the move from upgrades to clubs. Plain Node, nothing to install: node test/bag14.js
// 1. bag.js on its own: carries (House set = round 13.1's bag; the U.S. Kids set at 75 mph), flex fit, refunds, prize money, speed.
// 2. the real game booted with test/stubdom14.js: a new player, round 13.1 saves (upgrades, a maxed save, a round left half played on a
//    generated course and on Augusta), the refund applied once over three loads, every other field unchanged, Continue resumes,
//    the shop and the bag screens driven through their buttons, empty slots skipped, prize money and speed after an event, the
//    "Yanked it" callout, and putters.
const path = require('path'), ROOT = path.join(__dirname, '..');
const E = require(path.join(ROOT, 'engine.js')), B = require(path.join(ROOT, 'bag.js')), boot = require('./stubdom14');
let fails = 0;
const ok = (name, cond, info) => { if (!cond) fails++; console.log((cond ? 'ok   ' : 'FAIL ') + name + (info !== undefined ? '  ' + JSON.stringify(info) : '')); };
const yds = (EE) => (EE || E).CLUBS.filter((c) => !c.putter).map((c) => +(c.fullCarry * E.M2YD).toFixed(1));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  /* ---------- 1. bag.js ---------- */
  const base = E.BASE.filter((c) => !c.putter).map((c) => c.carry);
  const house = B.houseEq(); E.calibrateBag(B.bagSpec(house), B.speedMuls(house.ss));
  ok('House set at 105 mph carries exactly round 13.1 (within 1 yd)', yds().every((v, i) => Math.abs(v - base[i]) < 1), yds());
  ok('House set: every shaft fitted at 105 mph', house.inv.every((c) => { const sh = B.SHAFT[c.shaft]; return B.HEAD[c.item].kind === 'putter' || B.fitInfo(sh.flexes[c.flex].flex, 105).level === 0; }));
  const kids = B.kidsEq(); E.calibrateBag(B.bagSpec(kids), B.speedMuls(kids.ss));
  // career round: carries on the real speed scale (TrackMan tour averages): at 75 mph the kids set carries what an adult club
  // would at that speed, less its head (round 15: 162 / 139 / 123 / 105 / 91 / 66)
  const want = { DR: 156, '4H': 136, '6I': 116, '8I': 99, PW: 81, SW: 58 };
  ok('kids UL7-63 at 75 mph on the real scale (156 / 136 / 116 / 99 / 81 / 58)', Object.keys(want).every((k) => Math.abs(E.CLUBS.find((c) => c.id === k).carry - want[k]) < 1.5), E.CLUBS.map((c) => c.id + ':' + (c.empty ? '-' : Math.round(c.carry || 0))).join(' '));
  ok('kids set: 3W 5I 7I 9I GW LW empty', ['3W', '5I', '7I', '9I', 'GW', 'LW'].every((k) => E.CLUBS.find((c) => c.id === k).empty));
  ok('round 31: no swing speed, so every flex fits', B.fitInfo(0.4, 75).level === 0 && B.fitInfo(5, 75).level === 0 && B.flexErr(0.4, 110) === 0, [B.flexErr(0.4, 75), B.flexErr(5, 75)]);
  ok('refunds: power 2 + control 1 + spin 5 = 4,290; all maxed = 10,890', B.refundFor({ power: 2, control: 1, spin: 5 }) === 4290 && B.refundFor({ power: 5, control: 5, spin: 5 }) === 10890);
  ok('purses: event 1 80, event 9 240, Augusta 500, Pebble 360, Little Course 160', B.purse(0) === 80 && B.purse(23) === 240 && B.purse(24) === 500 && B.purse(25) === 360 && B.purse(31) === 160, E.TOUR.map(B.purse));
  ok('finish bands: at the cut made, 1 under top 10, 2 top 3, 4 win; 18 holes double', B.finishBand(30, 30, 6) === 1 && B.finishBand(29, 30, 6) === 2 && B.finishBand(28, 30, 6) === 3 && B.finishBand(26, 30, 6) === 4 && B.finishBand(31, 30, 6) === 0 && B.finishBand(78, 80, 18) === 2);
  ok('prize: replay without a better finish pays half', B.prize(0, 1, 1) === 20 && B.prize(0, 2, 1) === 64);
  { const q = B.newEq(); q.ss = 75; const g1 = B.growSS(q, 6, 0); q.ss = 100; const g2 = B.growSS(q, 6, 0), g3 = B.growSS(q, 18, 2); ok('round 31: the swing never grows (clubs set the distance)', g1 === 0 && g2 === 0 && g3 === 0, [g1, g2, g3]); }
  { const s = { coins: 0, upg: { power: 0, control: 0, spin: 0 }, stats: { rounds: 0 } }; s.eq = B.kidsEq();
    s.coins = 2000; const h = B.HEAD['titleist-t100-irons'] || B.HEADS.find((x) => x.kind === 'iron' && x.maker === 'titleist' && x.slots.length > 2);
    const q1 = B.quote(s.eq, h, h.slots); ok('an iron set is 5% off', q1.price === Math.round(B.unitPrice(h) * h.slots.length * 0.95), q1);
    const add = B.HEAD['uskids-ul7-7i']; ok('round 15: U.S. Kids add-ons are not for sale', add.hidden && B.buy(s, add.id, ['7I']) === 'Not for sale');
    ok('putter can’t come out of the bag', B.unequip(s.eq, 'PT') !== null); }

  /* ---------- 2. the game ---------- */
  // a. a new player
  { const r = boot({}); await wait(100); const T = r.T, S = T.save();
    ok('new player: no errors', !r.errs.length, r.errs.slice(0, 3));
    ok('new player: U.S. Kids bag, $100 (career round: dollars), notice shown', S.eq.inv.every((c) => c.item.startsWith('uskids-')) && S.coins === 100 && T.migrateNote().kind === 'new' && !r.byId.scrNotice.hidden, { coins: S.coins });
    ok('new player: the engine plays the kids set', T.E.CLUBS[0].item === 'uskids-ul7-dr' && T.E.CLUBS[1].empty && Math.abs(T.E.CLUBS[0].carry - 156) < 1.5);
    // the shop: open the woods, a Titleist card, and buy its 3 wood (round 15: kids add-ons are gone, so the player gets coins first)
    r.byId.nKeep.click(); S.coins = 5000; r.byId.mShop.click();
    ok('shop opens', !r.byId.scrShop.hidden && r.byId.shopList.children.length > 0, r.byId.shopList.children.length);
    ok('round 15: no U.S. Kids maker chip', !r.byId.shopMakers.children.some((c) => c.textContent === 'U.S. Kids Golf'));
    const woodsChip = r.byId.shopCats.children.find((c) => c.textContent === 'Woods'); woodsChip.click();
    const tChip = r.byId.shopMakers.children.find((c) => c.textContent === 'Titleist'); tChip.click();
    // round 16.3: a card opens the club's page (case, Stats / Build, and the Buy bar)
    const card = r.byId.shopList.querySelectorAll('.citem')[0]; card.dispatch('click', { target: card });
    ok('round 16.3: a card opens the club page', !r.byId.shopClub.hidden && r.byId.shopBrowse.hidden && !r.byId.sCase.hidden, r.byId.sSign.textContent);
    const buyB = r.byId.shopClub.querySelectorAll('.buy').pop();
    ok('Titleist fairway card has a price', /^Buy .*\d/.test(buyB.textContent), buyB.textContent);
    buyB.click();
    ok('bought: 3W in the bag, coins spent, engine rebuilt', S.coins < 5000 && /^titleist-/.test(T.E.CLUBS[1].item) && !T.E.CLUBS[1].empty, { coins: S.coins, c1: T.E.CLUBS[1].item });
    // every category and maker renders
    r.byId.sBack.click(); ok('round 16.3: back from the club page to the list', r.byId.shopClub.hidden && !r.byId.shopBrowse.hidden);
    let n = 0; for (const c of r.byId.shopCats.children) { c.click(); for (const m of r.byId.shopMakers.children) { m.click(); n += r.byId.shopList.querySelectorAll('.citem').length; } }
    ok('every category x maker renders, no errors', n > 70 && !r.errs.length, n);
    // a quick round with the kids bag: the club picked is never an empty slot
    T.G.manual = true; S.seenHow = true;
    T.startRound(T.defFor('quick'));
    let empties = 0, shots = 0, yank = 0;
    for (let f = 0; f < 60000 && T.G.scores.length < 2; f++) {
      if (T.G.mode === 'card' && !r.byId.scrCard.hidden) r.byId.cardNext.click();
      if (T.G.mode === 'aim') {
        if (T.E.CLUBS[T.G.club].empty) empties++;
        shots++; T.takeShot(T.E.CLUBS[T.G.club].putter ? 0.4 : 0.85, (Math.random() - 0.5) * 0.3, 1);
      }
      T.tick(1 / 60, false);
    }
    ok('quick round with the kids bag: 2 holes, no empty club picked, no errors', T.G.scores.length >= 2 && !empties && !r.errs.length, { scores: T.G.scores, shots, errs: r.errs.slice(0, 2) });
    // the bag screen renders and its rows open
    r.byId.mBag.click(); const rows = r.byId.bagList.children;
    ok('bag screen (round 35: tiles): 13 spots and the ball, 5 open', rows.length === 14 && rows.filter((e) => e.classList.contains('ball')).length === 1 && rows.filter((e) => e.classList.contains('empty')).length === 5, rows.length);
    rows[0].dispatch('click', { target: rows[0] }); ok('a bag row opens the club page with its actions', !r.byId.bagClub.hidden && r.byId.bagMain.hidden && r.byId.bagClub.querySelectorAll('.buy').length > 0 && !r.errs.length);
    r.byId.bBack.click(); ok('round 16.3: back from the club page to the range', r.byId.bagClub.hidden && !r.byId.bagMain.hidden);
  }

  // b. round 13.1 saves: upgrades, results, settings, a round half played (a generated course and Augusta), loaded three times
  const old = (extra) => JSON.stringify(Object.assign({ coins: 1234, upg: { power: 2, control: 1, spin: 5 }, events: { 0: { best: 22, stars: 3, passed: true }, 3: { best: 25, stars: 1, passed: true }, 24: { best: 76, stars: 2, passed: true } },
    daily: { '2026-12-25': { rel: -1 } }, stats: { rounds: 41, hio: 1, eagles: 3, birdies: 60, longest: 288 }, settings: { sound: false, units: 'm', guide: false, perf: false, cam: 'high' }, round: null, seenHow: true, shots: 900 }, extra || {}));
  for (const kind of ['generated', 'augusta']) {
    const def = kind === 'augusta' ? { kind: 'tour', idx: 24, seed: 'tour-24', tier: E.EVENTS[24].tier, course: 4 } : { kind: 'tour', idx: 6, seed: 'tour-6', tier: E.EVENTS[6].tier, course: E.EVENTS[6].course };
    const raw = old({ round: { def, scores: [4, 5, 3, 4] } }), before = JSON.parse(raw);
    let store = { 'tempo-golf-v1': raw }, S = null, r = null;
    for (let load = 0; load < 3; load++) { r = boot({ storage: store, courses: false }); await wait(50); store = r.store; S = r.T.save(); }
    const diff = []; const walk = (a, b, p) => { if (a && typeof a === 'object') { for (const k of Object.keys(a)) walk(a[k], b && b[k], p + '.' + k); } else if (JSON.stringify(a) !== JSON.stringify(b)) diff.push(p); };
    walk(Object.assign({}, before, { coins: 0, upg: 0 }), Object.assign({}, S, { coins: 0, upg: 0 }), 'save');
    ok(kind + ': refund once over three loads ((1234 + 4290) coins = $1841)', S.coins === Math.round((1234 + 4290) / 3) && S.migratedV2, S.coins);
    ok(kind + ': upgrades zeroed, everything else unchanged', S.upg.power === 0 && S.upg.spin === 0 && !diff.length, diff);
    ok(kind + ': backup of the old save written once', store['tempo-golf-v1-backup'] === raw);
    ok(kind + ': round 15: the kids set (the House set is retired)', S.eq.inv.every((c) => c.item.startsWith('uskids-')));
    const T = r.T; T.G.manual = true;
    if (kind === 'augusta' || E.isReal(def.course)) { /* Augusta's data is loaded (augusta.js) */ }
    r.byId.mContinue.click(); await wait(50);
    for (let i = 0; i < 40 && T.G.loadingCourse; i++) await wait(100);
    ok(kind + ': Continue resumes hole 5', T.G.round && T.G.holeIdx === 4 && T.G.scores.join() === '4,5,3,4' && !r.errs.length, { hole: T.G.holeIdx, errs: r.errs.slice(0, 2) });
  }
  { const r = boot({ storage: { 'tempo-golf-v1': old({ upg: { power: 5, control: 5, spin: 5 }, coins: 0 }) } }); await wait(50);
    ok('maxed save: +10,890 coins = $3630, already on the kids set (round 15: no House choice)', r.T.save().coins === 3630 && r.T.migrateNote().refund === 3630 && r.byId.nKids.hidden);
    r.byId.nKeep.click();
    const S = r.T.save();
    ok('veteran picks the kids set: kids bag, coins kept', S.eq.bag.DR && S.eq.inv.every((c) => c.item.startsWith('uskids')) && S.coins === 3630 && r.T.E.CLUBS[0].item === 'uskids-ul7-dr');
    // buy a whole Titleist iron set at 75 mph, then a fitted adult driver
    const h = B.HEADS.find((x) => x.maker === 'titleist' && x.kind === 'iron' && x.slots.length > 3);
    const e1 = B.buy(S, h.id, h.slots); r.T.applyBag();
    ok('bought ' + h.name + ' (' + h.slots.join(' ') + '): bag and engine updated', !e1 && h.slots.every((sl) => B.HEAD[B.slotClub(S.eq, sl).item].id === h.id) && r.T.E.CLUBS[3].item === h.id, e1);
    // a round in progress keeps its clubs: start a round, buy a driver, the round still plays the old one
    r.T.G.manual = true; r.T.startRound(r.T.defFor('tour', 0));
    const dr = B.HEADS.find((x) => x.maker === 'ping' && x.slots[0] === 'DR'); B.buy(S, dr.id, ['DR']);
    ok('a round in progress keeps the clubs it started with', r.T.E.CLUBS[0].item === 'uskids-ul7-dr' && S.round.eq.bag.DR !== S.eq.bag.DR);
    // finish the event: prize money and speed growth
    r.T.G.scores = [3, 3, 3, 3, 3, 3]; const coins0 = S.coins, ss0 = S.eq.ss;
    r.T.finishRound();
    const earn = r.byId.resEarn.innerHTML;
    ok('event 1 finished well under the cut: the old tour pays nothing now (career round), no swing growth (round 31), new driver in play', !/Prize/.test(earn) && S.coins === coins0 && S.eq.ss === ss0 && r.T.E.CLUBS[0].item === dr.id && !/Your swing grew/.test(earn) && !/mph/.test(earn), { earn: earn.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ') });
    ok('no errors', !r.errs.length, r.errs.slice(0, 3));
  }

  // c. Yanked it, and putters
  { const r = boot({ storage: { 'tempo-golf-v1': old() } }); await wait(50); const T = r.T; T.G.manual = true;
    T.startRound(T.defFor('tour', 0)); T.G.club = 0;
    T.takeShot(1, -0.75, 1, 0.7, 0);
    ok('round 15: a snap hook: "Yanked it" or a snap-hook line at contact', T.G.shot.calls.indexOf('yank') >= 0, T.G.shot.callLabel);
    T.startRound(T.defFor('tour', 0)); T.G.club = 0; T.takeShot(1, 0.05, 1, 0.05, 0.1);
    ok('round 15: pulled 10% past full and straight: no yank', T.G.shot.calls.indexOf('yank') < 0, T.G.shot.calls);
    T.startRound(T.defFor('tour', 0)); T.G.club = 0; T.takeShot(1, 0.7, 1, 0.7, 0);
    ok('round 15: a big slice: no yank', T.G.shot.calls.indexOf('yank') < 0, T.G.shot.calls);
    const lab = Object.assign({}, T.E.CLUBS[12], { puttDevMul: 0.92, torqueFree: true, moi: 'high' }), hs = Object.assign({}, T.E.CLUBS[12], { puttDevMul: 1, torqueFree: false, moi: 'mid' });
    ok('House putter = the old putter (no change); L.A.B. DF3 holds a bad stroke straighter', T.puttAimK(hs, 0.05) === 1 && T.puttAimK(hs, 0.6) === 1 && T.puttAimK(lab, 0.6) < 0.7 * T.puttAimK(hs, 0.6) / 0.92 * 0.92 + 0.2, [T.puttAimK(lab, 0.05), T.puttAimK(lab, 0.6)]);
    ok('no errors', !r.errs.length, r.errs.slice(0, 3));
  }
  console.log(fails ? fails + ' FAILED' : 'all passed');
  process.exit(fails ? 1 : 0);
})();
