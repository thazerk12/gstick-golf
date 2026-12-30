// round 8: the ten-event tour, an 18-hole card and round 7 saves. OUT=dir node test/tour8.js
const { chromium } = require('playwright'), path = require('path'), OUT = process.env.OUT || '.';
(async () => {
  const br = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  let fails = 0; const ok = (n, c, x) => { if (!c) fails++; console.log((c ? 'ok   ' : 'FAIL ') + n + (x === undefined ? '' : '  ' + JSON.stringify(x))); };
  const open = async (save, w) => {
    const pg = await (await br.newContext({ viewport: { width: w || 393, height: 852 }, hasTouch: true })).newPage(); pg.errs = []; pg.on('pageerror', (e) => pg.errs.push(e.message));
    await pg.route(/^https?:/, (r) => /three\.min/.test(r.request().url()) ? r.fulfill({ path: path.join(__dirname, '../three.min.js'), contentType: 'application/javascript' }) : r.abort());
    if (save) await pg.addInitScript((s) => { localStorage.setItem('gstick-beta1-wiped', 'test'); for (const k of s.keys) localStorage.setItem(k, JSON.stringify(s.v)); }, save);
    await pg.goto('file://' + path.join(__dirname, '../tempo-golf.html')); await pg.waitForFunction(() => window.__tempo && window.__tempo.G.mode === 'menu', null, { timeout: 60000 }); return pg;
  };
  const K = [require('fs').readFileSync(path.join(__dirname, '../game.js'), 'utf8').match(/SAVE_KEY = '([^']+)'/)[1]];
  const base = { coins: 777, upg: { power: 2, control: 1, spin: 0 }, events: {}, daily: {}, round: null, seenHow: true, stats: { rounds: 9 }, settings: { sound: true, units: 'yd', guide: true } };
  // fresh
  let pg = await open(null);
  await pg.click('#mTour'); await pg.screenshot({ path: OUT + '/tour_fresh.png' });
  let ev = await pg.$$eval('.ev', (a) => a.map((b) => ({ t: b.innerText.replace(/\s+/g, ' '), off: b.disabled }))); ok('ten events', ev.length === 10, ev.length); ok('open at first: Augusta and event 1', ev.filter((e) => !e.off).length === 2, ev.filter((e) => !e.off).map((e) => e.t)); ok('no errors', !pg.errs.length, pg.errs);
  // round 7 save: events 1-8 passed in the old numbering, a round of old event 6 (idx 5) half played
  const evs = {}; for (let i = 0; i < 8; i++) evs[i] = { best: 22, stars: 2, passed: true };
  pg = await open({ keys: K, v: Object.assign({}, base, { events: evs, round: { def: { kind: 'tour', idx: 5, seed: 'tour-5', tier: 1 + 5 * 0.36, course: 0 }, scores: [4, 4] } }) });
  const m = await pg.evaluate(() => ({ coins: document.getElementById('mCoins').textContent, stars: document.getElementById('mStars').textContent, tour: document.getElementById('mTourSub').textContent, cont: document.getElementById('mContinueSub').textContent, save: window.__tempo.save() }));
  ok('old save read', m.coins === '777' && m.save.upg.power === 2 && Object.keys(m.save.events).length === 8, { coins: m.coins, stars: m.stars, tour: m.tour, cont: m.cont });
  await pg.click('#mTour'); ev = await pg.$$eval('.ev', (a) => a.map((b) => !b.disabled)); ok('old progress keeps its events open', JSON.stringify(ev) === JSON.stringify([true, true, true, true, true, false, false, false, false, false]), ev); await pg.screenshot({ path: OUT + '/tour_old.png' });
  await pg.click('[data-back]:visible'); await pg.click('#mContinue');
  const fin = await pg.evaluate(() => { const T = window.__tempo, G = T.G; const r = { idx: G.holeIdx, course: G.hole.courseKey }; G.manual = true; G.scores = G.round.holes.map((h) => h.par); T.finishRound(); r.ev = document.getElementById('resEvent').textContent; r.verdict = document.getElementById('resVerdict').textContent; r.next = document.getElementById('resNext').hidden; return r; });
  ok('a half-played dropped event finishes', fin.idx === 2 && fin.course === 'meadow', fin); await pg.click('#resNext'); ok('next event after it', (await pg.evaluate(() => window.__tempo.G.def.idx)) === 6); ok('no errors', !pg.errs.length, pg.errs);
  // Augusta: 18 holes, card, result, continue
  for (const w of [360, 393]) {
    pg = await open({ keys: K, v: Object.assign({}, base, { round: { def: { kind: 'tour', idx: 24, seed: 'tour-24', tier: 6, course: 4 }, scores: [4, 5, 3, 3, 6, 3, 4, 7, 4, 4, 5] } }) }, w);
    await pg.click('#mContinue'); const a = await pg.evaluate(() => { const G = window.__tempo.G; G.manual = true; return { n: G.round.holes.length, par: G.round.par, i: G.holeIdx, hpar: G.hole.par }; }); ok('Augusta resumes on 12', a.n === 18 && a.par === 72 && a.i === 11 && a.hpar === 3, a);
    await pg.evaluate(() => window.__tempo.showCard()); await pg.waitForTimeout(300); await pg.screenshot({ path: OUT + '/card18_' + w + '.png' });
    const wd = await pg.evaluate(() => { const t = document.getElementById('cardTable'), c = t.parentElement; return [t.scrollWidth, c.clientWidth, t.getBoundingClientRect().right <= innerWidth]; }); ok('card fits ' + w, wd[0] <= wd[1] + 1 && wd[2], wd);
    const r = await pg.evaluate(() => { const T = window.__tempo; T.G.scores = T.G.round.holes.map((h) => h.par); T.finishRound(); return { v: document.getElementById('resVerdict').textContent, e: document.getElementById('resEvent').textContent, next: document.getElementById('resNext').hidden, s: T.save().events[24] }; }); ok('Augusta result', r.s.passed && r.next, r); await pg.waitForTimeout(300); await pg.screenshot({ path: OUT + '/res18_' + w + '.png' }); ok('no errors', !pg.errs.length, pg.errs);
  }
  console.log(fails ? fails + ' FAILED' : 'all passed'); await br.close(); process.exit(fails ? 1 : 0);
})();
