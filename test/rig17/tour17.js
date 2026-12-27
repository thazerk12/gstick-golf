// Round 17: plays tour holes with the crowd on, in the no-browser rig (stub renderer), with the test kit's scripted thumb.
// usage: KIT=<test/kit/feel.js> node test/rig17/tour17.js SITE [course index] [holes]
// Counts errors, the crowd's reactions and the speech bubbles shown, per hole; also checks a quick round has no crowd and that
// Crowd Off / Light / Full and Patron chatter Off do what they say.
const fs = require('fs'), vm = require('vm'), path = require('path');
const boot = require('../rig16/boot');
(async () => {
  const errs = []; console.error = (...a) => { errs.push(a.map((x) => (x && x.stack) ? x.stack.split('\n').slice(0, 3).join(' / ') : String(x)).join(' ').slice(0, 300)); };
  const site = path.resolve(process.argv[2] || '.'), course = +(process.argv[3] || 4), holes = +(process.argv[4] || 3);
  const g = boot(site); await new Promise((r) => setTimeout(r, 200));
  const src = fs.readFileSync(boot.KIT, 'utf8').split('\n'), w = g.win; w.__sim = g.sim;
  vm.runInContext('(' + src.slice(95, 198).join('\n').replace(/^function pageLib\(\) \{/, 'function () {') + ')()', w);
  const F = w.__feel; F.begin(); const T = w.__tempo, E = T.E, G = T.G;
  const tick = (n) => { for (let i = 0; i < n; i++) { g.sim.t += 1000 / 60; T.tick(1 / 60, false); } };
  const C = E.COURSES[course]; if (C.file) vm.runInContext(fs.readFileSync(path.join(site, C.file), 'utf8'), w);
  const ev = E.EVENTS.findIndex((e) => e.course === course && E.TOUR.indexOf(e.idx) >= 0);
  T.startRound(T.defFor('tour', ev));
  const out = [];
  for (let hn = 0; hn < holes; hn++) {
    let reacts = new Set(), bubbles = new Set(), lastR = null;
    for (let k = 0; k < 12 && G.mode !== 'holed' && G.mode !== 'card'; k++) {
      for (let i = 0; i < 400 && G.mode !== 'aim'; i++) { tick(1); const st = T.Bub.state(); st.cur.forEach((c) => bubbles.add(c.text)); }
      const ci = G.club, putt = E.CLUBS[ci].putter, b = G.ball, aim = Math.atan2(G.hole.pin.x - b.x, G.hole.pin.z - b.z), d = Math.hypot(G.hole.pin.x - b.x, G.hole.pin.z - b.z);
      const pull = putt ? Math.min(1, T.puttPull(d)) : 1;
      F.swing({ ci, pull, up: putt ? 250 : 180, hold: 100, hz: 60, touch: 60, follow: true, untilHoled: true, at: { x: b.x, z: b.z }, aim });
      for (let i = 0; i < 700 && G.mode !== 'aim' && G.mode !== 'card'; i++) { tick(1); const l = T.crowd().last; if (l && l !== lastR) { lastR = l; reacts.add(l.clip); } T.Bub.state().cur.forEach((c) => bubbles.add(c.text)); }
    }
    for (let i = 0; i < 400 && G.mode !== 'card'; i++) { tick(1); const l = T.crowd().last; if (l && l !== lastR) { lastR = l; reacts.add(l.clip); } T.Bub.state().cur.forEach((c) => bubbles.add(c.text)); }
    out.push({ hole: hn + 1, scores: G.scores.slice(-1)[0], crowd: T.crowd().drawn, reacts: [...reacts], bubbles: [...bubbles] });
    if (hn < holes - 1) T.startHole(G.scores.length);
  }
  console.log(JSON.stringify(out));
  // settings
  const s = T.save(); const chk = {};
  s.settings.crowd = 'light'; T.CR && T.crowdSizeFor; T.startRound(T.defFor('tour', ev)); tick(5); chk.light = T.crowd().drawn;
  s.settings.crowd = 'off'; T.startRound(T.defFor('tour', ev)); tick(5); chk.off = T.crowd().drawn;
  s.settings.crowd = 'full'; T.startRound(T.defFor('tour', ev)); tick(5); chk.full = T.crowd().drawn;
  s.settings.chatter = 'off'; chk.chatOff = T.Bub.offer('eagle', {}) === false; s.settings.chatter = 'cam';
  T.startRound(T.defFor('quick')); tick(5); chk.quick = T.crowd().drawn;
  console.log('settings', JSON.stringify(chk));
  console.log('errors', errs.length, JSON.stringify([...new Set(errs)].slice(0, 4)));
  process.exit(errs.length ? 1 : 0);
})().catch((e) => { console.log('FAIL', e); process.exit(1); });
