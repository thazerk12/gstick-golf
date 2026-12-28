// Round 22: target ticks (FINDINGS B1 chips, C1 putts). With the real gesture on a simulated clock: put the ball at chip spots
// (8-55 m from the pin, fairway / rough / fringe, SW, PW and an 8I bump and run) and putt spots (2-13 m on the green) on a few holes of three
// courses (Little Course, Grey Oaks, Augusta, Pebble Beach), press at the chevron, pull to the tick the game draws (__tempo.ticks.drawn()), hold a moment, flick straight up and
// let the ball run to rest. Reports, per kind: shots, holed, finish distance to the pin (m) and finish / length along the line
// (1 in 10, middle, 9 in 10); the tick on screen vs the pull it stands for, the card's green within 5% and never over the ball.
// Screenshots of a chip and a putt mid-pull, at the tick, in OUT.
// usage: node test/ticks22.js [--site DIR] [--out DIR] [--courses k1,k2] [--quick]   (DIR: a built copy of the repo; SHOTS= for the pictures)
'use strict';
const K = require('./kit/lib');
K.r3 = (v) => Math.round(v * 1000) / 1000;
const path = require('path'), fs = require('fs');
const o = K.args('ticks22');
const SHOTS = process.env.SHOTS || '/tmp/r22-ticks-shots';
fs.mkdirSync(SHOTS, { recursive: true });
const COURSES = o.courses || ['little-course', 'grey-oaks-palm', 'augusta', 'pebble-beach'];
const HOLES = o.quick ? [1] : [1, 4, 7];
(async () => {
  const E = K.engine(o.site), list = K.courseList(E, COURSES);
  const g = await K.openGame(o.site, { sim: true });
  const { pg } = g, rows = [], shots = [];
  await pg.evaluate(() => {
    const T = window.__tempo, G = T.G, E = T.E, CV = T.CV, sim = window.__sim;
    if (T.FEEL.puttFeel) T.FEEL.puttFeel.on = false;   // round 25: putts by feel have no ticks; this checks round 22's, kept behind puttFeel.on = false
    T.save().seenHow = true; T.save().shots = 99;
    window.__k = 0; sim.base = performance.now();
    window.__tick = (n, draw) => { sim.on = true; for (let i = 0; i < n; i++) { window.__k++; sim.t = sim.base + window.__k * 1000 / 60; T.tick(1 / 60, !!draw && i === n - 1); } };
    window.__ev = (type, x, y) => (type === 'pointerdown' ? document.getElementById('touch') : window).dispatchEvent(new PointerEvent(type, { pointerId: 7, clientX: x, clientY: y, button: 0, bubbles: true, isPrimary: true, pointerType: 'touch' }));
    window.__place = (x, z, ci) => {
      const h = G.hole;
      for (const id of ['toast', 'banner']) { const el = document.getElementById(id); if (el) el.classList.remove('show'); }
      G.scores.length = Math.min(G.scores.length, G.holeIdx);   // a holed test shot must not count toward the round
      G.ball.place(h, x, z); G.ball.state = 'rest'; G.lie = h.surface(x, z); G.club = ci; G.strokes = 0; G.aim = Math.atan2(h.pin.x - x, h.pin.z - z);
      G.mode = 'aim'; G.swing = null; G.press = null; G.shot = null; G.pendingShot = null; G.pending = null; G.sinkS = null; G.camYaw = null; G.camLock = false; G.look = null; G.map = false; G.hold = false;
      Object.assign(CV, { a: 0, v: 0, b: 0, phase: 'address', t: 0, alpha: 0, alphaT: 0, shot: null, hit: false, bend: 0, bendV: 0, flexInit: false });
      T.setupClub(G.club); window.__tick(1); T.snap(); window.__tick(40);
    };
    // spots: chips round the green (not on it, not in sand or water), putts on it, at the wanted distances
    window.__spots = () => {
      const h = G.hole, out = [], S = E.S, ci = (id) => E.CLUBS.findIndex((c) => c.id === id && !c.empty);
      const ring = (d, ok, n) => { const r = []; for (let a = 0; a < 48 && r.length < n; a++) { const t = (a * 7.5 + d * 13) * Math.PI / 180, x = h.pin.x + Math.sin(t) * d, z = h.pin.z + Math.cos(t) * d; if (ok(h.surface(x, z))) r.push([x, z]); } return r; };
      const off = (s) => s === S.FAIRWAY || s === S.ROUGH || s === S.FRINGE;
      const clubs = { SW: ci('SW'), PW: ci('PW'), '8I': ci('8I') >= 0 ? ci('8I') : ci('9I'), LW: ci('LW'), GW: ci('GW') };
      for (const [d, c] of [[8, 'SW'], [14, '8I'], [18, 'SW'], [26, 'PW'], [34, 'SW'], [45, 'GW'], [55, 'PW']]) {
        const k = clubs[c] >= 0 ? clubs[c] : clubs.SW; for (const p of ring(d, off, 2)) out.push({ kind: 'chip', x: p[0], z: p[1], club: k, d });
      }
      const PT = E.CLUBS.findIndex((c) => c.putter);
      for (const d of [2, 4, 6, 9, 13]) for (const p of ring(d, (s) => s === S.GREEN, 2)) out.push({ kind: 'putt', x: p[0], z: p[1], club: PT, d });
      return out;
    };
  });
  for (const c of list) for (const hn of HOLES) {
    const info = await K.playHole(pg, c.ev, hn);
    const spots = await pg.evaluate(() => { window.__H = window.__tempo.G.hole; return window.__spots(); });
    let picChip = !shots.some((s) => s.kind === 'chip'), picPutt = !shots.some((s) => s.kind === 'putt');
    for (const sp of spots) {
      // address, the tick worked out, then press at the chevron and pull to the tick
      const a = await pg.evaluate((sp) => {
        const T = window.__tempo, G = T.G, E = T.E, h = G.hole;
        if (G.hole !== window.__H) return { skip: true, moved: true, why: 'the game moved on to another hole' };
        window.__place(sp.x, sp.z, sp.club);
        const t = T.ticks.target(false);
        // putts: read the break as a player would (the aim whose ball, paced by the tick's pull, passes closest to the cup)
        if (t && t.kind === 'putt') {
          const sim = Object.create(h); sim.pin = { x: 1e9, z: 1e9, y: 0 }; const bb = new E.Ball(), ev = [], a0 = G.aim, roll = T.puttRoll(t.f);
          let best = a0, bd = 1e9;
          for (let k = -40; k <= 40; k++) {
            const aim = a0 + k * 0.25 * Math.PI / 180, v = E.puttSpeedLine(h, sp.x, sp.z, aim, roll); let md = 1e9;
            bb.place(h, sp.x, sp.z); bb.putt(h, v, aim); bb.path = null;
            for (let n = 0; n < 20000 && bb.state === 'roll'; n++) { ev.length = 0; bb.step(sim, E.DT, ev); md = Math.min(md, Math.hypot(bb.x - h.pin.x, bb.z - h.pin.z)); }
            if (md < bd) { bd = md; best = aim; }
          }
          G.aim = best; window.__tick(2);
        }
        if (!t) return { skip: true, lie: E.SURF_NAMES[G.lie], club: E.CLUBS[G.club].id, d: +Math.hypot(h.pin.x - sp.x, h.pin.z - sp.z).toFixed(2), why: T.ticks.target(true) ? 'not ready after 40 frames' : 'no tick here' };
        const L = T.swingLen(), c = T.chevronAt(), x0 = c[0], y0 = c[1], yT = y0 + t.f * L;
        window.__ev('pointerdown', x0, y0); window.__tick(1);
        for (let i = 1; i <= 14; i++) { window.__ev('pointermove', x0, y0 + (yT - y0) * 0.6 * i / 14); window.__tick(1); }
        window.__tick(1, true);
        window.__half = { x0, y0, yT, near: T.ticks.drawn() && T.ticks.drawn().near, card: T.ticks.card() };
        return { half: true, kind: t.kind };
      }, sp);
      if (a.half) {
        if (a.kind === 'chip' && picChip) await pg.screenshot({ path: path.join(SHOTS, 'chip_short_' + c.key + '_' + hn + '.png') });
        Object.assign(a, await pg.evaluate(() => {
        const T = window.__tempo, G = T.G, E = T.E, h = G.hole, { x0, y0, yT } = window.__half, t = T.ticks.target(false), L = T.swingLen();
        for (let i = 1; i <= 10; i++) { window.__ev('pointermove', x0, y0 + (yT - y0) * (0.6 + 0.4 * i / 10)); window.__tick(1); }
        window.__tick(5, true);
        const dr = T.ticks.drawn(), s = G.swing;
        // the tick never over the ball: its dashes sit outside the drawn ball's disc (the clip guarantees it; checked from geometry)
        let overBall = false;
        if (dr) { const [bx, by, br] = dr.ball, TK = T.ticks.TICK; for (const sx of [-1, 1]) for (let u = 0; u <= 1; u += 0.1) { const px = dr.x + sx * (TK.gap + u * TK.w); if (Math.hypot(px - bx, dr.y - by) < br - TK.ballPad) overBall = true; } }
        return { kind: t.kind, f: t.f, d: t.d, plays: t.plays, lie: E.SURF_NAMES[G.lie], club: E.CLUBS[G.club].id, x0, y0, yT, L, drawn: dr && { y: dr.y, near: dr.near }, pull: s && s.pull, power: s && s.power, card: T.ticks.card(), cardTxt: document.getElementById('pwPct').textContent, sub: document.getElementById('pwCarry').textContent, overBall, onScreenBall: dr && dr.ball, at60: window.__half };
      }));
      }
      if (a.skip) { rows.push(Object.assign({ course: c.key, hole: hn }, sp, a)); if (a.moved) break; continue; }
      if ((a.kind === 'chip' && picChip) || (a.kind === 'putt' && picPutt)) {
        const f = path.join(SHOTS, a.kind + '_' + c.key + '_' + hn + '.png');
        await pg.screenshot({ path: f }); shots.push({ kind: a.kind, file: f, course: c.key, hole: hn, lie: a.lie, club: a.club, d: a.d });
        if (a.kind === 'chip') picChip = false; else picPutt = false;
      }
      // flick straight up through the start line, then run the ball to rest
      const r = await pg.evaluate((a) => {
        const T = window.__tempo, G = T.G, E = T.E, h = G.hole, b = G.ball, sx = b.x, sz = b.z;
        for (let i = 1; i <= 7; i++) { window.__ev('pointermove', a.x0, a.yT - (a.yT - a.y0 + 30) * i / 7); window.__tick(1); }
        window.__ev('pointerup', a.x0, a.y0 - 30);
        let n = 0, shot = null;
        while (n++ < 60 && G.mode !== 'flight') { window.__tick(1); }
        G.scores.length = Math.min(G.scores.length, G.holeIdx);
        shot = G.shot && { power: G.shot.power, dev: G.shot.dev, tempo: G.shot.tempo };
        n = 0; while (n++ < 3000 && (b.state === 'air' || b.state === 'roll')) window.__tick(1);
        const holed = b.state === 'holed', fx = holed ? h.pin.x : b.x, fz = holed ? h.pin.z : b.z, d = Math.hypot(h.pin.x - sx, h.pin.z - sz);
        const ux = (h.pin.x - sx) / d, uz = (h.pin.z - sz) / d;
        const res = { holed, state: b.state, end: holed ? 'holed' : E.SURF_NAMES[h.surface(fx, fz)], left: +Math.hypot(h.pin.x - fx, h.pin.z - fz).toFixed(2), along: +(((fx - sx) * ux + (fz - sz) * uz) / d).toFixed(3), shot };
        window.__place(sx, sz, G.club);   // back to address on the same hole (the hole-out never runs)
        return res;
      }, a);
      rows.push(Object.assign({ course: c.key, hole: hn, par: info.par }, sp, a, r));
    }
  }
  await g.close();
  // summary
  const sum = {};
  for (const kind of ['chip', 'putt']) {
    const R = rows.filter((r) => r.kind === kind && !r.skip), al = R.map((r) => r.along), lf = R.map((r) => r.left);
    sum[kind] = {
      shots: R.length, holed: R.filter((r) => r.holed).length,
      leftM: { p10: K.r2(K.q(lf, 0.1)), mid: K.r2(K.q(lf, 0.5)), p90: K.r2(K.q(lf, 0.9)), max: K.r2(Math.max(...lf)) },
      alongRatio: { p10: K.r3(K.q(al, 0.1)), mid: K.r3(K.q(al, 0.5)), p90: K.r3(K.q(al, 0.9)), min: K.r3(Math.min(...al)), max: K.r3(Math.max(...al)) },
      alongErrM: (() => { const e = R.map((r) => Math.abs(r.along - 1) * r.d); return { mid: K.r2(K.q(e, 0.5)), p90: K.r2(K.q(e, 0.9)), max: K.r2(Math.max(...e)) }; })(),
      over15pct: R.filter((r) => !r.holed && Math.abs(r.along - 1) > 0.15).length,
      tickPxErr: K.r2(Math.max(...R.map((r) => (r.drawn ? Math.abs(r.drawn.y - r.yT) : 99)))),
      cardGreenAtTick: R.filter((r) => r.card).length, greenOrYellowAt60pct: R.filter((r) => r.at60 && (r.at60.card || r.at60.near)).length, drawnNear: R.filter((r) => r.drawn && r.drawn.near).length, overBall: R.filter((r) => r.overBall).length,
      byLie: {},
    };
    for (const r of R) { const k = r.lie + ' ' + r.club, s = sum[kind].byLie[k] = sum[kind].byLie[k] || { n: 0, holed: 0, left: [] }; s.n++; if (r.holed) s.holed++; s.left.push(r.left); }
    for (const k in sum[kind].byLie) { const s = sum[kind].byLie[k]; s.midLeft = K.r2(K.q(s.left, 0.5)); s.maxLeft = K.r2(Math.max(...s.left)); delete s.left; }
  }
  sum.skipped = rows.filter((r) => r.skip).map((r) => ({ course: r.course, hole: r.hole, kind: r.kind, d: r.d, lie: r.lie, club: r.club, why: r.why }));
  sum.errors = [...new Set(g.errs.map((e) => e.split('\n')[0]))].slice(0, 10); sum.shots = shots;
  fs.writeFileSync(path.join(o.out, 'report.json'), JSON.stringify({ sum, rows }, null, 1));
  console.log(JSON.stringify(sum, null, 1).slice(0, 20000));
})().catch((e) => { console.error(e); process.exit(1); });
