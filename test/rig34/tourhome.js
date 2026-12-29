// Round 34: the tour's home screen in the browser. Opens the Tour on a few saves and walks every way in and out of it:
// a stop's page and back, the Full schedule and back, the Trophy Room, My Bag and the Pro Shop coming back to the tour (and to the
// menu when opened from the menu), a live event's Continue, Tee off with no name, and the layout on a small and a wide screen
// (nothing wider than the screen, no text cut off in the hero).
//   node test/rig34/tourhome.js [--site DIR] [--out DIR]
'use strict';
const path = require('path'), fs = require('fs');
const K = require('../kit/lib.js');
const o = K.args('tourhome34');
let fails = 0;
const ok = (name, cond, info) => { if (!cond) fails++; console.log((cond ? 'ok   ' : 'FAIL ') + name + (info !== undefined ? '  ' + JSON.stringify(info) : '')); };
const P18 = [4, 5, 4, 3, 4, 3, 4, 5, 4, 4, 4, 3, 5, 4, 5, 3, 4, 4];
// a career at the Farmers: seven stops played, four won, a rival met, a staff deal
function midCareer(S) {
  const c = S.career, CAR = window.__tempo.CAR; c.first = 'Test'; c.last = 'Player'; c.name = 'Test Player'; c.open = 7; c.log = []; c.earn = 0;
  for (const [id, pos, rel] of [['sned', 1, -3], ['tn-junior-pga', 1, -2], ['legends-junior', 2, 1], ['mason-rudolph', 1, -1], ['grey-oaks', 4, 2], ['santaluz', 1, -4], ['sage-valley', 3, 0]]) {
    c.best[id] = { pos, rel }; c.played[id] = 1; if (pos === 1) c.wins[id] = 1; const pay = CAR.payFor(CAR.stopIdx(id), pos); c.log.push({ s: id, pos, rel, won: pos === 1, pay }); c.earn += pay; }
  c.rival = { met: 3, wins: 2, losses: 1, last: 'sage-valley' }; c.sponsor = { tier: 2, brand: 'taylormade', since: 6, events: 2, earned: 200 }; S.coins = 6840;
}
(async () => {
  const shown = (pg) => pg.evaluate(() => ['scrMenu', 'scrTour', 'scrTrophy', 'scrBag', 'scrShop', 'scrLetter'].find((id) => !document.getElementById(id).hidden) +
    (document.getElementById('scrTour').hidden ? '' : ':' + (!document.getElementById('tourHome').hidden ? 'home' : !document.getElementById('tourEvent').hidden ? 'stop' : 'list')));
  const click = async (pg, sel) => { await pg.evaluate((s) => document.querySelector(s).click(), sel); await pg.waitForTimeout(120); };
  const g = await K.openGame(o.site, { dpr: 1 }), pg = g.pg;
  await pg.evaluate((src) => { const S = window.__tempo.save(); S.seenHow = true; (new Function('S', src))(S); }, '(' + midCareer.toString() + ')(S)');
  await click(pg, '#mTour');
  ok('the Tour opens on its home screen', await shown(pg) === 'scrTour:home');
  const hero = await pg.evaluate(() => document.querySelector('.th-hero').innerText);
  ok('the hero shows the next event, its course, the purse and Tee off', /Farmers Insurance Open/.test(hero) && /Torrey Pines North/.test(hero) && /\$1,800/.test(hero) && /TEE OFF/i.test(hero), hero.slice(0, 120));
  ok('your group has your rival in it', await pg.evaluate(() => /Fowler/.test(document.querySelector('.th-p.rv').innerText)));
  ok('the road shows all 16 stops, 4 trophies and the next stop', await pg.evaluate(() => document.querySelectorAll('.th-node').length === 16 && document.querySelectorAll('.th-node.won').length === 4 && document.querySelectorAll('.th-node.next').length === 1));
  ok('the money list has you on it', await pg.evaluate(() => !!document.querySelector('.th-ml tr.you')));
  // a stop's page and back
  await pg.evaluate(() => document.querySelectorAll('.th-node')[5].click()); await pg.waitForTimeout(120);
  ok('tapping a played stop opens its page', await shown(pg) === 'scrTour:stop' && /Santaluz/.test(await pg.evaluate(() => document.getElementById('tSign').textContent)));
  await click(pg, '#tBack'); ok('Back from a stop goes home', await shown(pg) === 'scrTour:home');
  await pg.evaluate(() => document.querySelectorAll('.th-node')[12].click()); await pg.waitForTimeout(120);
  ok('a locked stop stays home (a toast says why)', await shown(pg) === 'scrTour:home');
  // the full schedule
  await pg.evaluate(() => [...document.querySelectorAll('#tourHome .tr-btn.ghost')].find((b) => /Full schedule/.test(b.textContent)).click()); await pg.waitForTimeout(120);
  ok('Full schedule shows the list of stops', await shown(pg) === 'scrTour:list' && (await pg.evaluate(() => document.querySelectorAll('.tr-stop').length)) === 16);
  await click(pg, '.tr-stop'); ok('a stop from the list opens', await shown(pg) === 'scrTour:stop');
  await click(pg, '#tBack'); ok('Back from it goes to the list', await shown(pg) === 'scrTour:list');
  await click(pg, '#tBack'); ok('Back from the list goes home', await shown(pg) === 'scrTour:home');
  await click(pg, '#tBack'); ok('Back from home goes to the menu', await shown(pg) === 'scrMenu');
  // the trophy room, bag and shop come back to the tour
  await click(pg, '#mTour'); await click(pg, '.th-case'); ok('the trophy case opens the Trophy Room', await shown(pg) === 'scrTrophy');
  await click(pg, '#yBack'); ok('Back from it comes to the tour', await shown(pg) === 'scrTour:home');
  await pg.evaluate(() => document.querySelectorAll('.th-gb')[0].click()); await pg.waitForTimeout(120); ok('My Bag opens', await shown(pg) === 'scrBag');
  await click(pg, '#bBack'); ok('Back from My Bag comes to the tour', await shown(pg) === 'scrTour:home');
  await pg.evaluate(() => document.querySelectorAll('.th-gb')[1].click()); await pg.waitForTimeout(120); ok('the Pro Shop opens', await shown(pg) === 'scrShop');
  await click(pg, '#sBack'); ok('Back from the Pro Shop comes to the tour', await shown(pg) === 'scrTour:home');
  await click(pg, '#tBack'); await click(pg, '#mBag'); await click(pg, '#bBack'); ok('My Bag from the menu still goes back to the menu', await shown(pg) === 'scrMenu');
  await click(pg, '#mTrophy'); await click(pg, '#yBack'); ok('the Trophy Room from the menu still goes back to the menu', await shown(pg) === 'scrMenu');
  // a live event: Continue and where you stand
  await pg.evaluate((P18) => { const T = window.__tempo, S = T.save(), CAR = T.CAR, c = S.career; c.open = 8; const ev = c.ev = CAR.startEvent(8, 'rig34', 'normal'); ev.pars = P18; ev.you = [P18.map((p, k) => p + (k % 6 === 0 ? 1 : 0))]; ev.r = 1; }, P18);
  await click(pg, '#mTour');
  const live = await pg.evaluate(() => document.querySelector('.th-hero').innerText);
  ok('an event under way shows Continue, round 2 and where you stand', /U\.S\. Open/.test(live) && /Continue · round 2/i.test(live) && /after round 1/.test(live), live.replace(/\s+/g, ' ').slice(0, 200));
  // no name yet: Tee off opens the stop's page with the name boxes
  await pg.evaluate(() => { const c = window.__tempo.save().career; c.ev = null; c.name = ''; delete c.first; delete c.last; });
  await click(pg, '#tBack'); await click(pg, '#mTour'); await click(pg, '.th-go');
  ok('with no name, Tee off asks for it on the stop page', await shown(pg) === 'scrTour:stop' && await pg.evaluate(() => document.querySelectorAll('#tourEvent .tr-name input').length === 2));
  // layout: nothing wider than the screen, the hero's numbers not cut off, on a small and a wide screen
  for (const [W, H] of [[360, 640], [393, 852], [820, 1180]]) {
    await pg.setViewportSize({ width: W, height: H }); await click(pg, '#tBack'); await click(pg, '#tBack'); await click(pg, '#mTour'); await pg.waitForTimeout(200);
    const L = await pg.evaluate(() => { const s = document.getElementById('scrTour'), bad = [];
      for (const e of document.querySelectorAll('#tourHome *')) { const r = e.getBoundingClientRect(); if (r.width && (r.right > innerWidth + 1 || r.left < -1)) bad.push(e.className || e.tagName); }
      const cut = [...document.querySelectorAll('.th-facts b, .th-cols b, .th-perks b')].filter((b) => b.scrollWidth > b.clientWidth + 1).map((b) => b.textContent);
      return { wide: s.scrollWidth > s.clientWidth + 1, bad: bad.slice(0, 5), cut }; });
    ok(W + 'x' + H + ': nothing runs off the screen', !L.wide && !L.bad.length, L.bad);
    ok(W + 'x' + H + ': no number in the hero, standing or sponsor is cut off', !L.cut.length, L.cut);
    if (o.out) { const h = await pg.evaluate(() => document.getElementById('scrTour').scrollHeight); await pg.setViewportSize({ width: W, height: Math.min(h, 4000) }); await pg.waitForTimeout(150); await pg.screenshot({ path: path.join(o.out, 'img', 'tourhome_' + W + '.png') }); }
  }
  ok('no page errors', !g.errs.length, g.errs.slice(0, 3));
  await g.close();
  console.log(fails ? fails + ' FAILED' : 'all passed');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.log('ERR', e); process.exit(1); });
