// round 8: pictures of the real holes. OUT=dir node test/holes8.js [hole numbers, e.g. 1,12,13] [page.html]
const { chromium } = require('playwright'), path = require('path');
(async () => {
  const list = (process.argv[2] || '1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18').split(',').map(Number), OUT = process.env.OUT || '.';
  const br = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const pg = await (await br.newContext({ viewport: { width: 393, height: 852 }, hasTouch: true })).newPage(), errs = [];
  pg.on('pageerror', (e) => errs.push(e.message));
  await pg.route(/^https?:/, (r) => /three\.min/.test(r.request().url()) ? r.fulfill({ path: path.join(__dirname, '../three.min.js'), contentType: 'application/javascript' }) : r.abort());
  await pg.goto('file://' + path.resolve(process.argv[3] || path.join(__dirname, '../tempo-golf.html')), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__tempo, null, { timeout: 60000 });
  for (const h of list) {
    const info = await pg.evaluate((h) => {
      const T = window.__tempo, G = T.G; G.manual = true; const t0 = performance.now();
      T.startRound({ kind: 'tour', idx: 24, seed: 'tour-24', tier: 6, course: 4 }, Array(h - 1).fill(4)); const ms = performance.now() - t0;
      let n = 0; while (G.mode !== 'aim' && n++ < 1500) T.tick(1 / 60, false); for (let i = 0; i < 90; i++) T.tick(1 / 60, i === 89);
      const I = T.renderer ? T.renderer.info.render : null; return { mode: G.mode, ms: Math.round(ms), trees: G.hole.trees.length, info: I && { calls: I.calls, tris: I.triangles } };
    }, h);
    await pg.screenshot({ path: OUT + '/h' + h + '_tee.png' });
    await pg.evaluate(() => {   // straight down on the whole hole
      const T = window.__tempo, G = T.G, b = G.hole.bounds, c = T.camera, fog = c.parent, H = Math.max((b.maxZ - b.minZ), (b.maxX - b.minX) * 852 / 393) / 2 / Math.tan(c.fov * Math.PI / 360);
      let sc = T.ballMesh.parent; while (sc.parent) sc = sc.parent; const f = sc.fog; sc.fog = null; const far = c.far; c.far = 5000;
      c.position.set((b.minX + b.maxX) / 2, H, (b.minZ + b.maxZ) / 2); c.up.set(0, 0, 1); c.lookAt((b.minX + b.maxX) / 2, 0, (b.minZ + b.maxZ) / 2); c.updateProjectionMatrix(); c.updateMatrixWorld(); T.renderer.render(sc, c);
      c.up.set(0, 1, 0); c.far = far; sc.fog = f;
    });
    await pg.screenshot({ path: OUT + '/h' + h + '_top.png' });
    await pg.evaluate(() => {   // a chip shot's view of the green
      const T = window.__tempo, G = T.G, h = G.hole, p = h.pointAtS(h.len - 45); G.ball.place(h, p.x, p.z); G.lie = h.surface(p.x, p.z); G.club = 10; G.aim = Math.atan2(h.pin.x - p.x, h.pin.z - p.z); T.snap && T.snap(); for (let i = 0; i < 90; i++) T.tick(1 / 60, i === 89);
    });
    await pg.screenshot({ path: OUT + '/h' + h + '_green.png' });
    console.log(h, JSON.stringify(info));
  }
  console.log('errors', errs); await br.close();
})();
