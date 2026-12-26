// round 8: pictures of the green: grid and relief from a putt, a landing's puff and ball mark, a bunker beside a smaller green. OUT=dir node test/land8.js
const { chromium } = require('playwright'), path = require('path'), OUT = process.env.OUT || '.';
(async () => {
  const br = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const pg = await (await br.newContext({ viewport: { width: 393, height: 852 }, hasTouch: true, deviceScaleFactor: 2 })).newPage(), errs = []; pg.on('pageerror', (e) => errs.push(e.message));
  await pg.route(/^https?:/, (r) => /three\.min/.test(r.request().url()) ? r.fulfill({ path: path.join(__dirname, '../three.min.js'), contentType: 'application/javascript' }) : r.abort());
  await pg.goto('file://' + path.resolve(process.argv[2] || path.join(__dirname, '../tempo-golf.html'))); await pg.waitForFunction(() => window.__tempo && window.__tempo.G.mode === 'menu', null, { timeout: 60000 });
  const start = (idx, hole) => pg.evaluate(([idx, n]) => { const T = window.__tempo, G = T.G, ev = T.E.EVENTS[idx]; T.save().seenHow = true; G.manual = true; T.startRound({ kind: 'tour', idx, seed: 'tour-' + idx, tier: ev.tier, course: ev.course }, Array(n - 1).fill(4)); let i = 0; while (G.mode !== 'aim' && i++ < 1500) T.tick(1 / 60, false); for (let k = 0; k < 200; k++) T.tick(1 / 60, false); }, [idx, hole]);
  const putt = async (n) => { await pg.evaluate(() => { const T = window.__tempo, G = T.G, h = G.hole; let bx, bz, m = 1e9; for (let a = 0; a < 60; a++) { const x = h.pin.x + Math.sin(a / 9.55) * 7, z = h.pin.z + Math.cos(a / 9.55) * 7; if (h.surface(x, z) === 4 && h.height(x, z) < m) { m = h.height(x, z); bx = x; bz = z; } } G.ball.place(h, bx, bz); G.ball.state = 'rest'; G.lie = 4; G.club = 12; T.setupClub(12); G.camYaw = null; G.aim = Math.atan2(h.pin.x - bx, h.pin.z - bz); T.snap(); for (let i = 0; i < 90; i++) T.tick(1 / 60, i === 89); }); await pg.screenshot({ path: OUT + '/' + n }); };
  await start(3, 2); await putt('putt_tour.png'); await start(24, 14); await putt('putt_a14.png');
  await start(3, 2);
  const land = await pg.evaluate(() => { const T = window.__tempo, G = T.G, E = T.E, h = G.hole, c = E.CLUBS[8];
    const p = h.pointAtS(h.len - 95), aim = Math.atan2(h.green.x - p.x, h.green.z - p.z), lie = h.surface(p.x, p.z); let pw = 0;
    for (let k = 0.5; k <= 1 && !pw; k += 0.02) { const b = new E.Ball(), s = E.shotParams(c, k, 0, lie, T.save().upg), ev = []; b.place(h, p.x, p.z); b.launch(s.speed, s.launch, aim, s.spin, 0); while (!b.landed && b.state === 'air') b.step(h, E.DT, ev); if (h.surface(b.x, b.z) === 4 && h.greenQ(b.x, b.z) < 0.6) pw = k; }
    G.ball.place(h, p.x, p.z); G.ball.state = 'rest'; G.lie = lie; G.aim = aim; G.club = 8; G.mode = 'aim'; T.setupClub(8); T.snap(); G.ballMarks = 0;
    T.takeShot(pw, 0, 1); let i = 0; while (!G.ballMarks && i++ < 700) T.tick(1 / 60, false);
    for (let j = 0; j < 4; j++) T.tick(1 / 60, j === 3); return { pw, lie, frames: i, marks: G.ballMarks, surf: G.shot && G.shot.landSurf, carry: G.shot && G.shot.carry, mode: G.mode }; });
  console.log(land); await pg.screenshot({ path: OUT + '/land_puff.png' });
  await pg.evaluate(() => { const T = window.__tempo, G = T.G; for (let i = 0; i < 900 && G.mode !== 'aim'; i++) T.tick(1 / 60, false); for (let i = 0; i < 60; i++) T.tick(1 / 60, i === 59); }); await pg.screenshot({ path: OUT + '/land_after.png' });
  await pg.evaluate(() => { const T = window.__tempo, c = T.camera, w = T.world.group, m = w.children.filter((o) => o.isMesh && o.renderOrder === 2 && o.scale.x < 0.2).pop(), b = m.position; let sc = w; while (sc.parent) sc = sc.parent; c.position.set(b.x + 0.5, b.y + 0.45, b.z + 0.5); c.lookAt(b.x, b.y, b.z); c.updateMatrixWorld(); T.renderer.render(sc, c); }); await pg.screenshot({ path: OUT + '/mark_close.png' });
  await pg.evaluate(() => { const T = window.__tempo, c = T.camera, g = T.G.hole.green, y = T.G.hole.height(g.x, g.z); let sc = T.world.group; while (sc.parent) sc = sc.parent; c.position.set(g.x + 20, y + 38, g.z - 34); c.lookAt(g.x, y, g.z); c.updateMatrixWorld(); T.renderer.render(sc, c); }); await pg.screenshot({ path: OUT + '/green_top.png' });
  console.log('errors', errs); await br.close();
})();
