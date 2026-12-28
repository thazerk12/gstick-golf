// Round 20 (play): pictures of a patron's line when the player hurries (headless Chrome, the kit's openGame, simulated clock).
// usage: node test/rig20/chatpics20.js SITE OUTDIR [course key]
// Hole 1 of the course's tour event, Patron chatter on Crowd cam. A full tee shot with the thumb held down through the flight
// (fast-forward), lifted as the ball stops; a line is queued for the shot's end as the game queues a crowd-cam line (0.4 s after
// the stop; forced, so before and after builds get the same line); then a tap 0.2 s after the stop and every 0.35 s after that.
// Frames every 0.25 s from the stop to 2.75 s after it; strip.png puts them side by side with the time and mode under each.
'use strict';
const fs = require('fs'), path = require('path');
const K = require('../kit/lib.js'), boot = require('../rig16/boot');
const site = path.resolve(process.argv[2] || '.'), out = path.resolve(process.argv[3] || '/tmp/chatpics'), key = process.argv[4] || 'augusta';
fs.mkdirSync(out, { recursive: true });
(async () => {
  const g = await K.openGame(site, { sim: true, dpr: 1 });
  const pg = g.pg;
  await pg.evaluate('(' + boot.kitPart('pageLib') + ')()');
  const ev = await pg.evaluate((key) => { const E = window.__tempo.E, c = E.COURSES.findIndex((q) => q.key === key); return E.EVENTS.findIndex((e) => e.course === c && E.TOUR.indexOf(e.idx) >= 0); }, key);
  await pg.evaluate(() => { const T = window.__tempo; T.save().settings.chatter = 'cam'; window.__sim.on = true; window.__sim.t = 1e6; });
  await pg.evaluate(({ ev }) => { const T = window.__tempo; T.save().seenHow = true; T.G.manual = true; T.startRound(T.defFor('tour', ev)); }, { ev });
  await pg.waitForFunction(() => !window.__tempo.G.loadingCourse, null, { timeout: 180000 });
  const st = await pg.evaluate(() => {
    const T = window.__tempo, G = T.G, sim = window.__sim, step = () => { sim.t += 1000 / 60; T.tick(1 / 60, false); };
    for (let n = 0; G.mode !== 'aim' && n < 4000; n++) { if (G.mode === 'flyover') { const b = document.getElementById('btnSkip'); if (b) b.click(); } else if (G.mode === 'intro') G.timer = 99; step(); }
    for (let i = 0; i < 60; i++) step();
    window.__pe = (type) => (type === 'pointerdown' ? document.getElementById('touch') : window).dispatchEvent(new PointerEvent(type, { pointerId: 9, clientX: 200, clientY: 300, button: 0, bubbles: true, isPrimary: true, pointerType: 'touch' }));
    window.__step = step;
    return { mode: G.mode, hole: G.holeIdx + 1, crowd: T.crowd().drawn };
  });
  console.log('ready', JSON.stringify(st));
  // the tee shot: the game's own club and aim, full pull; then the thumb goes down and stays down through the flight
  const fl = await pg.evaluate(() => {
    const T = window.__tempo, G = T.G, F = window.__feel, b = G.ball;
    F.swing({ ci: G.club, pull: 1, up: 180, hold: 100, hz: 60, follow: false, at: { x: b.x, z: b.z }, aim: G.aim });
    window.__pe('pointerdown'); const ff = G.ff; let n = 0;
    while (G.mode === 'flight' && n++ < 4000) window.__step();
    window.__pe('pointerup');
    T.Bub.offer('pure', { force: true, delay: 0.4 });   // the line the game would queue for this shot's end (crowd cam: 0.4 s after the stop)
    return { ff, mode: G.mode, t0: G.time };
  });
  console.log('stopped', JSON.stringify(fl));
  const frames = [];
  for (let k = 0; k <= 11; k++) {
    const info = await pg.evaluate((k) => {
      const T = window.__tempo, G = T.G;
      const t = k * 0.25;
      while (G.time - window.__t0 < t - 1e-6) {
        const dtS = G.time - window.__t0;
        // taps: 0.2 s after the stop, then every 0.35 s
        if (!window.__taps) window.__taps = [];
        const due = 0.2 + 0.35 * window.__taps.length;
        if (dtS >= due && G.mode !== 'card') { window.__pe('pointerdown'); window.__pe('pointerup'); window.__taps.push(+dtS.toFixed(2)); }
        window.__step();
      }
      T.tick(1 / 60, true);
      const s = T.Bub.state();
      return { t, mode: G.mode, cam: !!G.crowdCam, line: s.cur.map((c) => c.text).join(' / '), toast: document.getElementById('toast').classList.contains('show'), taps: window.__taps.length };
    }, k === 0 ? (await pg.evaluate((t0) => { window.__t0 = t0; window.__taps = []; return 0; }, fl.t0)) : k);
    const f = path.join(out, 'f' + String(k).padStart(2, '0') + '.png');
    await pg.screenshot({ path: f });
    frames.push(Object.assign({ file: f }, info));
    console.log(JSON.stringify(info));
  }
  fs.writeFileSync(path.join(out, 'frames.json'), JSON.stringify(frames, null, 1));
  if (g.errs.length) console.log('page errors', g.errs.slice(0, 3));
  await g.close();
})().catch((e) => { console.log('FAIL', e && e.stack); process.exit(1); });
