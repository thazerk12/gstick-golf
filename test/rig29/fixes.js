// Round 29 fixes: before/after pictures of the UI items fixed in round 29 (play worker), with the phone's safe areas emulated as
// test/rig29/ui.js does. node test/rig29/fixes.js --site DIR --W 390 --H 844 [--dpr 3] [--tag before] [--out DIR]
//   notice-first-bag   "Your first bag" notice (the Let's go button)
//   menu-fresh         main menu, new player (Quick Play "1 course opened")
//   dev-menu           main menu in Developer mode (16 courses, the Bag card, the DEV MODE tag)
//   dev-tour-sned      tour stop "Sned's Tour Championship" header sign
//   dev-tour-masters   The Masters stop with $1,000,000 showing
//   dev-quick-million  Quick Play with $1,000,000 showing
//   dev-cut-say        a cutscene speech card (and the letterbox, DEV MODE tag)
//   dev-play           in play: the HUD's top cards with the DEV MODE tag
// Prints each sign's text and whether it's cut ("…"), the card heights and the tag's visibility.
'use strict';
const path = require('path'), fs = require('fs');
const K = require('../kit/lib.js');
const a = process.argv.slice(2), xi = (k, d) => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : d; };
const W = +xi('--W', 390), H = +xi('--H', 844), DPR = +xi('--dpr', 3), NOTCH = +xi('--notch', W <= 360 ? 47 : 59), HOME = +xi('--home', 34);
const SITE = path.resolve(xi('--site', K.REPO)), TAGN = xi('--tag', 'shot'), OUT = path.resolve(xi('--out', '/tmp/r29/fixes')), TAG = TAGN + '_' + W + 'x' + H;
fs.mkdirSync(OUT, { recursive: true });
const SAFE = (ins) => {
  const rep = (v) => v.replace(/env\(\s*safe-area-inset-(top|bottom|left|right)\s*(,[^)]*)?\)/g, (m, s) => (ins[s] || 0) + 'px');
  const walk = (rules) => { for (const r of rules) { if (r.style && /env\(\s*safe-area/.test(r.style.cssText)) r.style.cssText = rep(r.style.cssText); if (r.cssRules) walk(r.cssRules); } };
  for (const s of document.styleSheets) { try { walk(s.cssRules); } catch (e) { } }
  for (const el of document.querySelectorAll('[style*="safe-area"]')) el.setAttribute('style', rep(el.getAttribute('style')));
};
const INFO = () => {
  const vis = (el) => el && el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) && el.getBoundingClientRect().width > 0;
  const out = { signs: [], cards: [], badge: null };
  for (const s of document.querySelectorAll('.rk-sign')) if (vis(s)) { const r = s.getBoundingClientRect(); out.signs.push({ id: s.id, text: s.textContent, cut: s.scrollWidth > s.clientWidth + 1 || s.scrollHeight > s.clientHeight + 1, font: getComputedStyle(s).fontSize, h: Math.round(r.height), w: Math.round(r.width) }); }
  for (const c of document.querySelectorAll('.cm-btn')) if (vis(c)) { const r = c.getBoundingClientRect(), sm = c.querySelector('small'), tx = c.querySelector('.tx'); out.cards.push({ id: c.id, h: Math.round(r.height), fits: !tx || tx.getBoundingClientRect().top >= r.top + 2 && tx.getBoundingClientRect().bottom <= r.bottom - 2, sub: sm ? sm.textContent : '', lines: sm ? Math.round(sm.getBoundingClientRect().height / parseFloat(getComputedStyle(sm).lineHeight)) : 0 }); }
  const b = document.getElementById('devBadge'); if (b) out.badge = { shown: vis(b) };
  const k = document.getElementById('nKeep'); if (vis(k)) out.notice = { keepH: Math.round(k.getBoundingClientRect().height) };
  const cs = document.getElementById('cutSay'); if (cs && cs.classList.contains('on')) out.say = { bg: getComputedStyle(cs).backgroundColor, op: getComputedStyle(cs).opacity, text: cs.textContent };
  return out;
};
const res = { W, H, site: SITE, shots: [] };
async function main() {
  const g = await K.openGame(SITE, { W, H, dpr: DPR }), pg = g.pg; pg.on('dialog', (d) => d.accept());
  const applySafe = async () => {
    await pg.evaluate(`(${SAFE.toString()})(${JSON.stringify({ top: NOTCH, bottom: HOME })})`);
    await pg.setViewportSize({ width: W, height: H - 4 }); await pg.waitForTimeout(150); await pg.setViewportSize({ width: W, height: H }); await pg.waitForTimeout(150);
  };
  await applySafe();
  const shot = async (name, fn, wait) => {
    try { if (fn) await fn(); await pg.waitForTimeout(wait || 400); } catch (e) { console.log('step failed', name, e.message.split('\n')[0]); res.shots.push({ name, error: e.message.split('\n')[0] }); return; }
    for (let i = 0; i < 40; i++) { const ok = await pg.evaluate(() => new Promise((r) => { let d = false; requestAnimationFrame(() => { d = true; r(true); }); setTimeout(() => { if (!d) r(false); }, 6000); })); if (ok) break; }
    const file = path.join(OUT, TAG + '_' + name + '.png');
    await pg.screenshot({ path: file, timeout: 180000 });
    const info = await pg.evaluate(`(${INFO.toString()})()`);
    res.shots.push(Object.assign({ name, file }, info)); console.log(name, JSON.stringify(info));
    fs.writeFileSync(path.join(OUT, TAG + '.json'), JSON.stringify(res, null, 1));
  };
  const click = (sel) => pg.evaluate((s) => { const e = document.querySelector(s); if (!e) throw new Error('no ' + s); e.click(); }, sel);
  const toMenu = () => pg.evaluate(() => { for (const s of document.querySelectorAll('[id^="scr"]')) s.hidden = s.id !== 'scrMenu'; document.getElementById('mSetBox').hidden = true; window.__tempo.renderMenu && window.__tempo.renderMenu(); });
  await pg.waitForTimeout(800);
  await shot('notice-first-bag', async () => { await pg.waitForFunction(() => !document.getElementById('scrNotice').hidden, null, { timeout: 8000 }).catch(() => {}); });
  await pg.evaluate(() => { const b = document.getElementById('nKeep'); if (b && b.offsetParent) b.click(); const T = window.__tempo, S = T.save(); S.seenHow = true; S.settings.flyover = false; T.G.manual = true; T.tick(1 / 60, true); });
  await shot('menu-fresh');
  // Developer mode
  await click('#mSet'); await pg.waitForTimeout(200); await pg.evaluate(() => { window.__pre = 1; }); await click('#tDev');
  await pg.waitForFunction(() => !window.__pre && window.__tempo && window.__tempo.G.mode === 'menu' && window.__tempo.dev.on, null, { timeout: 180000 });
  await pg.waitForTimeout(1000);
  await pg.evaluate(() => { const T = window.__tempo, S = T.save(); S.seenHow = true; S.settings.flyover = false; T.G.manual = true; const n = document.getElementById('scrNotice'); if (n && !n.hidden) document.getElementById('nKeep').click(); });
  await applySafe();
  await toMenu();
  await shot('dev-menu');
  await shot('dev-tour-sned', async () => { await click('#mTour'); await pg.waitForTimeout(300); await pg.evaluate(() => { const e = [...document.querySelectorAll('#scrTour *')].find((x) => x.offsetParent && /^Sned/.test(x.textContent.trim()) && getComputedStyle(x).cursor === 'pointer'); if (!e) throw new Error('no Sned row'); e.click(); }); });
  await pg.evaluate(() => { const T = window.__tempo; T.save().coins = 1000000; });
  await toMenu();
  await shot('dev-tour-masters', async () => { await click('#mTour'); await pg.waitForTimeout(300); await pg.evaluate(() => { const e = [...document.querySelectorAll('#scrTour *')].find((x) => x.offsetParent && /^The Masters/.test(x.textContent.trim()) && getComputedStyle(x).cursor === 'pointer'); if (!e) throw new Error('no masters row'); e.click(); }); });
  await toMenu();
  await shot('dev-quick-million', () => click('#mQuick'));
  await toMenu();
  await pg.evaluate(() => { const T = window.__tempo, S = T.save(); S.career.ev = null; T.G.manual = true; T.startStop(T.CAR.stopIdx('masters')); });
  await pg.waitForFunction(() => window.__tempo.CUT.on, null, { timeout: 30000 }).catch(() => console.log('no cutscene'));
  await shot('dev-cut-say', () => pg.evaluate(() => { const T = window.__tempo; let n = 0; while (T.CUT.on && n++ < 1500 && !document.getElementById('cutSay').classList.contains('on')) T.tick(1 / 60, false); for (let i = 0; i < 40; i++) T.tick(1 / 60, false); T.tick(1 / 60, true); }), 200);
  await pg.evaluate(() => { const T = window.__tempo; for (let k = 0; k < 3; k++) { let n = 0; while (T.CUT.on && n++ < 1500) T.tick(1 / 60, false); for (let i = 0; i < 120; i++) T.tick(1 / 60, false); } T.tick(1 / 60, true); });
  await shot('dev-play', () => pg.evaluate(() => { const T = window.__tempo, G = T.G; let n = 0; while (G.mode !== 'aim' && n++ < 3000) T.tick(1 / 60, false); T.tick(1 / 60, true); T.updateHUD(true); }));
  res.errs = g.errs; fs.writeFileSync(path.join(OUT, TAG + '.json'), JSON.stringify(res, null, 1));
  console.log('errors', JSON.stringify(g.errs));
  await g.close();
}
main().catch((e) => { console.error(e); process.exit(1); });
