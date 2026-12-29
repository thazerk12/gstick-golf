// Robot test kit: the layout tester (round 19). The menus, shop, bag, pause, scorecard and the in-play HUD on three iPhone
// sizes, with a screenshot of each state and three checks on the page itself:
//   node test/kit/layout.js [--site DIR] [--out DIR] [--sizes 360x780,393x852,430x932] [--course KEY]
//   1. overlap    two visible HUD widgets (absolute / fixed, neither inside the other) whose boxes overlap by more than
//                 OVERLAP_PX px2 and OVERLAP_SHARE of the smaller one
//   2. overflow   text that runs out of its own box (wider than the element's content box by more than OVERFLOW_PX, while the
//                 element clips it or a neighbour sits there) or out of the screen
//   3. offscreen  a visible fixed HUD widget partly outside the screen
'use strict';
const path = require('path'), fs = require('fs');
const K = require('./lib.js');
const o = K.args('layout'), rep = new K.Report('layout', o);
const xi = (k) => { const i = o.extra.indexOf(k); return i >= 0 ? o.extra[i + 1] : null; };
const SIZES = (xi('--sizes') || '360x780,393x852,430x932').split(',').map((s) => s.split('x').map(Number));
const COURSE = xi('--course') || 'franklin-bridge';
const OVERLAP_PX = 30, OVERLAP_SHARE = 0.15, OVERFLOW_PX = 2;

// in-page: the checks on whatever shows now
const CHECK = () => {
  const vw = innerWidth, vh = innerHeight, out = { overlap: [], overflow: [], offscreen: [] };
  const vis = (el) => { if (!el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return false; let op = 1; for (let e = el; e; e = e.parentElement) op *= +getComputedStyle(e).opacity; return op > 0.15; };
  const name = (el) => (el.id ? '#' + el.id : el.tagName.toLowerCase() + (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : '')) + (el.id ? '' : (el.closest('[id]') ? ' in #' + el.closest('[id]').id : ''));
  const txt = (el) => (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 40);
  // widgets: positioned absolute/fixed, visible, smaller than half the screen, not just a full-screen layer
  const W = [];
  for (const el of document.querySelectorAll('body *')) {
    const cs = getComputedStyle(el); if (cs.position !== 'absolute' && cs.position !== 'fixed') continue;
    if (el.tagName === 'CANVAS' || !vis(el)) continue;
    const r = el.getBoundingClientRect(); if (r.width < 2 || r.height < 2 || r.width * r.height > vw * vh * 0.5) continue;
    if (cs.pointerEvents === 'none' && !txt(el) && !el.querySelector('svg,img')) continue;   // an empty decoration
    W.push({ el, r });
  }
  for (let i = 0; i < W.length; i++) for (let j = i + 1; j < W.length; j++) {
    const a = W[i], b = W[j]; if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
    const x = Math.max(0, Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left)), y = Math.max(0, Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top)), ar = x * y;
    const small = Math.min(a.r.width * a.r.height, b.r.width * b.r.height);
    if (ar > 30 && ar > 0.15 * small) out.overlap.push({ a: name(a.el), at: txt(a.el), b: name(b.el), bt: txt(b.el), px: Math.round(ar), share: Math.round(ar / small * 100) / 100, ra: [a.r.left, a.r.top, a.r.right, a.r.bottom].map(Math.round), rb: [b.r.left, b.r.top, b.r.right, b.r.bottom].map(Math.round) });
  }
  for (const { el, r } of W) if (getComputedStyle(el).position === 'fixed' || el.closest('#hudTop,#hudBot')) { if (r.left < -1 || r.top < -1 || r.right > vw + 1 || r.bottom > vh + 1) out.offscreen.push({ el: name(el), t: txt(el), r: [r.left, r.top, r.right, r.bottom].map(Math.round) }); }
  // text: each text node's own rectangle against its element's box and the screen
  const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), rg = document.createRange(); let n;
  const seen = new Set();
  while ((n = tw.nextNode())) {
    if (!n.textContent.trim()) continue; const el = n.parentElement; if (!el || seen.has(el) || !vis(el)) continue;
    rg.selectNodeContents(n); const t = rg.getBoundingClientRect(); if (t.width < 1) continue;
    const r = el.getBoundingClientRect(), cs = getComputedStyle(el);
    const pl = parseFloat(cs.paddingLeft) || 0, pr = parseFloat(cs.paddingRight) || 0;
    // the box that should hold it: the nearest ancestor that clips (overflow hidden) or the element itself when it is a block
    let box = null; for (let e = el; e && e !== document.body; e = e.parentElement) { const c = getComputedStyle(e); if (c.overflowX !== 'visible' || c.textOverflow === 'ellipsis') { box = e; break; } }
    const clip = box ? box.getBoundingClientRect() : null;
    const over = Math.max(t.right - (r.right - pr), (r.left + pl) - t.left), ell = cs.textOverflow === 'ellipsis' && el.scrollWidth > el.clientWidth + 1;
    // a scroller (overflow auto / scroll) holds more than it shows on purpose: only a clip that hides for good counts
    const cc = box ? getComputedStyle(box) : null, hid = (v) => v === 'hidden' || v === 'clip';
    const outClip = clip && clip.width > 0 && !(t.bottom < 0 || t.top > vh) && ((hid(cc.overflowX) && (t.right > clip.right + 2 || t.left < clip.left - 2)) || (hid(cc.overflowY) && t.bottom > clip.bottom + 6));
    if (ell || (over > 2 && cs.display !== 'inline') || outClip) { seen.add(el); out.overflow.push({ el: name(el), t: txt(el), by: Math.round(over), ellipsis: ell, clipped: !!outClip, text: [t.left, t.top, t.right, t.bottom].map(Math.round), box: [r.left, r.top, r.right, r.bottom].map(Math.round) }); }
    let scroller = false; for (let e = el; e && e !== document.body; e = e.parentElement) { const c = getComputedStyle(e); if (c.overflowX === 'auto' || c.overflowX === 'scroll') { scroller = true; break; } }
    if (!scroller && t.bottom > 0 && t.top < vh && (t.right > vw + 1 || t.left < -1)) { seen.add(el); out.offscreen.push({ el: name(el), t: txt(el), r: [t.left, t.top, t.right, t.bottom].map(Math.round), text: true }); }
  }
  return out;
};

