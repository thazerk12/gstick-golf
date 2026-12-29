// Round 32, the course player: plays holes on every course in a phone-size browser, captures what a player sees at the key
// moments (hole intro, tee, ball in the air, landing, next shot, putting, the cup, holing out) and measures as it goes.
//   node test/qa/play.js [--site DIR] [--out DIR] [--courses k1,k2] [--quick] [--shard i/n] [--holes 1,9,18] [--all-holes]
// Holes: --quick plays hole 1 and the middle hole; the default plays 1, every 4th and the last; --all-holes all of them.
// Measured: page errors; a shot that never ends (stuck ball); the ball resting off the ground; a camera jump in the hole intro;
// frame time per view (ratio to the course median and, when Augusta is in the run, to Augusta's); waits between shots and after
// holing out; text overlap / overflow at each moment; the green's grid drawn over the cup (pixels round the cup on the
// putting close-up against the same view with the grid hidden).
'use strict';
const path = require('path'), fs = require('fs');
const Q = require('./qalib.js');
const o = Q.args('qa-play'), rep = new Q.QAReport('qa-play', o);
const STUCK_S = 40, WAIT_SHOT_S = 2.5, WAIT_HOLED_S = 7;   // F-006: ~1 s between shots, ~4 s after holing out (margins for the bot)

async function shot(pg, file, scale) { await pg.screenshot({ path: file, scale: scale || 'device', timeout: 180000 }); return file; }
const tickN = (pg, n, draw) => pg.evaluate(({ n, draw }) => { const T = window.__tempo; for (let i = 0; i < n; i++) T.tick(1 / 60, draw && i === n - 1); }, { n, draw });

