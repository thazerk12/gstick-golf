// round 11: a real course played once online plays offline afterwards (the service worker keeps its file); one never played
// says it needs a connection; a new version of a course file replaces the cached one. node test/offline11.js  (run build.py first)
const { chromium } = require('/opt/npm-tools/node_modules/playwright'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'application/javascript', '.json': 'application/json', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const srv = http.createServer((q, r) => {
  const p = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html'));
  if (!p.startsWith(ROOT) || !fs.existsSync(p)) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(r);
}).listen(0);
(async () => {
  const port = srv.address().port, url = 'http://localhost:' + port + '/index.html', out = {};
  const br = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1194/chrome-linux/chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await br.newContext({ viewport: { width: 393, height: 852 }, hasTouch: true });
  await ctx.route(/fonts\.(googleapis|gstatic)/, (r) => r.abort());
  const errs = [], alerts = [];
  const page = async () => {
    const pg = await ctx.newPage(); pg.on('pageerror', (e) => errs.push(e.message)); pg.on('dialog', (d) => { alerts.push(d.message()); d.dismiss(); });
    await pg.goto(url); await pg.waitForFunction(() => window.__tempo && window.__tempo.G.mode === 'menu', null, { timeout: 120000 }); return pg;
  };
  const play = (pg, ev) => pg.evaluate(async (ev) => {
    const T = window.__tempo; T.save().seenHow = true; T.G.manual = true; T.startRound(T.defFor('tour', ev));
    for (let i = 0; i < 100 && T.G.loadingCourse; i++) await new Promise((ok) => setTimeout(ok, 100));
    return T.G.round && T.G.def && T.G.def.idx === ev ? T.E.COURSES[T.G.round.course].name + ', ' + T.G.round.holes.length + ' holes' : null;
  }, ev);
  let pg = await page();
  await pg.evaluate(() => navigator.serviceWorker.ready); await pg.reload(); await pg.waitForFunction(() => window.__tempo && navigator.serviceWorker.controller, null, { timeout: 120000 });
  out.online = await play(pg, 25);
  out.cached = await pg.evaluate(async () => (await (await caches.open('gstick-courses')).keys()).map((k) => k.url.replace(/^.*\/courses\//, '')));
  await pg.close();
  srv.close(); srv.closeAllConnections();   // offline: the server is gone (the context's offline switch doesn't reach the service worker)
  pg = await page();
  out.offlinePlayed = await play(pg, 25);
  out.offlineNeverPlayed = await play(pg, 26);
  await pg.close(); srv.listen(port);
  // a new version of Pebble Beach's file (another ?v=) replaces the old cached copy
  pg = await page();
  out.replaced = await pg.evaluate(async () => {
    await new Promise((ok) => { const s = document.createElement('script'); s.src = 'courses/pebble-beach.js?v=next'; s.onload = ok; document.head.appendChild(s); });
    await new Promise((ok) => setTimeout(ok, 500));
    return (await (await caches.open('gstick-courses')).keys()).map((k) => k.url.replace(/^.*\/courses\//, ''));
  });
  out.alerts = alerts; out.errors = errs;
  console.log(JSON.stringify(out, null, 1));
  await br.close(); srv.close();
})();
