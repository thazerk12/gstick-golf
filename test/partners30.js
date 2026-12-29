// round 30: with no gallery, the playing partners clap only a putt holed from 15 ft+, a hole-out from off the green, or a birdie or
// better (never a tap-in par). Calls finishHole on a Quick Play hole with each case and counts Snd.partners. node test/partners30.js [page]
const { chromium } = require(process.env.PW || '/opt/npm-tools/node_modules/playwright'), path = require('path');
const SRC = path.resolve(process.argv[2] || path.join(__dirname, '../index.html'));
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROME || '/opt/pw-browsers/chromium-1194/chrome-linux/chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const pg = await br.newPage(), errs = []; pg.on('pageerror', (e) => errs.push(e.message));
  await pg.route(/^https?:/, (r) => /three\.min/.test(r.request().url()) ? r.fulfill({ path: path.join(__dirname, '../three.min.js'), contentType: 'application/javascript' }) : r.abort());
  await pg.goto('file://' + SRC); await pg.waitForFunction(() => window.__tempo && window.__tempo.G.mode === 'menu', null, { timeout: 90000 });
  const res = await pg.evaluate(async () => {
    const T = window.__tempo, G = T.G; T.save().seenHow = true;
    T.startRound({ kind: 'quick', seed: 'p30', tier: 2, course: 0 }); G.manual = true; for (let i = 0; i < 900 && G.mode !== 'aim'; i++) T.tick(1 / 60, false);
    let n = 0; T.Snd.partners = () => { n++; };
    const h = G.hole, par = h.par, out = {}, ft = 0.3048;
    for (const [k, score, dist, putt] of [['tapInPar', par, 2 * ft, true], ['par20ft', par, 20 * ft, true], ['birdie3ft', par - 1, 3 * ft, true], ['chipInPar', par, 12, false], ['bogey30ft', par + 1, 30 * ft, true]]) {
      n = 0; G.scores.length = 0; G.shot = { putt, sx: h.pin.x + dist, sz: h.pin.z }; T.finishHole(score, false); await new Promise((ok) => setTimeout(ok, 700)); out[k] = n;
    }
    return { out, crowd: T.crowd().drawn };
  });
  const want = { tapInPar: 0, par20ft: 1, birdie3ft: 1, chipInPar: 1, bogey30ft: 1 }, bad = Object.keys(want).filter((k) => res.out[k] !== want[k]);
  console.log(JSON.stringify(res), bad.length || errs.length ? 'FAIL ' + bad + ' ' + errs : 'OK'); await br.close(); process.exit(bad.length || errs.length ? 1 : 0);
})();