async function pinCheck(pg, c, h, where, img, view) {
      // the pin marker (Taylor kept today's yellow flag, Dec 29): the cloth's colour on the overlay canvas against PALETTE.yellow
  const pm = await pg.evaluate(() => {
        const T = window.__tempo, G = T.G, pin = G.hole.pin, cm = T.camera, F = T.FEEL.pinMarker, sz = T.size();
        if (!G.pinMarker) return { shown: false };
        const v = new cm.position.constructor(pin.x, pin.y + 2.3, pin.z).project(cm), k = F.h / 18, x = (v.x * 0.5 + 0.5) * sz.VW + 4 * k, y = (0.5 - v.y * 0.5) * sz.VH - 3 - F.h + 3.5 * k;
        const cv = [...document.querySelectorAll('canvas')].find((c) => { try { return !!c.getContext('2d'); } catch (e) { return false; } }); if (!cv) return { shown: true, read: false };
        const s = cv.width / sz.VW, d = cv.getContext('2d').getImageData(Math.round(x * s), Math.round(y * s), 1, 1).data, Y = T.PALETTE.yellow;
        const yr = (Y >> 16) & 255, yg = (Y >> 8) & 255, yb = Y & 255;
        return { shown: true, read: true, px: [d[0], d[1], d[2], d[3]], yellow: [yr, yg, yb], off: Math.abs(d[0] - yr) + Math.abs(d[1] - yg) + Math.abs(d[2] - yb) };
      }).catch((e) => ({ err: e.message }));
      rep.metric('pinmarker_' + c.key + '_' + h + '_' + view, pm);
      if (pm.read && pm.px[3] > 100 && pm.off > 90) rep.add('ship', 'fix', 'pin-marker-colour', 'the pin marker over the flag is not today\'s yellow (cloth reads rgb ' + pm.px.slice(0, 3).join(',') + '); Taylor kept the yellow flag', { where: where + ', ' + view, img, numbers: pm });
  return pm;
}
async function playCourse(br, c, holesWanted) {
  const [PW_, PH_] = (o.xi('--size') || '393x852').split('x').map(Number);
  const g = await Q.openGame(o.site, { br, W: PW_, H: PH_, dpr: 2 });
  const pg = g.pg, where0 = c.name + ((o.xi('--size') || '393x852') !== '393x852' ? ' @ ' + o.xi('--size') : '');
  const dir = path.join(o.out, 'img', c.key + (o.xi('--size') ? '-' + o.xi('--size') : '')); fs.mkdirSync(dir, { recursive: true });
  const ft = [];
  try {
    await pg.evaluate(() => { const T = window.__tempo, S = T.save(); S.seenHow = true; S.settings.flyover = true; T.G.manual = true; });
    // --bag tour: play with a tour player's bag (the fresh save is the U.S. Kids starter set, whose 156 yd driver reads wrong on a
    // tour course). The best-stepped club per slot, bought with test money and put in the bag
    if (o.xi('--bag') === 'tour') {
      const got = await pg.evaluate(() => {
        const S = window.__tempo.save(), B = window.Bag; S.coins = 1e8; const out = [];
        const best = {};
        for (const id of Object.keys(B.HEAD)) { const h = B.HEAD[id]; if (h.hidden || !h.slots) continue;
          const st = typeof B.stepOf === 'function' ? B.stepOf(h) : (/tour|players/i.test(h.tier || '') ? 3 : 1);
          const k = h.kind + ':' + h.slots.join(','); if (!best[k] || st > best[k].st) best[k] = { id, st, h }; }
        const pick = (slot, kind) => Object.values(best).filter((b) => b.h.kind === kind && b.h.slots.indexOf(slot) >= 0).sort((a, b) => b.st - a.st || b.h.slots.length - a.h.slots.length)[0];
        const done = new Set();
        for (const [slot, kind] of [['DR', 'wood'], ['3W', 'wood'], ['5I', 'iron'], ['GW', 'wedge'], ['PT', 'putter']]) {
          const b = pick(slot, kind); if (!b || done.has(b.id)) continue; done.add(b.id);
          const err = B.buy(S, b.id, b.h.slots); out.push(b.id + (err ? ' (' + err + ')' : ''));
          for (const c of (S.eq.inv || [])) if (c.item === b.id) B.equip(S.eq, c.uid);
        }
        window.__tempo.save && T_save(); function T_save() { try { localStorage.setItem('tempo-golf-v1', JSON.stringify(S)); } catch (e) {} }
        return out;
      });
      rep.note = (rep.note || '') + 'Tour bag: ' + got.join(', ') + '. ';
    }
    // the number of holes as the game deals them (a 9-hole course is 9, whatever the event's template says)
    await pg.evaluate((ev) => { const T = window.__tempo; T.startRound(T.defFor('tour', ev)); }, c.ev);
    await pg.waitForFunction(() => !window.__tempo.G.loadingCourse, null, { timeout: 120000 });
    const nHoles = await pg.evaluate(() => window.__tempo.G.round.holes.length);
    const holes = holesWanted(nHoles);
    for (const h of holes) {
      const where = where0 + ' hole ' + h, tag = 'h' + String(h).padStart(2, '0');
      // the hole intro (hole 1 also has the course flyover): frames every 0.5 s, the camera's per-frame moves measured
      await pg.evaluate(({ ev, h }) => { const T = window.__tempo; T.startRound(T.defFor('tour', ev), Array(h - 1).fill(4)); }, { ev: c.ev, h });
      await pg.waitForFunction(() => !window.__tempo.G.loadingCourse, null, { timeout: 120000 });
      const intro = []; let jumps = [], nI = 0;
      for (let k = 0; k < 60; k++) {
        const r = await pg.evaluate(() => {
          const T = window.__tempo, G = T.G, cm = T.camera; let worst = 0, n = 0;
          let p0 = cm.position.clone(); for (let i = 0; i < 30 && G.mode !== 'aim'; i++) { T.tick(1 / 60, i === 29); const d = cm.position.distanceTo(p0); if (d > worst) worst = d; p0 = cm.position.clone(); n++; }
          T.tick(1 / 60, true); return { mode: G.mode, worst, n };
        });
        if (r.worst > 25) jumps.push(+r.worst.toFixed(1));
        if (k % 1 === 0 && intro.length < 16 && r.mode !== 'aim') intro.push(await shot(pg, path.join(dir, tag + '_intro_' + String(k).padStart(2, '0') + '.png'), 'css'));
        if (r.mode === 'aim') break; nI++;
      }
      if (intro.length) rep.cap({ area: 'courses', kind: 'strip', where, moment: h === 1 ? 'course flyover and hole intro' : 'hole intro', files: intro });
      if (jumps.length > 2) rep.add('fluid', 'polish', 'intro-camera-jump', 'the camera cuts or jumps ' + jumps.length + ' times (' + jumps.join(', ') + ' m in one frame) during the hole intro', { where, img: intro[0] });
      await tickN(pg, 90, true);
      // tee
      const tee = await shot(pg, path.join(dir, tag + '_tee.png'));
      for (let i = 0; i < 4; i++) ft.push({ view: 'tee', h, ms: await Q.frame(pg) });
      Q.checkFindings(rep, await pg.evaluate(`(${Q.CHECK.toString()})()`), where + ', at the tee', tee);
      rep.cap({ area: 'courses', kind: 'still', where, moment: 'tee shot address', file: tee });
      await pinCheck(pg, c, h, where, tee, 'tee');
      // the tee shot: frames while it flies, where it lands, the wait before the next shot
      const fly = await pg.evaluate(() => {
        const T = window.__tempo, G = T.G, b = G.ball; T.takeShot(0.97, 0, 1); const out = { t: 0, apexT: 0, apex: -1e9, landT: null, restT: null, aimT: null, mode: null };
        return out;
      });
      const flight = []; let t = 0, rest = null, aimAt = null, stuck = false, holedEarly = false, maxY = -1e9;
      for (let k = 0; k < STUCK_S * 4; k++) {
        const r = await pg.evaluate(() => { const T = window.__tempo, G = T.G, b = G.ball; for (let i = 0; i < 15; i++) T.tick(1 / 60, i === 14); return { mode: G.mode, st: b.state, y: b.y, x: b.x, z: b.z, gy: G.hole.height(b.x, b.z) }; });
        t += 0.25; maxY = Math.max(maxY, r.y);
        if (r.st === 'air' && flight.length < 4 && k % 2 === 1) flight.push(await shot(pg, path.join(dir, tag + '_flight_' + k + '.png'), 'css'));
        if (rest == null && (r.st === 'rest' || r.mode === 'aim' || r.mode === 'holed')) { rest = t; if (r.st === 'rest' && Math.abs(r.y - r.gy) > 0.05 && r.mode !== 'holed') rep.add('solid', 'fix', 'ball-off-ground', 'the tee shot came to rest ' + (r.y - r.gy).toFixed(2) + ' m off the ground', { where, numbers: r }); rep.cap({ area: 'courses', kind: 'still', where, moment: 'tee shot landed', file: await shot(pg, path.join(dir, tag + '_land.png')) }); }
        if (r.mode === 'holed') { holedEarly = true; break; }
        if (r.mode === 'aim' && rest != null) { aimAt = t; break; }
      }
      if (flight.length) rep.cap({ area: 'courses', kind: 'strip', where, moment: 'tee shot in the air', files: flight });
      if (rest == null) { stuck = true; rep.add('solid', 'blocker', 'stuck-ball', 'the tee shot never came to rest in ' + STUCK_S + ' s', { where }); }
      else if (aimAt != null && aimAt - rest > WAIT_SHOT_S) rep.add('time', 'polish', 'slow-next-shot', 'the next shot is ready ' + (aimAt - rest).toFixed(1) + ' s after the ball stops (aim about 1 s)', { where });
      if (aimAt != null) {
        await tickN(pg, 30, true);
        const nx = await shot(pg, path.join(dir, tag + '_next.png'));
        for (let i = 0; i < 3; i++) ft.push({ view: 'approach', h, ms: await Q.frame(pg) });
        rep.cap({ area: 'courses', kind: 'still', where, moment: 'second shot address', file: nx });
        await pinCheck(pg, c, h, where, nx, 'second shot');
        Q.checkFindings(rep, await pg.evaluate(`(${Q.CHECK.toString()})()`), where + ', second shot', nx);
      }
      if (stuck) continue;
      if (holedEarly) { await tickN(pg, 300, true); continue; }
      // the putt: the ball 3.5 m from the cup on the green, aimed at the cup; the close-up of the cup with and without the grid
      const put = await pg.evaluate(() => {
        const T = window.__tempo, G = T.G, E = T.E, h = G.hole, p = h.pin; let q = null;
        for (const [dx, dz] of [[2.5, 2.5], [-2.5, 2.5], [2.5, -2.5], [-2.5, -2.5], [3.5, 0], [0, 3.5], [-3.5, 0], [0, -3.5], [1.5, 1.5]]) if (h.surface(p.x + dx, p.z + dz) === E.S.GREEN) { q = [p.x + dx, p.z + dz]; break; }
        if (!q) return null;
        G.ball.place(h, q[0], q[1]); G.ball.state = 'rest'; G.lie = E.S.GREEN; G.club = E.CLUBS.length - 1; G.mode = 'aim'; G.aim = Math.atan2(p.x - q[0], p.z - q[1]);
        T.setupClub(G.club); T.snap(); for (let i = 0; i < 90; i++) T.tick(1 / 60, false); T.tick(1 / 60, true); T.updateHUD(true);
        return { d: Math.hypot(p.x - q[0], p.z - q[1]) };
      });
      if (put) {
        const pa = await shot(pg, path.join(dir, tag + '_putt.png'));
        for (let i = 0; i < 3; i++) ft.push({ view: 'green', h, ms: await Q.frame(pg) });
        rep.cap({ area: 'courses', kind: 'still', where, moment: 'putt address (green, grid, cup)', file: pa });
        Q.checkFindings(rep, await pg.evaluate(`(${Q.CHECK.toString()})()`), where + ', putting', pa);
        // the cup and the grid: the cup's screen spot, a crop with the grid on and off
        const cup = await pg.evaluate(() => {
          const T = window.__tempo, G = T.G, h = G.hole, p = h.pin, v = new T.camera.position.constructor(p.x, p.y + 0.01, p.z).project(T.camera), sz = T.size();
          return { x: (v.x + 1) / 2 * sz.VW, y: (1 - v.y) / 2 * sz.VH, vis: v.z < 1 };
        });
        if (cup.vis && cup.x > 20 && cup.y > 20 && cup.x < PW_ - 20 && cup.y < PH_ - 20) {
          const clip = { x: Math.max(0, cup.x - 40), y: Math.max(0, cup.y - 30), width: 80, height: 60 };
          const on = path.join(dir, tag + '_cup.png'); await pg.screenshot({ path: on, clip });
          rep.cap({ area: 'courses', kind: 'still', where, moment: 'the cup close up (grid lines must not cross it)', file: on });
          // grid over the cup: draw the same frame with the grid on and off and compare the pixels inside the cup's disc
          const gc = await pg.evaluate(() => {
            const T = window.__tempo, G = T.G, w = T.world, R = T.renderer, gl = R.getContext(), h = G.hole, p = h.pin, cm = T.camera;
            if (!w || !w.grid || !w.grid.visible) return { grid: false };
            let root = w.grid; while (root.parent) root = root.parent;
            const V = cm.position.constructor, c = new V(p.x, p.y + 0.002, p.z).project(cm), e = new V(p.x + T.E.CUP_R, p.y + 0.002, p.z).project(cm);
            const W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, cx = (c.x + 1) / 2 * W, cy = (c.y + 1) / 2 * H, r = Math.max(2, Math.hypot((e.x - c.x) / 2 * W, (e.y - c.y) / 2 * H));
            const x0 = Math.max(0, Math.floor(cx - r)), y0 = Math.max(0, Math.floor(cy - r)), n = Math.ceil(2 * r) + 1;
            const read = () => { R.render(root, cm); const px = new Uint8Array(n * n * 4); gl.readPixels(x0, y0, n, n, gl.RGBA, gl.UNSIGNED_BYTE, px); return px; };
            const a = read(); w.grid.visible = false; const b = read(); w.grid.visible = true; R.render(root, cm);
            let diff = 0, tot = 0;
            for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { if (Math.hypot(x0 + i - cx, y0 + j - cy) > r * 0.7) continue; tot++; const k = (j * n + i) * 4; if (Math.abs(a[k] - b[k]) + Math.abs(a[k + 1] - b[k + 1]) + Math.abs(a[k + 2] - b[k + 2]) > 60) diff++; }
            return { grid: true, rpx: +r.toFixed(1), share: tot ? +(diff / tot).toFixed(3) : 0 };
          });
          if (gc.grid && gc.share > 0.04) rep.add('ship', 'fix', 'grid-over-cup', 'the green\'s grid lines draw over the cup (' + Math.round(gc.share * 100) + '% of the cup\'s pixels change with the grid on)', { where, img: on, numbers: gc });
          rep.metric('gridcup_' + c.key + '_' + h, gc);
        }
        // putt it: the right pace for a flat roll to the cup + 0.4 m, straight
        const pr = await pg.evaluate((d) => { const T = window.__tempo; return T.puttPull(d + 0.4); }, put.d);
        await pg.evaluate((pw) => { const T = window.__tempo; T.takeShot(pw, 0, 1); }, pr);
        const roll = []; let holed = false, holedT = null, endT = null; t = 0;
        for (let k = 0; k < 80; k++) {
          const r = await pg.evaluate(() => { const T = window.__tempo, G = T.G; for (let i = 0; i < 15; i++) T.tick(1 / 60, i === 14); return { mode: G.mode, st: G.ball.state, card: !document.getElementById('scrCard') ? false : !document.getElementById('scrCard').hidden }; });
          t += 0.25;
          if (roll.length < 6 && (r.st === 'roll' || r.st === 'holed' || r.mode === 'holed') && k % 1 === 0) roll.push(await shot(pg, path.join(dir, tag + '_roll_' + k + '.png'), 'css'));
          if ((r.st === 'holed' || r.mode === 'holed') && !holed) { holed = true; holedT = t; }
          if (holed && (r.mode === 'aim' || r.mode === 'intro' || r.mode === 'card' || r.mode === 'flyover')) { endT = t; break; }
          if (!holed && r.mode === 'aim' && k > 2) { endT = t; break; }
        }
        if (roll.length) rep.cap({ area: 'courses', kind: 'strip', where, moment: holed ? 'putt rolling and holing out' : 'putt rolling (missed)', files: roll });
        if (holed && endT == null) rep.add('time', 'polish', 'slow-after-holeout', 'the game waits more than ' + (80 * 0.25 - holedT).toFixed(0) + ' s after holing out', { where });
        else if (holed && endT - holedT > WAIT_HOLED_S) rep.add('time', 'polish', 'slow-after-holeout', 'the next hole comes ' + (endT - holedT).toFixed(1) + ' s after holing out (aim about 4 s)', { where });
        rep.metric('putt_' + c.key + '_' + h, { d: +put.d.toFixed(2), holed, after: endT && holedT ? +(endT - holedT).toFixed(2) : null });
      } else rep.add('ship', 'note', 'no-green-spot', 'no green found 2.5-3.5 m from the pin to put the ball on', { where });
    }
    if (g.errs.length) rep.add('solid', 'blocker', 'page-errors', g.errs.length + ' page errors: ' + g.errs.slice(0, 3).join(' | '), { where: where0 });
  } catch (e) { rep.error(c.key + ': ' + (e.stack || e)); rep.add('solid', 'blocker', 'course-run-failed', 'the course player could not finish: ' + String(e.message || e).slice(0, 160), { where: where0 }); }
  await g.close();
  return ft;
}

