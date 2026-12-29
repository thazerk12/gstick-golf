// Round 32, the main menu under load (Taylor, Dec 29: "if the new front page menu is glitchy, revert to the old one... whatever's
// glitchy, go ahead and fix"). On each phone size, on the real clock (the menu runs its own loop):
//   1. frame pacing on the menu for 6 s: frame-time spread and long frames (stutter), from requestAnimationFrame
//   2. flicker: 24 screenshots of the menu 100 ms apart; a frame whose picture jumps from both neighbours while they agree
//   3. ten round trips: menu -> Quick Play round on the Little Course -> back to the menu; time to a working menu each time,
//      the JS heap and the renderer's geometries / textures after each (growth = a leak)
//   4. a picture of the menu after the tenth trip (for the reviewers)
//   node test/qa/menu.js [--site DIR] [--out DIR] [--sizes 375x667,393x852,430x932] [--loops 10] [--quick]
// Headless, software-rendered: frame times are relative (the spread and spikes matter, not the fps).
'use strict';
const path = require('path'), fs = require('fs'), cp = require('child_process');
const Q = require('./qalib.js');
const o = Q.args('qa-menu'), rep = new Q.QAReport('qa-menu', o);
const SIZES = (o.xi('--sizes') || (o.quick ? '393x852' : '375x667,393x852,430x932')).split(',').map((s) => s.split('x').map(Number));
const LOOPS = +(o.xi('--loops')) || (o.quick ? 4 : 10);

