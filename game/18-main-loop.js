  /* =================== main loop =================== */
  let last = performance.now();
  // round 16: steady frame pacing. A frame's timestamp can come a little early or late (touch handling, a busy main thread),
  // and drawing each frame with its raw time makes the club step unevenly. The game clock runs on a grid of the screen's refresh
  // period P (the median of the first frame times, then locked to the timestamps): each frame advances it by a whole number of
  // periods, and a tenth of what's left over pulls it back in phase, so the clock never drifts from real time
  const PACE = { n: 0, buf: new Float32Array(24), P: 0, ts: 0, V: 0, slowT: 0, told: false };
  function paceDt(raw) {
    const Q = PACE; Q.ts += raw;
    if (!Q.P) {
      Q.buf[Q.n++] = raw; Q.V = Q.ts;
      if (Q.n >= 16) { const v = Array.from(Q.buf.subarray(0, Q.n)).filter((x) => x > 5 && x < 60).sort((x, y) => x - y); if (v.length >= 10) Q.P = v[v.length >> 1]; else Q.n = 0; }
      return raw;
    }
    if (raw > 4 * Q.P || raw <= 0) { Q.V = Q.ts; if (raw > 0.25 * Q.P && raw < 60) Q.P = 0, Q.n = 0; return raw; }   // a long stall or a new refresh rate: start over
    const V0 = Q.V, n = Math.max(1, Math.round((Q.ts - Q.V) / Q.P)); Q.V += n * Q.P;
    const e = Q.ts - Q.V; Q.V += 0.1 * e; Q.P += 0.002 * e;
    if (Math.abs(Q.ts - Q.V) > 2 * Q.P) { Q.V = Q.ts; Q.P = 0; Q.n = 0; return raw; }
    return Q.V - V0;
  }
  // round 16: at 30 frames a second (Low Power Mode on an iPhone) say once a session why the swing looks choppier
  function paceNote(dt) {
    const Q = PACE; if (Q.told) return;
    Q.slowT = Q.P > 25 && G.mode === 'aim' && !G.paused && !menuCovers() ? Q.slowT + dt : 0;
    if (Q.slowT > 2.5) { Q.told = true; showToast('30 FPS', 'Low Power Mode caps the game at 30 frames a second. Turning it off makes the swing smoother', 3600); }
  }
  function frame(now) {
    requestAnimationFrame(frame);
    if (G.manual) { last = now; return; }
    const raw = now - last;
    const dt = Math.max(0, Math.min(0.05, paceDt(raw) / 1000)); last = now;   // round 24: never a negative step (a clock reset from a tap handler ran time backwards)
    runFrame(dt, true);
    if (DEV) markVis();   // round 24
    sharpStep(raw);
    paceNote(dt);
    perfFrame(raw, now);
  }
  function runFrame(dt, draw) {
    try { update(dt); } catch (e) { console.error(e); }
    if (draw && G.mode === 'menu' && menuLive() && (G.menuDrawN = (G.menuDrawN || 0) + 1) % 2) draw = false;   // round 36: the live window draws every other frame (half the battery; the drift is slow)
    if (draw && !menuCovers()) { sky.position.copy(camera.position); pBeg('render'); cullFrame(); renderer.render(scene, camera); pEnd('render'); }
    pBeg('drawFX'); drawFX(dt); pEnd('drawFX');
  }
  // headless tests drive frames by hand with a fixed dt
  function testTick(dt, draw) { const t0 = performance.now(); runFrame(dt, draw); perfFrame(performance.now() - t0, performance.now()); }

  function update(dt) {
    G.time += dt; G.lastDt = dt;
    shaderTime.value += dt;
    const h = G.hole;
    if (!h) return;
    if (G.paused) { if (!MK.on) updateCamera(dt); return; }   // round 24: Mark it holds the view exactly where it was
    swayAmt.value = 0.35 + h.wind.speed * 0.12;
    updateClouds(dt);
    stepGeese(dt);   // round 18
    const sdt = dt; G.sdt = sdt;   // round 8: no slow motion, the shot always runs in real time
    stepAfter();
    // the club steps before the mode logic so a contact this frame starts the ball flying this frame
    updateClub(sdt); stepPower9(sdt);
    // ambient birds

    cam.tFov = ADDR.fov0;   // the address and intro cameras set their own fov below
    if (G.mode !== 'intro' && fadeEl && fadeEl._a !== '0') introFade(0);   // round 20: the intro's dip never stays
    switch (G.mode) {
      case 'menu': {
        G.menuAng += dt * 0.045;
        if (menuLiveView()) {   // round 36: the clubhouse window looks out on the course: a slow drift above the fairway, a fifth of the way
          // from the tee, the green ahead and a little below the middle of the screen, so the sky fills the top panes and the fairway
          // runs down to the counter. High enough (40 m over the ground under it and ahead) to clear the trees by the tee on any course
          const a = G.menuAng, px = h.pin.x, pz = h.pin.z, f = 0.2 + Math.sin(a * 0.55) * 0.08, sx = Math.sin(a * 0.9) * 18;
          const L = Math.hypot(px, pz) || 1, ux = px / L, uz = pz / L, ox = px * f - uz * sx, oz = pz * f + ux * sx;
          const dx = px - ox, dz = pz - oz, d = Math.hypot(dx, dz) || 1, ax = ox + dx / d * Math.min(170, d), az = oz + dz / d * Math.min(170, d);
          cam.tPos.set(ox, Math.max(h.height(ox, oz), h.height(ax, az), h.height((ox + ax) / 2, (oz + az) / 2)) + 40 + Math.sin(a * 1.3) * 4, oz);
          cam.tLook.set(ax, h.height(ax, az), az); cam.k = 0.9;
          if (!G.menuSnap) { camHardSet(); G.menuSnap = true; }   // held under the menu's own screens too, and placed at once on entry (no swoop)
          break;
        }
        G.menuSnap = false;
        const cx = (h.green.x + h.pin.x * 0) * 0.6, cz = h.len * 0.55;
        const R = h.len * 0.55 + 60;
        cam.tPos.set(cx + Math.sin(G.menuAng) * R, h.height(cx, cz) + 55 + Math.sin(G.menuAng * 1.7) * 10, cz + Math.cos(G.menuAng) * R);
        cam.tLook.set(cx, h.height(cx, cz), cz); cam.k = 1.5;
        break;
      }
      case 'flyover': flyStep(dt); break;   // round 18
      case 'cut': cutStep(dt); break;   // career round: a cutscene
      case 'intro': introStep(dt); break;   // round 20: one calm move (introPlan)
      case 'impact': stepCamYaw(dt); addressCam(); break;
      case 'aim': case 'swing': {
        const k = G.keys;
        const rate = (k.shift ? 0.12 : 0.6) * (isPutter() ? 0.25 : 1);
        if (!G.look) {
          if (k.left) { G.aim += rate * dt; G.previewDirty = true; }
          if (k.right) { G.aim -= rate * dt; G.previewDirty = true; }
        }
        // round 6: the aim coasts after a drag; the camera's yaw springs after the aim
        stepAimDrag(dt); stepAimCoast(dt); stepCamYaw(dt);
        if (G.look) lookCam(dt); else addressCam();
        break;
      }
      case 'flight': {
        G.acc += sdt * (G.ff ? 4 : 1);
        let n = 0;
        const bl = G.ball, ip = G.ip;
        while (G.acc >= E.DT && n < 200) {
          G.acc -= E.DT; n++;
          ip.x = bl.x; ip.y = bl.y; ip.z = bl.z;   // position before this step, for drawing between steps
          G.ivy = bl.vy; G.ivAir = bl.state === 'air';   // vertical speed before the step (a dunk from the air keeps it)
          G.ball.step(h, E.DT, G.evq);
          if (bl.state === 'roll' && bl.cupT > 0) { if (!G.cupEntry) { G.cupEntry = true; if (!G.sinkS) sinkLookahead(); } } else G.cupEntry = false;
          if (G.evq.length) handleEvents();
          if ((n & 7) === 1) { crowdFlight(); crowdPuttWatch(); }   // round 17
          const st = G.ball.state;
          if (st !== 'air' && st !== 'roll') { shotEnded(); break; }
        }
        ballInterp();
        if (G.mode === 'flight') { flightCam(); easeCam(); }
        break;
      }
      case 'settle': {
        flightCam(); easeCam();
        if (!G.crowdCam && !Bub.holds()) G.timer -= dt;   // round 17.2: the crowd cam holds the settle (round 20: and a line not read yet)
        if (G.timer <= 0) nextShot();
        break;
      }
      case 'holed': {
        G.orbit += dt * 0.3;
        const p = h.pin;
        cam.tPos.set(p.x + Math.sin(G.orbit) * 2.6, p.y + 1.05, p.z + Math.cos(G.orbit) * 2.6);
        cam.tLook.set(p.x, p.y + 0.05, p.z); cam.k = 2.2;
        if (!G.crowdCam && !Bub.holds()) G.timer -= dt;
        if (G.timer <= 0) { G.mode = 'card'; showCard(); }
        break;
      }
      case 'card': {
        G.orbit += dt * 0.12;
        const p = h.pin;
        cam.tPos.set(p.x + Math.sin(G.orbit) * 14, p.y + 7, p.z + Math.cos(G.orbit) * 14);
        cam.tLook.set(p.x, p.y, p.z); cam.k = 1.5;
        break;
      }
    }
    if (G.mode !== 'flight') ballInterp();
    updateCamera(dt);
    updateBallVisual(sdt);
    pBeg('updateTracer'); updateTracer(); pEnd('updateTracer');
    pBeg('updateAimVisuals'); updateAimVisuals(); pEnd('updateAimVisuals');
    updateFlag(G.time);
    pBeg('updateParticles'); updateParticles(sdt); updateDivots(sdt || 0); pEnd('updateParticles');
    updateDots(G.time);
    updateCrowd(dt); Bub.step();   // round 17
    if (G.mode === 'aim' || G.mode === 'swing' || G.mode === 'flight') updateHUD(false);
    updatePowerCard();
    hudVis();
  }

