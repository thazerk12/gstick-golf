// round 14: the bag and the pro shop in the real page (jsdom parses game.src.html, so every button is the page's own), on top of
// test/node13_1.js (no 3D drawing). Needs jsdom and canvas: NODE_MODS=<their node_modules> node test/jsdom14.js
// Checks: a new player and a round 13.1 save at boot, the notice, the menu, every shop list, opening a card, picking a shaft and a
// flex, buying, the bag screen and its row actions, the locker, a round on every real course's first hole with the kids bag, the
// results card, and CPU time per frame at the tee (no GL) against Augusta's.
const boot = require('./node13_1.js');
let fails = 0;
const ok = (name, cond, info) => { if (!cond) fails++; console.log((cond ? 'ok   ' : 'FAIL ') + name + (info !== undefined ? '  ' + JSON.stringify(info) : '')); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const vis = (w, id) => !w.document.getElementById(id).hidden;
const click = (el) => el.dispatchEvent(new el.ownerDocument.defaultView.MouseEvent('click', { bubbles: true }));

(async () => {
  // a. a new player
  {
    const { w, T, errs } = await boot({});
    await wait(300);
    const d = w.document, S = T.save();
    ok('boot, no errors', !errs.length, errs.slice(0, 3).map(String));
    ok('new player: notice shown, kids bag, 300 coins, 75 mph', vis(w, 'scrNotice') && S.eq.ss === 75 && S.coins === 300 && d.getElementById('nKids').hidden, d.getElementById('nText').textContent.slice(0, 60));
    click(d.getElementById('nKeep'));
    ok('menu: Bag button says 7 clubs, 75 mph, U.S. Kids', vis(w, 'scrMenu') && /7 clubs · 75 mph · U\.S\. Kids/.test(d.getElementById('mBagSub').textContent), d.getElementById('mBagSub').textContent);
    ok('menu: version label (Beta 1 on the release; was Round 14 or later)', /^(Round (1[4-9]|[2-9][0-9])|Beta [0-9])/.test(d.getElementById('verLabel').textContent));
    // the shop (round 16.3: "The Rack": maker tabs, category chips, cards; a card opens the club's page)
    click(d.getElementById('mShop'));
    const cats = () => [...d.querySelectorAll('#shopCats .rk-chip')], makers = () => [...d.querySelectorAll('#shopMakers .rk-tab')];
    ok('shop: All, 6 kinds, Balls and Earlier models; 5 maker tabs (no U.S. Kids)', cats().length === 9 && makers().length === 5, cats().map((c) => c.textContent));
    let cards = 0, empty = [];
    for (let i = 0; i < 8; i++) for (let k = 0; k < 5; k++) {
      click(cats()[i]); click(makers()[k]);
      const n = d.querySelectorAll('#shopList .citem').length; cards += n; if (!n) empty.push(i + '/' + k);
    }
    // L.A.B. Golf makes putters only, so its five other lists are empty and say so
    ok('shop: every list draws; only L.A.B.\'s non-putter lists are empty', cards >= 120 && empty.join() === '1/4,2/4,3/4,4/4,5/4' && !errs.length, { cards, empty });
    // open a PING driver, pick another shaft and the stiffest flex, see the fit and carry change, then buy it with enough coins
    click(cats()[1]); click(makers().find((c) => c.textContent === 'PING'));
    click([...d.querySelectorAll('#shopList .citem')].find((c) => c.querySelector('.rk-nm').textContent === 'G440 MAX Driver') || d.querySelector('#shopList .citem'));
    const page = () => d.getElementById('shopClub');
    ok('a card opens the club page: the case picture, five bars and the carry', vis(w, 'sCase') && !!d.querySelector('#sCase img.rk-hero') && page().querySelectorAll('.rk-bars i').length === 5 && !!page().querySelector('.rk-carry'), page().textContent.slice(0, 120));
    click(page().querySelectorAll('.rk-seg button')[1]);
    ok('Build: shafts, flexes, fit and carry', page().querySelectorAll('.chip').length >= 3 && /Full carry: DR/.test(page().textContent), page().textContent.slice(0, 160));
    const flexes = [...page().querySelectorAll('.chips')].filter((r) => / g$/.test(r.textContent.trim())).pop().querySelectorAll('.chip'), carry0 = page().querySelector('.carries').textContent;
    click(flexes[flexes.length - 1]);
    const carry1 = page().querySelector('.carries').textContent, fit1 = page().textContent;
    ok('a stiffer flex at 75 mph: too stiff, shorter carry', /Too stiff/.test(fit1) && carry1 !== carry0, [carry0, carry1]);
    const buyB = page().querySelector('.rk-buybar .buy');
    ok('not enough coins: buy is disabled and says how many more', buyB.disabled && /more coins/.test(page().textContent));
    T.save().coins = 5000; click(flexes[0]);   // a fitted flex this time
    click(page().querySelector('.rk-buybar .buy'));
    const dr = T.Bag.slotClub(T.save().eq, 'DR');
    ok('bought: the PING driver is in the bag and in the engine', dr && /^ping-/.test(dr.item) && T.E.CLUBS[0].item === dr.item && T.save().coins < 5000, { item: dr && dr.item, coins: T.save().coins });
    // back to the list, then to the menu; the bag screen
    click(d.getElementById('sBack')); ok('back: the list again', vis(w, 'shopBrowse') && !vis(w, 'shopClub'));
    click(d.getElementById('sBack')); ok('back: the menu', vis(w, 'scrMenu'));
    click(d.getElementById('mBag'));
    const rows = [...d.querySelectorAll('#bagList .rk-row')];
    ok('bag: 13 rows, 6 empty, the kids driver in the locker', rows.length === 13 && rows.filter((r) => r.classList.contains('empty')).length === 6 && /UL7-63 Driver/.test(d.getElementById('lockerList').textContent), { rows: rows.length, locker: d.getElementById('lockerList').textContent.slice(0, 80) });
    ok('bag: speed 75 and the flex bands', /75/.test(d.getElementById('bSpeed').textContent) && d.querySelectorAll('#bFlex span').length === 6);
    click(rows[0]);
    const x = d.getElementById('bagClub');
    ok('a bag row opens the club page: flex chips, take out, sell, shop', vis(w, 'bagClub') && x.querySelectorAll('.chip').length >= 2 && /Take out/.test(x.textContent) && /Sell/.test(x.textContent));
    click(d.getElementById('bBack'));
    // put the kids driver back from the locker
    click([...d.querySelectorAll('#lockerList .buy')].find((b) => b.textContent === 'Put in bag'));
    ok('locker: the kids driver back in the bag', T.Bag.slotClub(T.save().eq, 'DR').item === 'uskids-ul7-dr' && T.E.CLUBS[0].item === 'uskids-ul7-dr');
    ok('no errors in the shop and bag', !errs.length, errs.slice(0, 3).map(String));

    // the first hole of every real course with the kids bag: no errors, empty slots never picked; CPU per frame at the tee
    const T0 = T, G = T0.G; G.manual = true; T0.save().seenHow = true;
    const ms = {};
    let emptyPick = 0;
    for (let ci = 4; ci < T0.E.COURSES.length; ci++) {
      const ev = T0.E.EVENTS.findIndex((e) => e.course === ci);
      T0.startRound(T0.defFor('tour', ev));
      for (let i = 0; i < 50 && G.loadingCourse; i++) await wait(100);
      for (let f = 0; f < 400; f++) T0.tick(1 / 60, false);
      const t0 = Date.now(); for (let f = 0; f < 60; f++) T0.tick(1 / 60, true); ms[T0.E.COURSES[ci].key] = +((Date.now() - t0) / 60).toFixed(2);
      for (let s = 0, f = 0; s < 4 && f < 20000; f++) { if (G.mode === 'aim') { if (T0.E.CLUBS[G.club].empty) emptyPick++; T0.takeShot(T0.E.CLUBS[G.club].putter ? 0.5 : 0.9, 0.05, 1); s++; } T0.tick(1 / 60, false); }
    }
    ok('16 real courses: a few shots each with the kids bag, never an empty slot, no errors', !emptyPick && !errs.length, { emptyPick, errs: errs.slice(0, 2).map(String) });
    console.log('cpu ms per frame at the tee (no GL): ' + JSON.stringify(ms));
    // finish an event: results card shows the prize and the speed
    T0.startRound(T0.defFor('tour', 0)); G.scores = [3, 3, 3, 3, 3, 3]; T0.finishRound();
    ok('results card: prize and swing speed lines', vis(w, 'scrResults') && /Prize · Win/.test(d.getElementById('resEarn').textContent) && /Swing speed \+/.test(d.getElementById('resEarn').textContent), d.getElementById('resEarn').textContent);
  }
  // b. a round 13.1 save with upgrades and a half-played round
  {
    const raw = JSON.stringify({ coins: 100, upg: { power: 3, control: 0, spin: 1 }, events: { 0: { best: 24, stars: 2, passed: true } }, daily: {}, stats: { rounds: 12, hio: 0, eagles: 0, birdies: 9, longest: 250 }, settings: { sound: true, units: 'yd', guide: true, perf: false, cam: 'std' }, round: { def: { kind: 'tour', idx: 3, seed: 'tour-3', tier: 2.08, course: 0 }, scores: [4, 4] }, seenHow: true });
    const { w, T, errs } = await boot({ seed: raw, storage: raw });
    await wait(300);
    const S = T.save(), d = w.document;
    ok('13.1 save (seeded before boot): refund 1,265 and (round 15) the kids set', S.coins === 100 + Math.round((150 + 300 + 550 + 150) * 1.1) && S.eq.ss === 75 && vis(w, 'scrNotice') && d.getElementById('nKids').hidden, { coins: S.coins, note: d.getElementById('nText').textContent.slice(0, 80) });
    click(d.getElementById('nKeep')); T.G.manual = true; click(d.getElementById('mContinue')); await wait(100);
    ok('Continue resumes hole 3 (round 15: with the kids clubs)', T.G.holeIdx === 2 && T.E.CLUBS[0].item === 'uskids-ul7-dr' && !errs.length, errs.slice(0, 2).map(String));
  }
  console.log(fails ? fails + ' FAILED' : 'all passed');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.log('CRASH', e.stack); process.exit(2); });
