// Round 19: the same scripted thumb as rounds19.js, in real headless Chrome (test kit lib.openGame: the built site over http, so the
// course and scenery files load as on the phone). Plays a few holes of one course end to end on a hand-stepped clock and reports
// page errors, stuck states, whether the scenery file loaded and the per-hole cards.
// usage: node test/rig19/browser19.js [SITE] COURSE_KEY FROM_HOLE N_HOLES
'use strict';
const K = require('../kit/lib.js'), path = require('path');
(async () => {
  const a = process.argv.slice(2), site = path.resolve(a.length > 3 ? a.shift() : K.REPO), key = a[0] || 'franklin-bridge', from = +(a[1] || 1), nh = +(a[2] || 2);
  const g = await K.openGame(site, { W: 393, H: 852, dpr: 1, sim: true });
  try {
    const r = await g.pg.evaluate(async ({ key, from, nh }) => {
      const T = window.__tempo, G = T.G, E = T.E, sim = window.__sim, HZ = 60, stuck = [], holes = [];
      sim.on = true; sim.t = performance.now(); G.manual = true; T.save().seenHow = true;
      const step = () => { sim.t += 1000 / HZ; T.tick(1 / HZ, false); };
      const idx = E.COURSES.findIndex((c) => c.key === key), ev = E.EVENTS.findIndex((e) => e.course === idx && E.TOUR.indexOf(e.idx) >= 0);
      T.startRound(T.defFor('tour', ev), from > 1 ? Array(from - 1).fill(4) : undefined);
      for (let i = 0; i < 600 && G.loadingCourse; i++) await new Promise((r) => setTimeout(r, 50));
      const scenery = !!(window.CourseScenery && window.CourseScenery[key]);
      const touch = document.getElementById('touch');
      const pe = (type, x, y) => (type === 'pointerdown' ? touch : window).dispatchEvent(new PointerEvent(type, { pointerId: 5, clientX: x, clientY: y, button: 0, bubbles: true, isPrimary: true, pointerType: 'touch' }));
      let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
      function swing(pull) {
        const L = T.swingLen(), X = 196, Y = 520, D = L * pull, tP = 600, hold = 100, up = 180;
        const yAt = (ms) => ms < tP ? Y + D * (0.5 - 0.5 * Math.cos(Math.PI * ms / tP)) : ms < tP + hold ? Y + D : Y + D - D * ((ms - tP - hold) / up) ** 2;
        pe('pointerdown', X, Y); let t = 0, done = false;
        for (let i = 0; i < 4 * HZ; i++) { t += 1000 / HZ; if (!done) pe('pointermove', X, yAt(Math.min(t, tP + hold + up * 1.5))); step(); if (!done && (G.mode === 'impact' || G.mode === 'flight' || t > tP + hold + up * 1.6)) { pe('pointerup', X, yAt(Math.min(t, tP + hold + up * 1.5))); done = true; } if (done && G.mode !== 'swing' && G.mode !== 'aim') return true; if (done && G.mode === 'aim' && t > 1500) return false; }
        return G.mode !== 'aim';
      }
      for (let k = 0; k < nh; k++) {
        const t0 = G.time, r = { hole: G.holeIdx + 1, shots: 0 };
        for (let i = 0; i < 90 * HZ && G.mode !== 'aim'; i++) step();
        if (G.mode !== 'aim') { stuck.push('no aim: ' + G.mode); break; }
        while (G.mode !== 'card' && G.time - t0 < 900) {
          if (G.mode !== 'aim') { step(); continue; }
          const b = G.ball, h = G.hole, d = Math.hypot(h.pin.x - b.x, h.pin.z - b.z), c = E.CLUBS[G.club];
          let pull;
          if (c.putter) pull = Math.min(1.05, T.puttPull(d + 0.3));
          else { const want = Math.min(1, Math.max(0.15, E.powerFor(c, d / E.SP[G.lie].ls))); let lo = 0, hi = 1.3; for (let j = 0; j < 24; j++) { const m = (lo + hi) / 2; if (T.pullPower(m) < want) lo = m; else hi = m; } pull = Math.min(1, (lo + hi) / 2); }
          swing(pull); r.shots++;
          const ts = G.time; while (G.mode !== 'aim' && G.mode !== 'card' && G.time - ts < 60) step();
          if (G.mode !== 'aim' && G.mode !== 'card') { stuck.push('shot never ended: ' + G.mode); break; }
          if (r.shots > 30) { stuck.push('30 shots'); break; }
        }
        r.score = G.scores[G.holeIdx]; r.card = !document.getElementById('scrCard').hidden; holes.push(r);
        if (G.mode !== 'card') break;
        document.getElementById('cardNext').click(); for (let i = 0; i < 10; i++) step();
      }
      return { scenery, holes, stuck, results: !document.getElementById('scrResults').hidden };
    }, { key, from, nh });
    r.errors = g.errs; console.log(JSON.stringify(r));
  } finally { await g.close(); }
})().catch((e) => { console.log('FAIL', e.stack || e); process.exit(1); });
