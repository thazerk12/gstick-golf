// Round 29 visual QA: every screen reachable from the main menu, the HUD in play, pause, scorecard, results, Pro Shop, My Bag,
// career cutscene captions and pro speech cards, patron bubbles. Test file only; changes nothing in the game.
//   node test/rig29/ui.js [--W 390 --H 844 --dpr 3] [--notch 59 --home 34] [--out DIR]
// The phone's safe areas are emulated: every env(safe-area-inset-top / bottom) in the page's CSS is rewritten to the notch and
// home-bar heights (iPhone 15/16 Pro: 59 and 34 pt), so what the phone would push down is pushed down here too.
// Per screen: a screenshot, the layout kit's checks (test/kit/layout.js CHECK: overlap, text overflow, off screen) and a safe-area
// check (visible text, buttons and icons that sit in the top notch band or the bottom home-bar band).
'use strict';
const path = require('path'), fs = require('fs');
const K = require('../kit/lib.js');
const a = process.argv.slice(2), xi = (k, d) => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : d; };
const W = +xi('--W', 390), H = +xi('--H', 844), DPR = +xi('--dpr', 3), NOTCH = +xi('--notch', 59), HOME = +xi('--home', 34);
const OUT = path.resolve(xi('--out', '/tmp/r29/ui')), TAG = W + 'x' + H;
fs.mkdirSync(OUT, { recursive: true });
const src = fs.readFileSync(path.join(K.REPO, 'test/kit/layout.js'), 'utf8');
const CHECK = src.slice(src.indexOf('const CHECK = ') + 'const CHECK = '.length, src.indexOf('\nasync function main')).trim().replace(/;$/, '');

