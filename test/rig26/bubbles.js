// Round 26 (Taylor: "The text bubbles from the people, I don't really like where they pop up ... sometimes it like pops up over
// their head, like overlapping the person"): where the patrons' speech bubbles sit, in headless Chrome (the kit's openGame,
// simulated clock, Math.random seeded so two builds see the same rounds).
// usage: node test/rig26/bubbles.js --site DIR --out DIR [--courses augusta,pebble-beach] [--modes bubbles,cam] [--tag before]
// For each course (hole 1 of its tour event) and each Patron chatter mode, lines are forced (Bub.offer(key, {force:true})) at three
// moments: at the tee (address; Bubbles only, the crowd cam never cuts at address), after the tee shot (settle) and at the hole-out
// (a short putt made). Every frame for 2.6 s after each line is queued, each bubble on screen is checked:
//   band:     the box inside the screen and the safe band (bandTop .. VH - safeBottom - 90, 12 px from the sides)
//   speaker:  the box against the speaker's estimated screen box (head top 1.78 h to the feet, 0.3 h m half-width), and against
//             the speaker's head (the top 0.28 h m, 0.16 h m half-width)
//   bubbles:  the box against the other bubbles
//   heads:    other patrons' head points inside the box
//   jump:     the box's largest move between two frames (px)
// One screenshot per moment (the newest bubble 0.45 s old). Writes <out>/<tag>/report.json and the PNGs.
'use strict';
const fs = require('fs'), path = require('path');
const K = require('../kit/lib.js'), boot = require('../rig16/boot');
const A = process.argv.slice(2), arg = (k, d) => { const i = A.indexOf(k); return i >= 0 ? A[i + 1] : d; };
const SITE = path.resolve(arg('--site', K.REPO)), TAG = arg('--tag', 'after'), OUT = path.join(path.resolve(arg('--out', '/tmp/bub26')), TAG);
const COURSES = arg('--courses', 'augusta,pebble-beach,little-course,torrey-south').split(','), MODES = arg('--modes', 'bubbles,cam').split(',');
fs.mkdirSync(OUT, { recursive: true });

