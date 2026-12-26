// round 13: test/courses11.js for the nine round 13 courses (and Augusta, to compare): each course's file loads when first played,
// every hole builds, and the drawing cost at the tee against Augusta's. OUT=dir node test/courses13.js [WxH] [frames]
// Frame times are under SwiftShader (software); compare the courses with each other, not with a phone.
const { chromium } = require('/opt/npm-tools/node_modules/playwright'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = path.join(__dirname, '..'), OUT = process.env.OUT || '/tmp/c13', [W, H] = (process.argv[2] || '393x852').split('x').map(Number), NF = +(process.argv[3] || 40);
const TYPES = { '.html': 'text/html', '.js': 'application/javascript', '.json': 'application/json', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const COURSES = [  // [course index, tour event, holes to measure (the first is pictured too)]
  [4, 24, [12, 1, 13]], [11, 31, [1, 5, 9]], [12, 32, [4, 1, 15]], [13, 33, [6, 1, 12]], [14, 34, [18, 1, 7]], [15, 35, [13, 1, 15]], [16, 36, [15, 1, 10]],
  [17, 37, [1, 9, 2]], [18, 38, [11, 1, 4]], [19, 39, [10, 1, 4]],
].filter((c) => !process.env.ONLY || process.env.ONLY.split(',').includes(String(c[0])));
fs.mkdirSync(OUT, { recursive: true });
const srv = http.createServer((q, r) => {
  const p = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html'));
  if (!p.startsWith(ROOT) || !fs.existsSync(p)) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(r);
}).listen(0);
(async () => {
  const port = srv.address().port;
  const br = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1194/chrome-linux/chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await br.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: +(process.env.DPR || 2), hasTouch: true, serviceWorkers: 'block' });
  const pg = await ctx.newPage(), errs = [];
  pg.on('pageerror', (e) => errs.push(e.message));
  await pg.route(/fonts\.(googleapis|gstatic)/, (r) => r.abort());
  await pg.goto('http://localhost:' + port + '/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__tempo && window.__tempo.G.mode === 'menu', null, { timeout: 120000 });
  const rows = [];
  for (const [c, ev, holes] of COURSES) {
    // load the course file the way the menu does, and time it
    const name = await pg.evaluate(({ c, ev }) => { const T = window.__tempo; T.save().seenHow = true; window.__t0 = performance.now(); T.G.manual = true; T.startRound(T.defFor('tour', ev)); return T.E.COURSES[c].name; }, { c, ev });
    await pg.waitForFunction(() => window.__tempo.G.mode !== 'menu' && !window.__tempo.G.loadingCourse, null, { timeout: 120000 });
    const loadMs = await pg.evaluate(() => Math.round(performance.now() - window.__t0));
    // every hole builds (engine + world), with the build time
    const build = await pg.evaluate(() => {
      const T = window.__tempo, E = T.E, G = T.G, out = [];
      for (let i = 0; i < G.round.holes.length; i++) { const t0 = performance.now(); const h = E.buildHole(G.round.holes[i]); const t1 = performance.now(); out.push({ n: i + 1, par: h.par, yd: h.yards, eng: Math.round(t1 - t0), trees: h.trees.length }); }
      return out;
    });
    for (const h of holes) {
      const r = await pg.evaluate(({ ev, h, NF }) => {
        const T = window.__tempo, G = T.G, gl = T.renderer.getContext();
        const t0 = performance.now(); T.startRound(T.defFor('tour', ev), Array(h - 1).fill(4)); const ms = performance.now() - t0;
        let n = 0; while (G.mode !== 'aim' && n++ < 1500) T.tick(1 / 60, false);
        for (let i = 0; i < 90; i++) T.tick(1 / 60, false);
        const px = new Uint8Array(4), sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);   // waits for the frame to finish
        for (let i = 0; i < 5; i++) { T.tick(1 / 60, true); sync(); }
        const ft = [];
        for (let i = 0; i < NF; i++) { const a = performance.now(); T.tick(1 / 60, true); sync(); ft.push(performance.now() - a); }
        ft.sort((a, b) => a - b); const I = T.renderer.info.render;
        return { hole: h, build: Math.round(ms), med: +ft[ft.length >> 1].toFixed(1), p90: +ft[Math.floor(ft.length * 0.9)].toFixed(1), calls: I.calls, tris: I.triangles, trees: G.hole.trees.length, mode: G.mode };
      }, { ev, h, NF });
      if (h === holes[0]) await pg.screenshot({ path: OUT + '/' + ev + '_h' + h + '_tee.png' });
      rows.push(Object.assign({ course: name, load: loadMs }, r));
      console.log(name, JSON.stringify(r));
    }
    // a look along the hole from above the tee, to see the backdrop (sea, hills)
    await pg.evaluate(() => {
      const T = window.__tempo, G = T.G, h = G.hole, c = T.camera; let sc = T.ballMesh.parent; while (sc.parent) sc = sc.parent;
      const p = h.pointAtS(h.len * 0.5); c.position.set(-p.x * 0.2, h.tee.y + 60, -80); c.lookAt(p.x, h.height(p.x, p.z), p.z); c.updateMatrixWorld(); T.renderer.render(sc, c);
    });
    await pg.screenshot({ path: OUT + '/' + ev + '_h' + holes[2] + '_high.png' });
    console.log(name, 'load', loadMs, 'ms; holes', build.map((b) => b.n + ':' + b.par + '/' + b.yd + 'yd/' + b.eng + 'ms').join(' '));
    rows.push({ course: name, holes: build });
  }
  fs.writeFileSync(OUT + '/courses13.json', JSON.stringify(rows, null, 1));
  console.log('errors', JSON.stringify(errs));
  await br.close(); srv.close();
})();
