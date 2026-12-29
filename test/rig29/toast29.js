// Round 29: the toast never covers a side button (Look / FF) at phone sizes, on the green
'use strict';
const K = require('../kit/lib.js'), path = require('path');
const SITE = path.resolve(process.argv[2] || K.REPO);
(async () => {
  let bad = 0;
  for (const [W, H] of [[360, 780], [390, 844], [430, 932]]) {
    const g = await K.openGame(SITE, { dpr: 2, W, H, sim: true }), pg = g.pg;
    await pg.waitForTimeout(800);
    await pg.evaluate(() => { const n = document.getElementById('scrNotice'); if (n && !n.hidden) document.getElementById('nKeep').click(); const T = window.__tempo; T.save().seenHow = true; T.save().settings.flyover = false; T.G.manual = true; window.__sim.on = true; window.__sim.t = 1e6; T.startRound(T.quickDef(T.E.COURSES.findIndex((c) => c.key === 'little-course'))); });
    await pg.waitForFunction(() => !window.__tempo.G.loadingCourse, null, { timeout: 120000 });
    const r = await pg.evaluate(() => {
      const T = window.__tempo, G = T.G; for (let k = 0; k < 2400 && G.mode !== 'aim'; k++) { window.__sim.t += 16.7; T.tick(1 / 60, false); }
      document.getElementById('btnLook').hidden = false;
      const out = [];
      for (const [q, d] of [['PURE', ''], ['THAT IS A CART RIDE', 'Out of bounds: stroke and distance from the tee box'], ['', 'Low Power Mode caps the game at 30 frames a second. Turning it off makes the swing smoother']]) {
        T.showToast(q, d, 3000); const a = document.getElementById('toast').getBoundingClientRect(), b = document.getElementById('btnLook').getBoundingClientRect();
        out.push({ q, over: a.right > b.left && a.left < b.right && a.bottom > b.top && a.top < b.bottom, toast: [a.left, a.top, a.right, a.bottom].map(Math.round), look: [b.left, b.top, b.right, b.bottom].map(Math.round) });
      }
      return out;
    });
    for (const x of r) { console.log((x.over ? 'FAIL ' : 'ok   ') + W + 'x' + H + ' ' + JSON.stringify(x)); if (x.over) bad++; }
    await g.close();
  }
  console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
})();
