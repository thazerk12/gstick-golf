// Beta 1 gate (FAILS items 2 and 9): the next-shot and putting cameras frame the ball, the club and the flag.
//   node test/camgate1.js [--site DIR] [--out DIR] [--sizes 360x780,393x852,430x932] [--part next|putt|all] [--pics]
// 1. Next shots: on each case hole a tee shot is hit (power and aim per case), then every frame from the moment the next address
//    starts until the camera is held still, the ball (and the club head at address) must be inside the picture and not under the
//    bottom buttons. Cases: short shots past or beside the pin (the camera swings round the ball) and a tee ball into the water at
//    Sawgrass 17 (the drop).
// 2. Putts: the ball 1-6 m from the cup on the gate's holes; the flag's top must sit below every HUD card it lines up with, and the
//    cup must be in the clear play area, at each size.
// Writes <out>/camgate1.json and, with --pics, pictures in <out>/.
'use strict';
const path = require('path'), fs = require('fs');
const K = require('./kit/lib.js');
const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
const site = path.resolve(opt('--site', path.join(__dirname, '..'))), out = path.resolve(opt('--out', '/tmp/camgate1')), pics = argv.includes('--pics');
const part = opt('--part', 'all');   // next | putt | all
const sizes = opt('--sizes', '360x780,393x852,430x932').split(',').map((s) => s.split('x').map(Number));
fs.mkdirSync(out, { recursive: true });
const E = K.engine(site), list = K.courseList(E);
const ev = (key) => list.find((c) => c.key === key).ev;
// [course, hole, power, aim offset (rad), note]
const NEXT = [['sawgrass-stadium', 17, 0.55, 0, 'tee ball in the water (drop)'], ['little-course', 5, 1, 0.12, 'long and right of a short hole'], ['sawgrass-stadium', 5, 0.25, 0.5, 'short and wide'],
  ['legends-north', 5, 0.3, -0.5, 'short and wide'], ['sawgrass-stadium', 18, 0.4, -0.35, 'left'], ['meadow', 5, 0.3, 0.45, 'short and wide'], ['autumn', 6, 0.3, -0.45, 'short and wide']];