// page side: measure every bubble now on screen (runs in the page)
function measure() {
  const T = window.__tempo, G = T.G, CR = T.CR, cam = T.camera, V = new THREE.Vector3(), VW = innerWidth, VH = innerHeight;
  const probe = getComputedStyle(document.getElementById('safeProbe')), sTop = parseFloat(probe.paddingTop) || 0, sBot = parseFloat(probe.paddingBottom) || 0;
  let top = sTop + 166;
  for (const id of ['toast', 'banner']) { const e = document.getElementById(id); if (e && e.classList.contains('show')) { const r = e.getBoundingClientRect(); if (r.height > 0 && r.height < VH * 0.4 && r.top < VH * 0.5) top = Math.max(top, r.bottom + 8); } }
  const bot = VH - sBot - 90;
  cam.updateMatrixWorld();
  const proj = (x, y, z) => { V.set(x, y, z).project(cam); return V.z < 1 && V.z > -1 ? [(V.x * 0.5 + 0.5) * VW, (0.5 - V.y * 0.5) * VH] : null; };
  const pbox = (p) => {
    const hd = proj(p.x, p.y + 1.78 * p.h, p.z), ft = proj(p.x, p.y, p.z); if (!hd || !ft) return null;
    const H = Math.max(1, ft[1] - hd[1]), ppm = H / (1.78 * p.h), hw = 0.3 * p.h * ppm;
    const up = proj(p.x, p.y + 2.05 * p.h, p.z);
    return { hx: hd[0], hy: hd[1], H, arms: { x0: hd[0] - 0.5 * p.h * ppm, x1: hd[0] + 0.5 * p.h * ppm, y0: up ? up[1] : hd[1] - 0.27 * p.h * ppm, y1: ft[1] }, x0: hd[0] - hw, x1: hd[0] + hw, y0: hd[1], y1: ft[1], head: { x0: hd[0] - 0.16 * p.h * ppm, x1: hd[0] + 0.16 * p.h * ppm, y0: hd[1], y1: hd[1] + 0.28 * p.h * ppm } };
  };
  const inter = (b, r) => Math.max(0, Math.min(b.x + b.w, r.x1) - Math.max(b.x, r.x0)) * Math.max(0, Math.min(b.y + b.h, r.y1) - Math.max(b.y, r.y0));
  const s = T.Bub.state(), out = [];
  const heads = []; for (let i = 0; i < CR.drawN; i++) { const p = CR.list[i]; if (CR.fixed.has(i)) continue; const d2 = (p.x - cam.position.x) ** 2 + (p.z - cam.position.z) ** 2; if (d2 > 4900) continue; const b = pbox(p); if (b) heads.push([i, b]); }
  for (const c of s.cur) {
    const B = c.box; if (!B) continue;
    // the speaker: the new build says (c.i); the old one by its box (above: head top 8 px under the box; below: under the head)
    let si = c.i != null ? c.i : (G.crowdCam ? G.crowdCam.i : null), sb = null;
    if (si == null && !c.edge) {
      let best = 1e9;
      for (const [i, b] of heads) {
        if (b.hx < B.x - 1 || b.hx > B.x + B.w + 1) continue;
        const eA = Math.abs(b.hy - (B.y + B.h + 8)), eB = b.hy < B.y && B.y - b.hy <= 151 ? Math.min(Math.abs(B.y - (b.hy + 8)), Math.abs(B.y - top)) : 1e9, e = Math.min(eA, eB);
        if (e < best && e < 2) { best = e; si = i; }
      }
    }
    if (si != null) sb = pbox(CR.list[si]);
    const r = { text: c.text, age: c.age, box: { x: +B.x.toFixed(1), y: +B.y.toFixed(1), w: B.w, h: B.h }, speaker: si, kind: c.kind || null, edge: !!c.edge };
    r.band = B.x >= 11.5 && B.x + B.w <= VW - 11.5 && B.y >= top - 0.5 && B.y + B.h <= bot + 0.5;
    if (sb) {
      r.spkPx = Math.round(inter(B, sb)); r.spkFrac = +(r.spkPx / Math.max(1, (sb.x1 - sb.x0) * (sb.y1 - sb.y0))).toFixed(3); r.headPx = Math.round(inter(B, sb.head)); r.armsPx = Math.round(inter(B, sb.arms));
      r.spkH = Math.round(sb.H);
      // how far the box sits from the speaker's head (nearest box edge to the head top point)
      const dx = Math.max(B.x - sb.hx, 0, sb.hx - (B.x + B.w)), dy = Math.max(B.y - sb.hy, 0, sb.hy - (B.y + B.h)); r.gapPx = Math.round(Math.hypot(dx, dy));
      r.side = B.x >= sb.x1 - 0.5 ? 'right' : B.x + B.w <= sb.x0 + 0.5 ? 'left' : B.y + B.h <= sb.y0 + 0.5 ? 'above' : 'over';
    }
    r.bubPx = 0; for (const o of s.cur) if (o !== c && o.box) r.bubPx += Math.round(inter(B, { x0: o.box.x, x1: o.box.x + o.box.w, y0: o.box.y, y1: o.box.y + o.box.h }));
    r.otherHeads = heads.filter(([i, b]) => i !== si && b.hx >= B.x && b.hx <= B.x + B.w && b.hy >= B.y && b.hy <= B.y + B.h).length;
    out.push(r);
  }
  return { t: G.time, mode: G.mode, cam: !!G.crowdCam, top, bot, VW, VH, bubbles: out, pill: (() => { const e = document.getElementById('lineSkip'); return e && e.classList.contains('on') ? e.getBoundingClientRect().toJSON() : null; })() };
}

