// Round 32, the screens tester: every menu and screen a player reaches, on a small, a standard and a big iPhone, with a
// mid-career save (money, a few stops open) so the shop, bag and tour look as they do in a real career. For each screen:
// a picture (top, and scrolled to the end when it scrolls), the text checks (overlap, overflow, off-screen), and the words and
// buttons on screen (for the "clear for golfers" reviewers). Walks the shop's every category and brand tab, a club and a ball,
// My Bag and a bag slot, Quick Play, the driving range (screen and a shot), trophies, Settings, How to play, pause, scorecard.
//   node test/qa/screens.js [--site DIR] [--out DIR] [--sizes 375x667,393x852,430x932] [--quick]
// Screens are found by their ids in game.src.html; a screen that has moved or been renamed is reported as "couldn't reach",
// never as a pass. New screens: add a step to STEPS.
'use strict';
const path = require('path'), fs = require('fs');
const Q = require('./qalib.js');
const o = Q.args('qa-screens'), rep = new Q.QAReport('qa-screens', o);
const SIZES = (o.xi('--sizes') || (o.quick ? '393x852' : '375x667,393x852,430x932')).split(',').map((s) => s.split('x').map(Number));

const hideAll = () => { for (const e of document.querySelectorAll('[id^=scr]')) e.hidden = true; };
const STEPS = [
  ['notice', `{ const n = document.getElementById('scrNotice'); if (n && !n.hidden) { const b = n.querySelector('button, .cta'); if (b) b.click(); } }`, false, true],   // a first-bag or update notice over the menu
  ['menu', null],
  ['settings', `document.getElementById('mSet').click()`, true],
  ['settings-close', `{ const b = document.getElementById('mSetClose'); if (b && b.offsetParent) b.click(); }`, false, true],
  ['how-to-play', `document.getElementById('mHow').click()`, true],
  ['tour', `(${hideAll})(); document.getElementById('scrMenu').hidden = false; document.getElementById('mTour').click()`, true],
  ['tour-stop', `{ const c = [...document.querySelectorAll('#scrTour *')].find((x) => getComputedStyle(x).cursor === 'pointer' && /Grey Oaks|Santaluz|Invitational/.test(x.textContent) && x.children.length < 8); if (!c) throw new Error('no stop card'); c.click(); }`, true],
  ['quick-play', `(${hideAll})(); document.getElementById('scrMenu').hidden = false; document.getElementById('mQuick').click()`, true],
  ['trophies', `(${hideAll})(); document.getElementById('scrMenu').hidden = false; document.getElementById('mTrophies').click()`, true],
  ['shop', `(${hideAll})(); document.getElementById('scrMenu').hidden = false; document.getElementById('mShop').click()`, true],
  ['shop-tabs', 'TABS'],
  ['shop-club', `{ (${hideAll})(); document.getElementById('scrMenu').hidden = false; document.getElementById('mShop').click(); const e = [...document.querySelectorAll('#shopList *')].find((x) => getComputedStyle(x).cursor === 'pointer'); if (!e) throw new Error('no shop card'); e.click(); }`, true],
  ['shop-balls', `{ const b = document.getElementById('sBack'); b && b.click(); const t = [...document.querySelectorAll('#shopCats *')].find((x) => /ball/i.test(x.textContent) && x.children.length === 0); if (!t) throw new Error('no ball tab'); t.click(); }`, true],
  ['shop-ball', `{ const e = [...document.querySelectorAll('#shopList *')].find((x) => getComputedStyle(x).cursor === 'pointer'); if (!e) throw new Error('no ball card'); e.click(); }`, true],
  ['bag', `(${hideAll})(); document.getElementById('scrMenu').hidden = false; document.getElementById('mBag').click()`, true],
  ['bag-slot', `{ const e = [...document.querySelectorAll('#bagList *')].find((x) => getComputedStyle(x).cursor === 'pointer'); if (!e) throw new Error('no bag slot'); e.click(); }`, true],
  ['range', `(${hideAll})(); window.__tempo.startRange()`, false, false, true],
  ['range-shot', `{ const T = window.__tempo, G = T.G; T.takeShot(0.95, 0, 1); let n = 0; while (n++ < 900 && G.ball.state !== 'rest') T.tick(1 / 60, false); for (let i = 0; i < 40; i++) T.tick(1 / 60, i === 39); }`, false, false, true],
  ['play-pause', `{ (${hideAll})(); const T = window.__tempo; T.startRound(T.defFor('tour', T.CAR.STOPS[4] ? 4 : 0)); }`, false, false, true],
  ['pause', `document.getElementById('btnPause').click()`, true],
  ['scorecard', `{ document.getElementById('scrPause').hidden = true; window.__tempo.G.paused = false; window.__tempo.showCard(); }`, true],
];