async function main() {
  const E = K.engine(o.site), c = K.courseList(E, [COURSE])[0];
  for (const [w, h] of SIZES) {
    const tag = w + 'x' + h, g = await K.openGame(o.site, { W: w, H: h, dpr: 2 });
    const pg = g.pg, states = [];
    await pg.evaluate(() => { const T = window.__tempo, S = T.save(); S.seenHow = true; S.settings.flyover = false; S.coins = 99999; T.G.manual = true; T.tick(1 / 60, true); });   // the page's own loop stays off (SwiftShader under load); frames are drawn by hand
    const shot = async (state, fn) => {
      try { if (fn) await fn(); await pg.waitForTimeout(350); } catch (e) { rep.error(tag + ' ' + state + ': ' + e.message); return; }
      const img = rep.img(tag + '_' + state + '.png'); await pg.screenshot({ path: img, timeout: 180000 });
      const r = await pg.evaluate(`(${CHECK.toString()})()`); states.push({ state, img, r });
      const where = state + ' @ ' + tag;
      for (const x of r.overlap) rep.find('med', 'layout-overlap', x.a + ' ("' + x.at + '") overlaps ' + x.b + ' ("' + x.bt + '") by ' + x.px + ' px2 (' + Math.round(x.share * 100) + '% of the smaller)', { where, img, numbers: x });
      for (const x of r.overflow) rep.find(x.clipped || x.ellipsis ? 'med' : 'low', 'layout-overflow', x.el + ' "' + x.t + '" runs ' + (x.ellipsis ? 'into an ellipsis' : x.clipped ? 'out of its clipping box' : x.by + ' px past its box'), { where, img, numbers: x });
      for (const x of r.offscreen) rep.find('med', 'layout-offscreen', x.el + ' "' + x.t + '" is partly off the screen ' + JSON.stringify(x.r), { where, img, numbers: x });
    };
    const click = (sel) => pg.evaluate((s) => { const e = document.querySelector(s); if (!e) throw new Error('no ' + s); e.click(); }, sel);
    const back = () => pg.evaluate(() => { const b = [...document.querySelectorAll('button, .back, [id$="Back"]')].find((e) => e.offsetParent && /back|close|done|menu/i.test(e.textContent + e.id)); if (b) b.click(); });
    await shot('menu');
    await shot('settings', () => click('#mSet'));
    await pg.evaluate(() => { const b = document.getElementById('mSetClose'); if (b && b.offsetParent) b.click(); });
    await shot('tour', () => click('#mTour'));
    await shot('tour-end', () => pg.evaluate(() => { const s = document.getElementById('scrTour'); s.scrollTop = s.scrollHeight; }));
    await pg.evaluate(() => { const T = window.__tempo; document.getElementById('scrTour').hidden = true; document.getElementById('scrMenu').hidden = false; });
    await shot('shop', () => click('#mShop'));
    // round 31: the shop list opens with chips (the gaps in your bag, the Show menu) above the cards, so open a club card itself
    await shot('shop-club', () => pg.evaluate(() => { const e = document.querySelector('#shopList .rk-card.citem') || [...document.querySelectorAll('#shopList *')].find((x) => x.onclick || x.tagName === 'BUTTON' || getComputedStyle(x).cursor === 'pointer'); if (!e) throw new Error('no shop card'); e.click(); }));
    await shot('shop-club-end', () => pg.evaluate(() => { const s = document.getElementById('scrShop'); s.scrollTop = s.scrollHeight; }));
    await pg.evaluate(() => document.getElementById('sBack').click());
    await pg.evaluate(() => { if (document.getElementById('scrShop').hidden) document.getElementById('mShop').click(); });   // round 31: back on the list, not the menu
    await shot('shop-balls', () => pg.evaluate(() => { const b = [...document.querySelectorAll('#shopCats *')].find((x) => /ball/i.test(x.textContent) && x.children.length === 0); if (!b) throw new Error('no ball tab'); b.click(); }));
    await shot('shop-ball', () => pg.evaluate(() => { const e = document.querySelector('#shopList .rk-card.citem') || [...document.querySelectorAll('#shopList *')].find((x) => getComputedStyle(x).cursor === 'pointer'); if (!e) throw new Error('no ball card'); e.click(); }));
    await pg.evaluate(() => { const T = window.__tempo; for (const id of ['scrShop']) document.getElementById(id).hidden = true; document.getElementById('scrMenu').hidden = false; });
    await shot('bag', () => click('#mBag'));
    await shot('bag-slot', () => pg.evaluate(() => { const e = [...document.querySelectorAll('#bagList *')].find((x) => getComputedStyle(x).cursor === 'pointer'); if (!e) throw new Error('no bag slot'); e.click(); }));
    await shot('bag-end', () => pg.evaluate(() => { const s = document.getElementById('scrBag'); s.scrollTop = s.scrollHeight; }));
    await pg.evaluate(() => { document.getElementById('scrBag').hidden = true; document.getElementById('scrMenu').hidden = false; });
    // in play: the course's 1st hole at address, mid-pull, in flight, a putt; the pause screen and the scorecard
    await K.playHole(pg, c.ev, 1);
    await shot('play-address', () => pg.evaluate(() => { const T = window.__tempo; T.updateHUD(true); }));
    await shot('play-pull', () => pg.evaluate(() => {
      const T = window.__tempo, L = T.swingLen(), x0 = Math.round(T.size().VW / 2), y0 = Math.round(T.chevronAt()[1]);
      const ev = (type, x, y) => (type === 'pointerdown' ? document.getElementById('touch') : window).dispatchEvent(new PointerEvent(type, { pointerId: 7, clientX: x, clientY: y, button: 0, bubbles: true, isPrimary: true, pointerType: 'touch' }));
      ev('pointerdown', x0, y0); for (let i = 1; i <= 20; i++) { ev('pointermove', x0, y0 + L * 0.9 * i / 20); T.tick(1 / 60, false); } T.tick(1 / 60, true); T.updateHUD(true);
      window.__pullEnd = () => { window.dispatchEvent(new PointerEvent('pointercancel', { pointerId: 7, bubbles: true, pointerType: 'touch' })); };
    }));
    await pg.evaluate(() => window.__pullEnd && window.__pullEnd());
    await shot('play-flight', () => pg.evaluate(() => { const T = window.__tempo, G = T.G; T.takeShot(1.0, 0, 1); let n = 0; while (n++ < 600 && !(G.ball.state === 'air' && G.ball.vy < -5)) T.tick(1 / 60, false); T.tick(1 / 60, true); }));
    await shot('play-putt', () => pg.evaluate(() => {
      const T = window.__tempo, G = T.G, E = T.E, h = G.hole; let n = 0; while (G.mode !== 'aim' && n++ < 3000) T.tick(1 / 60, false);
      const p = h.pin, x = p.x + 5, z = p.z + 4; const q = h.surface(x, z) === E.S.GREEN ? [x, z] : [p.x + 2, p.z + 2];
      G.ball.place(h, q[0], q[1]); G.ball.state = 'rest'; G.lie = E.S.GREEN; G.club = E.CLUBS.length - 1; G.mode = 'aim'; G.aim = Math.atan2(p.x - q[0], p.z - q[1]); T.setupClub(G.club); T.snap(); for (let i = 0; i < 60; i++) T.tick(1 / 60, false); T.tick(1 / 60, true); T.updateHUD(true);
    }));
    await shot('play-putt-pull', () => pg.evaluate(() => {
      const T = window.__tempo, L = T.swingLen(), x0 = Math.round(T.size().VW / 2), y0 = Math.round(T.chevronAt()[1]);
      const ev = (type, x, y) => (type === 'pointerdown' ? document.getElementById('touch') : window).dispatchEvent(new PointerEvent(type, { pointerId: 7, clientX: x, clientY: y, button: 0, bubbles: true, isPrimary: true, pointerType: 'touch' }));
      ev('pointerdown', x0, y0); for (let i = 1; i <= 20; i++) { ev('pointermove', x0, y0 + L * 0.7 * i / 20); T.tick(1 / 60, false); } T.tick(1 / 60, true); T.updateHUD(true);
    }));
    await pg.evaluate(() => { window.dispatchEvent(new PointerEvent('pointercancel', { pointerId: 7, bubbles: true, pointerType: 'touch' })); const T = window.__tempo; for (let i = 0; i < 5; i++) T.tick(1 / 60, false); });
    await shot('pause', () => click('#btnPause'));
    await shot('pause-end', () => pg.evaluate(() => { const s = document.getElementById('scrPause'); s.scrollTop = s.scrollHeight; }));
    await shot('scorecard', () => pg.evaluate(() => { document.getElementById('scrPause').hidden = true; const b = document.getElementById('pCard'); window.__tempo.G.paused = false; window.__tempo.showCard(); }));
    rep.metric('states_' + tag, states.map((s) => ({ state: s.state, overlap: s.r.overlap.length, overflow: s.r.overflow.length, offscreen: s.r.offscreen.length })));
    if (g.errs.length) rep.find('high', 'layout-page-errors', g.errs.length + ' page errors: ' + g.errs.slice(0, 3).join(' | '), { where: tag });
    console.log(tag, states.map((s) => s.state + ':' + s.r.overlap.length + '/' + s.r.overflow.length + '/' + s.r.offscreen.length).join(' '));
    await g.close();
  }
}
(async () => { try { await main(); } catch (e) { rep.error(e); console.error(e); } rep.write(); })();
