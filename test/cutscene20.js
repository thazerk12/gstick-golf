// career round: the cutscenes (one pro per scene on the first tee, the walk-off and the green jacket) and the Skip pill, through the
// real frame loop (T.tick) in plain Node (test/stubdom14.js; nothing to install): node test/cutscene20.js
const path = require('path');
const boot = require('./stubdom14');
let fails = 0;
const ok = (name, cond, info) => { if (!cond) fails++; console.log((cond ? 'ok   ' : 'FAIL ') + name + (info !== undefined ? '  ' + JSON.stringify(info) : '')); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const cerr = []; const ce = console.error; console.error = (...a) => { cerr.push(a.map((x) => (x && x.stack) || String(x)).join(' ')); };
(async () => {
  const r = boot({ courses: true }); await wait(100);
  const T = r.T, G = T.G, d = r.w.document, CS = T.CAR.STOPS, S = T.save();
  S.career.name = 'Taylor Hays'; S.seenHow = true;
  const $ = (id) => d.getElementById(id);
  const snap = () => ({ pos: T.camera.position.toArray(), q: T.camera.quaternion.toArray(), fov: T.camera.fov, cam: [...T.cam.pos.toArray(), ...T.cam.look.toArray(), ...T.cam.tPos.toArray(), ...T.cam.tLook.toArray(), ...T.cam.vel.toArray(), T.cam.fov, T.cam.tFov, T.cam.k],
    hud: T.hudOn(), top: $('hudTop').hidden, bot: $('hudBot').hidden, mode: G.mode, kids: T.scene.children.length });
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const run = (maxS) => { let n = 0; while (T.CUT.on && n < maxS * 60) { T.tick(1 / 60, true); n++; } return n; };
  const tickS = (s) => { for (let k = 0; k < Math.round(s * 60); k++) T.tick(1 / 60, true); };
  const costs = [];
  // what the game looks like the moment a scene hands back (its done runs): wrap the hook the career code calls
  let atDone = null; const hook = r.w.__cutscene;
  r.w.__cutscene = (k, info, done) => hook(k, info, () => { atDone = snap(); done(); });

  /* ---------- 1. the figures ---------- */
  const pros = Object.keys(T.CUT_PRO), tris = {};
  for (const k of pros) tris[k] = T.cutFigure(T.CUT_PRO[k]).tris;
  tris.you = T.cutFigure(T.CUT_YOU).tris; tris.caddie = T.cutFigure(T.CUT_CADDIE).tris;
  const jk = T.cutFigure(T.CUT_YOU, { jacket: true }).jTris;
  ok('eleven pros (round 27 added four), you and the caddie: 400 to 600 triangles each (the green jacket ' + jk + ' more)', pros.length === 11 && Object.values(tris).every((n) => n >= 400 && n <= 600), tris);
  const looks = pros.map((k) => { const P = T.CUT_PRO[k]; return [P.h, P.w, P.hat, P.col.shirt, P.col.pants, P.col.hat, P.col.hair].join(); });
  ok('every pro looks different (height, build, hat, shirt, trousers, hair)', new Set(looks).size === pros.length && new Set(pros.map((k) => T.CUT_PRO[k].h)).size >= 6);
  const fow = T.CUT_PRO.fowler, tw = T.CUT_PRO.tiger;
  ok('Rickie: orange flat-brim cap, orange shirt and trousers, white shoes', fow.hat === 'flat' && fow.col.hat === fow.col.shirt && fow.col.shirt === fow.col.pants && fow.col.shirt === 0xF07A1E && fow.col.shoes === 0xFFFFFF);
  ok('Tiger: black cap, red polo, black trousers, black and white shoes', tw.hat === 'cap' && tw.col.hat === 0x141414 && tw.col.shirt === 0xC8102E && tw.col.pants === 0x141414 && tw.col.shoes === 0x141414 && tw.col.sole === 0xF4F4F0);
  ok('Rose with no hat, Wesley Bryan in a visor', T.CUT_PRO.rose.hat === null && T.CUT_PRO.wesley.hat === 'visor');
  { const f = T.cutFigure(T.CUT_PRO.tiger); let tex = 0; f.root.traverse((o) => { if (o.material && o.material.map) tex++; }); ok('a pro carries no texture (no name, no marks): one flat vertex-colour material', tex === 0 && f.root.children.filter((c) => c.isMesh).length === 1); }

  /* ---------- 2. the cast by stop: one pro a scene ---------- */
  const want = { 4: ['george'], 5: ['wesley'], 6: ['george', 'wesley'], 7: ['rose'], 8: ['scheffler'], 10: ['fleetwood'], 11: ['fowler'], 12: ['spieth'], 13: ['schauffele'], 14: ['morikawa'], 15: ['tiger'] };   // round 27: Fleetwood, Schauffele, Morikawa
  const castOk = CS.every((St, i) => { const k = T.cutCast(i, 'seed' + i); return want[i] ? want[i].includes(k) : k == null; });
  const sage = new Set(); for (let s = 0; s < 40; s++) sage.add(T.cutCast(6, 'x' + s));
  ok('cast: Bryans on the development stops, Rose at Torrey North, Scheffler at the U.S. Open, Fleetwood at the Australian Open, Fowler at Sawgrass, Spieth at The Open, Schauffele at the PGA, Morikawa at Cypress Point, Tiger at Augusta; nobody else', castOk, CS.map((St, i) => St.id + ':' + T.cutCast(i, 's')));
  ok('Sage Valley gets one Bryan brother or the other', sage.size === 2 && sage.has('george') && sage.has('wesley'));

  /* ---------- 3. the first-tee intro at every stop, through the real flow (startStop -> the course -> hole 1 -> the scene) ---------- */
  for (let i = 0; i < CS.length; i++) {
    S.career.open = i; S.career.ev = null;
    T.startStop(i); await wait(40);
    const sc = T.CUT.sc, P = T.cutCast(i, S.career.ev && S.career.ev.seed), name = P && T.CUT_PRO[P].name;
    const on = T.CUT.on && T.CUT.kind === 'intro' && G.mode === 'cut' && G.def.stop === i && G.holeIdx === 0;
    const nFig = sc ? sc.figs.length : 0, saved = T.CUT.saved && { pos: T.CUT.saved.cpos.toArray(), q: T.CUT.saved.cquat.toArray(), fov: T.CUT.saved.cfov, mode: 'intro', hud: true };
    const cap = $('cutT').textContent + ' | ' + $('cutS').textContent + ' | ' + $('cutN').textContent;
    const capOk = $('cutT').textContent.indexOf(CS[i].event.toUpperCase()) === 0 && /ROUND 1/.test(cap) && /1st tee/.test(cap) && /Taylor Hays/.test(cap) && (!name || cap.indexOf(name) >= 0);
    const hudHid = $('hudTop').hidden && $('hudBot').hidden && !$('cutLayer').hidden;
    const kids = T.scene.children.length;
    let n = run(12), wel = null;
    if (T.CUT.on) { wel = { kind: T.CUT.kind, figs: T.CUT.sc.figs.length, who: $('cutN').textContent }; n += run(12); }   // round 27: Augusta's welcome follows Tiger
    const L = T.CUT.last; costs.push(L.ms);
    const welOk = i === 15 ? !!wel && wel.kind === 'intro' && wel.figs === 2 && /H\. Matsuyama/.test(wel.who) : !wel;
    const back = atDone && { pos: atDone.pos, q: atDone.q, fov: atDone.fov, mode: atDone.mode, hud: atDone.hud }; atDone = null;
    const after = !T.CUT.on && L.why === 'done' && G.mode === 'intro' && $('banner').classList.contains('show') && $('cutLayer').hidden && T.scene.children.length === kids - nFig - (sc && sc.extra ? sc.extra.length : 0);
    tickS(4);
    ok('stop ' + (i + 1) + ' ' + CS[i].id + ': intro with ' + (P ? 'you and ' + name : 'you and the crowd') + ', ' + L.t.toFixed(1) + ' s, then hole 1 as usual',
      on && hudHid && capOk && welOk && nFig === (P ? (i === 15 ? 3 : 2) : 1) && after && same(back, saved) && L.t >= 4.9 && L.t <= 8.1 && G.mode === 'aim' && !$('hudTop').hidden, { on, hudHid, capOk, welOk, wel, after, cam: same(back, saved), nFig, cap, why: L.why, mode: G.mode, n });
  }

  /* ---------- 4. the walk-off at every stop with a pro, and the jacket: done once, the camera, HUD, mode and scene come back ---------- */
  const proStops = Object.keys(want).map(Number);
  for (const i of proStops) {
    S.career.open = i; S.career.ev = null; T.startStop(i); await wait(40); run(12); run(12); tickS(4);
    for (const kind of i === 15 ? ['walkoff', 'jacket'] : ['walkoff']) {
      const before = snap(); let calls = 0, disposed = 0;
      T.cutscene(kind, { stop: i, seed: 'abc', won: kind === 'walkoff' && i % 2 === 0, line: '2nd at -4' }, () => calls++);
      const sc = T.CUT.sc, geos = []; for (const f of sc.figs) geos.push(...f.geos); for (const x of sc.extra || []) geos.push(...x.geos);
      geos.forEach((g) => g.addEventListener('dispose', () => disposed++));
      const pro = sc.figs[1], P = T.cutCast(i, 'abc'), cap = $('cutN').textContent;
      let jacketLater = null, plate = null;
      if (kind === 'jacket') { plate = sc.figs[2].plate; const j0 = sc.figs[0].jackets.every((m) => !m.visible); tickS(4.4); jacketLater = j0 && sc.figs[0].jackets.length > 0 && sc.figs[0].jackets.every((m) => m.visible); }
      atDone = null; const n = run(12), L = T.CUT.last; costs.push(L.ms);
      const after = atDone; tickS(1);
      const capOk = kind === 'jacket' ? cap === 'Taylor Hays, Masters champion' : cap === 'Taylor Hays, ' + T.CUT_PRO[P].name && /off the/.test($('cutS').textContent);
      ok('stop ' + (i + 1) + ' ' + kind + (kind === 'jacket' ? ': Tiger, the jacket going on, your caddie with TAYLOR HAYS on the back' : ' with ' + T.CUT_PRO[P].name) + ', ' + L.t.toFixed(1) + ' s',
        calls === 1 && L.why === 'done' && same(before, after) && disposed === geos.length && capOk && pro && L.t >= 5 && L.t <= 9.1 && (kind !== 'jacket' || (jacketLater && plate && plate.tex)),
        { calls, why: L.why, restored: same(before, after) || Object.keys(before).filter((k) => !same(before[k], after[k])).map((k) => k + ' ' + JSON.stringify(before[k]) + ' -> ' + JSON.stringify(after[k])), disposed: disposed + '/' + geos.length, cap, jacketLater });
    }
  }

  /* ---------- 5. the Skip pill: a tap shows it for about 3 s; only the pill skips ---------- */
  {
    S.career.open = 11; S.career.ev = null; T.startStop(11); await wait(40); run(12); tickS(4);
    const before = snap(); let calls = 0;
    T.cutscene('walkoff', { stop: 11, seed: 's' }, () => calls++);
    tickS(1);
    $('cutSkip').click();
    ok('the pill is hidden at first, and tapping where it would be does nothing', T.CUT.on && !$('cutSkip').classList.contains('on') && calls === 0);
    for (let k = 0; k < 12; k++) { $('cutLayer').dispatch('pointerdown', { target: $('cutLayer') }); T.tick(1 / 60, true); }
    ok('taps on the scene never skip it; they bring up the pill', T.CUT.on && $('cutSkip').classList.contains('on') && calls === 0);
    tickS(1.5);
    ok('the pill is still up 1.5 s later', T.CUT.on && $('cutSkip').classList.contains('on'));
    atDone = null; $('cutSkip').click();
    ok('tapping the pill ends the scene: done once, camera, HUD and mode back', !T.CUT.on && T.CUT.last.why === 'skip' && calls === 1 && same(before, atDone), { why: T.CUT.last.why, calls });
    tickS(0.5); ok('done stays called once', calls === 1);
    T.cutscene('intro', { stop: 11, seed: 's' }, () => calls++);
    $('cutLayer').dispatch('pointerdown', { target: $('cutLayer') }); tickS(3.3);
    const gone = !$('cutSkip').classList.contains('on');
    $('cutSkip').click();
    ok('the pill goes after about 3 s; a tap where it was then does nothing', gone && T.CUT.on && calls === 1);
    run(12); ok('the scene runs to its end and calls done', !T.CUT.on && calls === 2 && T.CUT.last.why === 'done');
  }

  /* ---------- 6. scenes that can't block the game ---------- */
  { let calls = 0; T.cutscene('walkoff', { stop: 0 }, () => calls++); ok('no pro (Sned\'s): the walk-off calls done at once', calls === 1 && !T.CUT.on); }
  { let calls = 0; T.cutscene('nonsense', { stop: 3 }, () => calls++); T.cutscene('intro', null, () => calls++); ok('an unknown kind or no info: done at once', calls === 2 && !T.CUT.on); }
  { S.career.open = 4; S.career.ev = null; T.startStop(4); await wait(40); const was = T.CUT.on; T.startHole(0); ok('a new hole during a scene ends it; the stale done does nothing', was && !T.CUT.on && T.CUT.last.why === 'abort' && G.mode === 'intro' && G.introTok == null, { was, on: T.CUT.on, last: T.CUT.last && T.CUT.last.why, mode: G.mode, tok: G.introTok }); }
  { let a = 0, b = 0; T.cutscene('walkoff', { stop: 7, seed: 'q' }, () => a++); T.cutscene('walkoff', { stop: 8, seed: 'q' }, () => b++); ok('a scene started over another ends the first (its done once)', a === 1 && b === 0 && T.CUT.on); run(12); ok('...and the second runs to its end', b === 1 && a === 1); }

  /* ---------- 7. through the career code: the walk-off before the results, the jacket before the jacket screen ---------- */
  {
    S.career.open = 4; S.career.ev = null; T.startStop(4); await wait(40); run(12); tickS(4);
    for (let k = 0; k < G.round.holes.length; k++) { T.startHole(k); G.strokes = 2; G.shot = null; T.finishHole(G.round.holes[k].par - (k % 3 === 0 ? 1 : 0), false); }
    T.showCard(); T.finishRound();
    const during = T.CUT.on && T.CUT.kind === 'walkoff' && $('scrResults').hidden && $('scrCard').hidden;
    run(12);
    ok('Grey Oaks done: the walk-off with a Bryan brother, then the results', during && !$('scrResults').hidden && G.mode === 'card' && /Grey Oaks|won|finished/i.test($('resVerdict').textContent), [during, $('resVerdict').textContent]);
    S.career.jacket = true;
    T.cutscene('jacket', { stop: 15 }, T.showJacket);
    const dj = T.CUT.on && $('scrResults').hidden; run(12);
    ok('the jacket scene, then the jacket screen and the Champions Dinner', dj && !$('scrJacket').hidden && /Champions Dinner/.test($('jacketBody').innerHTML));
  }

  /* ---------- 8. cost ---------- */
  {
    const avg = costs.reduce((a, b) => a + b, 0) / costs.length;
    S.career.open = 7; S.career.ev = null; T.startStop(7); await wait(40);
    let t0 = process.hrtime.bigint(); for (let k = 0; k < 240 && T.CUT.on; k++) T.tick(1 / 60, true); const cutMs = Number(process.hrtime.bigint() - t0) / 1e6 / 240;
    run(12); tickS(4);
    t0 = process.hrtime.bigint(); for (let k = 0; k < 240; k++) T.tick(1 / 60, true); const aimMs = Number(process.hrtime.bigint() - t0) / 1e6 / 240;
    ok('a cutscene frame is cheap: the scene\'s own work ' + avg.toFixed(3) + ' ms a frame; a whole frame ' + cutMs.toFixed(2) + ' ms (at address ' + aimMs.toFixed(2) + ' ms)', avg < 0.5 && cutMs < aimMs + 1.5, { avg, cutMs, aimMs });
  }
  ok('no errors', !r.errs.length && !cerr.length, r.errs.concat(cerr).slice(0, 3));
  console.log(fails ? fails + ' failed' : 'all passed');
  process.exit(fails ? 1 : 0);
})();
