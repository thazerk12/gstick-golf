// round 16.3: "The Rack" pro shop and bag, and golf balls. Plain Node, nothing to install: node test/shop16_3.js (run build.py first
// only if you also run the browser tests; this one boots game.js itself with test/stubdom14.js).
// 1. bag.js: the ball shelf (Range Ball first and free, priced in order, the U.S. Kids Golf 4 the dearest and the best on every stat,
//    every effect small), the Range Ball plays exactly as before, buying and switching balls, a round's snapshot keeps its ball.
// 2. the game: the maker tabs, category chips and cards, a club's page (Stats with a mark for your club, Build, the Buy bar),
//    the Balls shelf and a ball's page, buying the pink 4 and the carry it adds, the bag's range (13 rows, longer clubs fly
//    farther), the ball row, a club's page from the bag, the back buttons, and an old save with no ball.
const path = require('path'), ROOT = path.join(__dirname, '..');
const E = require(path.join(ROOT, 'engine.js')), B = require(path.join(ROOT, 'bag.js')), boot = require('./stubdom14');
let fails = 0;
const ok = (name, cond, info) => { if (!cond) fails++; console.log((cond ? 'ok   ' : 'FAIL ') + name + (info !== undefined ? '  ' + JSON.stringify(info) : '')); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  /* ---------- 1. bag.js ---------- */
  const BL = B.BALLS, top = B.BALL['uskids-4'], gj = B.BALL['tl-prov1x'];
  ok('the shelf: 12 balls (round 27 added the Srixon Soft Feel), Range Ball first and free, printed RANGE', BL.length === 12 && BL[0].id === 'range' && BL[0].coins === 0 && BL[0].look.label === 'RANGE', BL.map((b) => b.name));
  ok('a Vice and a Vice Pro, and the Titleists print Pro V1 and Pro V1x under the name', B.BALL['vice-tour'] && B.BALL['vice-pro'] && B.BALL['tl-prov1'].look.sub === 'Pro V1' && B.BALL['tl-prov1x'].look.sub === 'Pro V1x');
  ok('Chrome Soft arches its name, TaylorMade has putting lines, the Bridgestone B is drawn', B.BALL['cw-chrome-tt'].look.arc && B.BALL['tm-tp5'].look.lines && B.BALL['bs-e6'].look.mark === 'b');
  ok('round 27: the ladder: the pink 4, then the Noodle, then a Bridgestone, in the order the tour opens them', BL[1] === top && BL[2].name === 'Noodle' && /Bridgestone/.test(BL[3].name) && BL.every((b, i) => !i || b.opensAt >= BL[i - 1].opensAt), BL.map((b) => b.opensAt));
  // career round: prices are real dollars for a dozen, and the pink U.S. Kids Golf 4 is a tour prize, not for sale
  ok('round 31: prices climb the shelf ($40 to $360 a dozen), the Range Ball free, the U.S. Kids Golf 4 and the green-jacket Pro V1x tour prizes', BL.every((b, k) => b === top || b === gj || b === BL[0] || (b.coins >= 40 && b.coins <= 360 && (k < 3 || BL[k - 1] === top || b.coins >= BL[k - 1].coins))) && BL[BL.length - 1] === gj && top.prize === 'tn-junior-pga' && gj.prize === 'masters' && !top.coins && !gj.coins, BL.map((b) => b.coins));
  ok('round 16.3.1: the pink ball is called U.S. Kids Golf, with the 4 still printed on it', top.name === 'U.S. Kids Golf' && top.look.no === '4' && top.id === 'uskids-4');
  ok('round 27: the green-jacket Pro V1x is the best on every stat', BL.every((b) => b === gj || (gj.fx.carryMul > b.fx.carryMul && gj.fx.spinMul > b.fx.spinMul && gj.fx.devMul < b.fx.devMul && gj.fx.puttDevMul < b.fx.puttDevMul)));
  ok('round 27: the pink 4 is still a good ball: better than the Range Ball on every stat, and straighter than the distance balls', top.fx.carryMul > 1 && top.fx.spinMul > 1 && top.fx.devMul < 1 && top.fx.puttDevMul < 1 && ['tm-noodle', 'bs-e6', 'srixon-softfeel'].every((id) => B.BALL[id].fx.devMul > top.fx.devMul || B.BALL[id].fx.puttDevMul > top.fx.puttDevMul));
  ok('round 27: each step up the ladder is a little better at spin or distance than the one before', BL.every((b, i) => i < 2 || b.fx.carryMul > BL[i - 1].fx.carryMul || b.fx.spinMul > BL[i - 1].fx.spinMul), BL.map((b) => [b.fx.carryMul, b.fx.spinMul]));
  ok('round 27: a Pro V1 is the best you can buy', BL.filter((b) => !b.prize).every((b) => b.id === 'tl-prov1' || (b.fx.carryMul <= B.BALL['tl-prov1'].fx.carryMul && b.fx.spinMul <= B.BALL['tl-prov1'].fx.spinMul)));
  ok('the pink 4: pink, blue name and 4, a flag; no other marks', top.look.base === '#f0a3cb' && top.look.text === top.look.num && top.look.no === '4' && top.look.flag === true);
  ok('ball effects stay small (carry 2.5% at most, spin within 7%, straighter and truer by 5.5% at most)', BL.every((b) => Math.abs(b.fx.carryMul - 1) <= 0.025 && Math.abs(b.fx.spinMul - 1) < 0.07 && b.fx.devMul >= 0.945 && b.fx.puttDevMul >= 0.945));
  { const eq = B.kidsEq(), plain = B.SLOTS.map((s) => { const c = B.slotClub(eq, s); return c ? B.clubFx(c, eq.ss) : null; });
    ok('the Range Ball plays exactly as before (same club numbers)', JSON.stringify(B.bagSpec(eq)) === JSON.stringify(plain));
    const s = { coins: 3500, eq };
    ok('the pink 4 can\'t be bought: win it on the tour', B.buyBall(s, 'uskids-4') === 'Win it on the tour' && s.coins === 3500 && B.ballOf(eq).id === 'range');
    s.coins = 362; ok('round 31: only money stands between you and a Pro V1, from the start', B.ballOpen(s, 'tl-prov1') && B.ballOpen(s, 'range'));
    ok('not enough money after a Pro V1 ($360 a dozen, you have $362 then $2)', B.buyBall(s, 'tl-prov1') === null && s.coins === 2 && B.buyBall(s, 'tm-tp5') === 'Not enough money');
    ok('won on the tour: the pink 4 is yours and goes in play', B.giveBall(eq, 'uskids-4') && B.useBall(eq, 'uskids-4') === null && B.ballOf(eq) === top);
    const dr = B.bagSpec(eq)[0], dr0 = plain[0];
    ok('the pink 4 adds its carry, spin and straightness to every club', Math.abs(dr.carryMul / dr0.carryMul - top.fx.carryMul) < 1e-9 && dr.spinMul > dr0.spinMul && dr.devMul < dr0.devMul, [dr.carryMul / dr0.carryMul]);
    ok('and to the putter (truer roll)', B.bagSpec(eq)[B.PT].puttDevMul < plain[B.PT].puttDevMul);
    ok('a round snapshot keeps the ball', B.snapshot(eq).ball === 'uskids-4');
    ok('switch back to the Range Ball (always yours), and buying an owned ball is free', B.useBall(eq, 'range') === null && B.ballOf(eq).id === 'range' && B.buyBall(s, 'uskids-4') === null && s.coins === 2);
    ok('round 27: the green-jacket Pro V1x can only be won', B.buyBall(Object.assign({}, s, { coins: 1e6, career: { open: 15 } }), 'tl-prov1x') === 'Win it on the tour');
    ok('a ball you don\'t own can\'t be put in play', B.useBall(eq, 'vice-pro') === 'Not yours yet'); }

  /* ---------- 2. the game ---------- */
  { const r = boot({}); await wait(100); const T = r.T, S = T.save();
    r.byId.nKeep.click(); S.coins = 6000; r.byId.mShop.click();
    ok('round 31: the shop opens on drivers from every brand (All first), in their steps', !r.byId.scrShop.hidden && r.byId.shopMakers.children.length === 6 && r.byId.shopMakers.children[0].textContent === 'All' && r.byId.shopMakers.children[0].className.indexOf('on') >= 0 && r.byId.shopList.querySelectorAll('.rk-h').length === 1 && r.byId.shopList.querySelectorAll('.r35-step').length === 4, r.byId.shopList.querySelectorAll('.rk-h').map((e) => e.textContent));
    const cards = r.byId.shopList.querySelectorAll('.citem');
    ok('cards (round 35): a picture, a name, plain chips against your club and a price each, no bars', cards.length > 15 && cards.every((c) => c.querySelectorAll('IMG').length === 1 && /r35-chip /.test(c.innerHTML) && !/r35-bars|rk-bars/.test(c.innerHTML) && /rk-price/.test(c.innerHTML)), cards.length);
    const driverCard = cards.find((c) => /Driver/.test(c.textContent)); driverCard.dispatch('click', { target: driverCard });
    { const nb = r.byId.shopClub.querySelectorAll('.chip').find((c) => /All the numbers/.test(c.textContent)); ok('round 35: the page leads with chips; the numbers wait behind All the numbers', /r35-chip /.test(r.byId.shopClub.innerHTML) && !/r35-bars/.test(r.byId.shopClub.innerHTML) && !!nb); if (nb) nb.click(); }
    ok('a driver\'s page: the case, the maker on the sign, Stats with every bar, and a Buy bar', !r.byId.sCase.hidden && Object.values(B.MAKERS).indexOf(r.byId.sSign.textContent) >= 0 && (r.byId.shopClub.innerHTML.match(/<span>(Distance|Forgiveness|Spin|Height|Shot shaping)<\/span>/g) || []).length === 5 && /rk-buybar/.test(r.byId.shopClub.innerHTML));
    ok('the bars mark the driver in your bag (green and red against it, a tick for spin)', /<u class="(up|dn)"|<em style="left:/.test(r.byId.shopClub.innerHTML) && /r35-key/.test(r.byId.shopClub.innerHTML));
    ok('the carry tag compares with your driver, in words', /(longer|shorter) than yours|same as yours/.test(r.byId.shopClub.innerHTML), (r.byId.shopClub.innerHTML.match(/rk-carry">[^<]*<small>[^<]*/) || [])[0]);
    const seg = r.byId.shopClub.querySelectorAll('.rk-seg')[0];
    seg.children[1].click();
    ok('Build shows the shaft and grip, and no flex (round 31)', /Shaft/.test(r.byId.shopClub.innerHTML) && /Grip/.test(r.byId.shopClub.innerHTML) && !/>Flex/.test(r.byId.shopClub.innerHTML) && r.byId.shopClub.querySelectorAll('select').length >= 2);
    const loftRow = r.byId.shopClub.querySelectorAll('.chips')[0], before = r.byId.shopClub.innerHTML;
    if (loftRow && loftRow.children.length > 1) { loftRow.children[loftRow.children.length - 1].click(); ok('a loft chip changes the build (and the page)', r.byId.shopClub.innerHTML !== before && !r.errs.length); }
    r.byId.sBack.click();
    // the Balls shelf
    r.byId.shopCats.children.find((c) => c.textContent === 'Balls').click();
    const balls = r.byId.shopList.querySelectorAll('.citem');
    ok('round 27: Balls: all 12 in ladder order, the pink 4 second and the green-jacket Pro V1x last (both tour prizes), maker tabs hidden', balls.length === 12 && /Range Ball/.test(balls[0].textContent) && /U.S. Kids Golf/.test(balls[1].textContent) && /Tour prize/.test(balls[1].innerHTML) && /Pro V1x/.test(balls[11].textContent) && /Tour prize/.test(balls[11].innerHTML) && r.byId.shopMakers.hidden);
    ok('round 31: a new career sees every ball with its price, none waiting for a stop', !balls.some((b) => /Opens at/.test(b.innerHTML) || b.classList.contains('shut')) && /360/.test(balls[10].innerHTML));
    balls[1].dispatch('click', { target: balls[1] });
    const pinkB = r.byId.shopClub.querySelectorAll('.buy').pop();
    ok('the pink 4\'s page: chips against your ball, and a prize you win (no Buy)', r.byId.sSign.textContent === 'Balls' && /r35-chip up/.test(r.byId.shopClub.innerHTML) && pinkB.disabled && /Win/.test(pinkB.innerHTML));
    const c0 = T.E.CLUBS[0].carry;
    T.Bag.giveBall(S.eq, 'uskids-4'); T.renderShop(); r.byId.shopClub.querySelectorAll('.buy').pop().click();   // as if won on the tour
    ok('won it: Play this ball puts it in play, no money spent, the driver carries farther', T.Bag.ballOf(S.eq).id === 'uskids-4' && S.coins === 6000 && T.E.CLUBS[0].carry > c0 * 1.004 && !r.errs.length, [c0, T.E.CLUBS[0].carry, S.coins]);
    ok('the page now says In play', /In play/.test(r.byId.shopClub.querySelectorAll('.buy').pop().textContent));
    r.byId.sBack.click(); r.byId.sBack.click();
    ok('back from the list goes to the menu', !r.byId.scrMenu.hidden);
    // the bag
    r.byId.mBag.click();
    const rows = r.byId.bagList.children;
    const ballT = rows.find((e) => e.classList.contains('ball'));
    ok('the bag (round 35: tiles): 13 spots and a ball tile that names the pink 4, no yardage boards', rows.length === 14 && ballT && /U.S. Kids Golf/.test(ballT.innerHTML) && !r.byId.bBoards.innerHTML && r.byId.bBoards.hidden);
    const w = rows.filter((e) => !e.classList.contains('empty') && !e.classList.contains('ball') && !e.classList.contains('pt')).map((e) => { const m = e.innerHTML.match(/class="yd">(\d+)/); return m ? +m[1] : null; });
    ok('the tiles run longest club first', w.length > 4 && w.every((v, i) => v != null && (!i || v <= w[i - 1])), w);
    ballT.click();
    ok('the ball row opens the Balls shelf, and back returns to the bag', !r.byId.scrShop.hidden && r.byId.shopList.querySelectorAll('.citem').length === 12);
    r.byId.sBack.click(); ok('(back in the bag)', !r.byId.scrBag.hidden);
    // a club picture with the ink outline draws without errors
    let err = null; try { T.clubShot({ item: 'titleist-t100-irons', slot: '7I', build: {} }, 'back', 300, 3); } catch (e) { err = e.message; }
    ok('a club picture with the ink outline draws', !err, err);
    ok('no errors', !r.errs.length, r.errs.slice(0, 3));
  }
  // an old save (round 16) has no ball: it plays the Range Ball
  { const old = JSON.stringify({ coins: 100, events: {}, stats: { rounds: 3 }, settings: { sound: false, units: 'yd', guide: true }, seenHow: true, eq: Object.assign(B.kidsEq(), { v: 2 }), mig15: true });
    const r = boot({ store: old }); await wait(100);
    ok('an old save with no ball plays the Range Ball, no errors', r.T.Bag.ballOf(r.T.save().eq).id === 'range' && !r.errs.length, r.errs.slice(0, 2)); }

  console.log(fails ? fails + ' failed' : 'all passed');
  process.exit(fails ? 1 : 0);
})();
