// Round 19: real game rounds end to end in the no-browser rig (test/rig16/boot.js, stub renderer), with the course's data file and
// its scenery file loaded as the phone loads them, played by a scripted thumb (pull, hold, flick through the game's own touch
// handlers). For one course: holes 1-3 from the menu's start (flyover, intro, banner, per-hole card, Next), then the last two holes
// to the results screen. Counts page errors and stuck states: a shot whose mode never comes back to aim (or holed/card), a hole
// that never reaches its card, a crowd cam that never ends, a card or results screen that never shows.
// usage: node test/rig19/rounds19.js SITE COURSE_KEY [--holes 1,2,3 (how many to play in a row)] [--from N (start at hole N)] [--out file.json]
'use strict';
const fs = require('fs'), vm = require('vm'), path = require('path');
const boot = require('../rig16/boot');
const SHOT_MAX = 60, HOLE_MAX = 900, CAM_MAX = 12;   // sim seconds: a shot back to aim, a hole to its card, one crowd cam cut
(async () => {
  const errs = []; console.error = (...a) => { errs.push(a.map((x) => (x && x.stack) ? x.stack.split('\n').slice(0, 3).join(' / ') : String(x)).join(' ').slice(0, 300)); };
  const site = path.resolve(process.argv[2] || '.'), key = process.argv[3] || 'little-course';
  const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
  const g = boot(site); await new Promise((r) => setTimeout(r, 200));
  const w = g.win, T = w.__tempo, E = T.E, G = T.G, sim = g.sim;
  process.on('uncaughtException', (e) => errs.push('uncaught: ' + (e.stack || e).toString().split('\n').slice(0, 3).join(' / ')));
  const idx = E.COURSES.findIndex((c) => c.key === key), C = E.COURSES[idx];
  if (C.file) vm.runInContext(fs.readFileSync(path.join(site, C.file), 'utf8'), w);
  if (C.real && fs.existsSync(path.join(site, 'scenery', key + '.js'))) vm.runInContext(fs.readFileSync(path.join(site, 'scenery', key + '.js'), 'utf8'), w);
  const ev = E.EVENTS.findIndex((e) => e.course === idx && E.TOUR.indexOf(e.idx) >= 0);
  T.save().seenHow = true;
  const HZ = 60, step = () => { sim.t += 1000 / HZ; try { T.tick(1 / HZ, false); } catch (e) { errs.push('tick: ' + (e.stack || e).toString().split('\n').slice(0, 3).join(' / ')); } };
  const touch = w.document.getElementById('touch');
  const pe = (type, x, y) => (type === 'pointerdown' ? touch : w).dispatchEvent(new w.PointerEvent(type, { pointerId: 5, clientX: x, clientY: y, button: 0, bubbles: true, isPrimary: true, pointerType: 'touch' }));
  const rnd = E.mulberry32(E.hashStr(key + ':rig19'));
  const stuck = [], holes = [], modes = {};
  let camN = 0, camLong = 0;
  // one swing: pull down over 600 ms to `pull` of the swing length, hold 100 ms, flick up in 180 ms past the start (a little sideways)
  function swing(pull) {
    const L = T.swingLen(), X = 196, Y = 520, D = L * pull, tP = 600, hold = 100, up = 180, dx = (rnd() - 0.5) * 30;
    const yAt = (ms) => ms < tP ? Y + D * (0.5 - 0.5 * Math.cos(Math.PI * ms / tP)) : ms < tP + hold ? Y + D : Y + D - D * ((ms - tP - hold) / up) ** 2;
    const xAt = (ms) => X + dx * Math.max(0, ms - tP - hold) / up;
    pe('pointerdown', X, Y); let t = 0, up2 = false;
    for (let i = 0; i < 4 * HZ; i++) {
      t += 1000 / HZ; if (!up2) pe('pointermove', xAt(t), yAt(Math.min(t, tP + hold + up * 1.5)));
      step();
      if (!up2 && (G.mode === 'impact' || G.mode === 'flight' || t > tP + hold + up * 1.6)) { pe('pointerup', xAt(t), yAt(Math.min(t, tP + hold + up * 1.5))); up2 = true; }
      if (up2 && G.mode !== 'swing' && G.mode !== 'aim') return true;
      if (up2 && G.mode === 'aim' && t > tP + hold + up * 1.6 + 400) return false;   // the swing didn't fire
    }
    if (!up2) pe('pointerup', X, Y);
    return G.mode !== 'aim';
  }
  function watchCam() { if (G.crowdCam) { if (!watchCam.on) { watchCam.on = true; watchCam.t = G.time; camN++; } else if (G.time - watchCam.t > CAM_MAX && !watchCam.flag) { watchCam.flag = true; camLong++; stuck.push({ kind: 'crowd-cam', hole: G.holeIdx + 1, s: Math.round(G.time - watchCam.t) }); } } else { watchCam.on = false; watchCam.flag = false; } }
  function playHole() {
    const hi = G.holeIdx, t0 = G.time, r = { hole: hi + 1, par: G.hole.par, shots: 0, fails: 0, end: null };
    // wait for the flyover / intro / banner to hand over to aim
    for (let i = 0; i < 90 * HZ && G.mode !== 'aim'; i++) { step(); watchCam(); }
    if (G.mode !== 'aim') { stuck.push({ kind: 'no-aim-at-start', hole: hi + 1, mode: G.mode }); r.end = 'stuck:' + G.mode; return r; }
    while (G.mode !== 'card' && G.time - t0 < HOLE_MAX) {
      if (G.mode === 'aim') {
        const b = G.ball, h = G.hole, d = Math.hypot(h.pin.x - b.x, h.pin.z - b.z), putt = E.CLUBS[G.club].putter;
        const c = E.CLUBS[G.club], ls = E.SP[G.lie].ls * (G.lie === E.S.SAND && c.sand ? 0.88 / E.SP[G.lie].ls : 1), want = putt ? 0 : Math.min(1, Math.max(0.15, E.powerFor(c, d / ls) * (1 + (rnd() - 0.5) * 0.08)));
        let lo = 0, hi = 1.3; if (!putt) for (let k = 0; k < 24; k++) { const m = (lo + hi) / 2; if (T.pullPower(m) < want) lo = m; else hi = m; }
        const pull = putt ? Math.min(1.05, T.puttPull(d + 0.3) * (1 + (rnd() - 0.5) * 0.12)) : Math.min(1, (lo + hi) / 2);
        const fired = swing(pull); r.shots++; if (!fired) { r.fails++; if (r.fails > 6) { stuck.push({ kind: 'swing-never-fires', hole: hi + 1, mode: G.mode }); r.end = 'stuck:nofire'; return r; } continue; }
        const ts = G.time;
        while (G.mode !== 'aim' && G.mode !== 'card' && G.time - ts < SHOT_MAX) { step(); watchCam(); modes[G.mode] = (modes[G.mode] || 0) + 1; }
        if (G.mode !== 'aim' && G.mode !== 'card') { stuck.push({ kind: 'shot-never-ends', hole: hi + 1, mode: G.mode, ball: G.ball.state, strokes: G.strokes }); r.end = 'stuck:' + G.mode; return r; }
        if (r.shots > 30) { stuck.push({ kind: 'too-many-shots', hole: hi + 1 }); r.end = 'stuck:shots'; return r; }
      } else { step(); watchCam(); }
    }
    r.end = G.mode === 'card' ? 'card' : 'stuck:' + G.mode; if (G.mode !== 'card') stuck.push({ kind: 'no-card', hole: hi + 1, mode: G.mode });
    r.score = G.scores[hi]; r.cardShown = !w.document.getElementById('scrCard').hidden; if (!r.cardShown) stuck.push({ kind: 'card-hidden', hole: hi + 1 });
    return r;
  }
  const next = () => { w.document.getElementById('cardNext').click(); for (let i = 0; i < 10; i++) step(); };
  const n = E.makeRound('x', 1, idx).holes.length;
  const first = (arg('--holes') || '1,2,3').split(',').map(Number);
  // holes 1..3 from a fresh round (the flyover first)
  const from = +(arg('--from') || 1);
  T.startRound(T.defFor('tour', ev), from > 1 ? Array(from - 1).fill(4) : undefined); for (let i = 0; i < 600 && G.loadingCourse; i++) await new Promise((r) => setTimeout(r, 20));
  for (let k = 0; k < first.length; k++) { const r = playHole(); holes.push(r); if (!/^card/.test(r.end)) break; if (k < first.length - 1) next(); }
  // the last two holes, to the results screen
  T.startRound(T.defFor('tour', ev), Array(n - 2).fill(4));
  for (let k = 0; k < 2; k++) { const r = playHole(); holes.push(r); if (!/^card/.test(r.end)) break; next(); }
  const results = !w.document.getElementById('scrResults').hidden;
  if (holes.length === first.length + 2 && /^card/.test(holes[holes.length - 1].end) && !results) stuck.push({ kind: 'no-results-screen' });
  const out = { course: key, holes, results, camCuts: camN, camLong, stuck, errors: [...new Set(errs)].slice(0, 8), nErrors: errs.length };
  console.log(JSON.stringify(out));
  if (arg('--out')) fs.writeFileSync(arg('--out'), JSON.stringify(out, null, 1));
  process.exit(0);
})().catch((e) => { console.log(JSON.stringify({ fail: String(e.stack || e) })); process.exit(1); });
