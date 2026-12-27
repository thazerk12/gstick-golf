// career round: the Pro Shop and My Bag in plain words (Taylor, Dec 27). Plain Node, nothing to install: node test/shop_plain.js
// 1. bag.js: about three shafts a club with every flex kept, two or three grips a maker, old saves' dropped parts still play, carry on
//    the real speed scale (TrackMan tour averages), forgiving low-spin kids clubs, fit words, perks and the Good fit check.
// 2. the game: no mph on the shop, bag or menu; cards lead with a perk and some say Good fit; a club's page shows your bag's
//    yardage ladder with the new club in it; shaft list short; lofts behind Details; every card's page and Build open cleanly.
const path = require('path'), ROOT = path.join(__dirname, '..');
const E = require(path.join(ROOT, 'engine.js')), B = require(path.join(ROOT, 'bag.js')), boot = require('./stubdom14');
let fails = 0;
const ok = (name, cond, info) => { if (!cond) fails++; console.log((cond ? 'ok   ' : 'FAIL ') + name + (info !== undefined ? '  ' + JSON.stringify(info) : '')); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const flexSet = (ids) => { const o = new Set(); for (const id of ids) for (const k of Object.keys(B.SHAFT[id].flexes)) o.add(Math.round(B.SHAFT[id].flexes[k].flex)); return o; };
// all the text an element shows (the stub DOM keeps a button's text apart from its html)
const textOf = (e) => (e._text || '') + (e._html || '').replace(/<[^>]*>/g, ' ') + e.children.map(textOf).join(' ');

(async () => {
  /* ---------- 1. bag.js ---------- */
  { let n = 0, sum = 0, max = 0, lost = [], badFirst = [], before = new Set(), after = new Set();
    for (const h of B.HEADS) { if (h.hidden) continue; for (const sl of h.slots) {
      const old = B.shaftsFor(h, sl), all = old.stock.concat(old.more.map((s) => s.id)), list = B.shopShafts(h, sl).map((o) => o.id);
      all.forEach((i) => before.add(i)); list.forEach((i) => after.add(i));
      n++; sum += list.length; max = Math.max(max, list.length);
      if (list[0] !== h.shafts[0]) badFirst.push(h.id);
      if (h.kind !== 'putter' && h.kind !== 'wedge') { const F = flexSet(list); for (const f of flexSet(all)) if (!F.has(f)) lost.push(h.id + ':' + f); }
    } }
    ok('shafts: about three a club (at most 5, under 4 on average)', max <= 5 && sum / n < 4, { avg: +(sum / n).toFixed(2), max });
    ok('shafts: far fewer on offer in the shop (' + before.size + ' before, ' + after.size + ' now)', after.size < before.size * 0.6, [before.size, after.size]);
    ok('shafts: the stock shaft comes first and is free', !badFirst.length && B.HEADS.every((h) => h.hidden || B.shaftPrice(h, h.shafts[0]) === 0), badFirst.slice(0, 3));
    ok('shafts: every flex the full list had is still on offer for every club', !lost.length, lost.slice(0, 5));
    const gts = B.HEAD['titleist-gts2-dr'], l = B.shopShafts(gts, 'DR');
    ok('a GTS2 driver: its stock Tensei 1K Blue, one higher and one lower', l[0].id === 'tensei-1k-blue' && l.some((o) => o.why === 'higher') && l.some((o) => o.why === 'lower'), l);
    ok('a shaft you own stays on the list', B.shopShafts(gts, 'DR', 'fujikura-ventus-white-4').some((o) => o.id === 'fujikura-ventus-white-4' && o.why === 'yours')); }
  { const per = {}, swing = B.shopGrips(B.HEAD['titleist-gts2-dr']), put = B.shopGrips(B.HEAD['lab-df3']);
    for (const g of swing.concat(put)) { const k = g.maker + '/' + g.kind; per[k] = (per[k] || 0) + 1; }
    ok('grips: two or three a maker (stock aside), ' + (swing.length + put.length) + ' in all (45 before)', Object.values(per).every((v) => v <= 3) && swing.length + put.length < 30, per);
    ok('a grip you own stays on the list', B.shopGrips(B.HEAD['titleist-gts2-dr'], 'golfpride-z-grip').some((g) => g.id === 'golfpride-z-grip')); }
  // an old save's club with a shaft and grip the shop no longer offers still plays them
  { const eq = B.kidsEq(); eq.ss = 95;
    const uid = B.buy({ coins: 1e6, eq, stats: { rounds: 0 } }, 'titleist-gts2-dr', ['DR'], 'fujikura-ventus-white-4', 'S', { gr: 'golfpride-z-grip', gc: B.GRIP['golfpride-z-grip'].colors[0].k });
    const c = B.slotClub(eq, 'DR'), fx = B.clubFx(c, eq.ss), plain = B.clubFx(Object.assign({}, c, { shaft: 'tensei-1k-blue', gr: null }), eq.ss);
    ok('old save: a dropped shaft and grip still build and play (their numbers, their look)', uid === null && c.shaft === 'fujikura-ventus-white-4' && fx.vis.shaft === 'fujikura-ventus-white-4' && fx.vis.grip.base === B.GRIP['golfpride-z-grip'].colors[0].base && fx.spinMul !== plain.spinMul, [fx.spinMul, plain.spinMul]); }
  // carry on the real scale: TrackMan PGA Tour driver 113 mph -> 275 yd, LPGA 94 mph -> 218 yd; 105 mph is the game's 245
  ok('driver carry by speed: 245 yd at 105, about 275 at 113 and 218 at 94 (TrackMan tour averages)', Math.abs(B.driverYd(105) - 245) < 0.5 && Math.abs(B.driverYd(113) - 275) < 8 && Math.abs(B.driverYd(94) - 218) < 8, [94, 105, 113].map((v) => Math.round(B.driverYd(v))));
  // LPGA 7 iron: 76 mph club speed carries 141 yd, the PGA Tour's 90 mph 172 yd: 82% at 84% of the speed (a 105 mph player x 0.844 = 88.6 mph)
  ok('a 7 iron scales like the tour averages (82% of the carry at 84% of the speed, within 3%)', Math.abs(B.speedMul('7I', 105 * 76 / 90) - 141 / 172) < 0.03, B.speedMul('7I', 105 * 76 / 90));
  { const kid = B.HEAD['uskids-ul7-dr'], adult = B.HEAD['titleist-gts2-dr'];
    const k = (ss) => E.BASE[0].carry * B.clubFx({ item: kid.id, slot: 'DR', shaft: 'uskids-k', flex: 'K' }, ss).carryMul;
    const a = (ss) => E.BASE[0].carry * B.clubFx({ item: adult.id, slot: 'DR', shaft: adult.shafts[0], flex: null }, ss).carryMul;
    ok('kids driver at 75: about what an adult club carries at that speed (150-165 yd)', k(75) > 150 && k(75) < 165 && Math.abs(k(75) - a(75)) < 12, [k(75), a(75)].map(Math.round));
    ok('past 75 the kids clubs fall behind: at 90 an adult driver is 15+ yd longer', a(90) - k(90) > 15, [k(90), a(90)].map(Math.round));
    const kf = B.clubFx({ item: kid.id, slot: 'DR', shaft: 'uskids-k', flex: 'K' }, 75);
    const adults = B.HEADS.filter((h) => h.slots[0] === 'DR' && h.maker !== 'uskids' && h.maker !== 'house').map((h) => B.clubFx({ item: h.id, slot: 'DR', shaft: h.shafts[0], flex: null }, 75));
    ok('kids driver: straighter than every adult driver, curves less, keeps more on a mishit', adults.every((f) => kf.devMul < f.devMul && kf.curveMul < f.curveMul) && kf.mishitKeep >= 0.95, [kf.devMul, kf.curveMul, kf.mishitKeep]);
    const k8 = B.clubFx({ item: 'uskids-ul7-8i', slot: '8I', shaft: 'uskids-k', flex: 'K' }, 75), kp = B.clubFx({ item: 'uskids-ul7-pw', slot: 'PW', shaft: 'uskids-k', flex: 'K' }, 75);
    ok('kids clubs spin less than a plain adult club (driver, 8 iron, PW)', kf.spinMul < 1 && k8.spinMul < 1 && kp.spinMul < 1, [kf.spinMul, k8.spinMul, kp.spinMul]); }
  ok('flex fit in plain words: Fits you, Too stiff, Too soft', B.fitInfo(1, 77).text === 'Fits you' && B.fitInfo(4, 77).text === 'Too stiff' && B.fitInfo(0, 100).text === 'Too soft');
  { const kids = B.kidsEq(), fx = (id, sl) => B.clubFx({ item: id, slot: sl, shaft: B.HEAD[id].shafts[0], flex: null }, 105);
    ok('perks: the kids driver is built for a beginner, a max driver is straighter on misses, an LS driver flies lower', B.perks(fx('uskids-ul7-dr', 'DR'), B.HEAD['uskids-ul7-dr'], 'DR')[0] === 'Built for a beginner’s swing'
      && B.perks(fx('ping-g440max-dr', 'DR'), B.HEAD['ping-g440max-dr'], 'DR').indexOf('Straighter on misses') >= 0 && B.perks(fx('taylormade-qi4dls-dr', 'DR'), B.HEAD['taylormade-qi4dls-dr'], 'DR').indexOf('Lower, boring flight') >= 0);
    const g = B.goodFit(kids, B.HEAD['ping-g440max-dr'], 'DR'), t = B.goodFit(kids, B.HEAD['titleist-620mb-irons'], '7I');
    ok('Good fit at a beginner\'s swing: an easy-to-hit driver that goes farther yes (with its reason), tour blades no', g.ok && /farther than your driver/.test(g.why) && !t.ok, g.why); }

  /* ---------- 2. the game ---------- */
  { const r = boot({}); await wait(100); const T = r.T, S = T.save();
    r.byId.nKeep.click(); S.coins = 9000;
    const noMph = [];
    const check = (where, el) => { if (/mph/i.test(textOf(el))) noMph.push(where); };
    T.renderMenu && T.renderMenu();
    ok('menu: the Bag line shows the driver\'s carry, no mph', /driver \d+ yd/.test(r.byId.mBagSub.textContent) && !/mph/.test(r.byId.mBagSub.textContent), r.byId.mBagSub.textContent);
    r.byId.mBag.click();
    ok('My Bag: "Your driver 156 yd", flex bands in yards', /Your driver/.test(r.byId.bSpeed.innerHTML) && /156/.test(r.byId.bSpeed.innerHTML) && /151–180/.test(r.byId.bFlex.innerHTML), r.byId.bSpeed.innerHTML);
    check('bag', r.byId.bagMain); check('bag head', r.byId.bSpeedRow);
    const rows = r.byId.bagList.children; rows[0].dispatch('click', { target: rows[0] }); check('bag club', r.byId.bagClub);
    ok('a bag club page says how the flex fits in words', /Fits you|Too soft|Too stiff/.test(textOf(r.byId.bagClub)));
    r.byId.bBack.click(); r.byId.bBack.click();
    r.byId.mShop.click();
    const cards = r.byId.shopList.querySelectorAll('.citem');
    ok('cards lead with what the club does for you, and some say Good fit for you', cards.every((c) => /rk-perk/.test(c.innerHTML)) && cards.some((c) => /Good fit for you/.test(c.innerHTML)), cards.length);
    check('shop list', r.byId.shopList);
    const g440 = (() => { r.byId.shopMakers.children.find((c) => c.textContent === 'PING').click(); return r.byId.shopList.querySelectorAll('.citem').find((c) => /G440 MAX Driver/.test(c.textContent)); })();
    g440.dispatch('click', { target: g440 });
    const yl = r.byId.shopClub.querySelectorAll('.rk-yl')[0];
    const ys = yl ? (yl.innerHTML.match(/<b>(\d+)<\/b>/g) || []).map((t) => +t.replace(/\D/g, '')) : [];
    ok('a club\'s page: your bag\'s yardages, longest first, with the new driver in its place (gold row)', yl && /rk-yr new/.test(yl.innerHTML) && ys.length === 6 && ys.every((v, i) => !i || v <= ys[i - 1]), ys);
    ok('the page says why it\'s a good fit', /rk-goodnote/.test(r.byId.shopClub.innerHTML) && /farther than your driver/.test(r.byId.shopClub.innerHTML));
    check('club stats', r.byId.shopClub);
    r.byId.shopClub.querySelectorAll('.rk-seg')[0].children[1].click();
    const chipsTxt = () => r.byId.shopClub.querySelectorAll('.chip').map((c) => c.textContent);
    const shaftChips = chipsTxt().filter((t) => /^(Stock|Higher flight|Lower flight|More flexes|Upgrade|Yours) · /.test(t));
    ok('Build: a short shaft list (3 to 5), stock first', shaftChips.length >= 3 && shaftChips.length <= 5 && /^Stock/.test(shaftChips[0]), shaftChips);
    ok('Build: lofts and shaft weights hidden until Show details', !chipsTxt().some((t) => /°$| g( ·|$)/.test(t)) && chipsTxt().some((t) => /Show details/.test(t)), chipsTxt().slice(0, 12));
    check('club build', r.byId.shopClub);
    r.byId.shopClub.querySelectorAll('.chip').find((c) => /Show details/.test(c.textContent)).click();
    ok('Show details: the loft choices and weights appear', chipsTxt().some((t) => /^\d+(\.\d)?°$/.test(t)) && chipsTxt().some((t) => / g( ·|$)/.test(t)), chipsTxt().filter((t) => /°| g/.test(t)).slice(0, 6));
    // an iron set: one gold row per club in the make-up
    r.byId.sBack.click();
    r.byId.shopCats.children.find((c) => c.textContent === 'Irons').click();
    const ic = r.byId.shopList.querySelectorAll('.citem').find((c) => /G440 Irons/.test(c.textContent)); ic.dispatch('click', { target: ic });
    const yl2 = r.byId.shopClub.querySelectorAll('.rk-yl')[0];
    ok('an iron set\'s page: one gold row per club it would put in the bag', yl2 && (yl2.innerHTML.match(/rk-yr new/g) || []).length >= 5, (yl2 && yl2.innerHTML.match(/rk-yr new/g) || []).length);
    // every card in every category and maker opens its page and Build without errors, and with no mph
    r.byId.sBack.click();
    let pages = 0;
    for (const cat of r.byId.shopCats.children) { if (cat.textContent === 'Balls' || cat.textContent === 'Earlier models') continue; cat.click();
      for (const m of r.byId.shopMakers.children) { m.click();
        const list = r.byId.shopList.querySelectorAll('.citem');
        for (let i = 0; i < list.length; i++) { const c = r.byId.shopList.querySelectorAll('.citem')[i]; c.dispatch('click', { target: c }); pages++;
          check('page ' + i, r.byId.shopClub); r.byId.shopClub.querySelectorAll('.rk-seg')[0].children[1].click(); check('build ' + i, r.byId.shopClub); r.byId.sBack.click(); } } }
    ok('every club page and its Build open cleanly (' + pages + ' pages), no errors', pages > 150 && !r.errs.length, r.errs.slice(0, 2));
    ok('no mph anywhere on the shop, bag or menu', !noMph.length, noMph.slice(0, 5));
  }
  // an old save that owns a club with a shaft and grip the shop dropped: it loads, the bag page lists them, the engine plays them
  { const eq = Object.assign(B.kidsEq(), { v: 2 });
    eq.inv.push({ uid: 'c99', item: 'titleist-gts2-dr', slot: 'DR', shaft: 'fujikura-ventus-white-4', flex: 'R', paid: 600, at: 0, from: 'shop', gr: 'golfpride-z-grip', gc: B.GRIP['golfpride-z-grip'].colors[0].k }); eq.bag.DR = 'c99';
    const store = JSON.stringify({ coins: 100, usd: true, events: {}, stats: { rounds: 3 }, settings: { sound: false, units: 'yd', guide: true }, seenHow: true, eq, migratedV2: true, mig15: true });
    const r = boot({ store }); await wait(100); const T = r.T;
    ok('old save with a dropped shaft and grip: loads, the engine plays them', T.E.CLUBS[0].item === 'titleist-gts2-dr' && T.E.CLUBS[0].vis && T.E.CLUBS[0].vis.shaft === 'fujikura-ventus-white-4' && !r.errs.length, r.errs.slice(0, 2));
    r.byId.mBag.click(); const rows = r.byId.bagList.children; rows[0].dispatch('click', { target: rows[0] });
    const txt = r.byId.bagClub.querySelectorAll('.chip').map((c) => c.textContent).join(' | ');
    ok('the bag page lists its shaft as Yours and its grip', /Yours · Fujikura Ventus White/.test(txt) && /Z-Grip/.test(textOf(r.byId.bagClub)) && !r.errs.length, txt.slice(0, 200)); }

  console.log(fails ? fails + ' failed' : 'all passed');
  process.exit(fails ? 1 : 0);
})();
