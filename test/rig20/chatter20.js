// Round 20 (play): patron chatter in the no-browser rig (stub renderer), as Taylor plays: "I'm fast forwarding through the shot by
// holding my thumb on the screen, I miss it, like it skips over them".
// usage: node test/rig20/chatter20.js SITE [course key] [rounds] [holes] [--player calm|hurried] [--out file.json]
// Plays `rounds` tour rounds of `holes` holes with the crowd on (Patron chatter: Crowd cam), aiming every shot at the pin. The calm
// player swings and waits; the hurried player holds the thumb down through every flight (fast-forward), lifts when the ball stops,
// then taps 0.2 s later and every 0.35 s after that until the next address or card (tapping through the settle, the crowd cam and the
// hole-out). Per hole: lines offered (queued), lines shown, how long each stayed on screen, and whether that was long enough to read
// (round 20's reading time: 0.9 s + 0.045 s a character, 1.4-2.4 s). Summary: share of holes with a line, the longest run of quiet
// holes, lines dropped, lines cut short.
'use strict';
const fs = require('fs'), vm = require('vm'), path = require('path');
const boot = require('../rig16/boot');
const argv = process.argv.slice(2), flag = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
const pos = argv.filter((a, i) => !a.startsWith('--') && !(i > 0 && argv[i - 1].startsWith('--')));
const site = path.resolve(pos[0] || '.'), key = pos[1] || 'augusta', rounds = +(pos[2] || 2), holes = +(pos[3] || 18), player = flag('--player', 'hurried');
const readT = (t) => Math.min(2.4, Math.max(1.4, 0.9 + 0.045 * t.length));
(async () => {
  const errs = []; console.error = (...a) => { errs.push(a.map((x) => (x && x.stack) ? x.stack.split('\n').slice(0, 3).join(' / ') : String(x)).join(' ').slice(0, 300)); };
  const g = boot(site); await new Promise((r) => setTimeout(r, 200));
  const w = g.win; w.__sim = g.sim;
  vm.runInContext('(' + boot.kitPart('pageLib').replace(/^function pageLib\(\) \{/, 'function () {') + ')()', w);
  const F = w.__feel; F.begin(); const T = w.__tempo, E = T.E, G = T.G;
  const course = E.COURSES.findIndex((c) => c.key === key);
  const C = E.COURSES[course]; if (C.file) vm.runInContext(fs.readFileSync(path.join(site, C.file), 'utf8'), w);
  const ev = E.EVENTS.findIndex((e) => e.course === course && E.TOUR.indexOf(e.idx) >= 0);
  const touch = w.document.getElementById('touch');
  const pe = (type) => (type === 'pointerdown' ? touch : w).dispatchEvent(new w.PointerEvent(type, { pointerId: 7, clientX: 200, clientY: 400, button: 0, bubbles: true, isPrimary: true, pointerType: 'touch' }));
  let seen = new Map(), offered = 0, camCuts = 0;
  const watch = () => { const ql = T.Bub.state().queue; if (ql > (watch.q || 0)) offered += ql - (watch.q || 0); watch.q = ql; for (const c of T.Bub.state().cur) { const s = seen.get(c.text) || { text: c.text, maxAge: 0, mode: G.mode, read: readT(c.text) }; s.maxAge = Math.max(s.maxAge, c.age); seen.set(c.text, s); } if (G.crowdCam && !watch.cam) camCuts++; watch.cam = !!G.crowdCam; };
  const tick = () => { g.sim.t += 1000 / 60; T.tick(1 / 60, false); watch(); };
    const out = [];
  for (let rd = 0; rd < rounds; rd++) {
    T.save().stats.rounds = 100 + rd;   // a new plan each round (the plan is seeded with the event and the rounds played)
    T.startRound(T.defFor('tour', ev));
    for (let i = 0; i < 2400 && G.mode !== 'aim'; i++) { if (G.mode === 'flyover') { const sb = w.document.getElementById('btnSkip'); if (sb) sb.click(); } tick(); }
    for (let hn = 0; hn < holes; hn++) {
      seen = new Map(); offered = 0; camCuts = 0;
      for (let k = 0; k < 10 && G.mode !== 'holed' && G.mode !== 'card'; k++) {
        for (let i = 0; i < 600 && G.mode !== 'aim'; i++) tick();
        const ci = G.club, putt = E.CLUBS[ci].putter, b = G.ball, aim = putt ? Math.atan2(G.hole.pin.x - b.x, G.hole.pin.z - b.z) : G.aim, d = Math.hypot(G.hole.pin.x - b.x, G.hole.pin.z - b.z);
        const cl = E.CLUBS[ci], P = T.FEEL.power, ex = ci >= 8 ? P.wedgeExp : P.exp, full = putt ? 1 : Math.min(1, Math.pow(Math.max(0.05, d / (cl.fullCarry || 1e9)), 1 / ex));
        const sk = G.strokes, su = T.setupClub; T.setupClub = function () { G.strokes = sk; T.setupClub = su; return su.apply(this, arguments); };   // the kit's prep() zeroes the stroke count: put it back
        F.swing({ ci, pull: putt ? Math.min(1, T.puttPull(d)) : full, up: putt ? 250 : 180, hold: 100, hz: 60, touch: 60, follow: false, at: { x: b.x, z: b.z }, aim });
        if (player === 'hurried') { if (G.mode === 'flight') pe('pointerdown'); for (let i = 0; i < 3000 && G.mode === 'flight'; i++) tick(); pe('pointerup'); }
        let n = 0; if (process.env.DBG) console.log('SHOT', k, E.CLUBS[ci].id, d.toFixed(1), G.mode, G.ball.state);
        for (let i = 0; i < 1200 && G.mode !== 'aim' && G.mode !== 'card'; i++) {
          tick(); n++;
          if (player === 'hurried' && G.mode !== 'flight' && (n === 12 || (n > 12 && (n - 12) % 21 === 0))) { pe('pointerdown'); pe('pointerup'); }
        }
      }
      for (let i = 0; i < 900 && G.mode !== 'card'; i++) { tick(); if (player === 'hurried' && i % 21 === 12) { pe('pointerdown'); pe('pointerup'); } }
      const lines = [...seen.values()].map((s) => ({ text: s.text, shownS: +s.maxAge.toFixed(2), readS: +s.read.toFixed(2), readable: s.maxAge >= s.read - 0.02 }));
      if (process.env.DBG) console.log('END', hn, G.mode, G.holeIdx, JSON.stringify(G.scores), G.strokes);
      out.push({ round: rd + 1, hole: hn + 1, plan: T.Bub.state().plan ? !!T.Bub.state().plan[hn] : null, offered, shown: lines.length, camCuts, lines });
      if (hn < holes - 1) { T.startHole(G.scores.length); for (let i = 0; i < 20; i++) tick(); }
    }
  }
  // summary
  const S = { site, course: key, player, holes: out.length, holesWithLine: out.filter((h) => h.shown > 0).length, offered: out.reduce((a, h) => a + h.offered, 0), shown: out.reduce((a, h) => a + h.shown, 0) };
  S.droppedOffers = S.offered - S.shown;
  const all = out.flatMap((h) => h.lines); S.readable = all.filter((l) => l.readable).length; S.cutShort = all.length - S.readable; S.medianShownS = all.length ? all.map((l) => l.shownS).sort((a, b) => a - b)[all.length >> 1] : null;
  let run = 0, maxRun = 0; for (const h of out) { run = h.shown ? 0 : run + 1; maxRun = Math.max(maxRun, run); } S.longestQuietRun = maxRun;
  S.perRound = []; for (let r = 1; r <= rounds; r++) S.perRound.push(out.filter((h) => h.round === r).map((h) => (h.shown ? 'x' : '.')).join(''));
  S.errors = errs.length; S.errorSamples = [...new Set(errs)].slice(0, 3);
  console.log(JSON.stringify(S, null, 1));
  if (flag('--out')) fs.writeFileSync(flag('--out'), JSON.stringify({ summary: S, holes: out }, null, 1));
  process.exit(0);
})().catch((e) => { console.log('FAIL', e && e.stack); process.exit(1); });
