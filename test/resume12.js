// round 12.1: an open app picks up a new build without being closed. Served like GitHub Pages (max-age=600). The page is
// loaded twice (the service worker controls it), the site is swapped for a "next" build, the app comes back to the
// foreground (visibilitychange): mid-round it stays put; back on the main menu it reloads into the new build.
// usage: node test/resume12.js [out-dir]   (run build.py first)
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const OUT = process.argv[2] || '/tmp/resume12', ROOT = path.join(__dirname, '..'), SITE = path.join(OUT, 'site');
fs.rmSync(SITE, { recursive: true, force: true }); fs.mkdirSync(SITE, { recursive: true });
for (const f of ['index.html', 'sw.js', 'manifest.webmanifest', 'three.min.js', 'augusta.js', 'sounds.js', 'icons', 'splash']) fs.cpSync(path.join(ROOT, f), path.join(SITE, f), { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'application/javascript', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (!u.startsWith('/gstick-golf/')) { res.writeHead(404); return res.end(); }
  const f = path.join(SITE, u.slice('/gstick-golf/'.length) || 'index.html');
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream', 'cache-control': 'max-age=600' }); fs.createReadStream(f).pipe(res);
}).listen(8766);
(async () => {
  const br = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1194/chrome-linux/chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await br.newContext({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true, serviceWorkers: 'allow' });
  await ctx.route(/fonts\.(googleapis|gstatic)/, (r) => r.abort());
  const page = await ctx.newPage(), errs = [], res = {}; page.on('pageerror', (e) => errs.push(e.message));
  let loads = 0; page.on('load', () => loads++);
  const menu = () => page.waitForFunction(() => window.__tempo && window.__tempo.G.mode === 'menu', null, { timeout: 180000 });
  const label = () => page.evaluate(() => document.getElementById('verLabel').textContent);
  await page.goto('http://localhost:8766/gstick-golf/'); await menu(); await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForTimeout(1500); res.firstInstallLoads = loads;   // no reload on the very first install
  await page.reload(); await menu(); res.controlled = await page.evaluate(() => !!navigator.serviceWorker.controller); res.before = await label();
  // the next build goes up
  fs.writeFileSync(path.join(SITE, 'index.html'), fs.readFileSync(path.join(SITE, 'index.html'), 'utf8').replace(/<div id="verLabel">[^<]*<\/div>/, '<div id="verLabel">NEXT</div>'));
  fs.writeFileSync(path.join(SITE, 'sw.js'), fs.readFileSync(path.join(SITE, 'sw.js'), 'utf8').replace(/gstick-core-[0-9a-f]+/, 'gstick-core-next'));
  // mid-round, back to the foreground: no reload
  const l0 = loads;
  await page.evaluate(() => { const T = window.__tempo; T.save().seenHow = true; T.G.manual = true; T.startRound({ kind: 'quick', seed: 'r', tier: 2, course: 0 }); document.dispatchEvent(new Event('visibilitychange')); });
  await page.waitForTimeout(5000); res.midRound = { reloaded: loads > l0, mode: await page.evaluate(() => window.__tempo.G.mode) };
  // back on the menu: reloads into the new build
  await page.evaluate(() => { document.getElementById('scrMenu').hidden = false; window.__tempo.G.mode = 'menu'; });
  try { await page.waitForFunction(() => document.getElementById('verLabel') && document.getElementById('verLabel').textContent === 'NEXT', null, { timeout: 15000 }); } catch (e) {}
  await menu().catch(() => {}); res.after = await label(); res.reloads = loads - l0;
  console.log(JSON.stringify(res, null, 1)); console.log('errors', errs);
  await br.close(); server.close();
})();