(async () => {
  const { chromium } = require(Q.PW);
  const br = await chromium.launch({ executablePath: fs.existsSync(Q.CHROME) ? Q.CHROME : undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  for (const [w, h] of SIZES) {
    const tag = w + 'x' + h, g = await Q.openGame(o.site, { br, W: w, H: h, dpr: 2 }), pg = g.pg;
    const dir = path.join(o.out, 'img', tag); fs.mkdirSync(dir, { recursive: true });
    // a mid-career player: Grey Oaks open, $40,000, named
    await pg.evaluate(() => { const T = window.__tempo, S = T.save(); S.seenHow = true; S.settings.flyover = false; S.coins = 40000; if (S.career) { S.career.open = 5; S.career.name = 'Taylor Hays'; } T.G.manual = true; T.tick(1 / 60, true); });
    const snap = async (name, where) => {
      await pg.evaluate(() => { const T = window.__tempo; for (let i = 0; i < 20; i++) T.tick(1 / 60, i === 19); });
      await pg.waitForTimeout(200);
      const f = path.join(dir, name + '.png'); await pg.screenshot({ path: f, timeout: 180000 });
      const r = await pg.evaluate(`(${Q.CHECK.toString()})()`); Q.checkFindings(rep, r, where, f);
      rep.cap({ area: 'ui', kind: 'still', where, moment: name + ' (' + r.words + ' words, ' + r.buttons + ' buttons on screen)', file: f, size: tag });
      return r;
    };
    const scrollEnd = () => pg.evaluate(() => { const s = [...document.querySelectorAll('[id^=scr]')].find((e) => !e.hidden && e.scrollHeight > e.clientHeight + 40); if (!s) return false; s.scrollTop = s.scrollHeight; return true; });
    const counts = {};
    for (const [name, js, scroll, quiet, playing] of STEPS) {
      const where = name.replace(/-/g, ' ') + ' @ ' + tag;
      if (name === 'shop-tabs') {
        const tabs = await pg.evaluate(() => [...document.querySelectorAll('#shopCats *, #shopMakers *')].filter((x) => x.children.length === 0 && x.offsetParent && x.textContent.trim()).map((x) => x.textContent.trim()).slice(0, 16));
        for (const [ti, t] of tabs.entries()) {
          const ok = await pg.evaluate((t) => { const x = [...document.querySelectorAll('#shopCats *, #shopMakers *')].find((e) => e.children.length === 0 && e.textContent.trim() === t); if (!x) return false; x.click(); return true; }, t);
          if (!ok) continue; const r = await snap('shop-tab-' + Q.slug(t), 'shop, ' + t + ' tab @ ' + tag); counts['shop:' + t] = r.words;
          if (ti > 14) break;
        }
        continue;
      }
      try { if (js) await pg.evaluate(js); } catch (e) { rep.add('solid', 'fix', 'screen-unreachable', 'couldn\'t reach the ' + name.replace(/-/g, ' ') + ' screen: ' + String(e.message).slice(0, 120), { where }); continue; }
      if (playing) { await pg.waitForFunction(() => !window.__tempo.G.loadingCourse, null, { timeout: 180000 }).catch(() => {}); await pg.evaluate(() => { const T = window.__tempo, G = T.G; let n = 0; while (G.mode !== 'aim' && n++ < 3000) T.tick(1 / 60, false); }); }
      if (quiet) continue;
      const r = await snap(name, where); counts[name] = r.words;
      if (scroll && await scrollEnd()) await snap(name + '-end', name.replace(/-/g, ' ') + ' (scrolled to the end) @ ' + tag);
    }
    rep.metric('words_' + tag, counts);
    if (g.errs.length) rep.add('solid', 'blocker', 'page-errors', g.errs.length + ' page errors on the screens: ' + [...new Set(g.errs)].slice(0, 3).join(' | '), { where: tag });
    await g.close(); console.log(tag, 'done');
  }
  await br.close();
  rep.write();
})().catch((e) => { rep.error(e.stack || e); rep.write(); });