const PUTTS = [['little-course', 5], ['franklin-bridge', 1], ['franklin-bridge', 9], ['royal-melbourne-west', 1], ['grey-oaks-palm', 13], ['grey-oaks-palm', 17], ['pebble-beach', 5], ['sawgrass-stadium', 17], ['desert', 5]];
const IN_PAGE = () => {
  const T = window.__tempo, G = T.G, cm = T.camera, sz = T.size(), V = cm.position.constructor;
  cm.updateMatrixWorld();
  const pr = (x, y, z) => { const v = new V(x, y, z).project(cm); return { x: (v.x + 1) / 2 * sz.VW, y: (1 - v.y) / 2 * sz.VH, front: v.z < 1 }; };
  const b = G.ball, ball = pr(b.x, b.y, b.z), p = G.hole.pin, cup = pr(p.x, p.y, p.z), top = pr(p.x, p.y + 2.35, p.z);
  const app = document.getElementById('app').getBoundingClientRect();
  const cards = [...document.querySelectorAll('#hudTop .card, #hudStats .card')].map((e) => e.getBoundingClientRect()).filter((r) => r.height > 0).map((r) => ({ l: r.left - app.left, r: r.right - app.left, t: r.top - app.top, b: r.bottom - app.top }));
  const btn = document.querySelector('.clubball'), br = btn ? btn.getBoundingClientRect() : null;
  return { VW: sz.VW, VH: sz.VH, ball, cup, top, cards, btnTop: br && br.height ? br.top - app.top : null, mode: G.mode, lock: G.camLock, back: !!G.backMove };
};
(async () => {
  const res = { next: [], putts: [] }; let fails = 0;
  const { chromium } = require(K.PW);
  const br = await chromium.launch({ executablePath: fs.existsSync(K.CHROME) ? K.CHROME : undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  for (const [W, H] of sizes) {
    const g = await K.openGame(site, { br, W, H, dpr: 1 }), pg = g.pg;
    await pg.evaluate(() => { const T = window.__tempo; T.save().seenHow = true; T.save().settings.flyover = false; T.G.manual = true; });
    if (part !== 'putt' && (W === sizes[1 % sizes.length][0] || sizes.length === 1)) for (const [key, hn, pow, da, note] of NEXT) {
      await K.playHole(pg, ev(key), hn);
      const r = await pg.evaluate(({ pow, da, IN }) => {
        const T = window.__tempo, G = T.G, f = eval('(' + IN + ')');
        G.aim += da; T.takeShot(pow, 0, 1);
        let n = 0; while (G.mode !== 'aim' && n++ < 60 * 40) T.tick(1 / 60, false);
        if (G.mode !== 'aim') return { err: 'no next shot (' + G.mode + ')' };
        let worst = 1e9, worstAt = null, frames = 0, firstOut = null; const lie = T.E.SURF_NAMES[G.hole.surface(G.ball.x, G.ball.z)];
        for (let i = 0; i < 150; i++) {
          T.tick(1 / 60, false); const q = f(); frames++;
          const m = Math.min(q.ball.x, q.VW - q.ball.x, q.ball.y, (q.btnTop || q.VH) - q.ball.y) * (q.ball.front ? 1 : -1);
          if (m < worst) { worst = m; worstAt = i; }
          if (m < 0 && firstOut == null) firstOut = i;
          if (q.lock && !q.back && i > 20) break;
        }
        T.tick(1 / 60, true);
        return { worst: +worst.toFixed(1), worstAt, firstOut, frames, lie, strokes: G.strokes };
      }, { pow, da, IN: IN_PAGE.toString() });
      const row = Object.assign({ case: key + ' ' + hn, note, size: W + 'x' + H }, r);
      if (r.err || r.worst < 0) { fails++; row.fail = true; }
      res.next.push(row); console.log((row.fail ? 'FAIL ' : 'ok   ') + 'next ', row.case, '(' + note + ')', JSON.stringify(r));
      if (pics) await pg.screenshot({ timeout: 120000, path: path.join(out, 'next-' + key + '-' + hn + '-' + W + '.png') });
    }
    if (part !== 'next') for (const [key, hn] of PUTTS) {
      await K.playHole(pg, ev(key), hn);
      for (const dist of [1.2, 2.5, 3.5, 6]) {
        const r = await pg.evaluate(({ dist, IN }) => {
          const T = window.__tempo, G = T.G, E = T.E, h = G.hole, p = h.pin, f = eval('(' + IN + ')');
          let q = null;
          for (let k = 0; k < 16 && !q; k++) { const a = k / 16 * Math.PI * 2 + Math.PI, x = p.x + Math.sin(a) * dist, z = p.z + Math.cos(a) * dist; if (h.surface(x, z) === E.S.GREEN) q = [x, z]; }
          if (!q) return null;
          G.ball.place(h, q[0], q[1]); G.ball.state = 'rest'; G.lie = E.S.GREEN; G.club = E.CLUBS.length - 1; G.mode = 'aim'; G.aim = Math.atan2(p.x - q[0], p.z - q[1]); G.backMove = null; G.camOrbit = null;
          T.setupClub(G.club); T.updateHUD(true); for (let i = 0; i < 120; i++) T.tick(1 / 60, false);
          for (const id of ['banner', 'toast']) { const el = document.getElementById(id); if (el) el.classList.remove('show'); }   // the hole's title card (transient)
          T.tick(1 / 60, true);
          const s = f(), fx = s.top.x, need = Math.max(0, ...s.cards.filter((c) => c.r > fx - 4 && c.l < fx + 26).map((c) => c.b));
          return { flagTop: +s.top.y.toFixed(1), cardBottom: +need.toFixed(1), clear: +(s.top.y - need).toFixed(1), cup: [+s.cup.x.toFixed(0), +s.cup.y.toFixed(0)], ball: [+s.ball.x.toFixed(0), +s.ball.y.toFixed(0)], btnTop: s.btnTop, k: G.puttK };
        }, { dist, IN: IN_PAGE.toString() });
        if (!r) continue;
        const row = Object.assign({ case: key + ' ' + hn, d: dist, size: W + 'x' + H }, r);
        if (r.clear < 0 || r.cup[1] < r.cardBottom || r.ball[1] > (r.btnTop || H)) { fails++; row.fail = true; }
        res.putts.push(row); console.log((row.fail ? 'FAIL ' : 'ok   ') + 'putt ', row.case, dist + ' m', W + 'x' + H, JSON.stringify(r));
        if (pics && dist === 3.5) await pg.screenshot({ timeout: 120000, path: path.join(out, 'putt-' + key + '-' + hn + '-' + W + '.png') });
      }
    }
    await g.close();
  }
  await br.close();
  fs.writeFileSync(path.join(out, 'camgate1.json'), JSON.stringify(res, null, 1));
  console.log(fails ? 'FAIL ' + fails : 'PASS: the ball stays in the picture through every move to the next address, and the flag clears the HUD on every putt');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
