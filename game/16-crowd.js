  /* =================== CROWD + PATRON LINES: BEGIN (rounds 17-20) ===================
     Everything about the galleries and what they say lives between this line and "CROWD + PATRON LINES: END" below:
       PAT (figures), CLIPS / CROWD_U / patronShader (poses on the graphics card), CROWD_SIZE / crowdSizeFor (who comes to which event),
       CR (the crowd's state), placeCrowd (where they stand), ROPE / ropeOff / buildRopes (the gallery rope, round 20), makeCrowd,
       updateCrowd and the crowd* reactions, Bub (patron lines: speech bubbles and the crowd cam, round 20's every-other-hole plan
       PLAN / makePlan, reading times readT / showT, holds / tap / hurry), safeTop.
     Hooks outside it (calls only): world build -> makeCrowd; startHole -> crowdHoleStart; the shot -> crowdContact, crowdEvent,
       crowdFlight, crowdPuttWatch, crowdShotEnd + Bub.shotEnd, crowdHoled + Bub.holed; the settle / holed timers -> Bub.holds;
       onDown -> Bub.tap / Bub.hurry; swing start -> Bub.swingStart; drawFX -> Bub.draw; CULL (cullNear, the patrons' planes);
       Snd's crowd sounds (crowdSynth, crowd, crowdBed); FEEL.sound.crowd; Pause -> Crowd / Patron chatter; save.crowdSeen.
     Round 17: patrons (crowds).
     Galleries at tour events: low-poly figures along the ropes, round the greens and behind the tees. They hush at address,
     follow the ball, then clap, cheer, groan, wince, duck or point. Every pose runs on the graphics card: two instanced meshes
     (far: every patron, 50 triangles; near: up to 64 within 45 m of the camera, ~260), one shared vertex shader with a
     nine-bone rig. Crowd-wide reactions are uniforms (the newest A, the one before B), rippling out from the spot.
     Speech bubbles (the crowd bank, crowd_bank.js) are drawn on the FX canvas. Spec: the project's gstick-golf/patrons/. */
  const PAT = (() => {
    // round 17.1: knees (9, 10) so people can sit and walk
    const PIVOT = [[0, 0.95, 0], [0, 1.0, 0], [0, 1.5, 0], [0.205, 1.41, 0], [0.215, 1.11, 0], [-0.205, 1.41, 0], [-0.215, 1.11, 0], [0.09, 0.93, 0], [-0.09, 0.93, 0], [0.09, 0.5, 0], [-0.09, 0.5, 0]];
    const SL = { skin: 0, shirt: 1, pants: 2, hat: 3, shoes: 4, shin: 5, cup: 6, phone: 7 }, HK = { cap: 1, bucket: 2, visor: 3, straw: 4, hair: 5, cup: 6, phone: 7 };
    function builder() {
      const P = [], B = [], S = [], H = [];
      const tri = (a, b, c, bone, slot, hk) => { P.push(a, b, c); B.push(bone, bone, bone); S.push(slot, slot, slot); H.push(hk || 0, hk || 0, hk || 0); };
      const quad = (a, b, c, d, bone, slot, hk) => { tri(a, b, c, bone, slot, hk); tri(a, c, d, bone, slot, hk); };
      function prism(n, c0, r0, c1, r1, bone, slot, caps, rot, hk) {
        const ring = (c, r) => { const o = []; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + (rot || 0); o.push([c[0] + Math.sin(a) * r[0], c[1], c[2] + Math.cos(a) * r[1]]); } return o; };
        const A = ring(c0, r0), Q = ring(c1, r1);
        for (let i = 0; i < n; i++) { const j = (i + 1) % n; quad(A[i], A[j], Q[j], Q[i], bone, slot, hk); }
        if (caps & 1) for (let i = 1; i < n - 1; i++) tri(A[0], A[i + 1], A[i], bone, slot, hk);
        if (caps & 2) for (let i = 1; i < n - 1; i++) tri(Q[0], Q[i], Q[i + 1], bone, slot, hk);
      }
      function blob(c, r, segs, rings, bone, slot, hk) {
        const pt = (i, k) => { const th = (k / rings) * Math.PI, ph = (i / segs) * Math.PI * 2, s = Math.sin(th); return [c[0] + Math.sin(ph) * s * r[0], c[1] + Math.cos(th) * r[1], c[2] + Math.cos(ph) * s * r[2]]; };
        for (let k = 0; k < rings; k++) for (let i = 0; i < segs; i++) {
          const a = pt(i, k), b = pt(i + 1, k), cc = pt(i + 1, k + 1), d = pt(i, k + 1);
          if (k === 0) tri(a, d, cc, bone, slot, hk); else if (k === rings - 1) tri(a, d, b, bone, slot, hk); else quad(a, d, cc, b, bone, slot, hk);   // round 29: wound outward (heads were inside out: the hair showed on the face as a dark mark)
        }
      }
      return { P, B, S, H, tri, quad, prism, blob };
    }
    // the reference model (patrons/reference/patron_proto.js), with the shin as its own slot (skin under shorts)
    function nearT() {
      const g = builder();
      for (const [x, bone, knee] of [[0.09, 7, 9], [-0.09, 8, 10]]) {
        g.prism(5, [x, 0.93, 0], [0.078, 0.082], [x, 0.5, 0], [0.062, 0.066], bone, SL.pants, 0, 0.6);
        g.prism(5, [x, 0.5, 0], [0.062, 0.066], [x, 0.1, 0.005], [0.05, 0.054], knee, SL.shin, 0, 0.6);
        g.prism(4, [x, 0.0, 0.03], [0.065, 0.12], [x, 0.1, 0.02], [0.055, 0.09], knee, SL.shoes, 3, Math.PI / 4);
      }
      g.prism(6, [0, 0.86, 0], [0.17, 0.11], [0, 1.0, 0], [0.18, 0.115], 0, SL.pants, 1);
      g.prism(6, [0, 0.98, 0], [0.175, 0.115], [0, 1.24, 0.01], [0.19, 0.13], 1, SL.shirt, 0);
      g.prism(6, [0, 1.24, 0.01], [0.19, 0.13], [0, 1.45, 0], [0.2, 0.11], 1, SL.shirt, 2);
      g.prism(5, [0, 1.44, 0], [0.05, 0.05], [0, 1.52, 0.005], [0.045, 0.045], 2, SL.skin, 0);
      g.blob([0, 1.62, 0.01], [0.1, 0.12, 0.11], 7, 4, 2, SL.skin);
      for (const [s, up, lo] of [[1, 3, 4], [-1, 5, 6]]) {
        g.prism(4, [s * 0.205, 1.43, 0], [0.058, 0.06], [s * 0.215, 1.12, 0], [0.048, 0.05], up, SL.shirt, 1, Math.PI / 4);
        g.prism(4, [s * 0.215, 1.12, 0], [0.042, 0.044], [s * 0.22, 0.86, 0.01], [0.034, 0.036], lo, SL.skin, 0, Math.PI / 4);
        g.blob([s * 0.222, 0.82, 0.015], [0.035, 0.05, 0.03], 4, 3, lo, SL.skin);
      }
      g.blob([0, 1.66, 0], [0.112, 0.085, 0.122], 8, 4, 2, SL.hat, HK.cap);
      { const y = 1.665, z = 0.09; g.quad([-0.09, y, z], [0.09, y, z], [0.08, y - 0.02, z + 0.11], [-0.08, y - 0.02, z + 0.11], 2, SL.hat, HK.cap); g.quad([-0.08, y - 0.02, z + 0.11], [0.08, y - 0.02, z + 0.11], [0.09, y, z], [-0.09, y, z], 2, SL.hat, HK.cap); }
      g.prism(8, [0, 1.66, 0.005], [0.118, 0.128], [0, 1.77, 0.005], [0.09, 0.1], 2, SL.hat, 2, 0, HK.bucket);
      g.prism(8, [0, 1.6, 0.005], [0.2, 0.21], [0, 1.665, 0.005], [0.118, 0.128], 2, SL.hat, 0, 0, HK.bucket);
      g.prism(8, [0, 1.66, 0.005], [0.118, 0.128], [0, 1.6, 0.005], [0.2, 0.21], 2, SL.hat, 0, 0, HK.bucket);
      g.prism(8, [0, 1.64, 0], [0.113, 0.123], [0, 1.69, 0], [0.113, 0.123], 2, SL.hat, 0, 0, HK.visor);
      { const y = 1.66, z = 0.1; g.quad([-0.1, y, z], [0.1, y, z], [0.09, y - 0.02, z + 0.12], [-0.09, y - 0.02, z + 0.12], 2, SL.hat, HK.visor); g.quad([-0.09, y - 0.02, z + 0.12], [0.09, y - 0.02, z + 0.12], [0.1, y, z], [-0.1, y, z], 2, SL.hat, HK.visor); }
      g.prism(10, [0, 1.62, 0.005], [0.31, 0.31], [0, 1.68, 0.005], [0.12, 0.13], 2, SL.hat, 0, 0, HK.straw);
      g.prism(10, [0, 1.68, 0.005], [0.12, 0.13], [0, 1.62, 0.005], [0.31, 0.31], 2, SL.hat, 0, 0, HK.straw);
      g.prism(8, [0, 1.68, 0.005], [0.12, 0.13], [0, 1.8, 0.005], [0.1, 0.11], 2, SL.hat, 2, 0, HK.straw);
      g.blob([0, 1.645, -0.005], [0.108, 0.1, 0.12], 7, 4, 2, SL.hat, HK.hair);
      // round 17.1: a cup in the left hand, a phone in the right (shown only for those who hold one)
      g.prism(6, [0.222, 0.78, 0.045], [0.032, 0.032], [0.222, 0.9, 0.045], [0.038, 0.038], 4, SL.cup, 2, 0, HK.cup);
      { const x = -0.222, y = 0.83, z = 0.05, w = 0.036, h = 0.075, d = 0.006; const P8 = []; for (const a of [-1, 1]) for (const b of [-1, 1]) for (const c of [-1, 1]) P8.push([x + a * w, y + b * h, z + c * d]);
        const F = [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]]; for (const f of F) g.quad(P8[f[0]], P8[f[1]], P8[f[2]], P8[f[3]], 6, SL.phone, HK.phone); }
      return geo(g);
    }
    function farT() {
      const g = builder();
      for (const [x, bone] of [[0.085, 7], [-0.085, 8]]) g.prism(4, [x, 0.0, 0], [0.085, 0.1], [x, 0.95, 0], [0.085, 0.1], bone, SL.pants, 0, Math.PI / 4);   // round 17.1: two legs, for walking
      g.prism(4, [0, 0.95, 0], [0.19, 0.12], [0, 1.45, 0], [0.21, 0.12], 1, SL.shirt, 2, Math.PI / 4);
      g.prism(4, [0, 1.5, 0], [0.1, 0.1], [0, 1.73, 0], [0.09, 0.09], 2, SL.skin, 2, Math.PI / 4);
      for (const [s, up] of [[1, 3], [-1, 5]]) g.prism(3, [s * 0.215, 1.43, 0], [0.05, 0.05], [s * 0.22, 0.85, 0], [0.04, 0.04], up, SL.shirt, 0, 0);
      g.prism(4, [0, 1.7, 0], [0.13, 0.13], [0, 1.78, 0], [0.09, 0.09], 2, SL.hat, 2, Math.PI / 4, HK.cap);
      return geo(g, true);
    }
    // drop degenerate triangles and the cap's and hair's lower half (inside the head); aRig = bone, slot, hat kind, belly
    function geo(g, far) {
      const pos = [], rig = [];
      for (let i = 0; i < g.P.length; i += 3) {
        const a = g.P[i], b = g.P[i + 1], c = g.P[i + 2];
        const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
        if (Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) < 1e-7) continue;
        const hk = g.H[i];
        if (!far && (hk === HK.cap || hk === HK.hair) && (a[1] + b[1] + c[1]) / 3 < (hk === HK.cap ? 1.655 : 1.6)) continue;
        if (!far && hk === HK.hair && (a[2] + b[2] + c[2]) / 3 > 0.03 && (a[1] + b[1] + c[1]) / 3 < 1.69) continue;   // round 29: no hair over the face
        for (let k = 0; k < 3; k++) {
          const p = g.P[i + k]; pos.push(p[0], p[1], p[2]);
          rig.push(g.B[i + k], g.S[i + k], far && hk ? 1 : hk, g.S[i + k] === SL.shirt && p[1] > 0.98 && p[1] < 1.3 ? 1 : 0);
        }
      }
      const G2 = new THREE.BufferGeometry();
      G2.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      G2.setAttribute('aRig', new THREE.Float32BufferAttribute(rig, 4));
      G2.computeVertexNormals();
      return G2;
    }
    const near = nearT(), far = farT();
    return { PIVOT, near, far, tris: { near: near.attributes.position.count / 3, far: far.attributes.position.count / 3 } };
  })();
  // the moves, in the shader's order (patrons SPEC section 4)
  const CLIPS = ['idle', 'hush', 'clap', 'applaud', 'cheer', 'groan', 'wince', 'duck', 'point', 'track', 'walk', 'sit', 'film'];   // round 17.1: walk, sit (idle styles), film
  const CLIP_LEN = { clap: 2.2, applaud: 2.6, cheer: 3.2, groan: 1.8, wince: 1.6, duck: 1.5, point: 2.4, track: 2 };
  const CROWD_U = {
    uRA: { value: new THREE.Vector4(-1, 0, 0, 0) }, uRAk: { value: new THREE.Vector4(12, 40, 0.25, 0) },
    uRB: { value: new THREE.Vector4(-1, 0, 0, 0) }, uRBk: { value: new THREE.Vector4(12, 40, 0.25, 0) },
    uHush: { value: 0 }, uBall: { value: new THREE.Vector4(0, 0, 0, 0) }, uAim: { value: new THREE.Vector4(0, 0, 40, 0) },
    // round 19: the camera's six frustum planes (world space, from cullFrame); a patron wholly outside them skips the pose
    uPl: { value: [0, 1, 2, 3, 4, 5].map(() => new THREE.Vector4()) }, uPlOn: { value: 0 },
  };
  function patronShader(mat, nearMesh) {
    const uNear = { value: new THREE.Vector4(0, 0, 0, nearMesh ? 0 : 1) };
    mat.userData.uNear = uNear;
    const f = (v) => (+v).toFixed(4);
    const piv = PAT.PIVOT.map((p, i) => (i ? '  else ' : '  ') + 'if (b == ' + i + ') return vec3(' + p.map(f).join(', ') + ');').join('\n');
    const GL = [
      'attribute vec4 aRig; attribute vec3 iCol0; attribute vec3 iCol1; attribute vec3 iCol2; attribute vec3 iCol3; attribute vec4 iMisc; attribute vec4 iMisc2; attribute vec3 iAct;',
      'uniform float uTime; uniform vec4 uRA; uniform vec4 uRAk; uniform vec4 uRB; uniform vec4 uRBk; uniform float uHush; uniform vec4 uBall; uniform vec4 uNear; uniform vec4 uAim;',
      'uniform vec4 uPl[6]; uniform float uPlOn;',
      'varying vec3 vPC;',
      'float pSd; float pWA; float pLA; float pWB; float pLB; float pWP; float pLP; float pHu; int pCA; int pCB; int pCP; vec3 pTrack; float pSt; float pWk;',
      'vec3 pivotOf(int b) {', piv, '  return vec3(0.0); }',
      'int parentOf(int b) { if (b == 0) return -1; if (b == 4) return 3; if (b == 6) return 5; if (b == 9) return 7; if (b == 10) return 8; if (b == 2 || b == 3 || b == 5) return 1; return 0; }',
      'float pS(float t, float f, float ph) { return sin(t * f * 6.2831853 + pSd * 6.2831853 + ph); }',
      'vec3 clipAng(int c, int b, float t) {',
      '  vec3 a = vec3(0.0); if (b == 3) a.z = 0.08; if (b == 5) a.z = -0.08;',
      // round 17.1: idle by style (pSt): 0 plain, 1 chatting, 2 a drink, 3 a phone, 4 hands on hips, 5 arms folded, 6 seated, 7 walking
      '  if (c == 0) {',
      '    float sh = pS(t, 0.11, 0.0); float lk = pS(t, 0.07, 1.0) + 0.5 * pS(t, 0.19, 2.5);',
      '    if (b == 0) a = vec3(0.0, 0.06 * sh, 0.035 * sh); else if (b == 1) a = vec3(0.03, 0.05 * pS(t, 0.09, 1.7), -0.03 * sh); else if (b == 2) a = vec3(0.04 * pS(t, 0.13, 0.4), 0.45 * lk, 0.0);',
      '    else if (b == 7) a.z = 0.05 * max(sh, 0.0); else if (b == 8) a.z = 0.05 * min(sh, 0.0); else if (b == 9) a.x = 0.12 * max(-sh, 0.0); else if (b == 10) a.x = 0.12 * max(sh, 0.0);',
      '    else if (b == 3) a.x = 0.05 * pS(t, 0.2, 0.0); else if (b == 5) a.x = 0.05 * pS(t, 0.2, 2.0);',
      '    if (pSt > 0.5 && pSt < 1.5) { if (b == 5) a = vec3(-0.35 + 0.2 * pS(t, 0.43, 0.0), 0.0, -0.1); else if (b == 6) a = vec3(-1.1 + 0.45 * pS(t, 0.81, 1.0), -0.35, 0.0); else if (b == 2) a = vec3(0.1 * pS(t, 0.6, 0.0), 0.2 * lk, 0.0); else if (b == 1) a.y = 0.08 * pS(t, 0.27, 0.0); }',
      '    else if (pSt > 1.5 && pSt < 2.5) { float ph = fract(t / 7.0 + pSd); float up = smoothstep(0.0, 0.08, ph) * (1.0 - smoothstep(0.22, 0.3, ph)); if (b == 3) a = vec3(-0.3 - 0.75 * up, 0.0, -0.05); else if (b == 4) a = vec3(-1.25 - 1.0 * up, 0.15, 0.0); else if (b == 2) a.x = mix(a.x, -0.25, up); }',
      '    else if (pSt > 2.5 && pSt < 3.5) { float ph = fract(t / 11.0 + pSd); float up = smoothstep(0.0, 0.1, ph) * (1.0 - smoothstep(0.35, 0.45, ph)); if (b == 5) a = vec3(-0.6 - 0.75 * up, 0.0, 0.05); else if (b == 6) a = vec3(-1.35 + 0.35 * up, -0.35 * (1.0 - up), 0.0); else if (b == 2) a.x = mix(0.38, -0.05, up); }',
      '    else if (pSt > 3.5 && pSt < 4.5) { if (b == 3) a = vec3(-0.1, 0.0, 0.55); else if (b == 4) a = vec3(-0.35, 0.0, -1.9); else if (b == 5) a = vec3(-0.1, 0.0, -0.55); else if (b == 6) a = vec3(-0.35, 0.0, 1.9); }',
      '    else if (pSt > 4.5 && pSt < 5.5) { if (b == 3) a = vec3(-0.45, 0.0, -0.22); else if (b == 4) a = vec3(-1.45, 0.95, 0.0); else if (b == 5) a = vec3(-0.45, 0.0, 0.22); else if (b == 6) a = vec3(-1.35, -0.95, 0.0); }',
      '    else if (pSt > 5.5 && pSt < 6.5) { if (b == 7 || b == 8) a = vec3(-1.5, 0.0, b == 7 ? 0.08 : -0.08); else if (b == 9 || b == 10) a = vec3(1.45, 0.0, 0.0); else if (b == 3) a = vec3(-0.55, 0.0, 0.0); else if (b == 5) a = vec3(-0.55, 0.0, 0.0); else if (b == 4 || b == 6) a.x = -0.7; else if (b == 1) a.x = 0.12; }',
      '  }',
      '  else if (c == 10) { float w = pS(t, 0.95, 0.0); if (b == 7) a.x = 0.42 * w; else if (b == 8) a.x = -0.42 * w; else if (b == 9) a.x = 0.55 * max(-w, 0.0) + 0.1; else if (b == 10) a.x = 0.55 * max(w, 0.0) + 0.1; else if (b == 3) a = vec3(-0.32 * w, 0.0, 0.08); else if (b == 5) a = vec3(0.32 * w, 0.0, -0.08); else if (b == 4 || b == 6) a.x = -0.25; else if (b == 1) a = vec3(0.05, 0.06 * w, 0.0); else if (b == 2) a.y = 0.15 * pS(t, 0.1, 1.0); }',
      '  else if (c == 12) { if (b == 5) a = vec3(-1.45, 0.0, 0.1); else if (b == 6) a = vec3(-0.85, -0.2, 0.0); else if (b == 3) a = vec3(-0.25, 0.0, 0.08); else if (b == 2) a.x = -0.05; }',
      '  else if (c == 1) { if (b == 3) a = vec3(-0.35, 0.0, -0.12); else if (b == 5) a = vec3(-0.35, 0.0, 0.12); else if (b == 4) a = vec3(-0.9, 0.4, 0.0); else if (b == 6) a = vec3(-0.9, -0.4, 0.0); }',
      '  else if (c == 2 || c == 3) { float hi = c == 3 ? 1.0 : 0.0; float k = 0.5 + 0.5 * pS(t, c == 3 ? 3.2 : 2.4, 0.0);',
      '    if (b == 3) a = vec3(-0.55 - 0.45 * hi, 0.0, -0.15 - 0.12 * k); else if (b == 5) a = vec3(-0.55 - 0.45 * hi, 0.0, 0.15 + 0.12 * k);',
      '    else if (b == 4) a = vec3(-1.25 - 0.2 * hi, 0.55 + 0.25 * k, 0.0); else if (b == 6) a = vec3(-1.25 - 0.2 * hi, -0.55 - 0.25 * k, 0.0); }',
      '  else if (c == 4) { if (b == 3) a.z = 2.6 + 0.2 * pS(t, 1.8, 0.0); else if (b == 5) a.z = -2.6 - 0.2 * pS(t, 1.8, 0.0); else if (b == 4) a.z = 0.25; else if (b == 6) a.z = -0.25; else if (b == 2) a.x = -0.25; else if (b == 1) a.x = -0.08; }',
      '  else if (c == 5) { if (b == 3) a = vec3(-2.4, 0.0, 0.75); else if (b == 5) a = vec3(-2.4, 0.0, -0.75); else if (b == 4) a = vec3(-1.6, 0.6, 0.0); else if (b == 6) a = vec3(-1.6, -0.6, 0.0); else if (b == 1) a.x = -0.12; else if (b == 2) a.x = -0.35; }',
      '  else if (c == 6) { if (b == 1) a = vec3(0.15, 0.5, 0.0); else if (b == 2) a = vec3(0.3, 0.4, 0.0); else if (b == 5) a.x = -1.0; else if (b == 6) a = vec3(-1.5, -0.6, 0.0); }',
      '  else if (c == 7) { if (b == 1) a.x = 0.55; else if (b == 2) a.x = 0.4; else if (b == 3) a = vec3(-2.5, 0.0, 0.5); else if (b == 5) a = vec3(-2.5, 0.0, -0.5); else if (b == 4 || b == 6) a.x = -1.9; else if (b == 7 || b == 8) a.x = 0.6; }',
      '  else if (c == 8) { if (b == 5) a = vec3(-1.45, 0.0, 0.15); else if (b == 6) a.x = -0.1; else if (b == 2) a.y = -0.25; else if (b == 1) a.y = -0.15; }',
      '  else if (c == 9) { if (b == 2) a = vec3(-0.35, 0.3, 0.0); else if (b == 3) a.x = -0.3; else if (b == 5) a.x = -0.3; else if (b == 4 || b == 6) a.x = -0.6; }',
      '  return a; }',
      'float clipLift(int c, float t) { if (c == 3) return 0.02 * abs(pS(t, 1.6, 0.0)); if (c == 4) return 0.07 * abs(pS(t, 1.8, 0.0)); if (c == 7) return -0.16; if (c == 10) return 0.025 * abs(pS(t, 1.9, 0.0)); return 0.0; }',
      'float clipLen(int c) { ' + CLIPS.map((k, i) => (CLIP_LEN[k] ? 'if (c == ' + i + ') return ' + f(CLIP_LEN[k]) + '; ' : '')).join('') + 'return 2.0; }',
      'float reactW(vec4 R, vec4 K, vec2 ip, out float lt) {',
      '  lt = 0.0; if (R.x < 0.0) return 0.0;',
      '  float d = distance(ip, R.zw); lt = uTime - R.y - (0.05 + pSd * 0.45 + d / 40.0);',
      '  float L = clipLen(int(R.x + 0.5)); float w = smoothstep(0.0, 0.3, lt) * (1.0 - smoothstep(L - 0.45, L, lt));',
      '  return w * mix(1.0, K.z, smoothstep(K.x, K.y, d)); }',
      'vec3 boneAng(int b) {',
      '  vec3 a = clipAng(0, b, uTime);',
      '  if (pWk > 0.001) a = mix(a, clipAng(10, b, uTime), pWk);',
      '  if (pSt > 5.5 && pSt < 6.5 && b >= 7) return a;',   // seated legs stay seated
      '  if (pHu > 0.001) a = mix(a, clipAng(pSt > 2.5 && pSt < 3.5 ? 12 : 1, b, uTime), pHu);',   // phones go up to film
      '  if (pWB > 0.001) a = mix(a, clipAng(pCB, b, pLB), pWB);',
      '  if (pWA > 0.001) a = mix(a, clipAng(pCA, b, pLA), pWA);',
      '  if (pWP > 0.001) a = mix(a, clipAng(pCP, b, pLP), pWP);',
      '  if (b == 2) a += pTrack;',
      '  return a; }',
      'vec3 rotE(vec3 p, vec3 e) {',
      '  float c = cos(e.z); float s = sin(e.z); p.xy = vec2(p.x * c - p.y * s, p.x * s + p.y * c);',
      '  c = cos(e.x); s = sin(e.x); p.yz = vec2(p.y * c - p.z * s, p.y * s + p.z * c);',
      '  c = cos(e.y); s = sin(e.y); p.xz = vec2(p.x * c + p.z * s, -p.x * s + p.z * c);',
      '  return p; }',
      'vec3 shoeCol(float i) { if (i < 0.5) return vec3(0.94, 0.93, 0.9); if (i < 1.5) return vec3(0.16, 0.15, 0.14); if (i < 2.5) return vec3(0.45, 0.32, 0.2); return vec3(0.35, 0.38, 0.42); }',
    ].join('\n');
    const POSE = [
      // round 19: a patron wholly out of view (a sphere 1.7 x their height + 0.4 m round their middle, which holds every pose)
      // goes off screen before the pose is worked out: the same picture, without the rig's work for people the camera can't see
      '  if (uPlOn > 0.5) { vec3 pC = (modelMatrix * instanceMatrix * vec4(0.0, 0.9, 0.0, 1.0)).xyz; float pR = 1.7 * length(instanceMatrix[1].xyz) + 0.4;',
      '    for (int i = 0; i < 6; i++) if (dot(uPl[i].xyz, pC) + uPl[i].w < -pR) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; } }',
      '  pSd = iMisc.x; float pWd = iMisc.y; float hat = iMisc.w;',
      '  vec3 pP = position; vec3 pN = normal;',
      '  int bone = int(aRig.x + 0.5); float slot = aRig.y; float hk = aRig.z;',
      '  pSt = iMisc2.w;',
      '  bool hideV = hk > 5.5 ? !((hk < 6.5 && abs(pSt - 2.0) < 0.5) || (hk > 6.5 && abs(pSt - 3.0) < 0.5)) : hk > 0.5 && !(abs(hk - hat) < 0.5 || (hk > 4.5 && hat < 0.5));',
      '  vec2 ip = vec2(instanceMatrix[3][0], instanceMatrix[3][2]);',
      '  if (uNear.w > 0.5 && distance(ip, uNear.xy) < uNear.z) hideV = true;',
      '  pP.x *= pWd; pP.z *= pWd * mix(1.0, iMisc.z, aRig.w);',
      '  pWA = reactW(uRA, uRAk, ip, pLA); pWB = reactW(uRB, uRBk, ip, pLB); pCA = int(uRA.x + 0.5); pCB = int(uRB.x + 0.5);',
      '  pCP = int(iAct.x + 0.5); pLP = uTime - iAct.y; pWP = iAct.z > 0.0 ? iAct.z * smoothstep(0.0, 0.25, pLP) * (1.0 - smoothstep(clipLen(pCP) - 0.4, clipLen(pCP), pLP)) : 0.0;',
      // round 17.1: attention: the swing (everyone), address (those near the ball), the ball in the air, or a reaction. Away from
      // it people stand turned to their group, chatting, drinking, on their phones; walkers walk
      '  float aimW = uAim.w * (1.0 - smoothstep(uAim.z * 0.6, uAim.z, distance(ip, uAim.xy)));',
      '  float pAtt = max(max(uHush, aimW), max(uBall.w, max(pWA, pWB)));',
      '  pWk = pSt > 6.5 ? 1.0 - pAtt : 0.0;',
      '  pHu = max(uHush, aimW) * (1.0 - max(pWA, max(pWB, pWP)));',
      '  pTrack = vec3(0.0);',
      '  if (uBall.w > 0.001) {',
      '    vec3 dB = uBall.xyz - instanceMatrix[3].xyz; float lx = dot(dB, normalize(instanceMatrix[0].xyz)); float lz = dot(dB, normalize(instanceMatrix[2].xyz));',
      '    float el = atan(dB.y - 1.6, max(length(dB.xz), 1.0));',
      '    pTrack = vec3(-clamp(el, 0.0, 0.75), clamp(atan(lx, lz), -1.3, 1.3), 0.0) * uBall.w * (1.0 - 0.6 * max(pWA, pWP));',
      '  }',
      '  int k = bone;',
      '  for (int i = 0; i < 4; i++) { if (k < 0) break; vec3 pv = pivotOf(k); pv.x *= pWd; vec3 e = boneAng(k); pP = rotE(pP - pv, e) + pv; pN = rotE(pN, e); k = parentOf(k); }',
      '  float lift = 0.0; if (pWB > 0.001) lift = mix(lift, clipLift(pCB, pLB), pWB); if (pWA > 0.001) lift = mix(lift, clipLift(pCA, pLA), pWA); if (pWP > 0.001) lift = mix(lift, clipLift(pCP, pLP), pWP);',
      '  if (pSt > 5.5 && pSt < 6.5) lift -= 0.46;',
      '  pP.y += lift;',
      '  float sy = iMisc2.z * (1.0 - pAtt); if (abs(sy) > 0.001) { float cy = cos(sy); float sn = sin(sy); pP.xz = vec2(pP.x * cy + pP.z * sn, -pP.x * sn + pP.z * cy); pN.xz = vec2(pN.x * cy + pN.z * sn, -pN.x * sn + pN.z * cy); }',
      '  if (hideV) pP = vec3(0.0, 1.5, 0.0);',
      '  vPC = slot < 0.5 ? iCol0 : slot < 1.5 ? iCol1 : slot < 2.5 ? iCol2 : slot < 3.5 ? iCol3 : slot < 4.5 ? shoeCol(iMisc2.y) : slot < 5.5 ? (iMisc2.x > 0.5 ? iCol0 : iCol2) : slot < 6.5 ? vec3(0.93, 0.92, 0.88) : vec3(0.1, 0.1, 0.12);',
      '  vec3 objectNormal = pN;',
    ].join('\n');
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = shaderTime; sh.uniforms.uNear = uNear; Object.assign(sh.uniforms, CROWD_U);
      sh.vertexShader = GL + '\n' + sh.vertexShader.replace('#include <beginnormal_vertex>', POSE).replace('#include <begin_vertex>', 'vec3 transformed = pP;');
      sh.fragmentShader = 'varying vec3 vPC;\n' + sh.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb *= vPC;');
    };
    mat.customProgramCacheKey = () => 'patron17';
  }
  const matPatronFar = new THREE.MeshLambertMaterial({ color: 0xffffff }); patronShader(matPatronFar, false);
  const matPatronNear = new THREE.MeshLambertMaterial({ color: 0xffffff }); patronShader(matPatronNear, true);
  const matRope = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x4a463c });   // round 20: a closed cord now (buildRopes); a little glow so its shaded side never reads grey
  const ROPE_POST_COL = 0x3d4b3a;   // round 20: dark green-grey posts, so the cream rope reads and the posts don't

  // gallery sizes: one row per course key (patrons per hole at Full). Taylor (Dec 26): the crowd grows event by event along the
  // tour, a handful at Sned's Tour Championship (The Little Course) up to Augusta's. The later career round can set its own
  // numbers by course here (CROWD_SIZE[key]) or per event through def.crowd (a number overrides this table)
  const CROWD_SIZE = {
    'little-course': 10, 'franklin-bridge': 24, 'legends-north': 38, 'legends-south': 52, 'grey-oaks-palm': 78, santaluz: 104,
    'sage-valley': 130, 'torrey-north': 160, 'torrey-south': 195, 'royal-melbourne-west': 230, 'royal-melbourne-composite': 265,
    'sawgrass-stadium': 300, 'old-course': 340, 'pebble-beach': 380, 'cypress-point': 420, augusta: 520,
  };
  // Beta 1 gate (R2-6, "crowds run backwards": the U.S. Open and The Open drew less than THE PLAYERS and Sage Valley). Tour
  // (career) events go by the event now, not the course: still growing stop by stop along the tour, and each major a step up on
  // everything before it (Taylor's rule: the crowd grows event by event, a handful at Sned's to Augusta's). The Open asks for
  // more because the Old Course's shared fairways, burn and out of bounds leave room for about 63% of a gallery (213 of 340 on
  // the 1st, 222 on the 18th, measured): so it stands bigger than THE PLAYERS on the course too.
  const CROWD_EVENT = {
    sned: 10, 'tn-junior-pga': 24, 'legends-junior': 38, 'mason-rudolph': 52, 'grey-oaks': 78, santaluz: 104, 'sage-valley': 130,
    farmers: 170, 'us-open': 300, melbourne: 310, 'aus-open': 320, players: 340, open: 600, pga: 420, cypress: 440, masters: 520,
  };
  const CROWD_GEN = (k) => 30 + 15 * k;   // the nine six-hole events on the made-up courses, by their place in the tour
  const CROWD_TIER = { full: 1, light: 0.5, off: 0 };
  function crowdSizeFor(def, hole) {
    if (!def || (def.kind !== 'tour' && def.kind !== 'career') || def.playoff) return 0;   // tour events only (Taylor's ask): no crowd in quick or daily rounds, or the menu
    if (typeof def.crowd === 'number') return def.crowd;
    if (def.kind === 'career' && window.Career) { const St = window.Career.STOPS[def.stop]; if (St && CROWD_EVENT[St.id] != null) return CROWD_EVENT[St.id]; }
    const key = hole.courseKey;
    if (CROWD_SIZE[key] != null) return CROWD_SIZE[key];
    const k = E.TOUR.indexOf(def.idx); return k >= 0 && k < 9 ? CROWD_GEN(k) : 60;
  }
  const PAT_COL = {
    skin: [0xf1d3bd, 0xe0b594, 0xc99572, 0xa8714c, 0x7d5034, 0x553522],
    hair: [0x2a2018, 0x4a3322, 0x7a5432, 0xb08a58, 0x8f8a84, 0x1a1512],
    shirt: [0x23365a, 0xf4f2ec, 0xa9c8e6, 0xeaa6b8, 0xa8cf5a, 0x3f8f4e, 0xf0d36a, 0xee8a6e, 0x9aa0a6, 0x4a78b8, 0x7a5aa6],
    pants: [0xc9b48a, 0x2b3550, 0x80848a, 0xefe9dc, 0x6f7348, 0xb79c74],
    hat: [0xf4f2ec, 0x23365a, 0xc9b48a, 0x3f7a4e, 0xb3473a, 0xd9c27e],
  };
  const CR = {
    list: [], far: null, near: null, rope: null, n: 0, drawN: 0, size: 0, grid: null, hole: null,
    nearIdx: [], nearT: 0, nearPos: new V3(1e9, 0, 0), fixed: new Map(), aimKey: '', auto: 1, autoMsg: '',
    pace: { t: 0, n: 0, sum: 0, cad: 0, slow: 0, sm: 0 }, hushT: 0, ballW: 0, contactT: -1, chain: [], roarT: 0, last: null,
    bed: 0, ooh: null,
  };
  const _pm = new THREE.Matrix4(), _pq = new THREE.Quaternion(), _pv = new V3(), _ps = new V3(), _pc = new THREE.Color();
  function crowdTier() { const t = CROWD_TIER[save.settings.crowd]; return t == null ? 1 : t; }

  // ---- placement (SPEC section 3): visual only, deterministic per hole
  // round 17.1: people come in small groups (turned to each other between shots), with a style each (chatting, a drink, a
  // phone, hands on hips, arms folded), some seated in folding chairs behind the green, and some walking the gallery path
  const STYLE = { plain: 0, chat: 1, drink: 2, phone: 3, hips: 4, folded: 5, seated: 6, walk: 7 };
  function pickStyle(rnd, group) {
    const r = rnd();
    if (group > 1 && r < 0.5) return STYLE.chat;
    const q = rnd();
    return q < 0.26 ? STYLE.plain : q < 0.44 ? STYLE.chat : q < 0.62 ? STYLE.drink : q < 0.76 ? STYLE.phone : q < 0.88 ? STYLE.hips : STYLE.folded;
  }
  const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  function placeCrowd(hole, N, local) {
    const rnd = E.mulberry32((hole.cfg.seed ^ 0xC20D) >>> 0), out = [], grid = new Map(), ci = { d: 0, s: 0, side: 1 };
    const nrm = { x: 0, y: 1, z: 0 }, real = !!hole.real, tf = 1 / 0.55;
    const near = (x, z) => { const cx = Math.floor(x * tf), cz = Math.floor(z * tf); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const a = grid.get((cx + i) * 65536 + cz + j); if (a) for (const q of a) if ((q.x - x) * (q.x - x) + (q.z - z) * (q.z - z) < 0.3025) return true; } return false; };
    const bad = (s) => s === S.SAND || s === S.WATER || s === S.GREEN || s === S.FRINGE || s === S.OB;
    function ok(x, z) {
      if (hole.surface(x, z) !== S.ROUGH) return false;
      hole.centerInfo(x, z, ci); if (ci.d > hole.obDist - 4) return false;
      if (near(x, z)) return false;
      hole.normal(x, z, nrm); if (nrm.y < 0.944) return false;   // slope under 0.35
      for (const t of hole.treesNear(x, z)) { const r = (t.trunkR || 0.3) + 1.2; if ((t.x - x) * (t.x - x) + (t.z - z) * (t.z - z) < r * r) return false; }
      for (let a = 0; a < 4; a++) { const ang = a * 1.5708 + 0.4; if (bad(hole.surface(x + Math.sin(ang) * 3, z + Math.cos(ang) * 3))) return false; }
      return true;
    }
    const pick = (a) => a[Math.floor(rnd() * a.length) % a.length];
    function person(x, z, yaw, zone, style, soc) {
      const hatR = rnd(), hat = hatR < 0.25 ? 0 : hatR < 0.62 ? 1 : hatR < 0.74 ? 2 : hatR < 0.86 ? 3 : 4;
      const p = { x, z, y: hole.height(x, z) - 0.03, yaw, zone, h: 0.9 + rnd() * 0.18, w: 0.9 + rnd() * 0.25, belly: 1 + rnd() * 0.35, hat, seed: rnd(),
        shorts: rnd() < 0.3 ? 1 : 0, shoe: Math.floor(rnd() * 4), skin: pick(PAT_COL.skin), shirt: pick(PAT_COL.shirt), pants: pick(PAT_COL.pants),
        hatC: hat === 0 ? pick(PAT_COL.hair) : hat === 4 ? 0xd9c27e : pick(PAT_COL.hat), act: null, style, soc: soc || 0 };
      const k = Math.floor(x * tf) * 65536 + Math.floor(z * tf); let a = grid.get(k); if (!a) grid.set(k, a = []); a.push(p);
      out.push(p); return p;
    }
    // a group of 1 to 4 round a centre (fx, fz: what they watch); members face the play, turned to the centre between shots
    function group(cx, cz, fx, fz, zone, max, socK) {
      const r0 = rnd(), n = Math.min(max, r0 < 0.3 ? 1 : r0 < 0.65 ? 2 : r0 < 0.87 ? 3 : 4);
      const pts = [];
      if (n === 1) pts.push([cx, cz]);
      else { const rr = 0.48 + n * 0.08, a0 = rnd() * 6.283; for (let k = 0; k < n; k++) { const a = a0 + k * 6.283 / n + (rnd() - 0.5) * 0.4; pts.push([cx + Math.sin(a) * rr, cz + Math.cos(a) * rr]); } }
      for (const q of pts) if (!ok(q[0], q[1])) return 0;
      for (const q of pts) {
        const yaw = Math.atan2(fx - q[0], fz - q[1]) + (rnd() - 0.5) * 0.5;
        const soc = n > 1 ? wrapA(Math.atan2(cx - q[0], cz - q[1]) - yaw) * (socK || 1) : (rnd() - 0.5) * 1.4;
        person(q[0], q[1], yaw, zone, pickStyle(rnd, n), soc);
      }
      return n;
    }
    const L = hole.len, pin = hole.pin, gx = hole.green.x, gz = hole.green.z;
    const app = hole.pointAtS(Math.max(0, L - 30)), ax = app.x - gx, az = app.z - gz, aang = Math.atan2(ax, az);   // toward the fairway
    const teeDir = Math.atan2(hole.pts[Math.min(3, hole.pts.length - 1)].x, hole.pts[Math.min(3, hole.pts.length - 1)].z);
    const landP = hole.pointAtS(Math.min(L * 0.9, 230)), landDir = Math.atan2(landP.x, landP.z);   // gate fix: the tee shot's line (rope zone)
    const nWalk = !local && N >= 24 ? Math.min(40, Math.round(N * 0.08)) : 0, NS = N - nWalk;   // the walkers are part of the gallery's size
    const shares = local ? { green: 1, land: 0, tee: 0, rope: 0 } : hole.par >= 4 ? { green: 0.38, land: 0.25, tee: 0.11, rope: 0.26 } : { green: 0.5, land: 0, tee: 0.14, rope: 0.36 };
    const want = (z) => Math.round(NS * shares[z]);
    const edgeR = (ang) => { let r = 1; while (r < 70) { const s = hole.surface(gx + Math.sin(ang) * r, gz + Math.cos(ang) * r); if (s !== S.GREEN && s !== S.FRINGE) break; r += 0.6; } return r; };
    const edges = []; for (let i = 0; i < 48; i++) edges.push(edgeR(i / 48 * 6.2832));
    // seats behind the green: a short row of folding chairs at the bigger events (most at Augusta)
    const chairs = [], seatK = local || N < 100 ? 0 : hole.courseKey === 'augusta' ? 0.22 : 0.1;
    let seats = Math.round(N * shares.green * seatK), tries = 0;
    while (seats > 0 && tries++ < 400) {
      const i = Math.floor(rnd() * 48), ang = i / 48 * 6.2832; let rel = wrapA(ang - aang); if (Math.abs(rel) < 2.0) continue;
      const r = edges[i] + 6 + rnd() * 1.5, k = Math.min(seats, 2 + Math.floor(rnd() * 4)), tx = Math.cos(ang), tz = -Math.sin(ang);
      const P = []; for (let j = 0; j < k; j++) { const o = (j - (k - 1) / 2) * 0.72; P.push([gx + Math.sin(ang) * r + tx * o, gz + Math.cos(ang) * r + tz * o]); }
      if (!P.every((q) => ok(q[0], q[1]))) continue;
      for (const q of P) { const yaw = Math.atan2(pin.x - q[0], pin.z - q[1]); person(q[0], q[1], yaw, 'green', STYLE.seated, 0); chairs.push({ x: q[0], z: q[1], y: hole.height(q[0], q[1]), yaw }); }
      seats -= k;
    }
    for (const zone of ['green', 'land', 'tee', 'rope']) {
      const goal = want(zone); let n = out.filter((p) => p.zone === zone).length; tries = 0;
      while (n < goal && tries < goal * 14 + 40) {
        tries++;
        let x, z, fx, fz, max = goal - n, socK = 1;
        if (zone === 'green') {
          const i = Math.floor(rnd() * 48), ang = i / 48 * 6.2832 + (rnd() - 0.5) * 0.13;
          const rel = wrapA(ang - aang); if (Math.abs(rel) < 35 * D2R) continue;
          const behind = Math.abs(rel) > 2.2 ? 1 : 0, r = edges[i] + 6.5 + rnd() * 6 + (rnd() < 0.25 ? 2 + rnd() * 4 : 0) + behind * rnd() * 2;
          x = gx + Math.sin(ang) * r; z = gz + Math.cos(ang) * r; fx = pin.x; fz = pin.z;
        } else if (zone === 'land' || zone === 'rope') {
          const s = zone === 'land' ? 175 + rnd() * 85 : 20 + rnd() * Math.max(10, L - 45); if (s > L - (zone === 'land' ? 40 : 25)) { tries += 3; continue; }
          if (zone === 'rope' && s % 65 < 5) continue;   // a walkway gap every 65 m
          const p = hole.pointAtS(s), side = rnd() < 0.5 ? -1 : 1, front = rnd() < 0.55;
          // the front row lines the rope (singles and pairs, half turned to each other); others stand back in groups
          const off = ropeOff(hole, s) + 0.6 + (front ? rnd() * 0.3 : 1.1 + rnd() * 5.5);   // round 20: the rope's own line (ropeOff)
          if (front) { max = Math.min(max, 2); socK = 0.55; }
          x = p.x + p.nx * off * side; z = p.z + p.nz * off * side; fx = p.x; fz = p.z;
          // gate fix (Beta 1, Old Course 5): nobody stands in the tee shot's line: within 150 m of the tee, not within 22 deg of the
          // way the tee faces or of the way to the landing area (a line that bends near the tee put the rope's front row in front of it)
          if (Math.hypot(x, z) < 150) { const a = Math.atan2(x, z); if (Math.abs(wrapA(a - teeDir)) < 22 * D2R || Math.abs(wrapA(a - landDir)) < 22 * D2R) continue; }
        } else {
          const ang = teeDir + Math.PI + (rnd() * 2 - 1) * (Math.PI - 70 * D2R), r = 8 + rnd() * 8;
          x = Math.sin(ang) * r; z = Math.cos(ang) * r; fx = 0; fz = 0;
        }
        n += group(x, z, fx, fz, zone, Math.max(1, max), socK);
      }
    }
    // the gallery path: one side of the hole, 6 m behind the rope line; walkers use it (painted into the ground in makeCrowd)
    const path = [];
    // round 18: the walkers use the course's real cart paths where they run through this hole's rough (scenery `paths`)
    const cartRuns = !local && N >= 24 ? cartPathRuns(hole, (x, z) => { hole.centerInfo(x, z, ci); return ci.d < hole.obDist - 3 && ci.s > -10 && ci.s < L + 10 && hole.surface(x, z) === S.ROUGH; }) : [];
    out.cart = cartRuns.reduce((a, r) => a + r.length, 0) >= 15;
    if (out.cart) path.push(...cartRuns);
    if (!local && N >= 24 && !out.cart) {
      let best = null;
      for (const side of [-1, 1]) {
        const P = [];
        for (let s = Math.max(hole.fwStart || 0, 12); s < L - 22; s += 4) { const q = hole.pointAtS(s), off = ropeOff(hole, s) + 6.5, x = q.x + q.nx * off * side, z = q.z + q.nz * off * side; hole.centerInfo(x, z, ci); P.push({ x, z, ok: hole.surface(x, z) === S.ROUGH && ci.d < hole.obDist - 3 && !hole.treesNear(x, z).some((t) => Math.hypot(t.x - x, t.z - z) < (t.trunkR || 0.3) + 1.0) }); }
        const good = P.filter((q) => q.ok).length; if (!best || good > best.good) best = { P, good, side };
      }
      // runs of good points, at least 24 m long
      let run = [];
      for (const q of best.P.concat([{ ok: false }])) { if (q.ok) run.push([q.x, q.z]); else { if (run.length >= 7) path.push(run); run = []; } }
    }
    if (!local && N >= 24) {
      // walkers: about 8% of the gallery (at most 40), some on the path
      const nW = nWalk;
      for (let k = 0, t = 0; k < nW && path.length && t < nW * 6; t++) {
        const seg = path[Math.floor(rnd() * path.length)], u = rnd() * (seg.length - 1), i = Math.floor(u), f = u - i, a = seg[i], b = seg[Math.min(i + 1, seg.length - 1)];
        const x = a[0] + (b[0] - a[0]) * f + (rnd() - 0.5) * 1.4, z = a[1] + (b[1] - a[1]) * f + (rnd() - 0.5) * 1.4;
        if (near(x, z)) continue;
        const p = person(x, z, 0, 'walk', STYLE.walk, 0); p.walk = { seg, u, dir: rnd() < 0.5 ? -1 : 1, v: 1.05 + rnd() * 0.4, side: (rnd() - 0.5) * 1.4, wait: 0 }; k++;
      }
    }
    // shuffle once, so a lower drawn count thins the whole gallery evenly (SPEC section 3)
    for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); const t = out[i]; out[i] = out[j]; out[j] = t; }
    out.chairs = chairs; out.path = path;
    return out;
  }
  // round 20 (Taylor, Dec 27: "the pole doesn't look good and the whole rope system does look sloppy"): the gallery rope, redone.
  // The line runs ROPE.gap m outside the fairway's edge (at least 10 m from the centre line), smoothed along the hole (the most over
  // +-ROPE.smooth m, then the mean), so it no longer zig-zags with every bulge in the fairway; the front row of patrons and the gallery
  // path use the same line (ropeOff). Posts every ROPE.space m measured along the rope itself (even on curves), all ROPE.post m tall,
  // standing on the ground as drawn (the terrain's own triangles) and set ROPE.sink m into it. The rope hangs from just under each
  // post's top with the same sag on every span (ROPE.sag), the posts following the ground (lifted only where a hump would bring it closer than ROPE.clear),
  // drawn as a thin four-sided cord so it reads from any side. It stops before paths, roads, greens, fringes, tees, fairways, bunkers
  // and water (checked every metre along each span and ROPE.edge m either side), at the walkway gaps, and where the line doubles back
  // on a tight bend; a run of fewer than ROPE.minRun posts isn't built (no stray posts or one-span bits). Posts go through cullInst,
  // the rope through cullTiles (round 19)
  const ROPE = { gap: 10, gapMade: 9, space: 5, post: 0.95, top: 0.86, sink: 0.08, sag: 0.07, clear: 0.66, r: 0.016, edge: 1.1, smooth: 18, minRun: 3, pathPad: 1.0, walkGap: 65, walkW: 6 };
  const ropeOffC = new WeakMap();
  function ropeOff(hole, s) {
    let c = ropeOffC.get(hole);
    if (!c) {   // per metre along the hole: the fairway half-width (at least 10), its most over +-smooth, then the mean over +-smooth
      const L = Math.ceil(hole.len) + 60, raw = new Float32Array(L + 1), mx = new Float32Array(L + 1), R = ROPE.smooth;
      for (let i = 0; i <= L; i++) raw[i] = Math.max(hole.fwHalf(i - 30), 10);
      for (let i = 0; i <= L; i++) { let m = 0; for (let k = Math.max(0, i - R); k <= Math.min(L, i + R); k++) m = Math.max(m, raw[k]); mx[i] = m; }
      c = new Float32Array(L + 1);
      for (let i = 0; i <= L; i++) { let a = 0, n = 0; for (let k = Math.max(0, i - R); k <= Math.min(L, i + R); k++) { a += mx[k]; n++; } c[i] = a / n + (hole.real ? ROPE.gap : ROPE.gapMade); }
      ropeOffC.set(hole, c);
    }
    const f = clamp(s + 30, 0, c.length - 1), i = Math.min(c.length - 2, Math.floor(f));
    return lerp(c[i], c[i + 1], f - i);
  }
  // the ground as the terrain mesh draws it (buildTerrain's grid and triangles), for things that must sit on it before it's built
  function drawnGround(hole) {
    const b = hole.bounds, W = b.maxX - b.minX, D = b.maxZ - b.minZ, cell = Math.max(1.5, Math.sqrt(W * D / 72000));
    const nx = Math.ceil(W / cell), nz = Math.ceil(D / cell);
    const at = (i, j) => hole.height(Math.min(b.minX + i * cell, b.maxX), Math.min(b.minZ + j * cell, b.maxZ));
    return (x, z) => {
      const fx = (x - b.minX) / cell, fz = (z - b.minZ) / cell;
      if (fx < 1 || fz < 1 || fx > nx - 1 || fz > nz - 1) return hole.height(x, z);
      const i = Math.floor(fx), j = Math.floor(fz), tx = fx - i, tz = fz - j, a = at(i, j), bb = at(i + 1, j), c = at(i, j + 1), d = at(i + 1, j + 1);
      return tx + tz <= 1 ? a + (bb - a) * tx + (c - a) * tz : d + (c - d) * (1 - tx) + (bb - d) * (1 - tz);   // triangles (a, c, b) and (b, c, d)
    };
  }
  // the hole's cart paths and roads (scenery) as segments in the hole's frame, each with the clearance the rope keeps from it
  function pathSegs(hole) {
    const S = sceneryOf(hole), out = [];
    if (!S || !hole.real || !hole.real.frame) return out;
    const PS = S.pathStyle || {}, q = { x: 0, z: 0 }, add = (p, half) => {
      for (let i = 0; i + 3 < p.length; i += 2) { map2hole(hole, p[i], p[i + 1], q); const x0 = q.x, z0 = q.z; map2hole(hole, p[i + 2], p[i + 3], q); out.push([x0, z0, q.x, q.z, half + ROPE.pathPad]); }
    };
    for (const p of S.paths || []) if (p && p.length >= 4) add(p, (PS.w || 2.4) / 2);
    for (const R of S.roads || []) if (R && R.p && R.p.length >= 4) add(R.p, (R.w || 7) / 2);
    return out;
  }
  function buildRopes(hole, group) {
    const s0 = Math.max(hole.fwStart || 0, 25), s1 = hole.len - 22, gy = drawnGround(hole), segs = pathSegs(hole);
    const nearPath = (x, z) => {
      for (const g of segs) {
        const dx = g[2] - g[0], dz = g[3] - g[1], l2 = dx * dx + dz * dz || 1e-9, u = clamp(((x - g[0]) * dx + (z - g[1]) * dz) / l2, 0, 1);
        const ex = g[0] + dx * u - x, ez = g[1] + dz * u - z; if (ex * ex + ez * ez < g[4] * g[4]) return true;
      }
      return false;
    };
    const okAt = (x, z, nx, nz) => {
      for (const k of [0, -1, 1]) if (hole.surface(x + nx * ROPE.edge * k, z + nz * ROPE.edge * k) !== S.ROUGH) return false;
      return !nearPath(x, z);
    };
    const runs = [];
    for (const side of [-1, 1]) {
      // the line, densely (every 0.5 m down the hole), then posts every ROPE.space m measured along it (placed between samples)
      const D = [];
      for (let s = s0; s < s1; s += 0.5) {
        const p = hole.pointAtS(s), off = ropeOff(hole, s) * side;
        D.push({ x: p.x + p.nx * off, z: p.z + p.nz * off, nx: p.nx, nz: p.nz, gap: (s % ROPE.walkGap) < ROPE.walkW });
      }
      let run = [], acc = 0, prevD = null, dir = null;
      const flush = () => { if (run.length >= ROPE.minRun) runs.push(run); run = []; acc = 0; };
      for (const d of D) {
        const okd = !d.gap && okAt(d.x, d.z, d.nx, d.nz);
        let sx = 0, sz = 0, sl = 0;
        if (prevD) { sx = d.x - prevD.x; sz = d.z - prevD.z; sl = Math.hypot(sx, sz); }
        if (dir && sl > 1e-3 && (sx * dir[0] + sz * dir[1]) / sl < 0.5) flush();   // the line folds back on a tight bend
        if (sl > 1e-3) dir = [sx / sl, sz / sl];
        if (!okd) { flush(); prevD = d; continue; }
        if (!run.length) { run.push({ x: d.x, z: d.z }); acc = 0; prevD = d; continue; }
        if (acc + sl >= ROPE.space) {   // the post falls between the last sample and this one
          const u = (ROPE.space - acc) / sl; run.push({ x: lerp(prevD.x, d.x, u), z: lerp(prevD.z, d.z, u) }); acc = sl * (1 - u);
        } else acc += sl;
        prevD = d;
      }
      flush();
    }
    if (!runs.length) { CR.ropes = { posts: [], spans: [] }; return null; }
    const posts = [], spans = [];
    for (const run of runs) {
      for (const p of run) { p.g = gy(p.x, p.z); posts.push(p); }
      for (let i = 0; i + 1 < run.length; i++) spans.push([run[i], run[i + 1]]);
    }
    // posts: a tapered six-sided stake, its foot under the lowest corner of the ground round it
    const pg = new THREE.InstancedMesh(GEO.ropePost, matInst, posts.length); pg.name = 'ropePosts'; pg.frustumCulled = false;
    posts.forEach((q, i) => {
      const lo = Math.min(q.g, gy(q.x + 0.05, q.z), gy(q.x - 0.05, q.z), gy(q.x, q.z + 0.05), gy(q.x, q.z - 0.05));
      _obj.position.set(q.x, lo - ROPE.sink, q.z); _obj.rotation.set(0, 0, 0); _obj.scale.set(1, (q.g + ROPE.post - (lo - ROPE.sink)) / ROPE.post, 1); _obj.updateMatrix();
      pg.setMatrixAt(i, _obj.matrix); pg.setColorAt(i, tmpC.setHex(ROPE_POST_COL));
    });
    group.add(cullInst(pg));
    // the rope: per span SUB pieces; height = the straight line between the posts' rope heights less the same sag on every span,
    // lifted only where a hump would bring it under ROPE.clear; a four-sided cord (normals out from its axis), in 200 m tiles
    const SUB = 4, pos = [], nrm = [], idx = [], C = [], r = ROPE.r;
    for (const [a, b] of spans) {
      const P = [];
      for (let k = 0; k <= SUB; k++) {
        const u = k / SUB, x = lerp(a.x, b.x, u), z = lerp(a.z, b.z, u);
        P.push([x, Math.max(lerp(a.g, b.g, u) + ROPE.top - ROPE.sag * 4 * u * (1 - u), gy(x, z) + ROPE.clear), z]);   // lifted only over a hump
      }
      const tx = b.x - a.x, tz = b.z - a.z, tl = Math.hypot(tx, tz) || 1, sx = -tz / tl, sz = tx / tl;   // side direction (level)
      const ring = [[sx, 0, sz], [0, 1, 0], [-sx, 0, -sz], [0, -1, 0]], v0 = pos.length / 3;
      for (const p of P) for (const n of ring) { pos.push(p[0] + n[0] * r, p[1] + n[1] * r, p[2] + n[2] * r); nrm.push(n[0], n[1], n[2]); }
      for (let k = 0; k < SUB; k++) for (let j = 0; j < 4; j++) {
        const a0 = v0 + k * 4 + j, a1 = v0 + k * 4 + (j + 1) % 4, b0 = a0 + 4, b1 = a1 + 4;
        idx.push(a0, b0, a1, a1, b0, b1);
      }
      C.push(P);
    }
    const g2 = new THREE.BufferGeometry(); g2.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g2.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
    g2.setIndex(pos.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1));
    matRope.color.setHex(PALETTE.cream2);
    if (CULL.on) {
      let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const q of posts) { x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); z0 = Math.min(z0, q.z); z1 = Math.max(z1, q.z); }
      for (const m of cullTiles(g2, matRope, 200, { minX: x0 - 1, maxX: x1 + 1, minZ: z0 - 1, maxZ: z1 + 1 })) { m.name = 'ropeLine'; group.add(m); }
    } else { const m = new THREE.Mesh(g2, matRope); m.name = 'ropeLine'; m.frustumCulled = false; group.add(m); }
    CR.ropes = { posts: posts.map((q) => [q.x, q.g, q.z]), spans: C, top: ROPE.top, post: ROPE.post };   // for tests (rig20/ropes20.js)
    return pg;
  }
  function patronMesh(tpl, cap, mat) {
    const g2 = new THREE.BufferGeometry();
    g2.setAttribute('position', tpl.attributes.position); g2.setAttribute('normal', tpl.attributes.normal); g2.setAttribute('aRig', tpl.attributes.aRig);
    const at = (k, n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * n), n); g2.setAttribute(k, a); return a; };
    at('iCol0', 3); at('iCol1', 3); at('iCol2', 3); at('iCol3', 3); at('iMisc', 4); at('iMisc2', 4); at('iAct', 3);
    const m = new THREE.InstancedMesh(g2, mat, Math.max(1, cap)); m.frustumCulled = false; m.count = 0;
    return m;
  }
  function patronWrite(m, i, p, mat4) {
    const g2 = m.geometry, A = g2.attributes;
    m.setMatrixAt(i, mat4 || p.m);
    _pc.setHex(p.skin); A.iCol0.setXYZ(i, _pc.r, _pc.g, _pc.b);
    _pc.setHex(p.shirt); A.iCol1.setXYZ(i, _pc.r, _pc.g, _pc.b);
    _pc.setHex(p.pants); A.iCol2.setXYZ(i, _pc.r, _pc.g, _pc.b);
    _pc.setHex(p.hatC); A.iCol3.setXYZ(i, _pc.r, _pc.g, _pc.b);
    A.iMisc.setXYZW(i, p.seed, p.w, p.belly, p.hat); A.iMisc2.setXYZW(i, p.shorts, p.shoe, p.soc || 0, p.style || 0);
    if (p.act) A.iAct.setXYZ(i, p.act[0], p.act[1], p.act[2]); else A.iAct.setXYZ(i, 0, 0, 0);
  }
  function patronDirty(m) { const A = m.geometry.attributes; m.instanceMatrix.needsUpdate = true; for (const k of ['iCol0', 'iCol1', 'iCol2', 'iCol3', 'iMisc', 'iMisc2', 'iAct']) A[k].needsUpdate = true; }

  // called by buildWorld, before the course is painted (the patrons' soft shadows go into the ground)
  function makeCrowd(hole, group, shadows) {
    CR.list = []; CR.ropes = null; CR.far = CR.near = null; CR.n = CR.drawN = 0; CR.hole = hole; CR.paths = null; CR.walk = []; CR.nearSlot = new Map(); CR.nearIdx = []; CR.fixed.clear(); CR.aimKey = ''; CR.chain.length = 0;
    CROWD_U.uRA.value.x = -1; CROWD_U.uRB.value.x = -1; CROWD_U.uHush.value = 0; CROWD_U.uBall.value.w = 0; CR.ballW = 0; CR.hushT = 0;
    const size = crowdSizeFor(G.def, hole); CR.size = size;
    if (!size || crowdTier() <= 0) { setCrowdBed(); return; }
    const t0 = performance.now();
    const local = hole.courseKey === 'little-course';
    const L = placeCrowd(hole, size, local);
    CR.ms = performance.now() - t0;
    if (!L.length) { setCrowdBed(); return; }
    for (const p of L) {
      _pq.setFromAxisAngle(_pv.set(0, 1, 0), p.yaw); _ps.set(p.h, p.h, p.h); p.m = new THREE.Matrix4().compose(_pv.set(p.x, p.y, p.z), _pq, _ps);
      if (!p.walk) shadows.push({ x: p.x, z: p.z, h: (p.style === STYLE.seated ? 0.6 : 0.95) * p.h, r: 0.24 * p.w, e: 0.55, t: 0 });
    }
    CR.list = L; CR.n = L.length; CR.paths = L.path; CR.pathsCart = !!L.cart; CR.walk = [];
    L.forEach((p, i) => { if (p.walk) CR.walk.push(i); });
    if (L.chairs.length) {
      const ch = new THREE.InstancedMesh(GEO.chair, matInst, L.chairs.length); ch.frustumCulled = false;
      L.chairs.forEach((c, i) => { _obj.position.set(c.x, c.y, c.z); _obj.rotation.set(0, c.yaw, 0); _obj.scale.set(1, 1, 1); _obj.updateMatrix(); ch.setMatrixAt(i, _obj.matrix); ch.setColorAt(i, tmpC.setHex(i % 3 ? 0x3d6b4c : 0x23365a)); });
      group.add(ch);
    }
    const far = patronMesh(PAT.far, L.length, matPatronFar), near = patronMesh(PAT.near, 64, matPatronNear);
    L.forEach((p, i) => patronWrite(far, i, p)); patronDirty(far);
    CR.far = far; CR.near = near; group.add(far); group.add(near);
    // grid for the fore check (8 m cells)
    CR.grid = new Map(); L.forEach((p, i) => { const k = Math.floor(p.x / 8) * 65536 + Math.floor(p.z / 8); let a = CR.grid.get(k); if (!a) CR.grid.set(k, a = []); a.push(i); });
    if (size >= 100) buildRopes(hole, group);
    crowdCount(); CR.nearPos.set(1e9, 0, 0); CR.nearT = 0;
    setCrowdBed();
  }
  // how many are drawn: the tier (Full / Light) times the automatic step-down
  function crowdCount() {
    if (!CR.far) return;
    const t = crowdTier(); CR.drawN = Math.max(0, Math.min(CR.n, Math.round(CR.n * t * CR.auto)));
    CR.far.count = CR.drawN; CR.nearPos.set(1e9, 0, 0);
  }
  // the near set: the nearest (up to 64, 32 on Light) within 45 m of the camera, 4 times a second once the camera has moved 3 m
  function pickNear(force) {
    const far = CR.far, near = CR.near; if (!far || !near) return;
    const c = camera.position;
    if (!force && G.time - CR.nearT < 0.25) return;
    if (!force && (c.x - CR.nearPos.x) ** 2 + (c.z - CR.nearPos.z) ** 2 < 9) return;
    CR.nearT = G.time; CR.nearPos.copy(c);
    const cap = save.settings.crowd === 'light' ? 32 : 64, cand = [];
    for (let i = 0; i < CR.drawN; i++) { const p = CR.list[i], d = (p.x - c.x) ** 2 + (p.z - c.z) ** 2; if (d < 2025) cand.push([d, i]); }
    cand.sort((a, b) => a[0] - b[0]);
    const k = Math.min(cap, cand.length); CR.nearIdx = [];
    CR.nearSlot = new Map();
    for (let j = 0; j < k; j++) { const i = cand[j][1]; CR.nearIdx.push(i); CR.nearSlot.set(i, j); patronWrite(near, j, CR.list[i], CR.fixed.get(i)); }
    near.count = k; patronDirty(near);
    const R = k < cand.length ? Math.sqrt((cand[k - 1][0] + cand[k][0]) / 2) : 45;
    matPatronFar.userData.uNear.value.set(c.x, c.z, k ? R : 0, 1);
  }
  // keep-out round the resting ball (3.5 m) and the address camera's corridor (1.2 m): moved or hidden on the CPU, once a shot
  function crowdClear() {
    if (!CR.far) return;
    const b = G.ball, key = Math.round(b.x * 4) + ',' + Math.round(b.z * 4) + ',' + Math.round(G.aim * 40);
    if (key === CR.aimKey) return; CR.aimKey = key;
    const far = CR.far, dx = -Math.sin(addrYaw()), dz = -Math.cos(addrYaw()), back = 13;
    for (const i of CR.fixed.keys()) far.setMatrixAt(i, CR.list[i].m);
    CR.fixed.clear();
    for (let i = 0; i < CR.drawN; i++) {
      const p = CR.list[i], ex = p.x - b.x, ez = p.z - b.z, d = Math.hypot(ex, ez);
      if (d > 20 || p.walk) continue;
      const along = ex * dx + ez * dz, perp = Math.abs(ex * dz - ez * dx);
      if (along > -0.5 && along < back && perp < 1.4) { _ps.set(0.0001, 0.0001, 0.0001); _pq.setFromAxisAngle(_pv.set(0, 1, 0), p.yaw); CR.fixed.set(i, new THREE.Matrix4().compose(_pv.set(p.x, p.y, p.z), _pq, _ps)); }
      else if (d < 3.5) { const k = 3.5 / Math.max(d, 0.01); _pq.setFromAxisAngle(_pv.set(0, 1, 0), p.yaw); _ps.set(p.h, p.h, p.h); CR.fixed.set(i, new THREE.Matrix4().compose(_pv.set(b.x + ex * k, G.hole.height(b.x + ex * k, b.z + ez * k) - 0.03, b.z + ez * k), _pq, _ps)); }
    }
    for (const [i, m] of CR.fixed) far.setMatrixAt(i, m);
    far.instanceMatrix.needsUpdate = true; pickNear(true);
  }
  // a crowd-wide reaction at (x, z): within strongR full, fading to minStr by fadeR
  function crowdReact(clip, x, z, opt) {
    if (!CR.far || !CR.drawN) return;
    const o = opt || {}, A = CROWD_U.uRA.value, Ak = CROWD_U.uRAk.value;
    CROWD_U.uRB.value.copy(A); CROWD_U.uRBk.value.copy(Ak);
    A.set(CLIPS.indexOf(clip), shaderTime.value, x, z); Ak.set(o.r != null ? o.r : 12, o.fade != null ? o.fade : 40, o.min != null ? o.min : 0.25, 0);
    CR.last = { clip, x, z, t: G.time };
    if (o.then) CR.chain.push({ at: G.time + (CLIP_LEN[clip] || 2) - 0.25, clip: o.then, x, z, opt: Object.assign({}, o, { then: null }) });
    if (o.snd) crowdSound(o.snd, o.gain != null ? o.gain : 0.6, x, z, o.rise);
  }
  function crowdSound(name, gain, x, z, rise) {
    if (!CR.drawN) return null;
    const S2 = FEEL.sound.crowd, d = Math.hypot(camera.position.x - x, camera.position.z - z);
    const g = gain * S2.gain * clamp(25 / Math.max(d, 1), S2.distMin, 1) * clamp(0.35 + CR.drawN / 300, 0.35, 1);
    return Snd.crowd(name, g, d > 120 ? 1200 : 0, rise);
  }
  // the murmur bed: louder with the gallery, ducked at address
  function setCrowdBed() { CR.bed = CR.drawN ? FEEL.sound.crowd.murmur * (CR.hole && CR.hole.courseKey === 'augusta' ? 1.6 : 1) * clamp(CR.drawN / 260, 0.25, 1) : 0; Snd.crowdBed(CR.bed, 0.6); }

  // ---- shot hooks (SPEC section 4's reaction map)
  function crowdContact() {
    CR.contactT = G.time; CR.shotFore = false;
    if (!CR.drawN || !G.shot) return;
    const sh = G.shot, b = G.ball;
    if (sh.putt) return;
    const shp = sh.shape;
    if (shp === 'PURE') crowdReact('applaud', b.x, b.z, { r: 16, fade: 36, min: 0, snd: 'applause', gain: 0.55 });
    else if (shp === 'SLICE' || shp === 'HOOK') crowdReact('wince', b.x, b.z, { r: 14, fade: 30, min: 0, snd: 'ooh', gain: 0.35 });
    else crowdReact('clap', b.x, b.z, { r: 14, fade: 30, min: 0, snd: 'clap', gain: 0.4 });
  }
  function crowdEvent(e) {
    if (!CR.drawN || !G.shot) return;
    const b = G.ball;
    if (e.type === 'tree') { if (!G.shot.treeR) { G.shot.treeR = true; crowdReact('wince', b.x, b.z, { r: 18, fade: 40, min: 0, snd: 'ooh', gain: 0.4 }); } }
    else if (e.type === 'lip') { crowdReact('groan', b.x, b.z, { r: 16, fade: 45, min: 0.3, snd: 'aww', gain: 0.75 }); G.shot.lipR = true; }
    else if (e.type === 'water') crowdReact('groan', b.x, b.z, { r: 20, fade: 50, min: 0.2, snd: 'groan', gain: 0.6 });
    else if (e.type === 'bounce' && e.surf === S.SAND && !G.shot.sandR) { G.shot.sandR = true; crowdReact('groan', b.x, b.z, { r: 10, fade: 25, min: 0, snd: 'aww', gain: 0.3 }); }
  }
  // per frame in flight: a ball passing within 6 m of the gallery, low enough to worry them ("fore")
  function crowdFlight() {
    if (!CR.drawN || !G.shot || CR.shotFore) return;
    const b = G.ball; if (b.y - G.hole.height(b.x, b.z) > 9) return;
    const cx = Math.floor(b.x / 8), cz = Math.floor(b.z / 8);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const a = CR.grid.get((cx + i) * 65536 + cz + j); if (!a) continue;
      for (const k of a) { if (k >= CR.drawN) continue; const p = CR.list[k]; if ((p.x - b.x) ** 2 + (p.z - b.z) ** 2 < 36) { CR.shotFore = true; G.shot.fore = true; crowdReact('duck', b.x, b.z, { r: 6, fade: 8, min: 0, snd: 'gasp', gain: 0.6 }); return; } }
    }
  }
  // the putt heading for the cup: a rising "ooh" (its loudness follows closeness)
  function crowdPuttWatch() {
    if (!CR.drawN || !G.shot || !G.shot.putt || G.shot.oohR) return;
    const b = G.ball, h = G.hole, d = Math.hypot(b.x - h.pin.x, b.z - h.pin.z), v = Math.hypot(b.vx, b.vz);
    const start = Math.hypot(G.shot.sx - h.pin.x, G.shot.sz - h.pin.z);
    if (start > 3 && d < 1.6 && v > 0.25 && ((h.pin.x - b.x) * b.vx + (h.pin.z - b.z) * b.vz) > 0) { G.shot.oohR = true; CR.ooh = crowdSound('ooh', 0.5 * clamp(start / 8, 0.4, 1), h.pin.x, h.pin.z, 0.5); }
  }
  function crowdShotEnd(lie, stuck) {
    if (CR.ooh && G.ball.state !== 'holed') { CR.ooh.stop(0.2); CR.ooh = null; }
    if (!CR.drawN || !G.shot) return;
    const sh = G.shot, b = G.ball, h = G.hole;
    if (b.state === 'holed') return;   // the hole-out reaction comes from finishHole
    if (b.state === 'water') return;
    if (lie === S.OB) { crowdReact('wince', b.x, b.z, { r: 12, fade: 30, min: 0, snd: 'groan', gain: 0.3 }); return; }
    if (sh.putt) {
      const start = Math.hypot(sh.sx - h.pin.x, sh.sz - h.pin.z);
      if (sh.lipR) return;
      if (start < 1.6) crowdReact('groan', h.pin.x, h.pin.z, { r: 14, fade: 40, min: 0.3, snd: 'aww', gain: 0.5 });
      else if (sh.miss >= 2.5) crowdReact('wince', h.pin.x, h.pin.z, { r: 10, fade: 30, min: 0.15 });
      return;
    }
    const dPin = Math.hypot(b.x - h.pin.x, b.z - h.pin.z);
    if (lie === S.GREEN && sh.lie !== S.GREEN && dPin < 3) crowdReact('applaud', h.pin.x, h.pin.z, { r: 18, fade: 50, min: 0.3, snd: 'applause', gain: 0.8 });
    else if (lie === S.GREEN && sh.lie !== S.GREEN) crowdReact('clap', h.pin.x, h.pin.z, { r: 16, fade: 45, min: 0.25, snd: 'clap', gain: 0.5 });
    else if (lie === S.ROUGH && (sh.shape === 'SLICE' || sh.shape === 'HOOK' || sh.fore)) crowdReact('point', b.x, b.z, { r: 10, fade: 16, min: 0 });
  }
  function crowdHoled(score, rel, picked) {
    if (CR.ooh) { CR.ooh = null; }
    if (!CR.drawN || picked) return;
    const sh = G.shot, h = G.hole, long = sh && (!sh.putt || Math.hypot(sh.sx - h.pin.x, sh.sz - h.pin.z) >= 6);
    // round 30: the round's last hole gets a bigger hand (FEEL.sound.crowd.lastHole), and a par there is applause, not a polite clap
    const fin = !!(G.round && G.round.holes && G.scores.length >= G.round.holes.length), k = fin ? FEEL.sound.crowd.lastHole : 1;
    if (score === 1 || rel <= -2) crowdReact('cheer', h.pin.x, h.pin.z, { r: 400, fade: 500, min: 1, snd: 'cheer', gain: 1.15 * k, then: 'applaud' });
    else if (long) crowdReact('cheer', h.pin.x, h.pin.z, { r: 24, fade: 60, min: 0.35, snd: 'cheer', gain: 0.9 * k, then: 'applaud' });
    else if (rel === -1 || (fin && rel === 0)) crowdReact('applaud', h.pin.x, h.pin.z, { r: 20, fade: 50, min: 0.3, snd: 'applause', gain: (rel === -1 ? 0.75 : 0.6) * k });
    else if (rel === 0) crowdReact('clap', h.pin.x, h.pin.z, { r: 18, fade: 45, min: 0.25, snd: 'clap', gain: 0.55 });
  }

  // ---- per frame: hush, track, chained moves, the near set, the murmur, Augusta's far-off roars, the automatic step-down
  function updateCrowd(dt) {
    if (!CR.far) return;
    pBeg('crowd');
    const m = G.mode, atRest = m === 'aim' || m === 'swing' || m === 'impact';
    // round 17.1: the whole gallery hushes for the swing; at address only those within 40 m of the ball watch you
    const hushOn = m === 'swing' || m === 'impact' || (m === 'flight' && G.time - CR.contactT < 0.3);
    const U = CROWD_U.uHush; U.value = clamp(U.value + (hushOn ? dt / 0.35 : -dt / 0.3), 0, 1);
    const UA = CROWD_U.uAim.value; UA.w = clamp(UA.w + (atRest ? dt / 0.8 : -dt / 0.5), 0, 1); UA.x = G.ball.x; UA.y = G.ball.z; UA.z = 40;
    stepWalkers(dt);
    const tracking = m === 'flight' || (m === 'settle' && G.timer > 0.6);
    if (!G.crowdCam) CR.ballW = clamp(CR.ballW + (tracking ? dt / 0.3 : -dt / 0.8), 0, 1);   // round 17.2: held while the crowd cam looks
    const bv = CROWD_U.uBall.value; bv.set(G.ip.x != null ? ballMesh.position.x : G.ball.x, ballMesh.position.y, ballMesh.position.z, CR.ballW);
    for (let i = CR.chain.length - 1; i >= 0; i--) { const c = CR.chain[i]; if (G.time >= c.at) { CR.chain.splice(i, 1); crowdReact(c.clip, c.x, c.z, c.opt); } }
    if (atRest) crowdClear();
    pickNear(false);
    Snd.crowdBed(CR.bed * (atRest ? 0.15 : 1), atRest ? 0.25 : 0.5);
    if (CR.hole.courseKey === 'augusta' && (m === 'intro' || m === 'settle')) {
      if (!CR.roarT) CR.roarT = G.time + 20 + Math.random() * 40;
      if (G.time > CR.roarT) { CR.roarT = G.time + 45 + Math.random() * 75; Snd.crowd('cheer', 0.12 * FEEL.sound.crowd.gain, 700); }
    }
    // the step-down: read the frame cadence for 2 s, then if the smoothed frame time stays over 1.2x it for 3 s, thin the crowd
    const P = CR.pace, ms = dt * 1000;
    if (ms > 0 && ms < 200) {
      if (P.t < 2) { P.t += dt; P.n++; P.sum += ms; if (P.t >= 2) { P.cad = P.sum / P.n < 22 ? 16.7 : 33.3; P.sm = P.cad; } }
      else if (m !== 'menu' && m !== 'card' && !G.paused) {
        P.sm += (ms - P.sm) * 0.05;
        if (P.sm > 1.2 * P.cad) P.slow += dt; else P.slow = Math.max(0, P.slow - dt * 2);
        if (P.slow > 3 && CR.auto > 0.25) { CR.auto = CR.auto > 0.5 ? 0.5 : 0.25; P.slow = 0; crowdCount(); setCrowdBed(); CR.autoMsg = ' (auto)'; }
      }
    }
    pEnd('crowd');
  }
  // Pause -> Crowd: Full / Light / Off, mid-hole
  function crowdRebuild() {
    if (CR.far) { crowdCount(); if (!CR.drawN) CR.near.count = 0; setCrowdBed(); return; }
    if (save.settings.crowd === 'off' || !G.hole || !world.group) return;
    makeCrowd(G.hole, world.group, []); renderer.compile(scene, camera);
  }
  // round 17.1: walkers stroll the gallery path, stop and watch when you address the ball near them or the ball is in the air,
  // and turn back at the path's ends after a short wait
  const _wm = new THREE.Matrix4();
  function stepWalkers(dt) {
    if (!CR.walk.length || !CR.far) return;
    const U = CROWD_U, ax = U.uAim.value.x, az = U.uAim.value.y, b = G.ball;
    let dirtyF = false, dirtyN = false;
    for (const i of CR.walk) {
      if (i >= CR.drawN) continue;
      const p = CR.list[i], w = p.walk, seg = w.seg;
      const aimW = U.uAim.value.w * (1 - E.smoothstep(24, 40, Math.hypot(p.x - ax, p.z - az)));
      const att = Math.max(U.uHush.value, aimW, U.uBall.value.w), go = 1 - att;
      if (w.wait > 0) { w.wait -= dt; if (w.wait <= 0) w.dir = -w.dir; continue; }
      if (go < 0.02) continue;
      const i0 = Math.floor(w.u), a = seg[i0], c = seg[Math.min(i0 + 1, seg.length - 1)], L = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1;
      w.u += w.dir * w.v * go * dt / L;
      if (w.u <= 0 || w.u >= seg.length - 1) { w.u = clamp(w.u, 0, seg.length - 1.001); w.wait = 1 + Math.random() * 3; }
      const j = Math.floor(w.u), f = w.u - j, q0 = seg[j], q1 = seg[Math.min(j + 1, seg.length - 1)];
      const dx = q1[0] - q0[0], dz = q1[1] - q0[1], l = Math.hypot(dx, dz) || 1, nx = dz / l, nz = -dx / l;
      p.x = q0[0] + dx * f + nx * w.side; p.z = q0[1] + dz * f + nz * w.side; p.y = G.hole.height(p.x, p.z) - 0.03;
      p.yaw = Math.atan2(dx * w.dir, dz * w.dir);
      // never in the camera's line at address
      const ex = p.x - b.x, ez = p.z - b.z, yx = -Math.sin(addrYaw()), yz = -Math.cos(addrYaw()), al = ex * yx + ez * yz, pe = Math.abs(ex * yz - ez * yx);
      const hide = G.mode !== 'flight' && al > -0.5 && al < 13 && pe < 1.4;
      _pq.setFromAxisAngle(_pv.set(0, 1, 0), p.yaw); const k = hide ? 0.0001 : p.h; _ps.set(k, k, k); p.m.compose(_pv.set(p.x, p.y, p.z), _pq, _ps);
      CR.far.setMatrixAt(i, p.m); dirtyF = true;
      const sl = CR.nearSlot.get(i); if (sl != null) { CR.near.setMatrixAt(sl, p.m); dirtyN = true; }
    }
    if (dirtyF) CR.far.instanceMatrix.needsUpdate = true;
    if (dirtyN) CR.near.instanceMatrix.needsUpdate = true;
  }
  function crowdHoleStart() { CR.pace.t = 0; CR.pace.n = 0; CR.pace.sum = 0; CR.pace.slow = 0; CR.roarT = 0; Bub.holeStart(); }

  /* ---- speech bubbles (patrons SPEC section 6; pacing from the crowd bank's pacing.json) ---- */
  const Bub = (() => {
    const bank = window.CrowdBank || null;
    const S0 = { count: 0, per: 6, holeN: 0, holeBig: false, lastT: -99, lastStroke: -9, stroke: 0, events: 0, idleDone: false, shown: new Set(), introDone: false, plan: null };
    // round 20 (Taylor, Dec 27: "roughly every other hole... randomized"): which holes get a line, one hole of each pair (1-2, 3-4, ...),
    // picked by a generator seeded with the round, so it's never every hole and never more than two quiet holes in a row; a 9th or
    // 18th odd hole out gets one half the time. On a chatter hole one ordinary line comes, at the first moment that draws one (the
    // chance is raised: PLAN.k x the bank's, at least PLAN.min) or, failing that, at the hole-out. Big moments (BIG) speak on any hole.
    // Readability: a line holds the settle and hole-out timers until it has been read (readT by its length), a tap during the settle
    // brings a waiting line forward instead of dropping it, and a tap only closes a line once readT has passed
    const PLAN = { k: 2.5, min: 0.35 }, readT = (t) => clamp(0.9 + 0.045 * t.length, 1.4, 2.4), showT = (t) => clamp(1.6 + 0.05 * t.length, 2.2, 3.6);
    function makePlan(n) {
      let h = 2166136261; for (const ch of String((G.def && G.def.seed) || 'q') + '|' + ((save.stats && save.stats.rounds) || 0)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
      const r = E.mulberry32(h), plan = [];
      for (let i = 0; i < n; i += 2) { if (i + 1 < n) { const a = r() < 0.5; plan.push(a, !a); } else plan.push(r() < 0.5); }
      return plan;
    }
    const chatterHole = () => !!(st.plan && st.plan[G.holeIdx || 0]);
    let st = Object.assign({}, S0), cur = [], queue = [];
    const BIG = new Set(['hio', 'eagle', 'chip_in', 'putt_long_made']);
    const why = {};   // the last speaker search, for tests
    function layers(key) {
      if (!bank || !CR.hole) return [];
      const ck = CR.hole.courseKey, map = bank.map[ck] || {}, C = map.course ? bank.courses[map.course] : null, R = map.region ? bank.regions[map.region] : null;
      const hn = String((G.holeIdx || 0) + 1);
      return [[C && C.holes[hn] && C.holes[hn][key], 4, true], [C && C.pools[key], 2.5], [R && R[key], 1.5], [bank.base[key], 1]].filter((l) => l[0] && l[0].length);
    }
    const txt = (x) => (typeof x === 'string' ? x : x[0]), tagsOf = (x) => (typeof x === 'string' ? '' : x[1] || '');
    function pick(key, big) {
      const Ls = layers(key); if (!Ls.length) return null;
      const seen = new Set(save.crowdSeen || []), holeMatch = Ls.some((l) => l[2]);
      const usable = (x, ignoreSeen) => {
        const t = txt(x), tg = tagsOf(x);
        if (st.shown.has(t) || (!ignoreSeen && seen.has(t))) return false;
        if (tg.indexOf('strong') >= 0 && !big && !holeMatch) return false;
        if (tg.indexOf('event') >= 0 && st.events >= 3) return false;
        return true;
      };
      for (const ign of [false, true]) {
        const opts = Ls.map((l) => [l[0].filter((x) => usable(x, ign)), l[1]]).filter((l) => l[0].length);
        if (!opts.length) continue;
        let tot = 0; for (const o of opts) tot += o[1];
        let r = Math.random() * tot, L = opts[0]; for (const o of opts) { r -= o[1]; if (r <= 0) { L = o; break; } }
        return L[0][Math.floor(Math.random() * L[0].length)];
      }
      return null;
    }
    // round 17.2: Patron chatter is 'cam' (the crowd cam: a quick cut to the patron who speaks), 'bubbles' (round 17's) or 'off'
    function mode() { const c = save.settings.chatter; return c === false || c === 'off' ? 'off' : c === 'bubbles' ? 'bubbles' : 'cam'; }
    function on() { return !!bank && mode() !== 'off' && CR.drawN > 0; }
    // offer a moment: key from the stroke's priority list, then the chance, budget and spacing rules decide
    function offer(key, opt) {
      if (!key || !on()) return false;
      const o = opt || {}, big = BIG.has(key), P = bank.chance;
      if (o.force) { const line = pick(key, true); if (line) queue.push({ at: G.time + (o.delay || 0), line, key, big: true, two: o.two }); return !!line; }   // tests
      if (!big && (!chatterHole() || st.holeN >= 1)) return false;   // round 20: one ordinary line on a chatter hole (PLAN)
      if (st.holeN >= 2) return false;
      // the crowd cam cuts only after a shot (never in the flyover or at address), at most once a hole but for a big moment
      if (mode() === 'cam' && (key === 'intro' || key === 'idle' || (st.camN >= 1 && !big))) return false;
      if (!big && G.time - st.lastT < 12) return false;
      if (!big && o.stroke && !o.last && st.lastStroke === st.stroke - 1) return false;
      let ch = (o.first ? P.first_hole_intro : P[key]) || 0;
      if (!big && key !== 'intro' && key !== 'idle') ch = o.last ? 1 : Math.max(PLAN.min, Math.min(1, ch * PLAN.k));   // round 20: a chatter hole speaks
      if (Math.random() >= ch) return false;
      const line = pick(key, big); if (!line) return false;
      queue.push({ at: G.time + (mode() === 'cam' ? Math.min(o.delay != null ? o.delay : 0.4, o.holed ? 1.0 : 0.6) : (o.delay != null ? o.delay : 0.4)), line, key, big, two: (key === 'hio' || key === 'eagle') });
      return true;
    }
    // stroke keys (pacing.json which_key), read once the ball settles
    function strokeKey(sh, lie, b, h) {
      if (!sh) return '';
      const calls = sh.calls || [], has = (k) => calls.indexOf(k) >= 0;
      if (sh.putt) {
        if (b.state === 'holed') return '';
        if (sh.lipR || b.lipped || b.hung) return 'lipout';   // round 20: or it hung on the lip and stayed out
        if (has('longPutt')) return 'putt_long';
        if (has('shortPutt')) return 'putt_short';
        return '';
      }
      if (b.state === 'water') return 'water';
      if (lie === S.OB) return 'ob';
      if (sh.fore) return 'fore';
      if (has('wild')) return 'wild';
      if (sh.tree) return 'tree';
      if (has('stuck')) return 'stuck';
      if (lie === S.SAND) return 'bunker';
      for (const [c, k] of [['yank', 'yank'], ['slice', 'slice'], ['hook', 'hook'], ['fat', 'fat'], ['thin', 'thin'], ['longDrive', 'long_drive'], ['pure', 'pure']]) if (has(c)) return k;
      const dFrom = Math.hypot(sh.sx - h.pin.x, sh.sz - h.pin.z);
      if (sh.lie !== S.TEE && sh.lie !== S.GREEN && dFrom <= (sh.reach || 0) * 1.15) return lie === S.GREEN ? 'green_hit' : 'green_miss';
      if (sh.lie === S.TEE && h.par >= 4) return lie === S.FAIRWAY ? 'fairway' : lie === S.ROUGH ? 'rough' : '';
      return '';
    }
    function shotEnd(lie) {
      st.stroke++; st.holdT = 0;
      if (!on()) return;
      const sh = G.shot, key = strokeKey(sh, lie, G.ball, G.hole);
      if (key && offer(key, { stroke: true, callout: sh && sh.calls && sh.calls.length > 0, delay: sh && sh.calls && sh.calls.length ? 1.2 : 0.4 })) st.lastStroke = st.stroke;
    }
    function holed(score, rel) {
      st.stroke++; st.holdT = 0;
      if (!on()) return;
      const sh = G.shot, h = G.hole;
      let k = '';
      if (score === 1) k = 'hio';
      else if (sh && !sh.putt) k = 'chip_in';
      else if (sh && Math.hypot(sh.sx - h.pin.x, sh.sz - h.pin.z) >= 6) k = 'putt_long_made';
      else k = 'putt_made';
      if (score !== 1 && rel <= -2) k = 'eagle';
      else if (k === 'putt_made' && rel === -1) k = 'birdie';
      else if (k === 'putt_made' && rel >= 2) k = 'double';
      if (offer(k, { stroke: true, delay: 0.7, holed: true, last: true })) { st.lastStroke = st.stroke; return; }
      // round 20: a chatter hole still without its line takes the score's (the stroke-spacing rule doesn't apply to the last chance)
      const sk = rel === 0 ? 'par' : rel === 1 ? 'bogey' : rel >= 2 ? 'double' : rel === -1 ? 'birdie' : '';
      if (sk && sk !== k && (st.lastStroke !== st.stroke - 1 || (chatterHole() && !st.holeN))) { if (offer(sk, { delay: 0.9, holed: true, last: true })) st.lastStroke = st.stroke; }
    }
    function holeStart() {
      if (G.holeIdx === 0 || !st.roundKey || st.roundKey !== (G.def && G.def.seed)) { st = Object.assign({}, S0, { shown: new Set(), roundKey: G.def && G.def.seed }); st.plan = makePlan(G.round ? G.round.holes.length : 18); st.per = st.plan.filter(Boolean).length; }
      st.holeN = 0; st.camN = 0; st.idleDone = false; st.introDone = false; st.aimT = 0; queue.length = 0; cur.length = 0; camEnd();
    }
    function remember(t) { const a = save.crowdSeen || (save.crowdSeen = []); a.push(t); if (a.length > 120) a.splice(0, a.length - 120); }
    // who speaks: a visible patron's head inside the safe band, clear of the ball and the distance label, nearest first
    function bandTop() {
      let y = safeTop() + 166;
      for (const id of ['toast', 'banner']) { const e = $(id); if (e && e.classList.contains('show')) { const r = e.getBoundingClientRect(); if (r.height > 0 && r.height < VH * 0.4 && r.top < VH * 0.5) y = Math.max(y, r.bottom + 8); } }
      return y;
    }
    // ---- round 26 (Taylor: "sometimes it like pops up over their head, like overlapping the person ... a little bit cleaner, a
    // little bit more polished"; earlier: next to the people): the bubble sits BESIDE the speaker's head, comic style, never over
    // their head or body. figAt gives the speaker's figure on screen: the head top (1.78 h), the mouth (1.58 h) and a hull that
    // takes in the arms (a cheer raises the hands to about 2.05 h and 0.5 h out; a point keeps them within 0.32 h). fits tries
    // the side of the head toward the screen's middle, then the other side (each in the normal box, then a narrower, taller one),
    // then above the hull with a clear gap, and scores them by order, by other patrons' heads covered and by how far the box had
    // to move from its ideal spot; the side once chosen is kept while it still fits (no jumping), and draw eases the box's offset
    // from the head so a clamp never snaps it
    const _h = new V3();
    function headAt(p) { _h.set(p.x, p.y + 1.78 * p.h, p.z).project(camera); return _h.z < 1 && _h.z > -1 ? [(_h.x * 0.5 + 0.5) * VW, (0.5 - _h.y * 0.5) * VH] : null; }
    const shown = (p) => { const e = p.m && p.m.elements; return !e || e[0] * e[0] + e[1] * e[1] + e[2] * e[2] > 1e-4; };   // not hidden out of the address line
    function figAt(p, big) {
      _h.set(p.x, p.y + 1.78 * p.h, p.z).applyMatrix4(camera.matrixWorldInverse); const dep = -_h.z; if (dep < 0.05) return null;
      _h.applyMatrix4(camera.projectionMatrix); if (!(_h.z < 1 && _h.z > -1)) return null;
      const hx = (_h.x * 0.5 + 0.5) * VW, hy = (0.5 - _h.y * 0.5) * VH, s = p.h * VH / (2 * Math.tan(camera.fov * D2R / 2) * dep);   // px a model metre
      const hw = Math.max(3, (big ? 0.5 : 0.32) * s);
      return { hx, hy, s, my: hy + 0.2 * s, x0: hx - hw, x1: hx + hw, y0: hy - Math.max(2, (big ? 0.28 : 0.05) * s), y1: hy + 1.78 * s };
    }
    // other patrons' heads on screen (for the score), the speaker left out
    function headsNear(except) {
      const out = [], c = camera.position;
      for (let i = 0; i < CR.drawN; i++) { if (i === except || CR.fixed.has(i)) continue; const p = CR.list[i]; if ((p.x - c.x) ** 2 + (p.z - c.z) ** 2 > 4900 || !shown(p)) continue; const hp = headAt(p); if (hp && hp[0] > -20 && hp[0] < VW + 20 && hp[1] > -20 && hp[1] < VH + 20) out.push(hp); }
      return out;
    }
    function fits(F, lays, avoid, cam, keep, heads) {
      const top = bandTop(), bot = VH - safeBottom() - 90;
      if (!F || F.hx < 12 || F.hx > VW - 12 || F.hy > bot || F.hy < 0) return null;
      const bs = cam ? null : ballScreen(); if (bs && Math.hypot(bs[0] - F.hx, bs[1] - F.hy) < 60) return null;
      const dl = cam ? null : G.distLabel, gx = clamp(0.04 * F.s, 6, 12);
      const ok = (x, y, w, h) => {
        if (x < 12 || x + w > VW - 12 || y < top || y + h > bot) return false;
        if (x < F.x1 + 2 && x + w > F.x0 - 2 && y < F.y1 + 2 && y + h > F.y0 - 2) return false;   // the speaker
        for (const a of avoid) if (x < a.x + a.w + 6 && x + w + 6 > a.x && y < a.y + a.h + 6 && y + h + 6 > a.y) return false;
        // the ball clear of the box and of the tail's reach to the head; the distance label clear of the box
        if (bs && bs[0] > Math.min(x, F.hx) - 24 && bs[0] < Math.max(x + w, F.hx) + 24 && bs[1] > Math.min(y, F.hy) - 24 && bs[1] < Math.max(y + h, F.my) + 24) return false;
        if (dl && dl.x != null && dl.box && dl.box[0] < x + w + 12 && dl.box[2] > x - 12 && dl.box[1] < y + h + 12 && dl.box[3] > y - 12) return false;
        return true;
      };
      const tryKind = (kind, Ls) => {
        if (kind === 'above') {
          const L = Ls[0], w = L.w, h = L.h, x = clamp(F.hx - w / 2, 12, VW - 12 - w), y = F.y0 - 8 - h;
          return ok(x, y, w, h) ? { x, y, kind, lay: L, shift: Math.abs(x - (F.hx - w / 2)) } : null;
        }
        for (const L of Ls) {
          const w = L.w, h = L.h, x = kind === 'R' ? F.x1 + gx : F.x0 - gx - w, y0 = F.hy - 0.6 * h, y = clamp(y0, top, bot - h);
          if (Math.abs(y - y0) > 120) continue;
          if (ok(x, y, w, h)) return { x, y, kind, lay: L, shift: Math.abs(y - y0) };
        }
        return null;
      };
      if (keep) { const r = tryKind(keep.kind, [keep.lay]); if (r) return r; }
      const order = F.hx < VW / 2 ? ['R', 'L', 'above'] : ['L', 'R', 'above'];
      let best = null, bsc = 1e9;
      order.forEach((k, o) => {
        const r = tryKind(k, k === 'above' ? [lays[0]] : lays); if (!r) return;
        let n = 0; if (heads) for (const hp of heads) if (hp[0] > r.x - 2 && hp[0] < r.x + r.lay.w + 2 && hp[1] > r.y - 2 && hp[1] < r.y + r.lay.h + 6) n++;
        const sc = o + 1.5 * Math.min(n, 4) + r.shift / 80 + (r.lay !== lays[0] ? 0.3 : 0);
        if (sc < bsc) { bsc = sc; best = r; }
      });
      return best;
    }
    // the box for a line: the normal one (lines up to 150 px, two at most, as before) and a narrower one for beside a big head
    // (up to 106 px a line, four lines at most; null when a word won't fit)
    function layout(line, maxW, maxL) {
      fx.font = '600 13px Barlow, Archivo, system-ui, sans-serif';
      const words = line.split(' '), lines = []; let s = '';
      for (const w of words) { const t = s ? s + ' ' + w : w; if (fx.measureText(t).width > (maxW || 150) && s) { lines.push(s); s = w; } else s = t; }
      if (s) lines.push(s);
      if (maxL && (lines.length > maxL || Math.max(...lines.map((t) => fx.measureText(t).width)) > maxW + 8)) return null;
      const L = lines.slice(0, maxL || 2), w = Math.min(168, Math.ceil(Math.max(...L.map((t) => fx.measureText(t).width))) + 18), h = L.length * 16 + 12;
      return { lines: L, w, h };
    }
    function lays(line) { const a = layout(line), b = layout(line, 106, 4); return b && b.w < a.w - 20 ? [a, b] : [a]; }
    function speak(q, only) {
      if (G.mode === 'swing' || G.paused || G.mode === 'card' || G.mode === 'menu' || !CR.drawN) return false;
      if (st.shown.has(txt(q.line))) { q.line = pick(q.key, q.big); if (!q.line) return false; }   // picked earlier, shown since
      why.head = 0; why.fit = 0; why.tries = (why.tries || 0) + 1;
      camera.updateMatrixWorld();
      const Ls = lays(txt(q.line)), lay = Ls[0], avoid = cur.map((c) => c.box).filter(Boolean), c = camera.position, cand = [], big = !!q.big;
      const half = q.second && cur.length ? (cur[cur.length - 1].hx < VW / 2 ? 1 : -1) : 0;
      for (let i = 0; i < CR.drawN; i++) {
        if (CR.fixed.has(i) || (only != null && i !== only)) continue;
        const p = CR.list[i], d = (p.x - c.x) ** 2 + (p.z - c.z) ** 2; if (d > 4900 || (d < 9 && only == null)) continue;
        if (!shown(p)) continue;   // round 26: hidden out of the address line
        const F = figAt(p, big); if (!F) { why.head++; continue; }
        if (half && (F.hx - VW / 2) * half < 0) continue;
        const f = fits(F, Ls, avoid, !!G.crowdCam); if (!f) { why.fit++; why.last = [Math.round(F.hx), Math.round(F.hy)]; continue; }
        cand.push([d, i, F, f]);
      }
      if (!cand.length && only != null) return false;
      if (!cand.length) {
        // the hole-out camera looks down at the cup with the gallery out of frame: a voice from the gallery, at the screen's
        // side toward the nearest patron, its tail pointing off the edge (only for the hole's own moments, never at address)
        if (G.mode !== 'holed') return false;
        let bi = -1, bd = 1e18; for (let i = 0; i < CR.drawN; i++) { const p = CR.list[i], d = (p.x - c.x) ** 2 + (p.z - c.z) ** 2; if (d < bd) { bd = d; bi = i; } }
        if (bi < 0 || bd > 6400) return false;
        const p = CR.list[bi]; _h.set(p.x - c.x, 0, p.z - c.z); const rt = new V3().setFromMatrixColumn(camera.matrixWorld, 0);
        let side = _h.dot(rt) >= 0 ? 1 : -1; if (half) side = half;
        const top = bandTop() + 6 + (avoid.length ? avoid[avoid.length - 1].h + 10 : 0), x0 = side > 0 ? VW - 14 - lay.w : 14;
        if (top + lay.h > VH - safeBottom() - 90) return false;
        cand.push([bd, bi, null, { x: x0, y: top, edge: side }]);
      }
      cand.sort((a, b) => a[0] - b[0]);
      const [, i, F] = cand[Math.floor(Math.random() * Math.min(3, cand.length))], t = txt(q.line), p = CR.list[i];
      // round 26: for the one who speaks, the spot is chosen again with the other patrons' heads counted (the cheapest first)
      let f = cand.find((x) => x[1] === i)[3]; if (F) f = fits(F, Ls, avoid, !!G.crowdCam, null, headsNear(i)) || f;
      const L = f.lay || lay, dur = showT(t);   // round 20: longer for longer lines (it was min(3.2, 1.6 + 0.04 x length))
      cur.push({ t0: G.time, dur, read: readT(t), i, big, lay: L, kind: f.kind || null, hx: F ? F.hx : f.x + (f.edge > 0 ? L.w : 0), hy: F ? F.hy : null, F, edge: f.edge || 0, box: { x: f.x, y: f.y, w: L.w, h: L.h }, ox: F ? f.x - F.hx : 0, oy: F ? f.y - F.hy : 0, lt: G.time, pop: G.time, out: null });
      st.shown.add(t); remember(t); st.count++; st.holeN++; st.lastT = G.time; if (tagsOf(q.line).indexOf('event') >= 0) st.events++;
      p.act = [CLIPS.indexOf(q.big ? 'cheer' : 'point'), shaderTime.value, 1];
      const j = CR.nearIdx.indexOf(i); if (j >= 0) { CR.near.geometry.attributes.iAct.setXYZ(j, p.act[0], p.act[1], 1); CR.near.geometry.attributes.iAct.needsUpdate = true; }
      if (q.two) queue.push({ at: G.time + 0.5, line: pick(q.key, true) || null, key: q.key, big: true, second: true });
      return true;
    }
    function step() {
      if (!on()) { cur.length = 0; queue.length = 0; if (G.crowdCam) camEnd(); return; }
      const cm = mode() === 'cam';
      for (let k = queue.length - 1; k >= 0; k--) {
        const q = queue[k]; if (G.time < q.at) continue;
        if (cm && !q.second && !G.crowdCam) { if (G.mode === 'settle' || G.mode === 'holed') { if (q.line && !camStart(q)) speak(q); } queue.splice(k, 1); continue; }   // speak(q): no clear patron to cut to
        if (cm && !q.second && G.crowdCam) continue;   // one cut at a time
        queue.splice(k, 1); if (q.line) speak(q);
      }
      if (G.crowdCam) camStep();
      // intro: during the hole flyover, after the HOLE banner
      if (G.mode === 'intro' && !st.introDone && G.timer > 2.2) { st.introDone = true; offer('intro', { first: G.holeIdx === 0, delay: 0 }); }
      // idle: sitting at address, no touch for 6 s, 25 s since the last bubble, once a hole
      if (G.mode === 'aim' && !G.press && !G.aimDrag) { st.aimT = (st.aimT || 0) + G.lastDt; if (!st.idleDone && st.aimT > 6 && G.time - st.lastT > 25) { st.idleDone = true; offer('idle', { delay: 0 }); } }
      else st.aimT = 0;
    }
    // ---- round 17.2: the crowd cam. A cut to a patron near the action (the ball after a shot, the cup at a hole-out), the
    // bubble by their head, then a cut back; the settle or hole-out timer waits meanwhile. A tap skips it
    function camStart(q) {
      const h = G.hole, b = G.ball, spot = G.mode === 'holed' ? h.pin : b, c = [];
      for (let i = 0; i < CR.drawN; i++) { const p = CR.list[i]; if (p.walk || CR.fixed.has(i)) continue; const d = Math.hypot(p.x - spot.x, p.z - spot.z); if (d < 60) c.push([d, i]); }
      c.sort((a, b2) => a[0] - b2[0]);
      for (const [, i] of c.slice(0, 14).sort(() => Math.random() - 0.5)) {
        const p = CR.list[i], yaw = p.yaw + (p.soc || 0) * (1 - CR.ballW), fx2 = Math.sin(yaw), fz2 = Math.cos(yaw), rx = fz2, rz = -fx2;
        const D = 4.3, cx = p.x + fx2 * D + rx * 0.9, cz = p.z + fz2 * D + rz * 0.9;
        // a clear view: nobody within 0.6 m of the line from the camera to them, and the camera on open ground
        let clear = h.surface(cx, cz) !== S.WATER;
        for (let j = 0; clear && j < CR.drawN; j++) { if (j === i) continue; const o = CR.list[j], ox = o.x - cx, oz = o.z - cz, L2 = (p.x - cx) ** 2 + (p.z - cz) ** 2; if (ox * ox + oz * oz < 1.4) { clear = false; break; } if (ox * ox + oz * oz > L2 + 4) continue; const t = clamp((ox * (p.x - cx) + oz * (p.z - cz)) / L2, 0, 1); if (Math.hypot(ox - (p.x - cx) * t, oz - (p.z - cz) * t) < 0.6) clear = false; }
        for (const t of h.treesNear(cx, cz)) if (Math.hypot(t.x - cx, t.z - cz) < (t.trunkR || 0.3) + 0.8) clear = false;
        if (!clear) continue;
        const gy = Math.max(h.height(cx, cz), p.y);
        G.freeCam = { pos: new V3(cx, gy + 1.75, cz), look: new V3(p.x - rx * 0.2, p.y + 1.25 * p.h, p.z - rz * 0.2) };
        G.crowdCam = { i, q, t0: G.time, talk: false };
        CR.nearT = -1; CR.nearPos.set(1e9, 0, 0); st.camN = (st.camN || 0) + 1;
        showHUD(false);   // the shot label and the hole banner stay up over the cut
        return true;
      }
      return false;
    }
    function camStep() {
      const cc = G.crowdCam;
      if (!cc.talk && G.time - cc.t0 > 0.06) { cc.talk = true; if (!speak(cc.q, cc.i)) { camEnd(); return; } }
      if (cc.talk && !cur.length && !queue.some((q) => q.second)) camEnd();
      else if (G.time - cc.t0 > 6) camEnd();
    }
    function camEnd() { if (!G.crowdCam) return; G.crowdCam = null; G.freeCam = null; cur.length = 0; queue.length = 0; CR.nearT = -1; CR.nearPos.set(1e9, 0, 0); if (G.mode === 'settle' || G.mode === 'holed') showHUD(true); }
    function skip() { for (const c of cur) if (!c.out) c.out = G.time; camEnd(); }
    // round 20: a tap closes a line only once it has been up readT s; sooner, it closes as soon as that has passed
    function tap() {
      const young = cur.filter((c) => !c.out && G.time - c.t0 < c.read);
      if (!young.length && !(G.crowdCam && !G.crowdCam.talk)) { skip(); return; }
      for (const c of cur) if (!c.out) c.dur = Math.min(c.dur, c.read);
    }
    // round 20: the settle / hole-out wait holds while a line waits to be shown or hasn't been read yet (at most 7 s)
    function holds() {
      if (!on() || G.paused) return false;
      if (G.mode !== 'settle' && G.mode !== 'holed') { st.holdT = 0; return false; }
      st.holdT = (st.holdT || 0) + (G.lastDt || 0); if (st.holdT > 7) return false;
      return queue.some((q) => q.line && !q.second) || cur.some((c) => !c.out && G.time - c.t0 < c.read);
    }
    function hurry() { for (const q of queue) if (q.at > G.time) q.at = G.time; }
    function swingStart() { for (const c of cur) if (!c.out) c.out = G.time - 0.1; queue.length = 0; }
    // career round (Taylor, Dec 27): a tap or a held thumb no longer clears a line; a small Skip pill sits by the newest line, and
    // only the pill skips (lines still leave on their own time)
    const pill = { el: null, x: -1, y: -1, on: false };
    function pillSync() {
      const el = pill.el || (pill.el = $('lineSkip')); if (!el) return;
      let top = null; for (let k = 0; k < cur.length; k++) if (!cur[k].out && cur[k].box) top = cur[k];
      const want = !!top && !G.paused && !CUT.on && !!G.hole && G.mode !== 'menu' && G.mode !== 'card' && G.mode !== 'cut';
      if (want) {
        const B = top.box, w = 74, h = 30;   // round 26: under the box's outer end (away from the speaker)
        let x = G.crowdCam ? VW - w - 16 : clamp(top.kind === 'L' ? Math.min(B.x, B.x + B.w - w) : top.kind === 'R' ? Math.max(B.x, B.x + B.w - w) : B.x + B.w - w, 8, VW - w - 8), y = G.crowdCam ? VH - h - Math.max(24, safeBottom() + 12) : B.y + B.h + 10;
        if (!G.crowdCam && y + h > VH - safeBottom() - 8) y = Math.max(8, B.y - h - 8);
        x = Math.round(x); y = Math.round(y);
        if (x !== pill.x || y !== pill.y) { pill.x = x; pill.y = y; el.style.left = x + 'px'; el.style.top = y + 'px'; }
      }
      if (want !== pill.on) { pill.on = want; el.classList.toggle('on', want); }
    }
    // round 26: the tail, from the box's edge nearest the speaker's mouth toward it, ending just off the speaker's face
    // (min 7 px, max 110 px); base on the bottom edge by the inner corner when the mouth is lower than the box, else on the side
    function tailOf(c, B) {
      const F = c.F; if (!F) return null;
      const mx = F.hx, my = F.my; let bx, by, ex = 1, ey = 0;
      if (my > B.y + B.h - 6) { bx = clamp(mx, B.x + 16, B.x + B.w - 16); by = B.y + B.h - 1; }
      else if (my < B.y + 6) { bx = clamp(mx, B.x + 16, B.x + B.w - 16); by = B.y + 1; }
      else { bx = mx < B.x + B.w / 2 ? B.x + 1 : B.x + B.w - 1; by = clamp(my, B.y + 11, B.y + B.h - 11); ex = 0; ey = 1; }
      const dx = bx - mx, dy = by - my, D = Math.hypot(dx, dy) || 1;
      let t = 1;
      // above: the space over the head is open (a cheer's hands are out to the sides), so the tail runs down to just over the head
      if (c.kind === 'above') { const ay = Math.min(F.hy - 5, by + 110); return tailPts(bx, by, bx + clamp(F.hx - bx, -12, 12), Math.max(by + 7, ay), 1, 0); }
      // beside: the tail points at the mouth and stops just off the face (it may cross a raised arm; the box never does)
      const fw = Math.max(2, 0.2 * F.s) + 3, fy0 = F.hy - 0.05 * F.s - 3, fy1 = F.hy + 0.34 * F.s + 3;
      if (dx > 0) t = Math.min(t, (mx + fw - mx) / dx); else if (dx < 0) t = Math.min(t, (mx - fw - mx) / dx);
      if (dy > 0) t = Math.min(t, (fy1 - my) / dy); else if (dy < 0) t = Math.min(t, (fy0 - my) / dy);
      const L = clamp((1 - clamp(t, 0, 1)) * D, 7, 110);
      return tailPts(bx, by, bx - dx / D * L, by - dy / D * L, ex, ey);
    }
    function tailPts(bx, by, ax, ay, ex, ey) {
      const L = Math.hypot(ax - bx, ay - by) || 1, ux = (bx - ax) / L, uy = (by - ay) / L;
      const wb = clamp(4 + L * 0.08, 5, 9), bend = 0.1 * L * (ax < bx ? 1 : -1), nx = -uy, ny = ux;
      return { bx, by, ax, ay, b1x: bx - ex * wb, b1y: by - ey * wb, b2x: bx + ex * wb, b2y: by + ey * wb,
        c1x: (bx - ex * wb + ax) / 2 + nx * bend, c1y: (by - ey * wb + ay) / 2 + ny * bend, c2x: (bx + ex * wb + ax) / 2 + nx * bend, c2y: (by + ey * wb + ay) / 2 + ny * bend };
    }
    const backOut = (x) => 1 + 2.2 * (x - 1) ** 3 + 1.2 * (x - 1) ** 2;   // a small overshoot (about 4%)
    function draw() {
      if (!cur.length) return;
      const PL = PALETTE, cam = !!G.crowdCam;
      for (let k = cur.length - 1; k >= 0; k--) {
        const c = cur[k], p = CR.list[c.i], age = G.time - c.t0, dt = Math.max(0, G.time - (c.lt || G.time)); c.lt = G.time;
        if (!p) { cur.splice(k, 1); continue; }
        if (!c.out && age > c.dur) c.out = G.time;   // (round 20: a tap shortens dur to read)
        if (c.edge) {
          // a voice from the gallery: the box stays at its edge; round 26: it eases down clear of a banner that comes up over it
          // (the hole-out's), below any earlier box on its side
          if (!c.out) {
            let y = Math.max(c.box.y, bandTop() + 6);
            for (const o of cur) if (o !== c && o.box && o.t0 <= c.t0 && o.box.x < c.box.x + c.box.w + 6 && o.box.x + o.box.w + 6 > c.box.x && y < o.box.y + o.box.h + 6 && y + c.box.h + 6 > o.box.y) y = o.box.y + o.box.h + 10;
            if (y + c.box.h > VH - safeBottom() - 90) c.out = G.time; else c.box.y += (y - c.box.y) * (1 - Math.exp(-dt * 20));
          }
        }
        else if (!c.out) {
          // round 26: the same side while it still fits; a new side only when it doesn't (with a fresh pop there, never a slide
          // across the head); the box rides with the head, its offset eased
          const F = figAt(p, c.big), others = cur.filter((o) => o !== c).map((o) => o.box);
          let f = F ? fits(F, [c.lay], others, cam, c.kind ? { kind: c.kind, lay: c.lay } : null) : null;
          if (f && f.kind !== c.kind) f = fits(F, lays(c.lay.lines.join(' ')), others, cam, null, headsNear(c.i)) || f;
          if (!f) c.out = G.time;
          else {
            if (f.kind !== c.kind || f.lay !== c.lay) { c.kind = f.kind; c.lay = f.lay; c.box.w = f.lay.w; c.box.h = f.lay.h; c.ox = f.x - F.hx; c.oy = f.y - F.hy; c.pop = G.time; }
            else { const e = 1 - Math.exp(-dt * 14); c.ox += (f.x - F.hx - c.ox) * e; c.oy += (f.y - F.hy - c.oy) * e; }
            c.box.x = clamp(F.hx + c.ox, 12, VW - 12 - c.box.w); c.box.y = clamp(F.hy + c.oy, Math.min(f.y, bandTop()), VH - safeBottom() - 90 - c.box.h);
            c.F = F; c.hx = F.hx; c.hy = F.hy;
          }
        }
        const pa = G.time - (c.pop != null ? c.pop : c.t0), fin = clamp(pa / 0.2, 0, 1), fo = c.out ? 1 - clamp((G.time - c.out) / 0.2, 0, 1) : 1;
        if (fo <= 0) { cur.splice(k, 1); continue; }
        const a = Math.min(clamp(pa / 0.1, 0, 1), fo), sc = (0.82 + 0.18 * backOut(fin)) * (0.96 + 0.04 * fo), B = c.box;
        const T = c.edge ? null : tailOf(c, B), px = T ? T.bx : B.x + B.w / 2, py = T ? T.by : B.y + B.h;
        fx.save();
        fx.globalAlpha = a;
        fx.translate(px, py); fx.scale(sc, sc); fx.translate(-px, -py);
        const shape = () => {
          roundRect(B.x, B.y, B.w, B.h, 10); fx.fill();
          fx.beginPath();
          if (c.edge) { const ex = c.edge > 0 ? B.x + B.w : B.x, ey = B.y + B.h / 2; fx.moveTo(ex - 0.5 * c.edge, ey - 6); fx.lineTo(ex + 9 * c.edge, ey - 1); fx.lineTo(ex - 0.5 * c.edge, ey + 4); }
          else if (T) { fx.moveTo(T.b1x, T.b1y); fx.quadraticCurveTo(T.c1x, T.c1y, T.ax, T.ay); fx.quadraticCurveTo(T.c2x, T.c2y, T.b2x, T.b2y); }
          fx.closePath(); fx.fill();
        };
        // one soft shadow under the box and tail together, then the box and tail again on top (no seam where they meet)
        fx.fillStyle = rgba(PL.cream, 0.97); fx.shadowColor = rgba(PL.green, 0.28); fx.shadowBlur = 7; fx.shadowOffsetY = 2; shape();
        fx.shadowColor = 'rgba(0,0,0,0)'; fx.shadowBlur = 0; fx.shadowOffsetY = 0; shape();
        fx.fillStyle = css(PL.green); fx.font = '600 13px Barlow, Archivo, system-ui, sans-serif'; fx.textAlign = 'left'; fx.textBaseline = 'middle';
        c.lay.lines.forEach((t, j) => fx.fillText(t, B.x + 9, B.y + 6 + 8 + j * 16));
        fx.restore();
      }
    }
    return { offer, shotEnd, holed, holeStart, step, draw, swingStart, skip, tap, holds, hurry, camEnd, mode, pillSync, state: () => ({ count: st.count, per: st.per, plan: st.plan, holeN: st.holeN, cur: cur.map((c) => ({ text: c.lay.lines.join(' '), box: c.box, age: +(G.time - c.t0).toFixed(2), read: c.read, dur: c.dur, i: c.i, kind: c.kind, edge: c.edge })), queue: queue.length }), strokeKey, pick, layers, why };
  })();

  { const ls = $('lineSkip'); if (ls) { ls.addEventListener('pointerdown', (e) => e.stopPropagation()); ls.addEventListener('click', (e) => { e.stopPropagation(); Snd.play('tick'); Bub.skip(); }); } }   // career round: the patron-line Skip pill
  /* =================== CROWD + PATRON LINES: END =================== */

