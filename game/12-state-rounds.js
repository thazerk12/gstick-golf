  /* =================== game state =================== */
  const G = {
    mode: 'boot', hole: null, ball: new E.Ball(), strokes: 0, lie: S.TEE, aim: 0, club: 0,
    round: null, def: null, scores: [], holeIdx: 0, time: 0, timer: 0, acc: 0, ff: false, map: false,
    shot: null, prevPos: null, evq: [], preview: null, previewDirty: true, swing: null, aimDrag: null,
    keys: {}, flash: null, menuAng: 0, paused: false, lastPutt: false,
    pendingShot: null, after: [], hold: false, camFrom: null, sinkT0: 0, ip: { x: 0, y: 0, z: 0 }, bd: { x: 0, y: 0, z: 0 }, ipAlpha: 1, camOrbit: null, bprev: { x: 0, y: 0, z: 0, ok: false }, flashAt: null,
    ballCap: 1.5, capFrom: 1.5, capTo: 1.5, capT: 1, ballScale: 1,
    manual: false,
    // round 6: the pending press (before it becomes a swing or an aim drag), the aim coast, the beam's clock, look mode, the
    // map / look pan and zoom, the address camera's yaw and hold, the last gesture decision (for tests)
    press: null, aimCoast: null, beamT: 99, look: null, view: { px: 0, pz: 0, zoom: 1 }, camYaw: null, camYawV: 0, camLock: false, camKey: '', gesture: null,
  };

  /* =================== perf readout =================== */
  // off by default (pause menu). Section timers only run while it is on, or while a test turns them on.
  const PERF_KEYS = ['computePreview', 'setupClub', 'takeShot', 'spawnDebris', 'addDivot', 'Snd.play', 'toast/HUD', 'updateAimVisuals', 'updateTracer', 'updateParticles', 'updateHUD', 'drawFX', 'render', 'crowd'];
  const PERF = { on: !!save.settings.perf, cur: {}, beg: {}, ring: [], ri: 0, fpsN: 0, fpsT: 0, fps: 0, shownT: 0, log: null };
  for (const k of PERF_KEYS) { PERF.cur[k] = 0; PERF.beg[k] = 0; }
  for (let i = 0; i < 720; i++) PERF.ring.push({ t: -1, ms: 0, mode: '', key: '', keyMs: 0 });
  function pBeg(k) { if (PERF.on) PERF.beg[k] = performance.now(); }
  function pEnd(k) { if (PERF.on) PERF.cur[k] += performance.now() - PERF.beg[k]; }
  function perfFrame(frameMs, now) {
    if (!PERF.on) return;
    let key = '', km = 0;
    for (let i = 0; i < PERF_KEYS.length; i++) { const v = PERF.cur[PERF_KEYS[i]]; if (v > km) { km = v; key = PERF_KEYS[i]; } }
    if (PERF.log) { const row = { mode: G.mode, ms: frameMs }; for (const k of PERF_KEYS) row[k] = PERF.cur[k]; PERF.log.push(row); }
    const r = PERF.ring[PERF.ri]; PERF.ri = (PERF.ri + 1) % PERF.ring.length;
    r.t = now; r.ms = frameMs; r.mode = G.mode; r.key = key; r.keyMs = km;
    for (let i = 0; i < PERF_KEYS.length; i++) PERF.cur[PERF_KEYS[i]] = 0;
    PERF.fpsN++; PERF.fpsT += frameMs;
    if (PERF.fpsT >= 1000) { PERF.fps = PERF.fpsN * 1000 / PERF.fpsT; PERF.fpsN = 0; PERF.fpsT = 0; }
    if (now - PERF.shownT > 250) { PERF.shownT = now; showPerf(now); }
  }
  function showPerf(now) {
    let w = null;
    for (let i = 0; i < PERF.ring.length; i++) { const r = PERF.ring[i]; if (r.t >= 0 && now - r.t <= 5000 && (!w || r.ms > w.ms)) w = r; }
    $('perf').textContent = Math.round(PERF.fps) + ' fps' + (w ? ' · worst ' + Math.round(w.ms) + ' ms · ' + w.mode + (w.key ? ' · ' + w.key + ' ' + w.keyMs.toFixed(1) + ' ms' : '') : '') + (CR.size ? ' · crowd ' + CR.drawN + CR.autoMsg : '');   // round 17
  }
  function setPerf(on) { PERF.on = on; $('perf').hidden = !on; for (const r of PERF.ring) r.t = -1; PERF.fpsN = 0; PERF.fpsT = 0; sizeInfoDirty(); }
  // round 6: the size readout (Pause -> Perf): display mode, window, #app, screen, visual viewport, safe-area insets, pixel ratios
  function sizeInfo() {
    const px = (v) => Math.round(parseFloat(v) || 0), ps = getComputedStyle($('safeProbe')), vv = window.visualViewport;
    const standalone = (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true;
    return { mode: standalone ? 'standalone' : 'browser', inner: [innerWidth, innerHeight], app: [app.clientWidth, app.clientHeight], screen: [screen.width, screen.height],
      vv: vv ? [Math.round(vv.width), Math.round(vv.height)] : null, safe: { top: px(ps.paddingTop), right: px(ps.paddingRight), bottom: px(ps.paddingBottom), left: px(ps.paddingLeft) },
      dpr: window.devicePixelRatio || 1, gl: renderer.getPixelRatio(), size: [VW, VH], canvas: [glc.width, glc.height] };
  }
  // the bottom safe-area inset (CSS px), read from #safeProbe once per size change
  let sbKey = '', sbVal = 0;
  function safeBottom() { const k = VW + 'x' + VH; if (k !== sbKey) { sbKey = k; sbVal = parseFloat(getComputedStyle($('safeProbe')).paddingBottom) || 0; } return sbVal; }
  function sizeInfoDirty() {
    const el = $('sizeInfo'); if (!el) return;
    el.hidden = !save.settings.perf; if (el.hidden) return;
    const s = sizeInfo();
    el.textContent = 'display  ' + s.mode + '\nwindow   ' + s.inner.join(' × ') + '\n#app     ' + s.app.join(' × ') + '\nscreen   ' + s.screen.join(' × ') +
      '\nvisual   ' + (s.vv ? s.vv.join(' × ') : '—') + '\nsafe     top ' + s.safe.top + ' · right ' + s.safe.right + ' · bottom ' + s.safe.bottom + ' · left ' + s.safe.left +
      '\npixels   device ' + s.dpr + ' · renderer ' + s.gl + ' · canvas ' + s.canvas.join(' × ');
  }
  const cam = { pos: new V3(0, 30, -60), look: new V3(0, 0, 100), tPos: new V3(), tLook: new V3(), k: 4, vel: new V3(), lvel: new V3(),
    fov: 52, tFov: 52, fovV: 0 };   // vertical fov (deg), sprung like the position (round 5: no lens shift)

  function distToPin() { return Math.hypot(G.hole.pin.x - G.ball.x, G.hole.pin.z - G.ball.z); }
  // round 16.2: what this putt plays like (E.puttPlays: the rise or fall to the hole and the fringe on the line, in roll-card units),
  // worked out once per ball position; null off the green and fringe
  let playsMemo = null;
  function puttPlays() {
    const b = G.ball, h = G.hole; if (!h || !b) return null;
    const lie = h.surface(b.x, b.z); if (lie !== S.GREEN && lie !== S.FRINGE) return null;
    if (playsMemo && playsMemo.h === h && playsMemo.x === b.x && playsMemo.z === b.z) return playsMemo.r;
    const r = E.puttPlays(h, b.x, b.z, h.pin.x, h.pin.z);
    playsMemo = { h, x: b.x, z: b.z, r }; return r;
  }
  // round 25: the green read by eye, in words: "Flat", "Slight uphill", "Downhill", "Steep downhill", plus "· fringe" when the
  // line crosses more than read.offMin m off the green (fringe, collar, any grass that isn't green; a ball already on the fringe gets no
  // suffix, the card says Fringe). Short so it fits the lie card (and #lieDet ellipsises). Memoised per ball position like puttPlays
  let readMemo = null;
  function puttReadWords() {
    const b = G.ball, h = G.hole; if (!h || !b) return '';
    const lie = h.surface(b.x, b.z); if (lie !== S.GREEN && lie !== S.FRINGE) return '';
    if (readMemo && readMemo.h === h && readMemo.x === b.x && readMemo.z === b.z) return readMemo.w;
    const r = E.puttRead(h, b.x, b.z, h.pin.x, h.pin.z), R = FEEL.puttFeel.read, a = Math.abs(r.slope), dir = r.slope > 0 ? 'uphill' : 'downhill';
    let w = a < R.flat ? 'Flat' : a < R.slight ? 'Slight ' + dir : a < R.steep ? dir[0].toUpperCase() + dir.slice(1) : 'Steep ' + dir;
    if (lie === S.GREEN && r.off > R.offMin) w += ' · fringe';
    readMemo = { h, x: b.x, z: b.z, w }; return w;
  }
  // the rise to the hole for the cards: whole inches (metric: cm), with an arrow; '' when under half an inch
  function fmtRise(m) {
    const a = Math.abs(m); if (a < 0.0127) return '';
    const t = yd() ? Math.round(a / 0.0254) + ' in' : Math.round(a * 100) + ' cm';
    return (m > 0 ? '↑' : '↓') + t;
  }
  function lieMul(c, lie) {
    const kp = E.lieKeep(c, lie).ls;   // round 15: the wedge's grind and bounce
    if (lie === S.SAND && c.sand) return 0.88 * kp;
    return E.SP[lie].ls * (c.id === 'DR' && lie !== S.TEE ? 0.9 : 1) * kp;
  }
  function effCarry(c) { return c.fullCarry * lieMul(c, G.lie); }
  function isPutter() { return E.CLUBS[G.club].putter; }
  // round 6 putting: flat roll (m) for a pull p (share of swingLen, to the 1.12 cap); and the pull for a flat roll
  function puttRoll(p) { const q = clamp(p, 0, FEEL.putt.cap); return FEEL.putt.dMax * q * q; }
  function puttPull(d) { return Math.sqrt(Math.max(0, d) / FEEL.putt.dMax); }
  // whole feet (metric: 0.1 m) for putt distances in the round 6 cards, toast and label
  function fmtFt(m) { return yd() ? Math.round(m * 3.2808) + ' ft' : (m < 10 ? m.toFixed(1) : Math.round(m)) + ' m'; }
  // clubhead speed from launch ball speed (round 6 flight strip): smash factor by club class
  function smashFor(c) { const S2 = FEEL.stats.smash, id = c.id; return id === 'DR' ? S2.driver : /^\dW$/.test(id) ? S2.wood : /^\dH$/.test(id) ? S2.hybrid : /^\dI$/.test(id) ? S2.iron : S2.wedge; }   // PW GW SW LW: wedges

  function autoClub() {
    const dist = distToPin();
    if (G.lie === S.GREEN || (G.lie === S.FRINGE && dist < 16) || (G.lie !== S.SAND && G.lie !== S.ROUGH && dist < 5)) return PT;
    const n = E.CLUBS.length - 1;
    let longest = -1;   // round 14: empty slots are skipped
    for (let i = n - 1; i >= 0; i--) {
      if (E.CLUBS[i].empty) continue;
      if (i === 0 && G.lie !== S.TEE) { if (longest < 0) longest = i; continue; }
      longest = i;
      if (effCarry(E.CLUBS[i]) >= dist * 0.96) return i;
    }
    if (G.lie === S.TEE && !E.CLUBS[0].empty) return 0;
    for (let i = 1; i < n; i++) if (!E.CLUBS[i].empty) return i;
    return longest >= 0 ? longest : PT;
  }
  // round 20: the rule lives in the engine (E.autoAim): the putter and any club that reaches aim at the flag; out of reach, a lay-up
  // down the line of play, turned off a tree (round 13.1)
  function autoAim() {
    const b = G.ball, c = E.CLUBS[G.club];
    G.aim = E.autoAim(G.hole, b.x, b.y, b.z, c, G.lie, c.putter ? 0 : effCarry(c), FEEL.clearAim.maxDeg).aim;
  }

  /* =================== rounds =================== */
  function todayStr() { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  // round 8: the tour is E.TOUR (ten of the events, by their old ids, so old results still count). An event opens once the one before
  // it, or any later one in an old save, has been passed; Augusta is open from the start
  // round 11: every real course is one 18-hole event, open from the start, outside the unlock chain (as Augusta was)
  const TOUR = E.TOUR, realEv = (i) => E.isReal(E.EVENTS[i].course);
  const CHAIN = TOUR.filter((i) => !realEv(i));   // the six-hole events, unlocked one after another
  const evNo = (i) => TOUR.indexOf(i) + 1;   // 0: an event the tour no longer lists
  function eventUnlocked(i) {
    const k = CHAIN.indexOf(i); if (k <= 0 || realEv(i)) return true;
    for (const e in save.events) if (!realEv(+e) && +e >= CHAIN[k - 1] && save.events[e].passed) return true;
    return false;
  }
  function highestUnlocked() { let k = 0; for (const i of CHAIN) if (eventUnlocked(i)) k = i; return k; }
  function nextEvent(i) { return CHAIN.find((e) => e > i); }
  function totalStars() { let s = 0; for (const i of TOUR) s += (save.events[i] && save.events[i].stars) || 0; return s; }

  function defFor(kind, idx) {
    if (kind === 'tour') { const ev = E.EVENTS[idx]; return { kind, idx, seed: 'tour-' + idx, tier: ev.tier, course: ev.course }; }
    if (kind === 'daily') { const d = todayStr(), h = E.hashStr('daily' + d); return { kind, date: d, seed: 'daily-' + d, tier: 2.5 + (h % 60) / 10, course: h % 4 }; }
    const hu = highestUnlocked();
    const seed = 'quick-' + Date.now() + '-' + Math.floor(Math.random() * 1e6);
    return { kind: 'quick', seed, tier: Math.min(9, 1.6 + hu * 0.36), course: Math.floor(Math.random() * Math.min(4, Math.floor(hu / 6) + 1)) };
  }
  function roundTitle(def) {
    if (def.kind === 'tour') return (evNo(def.idx) ? 'Event ' + evNo(def.idx) + ' · ' : '') + E.EVENTS[def.idx].name;
    if (def.kind === 'daily') return 'Daily Round · ' + def.date + ' · ' + E.COURSES[def.course].name;
    if (def.kind === 'career') { const St = CAR.STOPS[def.stop]; return St.event + (def.playoff ? ' · Playoff' : St.rounds > 1 ? ' · Round ' + (def.r + 1) : ''); }
    if (def.kind === 'range') return 'Driving Range';   // career round: the driving range
    return 'Quick Play · ' + E.COURSES[def.course].name + (def.nine ? (def.nine === 'back' ? ' · Back 9' : ' · Front 9') : '');
  }

  // round 11: a real course's file loads the first time it's played (the service worker then keeps it for offline play).
  // build.py gives each file a versioned address in window.COURSE_FILES
  const courseLoads = {};
  function loadCourse(idx) {
    const C = E.COURSES[idx];
    if (E.realReady(idx) || !C.file) return Promise.resolve(E.realReady(idx));
    if (courseLoads[C.key]) return courseLoads[C.key];
    const url = (window.COURSE_FILES && window.COURSE_FILES[C.key]) || C.file;
    return (courseLoads[C.key] = new Promise((res) => {
      const sc = document.createElement('script'); sc.src = url; sc.async = true;
      sc.onload = () => res(E.realReady(idx));
      sc.onerror = () => { delete courseLoads[C.key]; sc.remove(); res(false); };
      document.head.appendChild(sc);
    }));
  }
  // round 18: a real course's scenery file (scenery/<key>.js), loaded with the course the first time it's played. Without it (offline,
  // or it failed) the course plays as before
  const sceneryLoads = {};
  // round 19: the 12 s give-up starts once the course's own file is in (`after`): both download together, and on a slow phone
  // connection the 2 MB course file used to run the scenery's clock out, so hole 1 was drawn without it (the old made-up hills)
  // and the holes after it with it
  function loadScenery(key, after) {
    if ((window.CourseScenery && window.CourseScenery[key]) || !window.SCENERY_FILES || !window.SCENERY_FILES[key]) return Promise.resolve(true);
    if (sceneryLoads[key]) return sceneryLoads[key];
    return (sceneryLoads[key] = new Promise((res) => {
      const sc = document.createElement('script'); sc.src = window.SCENERY_FILES[key]; sc.async = true; let done = false;
      const fin = (ok) => { if (done) return; done = true; if (!ok) sc.remove(); res(ok); };
      sc.onload = () => fin(true); sc.onerror = () => fin(false); (after || Promise.resolve()).then(() => setTimeout(() => fin(false), 12000));
      document.head.appendChild(sc);
    }));
  }
  function startRound(def, scores) {
    Snd.init();
    { const C = E.COURSES[def.course];
      if (C && C.real && window.SCENERY_FILES && window.SCENERY_FILES[C.key] && !(window.CourseScenery && window.CourseScenery[C.key]) && !sceneryLoads[C.key + ':done']) {
        if (G.loadingCourse) return;
        G.loadingCourse = true; const ld = $('loading'); ld.textContent = 'LOADING ' + C.name.toUpperCase() + '…'; ld.hidden = false;
        const courseP = C.file ? loadCourse(def.course) : Promise.resolve(true);
        Promise.all([loadScenery(C.key, courseP), courseP]).then(() => { sceneryLoads[C.key + ':done'] = true; G.loadingCourse = false; ld.hidden = true; startRound(def, scores); });
        return;
      } }
    if (E.isReal(def.course) && !E.realReady(def.course)) {
      const C = E.COURSES[def.course];
      if (!C.file) { alert(C.name + ' has not finished downloading. Open the game once while online, then try again.'); return; }   // round 8: Augusta's data file didn't arrive
      if (G.loadingCourse) return;
      G.loadingCourse = true; const ld = $('loading'); ld.textContent = 'LOADING ' + C.name.toUpperCase() + '…'; ld.hidden = false;
      loadCourse(def.course).then((ok) => {
        G.loadingCourse = false; ld.hidden = true;
        if (ok) startRound(def, scores); else alert(C.name + ' needs a connection the first time you play it. Try again once you are online.');
      });
      return;
    }
    G.def = def;
    G.flyPending = !(scores && scores.length) && save.settings.flyover !== false;   // round 18: the course flyover before a new round's first hole
    if (def.dev && def.only) G.flyPending = false;   // round 29: a Developer-mode jump to a hole goes straight to that hole (no course flyover)
    G.round = subsetRound(E.makeRound(def.seed, def.tier, def.course), def);   // career round: a nine, or a playoff's one hole
    G.scores = scores ? scores.slice() : [];
    G.bonus = scores && save.round && save.round.bonus ? save.round.bonus.slice() : [];
    G.noPayHole = scores && save.round && save.round.paidHole === scores.length ? scores.length : -1;
    G.marks = null;
    if (def.kind === 'career' && !def.playoff) {   // career round: the field plays these holes' pars; the long drive and closest-to-the-pin holes
      const ev = save.career.ev, pars = G.round.holes.map((h) => h.par);
      if (ev && ev.stop === def.stop && !ev.pars && CAR.STOPS[def.stop].level !== 'masters') ev.pars = pars;
      G.marks = CAR.marks(pars);
    }
    // round 14: a resumed round plays the clubs it started with; a new one takes a snapshot of the bag
    const eqSnap = scores && save.round && save.round.eq && save.round.eq.inv ? save.round.eq : B.snapshot(save.eq);
    save.round = { def, scores: G.scores.slice(), eq: eqSnap, bonus: G.bonus.slice() }; persist();
    applyBag(eqSnap);
    hideScreens();
    if (G.scores.length >= G.round.holes.length) { if (!G.hole) { G.hole = E.buildHole(G.round.holes[0]); buildWorld(G.hole); } finishRound(); return; }
    startHole(G.scores.length);
  }

  function startHole(i) {
    G.introTok = null; if (CUT.on) cutEnd('abort');   // career round: a new hole ends any cutscene (its done is then a no-op)
    G.holeIdx = i;
    const cfg = G.round.holes[i];
    G.hole = E.buildHole(cfg);
    buildWorld(G.hole);
    G.ball.place(G.hole, 0, 0.6);
    paintNear(0, 0.6);
    G.ball.path = [];
    G.strokes = 0; G.lie = S.TEE; G.map = false; G.lastPutt = null;
    resetClub(); G.pendingShot = null; G.after.length = 0; G.hold = false; G.camFrom = null; G.camGlide = null; G.bprev.ok = false; G.sinkS = null;
    addrReset();
    G.club = autoClub(); autoAim();
    lieDecal(null);
    G.previewDirty = true;
    tracer.begin(); tracer.end();
    G.mode = 'intro'; G.timer = 0; G.introP = null; introFade(0);
    const h = G.hole;
    cam.pos.set(h.pin.x, h.pin.y + 30, h.pin.z + 40); cam.look.set(h.pin.x, h.pin.y, h.pin.z); cam.vel.set(0, 0, 0); cam.lvel.set(0, 0, 0); G.camOrbit = null; G.backMove = null;
    showHUD(true);
    Snd.setWind(h.wind.speed); Snd.warm();
    G.fromFly = false;
    if (G.flyPending && i === 0 && flyStart(h)) G.flyPending = false;   // round 18: the banner waits for the flyover's end
    else { G.flyPending = false; if (!introCut(i)) showBanner('HOLE ' + holeNo(i), 'PAR ' + h.par + ' · ' + fmtD(h.len).toUpperCase(), '', 2600); }
    crowdHoleStart();   // round 17
    updateHUD(true);
  }

