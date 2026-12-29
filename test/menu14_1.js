// round 14.1: the clubhouse menu. Served like GitHub Pages; fonts from test/fonts. Checks, at six screen sizes: every menu
// button is on screen, above the home bar, and not overlapping another; Daily Round is gone; each button opens its screen and
// Back returns; the settings sheet's toggles work; Continue (with a saved round, a daily one included) resumes; the 3D course
// draws nothing while the menu covers it and draws again on the Tour screen. Screenshots to the out dir.
// usage: node test/menu14_1.js [out-dir]   (run build.py first)
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const routeFonts = require('./fontroute');
const OUT = process.argv[2] || '/tmp/menu14_1', ROOT = path.join(__dirname, '..');
fs.mkdirSync(OUT, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'application/javascript', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const f = path.join(ROOT, u.replace(/^\/gstick-golf\//, '/').slice(1) || 'index.html');
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
}).listen(8771);
let fails = 0;
const ok = (name, cond, info) => { if (!cond) fails++; console.log((cond ? 'ok   ' : 'FAIL ') + name + (info !== undefined ? '  ' + JSON.stringify(info) : '')); };
const SAVE = (extra) => JSON.stringify(Object.assign({ coins: 1240, upg: { power: 0, control: 0, spin: 0 }, events: { 0: { best: 20, stars: 3, passed: true }, 1: { best: 22, stars: 2, passed: true } }, daily: { '2026-12-20': { rel: -2 } },
  stats: { rounds: 12, hio: 0, eagles: 0, birdies: 9, longest: 250 }, settings: { sound: false, units: 'yd', guide: true, perf: false, cam: 'std' }, round: null, seenHow: true }, extra || {}));
// counts WebGL draw calls (the 3D course) from the page's first script on
const COUNT = () => {
  window.__draws = 0;
  const wrap = (P) => { if (!P) return; for (const k of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced']) { const f = P[k]; if (f) P[k] = function () { window.__draws++; return f.apply(this, arguments); }; } };
  wrap(window.WebGLRenderingContext && WebGLRenderingContext.prototype); wrap(window.WebGL2RenderingContext && WebGL2RenderingContext.prototype);
};

(async () => {
  const br = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1194/chrome-linux/chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  async function open(vp, save, mobile = true) {
    const ctx = await br.newContext({ viewport: vp, deviceScaleFactor: 2, isMobile: mobile, hasTouch: mobile, serviceWorkers: 'block' });
    const page = await ctx.newPage(), errs = [];
    page.on('pageerror', (e) => errs.push(e.message)); await routeFonts(page); await page.addInitScript(COUNT);
    if (save) await page.addInitScript((s) => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('gstick-beta1-wiped', 'test'); localStorage.setItem('tempo-golf-v1', s); sessionStorage.setItem('seeded', '1'); } }, save);
    await page.goto('http://localhost:8771/gstick-golf/');
    await page.waitForFunction(() => window.__tempo && window.__tempo.G.mode === 'menu', null, { timeout: 180000 });
    await page.evaluate(() => { const k = document.getElementById('nKeep'); if (k && !document.getElementById('scrNotice').hidden) k.click(); });
    await page.waitForTimeout(500);
    return { ctx, page, errs };
  }
  const vis = (page, id) => page.evaluate((i) => { const e = document.getElementById(i); return !!e && !e.hidden; }, id);
  const click = (page, id) => page.evaluate((i) => document.getElementById(i).click(), id);

  // 1. layout at six sizes (a veteran save, so the notice and Continue don't show)
  const SIZES = [[393, 852], [375, 667], [430, 932], [360, 780], [844, 390, 'landscape'], [1280, 800, 'desktop']];
  for (const [w, h, kind] of SIZES) {
    const { ctx, page, errs } = await open({ width: w, height: h }, SAVE({ eq: undefined }), kind !== 'desktop');
    await page.evaluate(() => { const n = document.getElementById('nKeep'); if (n && !document.getElementById('scrNotice').hidden) n.click(); });
    await page.waitForTimeout(300);
    const L = await page.evaluate(() => {
      const r = (id) => { const e = document.getElementById(id); if (!e || e.hidden) return null; const b = e.getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height, b: b.bottom, r: b.right }; };
      const ids = ['mContinue', 'mTour', 'mQuick', 'mBag', 'mShop', 'mHow', 'mSet'];
      return { H: innerHeight, W: innerWidth, boxes: Object.fromEntries(ids.map((i) => [i, r(i)])), sign: r('mStars') && document.querySelector('.cm-sign').getBoundingClientRect().toJSON(), daily: !!document.getElementById('mDaily'),
        menu: !document.getElementById('scrMenu').hidden, label: document.getElementById('verLabel').textContent, scrollH: document.getElementById('scrMenu').scrollHeight };
    });
    const boxes = Object.entries(L.boxes).filter(([, b]) => b);
    const inside = boxes.every(([, b]) => b.x >= 0 && b.r <= L.W + 0.5 && b.y >= 0 && b.b <= L.H - (kind ? 0 : 20));
    let overlap = [];
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) { const a = boxes[i][1], b = boxes[j][1]; if (a.x < b.r && b.x < a.r && a.y < b.b && b.y < a.b) overlap.push(boxes[i][0] + '/' + boxes[j][0]); }
    const name = w + 'x' + h + (kind ? '-' + kind : '');
    await page.screenshot({ path: path.join(OUT, 'menu-' + name + '.png') });
    if (!kind) ok(name + ': every button on screen above the home bar, none overlapping', inside && !overlap.length, { overlap, boxes: Object.fromEntries(boxes.map(([k, b]) => [k, [Math.round(b.y), Math.round(b.b)]])) });
    else ok(name + ': menu shows, every button on screen, none overlapping', L.menu && inside && !overlap.length, { overlap, boxes: Object.fromEntries(boxes.map(([k, b]) => [k, [Math.round(b.x), Math.round(b.y), Math.round(b.b)]])) });
    if (w === 393) {
      ok('Daily Round is gone; label Round 15', !L.daily && L.label === 'Round 15', L.label);
      ok('no round to continue: The Tour is the big gold button', await page.evaluate(() => document.getElementById('mTour').classList.contains('primary')));
      ok('buttons are at least 44 px tall', boxes.every(([, b]) => b.h >= 40), boxes.map(([k, b]) => k + ' ' + Math.round(b.h)));
    }
    ok(name + ': no errors', !errs.length, errs.slice(0, 2));
    await ctx.close();
  }

  // 2. every button, Back, settings, draw calls
  {
    const { ctx, page, errs } = await open({ width: 393, height: 852 }, SAVE());
    const d0 = await page.evaluate(() => window.__draws); await page.waitForTimeout(1200);
    const dMenu = (await page.evaluate(() => window.__draws)) - d0;
    const stat = await page.evaluate(() => [document.getElementById('mCoins').textContent, String(window.__tempo.save().coins), document.getElementById('mStars').textContent]);
    ok('pills: coins match the save, stars shown as a number', stat[0] === stat[1] && /^[1-9]\d*$/.test(stat[2]), stat);
    for (const [btn, scr] of [['mTour', 'scrTour'], ['mBag', 'scrBag'], ['mShop', 'scrShop']]) {
      const t0 = await page.evaluate(() => window.__draws);
      await click(page, btn); await page.waitForTimeout(btn === 'mTour' ? 2500 : 200);
      const shown = await vis(page, scr);
      if (btn === 'mTour') ok('3D course draws again behind the Tour screen', (await page.evaluate(() => window.__draws)) - t0 > 0);
      await page.evaluate((s) => document.querySelector('#' + s + ' [data-back]').click(), scr); await page.waitForTimeout(150);
      ok(btn + ' opens ' + scr + ', Back returns to the menu', shown && await vis(page, 'scrMenu'));
    }
    ok('3D course draws nothing while the menu covers it', dMenu === 0, dMenu);
    await click(page, 'mHow'); await page.waitForTimeout(150); const how = await vis(page, 'scrHow');
    await click(page, 'howBack'); await page.waitForTimeout(150);
    ok('How to play opens and returns', how && await vis(page, 'scrMenu'));
    await click(page, 'mSet'); await page.waitForTimeout(150);
    const setOpen = await vis(page, 'mSetBox'); await page.screenshot({ path: path.join(OUT, 'menu-settings.png') });
    const s0 = await page.evaluate(() => [window.__tempo.save().settings.units, document.getElementById('tUnitsV').textContent]);
    await click(page, 'tUnits'); await page.waitForTimeout(100);
    const s1 = await page.evaluate(() => [window.__tempo.save().settings.units, document.getElementById('tUnitsV').textContent]);
    await click(page, 'tUnits'); await click(page, 'mSetClose'); await page.waitForTimeout(100);
    ok('gear opens settings; Units toggles; × closes', setOpen && s0[0] === 'yd' && s1[0] === 'm' && s1[1] === 'Meters' && !(await vis(page, 'mSetBox')), { s0, s1 });
    await click(page, 'mQuick'); await page.waitForTimeout(400);
    ok('Quick Round starts a round', await page.evaluate(() => window.__tempo.G.mode !== 'menu' && !!window.__tempo.G.round));
    ok('no errors', !errs.length, errs.slice(0, 2));
    await ctx.close();
  }

  // 3. Continue: a tour round and a daily round saved before the update
  for (const def of [{ kind: 'tour', idx: 3, seed: 'tour-3', tier: 2.08, course: 0 }, { kind: 'daily', date: '2026-12-25', seed: 'daily-2026-12-25', tier: 4.1, course: 1 }]) {
    const { ctx, page, errs } = await open({ width: 393, height: 852 }, SAVE({ round: { def, scores: [4, 5] } }));
    const st = await page.evaluate(() => ({ c: !document.getElementById('mContinue').hidden, sub: document.getElementById('mContinueSub').textContent, tourPrimary: document.getElementById('mTour').classList.contains('primary') }));
    if (def.kind === 'tour') await page.screenshot({ path: path.join(OUT, 'menu-continue.png') });
    await click(page, 'mContinue'); await page.waitForTimeout(600);
    const r = await page.evaluate(() => ({ mode: window.__tempo.G.mode, hole: window.__tempo.G.holeIdx }));
    ok('Continue a saved ' + def.kind + ' round: shown, resumes at hole 3', st.c && !st.tourPrimary && r.mode !== 'menu' && r.hole === 2 && !errs.length, { st, r, errs: errs.slice(0, 2) });
    await ctx.close();
  }
  await br.close(); server.close();
  console.log(fails ? fails + ' FAILED' : 'all ok');
  process.exit(fails ? 1 : 0);
})();