(async () => {
  const { chromium } = require(Q.PW);
  const br = await chromium.launch({ executablePath: fs.existsSync(Q.CHROME) ? Q.CHROME : undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-precise-memory-info'] });
  for (const [w, h] of SIZES) {
    const tag = w + 'x' + h, where = 'main menu @ ' + tag, dir = path.join(o.out, 'img', tag); fs.mkdirSync(dir, { recursive: true });
    const g = await Q.openGame(o.site, { br, W: w, H: h, dpr: 1 }), pg = g.pg;
    pg.on('dialog', (dl) => dl.accept().catch(() => {}));   // "Quit this round?" asks with confirm()   // dpr 1: the real clock runs, and the software renderer is slow at 2x
    try {
      await pg.evaluate(() => { const S = window.__tempo.save(); S.seenHow = true; S.settings.flyover = false; });
      await pg.waitForTimeout(1500);
      // a first-bag or update notice covers the menu on a fresh save: close it so the window itself is measured and pictured
      const dismiss = () => pg.evaluate(() => { const n = document.getElementById('scrNotice'); if (n && !n.hidden && getComputedStyle(n).display !== 'none') { const b = n.querySelector('button, .cta'); if (b) b.click(); } });
      await dismiss(); await pg.waitForTimeout(800); await dismiss();
      // 1. pacing
      const fp = await pg.evaluate(() => new Promise((ok) => { const d = []; let last = performance.now(); const t0 = last; let t1 = null; const f = (t) => { if (t1 == null) { t1 = t; d.first = t - t0; } else d.push(t - last); last = t; if (t - t1 < 6000 && t - t0 < 30000) requestAnimationFrame(f); else ok({ d, first: d.first }); }; requestAnimationFrame(f); })).then((r) => { const a = r.d; a.first = r.first; return a; });
      const med = Q.q(fp, 0.5), p95 = Q.q(fp, 0.95), long = fp.filter((x) => x > Math.max(50, med * 3)).length;
      rep.metric('pacing_' + tag, { frames: fp.length, first: Q.r1(fp.first), med: Q.r1(med), p95: Q.r1(p95), long });
      if (fp.length < 20) rep.add('fluid', 'fix', 'menu-frames', 'the menu drew only ' + fp.length + ' frames in 6 s after its first frame (headless; recheck on a quiet machine)', { where });
      if (long > fp.length * 0.1 && p95 > med * 5) rep.add('fluid', 'polish', 'menu-stutter', 'the menu stutters: ' + long + ' of ' + fp.length + ' frames take over 3x the usual time (headless)', { where });
      // 2. flicker
      const shots = []; for (let i = 0; i < 24; i++) { const f = path.join(dir, 'menu_' + String(i).padStart(2, '0') + '.png'); await pg.screenshot({ path: f, scale: 'css', timeout: 180000 }); shots.push(f); await pg.waitForTimeout(100); }
      const pf = path.join(o.out, 'flick-' + tag + '.json'); fs.writeFileSync(pf, JSON.stringify(shots.slice(1).map((f, i) => ['m:' + i, 'menu', shots[i], f])));
      const d = JSON.parse(cp.execFileSync('python3', ['-I', path.join(__dirname, 'sheets.py'), 'diff', pf, path.join(dir, 'diff')]).toString()).map((x) => x.share);
      let flick = 0; for (let i = 1; i < d.length; i++) { const jump = Math.min(d[i - 1], d[i]); if (jump > 0.08 && i + 1 < d.length && d[i + 1] < jump / 3 && d[i - 2 >= 0 ? i - 2 : 0] < jump / 3) flick++; }
      rep.metric('flicker_' + tag, { diffs: d.map((x) => +x.toFixed(3)), flick });
      if (flick) rep.add('ship', 'fix', 'menu-flicker', 'the menu picture flickers (' + flick + ' single-frame jumps in 2.4 s)', { where, img: shots[0] });
      rep.cap({ area: 'ui', kind: 'strip', where, moment: 'main menu, 0.1 s apart', files: shots.filter((_, i) => i % 3 === 0), size: tag });
      // 3. round trips
      const trips = [];
      for (let k = 0; k < LOOPS; k++) {
        await pg.evaluate(() => { const T = window.__tempo, E = T.E, lc = E.COURSES.findIndex((c) => c.key === 'little-course'); T.startRound(T.quickDef(lc >= 0 ? lc : 0)); });
        await pg.waitForFunction(() => !window.__tempo.G.loadingCourse && window.__tempo.G.mode !== 'menu', null, { timeout: 120000 });
        await pg.evaluate(() => { const T = window.__tempo, G = T.G; G.manual = true; let n = 0; while (G.mode !== 'aim' && n++ < 4000) T.tick(1 / 60, false); T.tick(1 / 60, true); G.manual = false; });
        const t0 = Date.now();
        await pg.evaluate(() => { const b = document.getElementById('btnPause'); b && b.click(); });
        await pg.waitForTimeout(200);
        const back = await pg.evaluate(() => { const b = document.getElementById('pQuit') || [...document.querySelectorAll('#scrPause button, #scrPause .cta')].find((x) => /menu|quit|clubhouse|exit/i.test(x.textContent + x.id)); if (b) { b.click(); b.click(); return b.textContent.trim().slice(0, 30); } return null; });
        if (!back) { rep.add('solid', 'fix', 'menu-no-way-back', 'couldn\u2019t find the way back to the menu from the pause screen', { where }); break; }
        await pg.evaluate(() => { const b = [...document.querySelectorAll('button, .cta')].find((x) => x.offsetParent && /^(yes|leave|quit|ok)/i.test(x.textContent.trim())); if (b) b.click(); });
        await pg.waitForFunction(() => window.__tempo.G.mode === 'menu' && !document.getElementById('scrMenu').hidden, null, { timeout: 60000 }).catch(() => {});
        const ms = Date.now() - t0;
        await pg.waitForTimeout(500);
        const mem = await pg.evaluate(() => { const T = window.__tempo, i = T.renderer.info; return { heap: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null, geo: i.memory.geometries, tex: i.memory.textures, mode: T.G.mode }; });
        trips.push(Object.assign({ ms }, mem));
      }
      rep.metric('trips_' + tag, trips);
      if (trips.some((t) => t.mode !== 'menu')) rep.add('solid', 'blocker', 'menu-not-back', 'a round trip did not end on the menu', { where, numbers: trips });
      if (trips.length > 3) {
        const a = trips[1], z = trips[trips.length - 1], slow = Q.q(trips.map((t) => t.ms), 0.5);
        if (slow > 4000) rep.add('time', 'fix', 'menu-slow-return', 'getting back to the menu from a round takes ' + (slow / 1000).toFixed(1) + ' s (headless)', { where });
        if (z.geo > a.geo * 1.25 + 20 || z.tex > a.tex * 1.25 + 5) rep.add('solid', 'fix', 'menu-gpu-leak', 'GPU objects grow with every menu-round trip: geometries ' + a.geo + ' -> ' + z.geo + ', textures ' + a.tex + ' -> ' + z.tex + ' over ' + (trips.length - 1) + ' trips', { where, numbers: trips });
        if (a.heap && z.heap > a.heap * 1.35 + 20) rep.add('solid', 'fix', 'menu-heap-leak', 'memory grows with every menu-round trip: ' + a.heap + ' -> ' + z.heap + ' MB over ' + (trips.length - 1) + ' trips', { where, numbers: trips });
      }
      const after = path.join(dir, 'menu_after_trips.png'); await pg.screenshot({ path: after, timeout: 180000 });
      rep.cap({ area: 'ui', kind: 'still', where, moment: 'main menu after ' + trips.length + ' round trips', file: after, size: tag });
    } catch (e) { rep.error(tag + ': ' + e.message); }
    if (g.errs.length) rep.add('solid', 'blocker', 'page-errors', g.errs.length + ' page errors around the menu: ' + [...new Set(g.errs)].slice(0, 3).join(' | '), { where });
    await g.close(); console.log(tag, 'done');
  }
  await br.close(); rep.write();
})();