// rewrite env(safe-area-inset-*) everywhere in the CSS
const SAFE = (ins) => {
  const rep = (v) => v.replace(/env\(\s*safe-area-inset-(top|bottom|left|right)\s*(,[^)]*)?\)/g, (m, s) => (ins[s] || 0) + 'px');
  let n = 0;
  const walk = (rules) => { for (const r of rules) { if (r.style && /env\(\s*safe-area/.test(r.style.cssText)) { r.style.cssText = rep(r.style.cssText); n++; } if (r.cssRules) walk(r.cssRules); } };
  for (const s of document.styleSheets) { try { walk(s.cssRules); } catch (e) { } }
  for (const el of document.querySelectorAll('[style*="safe-area"]')) { el.setAttribute('style', rep(el.getAttribute('style'))); n++; }
  return n;
};
// what sits in the notch / home-bar bands: visible elements with their own text, buttons, icons
const BANDS = (o) => {
  const vh = innerHeight, out = [];
  const vis = (el) => { if (!el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return false; let op = 1; for (let e = el; e; e = e.parentElement) op *= +getComputedStyle(e).opacity; return op > 0.15; };
  const name = (el) => (el.id ? '#' + el.id : el.tagName.toLowerCase() + (typeof el.className === 'string' && el.className ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : '')) + (el.id ? '' : (el.closest('[id]') ? ' in #' + el.closest('[id]').id : ''));
  for (const el of document.querySelectorAll('body *')) {
    if (el.tagName === 'CANVAS' || el.closest('svg') && el.tagName !== 'svg') continue;
    const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()), btn = el.tagName === 'BUTTON' || el.getAttribute('role') === 'button', ic = el.tagName === 'svg' || el.tagName === 'IMG';
    if (!own && !btn && !ic) continue;
    if (!vis(el)) continue;
    const r = el.getBoundingClientRect(); if (r.width < 2 || r.height < 2 || r.bottom <= 0 || r.top >= vh) continue;
    // inside a scroller that has been scrolled: content passing under the bars is fine
    let scrolled = false; for (let e = el.parentElement; e; e = e.parentElement) { if (e.scrollTop > 0) { scrolled = true; break; } }
    if (scrolled) continue;
    const top = r.top < o.notch - 0.5 ? Math.round(o.notch - r.top) : 0, bot = r.bottom > vh - o.home + 0.5 ? Math.round(r.bottom - (vh - o.home)) : 0;
    if (top || bot) { if (el.parentElement && out.some((x) => x.node.contains(el))) continue; out.push({ node: el, el: name(el), t: (el.textContent || el.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim().slice(0, 40), into: top ? 'notch ' + top + ' px' : 'home bar ' + bot + ' px', r: [r.left, r.top, r.right, r.bottom].map(Math.round) }); }
  }
  return out.map((x) => { delete x.node; return x; });
};

const res = { W, H, DPR, NOTCH, HOME, screens: [] };
async function main() {
  const E = K.engine(K.REPO);
  const g = await K.openGame(K.REPO, { W, H, dpr: DPR });
  const pg = g.pg; pg.on('dialog', (d) => d.accept());
  const applySafe = async () => {
    const n = await pg.evaluate(`(${SAFE.toString()})(${JSON.stringify({ top: NOTCH, bottom: HOME })})`);
    await pg.setViewportSize({ width: W, height: H - 4 }); await pg.waitForTimeout(150); await pg.setViewportSize({ width: W, height: H }); await pg.waitForTimeout(150);   // the game caches the insets per window size
    const probe = await pg.evaluate(() => { const p = document.getElementById('safeProbe'); return p ? getComputedStyle(p).paddingTop + '/' + getComputedStyle(p).paddingBottom : '?'; });
    console.log('safe-area rules rewritten:', n, 'probe', probe);
  };
  await applySafe();
  const shot = async (name, fn, opt) => {
    opt = opt || {};
    try { if (fn) await fn(); await pg.waitForTimeout(opt.wait || 400); } catch (e) { console.log('step failed', name, e.message.split('\n')[0]); res.screens.push({ name, error: e.message.split('\n')[0] }); return; }
    // a burst of hole rebuilds (the results step) can hold the compositor for a while in SwiftShader: wait for a frame first
    for (let i = 0; i < 40; i++) { const ok = await pg.evaluate(() => new Promise((r) => { let d = false; requestAnimationFrame(() => { d = true; r(true); }); setTimeout(() => { if (!d) r(false); }, 6000); })); if (ok) break; }
    const file = path.join(OUT, TAG + '_' + name + '.png');
    await pg.screenshot({ path: file, timeout: 180000 });
    const chk = await pg.evaluate(`(${CHECK})()`), bands = await pg.evaluate(`(${BANDS.toString()})(${JSON.stringify({ notch: NOTCH, home: HOME })})`);
    res.screens.push({ name, file, overlap: chk.overlap, overflow: chk.overflow, offscreen: chk.offscreen, bands });
    console.log(name, 'overlap', chk.overlap.length, 'overflow', chk.overflow.length, 'off', chk.offscreen.length, 'bands', bands.length);
    fs.writeFileSync(path.join(OUT, 'ui_' + TAG + '.json'), JSON.stringify(res, null, 1));
  };
  const click = (sel) => pg.evaluate((s) => { const e = document.querySelector(s); if (!e) throw new Error('no ' + s); e.click(); }, sel);
  const toMenu = () => pg.evaluate(() => { for (const s of document.querySelectorAll('[id^="scr"]')) s.hidden = s.id !== 'scrMenu'; document.getElementById('mSetBox').hidden = true; });
  const scrollEnd = (id) => pg.evaluate((id) => { const s = document.getElementById(id); s.scrollTop = s.scrollHeight; }, id);
  const tick = (n, draw) => pg.evaluate(({ n, draw }) => { const T = window.__tempo; for (let i = 0; i < n; i++) T.tick(1 / 60, draw && i === n - 1); }, { n, draw: draw !== false });

  // ---- a new player ----
  await pg.waitForTimeout(800);
  await shot('notice-first-bag', async () => { await pg.waitForFunction(() => !document.getElementById('scrNotice').hidden, null, { timeout: 8000 }).catch(() => {}); });
  await pg.evaluate(() => { const b = document.getElementById('nKeep'); if (b && b.offsetParent) b.click(); const T = window.__tempo, S = T.save(); S.seenHow = true; S.settings.flyover = false; T.G.manual = true; T.tick(1 / 60, true); });
  await shot('menu');
  await shot('settings', () => click('#mSet'));
  await shot('settings-end', () => pg.evaluate(() => { const b = document.getElementById('mSetBox'); let s = b; while (s && s.scrollHeight <= s.clientHeight + 2) s = s.parentElement; if (s) s.scrollTop = s.scrollHeight; }));
  await pg.evaluate(() => { const b = document.getElementById('mSetClose'); if (b && b.offsetParent) b.click(); else document.getElementById('mSetBox').hidden = true; });
  await shot('how', () => click('#mHow'));
  await shot('how-end', () => scrollEnd('scrHow'));
  await toMenu();
  await shot('trophies', () => click('#mTrophy'));
  await toMenu();
  await shot('tour', () => click('#mTour'));
  await shot('tour-stop', () => pg.evaluate(() => { const e = [...document.querySelectorAll('#scrTour button, #scrTour [role=button], #scrTour .stop, #scrTour li')].find((x) => x.offsetParent && /Sned|Championship/.test(x.textContent)); if (!e) throw new Error('no stop row'); e.click(); }));
  await toMenu();
  await shot('quickplay', () => click('#mQuick'));
  await toMenu();
  await shot('shop', () => click('#mShop'));
  await shot('shop-club', () => pg.evaluate(() => { const e = [...document.querySelectorAll('#scrShop button.rk-card, #scrShop .citem')].find((x) => x.offsetParent); if (!e) throw new Error('no card'); e.click(); }));
  await shot('shop-club-end', () => scrollEnd('scrShop'));
  await pg.evaluate(() => { const b = document.getElementById('sBack'); if (b) b.click(); });
  await shot('shop-balls', () => pg.evaluate(() => { const b = [...document.querySelectorAll('#scrShop button, #scrShop [role=tab], #scrShop .chip')].find((x) => x.offsetParent && /^\s*balls?\s*$/i.test(x.textContent)); if (!b) throw new Error('no Balls tab: ' + [...document.querySelectorAll('#scrShop button')].filter((x) => x.offsetParent).map((x) => x.textContent.trim().slice(0, 14)).join('|')); b.click(); }));
  await shot('shop-balls-end', () => scrollEnd('scrShop'));
  await toMenu();
  await shot('bag', () => click('#mBag'));
  await shot('bag-slot', () => pg.evaluate(() => { const e = [...document.querySelectorAll('#scrBag *')].find((x) => x.offsetParent && getComputedStyle(x).cursor === 'pointer' && /UL7|Driver/.test(x.textContent) && x.getBoundingClientRect().height > 30); if (!e) throw new Error('no slot'); e.click(); }));
  await shot('bag-slot-end', () => scrollEnd('scrBag'));
  await toMenu();
  await shot('bag-balls', () => pg.evaluate(async () => { document.getElementById('mBag').click(); await new Promise((r) => setTimeout(r, 200)); const e = [...document.querySelectorAll('#scrBag *')].find((x) => x.offsetParent && /Balls\s*›|Ball in play/i.test(x.textContent) && x.children.length <= 3 && getComputedStyle(x).cursor === 'pointer'); if (!e) throw new Error('no balls link'); e.click(); }));
  await toMenu();

  // ---- Developer mode: every stop open ----
  await click('#mSet'); await pg.waitForTimeout(200); await pg.evaluate(() => { window.__pre = 1; }); await click('#tDev');
  await pg.waitForFunction(() => !window.__pre && window.__tempo && window.__tempo.G.mode === 'menu' && window.__tempo.dev.on, null, { timeout: 180000 });
  await pg.waitForTimeout(1000);
  await pg.evaluate(() => { const T = window.__tempo, S = T.save(); S.seenHow = true; S.settings.flyover = false; T.G.manual = true; const n = document.getElementById('scrNotice'); if (n && !n.hidden) document.getElementById('nKeep').click(); });
  await applySafe();
  await shot('dev-on');
  await toMenu();
  await shot('dev-menu');
  await shot('dev-tour', () => click('#mTour'));
  await shot('dev-tour-end', () => scrollEnd('scrTour'));
  await shot('dev-tour-masters', () => pg.evaluate(() => { const e = [...document.querySelectorAll('#scrTour *')].find((x) => x.offsetParent && /^The Masters/.test(x.textContent.trim()) && getComputedStyle(x).cursor === 'pointer'); if (!e) throw new Error('no masters row'); e.click(); }));
  await toMenu();
  await shot('dev-quickplay', () => click('#mQuick'));
  await shot('dev-quickplay-end', () => scrollEnd('scrCourses'));
  await toMenu();
  await shot('dev-shop-balls', async () => { await click('#mShop'); await pg.waitForTimeout(200); await pg.evaluate(() => { const b = [...document.querySelectorAll('#scrShop button, #scrShop .chip')].find((x) => x.offsetParent && /^\s*balls?\s*$/i.test(x.textContent)); if (b) b.click(); }); });
  await toMenu();

  // ---- career cutscenes: Augusta (Tiger "Big dog.", Matsuyama), then a cast stop, walk-off, jacket ----
  const cut = async (label, startFn, times) => {
    await pg.evaluate(startFn);
    await pg.waitForFunction(() => window.__tempo.CUT.on, null, { timeout: 30000 }).catch(() => console.log('no cutscene for', label));
    await pg.evaluate(() => { window.__tempo.G.manual = true; });
    let t = 0;
    for (const at of times) {
      const st = await pg.evaluate(({ to }) => { const T = window.__tempo; let n = 0; while (T.CUT.on && T.CUT.t < to && n++ < 1200) T.tick(1 / 60, false); T.tick(1 / 60, true); return { on: T.CUT.on, t: T.CUT.t, kind: T.CUT.kind, say: document.getElementById('cutSay').classList.contains('on') }; }, { to: at });
      if (!st.on) break;
      await shot(label + '-' + at.toFixed(1) + 's', null, { wait: 150 });
    }
  };
  await cut('cut-augusta-intro', () => { const T = window.__tempo, S = T.save(); S.career.ev = null; T.G.manual = true; T.startStop(T.CAR.stopIdx('masters')); }, [1, 3.5, 5, 7]);
  await cut('cut-augusta-welcome', () => {}, [1.5, 3, 5]);
  await pg.evaluate(() => { const T = window.__tempo; let n = 0; while (T.CUT.on && n++ < 1200) T.tick(1 / 60, false); for (let i = 0; i < 300; i++) T.tick(1 / 60, false); T.tick(1 / 60, true); });
  // in play at Augusta: HUD, banner, bubbles, pause, scorecard
  await shot('play-address', () => pg.evaluate(() => { const T = window.__tempo, G = T.G; let n = 0; while (G.mode !== 'aim' && n++ < 2000) T.tick(1 / 60, false); T.tick(1 / 60, true); T.updateHUD(true); }));
  await shot('play-bubble-intro', () => pg.evaluate(() => { const T = window.__tempo; T.save().settings.chatter = 'bubbles'; T.Bub.offer('intro', { force: true, delay: 0 }); for (let i = 0; i < 50; i++) T.tick(1 / 60, false); T.tick(1 / 60, true); }));
  await shot('play-flight', () => pg.evaluate(() => { const T = window.__tempo, G = T.G; for (let i = 0; i < 400; i++) T.tick(1 / 60, false); T.takeShot(1.0, 0, 1); let n = 0; while (n++ < 600 && !(G.ball.state === 'air' && G.ball.vy < -5)) T.tick(1 / 60, false); T.tick(1 / 60, true); }));
  await shot('play-landed', () => pg.evaluate(() => { const T = window.__tempo, G = T.G; let n = 0; while (n++ < 900 && G.ball.state === 'air') T.tick(1 / 60, false); for (let i = 0; i < 40; i++) T.tick(1 / 60, false); T.tick(1 / 60, true); }));
  await shot('play-banner', () => pg.evaluate(() => { const T = window.__tempo; T.showBanner('Birdie', 'One under par'); for (let i = 0; i < 20; i++) T.tick(1 / 60, false); T.tick(1 / 60, true); }));
  await pg.evaluate(() => { const T = window.__tempo, G = T.G; let n = 0; while (G.mode !== 'aim' && n++ < 3000) T.tick(1 / 60, false); T.tick(1 / 60, true); });
  await shot('play-map', () => pg.evaluate(() => { const T = window.__tempo; T.toggleMap(); for (let i = 0; i < 40; i++) T.tick(1 / 60, false); T.tick(1 / 60, true); }));
  await pg.evaluate(() => { const T = window.__tempo; T.toggleMap(); for (let i = 0; i < 40; i++) T.tick(1 / 60, false); T.tick(1 / 60, true); });
  await shot('play-look', () => pg.evaluate(() => { const T = window.__tempo; T.toggleLook(); for (let i = 0; i < 120; i++) T.tick(1 / 60, false); T.tick(1 / 60, true); }));
  await pg.evaluate(() => { const T = window.__tempo; T.toggleLook(); for (let i = 0; i < 120; i++) T.tick(1 / 60, false); T.tick(1 / 60, true); });
  await shot('play-green', () => pg.evaluate(() => {
    const T = window.__tempo, G = T.G, E = T.E, h = G.hole, p = h.pin; let q = [p.x + 6, p.z + 5]; if (h.surface(q[0], q[1]) !== E.S.GREEN) q = [p.x + 2, p.z + 2];
    G.ball.place(h, q[0], q[1]); G.ball.state = 'rest'; G.lie = E.S.GREEN; G.club = E.CLUBS.length - 1; G.mode = 'aim'; G.aim = Math.atan2(p.x - q[0], p.z - q[1]); T.setupClub(G.club); T.snap(); for (let i = 0; i < 60; i++) T.tick(1 / 60, false); T.tick(1 / 60, true); T.updateHUD(true); }));
  await shot('pause', () => click('#btnPause'));
  await shot('pause-end', () => scrollEnd('scrPause'));
  await shot('marks-list', () => click('#pMarks').catch(() => { throw new Error('no #pMarks'); }));
  await pg.evaluate(() => { for (const s of document.querySelectorAll('[id^="scr"]')) if (s.id === 'scrMarks') s.hidden = true; document.getElementById('scrPause').hidden = true; window.__tempo.G.paused = false; });
  await shot('scorecard', () => pg.evaluate(() => { window.__tempo.showCard(); }));
  await shot('scorecard-end', () => scrollEnd('scrCard'));
  // results: play every hole out by hand, then finish the round
  await shot('results', () => pg.evaluate(() => { const T = window.__tempo, G = T.G; G.manual = true; document.getElementById('scrCard').hidden = true; for (let k = G.holeIdx; k < G.round.holes.length; k++) { T.startHole(k); G.strokes = 3; G.shot = null; T.finishHole(G.round.holes[k].par - 1, false); } T.showCard(); T.finishRound(); let n = 0; while (T.CUT.on && n++ < 1500) T.tick(1 / 60, false); T.tick(1 / 60, true); }), { wait: 900 });
  await shot('results-end', () => scrollEnd('scrResults'));
  // walk-off with a pro's line, the jacket scene, the letter and jacket screens
  await cut('cut-walkoff', () => { const T = window.__tempo; T.cutscene('walkoff', { stop: T.CAR.stopIdx('pga'), seed: 'w', won: false, res: { won: false, pos: 12, passed: true } }, () => {}); }, [1, 3, 4.5, 6]);
  await pg.evaluate(() => { const T = window.__tempo; let n = 0; while (T.CUT.on && n++ < 1500) T.tick(1 / 60, false); });
  await cut('cut-jacket', () => { const T = window.__tempo; T.cutscene('jacket', { stop: T.CAR.stopIdx('masters') }, () => {}); }, [1.5, 4, 6.5, 8]);
  await pg.evaluate(() => { const T = window.__tempo; let n = 0; while (T.CUT.on && n++ < 1500) T.tick(1 / 60, false); });
  // a cast stop intro (another pro)
  await toMenu();
  await cut('cut-players-intro', () => { const T = window.__tempo, S = T.save(); S.career.ev = null; T.startStop(T.CAR.stopIdx('players')); }, [1, 3.5, 5.5]);
  await pg.evaluate(() => { const T = window.__tempo; let n = 0; while (T.CUT.on && n++ < 1500) T.tick(1 / 60, false); });
  await shot('jacket-screen', () => pg.evaluate(() => { const T = window.__tempo; try { T.showJacket(); } catch (e) { throw new Error('showJacket ' + e.message); } }));
  await toMenu();
  await shot('letter-screen', () => pg.evaluate(() => { const T = window.__tempo; try { T.showLetter(); } catch (e) { throw new Error('showLetter ' + e.message); } }));
  await toMenu();
  // the driving range
  await shot('range', () => pg.evaluate(() => { const T = window.__tempo; T.startRange(); for (let i = 0; i < 200; i++) T.tick(1 / 60, false); T.tick(1 / 60, true); }), { wait: 800 });
  res.errs = g.errs;
  fs.writeFileSync(path.join(OUT, 'ui_' + TAG + '.json'), JSON.stringify(res, null, 1));
  await g.close();
}
main().catch((e) => { console.error(e); res.fatal = String(e.stack || e); fs.writeFileSync(path.join(OUT, 'ui_' + TAG + '.json'), JSON.stringify(res, null, 1)); process.exit(1); });
