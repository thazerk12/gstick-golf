// round 13: a save written by the round 12 build loads in this one unchanged: results (Augusta's and a round 11 course's included),
// coins, upgrades, settings and a round left half played on Augusta, on Pebble Beach (round 11) and on a generated course.
// node test/savecompat13.js <round 12 site dir>
const { chromium } = require('/opt/npm-tools/node_modules/playwright'), path = require('path'), http = require('http'), fs = require('fs');
const serve = (root) => http.createServer((q, r) => {
  const p = path.join(root, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html'));
  if (!p.startsWith(root) || !fs.existsSync(p)) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { 'content-type': p.endsWith('.html') ? 'text/html' : 'application/javascript' }); fs.createReadStream(p).pipe(r);
}).listen(0);
const OLD = path.resolve(process.argv[2]), NEW = path.join(__dirname, '..');
(async () => {
  const br = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1194/chrome-linux/chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const open = async (root, store) => {   // one origin for both builds, so they share localStorage as on the real site
    const s = serve(root), ctx = await br.newContext({ viewport: { width: 393, height: 852 }, hasTouch: true, serviceWorkers: 'block' });
    if (store) await ctx.addInitScript((v) => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('gstick-beta1-wiped', 'test'); localStorage.setItem('tempo-golf-v1', v); sessionStorage.setItem('seeded', '1'); } }, store);
    const pg = await ctx.newPage(), errs = []; pg.on('pageerror', (e) => errs.push(e.message));
    await pg.route(/fonts\.(googleapis|gstatic)/, (r) => r.abort());
    await pg.goto('http://localhost:' + s.address().port + '/index.html');
    await pg.waitForFunction(() => window.__tempo && window.__tempo.G.mode === 'menu', null, { timeout: 120000 });
    return { pg, ctx, s, errs };
  };
  const res = [];
  for (const kind of ['augusta', 'pebble', 'generated']) {
    // the round 12 build writes the save: results, coins, upgrades, settings, and a round half played
    const A = await open(OLD);
    const saved = await A.pg.evaluate(async (kind) => {
      const T = window.__tempo, S = T.save(); S.seenHow = true; S.coins = 1234; S.upg.power = 2; S.settings.cam = 'high'; S.settings.units = 'm';
      S.events[0] = { best: 22, stars: 3, passed: true }; S.events[3] = { best: 25, stars: 1, passed: true }; S.events[24] = { best: 76, stars: 2, passed: true }; S.events[25] = { best: 80, stars: 0, passed: true };
      T.G.manual = true;
      T.startRound(kind === 'augusta' ? T.defFor('tour', 24) : kind === 'pebble' ? T.defFor('tour', 25) : T.defFor('tour', 6), [4, 5, 3, 4]);
      for (let i = 0; i < 40 && T.G.loadingCourse; i++) await new Promise((ok) => setTimeout(ok, 200));
      return localStorage.getItem('tempo-golf-v1');
    }, kind);
    await A.ctx.close(); A.s.close();
    // this build reads it
    const B = await open(NEW, saved);
    const r = await B.pg.evaluate(async (saved) => {
      const T = window.__tempo, S = T.save(), before = JSON.parse(saved), diff = [];
      const walk = (a, b, p) => { if (a && typeof a === 'object') { for (const k of Object.keys(a)) walk(a[k], b && b[k], p + '.' + k); } else if (JSON.stringify(a) !== JSON.stringify(b)) diff.push(p); };
      walk(before, S, 'save');
      document.getElementById('mTour').click(); const cards = document.querySelectorAll('#tourList .ev').length, sections = [...document.querySelectorAll('#tourList h3')].map((h) => h.textContent);
      const stars = document.getElementById('mStars').textContent, sub = document.getElementById('mTourSub').textContent;
      T.G.manual = true; document.getElementById('mContinue').click();
      for (let i = 0; i < 30 && T.G.loadingCourse; i++) await new Promise((ok) => setTimeout(ok, 200));
      return { changed: diff, cards, sections, stars, sub, resumed: T.G.round && { course: T.E.COURSES[T.G.round.course].name, hole: T.G.holeIdx + 1, holes: T.G.round.holes.length, scores: T.G.scores } };
    }, saved);
    r.kind = kind; r.errors = A.errs.concat(B.errs); res.push(r);
    console.log(JSON.stringify(r));
    await B.ctx.close(); B.s.close();
  }
  await br.close();
  process.exit(res.every((r) => !r.changed.length && !r.errors.length && r.resumed && r.resumed.hole === 5) ? 0 : 1);
})();