(async () => {
  const E = Q.engine(o.site);
  let list = Q.shard(Q.courseList(E, o.courses), o.shard);
  const pick = (n) => {
    const hx = o.xi('--holes'); if (hx) return hx.split(',').map(Number).filter((h) => h <= n);
    if (o.has('--all-holes')) return Array.from({ length: n }, (_, i) => i + 1);
    if (o.quick) return [...new Set([1, Math.ceil(n / 2)])];
    const s = new Set([1, n]); for (let h = 5; h < n; h += 4) s.add(h); return [...s].sort((a, b) => a - b);
  };
  const { chromium } = require(Q.PW);
  const br = await chromium.launch({ executablePath: fs.existsSync(Q.CHROME) ? Q.CHROME : undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const all = {};
  for (const c of list) { const t0 = Date.now(); all[c.key] = await playCourse(br, c, pick); console.log(c.key, ((Date.now() - t0) / 1000).toFixed(0) + ' s'); }
  await br.close();
  // frame time: each course's median per view; ratio to Augusta's when it's here, else to the run's median
  const med = (a) => Q.q(a, 0.5), views = ['tee', 'approach', 'green'];
  const byC = {}; for (const [k, a] of Object.entries(all)) { byC[k] = {}; for (const v of views) { const x = a.filter((f) => f.view === v).map((f) => f.ms); if (x.length) byC[k][v] = +med(x).toFixed(1); } }
  rep.metric('frame_ms', byC);
  const ref = byC.augusta || null;
  for (const v of views) {
    const xs = Object.values(byC).map((b) => b[v]).filter((x) => x != null), base = ref && ref[v] ? ref[v] : med(xs);
    for (const [k, b] of Object.entries(byC)) if (b[v] != null && base && b[v] > base * 1.6 && b[v] - base > 6) rep.add('fluid', 'fix', 'slow-frames', 'the ' + v + ' view draws ' + (b[v] / base).toFixed(1) + 'x slower than ' + (ref ? 'Augusta' : 'the other courses') + ' (' + b[v] + ' vs ' + base.toFixed(1) + ' ms headless)', { where: k });
  }
  rep.write();
})();
