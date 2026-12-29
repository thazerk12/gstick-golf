// round 30 (F-047): the drop into the cup is worked out when the ball goes in and its sound scheduled whole (Snd.cupDrop). This holes
// putts in the game (simulated clock) with sound on and checks, with FEEL.sound.cupDrop.on (off = the round 8 per-contact recordings, which must still play), that the contacts handed to the sound are the ones the drop then
// takes on screen (same kinds, same times), that the per-frame cup and rattle sounds stay quiet, and no page errors.
// usage: node test/cupdrop30.js [page.html]
const PW = process.env.PW || '/opt/npm-tools/node_modules/playwright', { chromium } = require(PW);
const path = require('path'), fs = require('fs');
const SRC = path.resolve(process.argv[2] || path.join(__dirname, '../tempo-golf.html'));
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME || '/opt/pw-browsers/chromium-1194/chrome-linux/chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
  const page = await (await browser.newContext({ viewport: { width: 402, height: 874 } })).newPage();
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.addInitScript(() => { const real = performance.now.bind(performance); window.__sim = { on: false, t: 0 }; performance.now = () => (window.__sim.on ? window.__sim.t : real()); });
  await page.route('**/three.min.js', r => r.fulfill({ path: path.join(__dirname, '../three.min.js'), contentType: 'application/javascript' }));
  const f = '/tmp/cupdrop30.html';
  fs.writeFileSync(f, '<!doctype html><html><head><meta charset="utf-8"></head><body>' + fs.readFileSync(SRC, 'utf8') + '</body></html>');
  await page.goto('file://' + f);
  await page.waitForFunction(() => window.__tempo && window.__tempo.G.mode === 'menu', null, { timeout: 180000 });
  await page.evaluate(async () => { const S = window.__tempo.Snd; S.init(); await S.ready; await new Promise((ok) => setTimeout(ok, 1500)); });
  const res = await page.evaluate(() => {
    const T = window.__tempo, G = T.G, E = T.E, S = T.Snd, sim = window.__sim, out = [];
    const calls = []; const cd = S.cupDrop; S.cupDrop = (hits, still) => { calls.push({ hits: hits.slice(), still }); return cd(hits, still); };
    const plays = []; const pl = S.play; S.play = (n, a) => { plays.push(n); return pl(n, a); };
    T.save().seenHow = true; T.save().shots = 99;
    T.startRound({ kind: 'quick', seed: 'frame-4', tier: 2, course: 0 }); G.manual = true; sim.base = performance.now(); sim.on = true; let k = 0;
    const tick = (n) => { for (let i = 0; i < n; i++) { k++; sim.t = sim.base + k * 1000 / 60; T.tick(1 / 60, false); } };
    for (let i = 0; i < 900 && G.mode !== 'aim'; i++) tick(1);
    const h = G.hole, pin = h.pin;
    const sim1 = (sx, sz, v, aim) => { const b = new E.Ball(); b.place(h, sx, sz); b.putt(h, v, aim); const ev = []; let n = 0; while ((b.state === 'roll' || b.state === 'air') && n < 20000) { ev.length = 0; b.step(h, E.DT, ev); n++; } return b.state === 'holed'; };
    const find = (dist, extra) => { for (let a = 0; a < 6.28; a += 0.2) { const sx = pin.x + Math.cos(a) * dist, sz = pin.z + Math.sin(a) * dist; if (h.greenQ(sx, sz) > 0.95) continue; const aim0 = Math.atan2(pin.x - sx, pin.z - sz), v = E.puttSpeed(h, dist + extra);
      for (let o = 0; o <= 0.12; o += 0.0005) for (const sg of [1, -1]) if (sim1(sx, sz, v, aim0 + sg * o)) return { sx, sz, v, aim: aim0 + sg * o }; } return null; };
    const CD = T.FEEL.sound.cupDrop, wasOn = CD.on;
    for (const [name, dist, extra, on] of [['centre3m', 3, 0.35, true], ['firm2m', 2, 1.6, true], ['dying4m', 4, 0.05, true], ['centre3m-off', 3, 0.35, false]]) {
      CD.on = on;
      const P = find(dist, extra); if (!P) { out.push({ name, error: 'no putt found' }); continue; }
      calls.length = 0; plays.length = 0;
      for (const id of ['toast', 'banner']) document.getElementById(id).classList.remove('show');
      G.ball.place(h, P.sx, P.sz); G.ball.state = 'rest'; G.lie = h.surface(P.sx, P.sz); G.club = E.CLUBS.length - 1; G.aim = P.aim; G.mode = 'aim'; G.sinkS = null; G.shot = null; G.strokes = 1;
      T.setupClub(G.club); tick(40);
      G.shot = { club: 'PT', putt: true, sx: P.sx, sz: P.sz, lie: G.lie, power: 0.5, dev: 0, landed: false, carry: 0 };
      G.ball.putt(h, P.v, P.aim); G.mode = 'flight'; G.acc = 0; G.ip.x = G.ball.x; G.ip.y = G.ball.y; G.ip.z = G.ball.z;
      for (let i = 0; i < 600; i++) { tick(1); const ho = T.state().holeOut; if (ho && ho.still) break; }
      const q = G.sinkS, real = q ? q.hits : [], plan = calls[0] ? calls[0].hits : [];
      const same = real.length === plan.length && real.every((r, i) => r[1] === plan[i][1] && Math.abs(r[0] - plan[i][0]) < 1.01);
      out.push({ name, on, calls: calls.length, planned: !!(q && q.planned), same, real: real.map((r) => r[1][0] + r[0]), plan: plan.map((r) => r[1][0] + r[0]), perFrameCupSounds: plays.filter((n) => n === 'cup' || n === 'rattle' || n === 'pin').length });
    }
    CD.on = wasOn; return out;
  });
  let bad = errs.length;
  for (const r of res) { console.log(JSON.stringify(r)); if (r.error || r.calls !== 1 || !r.same || (r.on ? (!r.planned || r.perFrameCupSounds) : (r.planned || !r.perFrameCupSounds))) bad++; }
  console.log(bad ? 'FAIL' : 'OK', 'errors', errs); await browser.close(); process.exit(bad ? 1 : 0);
})();
