  /* =================== shots =================== */
  // round 12: shot callouts. One pool of lines per outcome; add a line to a pool, or a pool with its rule in shotCalls /
  // endCalls (thresholds in FEEL.callout). A line is never shown twice in a row (across every pool). Later rounds (crowds)
  // can read the outcome kinds from G.shot.calls.
  const CALLOUTS = {
    pure: ['Flushed it', "You're an absolute stick piece", 'Pure', 'Slotted', 'Striped it', 'Piped', 'Nutted it', 'Laced it', 'Butter'],
    slice: ['Stay on the planet', 'Banana ball', 'Hello, parking lot', 'Out of the area code'],
    hook: ['Stay on the planet', 'You hooked it', 'Shut the face', 'Turned it over. A lot.'],
    fat: ['Chunked it', 'Laid the sod over it'],
    thin: ['Skulled it', 'Worm burner'],
    longDrive: ['Mashed', 'Sent it', "That's a cart ride"],
    yank: ['Yanked it', 'Snap hook', 'Duck hook'],   // round 15 (Taylor): only a snap hook, right to left way too far (FEEL.callout.yankDev)
    tree: ['Timber', "Tree'd it", 'Found the lumber', 'Knock on wood'],   // round 15: the ball hit a tree (said in flight)
    dribble: ['Dribbler', 'Barely moved it', 'Did that count?', 'Swing harder'],   // round 15: a full swing that barely went anywhere
    backwards: ['Wrong way', 'Went backwards', 'Reverse gear', 'Other way, champ'],   // round 15: finished behind where it started
    wild: ["That's a cart ride"],   // round 13.1 (Taylor): also for really errant shots (FEEL.callout.wildM / wildFrac, or out of bounds)
    stuck: ['Dotted', 'Stuck it', 'Kick-in range'],
    longPutt: ['Hammer hands', 'Easy, big dog', 'Bring a lunch'],
    shortPutt: ['Never up, never in', 'Hit it, Alice'],
    holed: ['Drained', 'Wet', 'Cash', 'Bottom of the cup'],
  };
  let calloutLast = '';
  function callout(kind) {
    const pool = CALLOUTS[kind];
    if (!pool || !pool.length) return '';
    const opts = pool.length > 1 ? pool.filter(l => l !== calloutLast) : pool;
    const line = opts[Math.floor(Math.random() * opts.length)];
    calloutLast = line;
    if (G.shot) (G.shot.calls || (G.shot.calls = [])).push(kind);
    return line.toUpperCase();
  }

  function gauss() { let u = 0; while (!u) u = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * Math.random()); }

  // pathF: finger drift / swingLen at the line (for PURE); without it (a direct call) it is recovered from rawDev
  // round 14: the putter's share of a stroke's aim error. puttDevMul from the catalog (1 = the old putter); on a poor stroke a high-MOI
  // head twists less and a low one more, and a torque-free head (L.A.B., Spider ZT) keeps its face square: its face share of the
  // error (80%) is cut to 0.65 (SPEC.md 7.3)
  function puttAimK(club, dev) {
    let k = club.puttDevMul != null ? club.puttDevMul : 1;
    const bad = clamp((Math.abs(dev) - 0.15) / 0.35, 0, 1);
    k *= 1 + bad * (club.moi === 'high' ? -0.06 : club.moi === 'low' ? 0.08 : 0);
    if (club.torqueFree) k *= 1 - bad * 0.8 * (club.fitted ? 0.35 : 0.15);   // round 15: L.A.B.'s face share cut is 0.65 fitted, 0.85 unfitted (SPEC.md 7.3)
    return k;
  }
  function takeShot(power, rawDev, tempoMul, pathF, over, shapeIn, loadK) {
    const shapeS = shapeIn || 0;   // round 22: the slant's draw (+) or fade (-)
    pBeg('takeShot');
    const club = E.CLUBS[G.club], b = G.ball;
    if (club.putter) tempoMul = 1;   // round 6: no tempo penalty on putts (the flick angle still pushes and pulls)
    let dev = rawDev;
    const tags = [];
    // round 13.1: full swings stop at 100% power; the overswing (the pull past full, or a direct call's power past 1) still exaggerates the swipe
    const ov = Math.min(FEEL.over.max, Math.max(0, (over != null ? over : Math.max(0, power - 1)) - FEEL.over.dead));
    if (!club.putter) power = Math.min(power, 1);
    if (ov > 0) { dev = dev * (1 + ov * FEEL.over.gain) + clamp(gauss(), -2, 2) * ov * FEEL.over.rnd; tags.push('OVERSWING'); }
    const thumbDev = dev;   // round 22 (F-017): the label comes from the thumb (swipe, overswing), never the lie's scatter
    if (tempoMul < 0.96) tags.push('SLOW TEMPO');
    const ld = E.SP[G.lie].ld * (club.sand && G.lie === S.SAND ? 0.5 : 1) * E.lieKeep(club, G.lie).ld;   // round 15: the sole's contact from this lie
    if (!club.putter && ld) dev += gauss() * ld;
    let perfect = false;
    const fAbs = pathF != null ? Math.abs(pathF) : (rawDev ? Math.abs(rawDev) * FEEL.path.span + FEEL.path.dead : 0);
    // round 12.2: a full swing's PURE also needs FEEL.callout.purePow (90%) of power; putts as before
    if (fAbs <= FEEL.path.pure && ov <= 0 && (club.putter || power / (loadK || 1) >= FEEL.callout.purePow) && tempoMul >= 0.96 && Math.abs(dev) < 0.12) { dev *= 0.3; perfect = true; }
    G.prevPos = { x: b.x, z: b.z, lie: G.lie };
    if (CV.ci !== G.club) setupClub(G.club);
    CV.shot = { x: b.x, y: b.y, z: b.z, yaw: G.aim, off: clubBack() };
    if (CV.phase !== 'follow') setFollow(power);
    const shotLie = G.lie, after = G.after; after.length = 0;
    save.shots = (save.shots || 0) + 1;
    G.strokes++;
    lieDecal(null);   // the lie decal goes as soon as the ball moves
    G.shot = { club: club.id, putt: !!club.putter, sx: b.x, sy: b.y, sz: b.z, aim: G.aim, lie: G.lie, power, dev, tempo: tempoMul, landed: false, carry: 0, calls: [] };
    // the swing's back and through angles for the flight strip (fire() leaves them; a direct call has none)
    const sw = G.swingStats; G.swingStats = null;
    G.shot.log = shotLogStart(club, power, rawDev, dev, tempoMul, ov, shotLie); G.logIn = null;
    if (club.putter) {
      // round 6: one curve, the same for every putt length; E.puttSpeed gives the speed for this green's stimp
      let target = puttRoll(power);
      // round 15: an off-centre (poorly swiped) stroke loses a little pace, less with a high-MOI head, a steadier shaft or grip
      // (the putter's speedNoiseMul; the House putter has none and keeps the old behaviour)
      if (club.speedNoiseMul != null) { const bad = clamp((Math.abs(dev) - 0.15) / 0.35, 0, 1); target *= 1 - bad * 0.07 * clamp(club.speedNoiseMul - 0.8, 0, 0.3) / 0.2 * (1 + (club.puttLaunch || 0) * 0.08); }
      // round 16.2: paced for the surfaces this line really crosses (a fringe putt no longer dies ~25% short of its roll card)
      const pAim = G.aim + dev * 1.7 * Math.PI / 180 * puttAimK(club, dev), sp = E.puttSpeedLine(G.hole, b.x, b.z, pAim, target);
      G.shot.stats = { putt: true, roll: target, through: sw ? sw.phi : null };
      G.lastPutt = target;
      if (G.shot.log) { const pl = puttPlays(); if (pl) { G.shot.log.plays = +pl.plays.toFixed(2); G.shot.log.rise = +pl.rise.toFixed(3); } G.shot.log.roll = +target.toFixed(2); }
      b.putt(G.hole, sp, pAim);
      pBeg('Snd.play'); Snd.impact('putt', shotLie, clamp(sp / FEEL.sound.putt.vFull, 0, 1)); pEnd('Snd.play');   // louder the harder it is struck
      G.shot.label = Math.abs(dev) > 0.3 ? (dev < 0 ? 'PUSHED' : 'PULLED') : '';
    } else {
      const sp = E.shotParams(club, power * E.tempoKeep(club, tempoMul), dev, G.lie, null, shapeS);   // round 22: + the slant's shape   // round 14: the club's mishitKeep softens a slow tempo
      b.launch(sp.speed, sp.launch, G.aim + sp.aimOff, sp.spin, sp.side);
      if (G.shot.log) G.shot.log.launch = { mps: +sp.speed.toFixed(2), deg: +sp.launch.toFixed(2), rpm: Math.round(sp.spin), side: Math.round(sp.side), startDeg: +(-sp.aimOff * 180 / Math.PI).toFixed(2) };   // + = starts right of the aim
      // round 6 flight strip: clubhead mph = launch ball speed / smash
      G.shot.stats = { putt: false, ball: sp.speed, speed: sp.speed * 2.23694 / smashFor(club), power: power * 100, over: ov > 0, back: sw ? sw.beta : null, through: sw ? sw.phi : null, slow: tempoMul < 0.96 };
      const pw = clamp(power, 0.1, 1.12);
      pBeg('Snd.play'); Snd.impact(flexClass(G.club), shotLie, clamp(sp.speed / 65, 0.2, 1), Math.min(pw, 1)); pEnd('Snd.play');
      // round 8: the debris and the divot come on the next two frames (from where the ball was)
      const x0 = b.x, y0 = b.y - E.BALL_R, z0 = b.z, aim = G.aim, pd = Math.min(pw, 1), dig = G.club >= 3 && (shotLie === S.FAIRWAY || shotLie === S.ROUGH || shotLie === S.TEE || shotLie === S.FRINGE);
      after.push(() => { pBeg('spawnDebris'); spawnDebris(shotLie, club, x0, y0, z0, Math.sin(aim), Math.cos(aim), pd); pEnd('spawnDebris'); });
      after.push(() => { pBeg('addDivot'); if (dig) addDivot(x0, z0, aim, pd, shotLie); pEnd('addDivot'); });
      let shape = '';
      // round 22: from the thumb only (F-017). A slant you swiped says DRAW / FADE; a gap between the backswing and the flick says
      // PULLED / PUSHED, or SLICE / HOOK when it is big; the lie's scatter never names the shot
      const ad = Math.abs(thumbDev), SL = FEEL.slant;
      // (review: on the long clubs a gap curves more than it starts off line, so it says PULL FADE / PUSH DRAW; on the wedges PULLED / PUSHED)
      const shaped = Math.abs(shapeS) >= SL.labelMin, lean = shapeS > 0 ? 'DRAW' : 'FADE';
      if (perfect) { shape = 'PURE'; if (shaped) tags.unshift(lean); }   // a pure strike you shaped: PURE · DRAW (keeps the pure applause and bonus)
      else if (ad > 0.42) shape = thumbDev > 0 ? 'SLICE' : 'HOOK';
      else if (shaped) shape = lean;
      else if (ad >= 0.12) shape = club.loft >= 30 ? (thumbDev > 0 ? 'PULLED' : 'PUSHED') : (thumbDev > 0 ? 'PULL FADE' : 'PUSH DRAW');
      else shape = 'STRAIGHT';
      G.shot.shapeS = shapeS;
      G.shot.label = [shape].concat(tags).join(' · ');
      G.shot.shape = shape;
      G.shot.reach = effCarry(club);   // round 12: the club's full carry from this lie, for the chunked / skulled rule
      // round 12: the contact callout (pure, slice, hook, then a heavy slow-tempo strike)
      const CO = FEEL.callout, clean = shape === 'PURE' && power / (loadK || 1) >= CO.purePow && fAbs <= CO.purePath;   // round 12.2: pure lines only on a clean full swing
      const kind = clean ? 'pure' : shape === 'HOOK' && -thumbDev >= CO.yankDev ? 'yank' : shape === 'SLICE' ? 'slice' : shape === 'HOOK' ? 'hook' : '';
      if (kind) { const line = callout(kind); G.shot.callLine = line; G.shot.callLabel = (line === shape ? [line] : [line, shape]).concat(tags).join(' · '); }
    }
    G.flash = null;
    G.flashAt = null;
    // the ball moves on the contact frame by exactly the time since contact (one step now, the rest interpolated); the flight
    // update adds this frame's sdt, so it is taken back off here. A direct call (no club contact this frame) steps once
    const since = CV.hitSince; CV.hitSince = null; G.cupEntry = false; G.sinkS = null;
    G.mode = 'flight'; G.acc = since != null && G.sdt != null ? E.DT + since - G.sdt : E.DT; G.map = false;
    G.trEnd = null; G.trAim = null;
    G.ip.x = b.x; G.ip.y = b.y; G.ip.z = b.z;          // interpolation starts from the ball at rest
    tracer.begin(); tracer.end();
    G.camFrom = { pos: cam.tPos.clone(), look: cam.tLook.clone(), fov: cam.tFov, t: 0 }; G.backMove = null; G.camOrbit = null;   // round 20: a swing during the move back ends it
    crowdContact();   // round 17
    // the cards stay as they were in the swing until their turn (G.hold), then the popup after one frame's rest
    G.hold = true;
    after.push(() => { G.hold = false; pBeg('toast/HUD'); fillStats(); updateHUD(true); pEnd('toast/HUD'); }, null,
      () => { pBeg('toast/HUD'); showToast(G.shot.callLabel || G.shot.label, '', G.shot.callLabel ? 1700 : 1400, G.shot.putt ? '' : 'low', G.shot.shape === 'PURE' ? 'pure' : ''); pEnd('toast/HUD'); });
    pEnd('takeShot');
  }

  // round 8: what follows contact, one job a frame from the next frame on; all of it at once if the shot is over first
  function stepAfter() { if (G.after.length) { const f = G.after.shift(); if (f) f(); } }
  function flushAfter() { while (G.after.length) stepAfter(); }

  function handleEvents() {
    const q = G.evq;
    for (let i = 0; i < q.length; i++) {
      const e = q[i];
      crowdEvent(e);   // round 17
      if (e.type === 'bounce') {
        const L = FEEL.land, b = G.ball, amt = clamp(e.impact / L.full, 0, 1);
        if (e.impact > 1.6) Snd.land(e.surf, amt);
        if (e.impact > L.puffMin && e.surf !== S.SAND && e.surf !== S.WATER) spawnPuff(e.surf, b.x, b.z, b.vx, b.vz, amt);
        if (e.surf === S.GREEN && e.impact > L.markMin && !G.shot.marked) { G.shot.marked = true; addBallMark(b.x, b.z, b.vx, b.vz, amt); }
        // round 16.2: a hard landing on the fairway or tee leaves a faint scuff (a lighter mark than a green's pitch mark)
        if ((e.surf === S.FAIRWAY || e.surf === S.TEE) && e.impact > L.scuffMin && !G.shot.marked) { G.shot.marked = true; addBallMark(b.x, b.z, b.vx, b.vz, amt * 0.5, true); }
        // round 16.2: sand: spray, cloud and crater; the ball will sit down in it (sandLie), deeper the harder it came in
        if (e.surf === S.SAND) { const a = clamp(e.impact / FEEL.sandLie.full, 0, 1); if (!G.shot.sandHit) { spawnSand(b.x, b.z, b.vx, b.vz, a); addCrater(b.x, b.z, b.vx, b.vz, a); } G.shot.sandHit = Math.max(G.shot.sandHit || 0, e.impact); }
      }
      else if (e.type === 'land') { G.shot.landed = true; G.shot.carry = G.ball.carry; G.shot.landSurf = e.surf; geeseAlarm(G.ball.x, G.ball.z, 26); }
      else if (e.type === 'tree') {   // one sound per hit, at most one per treeGap s
        const SD = FEEL.sound;
        if (!G.shot.tree && !G.shot.putt) showToast(callout('tree'), '', 1500, 'low');   // round 15: the result wins over the swing line
        G.shot.tree = true;
        if (G.treeSndT == null || G.time - G.treeSndT >= SD.treeGap) { G.treeSndT = G.time; Snd.play(e.hard ? 'trunk' : 'canopy', clamp((e.vin || SD.treeVRef) / SD.treeVRef, 0, 1)); G.treeSnds = (G.treeSnds || 0) + 1; }
      }
      else if (e.type === 'lip') { Snd.play('lip'); if (e.sev > 0.35) showToast('LIP OUT', '', 1200); }
      else if (e.type === 'hang') G.shot.hang = { drop: e.drop, T: e.T };   // round 20: it stopped hanging over the lip (engine LIP)
      else if (e.type === 'water') Snd.play('water');
      else if (e.type === 'holed') { G.sinkT0 = G.time; if (!G.sinkS) startSink(); }   // a dunk from the air; cup and rattle sounds come from the drop itself
    }
    q.length = 0;
  }

  function shotEnded() {
    const b = G.ball, h = G.hole, shot = G.shot;
    flushAfter();
    G.trEnd = G.time;
    shotLogEnd(shot, b, h);
    if (isRange()) { rangeShotEnded(); return; }   // career round: the driving range (no score, the ball goes back to the tee)
    if (b.state === 'holed') { holeOut(); return; }
    if (b.state === 'water') {
      G.strokes++;
      const d = E.findDrop(h, b);
      G.pending = { x: d.x, z: d.z };
      lieDecal(null);
      showToast('WATER', d.kind === 'replay' ? 'Penalty stroke · replay from the last spot' : 'Penalty stroke · drop at the hazard', 1700);   // Beta 1 gate: no drop no nearer the hole: stroke and distance
      crowdShotEnd(S.WATER); Bub.shotEnd(S.WATER);   // round 17
      G.mode = 'settle'; G.timer = 1.6; return;
    }
    const lie = h.surface(b.x, b.z);
    if (lie === S.OB) {
      G.strokes++;
      G.pending = { x: shot.sx, z: shot.sz };
      lieDecal(null);
      // round 13.1: a full shot out of bounds gets the cart-ride line, with the rule under it
      if (!shot.putt && shot.calls.indexOf('yank') < 0) showToast(callout('wild'), 'Out of bounds · penalty stroke · replay from the last spot', 2000);
      else showToast('OUT OF BOUNDS', 'Penalty stroke · replay from the last spot', 1800);
      crowdShotEnd(lie); Bub.shotEnd(lie);   // round 17 (round 30: no falling tones; the gallery groans)
      G.mode = 'settle'; G.timer = 1.7; return;
    }
    G.pending = null;
    // round 19: a ball that stopped inside a building (the engine has no walls) gets a free drop just outside it, no nearer the hole
    { const rs = E.reliefSpot && E.reliefSpot(h, b.x, b.z);
      if (rs) { G.pending = { x: rs.x, z: rs.z }; lieDecal(null); showToast('FREE DROP', 'Clear of the building · no penalty', 1700); crowdShotEnd(lie); Bub.shotEnd(lie); G.mode = 'settle'; G.timer = 1.4; return; } }
    lieDecal(b.x, b.z);
    const total = Math.hypot(b.x - shot.sx, b.z - shot.sz);
    careerShotBonus(shot, b, h, lie, total);   // career round
    if (shot.putt) {
      // round 6: how far long or short it finished, along the line from where it started to the cup
      const ux = h.pin.x - shot.sx, uz = h.pin.z - shot.sz, D = Math.hypot(ux, uz) || 1, diff = ((b.x - shot.sx) * ux + (b.z - shot.sz) * uz) / D - D;
      shot.miss = diff;
      const C = FEEL.callout, miss = fmtFt(Math.abs(diff)) + (diff >= 0 ? ' long' : ' short');
      // round 12: way past the hole, or well short of it
      const kind = diff >= C.longM && diff >= C.longFrac * D ? 'longPutt' : -diff >= C.shortM && -diff >= C.shortFrac * D ? 'shortPutt' : '';
      if (kind) showToast(callout(kind), miss + (G.ball.lipped ? ' · LIPPED' : ''), 1800);
      else showToast(G.ball.hung ? 'ON THE LIP' : miss, G.ball.hung ? 'So close · tap in next' : G.ball.lipped ? 'LIPPED' : '', 1500);   // round 20: hung on the lip and stayed out
    } else {
      const carry = shot.carry || total, C = FEEL.callout, club = E.CLUBS.find(c => c.id === shot.club);
      // round 12: what the shot came to (the contact callout already had its say)
      const dPin = Math.hypot(b.x - h.pin.x, b.z - h.pin.z), dFrom = Math.hypot(shot.sx - h.pin.x, shot.sz - h.pin.z);
      const kind = resultShot(shot, b, h, total) || (shot.tree ? '' : shot.club === 'DR' && shot.lie === S.TEE && club && total >= C.driveK * club.fullCarry ? 'longDrive'
        : lie === S.GREEN && shot.lie !== S.GREEN && dFrom >= C.stuckFrom && dPin <= clamp(C.stuckK * dFrom, C.stuckMin, C.stuckMax) ? 'stuck'
        : wildShot(shot, b, lie, total) || badShot(shot, b, h, lie, total));
      const shapeTxt = shot.label.split(' · ')[0], det = 'Carry ' + fmtD(carry) + ' · Total ' + fmtD(total) + ' · ' + E.SURF_NAMES[lie];
      if (kind) showToast(callout(kind), shapeTxt + ' · ' + det, 2400);
      else showToast(shapeTxt, det, 2200);
      if (shot.club === 'DR' && G.strokes === 1 && (lie === S.FAIRWAY) && total * E.M2YD > save.stats.longest) { save.stats.longest = Math.round(total * E.M2YD); }
    }
    crowdShotEnd(lie); Bub.shotEnd(lie);   // round 17
    G.mode = 'settle'; G.timer = shot.putt ? FEEL.flow.settlePutt : FEEL.flow.settle;
  }

  // round 15: what happened beats how it was swung: a ball that finished behind where it started, or a full swing that barely moved it
  function resultShot(shot, b, h, total) {
    if (shot.putt || shot.aim == null) return '';
    const C = FEEL.callout, along = (b.x - shot.sx) * Math.sin(shot.aim) + (b.z - shot.sz) * Math.cos(shot.aim);
    if (along <= -C.backM) return 'backwards';
    if (shot.tree) return '';
    const D = Math.hypot(h.pin.x - shot.sx, h.pin.z - shot.sz), intent = Math.min(D, shot.reach || D);
    return total < C.dribbleFrac * intent && intent - total >= C.dribbleMin && total < C.dribbleMax ? 'dribble' : '';
  }
  /* ---------- round 15: the shot log ----------
     Every swing is kept on the device (localStorage 'gstick-shotlog-v1', the newest LOG_MAX), and Settings > Send shot log shares
     everything since the last send as one JSON file (iOS share sheet, or a download), then clears what it sent. No network calls;
     nothing about the player but the swings. Format: HANDOFF.md, "Shot log". */
  const LOG_KEY = 'gstick-shotlog-v1', LOG_MAX = 600;
  function thinRaw(r) { if (r.length <= 40) return r; const out = [], k = (r.length - 1) / 39; for (let i = 0; i < 40; i++) out.push(r[Math.round(i * k)]); return out; }
  function shotLogStart(club, power, rawDev, dev, tempoMul, ov, lie) {
    const h = G.hole, b = G.ball, d = G.def || {}, pin = Math.hypot(h.pin.x - b.x, h.pin.z - b.z);
    const toPin = Math.atan2(h.pin.x - b.x, h.pin.z - b.z), aimDeg = ((toPin - G.aim) * 180 / Math.PI + 540) % 360 - 180;   // + = aimed right of the pin
    return Object.assign({ at: Math.round(Date.now() / 1000), kind: d.kind || null, ev: d.idx != null ? d.idx : null, course: (E.COURSES[d.course] || {}).key || d.course, hole: holeNo(G.holeIdx), par: h.par, stroke: G.strokes,
      club: club.id, item: club.item || null, lie: E.SURF_NAMES[lie], pinM: +pin.toFixed(2), aimDeg: +aimDeg.toFixed(2), ss: save.eq.ss, devMode: DEV || undefined,
      power: +power.toFixed(3), over: +ov.toFixed(3), devIn: +rawDev.toFixed(4), dev: +dev.toFixed(4), tempo: +tempoMul.toFixed(3), cam: save.settings.cam }, G.logIn || {});
  }
  function shotLogEnd(shot, b, h) {
    const L = shot && shot.log; if (!L || L.done) return;
    L.done = true;
    const fx = b.state === 'ob' && b.obFx != null ? b.obFx : b.x, fz = b.state === 'ob' && b.obFz != null ? b.obFz : b.z;   // round 29: an out-of-bounds roll ended early logs where it would have stopped
    const dx = fx - shot.sx, dz = fz - shot.sz, ax = Math.sin(shot.aim), az = Math.cos(shot.aim);
    Object.assign(L, { label: shot.label || '', calls: (shot.calls || []).slice(), carryM: +(shot.carry || 0).toFixed(2), totalM: +Math.hypot(dx, dz).toFixed(2),
      alongM: +(dx * ax + dz * az).toFixed(2), offlineM: +(dz * ax - dx * az).toFixed(2),   /* + = right of the aim line */ end: b.state === 'holed' ? 'holed' : b.state === 'water' ? 'water' : E.SURF_NAMES[h.surface(b.x, b.z)],
      pinAfterM: +Math.hypot(h.pin.x - b.x, h.pin.z - b.z).toFixed(2), tree: !!shot.tree });
    delete L.done;
    try {
      const all = JSON.parse(localStorage.getItem(LOG_KEY) || '[]'); all.push(L);
      while (all.length > LOG_MAX) all.shift();
      localStorage.setItem(LOG_KEY, JSON.stringify(all));
    } catch (e) { /* storage full: the log is best effort */ }
    shot.log = null;
    updateLogCount();
  }
  function logCount() { try { return JSON.parse(localStorage.getItem(LOG_KEY) || '[]').length; } catch (e) { return 0; } }
  function updateLogCount() { const el = $('tLogV'); if (el) el.textContent = logCount(); }
  async function sendShotLog() {
    let all; try { all = JSON.parse(localStorage.getItem(LOG_KEY) || '[]'); } catch (e) { all = []; }
    if (!all.length) { showToast('NO SHOTS YET', 'Play a few holes, then send the log', 1600); return; }
    const n = all.length, now = new Date(), pad = (v) => String(v).padStart(2, '0');
    const name = 'gstick-shotlog-' + now.getFullYear() + pad(now.getMonth() + 1) + pad(now.getDate()) + '-' + pad(now.getHours()) + pad(now.getMinutes()) + '.json';
    const body = JSON.stringify({ v: 1, game: 'G$tick Golf', build: ($('verLabel') || {}).textContent || '', exported: now.toISOString(), screen: { w: VW, h: VH, dpr: DPR }, shots: all });
    const done = () => { try { const left = JSON.parse(localStorage.getItem(LOG_KEY) || '[]').slice(n); localStorage.setItem(LOG_KEY, JSON.stringify(left)); } catch (e) { /* ignore */ } updateLogCount(); };
    try {
      const file = typeof File !== 'undefined' ? new File([body], name, { type: 'application/json' }) : null;
      if (file && navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: 'G$tick Golf shot log' }); done(); return; }
    } catch (e) { if (e && e.name === 'AbortError') return; }   // the share sheet was closed: keep the log
    const url = URL.createObjectURL(new Blob([body], { type: 'application/json' })), a = document.createElement('a');
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
    done();
  }
  // round 13.1: way off where it was aimed: at least wildM m and wildFrac of the shot's length off the aim line, finishing off the
  // fairway and green (never after a tree hit, which has its own bounce)
  function wildShot(shot, b, lie, total) {
    if (shot.putt || shot.tree || (shot.calls && shot.calls.indexOf('yank') >= 0) || shot.aim == null || lie === S.FAIRWAY || lie === S.GREEN || lie === S.FRINGE) return '';
    const C = FEEL.callout, off = Math.abs((b.x - shot.sx) * Math.cos(shot.aim) - (b.z - shot.sz) * Math.sin(shot.aim));
    return off >= C.wildM && off >= C.wildFrac * total ? 'wild' : '';
  }
  // round 12: a full swing that came up well short of where it was going ('fat'), or ran well past the pin and off the green ('thin')
  function badShot(shot, b, h, lie, total) {
    if (shot.putt || shot.tree || !shot.reach) return '';
    const C = FEEL.callout, ux = h.pin.x - shot.sx, uz = h.pin.z - shot.sz, D = Math.hypot(ux, uz) || 1;
    const along = ((b.x - shot.sx) * ux + (b.z - shot.sz) * uz) / D, intent = Math.min(D, shot.reach);
    if (total < C.fatFrac * intent && intent - total >= C.fatMin) return 'fat';
    const past = along - D;
    if (lie !== S.GREEN && past >= C.thinMin && past >= C.thinFrac * D) return 'thin';
    return '';
  }

  // round 6: a new address starts with the camera's yaw on the aim, nothing pressed, no coast, no beam and no look mode
  function addrReset() {
    G.camYaw = null; G.camYawV = 0; G.camLock = false; G.camKey = ''; G.press = null; G.aimDrag = null; G.aimCoast = null; G.beamT = 99;
    G.look = null; G.vptr = null; G.pinch = null; G.view = { px: 0, pz: 0, zoom: 1 };
  }
  function nextShot() {
    const h = G.hole, rng = isRange();   // career round: on the driving range every ball is teed up again, with the club and aim you had
    if (rng) { G.pending = { x: 0, z: 0.6 }; G.strokes = 0; G.sinkS = null; }
    const moved = !rng && !!G.pending;   // Beta 1 gate: a drop, a replay or a free drop puts the ball somewhere new
    if (G.pending) { G.ball.place(h, G.pending.x, G.pending.z); G.pending = null; }
    else G.ball.state = 'rest';
    G.lie = h.surface(G.ball.x, G.ball.z);
    if (G.lie === S.WATER || G.lie === S.OB) G.lie = S.ROUGH;
    if (G.strokes >= h.par + 5) { pickUp(); return; }
    if (rng) G.aim = G.shot && G.shot.aim != null ? G.shot.aim : 0; else { G.club = autoClub(); autoAim(); }
    resetClub(); G.bprev.ok = false;
    addrReset();
    {
      const b = G.ball, hx = b.x - cam.pos.x, hz = b.z - cam.pos.z, hl = Math.hypot(hx, hz);
      const cosA = hl > 1e-3 ? (hx * Math.sin(G.aim) + hz * Math.cos(G.aim)) / hl : 1;
      G.camOrbit = cosA < Math.cos(FEEL.cam.orbitDeg * D2R) ? { t: 0, a0: Math.atan2(cam.pos.x - b.x, cam.pos.z - b.z), r0: hl, y0: cam.pos.y - b.y } : null;
      // round 20: one timed, eased move to the address (it was the spring: ~1.15 s), drawn exactly, starting at the camera's own speed
      G.backMove = { t: 0, T: FEEL.cam.backT, pos: null };   // where it starts is taken on its first frame (addressCam), after this frame's own step
      if (G.camOrbit) { const tx = Math.atan2(-Math.sin(G.aim), -Math.cos(G.aim)); let da = tx - G.camOrbit.a0; da = Math.atan2(Math.sin(da), Math.cos(da)); G.backMove.T += FEEL.cam.backOrbitT * Math.abs(da) / Math.PI; G.camOrbit.T = G.backMove.T; }
    }
    // the lie decal normally went down at settle; after a penalty drop the ball has only just arrived
    if (!lieMesh.visible || Math.hypot(lieMesh.position.x - G.ball.x, lieMesh.position.z - G.ball.z) > 0.05) lieDecal(G.ball.x, G.ball.z);
    G.previewDirty = true;
    // round 5: the last shot's toast went as the camera moved to the new address. Round 20: with the shorter wait it stays up until it
    // has shown toastMin s (it sits above the horizon at address), or the next touch
    { const left = FEEL.flow.toastMin * 1000 - (performance.now() - toastAt); if ($('toast').classList.contains('show') && left > 0) { hideTransients('toast'); clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').classList.remove('show'), left); } else hideTransients(); }
    G.mode = 'aim'; G.trAim = G.time; paintNear(G.ball.x, G.ball.z);
    // driving range: straight back to the tee, no long camera ride. Beta 1 gate (FAILS item 2): so too after a penalty or free drop.
    // The camera rode from where it watched the ball go in (out over the water) to the drop, so mid-move the view was all water with
    // no ball; now it cuts to the new address, as a broadcast cuts to the drop
    if (rng || moved) { G.camOrbit = null; G.backMove = null; addressCam(); camHardSet(); }
    updateHUD(true);
  }

  const NAMES = { '-4': 'CONDOR', '-3': 'ALBATROSS', '-2': 'EAGLE', '-1': 'BIRDIE', '0': 'PAR', '1': 'BOGEY', '2': 'DOUBLE BOGEY', '3': 'TRIPLE BOGEY' };
  function holeOut() { finishHole(G.strokes, false); }
  function pickUp() { finishHole(G.hole.par + 5, true); }
  function finishHole(score, picked) {
    const h = G.hole, rel = score - h.par;
    G.scores.push(score);
    // career round: money is dollars and only tour rounds pay, for the shot (birdie $10, eagle $40, albatross $100, ace $250,
    // a chip-in $15, a putt from 30 ft $10); Quick Play pays nothing
    const BN = CAR.BONUS, pay = [];
    let word, kind = '';   // round 30: no sound picked here any more (no musical sting on the course)
    if (picked) { word = 'PICKED UP'; kind = 'over'; }
    else if (score === 1) { word = 'HOLE IN ONE'; pay.push(['Hole in one', BN.hio]); kind = 'under'; save.stats.hio++; }
    else {
      word = NAMES[rel] || ('+' + rel);
      if (rel <= -2) { pay.push(rel <= -3 ? ['Albatross', BN.albatross] : ['Eagles', BN.eagle]); kind = 'under'; save.stats.eagles++; }
      else if (rel === -1) { pay.push(['Birdies', BN.birdie]); kind = 'under'; save.stats.birdies++; }
      else if (rel === 1) kind = 'over';
      else if (rel > 1) kind = 'over';
    }
    const sh = G.shot;
    if (!picked && sh && score > 1) {
      if (!sh.putt) pay.push(['Chip-ins', BN.chipin]);
      else if (Math.hypot(sh.sx - h.pin.x, sh.sz - h.pin.z) * 3.2808 >= CAR.LONG_PUTT_FT) pay.push(['Long putts', BN.longPutt]);
    }
    let got = 0; for (const p of pay) got += payBonus(p[0], p[1]);
    save.round = { def: G.def, scores: G.scores.slice(), eq: save.round && save.round.eq, bonus: (G.bonus || []).slice() };
    persist();
    // round 30 (F-046, "I don't like the arcadey sound when the ball goes into the hole"): no musical sting on the course any more.
    // The cup's own rattle and the gallery say it. With no gallery round the green, the playing partners give a light clap, as they
    // would in real golf, only for something worth it: a putt holed from FEEL.sound.crowd.clapFt ft or more, a hole-out from off the
    // green, or a birdie or better; never a tap-in for par (Dec 28: Taylor left it to the studio)
    if (!picked && !(CR && CR.drawN)) {
      const shc = G.shot, ft = shc && shc.putt ? Math.hypot(shc.sx - h.pin.x, shc.sz - h.pin.z) * 3.2808 : 0, long = !!shc && (!shc.putt || ft >= FEEL.sound.crowd.clapFt);
      if (long || rel <= -1) setTimeout(() => Snd.partners(score === 1 || rel <= -2 ? 1.3 : rel < 0 && long ? 1.1 : rel < 0 ? 0.9 : 0.8), 450);
    }
    // round 12: a hole-out from off the green, or a putt from holedFrom m or more, gets a line before the money
    const holedLine = !picked && sh && (!sh.putt || Math.hypot(sh.sx - h.pin.x, sh.sz - h.pin.z) >= FEEL.callout.holedFrom) ? callout('holed') : '';
    const sub = got ? '+' + money(got) : (picked ? 'Max score is par + 5' : '');
    showBanner(word, holedLine ? holedLine + (sub ? ' · ' + sub : '') : sub, kind, 2600);
    crowdHoled(score, rel, picked); if (!picked) Bub.holed(score, rel);   // round 17
    G.mode = 'holed'; G.timer = FEEL.flow.holed; G.orbit = 0;
    updateHUD(true);
  }

