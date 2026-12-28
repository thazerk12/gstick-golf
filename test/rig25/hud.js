// Round 25: what a putt shows, in the browser (the built site). node test/rig25/hud.js [--site DIR] [--out DIR]
// On a few greens: at address the lie card reads the green in words (no "Plays" number, no inches); while pulling a putt there is no
// roll number and no target dash; after the putt the strip has no stroke number. A chip still gets its dash and number
'use strict';
const K = require('../kit/lib'), fs = require('fs'), path = require('path');
const o = K.args('rig25-hud'); o.out = o.out || '/tmp/r25-hud'; fs.mkdirSync(o.out, { recursive: true });
(async () => {
  const E = K.engine(o.site), list = K.courseList(E, ['little-course', 'augusta', 'pebble-beach']);
  const g = await K.openGame(o.site, { sim: true }), { pg } = g, rows = [];
  await pg.evaluate(() => {
    const T = window.__tempo; T.save().seenHow = true; T.save().shots = 99; window.__k = 0; window.__sim.base = performance.now();
    window.__tick = (n) => { const sim = window.__sim; sim.on = true; for (let i = 0; i < n; i++) { window.__k++; sim.t = sim.base + window.__k * 1000 / 60; T.tick(1 / 60, false); } };
    window.__ev = (type, x, y) => (type === 'pointerdown' ? document.getElementById('touch') : window).dispatchEvent(new PointerEvent(type, { pointerId: 9, clientX: x, clientY: y, button: 0, bubbles: true, isPrimary: true, pointerType: 'touch' }));
  });
  for (const c of list) for (const hn of [1, 4, 7]) {
    await K.playHole(pg, c.ev, hn);
    const r = await pg.evaluate(() => {
      const T = window.__tempo, G = T.G, E = T.E, S = E.S, h = G.hole, CV = T.CV, out = [];
      const txt = (id) => { const el = document.getElementById(id); return el ? (el.hidden || el.closest('[hidden]') ? '(hidden)' : el.textContent.trim()) : null; };
      const place = (x, z, ci) => { G.scores.length = Math.min(G.scores.length, G.holeIdx); G.ball.place(h, x, z); G.ball.state = 'rest'; G.lie = h.surface(x, z); G.club = ci; G.strokes = 0; G.aim = Math.atan2(h.pin.x - x, h.pin.z - z);
        G.mode = 'aim'; G.swing = G.press = G.shot = G.pendingShot = G.pending = G.sinkS = null; G.look = null; G.map = false; G.hold = false; G.camYaw = null; G.camLock = false;
        Object.assign(CV, { a: 0, v: 0, b: 0, phase: 'address', t: 0, shot: null, hit: false }); T.setupClub(ci); window.__tick(1); T.snap(); window.__tick(30); T.updateHUD(true); };
      const PT = E.CLUBS.findIndex((q) => q.putter), SW = E.CLUBS.findIndex((q) => q.id === 'SW');
      for (const [d, a] of [[2, 0.3], [5, 2.1], [9, 4.2]]) {
        const x = h.pin.x + Math.sin(a) * d, z = h.pin.z + Math.cos(a) * d; if (h.surface(x, z) !== S.GREEN) continue;
        place(x, z, PT);
        const dl = document.getElementById('lieDet'), addr = { fits: dl.scrollWidth <= dl.clientWidth + 1, w: dl.scrollWidth, cw: dl.clientWidth, lieDet: txt('lieDet'), words: T.puttReadWords(), slope: +E.puttRead(h, x, z, h.pin.x, h.pin.z).slope.toFixed(3) };
        // press at the chevron and pull 40% of the swing length, then look at the cards and the tick
        const X = 196, Y = 470, L = T.swingLen(); window.__ev('pointerdown', X, Y); window.__tick(2);
        for (let i = 1; i <= 20; i++) { window.__ev('pointermove', X, Y + L * 0.4 * i / 20); window.__tick(1); }
        window.__tick(6); T.updateHUD(true);
        const pull = { pwShown: !document.getElementById('liePw').hidden, pwPct: txt('pwPct'), pwCarry: txt('pwCarry'), tick: T.ticks ? T.ticks.target(false) : 'n/a', drawn: G.tickDrawn || null, lieDet: txt('lieDet') };
        for (let i = 1; i <= 6; i++) { window.__ev('pointermove', X, Y + L * 0.4 * (1 - i / 6) - 30 * i / 6); window.__tick(1); }
        window.__ev('pointerup', X, Y - 30);
        for (let i = 0; i < 40 && G.mode !== 'flight'; i++) window.__tick(1);
        window.__tick(10);
        const strip = { stPower: txt('stPower'), stThru: txt('stThruV') };
        out.push({ d, addr, pull, strip, shot: G.shot ? { putt: G.shot.putt, power: +G.shot.power.toFixed(3) } : null });
      }
      // a chip from just off the green: the dash and number are still there
      let chip = null;
      for (let k = 0; k < 24 && !chip; k++) { const a = k * 0.26, d = 14; const x = h.pin.x + Math.sin(a) * d, z = h.pin.z + Math.cos(a) * d; const s = h.surface(x, z); if (s === S.FAIRWAY || s === S.FRINGE || s === S.ROUGH) { if (s === S.FRINGE) continue; place(x, z, SW); for (let i = 0; i < 60; i++) window.__tick(1); chip = { lie: E.SURF_NAMES[s], target: T.ticks ? T.ticks.target(false) : 'n/a' }; } }
      return { hole: G.holeIdx + 1, putts: out, chip };
    });
    rows.push(Object.assign({ course: c.key }, r));
  }
  const errs = [...new Set(g.errs.map((e) => e.split('\n')[0]))];
  await g.close();
  const P = rows.flatMap((r) => r.putts);
  const sum = { putts: P.length, wordsOnCard: P.filter((p) => p.addr.lieDet && p.addr.lieDet === p.addr.words && !/\d/.test(p.addr.lieDet)).length,
    numberWhilePulling: P.filter((p) => p.pull.pwShown || /\d/.test(p.pull.lieDet || '')).length, puttTick: P.filter((p) => p.pull.tick || p.pull.drawn).length,
    stripNumber: P.filter((p) => p.strip.stPower !== '(hidden)').length, chipTargets: rows.filter((r) => r.chip && r.chip.target && r.chip.target.kind === 'chip').length, chips: rows.filter((r) => r.chip).length,
    overflow: P.filter((p) => !p.addr.fits).map((p) => p.addr.words + ' ' + p.addr.w + '/' + p.addr.cw), words: [...new Set(P.map((p) => p.addr.words))], errors: errs.slice(0, 5) };
  fs.writeFileSync(path.join(o.out, 'report.json'), JSON.stringify({ sum, rows }, null, 1));
  console.log(JSON.stringify(sum, null, 1));
})().catch((e) => { console.error(e); process.exit(1); });
