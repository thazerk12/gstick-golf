// round 12: shot callouts. Plays staged shots through takeShot on a tour hole and reads the toasts and banner:
// pure, hook, slice, chunked (well short), skulled (well past), long drive, stuck close, putts way long and short, a holed putt; then 3000 draws for
// "never the same line twice in a row", and pictures of the longest line at 360 and 393 px wide.
// node test/callouts12.js [page.html] (default the built tempo-golf.html); OUT=dir for the pictures
const { chromium } = require('/opt/npm-tools/node_modules/playwright'), path = require('path'), OUT = process.env.OUT || '.';
(async () => {
  const br = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1194/chrome-linux/chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await br.newContext({ viewport: { width: 393, height: 852 }, hasTouch: true, deviceScaleFactor: 2 });
  const pg = await ctx.newPage(), errs = []; pg.on('pageerror', (e) => errs.push(e.message));
  await pg.route(/^https?:/, (r) => /three\.min/.test(r.request().url()) ? r.fulfill({ path: path.join(__dirname, '../three.min.js'), contentType: 'application/javascript' }) : r.abort());
  await pg.goto('file://' + path.resolve(process.argv[2] || path.join(__dirname, '../tempo-golf.html')));
  await pg.waitForFunction(() => window.__tempo && window.__tempo.G.mode === 'menu', null, { timeout: 60000 });
  const out = await pg.evaluate(() => {
    const T = window.__tempo, G = T.G, E = T.E, S = E.S, R = {};
    T.save().seenHow = true; G.manual = true;
    const toast = () => ({ q: document.getElementById('tQ').textContent, d: document.getElementById('tD').textContent });
    const start = (idx, hole) => { const ev = E.EVENTS[idx]; T.startRound({ kind: 'tour', idx, seed: 'tour-' + idx, tier: ev.tier, course: ev.course }, Array(hole - 1).fill(4)); let i = 0; while (G.mode !== 'aim' && i++ < 1500) T.tick(1 / 60, false); for (let k = 0; k < 60; k++) T.tick(1 / 60, false); };
    const setBall = (x, z, club, aim) => { const h = G.hole; G.ball.place(h, x, z); G.ball.state = 'rest'; G.lie = h.surface(x, z); G.club = club; T.setupClub(club); G.aim = aim; G.camYaw = null; G.mode = 'aim'; T.snap(); };
    // takes the shot, reads the contact toast once it shows, then plays on until the shot is over and reads the last toast
    const play = (power, dev, tempo, f) => {
      T.takeShot(power, dev, tempo, f); let contact = null, i = 0;
      while (G.mode === 'flight' && i++ < 4000) { T.tick(1 / 60, false); if (!contact && document.getElementById('toast').classList.contains('show')) contact = toast(); }
      for (let k = 0; k < 600 && G.mode === 'flight'; k++) T.tick(1 / 60, false);
      const end = G.mode === 'settle' ? toast() : null, banner = G.mode === 'holed' ? document.getElementById('bW').textContent + ' / ' + document.getElementById('bS').textContent : null;
      const b = G.ball, h = G.hole;
      return { contact, end, banner, calls: (G.shot.calls || []).slice(), label: G.shot.label, mode: G.mode, lie: E.SURF_NAMES[h.surface(b.x, b.z)],
        total: Math.round(Math.hypot(b.x - G.shot.sx, b.z - G.shot.sz) * E.M2YD), pinFt: Math.round(Math.hypot(b.x - h.pin.x, b.z - h.pin.z) * 3.28) };
    };
    const tee = (idx, hole) => { start(idx, hole); const h = G.hole; return { x: G.ball.x, z: G.ball.z, aim: G.aim, par: h.par }; };
    // a par 4 or 5 on the first generated event
    let hn = 1; for (; hn <= 6; hn++) { start(0, hn); if (G.hole.par >= 4) break; }
    const shoot = (name, power, dev, tempo, f) => { const t = tee(0, hn); setBall(t.x, t.z, 0, t.aim); R[name] = play(power, dev, tempo, f); };
    shoot('pure', 1.0, 0, 1, 0);
    shoot('halfPure', 0.5, 0, 1, 0);   // round 12.2: a clean 50% swing is STRAIGHT, no PURE and no pure line
    shoot('purePathWide', 1.0, 0, 1, 0.045);   // PURE label, but the flick 2.6 deg off: no pure line
    shoot('hook', 1.0, -0.8, 1, 0.6);
    shoot('slice', 1.0, 0.8, 1, 0.6);
    shoot('fat', 0.3, 0, 1, 0.2);   // a driver at 30% off a par 4 / 5 tee: well short of its full carry
    shoot('slowTempo', 0.9, 0, 0.8, 0.2);   // slow tempo alone no longer calls anything
    // long drive: the full overswing, tried on each par 4 / 5 tee until one finishes in play
    for (let n = 1; n <= 6 && !(R.longDrive && R.longDrive.mode === 'settle' && R.longDrive.calls.includes('longDrive')); n++) { start(0, n); if (G.hole.par < 4) continue; const t = { x: G.ball.x, z: G.ball.z, aim: G.aim }; setBall(t.x, t.z, 0, t.aim); R.longDrive = play(1.12, 0, 1, 0.2); R.longDrive.hole = n; }
    // stuck: the engine's own flight and roll pick the wedge power that finishes nearest the pin from 55 m
    for (let n = 1; n <= 6 && !(R.stuck && R.stuck.calls.includes('stuck')); n++) {
      start(0, n); const h = G.hole, upg = T.save().upg;
      const ux = G.ball.x - h.pin.x, uz = G.ball.z - h.pin.z, L = Math.hypot(ux, uz), px = h.pin.x + ux / L * 55, pz = h.pin.z + uz / L * 55, aim = Math.atan2(h.pin.x - px, h.pin.z - pz), lie = h.surface(px, pz);
      if (lie === S.WATER || lie === S.OB || lie === S.SAND) continue;
      let best = null;
      for (const ci of [10, 11]) for (let k = 0.3; k <= 1.0; k += 0.005) {
        const c = E.CLUBS[ci], sp = E.shotParams(c, k, 0, lie, upg), b = new E.Ball(), ev = []; b.place(h, px, pz); b.launch(sp.speed, sp.launch, aim + sp.aimOff, sp.spin, sp.side);
        let i = 0; while ((b.state === 'air' || b.state === 'roll') && i++ < 60000) b.step(h, E.DT, ev);
        const d = Math.hypot(b.x - h.pin.x, b.z - h.pin.z); if (b.state === 'rest' && (!best || d < best.d)) best = { d, k, ci };
      }
      if (!best || best.d > 2) continue;
      setBall(px, pz, best.ci, aim); R.stuck = play(best.k, 0, 1, 0.2); R.stuck.hole = n; R.stuck.simFt = Math.round(best.d * 3.28);
    }
    // round 12.2: a chip from just off the green that finishes inside 3 ft
    for (let n = 1; n <= 6 && !(R.chip && R.chip.calls.includes('stuck')); n++) {
      start(0, n); const h = G.hole, ux = G.ball.x - h.pin.x, uz = G.ball.z - h.pin.z, L = Math.hypot(ux, uz), upg = T.save().upg;
      let px, pz; for (let d = 12; d < 30; d += 0.5) { const x = h.pin.x + ux / L * d, z = h.pin.z + uz / L * d, sf = h.surface(x, z); if (sf === S.FRINGE || sf === S.FAIRWAY || sf === S.ROUGH) { px = x; pz = z; break; } }
      if (px == null) continue;
      const aim = Math.atan2(h.pin.x - px, h.pin.z - pz), lie = h.surface(px, pz); let best = null;
      for (const ci of [10, 11]) for (let k = 0.1; k <= 0.6; k += 0.0025) {
        const c = E.CLUBS[ci], sp = E.shotParams(c, k, 0, lie, upg), b = new E.Ball(), ev = []; b.place(h, px, pz); b.launch(sp.speed, sp.launch, aim + sp.aimOff, sp.spin, sp.side);
        let i = 0; while ((b.state === 'air' || b.state === 'roll') && i++ < 60000) b.step(h, E.DT, ev);
        const d = Math.hypot(b.x - h.pin.x, b.z - h.pin.z); if (b.state === 'rest' && d > 0.3 && (!best || Math.abs(d - 0.7) < Math.abs(best.d - 0.7))) best = { d, k, ci };
      }
      if (!best || best.d > 0.9) continue;
      setBall(px, pz, best.ci, aim); R.chip = play(best.k, 0, 1, 0.2); R.chip.from = +Math.hypot(px - h.pin.x, pz - h.pin.z).toFixed(1); R.chip.hole = n;
    }
    // thin: a wedge from 55 m struck to fly about 95 m, past the pin and off the green
    for (let n = 1; n <= 6 && !(R.thin && R.thin.calls.includes('thin')); n++) {
      start(0, n); const h = G.hole, ux = G.ball.x - h.pin.x, uz = G.ball.z - h.pin.z, L = Math.hypot(ux, uz), px = h.pin.x + ux / L * 55, pz = h.pin.z + uz / L * 55, lie = h.surface(px, pz);
      if (lie === S.WATER || lie === S.OB || lie === S.SAND) continue;
      setBall(px, pz, 10, Math.atan2(h.pin.x - px, h.pin.z - pz)); R.thin = play(E.powerFor(E.CLUBS[10], 95), 0, 1, 0.2); R.thin.hole = n;
    }
    // putts on the green: a spot d m from the pin, aimed off the cup so it can't drop
    const greenSpot = (d) => { const h = G.hole; for (let a = 0; a < 90; a++) { const x = h.pin.x + Math.sin(a / 14.3) * d, z = h.pin.z + Math.cos(a / 14.3) * d; if (h.surface(x, z) === S.GREEN && h.surface(h.pin.x - (x - h.pin.x) * 0.8, h.pin.z - (z - h.pin.z) * 0.8) === S.GREEN) return { x, z }; } return null; };
    const putt = (name, d, roll, off) => { start(0, hn); const h = G.hole, p = greenSpot(d); if (!p) { R[name] = 'no spot'; return; } setBall(p.x, p.z, 12, Math.atan2(h.pin.x - p.x, h.pin.z - p.z) + off); R[name] = play(Math.sqrt(roll / 24), 0, 1, 0); };
    putt('longPutt', 3, 9, 0.12);
    putt('shortPutt', 8, 3, 0.05);
    putt('plainPutt', 5, 5.6, 0.06);
    // a holed putt from 3 m: the engine's own roll finds an aim and pace that drop
    { start(0, hn); const h = G.hole, p = greenSpot(3); let hit = null;
      for (let r = 3.0; r <= 4.4 && !hit; r += 0.1) for (let o = -0.12; o <= 0.12 && !hit; o += 0.004) {
        const b = new E.Ball(), ev = [], aim = Math.atan2(h.pin.x - p.x, h.pin.z - p.z) + o; b.place(h, p.x, p.z); b.putt(h, E.puttSpeed(h, r), aim);
        let i = 0; while ((b.state === 'air' || b.state === 'roll') && i++ < 60000) b.step(h, E.DT, ev); if (b.state === 'holed') hit = { r, aim };
      }
      if (hit) { setBall(p.x, p.z, 12, hit.aim); R.holed = play(Math.sqrt(hit.r / 24), 0, 1, 0); for (let k = 0; k < 120 && G.mode !== 'holed'; k++) T.tick(1 / 60, false); R.holed.banner = document.getElementById('bW').textContent + ' / ' + document.getElementById('bS').textContent; R.holed.calls = (G.shot.calls || []).slice(); } else R.holed = 'no line found'; }
    // never the same line twice in a row, across every pool; every line turns up
    const kinds = Object.keys(T.CALLOUTS), seen = {}; let last = '', repeats = 0;
    for (let i = 0; i < 3000; i++) { const l = T.callout(kinds[Math.floor(Math.random() * kinds.length)]); if (l === last) repeats++; last = l; seen[l] = 1; }
    const all = [].concat(...kinds.map((k) => T.CALLOUTS[k])).map((l) => l.toUpperCase());
    R.draws = { repeats, missing: all.filter((l) => !seen[l]), lines: all.length };
    // one pool hit over and over still alternates
    last = ''; repeats = 0; for (let i = 0; i < 500; i++) { const l = T.callout('shortPutt'); if (l === last) repeats++; last = l; } R.draws.samePoolRepeats = repeats;
    return R;
  });
  console.log(JSON.stringify(out, null, 1));
  // the longest line on screen, at two widths
  for (const [w, h] of [[360, 780], [393, 852]]) {
    await pg.setViewportSize({ width: w, height: h });
    await pg.evaluate(() => { const T = window.__tempo; T.showToast("YOU'RE AN ABSOLUTE STICK PIECE · PURE", '', 60000, 'low', 'pure'); for (let i = 0; i < 30; i++) T.tick(1 / 60, i === 29); });
    await pg.waitForTimeout(400);
    const box = await pg.evaluate(() => { const r = document.querySelector('#toast .tcard').getBoundingClientRect(); return { left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), height: Math.round(r.height), vw: innerWidth }; });
    console.log('long line', w, JSON.stringify(box));
    await pg.screenshot({ path: path.join(OUT, `callout_long_${w}.png`) });
  }
  console.log('errors', errs); await br.close();
})();
