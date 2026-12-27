// round 16.2: the putt cards in the real game (rig16 boot): on Augusta's 1st green and its fringe, the lie card's "Plays" line and
// the roll card while pulling; then a putt paced for "plays" from each spot (straight at the hole): how far it went against the
// distance. Also the ball's spin and blur through the putt. node test/r162/puttcard.js SITE
const boot = require('../rig16/boot');
(async () => {
  const g = boot(process.argv[2]); await new Promise((r) => setTimeout(r, 300)); const w = g.win, T = w.__tempo, G = T.G, E = T.E, S = E.S;
  T.startRound(T.defFor('tour', 24)); for (let i = 0; i < 300; i++) T.tick(1 / 60, false);
  const h = G.hole, txt = (id) => { const e = w.document.getElementById(id); return e ? e.textContent : '?'; };
  let n = 0;
  for (let a = 0; a < 6.283 && n < 8; a += 0.5) for (const r of [4, 7, 10]) {
    const x = h.pin.x + Math.sin(a) * r, z = h.pin.z + Math.cos(a) * r, su = h.surface(x, z);
    if (su !== S.GREEN && su !== S.FRINGE) continue; n++;
    G.mode = 'aim'; G.ball.place(h, x, z); G.lie = su; G.club = E.CLUBS.findIndex((c) => c.putter); G.aim = Math.atan2(h.pin.x - x, h.pin.z - z); T.tick(1 / 60, false);
    T.tick(1 / 60, false); T.updateHUD(true); const card = txt('lieDet');
    const pl = T.puttPlays(), p = Math.sqrt(pl.plays / T.FEEL.putt.dMax);
    T.takeShot(p, 0, 1); let maxTurn = 0, maxBlur = 0, k = 0;
    while (G.mode === 'flight' && k++ < 3000) { T.tick(1 / 60, true); maxTurn = Math.max(maxTurn, T.ballBlur.turn || 0); maxBlur = Math.max(maxBlur, T.ballBlur.ang.value); }
    const along = G.ball.state === 'holed' ? r : Math.hypot(G.ball.x - x, G.ball.z - z);
    console.log(E.SURF_NAMES[su].padEnd(7), 'dist', r, 'card "' + card + '"', 'plays', pl.plays.toFixed(2), 'rise', pl.rise.toFixed(3), '-> rolled', along.toFixed(2), G.ball.state === 'holed' ? 'HOLED' : '', '| turn/frame max', (maxTurn * 180 / Math.PI).toFixed(0) + 'deg', 'blur', (maxBlur * 180 / Math.PI).toFixed(0) + 'deg');
  }
  process.exit(0);
})();
