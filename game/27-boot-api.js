  /* =================== boot =================== */
  // the brand face (Fraunces italic 900, axes pinned in the font request) is loaded before the first HUD or canvas draw that
  // uses it; if it cannot load (offline), the game starts after FEEL.fontWait s with the Georgia fallback
  // (G.brandFont: a Fraunces face actually loaded; fonts.check alone is also true when no Fraunces face was declared at all)
  const brandFont = document.fonts && document.fonts.load
    ? Promise.race([document.fonts.load('italic 900 24px Fraunces').then((f) => f.length > 0, () => false), new Promise((r) => setTimeout(() => r(false), FEEL.fontWait * 1000))])
    : Promise.resolve(false);
  function start() { brandFont.then((ok) => { G.brandFont = !!ok; startNow(); }); }
  function startNow() {
    $('loading').hidden = true;
    setPerf(!!save.settings.perf);
    for (let i = 0; i < E.CLUBS.length; i++) if (!clubModels[i]) clubModels[i] = buildClubModel(i);
    goMenu();
    setTimeout(() => Snd.crowdSynth(), 1500);   // round 17: the crowd's sounds, made in small jobs while the menu is up
    if (migrateNote) showNotice(migrateNote);   // round 14: once, after the move from upgrades to clubs
    requestAnimationFrame((t) => { last = t; frame(t); });
  }
  try {
    const hot = window.claude && window.claude.hot;
    if (hot && hot.snapshot) hot.snapshot(() => ({ v: 1 }));
    if (hot && hot.ready) hot.ready(() => start()); else start();
  } catch (e) { start(); }

  // debug hook for automated checks
  // round 15: a picture of one club, built the way its slot draws it, for checking the looks (debug only; test/clubsheet15.js).
  // spec { item, slot, shaft, flex, build }, view 'address' (from the golfer's eyes), 'face' or 'toe'; returns a PNG data URL
  let shotR = null;
  // round 16.3: ink = an outline in the menu's dark ink, px wide, drawn round the club (0 or none: the plain render)
  function clubShot(spec, view, size, ink) {
    size = size || 360;
    if (!shotR) { shotR = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, alpha: true }); shotR.setPixelRatio(1); }
    shotR.setSize(size, size, false);
    const i = B.SLOTS.indexOf(spec.slot), c = E.CLUBS[i], keep = { item: c.item, vis: c.vis };
    const h = B.HEAD[spec.item];
    const fx = B.clubFx(Object.assign({ uid: 'x', item: spec.item, slot: spec.slot, shaft: spec.shaft || h.shafts[0], flex: spec.flex || 'S' }, spec.build || {}), save.eq.ss);
    c.item = spec.item; c.vis = fx.vis;
    let m; try { m = buildClubModel(i); } finally { c.item = keep.item; c.vis = keep.vis; }
    const sc = new THREE.Scene(); sc.add(new THREE.HemisphereLight(0xeaf6ff, 0x7f8a76, 0.42));
    const dl = new THREE.DirectionalLight(0xfff1da, 0.5); sc.add(dl); sc.add(m.grp); m.grp.updateMatrixWorld(true);
    const head = view === 'grip' ? m.grp.children[2] : m.flex.tip.children[0], bb = new THREE.Box3().setFromObject(head), ctr = bb.getCenter(new V3()), ext = bb.getSize(new V3()).length();
    const th = m.sp.th * D2R, up = new V3(0, Math.sin(th), Math.cos(th)), heel = new V3(0, Math.cos(th), -Math.sin(th)), face = new V3(1, 0, 0);
    const dir = view === 'grip' ? new V3(0, 0, 1).addScaledVector(face, 0.4) : view === 'back' ? face.clone().negate().addScaledVector(up, 0.2).addScaledVector(heel, -0.45) : view === 'face' ? face.clone().multiplyScalar(1).addScaledVector(up, 0.25) : view === 'toe' ? heel.clone().negate().addScaledVector(face, 0.5).addScaledVector(up, 0.35)
      : up.clone().multiplyScalar(1).addScaledVector(heel, 0.55).addScaledVector(face, -0.35);
    dir.normalize();
    const camS = new THREE.PerspectiveCamera(30, 1, 0.01, 10);
    camS.position.copy(ctr).addScaledVector(dir, ext * (view === 'grip' ? 1.15 : m.sp.type === 'iron' ? 1.35 : 2.1)); camS.up.copy(view === 'grip' ? new V3(0, 1, 0) : view === 'face' || view === 'toe' || view === 'back' ? up : face); camS.lookAt(ctr);
    dl.position.copy(ctr).addScaledVector(dir, 1).addScaledVector(up, 1.2);
    shotR.setClearColor(0x000000, 0); shotR.render(sc, camS);
    let url;
    if (ink > 0) {
      const c2 = document.createElement('canvas'); c2.width = c2.height = size; const g = c2.getContext('2d'), src = shotR.domElement;
      for (let a = 0; a < 16; a++) { const t = a / 16 * 6.2832; g.drawImage(src, Math.cos(t) * ink, Math.sin(t) * ink); }
      g.globalCompositeOperation = 'source-in'; g.fillStyle = '#13221a'; g.fillRect(0, 0, size, size);
      g.globalCompositeOperation = 'source-over'; g.drawImage(src, 0, 0);
      url = c2.toDataURL('image/png');
    } else url = shotR.domElement.toDataURL('image/png');
    m.grp.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    return url;
  }
  // round 19: material names, for the perf rig's per-layer costs (names change nothing drawn)
  { const M = { matBall, matShadow, matRing, matFlag, matPole, matFerrule, matTrace, matBeam, matTerrain, matGreen, matBack, matPeak, matFar, matInst, matLeaf, matPine, matShrub, matPalm, matWood, matGrid, matCupWall, matCupBottom, matCupMask, matDivot, matWater, matBackTree, matStruct, matNet, matRoad, matEstate, matFarLand, matFarTree, matGoose, matCloud, matDivotV, matCrater, matMark, matScuff, matLie, matClub, matPatronFar, matPatronNear, matRope, skyMat }; for (const k in M) if (M[k] && !M[k].name) M[k].name = k; }
  window.__tempo = { CAR, startStop, careerRoundDone, renderTour, renderStop, renderCourses, renderTrophies, showLetter, showJacket, boardHTML, payBonus, finishHole, quickDef, careerDef, TR, holeNo,   // career round
    startRange, rangeSession: () => RNG, rangeDone, rangeSheet, rangeTargets: () => RNG.targets,   // career round: the driving range
    puttPlays, puttReadWords, ballBlur, updateHUD, clubShot, brandFont: () => G.brandFont, G, E, startRound, startHole, defFor, takeShot, save: () => save, cam, CV, stepClub, clubCommit, setupClub, PERF, setPerf, tick: testTick, renderer, FEEL, PV,
    state: () => ({ holeOut: G.sinkS ? { t: G.sinkS.t, x: G.sinkS.x, y: G.sinkS.y, z: G.sinkS.z, still: G.sinkS.still, hits: G.sinkS.hits.slice(), rattles: G.sinkS.rattles } : null, timeScale: 1, tau: CV.tau, Test: CV.Test, Traw: CV.Traw, alpha: CV.alpha, alphaT: CV.alphaT, bend: CV.bend, flagScale: world.flag ? world.flag.scale.x : null, pinMarker: G.pinMarker, ballScale: G.ballScale, mode: G.mode, phase: CV.phase, a: CV.a, b: CV.b, v: CV.v,
      rev: !!(G.swing && G.swing.rev), u: G.swing ? G.swing.u : null, tRev: G.swing ? G.swing.tRev : null, whoosh: Snd.whoosh(),
      touchDt: G.swing ? G.swing.touchDt : null, ipAlpha: G.ipAlpha, ballDrawn: { x: G.bd.x, y: G.bd.y, z: G.bd.z },
      phi: G.phi, beta: G.beta, ballVis: G.ballVis || 0, fanA: G.fanA || 0, flexG: CV.flexG, flexTau: CV.flexTau, addr: G.club != null ? addrFor(G.club) : null,
      camSpring: { omega: cam.k * FEEL.cam.kToOmega, vel: cam.vel.toArray(), lookVel: cam.lvel.toArray(), orbit: G.camOrbit ? G.camOrbit.t : null } }), Snd, greenTint, camera, ADDR, PALETTE, clubModels, snap: camHardSet, lieDecal, lieMesh, showToast, showBanner, showCard, CALLOUTS, callout, calloutLast: () => calloutLast, finishRound, world, nextShot, pathMap, ballMesh,
    addrFor, swingLen, hVis, visOff, paceDt, PACE, paceNote, flickBias, flickTan, ballScreen, sizeInfo, size: () => ({ VW, VH, DPR }),
    // round 6: the gesture decision, look mode, camera preset, putt curve, flight strip and label
    gesture: () => G.gesture, pressDecide, look: () => (G.look ? { phase: G.look.phase, t: G.look.t, px: G.look.px, pz: G.look.pz, zoom: G.look.zoom } : null), lookLast: () => G.lookLast || null,
    lookMarker: () => G.lookMarker || null, toggleLook, toggleMap, cycleCam, camPreset, addrHorizonY, addrBallK, chevronAt, puttRoll, puttPull, fmtFt,
    CULL, cullFrame,   // round 19
    CUT, CUTSC, CUT_PRO, CUT_YOU, CUT_CADDIE, cutFigure, cutCast, cutStep, cutEnd, cutTap, cutSkip, cutscene, introCut, scene, hudOn: () => hudOn,   // career round: cutscenes
    scn: () => SCN, fly: FLY, geese: GS, sceneryCourse, flyStart, flyEnd, geeseAlarm, themeFor, map2hole,   // round 18
    crowd: () => ({ size: CR.size, n: CR.n, drawn: CR.drawN, tier: save.settings.crowd, auto: CR.auto, near: CR.near ? CR.near.count : 0, nearR: matPatronFar.userData.uNear.value.z, placeMs: CR.ms, last: CR.last, hush: CROWD_U.uHush.value, ball: CR.ballW, tris: PAT.tris, fixed: CR.fixed.size, list: CR.list, bubbles: Bub.state(), ropes: CR.ropes }), CR, Bub, CROWD_U, CROWD_SIZE, crowdReact, crowdSizeFor, PAT, finishHole,
    updateHUD, stats: () => (G.shot ? G.shot.stats : null), distLabel: () => G.distLabel || null, beamT: () => G.beamT, beamOn: () => beam.mesh.visible, aimCoast: () => G.aimCoast, camYaw: () => G.camYaw, smashFor, ADDRESS: { addrTarget, lookTarget },
    // round 7: the pull -> power curve, the carry the card and ring show, the live ring (state and the points drawn), the putter's set-back
    hFast, pullPower, pullCarry, clubBack, Bag: B, applyBag, renderShop, renderBag, ballPic, setBallLook, matBall, showNotice, migrateNote: () => migrateNote, puttAimK, bagKey: () => bagKey, sinkRd: () => (G.sinkS ? G.sinkS.rd : null),
    // round 7: the putting ball's drawn scale (FEEL and now), the green tint in use, the long clubs' drawn plane steepening now (deg)
    puttBall: () => ({ k: FEEL.ballGreenK, now: G.ballScale }), tint: () => ({ tintA: greenTint.uTintA.value, tintH: greenTint.uTintH.value }), swingSteep: () => CV.stD || 0 };
  window.__tempo.ticks = TICK_API;   // round 22: target ticks
  window.__tempo.dev = { on: DEV, keys: { REAL_KEY, DEV_KEY, DEV_SAVE }, renderDev, DEV_MONEY };   // round 23
  window.__tempo.mark = { MK, list: markList, text: markText, pick: markPick, open: markOpen, close: markClose, pic: mkPic, KEY: MARK_KEY, bibName, nameFirst, nameLast, SHARP, WINB, matWinT, matWinP };   // round 24
})();