(async () => {
  const init = () => { let s = 0x2f6e2b1; Math.random = () => { s |= 0; s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const res = { site: SITE, tag: TAG, runs: [] };
  const { chromium } = require(K.PW);
  const br = await chromium.launch({ executablePath: fs.existsSync(K.CHROME) ? K.CHROME : undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  for (const key of COURSES) for (const mode of MODES) {
    const g = await K.openGame(SITE, { sim: true, dpr: 2, init, br }), pg = g.pg;
    await pg.evaluate('(' + boot.kitPart('pageLib') + ')()');
    await pg.evaluate('window.__measure = ' + measure.toString());
    const ev = await pg.evaluate((key) => { const E = window.__tempo.E, c = E.COURSES.findIndex((q) => q.key === key); return E.EVENTS.findIndex((e) => e.course === c && E.TOUR.indexOf(e.idx) >= 0); }, key);
    await pg.evaluate((mode) => { const T = window.__tempo, sv = T.save(); sv.settings.chatter = mode; sv.seenHow = true; sv.shots = 99; sv.crowdSeen = []; window.__sim.on = true; window.__sim.t = 1e6; }, mode);
    await pg.evaluate(({ ev }) => { const T = window.__tempo; T.G.manual = true; T.startRound(T.defFor('tour', ev)); }, { ev });
    await pg.waitForFunction(() => !window.__tempo.G.loadingCourse, null, { timeout: 180000 });
    await pg.evaluate(() => {
      const T = window.__tempo, G = T.G, sim = window.__sim;
      window.__step = () => { sim.t += 1000 / 60; T.tick(1 / 60, false); };
      for (let n = 0; G.mode !== 'aim' && n < 4000; n++) { if (G.mode === 'flyover') { const b = document.getElementById('btnSkip'); if (b) b.click(); } else if (G.mode === 'intro') G.timer = 99; window.__step(); }
      for (let i = 0; i < 90; i++) window.__step();
    });
    const run = { course: key, mode, moments: [] };
    // one moment: queue a forced line, then measure every frame for 2.6 s, screenshot when the newest bubble is 0.7 s old
    const moment = async (name, lineKey, delay) => {
      const pre = await pg.evaluate(({ lineKey, delay }) => { const T = window.__tempo; for (const id of ['toast']) document.getElementById(id).classList.remove('show'); const ok = T.Bub.offer(lineKey, { force: true, delay }); return { ok, mode: T.G.mode }; }, { lineKey, delay });
      const M = { name, key: lineKey, offered: pre.ok, gameMode: pre.mode, frames: 0, shown: [], shot: null };
      const prev = new Map(); let shotDone = false;
      for (let f = 0; f < 156; f++) {
        const m = await pg.evaluate(() => { window.__step(); return window.__measure(); });
        M.frames++;
        for (const b of m.bubbles) {
          let S = M.shown.find((x) => x.text === b.text);
          if (!S) { S = { text: b.text, frames: 0, badBand: 0, spkFrames: 0, armsFrames: 0, spkMaxPx: 0, spkMaxFrac: 0, headFrames: 0, bubFrames: 0, otherHeadsMax: 0, otherHeadsSum: 0, jumpMax: 0, gapMax: 0, gapMin: 1e9, sides: {}, kinds: {}, edge: b.edge, speaker: b.speaker, spkH: b.spkH, first: b }; M.shown.push(S); }
          S.frames++; if (!b.band) S.badBand++;
          if (b.spkPx > 0) { S.spkFrames++; S.spkMaxPx = Math.max(S.spkMaxPx, b.spkPx); S.spkMaxFrac = Math.max(S.spkMaxFrac, b.spkFrac); }
          if (b.headPx > 0) S.headFrames++;
          if (b.armsPx > 0) S.armsFrames++;
          if (b.bubPx > 0) S.bubFrames++;
          S.otherHeadsMax = Math.max(S.otherHeadsMax, b.otherHeads); S.otherHeadsSum += b.otherHeads;
          if (b.gapPx != null) { S.gapMax = Math.max(S.gapMax, b.gapPx); S.gapMin = Math.min(S.gapMin, b.gapPx); }
          if (b.side) S.sides[b.side] = (S.sides[b.side] || 0) + 1;
          if (b.kind) S.kinds[b.kind] = (S.kinds[b.kind] || 0) + 1;
          const q = prev.get(b.text); if (q && b.age > 0.05) S.jumpMax = Math.max(S.jumpMax, Math.hypot(b.box.x - q.x, b.box.y - q.y)); prev.set(b.text, b.box);
        }
        const newest = m.bubbles.reduce((a, b) => Math.min(a, b.age), 99);
        if (!shotDone && m.bubbles.length && newest >= 0.45) {
          shotDone = true;
          await pg.evaluate(() => window.__tempo.tick(1 / 60, true));
          const file = path.join(OUT, key + '_' + mode + '_' + name + '.png');
          await pg.screenshot({ path: file });
          M.shot = file; M.shotState = await pg.evaluate(() => window.__measure());
        }
      }
      if (!shotDone) { M.why = await pg.evaluate(() => JSON.parse(JSON.stringify(window.__tempo.Bub.why))); console.log(key, mode, name, 'no bubble; why', JSON.stringify(M.why)); await pg.evaluate(() => window.__tempo.tick(1 / 60, true)); const file = path.join(OUT, key + '_' + mode + '_' + name + '_none.png'); await pg.screenshot({ path: file }); M.shot = file; }
      for (const S of M.shown) { if (S.gapMin === 1e9) S.gapMin = null; S.otherHeadsMean = +(S.otherHeadsSum / S.frames).toFixed(2); delete S.otherHeadsSum; }
      run.moments.push(M);
      console.log(key, mode, name, JSON.stringify(M.shown.map((S) => ({ t: S.text.slice(0, 24), f: S.frames, band: S.badBand, spk: S.spkFrames, head: S.headFrames, arms: S.armsFrames, bub: S.bubFrames, oh: S.otherHeadsMax, jump: +S.jumpMax.toFixed(1), sides: S.sides, H: S.spkH }))));
    };
    // 1. at the tee (address): Bubbles only
    if (mode === 'bubbles') await moment('tee', 'idle', 0);
    // 2. after the tee shot: a full swing with the game's club and aim; the line queued as the ball settles
    const fl = await pg.evaluate(() => {
      const T = window.__tempo, G = T.G, F = window.__feel, b = G.ball;
      F.swing({ ci: G.club, pull: 0.92, up: 180, hold: 100, hz: 60, follow: false, at: { x: b.x, z: b.z }, aim: G.aim });
      let n = 0; while (G.mode === 'flight' && n++ < 4000) window.__step();
      return { mode: G.mode, d: Math.hypot(G.ball.x - G.hole.pin.x, G.ball.z - G.hole.pin.z) };
    });
    if (fl.mode === 'settle') await moment('shot', 'pure', 0.4); else console.log(key, mode, 'shot: no settle', JSON.stringify(fl));
    // 3. an approach from about 45 m (the galleries round the green in view): at address (Bubbles only), then after the shot
    const ap = await pg.evaluate(() => {
      const T = window.__tempo, G = T.G, E = T.E, h = G.hole, pin = h.pin;
      T.Bub.skip(); for (let n = 0; n < 1500 && G.mode !== 'aim'; n++) window.__step();
      if (G.mode !== 'aim') return { mode: G.mode };
      const bx = G.ball.x, bz = G.ball.z, L = Math.hypot(pin.x - bx, pin.z - bz) || 1; let px = null, pz = null;
      for (const d of [45, 55, 38, 65, 30]) { const x = pin.x + (bx - pin.x) / L * d, z = pin.z + (bz - pin.z) / L * d, sf = h.surface(x, z); if (sf !== E.S.WATER && sf !== E.S.OB && sf !== E.S.SAND) { px = x; pz = z; break; } }
      if (px == null) return { mode: 'no spot' };
      let ci = 0, best = 1e9; E.CLUBS.forEach((c, i) => { if (!c.putter && c.fullCarry && Math.abs(c.fullCarry - 50) < best) { best = Math.abs(c.fullCarry - 50); ci = i; } });
      G.ball.place(h, px, pz); G.ball.state = 'rest'; G.lie = h.surface(px, pz); G.club = ci; G.aim = Math.atan2(pin.x - px, pin.z - pz); G.camYaw = null; T.setupClub(G.club); window.__step(); T.snap(); for (let i = 0; i < 60; i++) window.__step();
      T.Bub.skip(); for (let i = 0; i < 20; i++) window.__step();
      return { mode: G.mode, d: Math.hypot(pin.x - px, pin.z - pz), club: E.CLUBS[ci].id };
    });
    console.log(key, mode, 'approach', JSON.stringify(ap));
    if (ap.mode === 'aim') {
      if (mode === 'bubbles') await moment('approach', 'idle', 0);
      const a2 = await pg.evaluate(() => {
        const T = window.__tempo, G = T.G, F = window.__feel, b = G.ball; T.Bub.skip(); window.__step();
        F.swing({ ci: G.club, pull: 0.85, up: 180, hold: 100, hz: 60, follow: false, at: { x: b.x, z: b.z }, aim: G.aim });
        let n = 0; while (G.mode === 'flight' && n++ < 4000) window.__step();
        return { mode: G.mode };
      });
      if (a2.mode === 'settle') await moment('approachshot', 'green_hit', 0.4); else console.log(key, mode, 'approachshot: no settle', JSON.stringify(a2));
    }
    // 4. the hole-out: a short putt from 0.8 m, again until it drops (at most 4)
    await pg.evaluate(() => { const T = window.__tempo, G = T.G; for (let n = 0; n < 1500 && G.mode !== 'aim'; n++) window.__step(); T.Bub.skip(); });
    const ho = await pg.evaluate(() => {
      const T = window.__tempo, G = T.G, E = T.E, F = window.__feel, h = G.hole, pin = h.pin;
      for (let k = 0; k < 4 && G.mode !== 'holed'; k++) {
        for (let n = 0; n < 1500 && G.mode !== 'aim'; n++) window.__step();
        if (G.mode !== 'aim') break;
        let px = 0, pz = 0;
        for (let a = 0; a < 6.3; a += 0.3) { px = pin.x + Math.cos(a) * 0.8; pz = pin.z + Math.sin(a) * 0.8; if (h.greenQ(px, pz) <= 0.95 && h.surface(px, pz) === T.E.S.GREEN) break; }
        G.ball.place(h, px, pz); G.ball.state = 'rest'; G.lie = h.surface(px, pz); G.club = E.CLUBS.length - 1; G.aim = Math.atan2(pin.x - px, pin.z - pz); G.camYaw = null; T.setupClub(G.club); window.__step(); T.snap(); for (let i = 0; i < 30; i++) window.__step();
        F.swing({ ci: G.club, pull: Math.min(1, T.puttPull(0.8 * [1.5, 1.9, 1.2, 2.4][k])), up: 250, hold: 100, hz: 60, touch: 60, follow: false, at: { x: G.ball.x, z: G.ball.z }, aim: G.aim });
        let n = 0; while ((G.mode === 'flight' || G.mode === 'settle') && n++ < 2000) window.__step();
      }
      return { mode: G.mode };
    });
    if (ho.mode === 'holed') await moment('holeout', 'putt_made', 0.2); else console.log(key, mode, 'holeout: not holed', JSON.stringify(ho));
    run.errors = g.errs.slice(0, 5);
    res.runs.push(run);
    await g.close();
  }
  await br.close();
  // summary
  const all = res.runs.flatMap((r) => r.moments.flatMap((m) => m.shown.map((S) => Object.assign({ course: r.course, mode: r.mode, moment: m.name }, S))));
  const sum = { bubbles: all.length, frames: all.reduce((a, S) => a + S.frames, 0) };
  const withSpk = all.filter((S) => S.speaker != null && !S.edge);
  sum.speakerKnown = withSpk.length;
  sum.overSpeaker = withSpk.filter((S) => S.spkFrames > 0).length;
  sum.overSpeakerFrames = withSpk.reduce((a, S) => a + S.spkFrames, 0);
  sum.overHead = withSpk.filter((S) => S.headFrames > 0).length;
  sum.overHeadFrames = withSpk.reduce((a, S) => a + S.headFrames, 0);
  sum.overArmsUp = withSpk.filter((S) => S.armsFrames > 0).length;
  sum.overArmsUpFrames = withSpk.reduce((a, S) => a + S.armsFrames, 0);
  sum.outOfBand = all.filter((S) => S.badBand > 0).length;
  sum.overBubble = all.filter((S) => S.bubFrames > 0).length;
  sum.otherHeadsMean = +(all.reduce((a, S) => a + S.otherHeadsMean, 0) / Math.max(1, all.length)).toFixed(2);
  sum.jumpMaxPx = +Math.max(0, ...all.map((S) => S.jumpMax)).toFixed(1);
  sum.jumpsOver6 = all.filter((S) => S.jumpMax > 6).length;
  sum.edge = all.filter((S) => S.edge).length;
  sum.moments = res.runs.reduce((a, r) => a + r.moments.length, 0); sum.momentsWithBubble = res.runs.reduce((a, r) => a + r.moments.filter((m) => m.shown.length).length, 0);
  sum.errors = res.runs.reduce((a, r) => a + r.errors.length, 0);
  res.summary = sum;
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(res, null, 1));
  console.log(JSON.stringify(sum, null, 1));
})().catch((e) => { console.log('FAIL', e && e.stack); process.exit(1); });
