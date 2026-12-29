  /* =================== career round: cutscenes (one pro per scene) ===================
     The career code calls cutscene(kind, info, done): 'intro' on the first tee before round 1 of an event, 'walkoff' off the last
     green after an event's final round, 'jacket' when you win the Masters. Taylor (Dec 27): one pro per scene, cast by stop (the
     Bryan brothers on the development stops, Rose at Torrey North, Scheffler at the U.S. Open, Fowler at Sawgrass in orange,
     Spieth at The Open, Tiger at Augusta in his Sunday red); local events get a short first-tee shot of you and the crowd. Names
     only on the TV caption, never on a figure; at Augusta your caddie wears the white jumpsuit with your name on the back.
     The figures are the patrons' body (PAT.PIVOT's eleven bones) with more detail, flat-shaded with vertex colours, about 450
     triangles each, posed on the CPU (one small mesh per bone). A tap shows a "Skip" pill for 3 s; only the pill skips. done is
     called exactly once, the camera, the HUD and the game mode come back as they were, and everything made is disposed. */
  const CUT_PRO = {
    george: { name: 'G. Bryan', w: 0.95, h: 1.05, belly: 1.0, hat: 'cap', col: { skin: 0xF1C9A5, shirt: 0x2E7D4F, pants: 0xF4F1EA, hat: 0xF4F1EA, shoes: 0xFFFFFF, hair: 0x3A2A1E, belt: 0x2A2420 } },
    wesley: { name: 'W. Bryan', w: 1.1, h: 0.94, belly: 1.15, hat: 'visor', col: { skin: 0xEBC09A, shirt: 0xF4F1EA, pants: 0x2E7D4F, hat: 0x2E7D4F, shoes: 0x3A2B22, hair: 0xC9A867, collar: 0x2E7D4F, belt: 0xF4F1EA } },
    rose: { name: 'J. Rose', w: 0.93, h: 1.06, belly: 0.95, hat: null, col: { skin: 0xF4D2B3, shirt: 0x24395E, pants: 0xA9B0B6, shoes: 0xF4F1EA, hair: 0x8E8578, belt: 0x1E1E1E } },
    spieth: { name: 'J. Spieth', w: 1.0, h: 1.0, belly: 1.05, hat: 'cap', col: { skin: 0xE6B892, shirt: 0x9CC3E0, pants: 0x2A3550, hat: 0xF4F1EA, shoes: 0xFFFFFF, hair: 0x6A4A2E, belt: 0xF4F1EA } },
    scheffler: { name: 'S. Scheffler', w: 1.1, h: 1.07, belly: 1.05, hat: 'cap', col: { skin: 0xF1C9A5, shirt: 0xF4F1EA, pants: 0x1E1E1E, hat: 0x24395E, shoes: 0x1E1E1E, hair: 0x2E2018, belt: 0x1E1E1E } },
    fowler: { name: 'R. Fowler', w: 0.95, h: 0.97, belly: 0.95, hat: 'flat', col: { skin: 0xE0AC85, shirt: 0xF07A1E, pants: 0xF07A1E, hat: 0xF07A1E, shoes: 0xFFFFFF, hair: 0x4A3122, belt: 0xFFFFFF } },
    tiger: { name: 'T. Woods', w: 1.03, h: 1.0, belly: 1.0, hat: 'cap', col: { skin: 0xA0663F, shirt: 0xC8102E, pants: 0x141414, hat: 0x141414, shoes: 0x141414, sole: 0xF4F4F0, hair: 0x141414, belt: 0x141414 } },
  };
  // round 27: the looks live in pros.js (the seven above plus Schauffele, Morikawa, Matsuyama and Fleetwood)
  if (window.Pros) for (const k in Pros.LOOKS) CUT_PRO[k] = Pros.LOOKS[k];
  const CUT_YOU = { w: 1.0, h: 1.0, belly: 1.0, hat: 'cap', col: { skin: 0xF1C9A5, shirt: 0x3B6FA8, pants: 0xC8B48A, hat: 0xFFFFFF, shoes: 0xFFFFFF, hair: 0x4A3122, belt: 0x3A2B22 } };
  const CUT_CADDIE = { w: 1.02, h: 0.98, belly: 1.05, hat: 'cap', long: true, col: { skin: 0xD9A982, shirt: 0xF6F6F2, pants: 0xF6F6F2, hat: 0x1C6B44, shoes: 0x2A2A2A, hair: 0x5A4030, belt: 0xF6F6F2, collar: 0xF6F6F2 } };
  const CUT_JACKET = 0x1C6B44;
  // who you meet at each stop (by stop id); the development stops have one Bryan brother a scene
  const CUT_CAST = { 'grey-oaks': 'george', santaluz: 'wesley', 'sage-valley': ['george', 'wesley'], farmers: 'rose', 'us-open': 'scheffler', players: 'fowler', open: 'spieth', masters: 'tiger' };
  function cutCast(stop, seed, kind) {
    const St = CS[stop]; if (!St) return null;
    if (window.Pros) { const pk = Pros.cast(St.id, seed, kind || 'intro'); return pk && CUT_PRO[pk] ? pk : null; }   // round 27
    if (kind === 'welcome') return null;
    let k = CUT_CAST[St.id]; if (!k) return null;
    if (Array.isArray(k)) { let hsh = 0; for (const ch of String(seed || '')) hsh = (hsh * 31 + ch.charCodeAt(0)) >>> 0; k = k[hsh % k.length]; }
    return k;
  }

  // ---- the figures: the patrons' eleven bones (PAT.PIVOT), one mesh per bone, vertex colours, one shared material
  const CUT_PARENT = [-1, 0, 1, 1, 3, 1, 5, 0, 0, 7, 8];
  const matCut = new THREE.MeshLambertMaterial({ vertexColors: true }); matCut.name = 'matCut';
  { // a hidden probe so the world's compile() builds matCut's shader up front, not in a scene's first frame
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0.01, 0, 0, 0, 0.01, 0], 3)); g.setAttribute('color', new THREE.Float32BufferAttribute([1, 1, 1, 1, 1, 1, 1, 1, 1], 3)); g.computeVertexNormals();
    const pr = new THREE.Mesh(g, matCut); pr.visible = false; scene.add(pr);
  }
  function cutFigure(o, extra) {
    const C = o.col, W = o.w || 1, H = o.h || 1, BE = o.belly || 1, parts = [], jk = [];
    for (let b = 0; b < 11; b++) { parts.push({ p: [], c: [] }); jk.push({ p: [], c: [] }); }
    let out = parts, tris = 0;
    const _c = new THREE.Color();
    function tri(a, b, c, bone, col, fl, drop) {
      const u0 = b[0] - a[0], u1 = b[1] - a[1], u2 = b[2] - a[2], v0 = c[0] - a[0], v1 = c[1] - a[1], v2 = c[2] - a[2];
      if (Math.hypot(u1 * v2 - u2 * v1, u2 * v0 - u0 * v2, u0 * v1 - u1 * v0) < 1e-7) return;
      if (drop && drop((a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3)) return;
      const q = out[bone], pv = PAT.PIVOT[bone]; _c.setHex(col);
      for (const v of [a, b, c]) {
        const bz = fl && v[1] > 0.98 && v[1] < 1.3 ? BE : 1;
        q.p.push((v[0] - pv[0]) * W, (v[1] - pv[1]) * H, (v[2] - pv[2]) * W * bz); q.c.push(_c.r, _c.g, _c.b);
      }
      tris++;
    }
    const quad = (a, b, c, d, bone, col, fl) => { tri(a, b, c, bone, col, fl); tri(a, c, d, bone, col, fl); };
    const quad2 = (a, b, c, d, bone, col) => { quad(a, b, c, d, bone, col); quad(d, c, b, a, bone, col); };   // both faces (brims)
    function prism(n, c0, r0, c1, r1, bone, col, caps, rot, fl) {
      const ring = (c, r) => { const q = []; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + (rot || 0); q.push([c[0] + Math.sin(a) * r[0], c[1], c[2] + Math.cos(a) * r[1]]); } return q; };
      const A = ring(c0, r0), Q = ring(c1, r1);
      for (let i = 0; i < n; i++) { const j = (i + 1) % n; quad(A[i], A[j], Q[j], Q[i], bone, col, fl); }
      if (caps & 1) for (let i = 1; i < n - 1; i++) tri(A[0], A[i + 1], A[i], bone, col, fl);
      if (caps & 2) for (let i = 1; i < n - 1; i++) tri(Q[0], Q[i], Q[i + 1], bone, col, fl);
    }
    function blob(c, r, segs, rings, bone, col, drop) {
      const pt = (i, k) => { const th = (k / rings) * Math.PI, ph = (i / segs) * Math.PI * 2, s = Math.sin(th); return [c[0] + Math.sin(ph) * s * r[0], c[1] + Math.cos(th) * r[1], c[2] + Math.cos(ph) * s * r[2]]; };
      for (let k = 0; k < rings; k++) for (let i = 0; i < segs; i++) {
        const a = pt(i, k), b = pt(i + 1, k), cc = pt(i + 1, k + 1), d = pt(i, k + 1);
        if (k === 0) tri(a, d, cc, bone, col, 0, drop); else if (k === rings - 1) tri(a, d, b, bone, col, 0, drop); else { tri(a, cc, b, bone, col, 0, drop); tri(a, d, cc, bone, col, 0, drop); }   // round 29: wound outward (they were inside out: the head showed through the cap)
      }
    }
    // legs, shoes (two-tone where the sole differs), hips and belt
    for (const [x, th, sh] of [[0.09, 7, 9], [-0.09, 8, 10]]) {
      prism(6, [x, 0.93, 0], [0.08, 0.085], [x, 0.5, 0], [0.064, 0.068], th, C.pants, 0, 0.5);
      prism(6, [x, 0.5, 0], [0.064, 0.068], [x, 0.1, 0.005], [0.054, 0.058], sh, C.pants, 0, 0.5);
      prism(4, [x, 0.025, 0.03], [0.066, 0.125], [x, 0.105, 0.02], [0.056, 0.095], sh, C.shoes, 2, Math.PI / 4);
      prism(4, [x, 0.0, 0.03], [0.07, 0.13], [x, 0.025, 0.03], [0.068, 0.128], sh, C.sole != null ? C.sole : C.shoes, 1, Math.PI / 4);
    }
    prism(8, [0, 0.86, 0], [0.17, 0.11], [0, 1.0, 0], [0.18, 0.115], 0, C.pants, 1);
    prism(8, [0, 0.955, 0], [0.182, 0.117], [0, 1.0, 0], [0.184, 0.119], 0, C.belt != null ? C.belt : C.pants, 0);
    // the shirt (or the caddie's jumpsuit), collar, neck and a faceless head
    prism(8, [0, 0.98, 0], [0.175, 0.115], [0, 1.24, 0.01], [0.19, 0.13], 1, C.shirt, 0, 0, 1);
    prism(8, [0, 1.24, 0.01], [0.19, 0.13], [0, 1.45, 0], [0.2, 0.11], 1, C.shirt, 2);
    prism(8, [0, 1.43, 0.005], [0.08, 0.072], [0, 1.49, 0.005], [0.066, 0.06], 1, C.collar != null ? C.collar : C.shirt, 0);
    prism(6, [0, 1.44, 0], [0.05, 0.05], [0, 1.53, 0.005], [0.046, 0.046], 2, C.skin, 0);
    blob([0, 1.62, 0.01], [0.1, 0.12, 0.11], 8, 5, 2, C.skin);
    // arms: a short sleeve (long for the caddie), the arm, a hand
    for (const [s, up, lo] of [[1, 3, 4], [-1, 5, 6]]) {
      prism(6, [s * 0.205, 1.44, 0], [0.066, 0.068], [s * 0.212, 1.25, 0], [0.058, 0.06], up, C.shirt, 1, Math.PI / 6);
      prism(6, [s * 0.212, 1.25, 0], o.long ? [0.056, 0.058] : [0.047, 0.049], [s * 0.215, 1.12, 0], o.long ? [0.05, 0.052] : [0.044, 0.046], up, o.long ? C.shirt : C.skin, 0, Math.PI / 6);
      prism(6, [s * 0.215, 1.12, 0], [0.044, 0.046], [s * 0.22, 0.87, 0.01], [0.036, 0.038], lo, o.long ? C.shirt : C.skin, 0, Math.PI / 6);
      blob([s * 0.222, 0.82, 0.015], [0.036, 0.052, 0.032], 6, 3, lo, C.skin);
    }
    // the hat: a cap (curved brim), a flat-brim cap (Rickie's), a visor, or none; hair under it or on top
    if (o.hat === 'cap' || o.hat === 'flat') {
      const flat = o.hat === 'flat';
      blob([0, 1.66, 0], [0.113, flat ? 0.108 : 0.1, 0.123], 8, 4, 2, C.hat, (x, y) => y < 1.655);   // round 29: a deeper dome, so the head no longer pokes through the top
      if (flat) quad2([-0.1, 1.665, 0.085], [0.1, 1.665, 0.085], [0.098, 1.665, 0.225], [-0.098, 1.665, 0.225], 2, C.hat);
      else { quad2([-0.09, 1.665, 0.09], [0.09, 1.665, 0.09], [0.086, 1.655, 0.15], [-0.086, 1.655, 0.15], 2, C.hat); quad2([-0.086, 1.655, 0.15], [0.086, 1.655, 0.15], [0.074, 1.638, 0.2], [-0.074, 1.638, 0.2], 2, C.hat); }
      blob([0, 1.645, -0.005], [0.109, 0.1, 0.121], 8, 4, 2, C.hair, (x, y, z) => !(y < 1.64 && z < -0.01));
    } else {
      blob([0, 1.655, -0.012], [0.108, 0.1, 0.118], 8, 4, 2, C.hair, (x, y, z) => z > 0.03 && y < 1.69);
      if (o.hairLong) { prism(8, [0, 1.66, -0.035], [0.112, 0.085], [0, 1.47, -0.055], [0.1, 0.06], 2, C.hair, 2); blob([0, 1.47, -0.055], [0.1, 0.03, 0.06], 8, 2, 2, C.hair); }   // round 27
      if (o.hat === 'visor') {
        prism(8, [0, 1.64, 0], [0.116, 0.126], [0, 1.69, 0], [0.116, 0.126], 2, C.hat, 0);
        prism(8, [0, 1.69, 0], [0.114, 0.124], [0, 1.64, 0], [0.114, 0.124], 2, C.hat, 0);
        quad2([-0.1, 1.66, 0.1], [0.1, 1.66, 0.1], [0.094, 1.645, 0.165], [-0.094, 1.645, 0.165], 2, C.hat); quad2([-0.094, 1.645, 0.165], [0.094, 1.645, 0.165], [0.08, 1.628, 0.21], [-0.08, 1.628, 0.21], 2, C.hat);
      }
    }
    const nTris = tris;
    // a green jacket to put on (hidden until it goes on): a longer, roomier torso, collar and long sleeves
    if (extra && extra.jacket) {
      out = jk; const J = CUT_JACKET;
      prism(8, [0, 0.9, 0.004], [0.195, 0.132], [0, 1.24, 0.014], [0.207, 0.147], 1, J, 1, 0, 1);
      prism(8, [0, 1.24, 0.014], [0.207, 0.147], [0, 1.465, 0], [0.214, 0.124], 1, J, 2);
      prism(8, [0, 1.43, 0.004], [0.094, 0.086], [0, 1.515, 0.004], [0.078, 0.07], 1, J, 0);
      for (const [s, up, lo] of [[1, 3, 4], [-1, 5, 6]]) {
        prism(6, [s * 0.205, 1.46, 0], [0.076, 0.078], [s * 0.215, 1.12, 0], [0.062, 0.064], up, J, 1, Math.PI / 6);
        prism(6, [s * 0.215, 1.12, 0], [0.058, 0.06], [s * 0.22, 0.9, 0.01], [0.052, 0.054], lo, J, 0, Math.PI / 6);
      }
    }
    // the hierarchy: a root on the ground, a group per bone at its pivot
    const root = new THREE.Group(), bones = [], geos = [], jackets = [];
    for (let b = 0; b < 11; b++) {
      const g = new THREE.Group(), pv = PAT.PIVOT[b], pp = CUT_PARENT[b] >= 0 ? PAT.PIVOT[CUT_PARENT[b]] : [0, 0, 0];
      g.position.set((pv[0] - pp[0]) * W, (pv[1] - pp[1]) * H, (pv[2] - pp[2]) * W); g.rotation.order = 'YXZ';
      for (const [src, isJ] of [[parts[b], false], [jk[b], true]]) {
        if (!src.p.length) continue;
        const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(src.p, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(src.c, 3)); geo.computeVertexNormals();
        const m = new THREE.Mesh(geo, matCut); geos.push(geo); g.add(m); if (isJ) { m.visible = false; jackets.push(m); }
      }
      bones.push(g); (CUT_PARENT[b] >= 0 ? bones[CUT_PARENT[b]] : root).add(g);
    }
    const shGeo = new THREE.CircleGeometry(1, 14).rotateX(-Math.PI / 2); geos.push(shGeo);
    const shadow = new THREE.Mesh(shGeo, matShadow); shadow.scale.set(0.34 * W, 1, 0.26 * W); shadow.position.y = 0.015; shadow.renderOrder = 2; root.add(shadow);
    return { root, bones, geos, jackets, tris: nTris, jTris: tris - nTris, o, A: new Float32Array(33), pos: { x: 0, z: 0, yaw: 0 }, phase: 0, keys: [], acts: [], sd: Math.random() };
  }
  // the jacket Tiger holds open before it goes on: the same jacket's body and sleeves, on its own
  function cutHeldJacket() {
    const f = cutFigure(CUT_YOU, { jacket: true }), g = new THREE.Group(), geos = [];
    f.jackets.forEach((m) => { const b = f.bones.findIndex((bg) => bg === m.parent), pv = PAT.PIVOT[b], geo = m.geometry.clone().translate(pv[0], pv[1], pv[2]); geos.push(geo); g.add(new THREE.Mesh(geo, matCut)); });
    for (const geo of f.geos) geo.dispose();
    return { root: g, geos };
  }
  // your name on the caddie's back (Augusta): a 256 x 64 canvas, green capitals
  function cutNamePlate(fig, name) {
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 64;
    const x = cv.getContext('2d'); if (!x) return null;
    x.clearRect(0, 0, 256, 64); x.fillStyle = '#1C6B44'; x.textAlign = 'center'; x.textBaseline = 'middle';
    let fs = 44; x.font = '800 ' + fs + 'px Archivo, system-ui, sans-serif';
    while (fs > 18 && x.measureText(name).width > 240) { fs -= 2; x.font = '800 ' + fs + 'px Archivo, system-ui, sans-serif'; }
    x.fillText(name, 128, 34);
    const tex = new THREE.CanvasTexture(cv), mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }), geo = new THREE.PlaneGeometry(0.3, 0.075);
    const m = new THREE.Mesh(geo, mat), W = fig.o.w, H = fig.o.h, pv = PAT.PIVOT[1];
    m.position.set(0, (1.3 - pv[1]) * H, -0.142 * W * (fig.o.belly || 1)); m.rotation.y = Math.PI;
    fig.bones[1].add(m);
    return { tex, mat, geo };
  }

  // ---- poses: angles per bone ([x, y, z], the patrons' shader convention: +z lifts bone 3's arm out, -x lifts an arm forward).
  // Bone 5 / 6 is the right arm, 3 / 4 the left; the figure faces +z
  const cutEase = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u));
  const cutWin = (t, t0, t1, fi, fo) => cutEase((t - t0) / fi) * (1 - cutEase((t - (t1 - fo)) / fo));
  // round 29: the poses (Tiger's cap tip and every other clip) come from the animation code below (cutAnimPose)
  /* G$tick Golf: cutscene animation v2 (round 29). Small, no dependencies, CPU posing of the 11-bone cutscene figures.

     REPLACES in game.js (career round: cutscenes):
       - CUT_CLIP (all ten clips), set(), _cutB / _cutM, cutMix()      -> CA_CLIPS + cutAnimPose()
       - the posing half of cutPose(): from `const A = fg.A; CUT_CLIP.idle(...)` through the
         `for (let k = 0; k < 11; k++) fg.bones[k].rotation.set(...)` loop                    -> one call: cutAnimPose(fg, t, dt)
       cutEase / cutWin stay (the cameras use them). Scenes (CUTSC.*), keys, acts, fi / fo and clip names are unchanged.

     WIRING (one integration note): paste this file inside game.js's closure just after cutWin (it needs PAT.PIVOT and
     CUT_PARENT, both already in scope there), delete CUT_CLIP / set / _cutB / _cutM / cutMix, and in cutPose
       1. change the walk smoothing to  fg.walkW = (fg.walkW || 0) + (Math.min(1, sp / 0.7) - (fg.walkW || 0)) * (1 - Math.exp(-8 * dt));
       2. replace the posing lines with  cutAnimPose(fg, t, dt);   (keep `lift`, the root position and root yaw lines as they are,
          and call cutAnimPose after root.rotation.y is set). Nothing else changes: cutStep(0) on the first frame initialises the
          springs (no pop), fg.A is no longer used, and the jacket scene's bones[4]/[6].localToWorld still works.

     What it does, per figure per frame (measured 0.03-0.08 ms for three figures in headless Chrome):
       base    a living idle: breathing, slow weight shifts between the legs (hips roll, the free knee softens), head look-arounds
       walk    the old walk cycle, slerped in by walkW
       acts    keyed clips: per-bone keys interpolated as rotation vectors on a cubic (Hermite / Catmull-Rom) curve; a key can be an
               Euler pose, "base" (whatever is underneath, so every clip starts and ends exactly on the idle: no weight windows, no
               velocity jumps) or a hand position solved by two-bone IK. The cap tip's arm is driven by the hand itself: a Bezier
               path with quintic timing, IK along it (caTipArm), so the hand makes one clean arc for every build and hat
       lead    the head (and a little torso) turns toward where the body will face 0.22 s ahead; the arms swing a touch against a turn
       spring  every bone runs through a damped spring on its error (exact closed form, target taken as moving linearly over the
               step), so 60, 30 and jittery frame rates agree to under 1 degree; sudden changes of speed are softened and the forearms
               follow through when the arm stops
       contact while the tip says so, the right hand is pinned to the brim's front-right by IK on the sprung head, so it rides the bow
     Clips: tip, nod, wave, shake, applaud, cheer, hold, back (+ the walk). Unknown clip names are ignored.
  */
  const CA_NB = 11;
  // spring per bone: natural frequency (rad/s) and damping ratio (1 = no overshoot; forearms and head a little loose)
  const CA_OM = [16, 13, 14, 13, 11, 13, 11, 22, 22, 22, 22];
  const CA_ZE = [1, 0.9, 0.85, 0.8, 0.62, 0.8, 0.62, 1, 1, 1, 1];

  // ---------- a tiny quaternion kit (arrays [x, y, z, w], offsets in fours) ----------
  function caQE(o, i, x, y, z) {   // Euler YXZ (the figures' rotation.order) -> quaternion
    const c1 = Math.cos(x / 2), c2 = Math.cos(y / 2), c3 = Math.cos(z / 2), s1 = Math.sin(x / 2), s2 = Math.sin(y / 2), s3 = Math.sin(z / 2);
    o[i] = s1 * c2 * c3 + c1 * s2 * s3; o[i + 1] = c1 * s2 * c3 - s1 * c2 * s3; o[i + 2] = c1 * c2 * s3 - s1 * s2 * c3; o[i + 3] = c1 * c2 * c3 + s1 * s2 * s3;
  }
  function caQMul(o, oi, a, ai, b, bi) {
    const ax = a[ai], ay = a[ai + 1], az = a[ai + 2], aw = a[ai + 3], bx = b[bi], by = b[bi + 1], bz = b[bi + 2], bw = b[bi + 3];
    o[oi] = ax * bw + aw * bx + ay * bz - az * by; o[oi + 1] = ay * bw + aw * by + az * bx - ax * bz;
    o[oi + 2] = az * bw + aw * bz + ax * by - ay * bx; o[oi + 3] = aw * bw - ax * bx - ay * by - az * bz;
  }
  function caQSlerp(o, oi, a, ai, b, bi, t) {   // o may alias a
    let bx = b[bi], by = b[bi + 1], bz = b[bi + 2], bw = b[bi + 3];
    const ax = a[ai], ay = a[ai + 1], az = a[ai + 2], aw = a[ai + 3];
    let d = ax * bx + ay * by + az * bz + aw * bw; if (d < 0) { d = -d; bx = -bx; by = -by; bz = -bz; bw = -bw; }
    let k0 = 1 - t, k1 = t;
    if (d < 0.9995) { const th = Math.acos(d), s = Math.sin(th); k0 = Math.sin((1 - t) * th) / s; k1 = Math.sin(t * th) / s; }
    const x = ax * k0 + bx * k1, y = ay * k0 + by * k1, z = az * k0 + bz * k1, w = aw * k0 + bw * k1, n = 1 / Math.hypot(x, y, z, w);
    o[oi] = x * n; o[oi + 1] = y * n; o[oi + 2] = z * n; o[oi + 3] = w * n;
  }
  function caQLog(o, oi, q, qi) {   // quaternion -> rotation vector (axis * angle), shortest
    let x = q[qi], y = q[qi + 1], z = q[qi + 2], w = q[qi + 3]; if (w < 0) { x = -x; y = -y; z = -z; w = -w; }
    const s = Math.hypot(x, y, z), k = s < 1e-9 ? 2 : (2 * Math.atan2(s, w)) / s;
    o[oi] = x * k; o[oi + 1] = y * k; o[oi + 2] = z * k;
  }
  function caQExp(o, oi, v, vi) {
    const x = v[vi], y = v[vi + 1], z = v[vi + 2], a = Math.hypot(x, y, z), k = a < 1e-9 ? 0.5 : Math.sin(a / 2) / a;
    o[oi] = x * k; o[oi + 1] = y * k; o[oi + 2] = z * k; o[oi + 3] = Math.cos(a / 2);
  }
  function caQRot(o, q, qi, v) {   // rotate vector v by q (o may alias v)
    const x = q[qi], y = q[qi + 1], z = q[qi + 2], w = q[qi + 3], vx = v[0], vy = v[1], vz = v[2];
    const tx = 2 * (y * vz - z * vy), ty = 2 * (z * vx - x * vz), tz = 2 * (x * vy - y * vx);
    o[0] = vx + w * tx + y * tz - z * ty; o[1] = vy + w * ty + z * tx - x * tz; o[2] = vz + w * tz + x * ty - y * tx;
  }
  function caQArc(o, oi, u, v) {   // shortest rotation taking direction u to direction v
    const lu = Math.hypot(u[0], u[1], u[2]), lv = Math.hypot(v[0], v[1], v[2]);
    const ux = u[0] / lu, uy = u[1] / lu, uz = u[2] / lu, vx = v[0] / lv, vy = v[1] / lv, vz = v[2] / lv;
    const d = ux * vx + uy * vy + uz * vz;
    let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, w = 1 + d;
    if (w < 1e-6) { x = 0; y = -uz; z = uy; w = 0; if (Math.abs(uy) + Math.abs(uz) < 1e-6) { y = 0; z = 1; } }
    const n = 1 / Math.hypot(x, y, z, w); o[oi] = x * n; o[oi + 1] = y * n; o[oi + 2] = z * n; o[oi + 3] = w * n;
  }
  const caSm = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u));
  const caWrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

  // ---------- the figure's geometry (scaled pivots), for IK ----------
  // right hand blob centre relative to the forearm pivot (cutFigure: blob at [s*0.222, 0.82, 0.015], pivot [s*0.215, 1.11, 0])
  function caRig(fg) {
    const o = fg.o, W = o.w || 1, H = o.h || 1, P = PAT.PIVOT, off = [];
    for (let b = 0; b < CA_NB; b++) { const pp = CUT_PARENT[b] >= 0 ? P[CUT_PARENT[b]] : [0, 0, 0]; off.push([(P[b][0] - pp[0]) * W, (P[b][1] - pp[1]) * H, (P[b][2] - pp[2]) * W]); }
    // the brim's front edge (head-local) by hat, and where the hand's centre sits on it: a touch right of centre, in front, level
    const hat = o.hat, br = hat === 'flat' ? [0, 1.665, 0.225] : hat === 'visor' ? [0, 1.628, 0.21] : [0, 1.638, 0.2];
    const cp = [br[0] - 0.065, br[1] + 0.006, br[2] - 0.01];   // the contact point: the brim's front right
    const brim = [(cp[0] - 0.012) * W, (cp[1] - P[2][1] + 0.01) * H, (cp[2] + 0.03) * W];   // the hand's centre, just in front of it
    return { W, H, off, brim, handR: [-0.007 * W, -0.29 * H, 0.015 * W], handL: [0.007 * W, -0.29 * H, 0.015 * W] };
  }
  // two-bone IK in the torso's frame: shoulder at rig.off[up], target T (torso-local), pole direction; writes two local quaternions
  const _caIk = { d: [0, 0, 0], e: [0, 0, 0], u: [0, 0, 0], q: new Float64Array(4), v: [0, 0, 0], r0: [0, 0, 0], r1: [0, 0, 0], a: new Float64Array(4) };
  function caIK(rig, up, T, pole, out, oi, ref) {   // ref: a pose array to turn from (keeps its twist), or none for the rest pose
    const S = rig.off[up], lo = up + 1, a = Math.hypot(rig.off[lo][0], rig.off[lo][1], rig.off[lo][2]);
    const h = up === 5 ? rig.handR : rig.handL, b = Math.hypot(h[0], h[1], h[2]);
    const d = _caIk.d; d[0] = T[0] - S[0]; d[1] = T[1] - S[1]; d[2] = T[2] - S[2];
    let L = Math.hypot(d[0], d[1], d[2]); const Lc = Math.min(a + b - 1e-4, Math.max(Math.abs(a - b) + 1e-4, L));
    d[0] /= L; d[1] /= L; d[2] /= L; L = Lc;
    const ca = Math.max(-1, Math.min(1, (a * a + L * L - b * b) / (2 * a * L))), sa = Math.sqrt(1 - ca * ca);
    const pd = pole[0] * d[0] + pole[1] * d[1] + pole[2] * d[2], u = _caIk.u;
    u[0] = pole[0] - pd * d[0]; u[1] = pole[1] - pd * d[1]; u[2] = pole[2] - pd * d[2]; const ul = Math.hypot(u[0], u[1], u[2]) || 1;
    const e = _caIk.e; for (let k = 0; k < 3; k++) e[k] = d[k] * a * ca + (u[k] / ul) * a * sa;   // elbow, relative to the shoulder
    const r0 = _caIk.r0, r1 = _caIk.r1;
    if (ref) { caQRot(r0, ref, up * 4, rig.off[lo]); caQArc(_caIk.a, 0, r0, e); caQMul(out, oi, _caIk.a, 0, ref, up * 4); }   // upper arm: its elbow direction -> e
    else caQArc(out, oi, rig.off[lo], e);
    // forearm: in the upper arm's turned frame, its hand direction -> (target - elbow)
    const v = _caIk.v; v[0] = d[0] * L - e[0]; v[1] = d[1] * L - e[1]; v[2] = d[2] * L - e[2];
    const q = _caIk.q; q[0] = -out[oi]; q[1] = -out[oi + 1]; q[2] = -out[oi + 2]; q[3] = out[oi + 3]; caQRot(v, q, 0, v);
    if (ref) { caQRot(r1, ref, lo * 4, h); caQArc(_caIk.a, 0, r1, v); caQMul(out, oi + 4, _caIk.a, 0, ref, lo * 4); }
    else caQArc(out, oi + 4, h, v);
  }

  // ---------- the cap tip's arm: the hand itself follows a designed curve (cubic Bezier, quintic timing), the arm is solved by IK
  // along it, so the hand travels one clean arc whatever the build. Natural time: 0-0.1 a small wind-up (hand back and down),
  // 0.1-0.64 the swoop out, forward and up to the brim (ease-out: quick, then the fingers settle), 0.64-1.0 on the brim (it rides
  // the bow), 1.0-1.5 the drop (off the brim forward and out, gathering speed, down to the side; the forearm spring follows through)
  const caEaseOut = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : 1 - (1 - u) * (1 - u) * (1 - u) * (1 + 3 * u));   // speed peaks at 1/3, none at 0 or 1

  const CA_TIP = { pm: [-1.6, 0.5, -0.5], wind: [0.005, 0.012, -0.025], c1: [-0.1, 0.16, 0.1], c2: [-0.05, -0.14, 0.1], d1: [-0.06, 0.0, 0.1], d2: [-0.06, 0.16, 0.12] };
  const caEase5 = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * u * (u * (u * 6 - 15) + 10));
  const _caH0 = [0, 0, 0], _e0 = [0, 0, 0], _hb = [0, 0, 0], _hp = [0, 0, 0], _pl = [0, 0, 0], _pa = [0, 0, 0];
  function caBez(o, a, b, c, d, s) {
    const m = 1 - s, k0 = m * m * m, k1 = 3 * m * m * s, k2 = 3 * m * s * s, k3 = s * s * s;
    for (let i = 0; i < 3; i++) o[i] = a[i] * k0 + b[i] * k1 + c[i] * k2 + d[i] * k3;
  }
  function caArmFK(st, Q, hand, elbow) {   // right hand centre and elbow (torso frame) for the pose in Q
    const r = st.rig; caQRot(hand, Q, 24, r.handR); for (let i = 0; i < 3; i++) hand[i] += r.off[6][i];
    caQRot(hand, Q, 20, hand); caQRot(elbow, Q, 20, r.off[6]);
    for (let i = 0; i < 3; i++) { hand[i] += r.off[5][i]; elbow[i] += r.off[5][i]; }
  }
  function caTipArm(st, u, Q) {
    const r = st.rig, T = CA_TIP, P = CA_POLE_BRIM, S = r.off[5], W = r.W, H = r.H;
    caArmFK(st, Q, _caH0, _e0); const p0 = [_e0[0] - S[0], _e0[1] - S[1], _e0[2] - S[2]], pl0 = 1.6 / Math.hypot(p0[0], p0[1], p0[2]); p0[0] *= pl0; p0[1] *= pl0; p0[2] *= pl0;   // where it rests, and its elbow's side
    caQRot(_hb, Q, 8, r.brim); for (let i = 0; i < 3; i++) _hb[i] += r.off[2][i];   // the hand on the brim (head as posed)
    for (let i = 0; i < 3; i++) _pa[i] = _caH0[i] + T.wind[i] * (i === 1 ? H : W);
    const sc = (v, i) => v[i] * (i === 1 ? H : W);
    let pk;
    if (u < 0.1) { const s = caSm(u / 0.1); for (let i = 0; i < 3; i++) _hp[i] = _caH0[i] + (_pa[i] - _caH0[i]) * s; pk = 0; }
    else if (u < 0.64) {
      const v = (u - 0.1) / 0.54, s = 0.35 * caEaseOut(v) + 0.65 * caEase5(v), b = [0, 0, 0], c = [0, 0, 0];
      for (let i = 0; i < 3; i++) { b[i] = _pa[i] + sc(T.c1, i); c[i] = _hb[i] + sc(T.c2, i); }
      caBez(_hp, _pa, b, c, _hb, s); pk = -caSm((u - 0.1) / 0.5);
    } else if (u < 1.0) { for (let i = 0; i < 3; i++) _hp[i] = _hb[i]; pk = 1; }
    else {
      const s = caEase5((u - 1.0) / 0.5), b = [0, 0, 0], c = [0, 0, 0];
      for (let i = 0; i < 3; i++) { b[i] = _hb[i] + sc(T.d1, i); c[i] = _caH0[i] + sc(T.d2, i); }
      caBez(_hp, _hb, b, c, _caH0, s); pk = 1 - caSm((u - 1.04) / 0.42);
    }
    if (pk >= 0) for (let i = 0; i < 3; i++) _pl[i] = p0[i] + (P[i] - p0[i]) * pk;
    else { const q = -pk, M = T.pm; for (let i = 0; i < 3; i++) _pl[i] = (1 - q) * (1 - q) * p0[i] + 2 * q * (1 - q) * M[i] + q * q * P[i]; }   // the elbow rises out to the side on the way up
    caIK(r, 5, _hp, _pl, _caQ, 0, Q);
    // in and out of the IK pose right at the rest (where the two agree to a hair)
    const w = caSm(u / 0.08) * (1 - caSm((u - 1.42) / 0.08));
    caQSlerp(Q, 20, Q, 20, _caQ, 0, w); caQSlerp(Q, 24, Q, 24, _caQ, 4, w);
  }

  // ---------- clips. Times in seconds from the act's start; r:1 counts from the act's end; f:1 = ease to a stop at that key.
  // A track's keys: { base: 1 } (what is underneath), { e: [[x, y, z], ...] } (Euler, one per bone), { ik: [x, y, z], pole } (hand
  // target in rest figure coordinates, arm tracks only), { brim: 1 } (hand on the brim). len: one-shot natural length (stretched to
  // the act's window); without len the clip holds its middle for as long as the window lasts. add(u, L, D): additive Euler wiggle.
  const caEnv = (u, L, a0, a1, b0, b1) => caSm((u - a0) / (a1 - a0)) * (1 - caSm((u - (L - b0)) / (b0 - b1)));
  const CA_CLIPS = {
    // Tiger's cap: a small wind-up, the arm swings out and up to the brim (ease-out), a bow from the torso with the head, a hold,
    // then the arm drops away in an arc and the forearm spring follows through
    tip: {
      len: 1.5, contact: [0.6, 0.72, 0.94, 1.04], stiffAt: (u, k) => { const a = 1 + 1.6 * (1 - caSm((u - 0.98) / 0.35)); k[5] = Math.max(k[5], a); k[6] = Math.max(k[6], a); }, arm: (st, u, Q) => caTipArm(st, u, Q),
      tracks: [
        { b: [1], k: [{ t: 0, base: 1 }, { t: 0.14, e: [[-0.025, 0.05, 0]] }, { t: 0.56, e: [[0.0, 0.03, 0]] }, { t: 0.8, e: [[0.13, 0.0, 0]], f: 1 }, { t: 1.03, e: [[0.035, 0, 0]] }, { t: 1.5, base: 1 }] },
        { b: [2], k: [{ t: 0, base: 1 }, { t: 0.16, e: [[-0.07, 0, 0.02]] }, { t: 0.58, e: [[-0.02, 0, 0]] }, { t: 0.81, e: [[0.11, 0, 0]], f: 1 }, { t: 1.01, e: [[-0.025, 0, 0]] }, { t: 1.18, e: [[0.01, 0, 0]] }, { t: 1.5, base: 1 }] },
        { b: [3, 4], k: [{ t: 0, base: 1 }, { t: 0.7, e: [[-0.06, 0, 0.1], [-0.22, 0, 0]] }, { t: 1.5, base: 1 }] },
      ],
    },
    // a nod back: a quick dip, a slower rise with a small rebound; a little torso in it
    nod: {
      len: 0.8,
      tracks: [
        { b: [2], k: [{ t: 0, base: 1 }, { t: 0.07, e: [[-0.04, 0, 0]] }, { t: 0.3, e: [[0.25, 0, 0]], f: 1 }, { t: 0.56, e: [[-0.035, 0, 0]] }, { t: 0.8, base: 1 }] },
        { b: [1], k: [{ t: 0, base: 1 }, { t: 0.32, e: [[0.055, 0, 0]], f: 1 }, { t: 0.8, base: 1 }] },
      ],
    },
    // the arm comes up out to the side through a bent-elbow arc, the hand waves (its amplitude grows in and dies out, the upper
    // arm answers it a little), the body leans away from the arm, then the arm comes down the same way
    wave: {
      tracks: [
        { b: [5, 6], k: [{ t: 0, base: 1 }, { t: 0.13, e: [[0.12, 0, 0.04], [-0.45, 0, 0]] }, { t: 0.32, e: [[-0.45, 0, -1.25], [-1.05, 0, 0]] }, { t: 0.52, e: [[-0.25, 0, -2.25], [0, 0, -0.3]], f: 1 },
          { t: 0.5, r: 1, e: [[-0.25, 0, -2.25], [0, 0, -0.3]], f: 1 }, { t: 0.25, r: 1, e: [[-0.3, 0, -1.1], [-0.55, 0, 0]] }, { t: 0, r: 1, base: 1 }] },
      ],
      add(u, L, D) {
        const a = caEnv(u, L, 0.42, 0.68, 0.62, 0.45), s = Math.sin((u - 0.42) * 9);
        D[6 * 3 + 2] += 0.42 * a * s; D[5 * 3 + 2] += -0.07 * a * Math.sin((u - 0.42) * 9 - 0.7);
        const l = caEnv(u, L, 0.1, 0.5, 0.6, 0.2); D[1 * 3 + 2] += 0.045 * l; D[2 * 3 + 2] += -0.05 * l; D[2 * 3] += -0.04 * l;
      },
    },
    // the hand goes out and forward, a few pumps (eased in and out)
    shake: {
      tracks: [
        { b: [5, 6], k: [{ t: 0, base: 1 }, { t: 0.15, e: [[-0.2, 0.15, -0.1], [-0.9, 0, 0]] }, { t: 0.36, e: [[-0.75, 0.48, 0], [-0.6, 0, 0]], f: 1 }, { t: 0.4, r: 1, e: [[-0.75, 0.48, 0], [-0.6, 0, 0]], f: 1 }, { t: 0, r: 1, base: 1 }] },
        { b: [1], k: [{ t: 0, base: 1 }, { t: 0.4, e: [[0.08, 0, 0]], f: 1 }, { t: 0.4, r: 1, e: [[0.08, 0, 0]], f: 1 }, { t: 0, r: 1, base: 1 }] },
        { b: [2], k: [{ t: 0, base: 1 }, { t: 0.4, e: [[0.1, 0, 0]], f: 1 }, { t: 0.45, r: 1, e: [[0.1, 0, 0]], f: 1 }, { t: 0, r: 1, base: 1 }] },
      ],
      add(u, L, D) { const p = 0.1 * caEnv(u, L, 0.35, 0.5, 0.55, 0.42) * Math.sin((u - 0.35) * 14); D[5 * 3] += p; D[6 * 3] += p * 0.5; },
    },
    // hands come together in front, claps (stiffer springs so the hands meet)
    applaud: {
      stiff: [1, 1, 1, 2.2, 2.4, 2.2, 2.4, 1, 1, 1, 1],
      tracks: [
        { b: [3, 4], k: [{ t: 0, base: 1 }, { t: 0.32, e: [[-1.0, 0, -0.33], [-1.45, 0.67, 0]], f: 1 }, { t: 0.35, r: 1, e: [[-1.0, 0, -0.33], [-1.45, 0.67, 0]], f: 1 }, { t: 0, r: 1, base: 1 }] },
        { b: [5, 6], k: [{ t: 0, base: 1 }, { t: 0.32, e: [[-1.0, 0, 0.33], [-1.45, -0.67, 0]], f: 1 }, { t: 0.35, r: 1, e: [[-1.0, 0, 0.33], [-1.45, -0.67, 0]], f: 1 }, { t: 0, r: 1, base: 1 }] },
      ],
      add(u, L, D) {
        const a = caEnv(u, L, 0.3, 0.45, 0.4, 0.3), k = 0.5 * Math.sin(u * 2.8 * Math.PI * 2) * a;
        D[3 * 3 + 2] -= 0.12 * k; D[5 * 3 + 2] += 0.12 * k; D[4 * 3 + 1] += 0.25 * k; D[6 * 3 + 1] -= 0.25 * k; D[2 * 3] += 0.02 * k;
      },
    },
    cheer: {
      tracks: [
        { b: [3, 4], k: [{ t: 0, base: 1 }, { t: 0.18, e: [[-0.7, 0, 1.1], [-1.0, 0, 0]] }, { t: 0.4, e: [[0, 0, 2.6], [0, 0, 0.25]], f: 1 }, { t: 0.45, r: 1, e: [[0, 0, 2.6], [0, 0, 0.25]], f: 1 }, { t: 0.22, r: 1, e: [[-0.5, 0, 1.0], [-0.8, 0, 0]] }, { t: 0, r: 1, base: 1 }] },
        { b: [5, 6], k: [{ t: 0, base: 1 }, { t: 0.18, e: [[-0.7, 0, -1.1], [-1.0, 0, 0]] }, { t: 0.4, e: [[0, 0, -2.6], [0, 0, -0.25]], f: 1 }, { t: 0.45, r: 1, e: [[0, 0, -2.6], [0, 0, -0.25]], f: 1 }, { t: 0.22, r: 1, e: [[-0.5, 0, -1.0], [-0.8, 0, 0]] }, { t: 0, r: 1, base: 1 }] },
        { b: [1], k: [{ t: 0, base: 1 }, { t: 0.12, e: [[0.06, 0, 0]] }, { t: 0.42, e: [[-0.08, 0, 0]], f: 1 }, { t: 0.4, r: 1, e: [[-0.08, 0, 0]], f: 1 }, { t: 0, r: 1, base: 1 }] },
        { b: [2], k: [{ t: 0, base: 1 }, { t: 0.45, e: [[-0.25, 0, 0]], f: 1 }, { t: 0.4, r: 1, e: [[-0.25, 0, 0]], f: 1 }, { t: 0, r: 1, base: 1 }] },
      ],
      add(u, L, D) { const b = 0.15 * caEnv(u, L, 0.35, 0.55, 0.5, 0.4) * Math.sin(u * 7); D[3 * 3 + 2] += b; D[5 * 3 + 2] -= b; D[1 * 3] += -0.02 * b; },
    },
    hold: {
      tracks: [
        { b: [3, 4], k: [{ t: 0, base: 1 }, { t: 0.35, e: [[-1.25, -0.3, 0.15], [-0.55, 0, 0]], f: 1 }, { t: 0.4, r: 1, e: [[-1.25, -0.3, 0.15], [-0.55, 0, 0]], f: 1 }, { t: 0, r: 1, base: 1 }] },
        { b: [5, 6], k: [{ t: 0, base: 1 }, { t: 0.35, e: [[-1.25, 0.3, -0.15], [-0.55, 0, 0]], f: 1 }, { t: 0.4, r: 1, e: [[-1.25, 0.3, -0.15], [-0.55, 0, 0]], f: 1 }, { t: 0, r: 1, base: 1 }] },
      ],
    },
    back: {
      tracks: [
        { b: [3, 4], k: [{ t: 0, base: 1 }, { t: 0.4, e: [[0.6, 0, 0.3], [-0.3, 0, 0]], f: 1 }, { t: 0.4, r: 1, e: [[0.6, 0, 0.3], [-0.3, 0, 0]], f: 1 }, { t: 0, r: 1, base: 1 }] },
        { b: [5, 6], k: [{ t: 0, base: 1 }, { t: 0.4, e: [[0.6, 0, -0.3], [-0.3, 0, 0]], f: 1 }, { t: 0.4, r: 1, e: [[0.6, 0, -0.3], [-0.3, 0, 0]], f: 1 }, { t: 0, r: 1, base: 1 }] },
        { b: [1], k: [{ t: 0, base: 1 }, { t: 0.4, e: [[-0.05, 0, 0]], f: 1 }, { t: 0.4, r: 1, e: [[-0.05, 0, 0]], f: 1 }, { t: 0, r: 1, base: 1 }] },
      ],
    },
  };
  // the walk cycle, as before (Euler per bone into E, mask M)
  function caWalk(ph, E, M) {
    const w = Math.sin(ph * Math.PI * 2);
    const s = (b, x, y, z) => { E[b * 3] = x; E[b * 3 + 1] = y; E[b * 3 + 2] = z; M[b] = 1; };
    s(7, 0.42 * w, 0, 0); s(8, -0.42 * w, 0, 0); s(9, 0.55 * Math.max(-w, 0) + 0.1, 0, 0); s(10, 0.55 * Math.max(w, 0) + 0.1, 0, 0);
    s(3, -0.3 * w, 0, 0.08); s(5, 0.3 * w, 0, -0.08); s(4, -0.25, 0, 0); s(6, -0.25, 0, 0); s(1, 0.05, 0.06 * w, 0);
  }

  // ---------- the living idle ----------
  function caIdle(st, t, sd, E) {
    E.fill(0);
    const br = Math.sin(t * (Math.PI * 2 / 3.8) + sd * 6.28);   // breathing, ~16 a minute
    const ws = 0.62 * Math.sin(t * 0.71 + sd * 11.0) + 0.38 * Math.sin(t * 0.29 + sd * 5.0);   // weight between the legs, -1..1
    const sw = Math.sin(t * 0.45 + sd * 3.1);
    E[0 * 3 + 1] = 0.03 * sw; E[0 * 3 + 2] = 0.03 * ws;   // hips: a slow sway and a roll onto the standing leg
    E[1 * 3] = 0.02 + 0.012 * br; E[1 * 3 + 1] = -0.012 * sw; E[1 * 3 + 2] = -0.022 * ws;   // torso breathes and counters the hips
    // head: look-arounds (held 1.5 to 4 s, eased over 0.7 s), plus a little of the weight shift
    const G = st.glance; let i = 0; while (i < G.length - 2 && G[i + 1].t <= t) i++;
    const g0 = G[i], g1 = G[i + 1], e = caSm((t - g1.t + 0.7) / 0.7), gy = g0.y + (g1.y - g0.y) * e, gx = g0.x + (g1.x - g0.x) * e;
    E[2 * 3] = gx + 0.006 * br; E[2 * 3 + 1] = gy; E[2 * 3 + 2] = 0.01 * ws;
    // arms hang, the shoulders lift a hair on each breath
    E[3 * 3 + 2] = 0.08 + 0.012 * br - 0.02 * ws; E[4 * 3] = -0.12 + 0.025 * Math.sin(t * 0.9 + sd * 2);
    E[5 * 3 + 2] = -0.08 - 0.012 * br - 0.02 * ws; E[6 * 3] = -0.12 + 0.025 * Math.sin(t * 0.8 + sd * 4);
    // legs stay under the body; the free leg's knee softens
    const fl = Math.max(0, ws), fr = Math.max(0, -ws);   // ws > 0: left hip up, the right leg is free
    E[7 * 3 + 2] = -0.03 * ws; E[8 * 3 + 2] = -0.03 * ws;
    E[7 * 3] = -0.05 * fr; E[9 * 3] = 0.1 * fr; E[8 * 3] = -0.05 * fl; E[10 * 3] = 0.1 * fl;
  }
  function caGlances(sd) {   // a deterministic schedule of look-around targets for ~60 s
    let s = Math.floor(sd * 1e6) >>> 0 || 1; const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    const G = [{ t: -10, x: 0, y: 0 }]; let t = 0.5 + rnd() * 2;
    while (t < 70) { const ahead = rnd() < 0.4; G.push({ t, y: ahead ? 0 : (rnd() * 2 - 1) * 0.3, x: ahead ? 0 : -0.04 + rnd() * 0.1 }); t += 1.5 + rnd() * 2.5; }
    G.push({ t: 1e9, x: 0, y: 0 });
    return G;
  }

  // ---------- the root's yaw from the keys (same easing as cutPose), for the head lead and the arm swing ----------
  function caYawAt(K, t) {
    let i = 0; while (i < K.length - 2 && K[i + 1].t <= t) i++;
    const a = K[i], b = K[Math.min(i + 1, K.length - 1)], u = b === a || b.t <= a.t ? 1 : caSm((t - a.t) / (b.t - a.t));
    return a.yaw + caWrap(b.yaw - a.yaw) * u;
  }

  // ---------- per-figure state ----------
  function caState(fg) {
    return {
      rig: caRig(fg), glance: caGlances(fg.sd), init: false,
      E: new Float64Array(33), D: new Float64Array(33), M: new Uint8Array(CA_NB),
      Q: new Float64Array(44), T0: new Float64Array(44), S: new Float64Array(44), X: new Float64Array(33), XV: new Float64Array(33), VT: new Float64Array(33), vtOk: false, O: new Float64Array(44),
      stiff: new Float64Array(CA_NB), cache: new Map(), val: new Float64Array(64 * 6), tmp: new Float64Array(16),
    };
  }
  const _caQ = new Float64Array(8), _caV = [0, 0, 0], _caT = [0, 0, 0];

  // resolve key j of track tr (clip c) into rotation vectors (3 per bone) at st.val[o..]
  function caKeyVal(st, cn, ti, tr, j, o, Qsrc) {
    const key = tr.k[j], V = st.val, nb = tr.b.length;
    if (key.base) { for (let n = 0; n < nb; n++) caQLog(V, o + n * 3, Qsrc, tr.b[n] * 4); return; }
    if (key.e) { for (let n = 0; n < nb; n++) { caQE(_caQ, 0, key.e[n][0], key.e[n][1], key.e[n][2]); caQLog(V, o + n * 3, _caQ, 0); } return; }
    if (key.ik) {
      let c = st.cache.get(key);
      if (!c) {
        const P1 = PAT.PIVOT[1], r = st.rig; _caT[0] = (key.ik[0] - P1[0]) * r.W; _caT[1] = (key.ik[1] - P1[1]) * r.H; _caT[2] = (key.ik[2] - P1[2]) * r.W;
        caIK(r, tr.b[0], _caT, key.pole, _caQ, 0); c = new Float64Array(6); st.cache.set(key, c); caQLog(c, 0, _caQ, 0); caQLog(c, 3, _caQ, 4);
      }
      for (let k = 0; k < 6; k++) V[o + k] = c[k]; return;
    }
    if (key.brim) { caBrimIK(st, Qsrc, _caQ); caQLog(V, o, _caQ, 0); caQLog(V, o + 3, _caQ, 4); }
  }
  // the hand on the brim: brim point through the head's rotation into the torso's frame, then IK. Qh: pose array holding the head
  function caBrimIK(st, Qp, out, ref) {
    const r = st.rig; caQRot(_caV, Qp, 2 * 4, r.brim);
    _caT[0] = r.off[2][0] + _caV[0]; _caT[1] = r.off[2][1] + _caV[1]; _caT[2] = r.off[2][2] + _caV[2];
    caIK(r, 5, _caT, CA_POLE_BRIM, out, 0, ref);
  }
  const CA_POLE_BRIM = [-1, -1.4, -0.5];

  // evaluate one act into st.Q (override per tracked bone), returns the contact weight it asks for
  function caAct(st, c, t) {
    const C = CA_CLIPS[c.c]; if (!C) return 0;
    const L = c.t1 - c.t0; let u = t - c.t0; if (u < 0 || u > L) return 0;
    const sc = C.len ? L / C.len : 1, skip0 = c.fi != null && c.fi < 0.05;
    if (C.len) u /= sc;
    const LL = C.len || L;
    const V = st.val;
    for (let ti = 0; ti < C.tracks.length; ti++) {
      const tr = C.tracks[ti], K = tr.k, nb = tr.b.length, w3 = nb * 3;
      // key times for this window (r: from the end); a window shorter than the clip's ramps squeezes them in proportion
      let n0 = skip0 && K[0].base ? 1 : 0; const nk = K.length;
      const tk = st.tmp; // reuse: up to 8 keys
      const minL = C.len ? LL : 1.15, squeeze = !C.len && L < minL ? L / minL : 1;
      for (let j = 0; j < nk; j++) tk[j] = K[j].r ? LL - K[j].t * squeeze : K[j].t * squeeze;
      let j = n0; while (j < nk - 2 && tk[j + 1] <= u) j++;
      if (u <= tk[n0]) { caKeyVal(st, c.c, ti, tr, n0, 0, st.Q); for (let n = 0; n < nb; n++) caQExp(st.Q, tr.b[n] * 4, V, n * 3); continue; }
      // the four values around the segment j..j+1 (clamped at the ends), resolved into V at 0, w3, 2w3, 3w3
      const jm = Math.max(n0, j - 1), jp = Math.min(nk - 1, j + 2), j1 = Math.min(nk - 1, j + 1);
      caKeyVal(st, c.c, ti, tr, jm, 0, st.Q); caKeyVal(st, c.c, ti, tr, j, w3, st.Q); caKeyVal(st, c.c, ti, tr, j1, 2 * w3, st.Q); caKeyVal(st, c.c, ti, tr, jp, 3 * w3, st.Q);
      const t0 = tk[j], t1 = tk[j1], h = Math.max(1e-4, t1 - t0), s = Math.min(1, Math.max(0, (u - t0) / h));
      const flat0 = j === n0 || K[j].f, flat1 = j1 === nk - 1 || K[j1].f;
      const tm = j > n0 ? tk[j] - tk[jm] + h : h, tp = j1 < nk - 1 ? tk[jp] - tk[j] : h;
      const h00 = 2 * s * s * s - 3 * s * s + 1, h10 = s * s * s - 2 * s * s + s, h01 = -2 * s * s * s + 3 * s * s, h11 = s * s * s - s * s;
      for (let q = 0; q < w3; q++) {
        const p0 = V[w3 + q], p1 = V[2 * w3 + q];
        const m0 = flat0 ? 0 : ((p1 - V[q]) / tm) * h, m1 = flat1 ? 0 : ((V[3 * w3 + q] - p0) / tp) * h;
        V[4 * w3 + q] = h00 * p0 + h10 * m0 + h01 * p1 + h11 * m1;
      }
      for (let n = 0; n < nb; n++) caQExp(st.Q, tr.b[n] * 4, V, 4 * w3 + n * 3);
    }
    if (C.arm) C.arm(st, u, st.Q);
    if (C.add) {
      const D = st.D; D.fill(0); C.add(u, LL, D);
      for (let b = 0; b < CA_NB; b++) if (D[b * 3] || D[b * 3 + 1] || D[b * 3 + 2]) { caQE(_caQ, 0, D[b * 3], D[b * 3 + 1], D[b * 3 + 2]); caQMul(st.Q, b * 4, st.Q, b * 4, _caQ, 0); }
    }
    if (C.stiff) { const k = caEnv(u, LL, 0, 0.2, 0.2, 0); for (let b = 0; b < CA_NB; b++) st.stiff[b] = Math.max(st.stiff[b], 1 + (C.stiff[b] - 1) * k); }
    if (C.stiffAt) C.stiffAt(u, st.stiff);
    if (C.contact) { const q = C.contact; return caSm((u - q[0]) / (q[1] - q[0])) * (1 - caSm((u - q[2]) / (q[3] - q[2]))); }
    return 0;
  }

  // damped spring on the error between the shown rotation S and the target T (S = exp(x) * T, damping on the error's own
  // velocity, so a smoothly moving target is followed with no lag and only its sudden changes of speed are softened). The target is
  // taken to move linearly over each step, which makes the closed form exact for any dt: 60, 30 and jittery frame rates agree.
  const _caS = [0, 0, 0];
  function caSpring(st, b, dt) {
    const S = st.S, X = st.X, XV = st.XV, VT = st.VT, T0 = st.T0, Q = st.Q, i4 = b * 4, i3 = b * 3;
    const om = CA_OM[b] * st.stiff[b], ze = CA_ZE[b];
    caQ_inv(_caQ, 4, T0, i4); caQMul(_caQ, 0, Q, i4, _caQ, 4); caQLog(_caS, 0, _caQ, 0);   // how far the target moved this step
    const ex = Math.exp(-ze * om * dt), wd = ze < 0.999 ? om * Math.sqrt(1 - ze * ze) : 0, c = Math.cos(wd * dt), s = Math.sin(wd * dt);
    for (let k = 0; k < 3; k++) {
      const vT = _caS[k] / dt, x0 = X[i3 + k], v0 = XV[i3 + k] - (st.vtOk ? vT - VT[i3 + k] : 0);   // a change of target speed kicks the error
      let x1, v1;
      if (ze >= 0.999) { x1 = (x0 + (v0 + om * x0) * dt) * ex; v1 = (v0 - om * (v0 + om * x0) * dt) * ex; }
      else { x1 = ex * (x0 * c + ((v0 + ze * om * x0) / wd) * s); v1 = ex * (v0 * c - ((om * om * x0 + ze * om * v0) / wd) * s); }
      X[i3 + k] = x1; XV[i3 + k] = v1; VT[i3 + k] = vT;
    }
    caQExp(_caQ, 0, X, i3); caQMul(S, i4, _caQ, 0, Q, i4);
  }
  function caQ_inv(o, oi, q, qi) { o[oi] = -q[qi]; o[oi + 1] = -q[qi + 1]; o[oi + 2] = -q[qi + 2]; o[oi + 3] = q[qi + 3]; }

  // ---------- the one call: pose fg's bones for scene time t (s) after a step of dt (s) ----------
  function cutAnimPose(fg, t, dt) {
    const st = fg.ca || (fg.ca = caState(fg)), E = st.E, Q = st.Q, M = st.M;
    // base: the idle
    caIdle(st, t, fg.sd, E);
    for (let b = 0; b < CA_NB; b++) caQE(Q, b * 4, E[b * 3], E[b * 3 + 1], E[b * 3 + 2]);
    // walk, slerped in
    if (fg.walkW > 0.01) {
      M.fill(0); caWalk(fg.phase, E, M);
      for (let b = 0; b < CA_NB; b++) if (M[b]) { caQE(_caQ, 0, E[b * 3], E[b * 3 + 1], E[b * 3 + 2]); caQSlerp(Q, b * 4, Q, b * 4, _caQ, 0, Math.min(1, fg.walkW)); }
    }
    // turning: the head leads (where the body will face in 0.22 s), the arms swing a little against the turn
    let lead = 0, rate = 0;
    if (fg.keys && fg.keys.length) {
      const y0 = caYawAt(fg.keys, t); lead = Math.max(-0.9, Math.min(0.9, caWrap(caYawAt(fg.keys, t + 0.22) - y0)));
      rate = caWrap(caYawAt(fg.keys, t + 0.05) - caYawAt(fg.keys, t - 0.05)) / 0.1;
    }
    if (rate) {
      caQE(_caQ, 0, -0.1 * rate, 0, 0); caQMul(Q, 12, _caQ, 0, Q, 12);
      caQE(_caQ, 0, 0.1 * rate, 0, 0); caQMul(Q, 20, _caQ, 0, Q, 20);
    }
    // the acts (keyed clips) override what is under them, bone by bone
    st.stiff.fill(1); let contact = 0;
    if (fg.acts) for (const c of fg.acts) contact = Math.max(contact, caAct(st, c, t));
    if (lead) {
      caQE(_caQ, 0, 0, 0.25 * lead, 0); caQMul(Q, 4, _caQ, 0, Q, 4);
      caQE(_caQ, 0, 0, 0.72 * lead, 0); caQMul(Q, 8, _caQ, 0, Q, 8);
    }
    // springs (the first call, or a stalled clock, starts them on the pose)
    if (!st.init) { st.S.set(Q); st.X.fill(0); st.XV.fill(0); st.init = true; st.vtOk = false; }
    else if (dt > 0) { const h = Math.min(dt, 0.1); for (let b = 0; b < CA_NB; b++) caSpring(st, b, h); st.vtOk = true; }
    else for (let b = 0; b < CA_NB; b++) { caQExp(_caQ, 0, st.X, b * 3); caQMul(st.S, b * 4, _caQ, 0, Q, b * 4); }
    st.T0.set(Q);
    // contact: the right hand pinned to the brim on the sprung head
    const O = st.O; O.set(st.S);
    if (contact > 0.001) { caBrimIK(st, O, _caQ, O); caQSlerp(O, 20, O, 20, _caQ, 0, contact); caQSlerp(O, 24, O, 24, _caQ, 4, contact); }
    for (let b = 0; b < CA_NB; b++) fg.bones[b].quaternion.set(O[b * 4], O[b * 4 + 1], O[b * 4 + 2], O[b * 4 + 3]);
  }

  // ---- a scene's frame: O on the ground, F along the scene, R to F's right; f, s, up in metres
  function cutFrame(x, z, ang) { return { x, z, F: [Math.sin(ang), Math.cos(ang)], R: [-Math.cos(ang), Math.sin(ang)], ang }; }
  const cutW = (fr, f, s) => [fr.x + fr.F[0] * f + fr.R[0] * s, fr.z + fr.F[1] * f + fr.R[1] * s];
  const cutYaw = (fr, df, ds) => Math.atan2(fr.F[0] * df + fr.R[0] * ds, fr.F[1] * df + fr.R[1] * ds);
  const cutGround = (x, z) => G.hole.height(x, z) + visOff(x, z, 0);
  // how clear a spot is for the camera: no patron within r, no tree trunk within 1.5 m, no water
  function cutClear(x, z, r) {
    const h = G.hole; let bad = 0;
    for (let i = 0; i < CR.drawN; i++) { const p = CR.list[i]; if ((p.x - x) * (p.x - x) + (p.z - z) * (p.z - z) < r * r) bad++; }
    for (const t of h.treesNear(x, z)) if ((t.x - x) * (t.x - x) + (t.z - z) * (t.z - z) < 2.25) bad++;
    if (h.surface(x, z) === S.WATER) bad += 3;
    return bad;
  }
  // the line from the camera to the figures, sampled
  function cutLine(fr, a, b, r) { let bad = 0; for (let k = 0; k <= 6; k++) { const u = k / 6, p = cutW(fr, a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u); bad += cutClear(p[0], p[1], r); } return bad; }
  // a direction from a spot (the pin) where the figures stand on the green or fringe and the camera sees them clearly
  function cutPickDir(x, z, pref, figs, cams) {
    const h = G.hole; let best = null;
    for (let k = 0; k < 24; k++) {
      const ang = pref + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (Math.PI / 12), fr = cutFrame(x, z, ang); let sc = Math.ceil(k / 2) * 0.05;
      for (const q of figs) { const p = cutW(fr, q[0], q[1]), sf = h.surface(p[0], p[1]); if (sf !== S.GREEN && sf !== S.FRINGE) sc += sf === S.FAIRWAY || sf === S.TEE ? 0.6 : 2; }
      for (const q of cams) sc += 3 * cutLine(fr, q, [0.5, 0], 0.7) + 3 * cutClear(cutW(fr, q[0], q[1])[0], cutW(fr, q[0], q[1])[1], 1.2);
      if (!best || sc < best.sc) best = { sc, ang };
      if (sc < 0.06) break;
    }
    return best.ang;
  }

  // ---- the scenes. Each returns { dur, figs, cam(t) -> [f, s, up, lookF, lookS, lookUp, fov], events, cap }
  const CUTSC = {};
  function cutTeeTime(seed) { let h = 7; for (const ch of String(seed || 'x')) h = (h * 33 + ch.charCodeAt(0)) >>> 0; const m = 7 * 60 + 10 + (h % 38) * 11, hh = Math.floor(m / 60), mm = m % 60; return (hh > 12 ? hh - 12 : hh) + ':' + String(mm).padStart(2, '0') + (hh >= 12 ? ' PM' : ' AM'); }
  // cameras are functions of the scene's time t (s) -> [f, s, up, lookF, lookS, lookUp, fov]
  // an orbit round a point, from angle a0 at radius r0 to a1 at r1 (radians in the scene frame, 0 = along F), between t0 and t1
  function cutOrbit(c, a0, r0, a1, r1, up0, up1, fov, t0, t1) {
    return (t) => { const e = cutEase((t - t0) / (t1 - t0)), a = a0 + (a1 - a0) * e, r = r0 + (r1 - r0) * e; return [c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r, up0 + (up1 - up0) * e, c[0], c[1], c[2], fov]; };
  }
  // keyframes [t, f, s, up, lookF, lookS, lookUp, fov], eased between each pair
  function cutKeys(K) {
    return (t) => { let i = 0; while (i < K.length - 2 && K[i + 1][0] <= t) i++; const a = K[i], b = K[Math.min(i + 1, K.length - 1)], e = b === a ? 1 : cutEase((t - a[0]) / (b[0] - a[0])); const o = []; for (let k = 1; k < 8; k++) o.push(a[k] + (b[k] - a[k]) * e); return o; };
  }
  // the camera's distance (k), brought in until its spots and its line to the figures are clear of the gallery and the trees
  function cutFit(fr, mk, look) {
    for (const k of [1, 0.85, 0.7, 0.58]) {
      const f0 = mk(k); let bad = 0;
      for (const t of [0, 2.5, 99]) { const q = f0(t), p = cutW(fr, q[0], q[1]); bad += cutClear(p[0], p[1], 1.0) + cutLine(fr, [q[0], q[1]], look, 0.55); }
      if (!bad) return f0;
    }
    return mk(0.58);
  }
  // first tee, round 1: you, the stop's pro (or just you and the gallery at the local events), the TV caption
  CUTSC.intro = (info) => {
    const St = CS[info.stop], kind = info.welcome ? 'welcome' : 'intro', key = cutCast(info.stop, info.seed, kind), P = key && CUT_PRO[key], b = G.ball, fr = cutFrame(b.x, b.z, G.aim);
    if (info.welcome && !P) return null;
    const you = cutFigure(CUT_YOU), figs = [you], ev = [], aug = St.level === 'masters' && !info.welcome;
    const nm = yourName(), cap = { t0: 0.7, t: St.event.toUpperCase() + ' · ROUND 1', s: info.welcome ? 'Augusta National · the 1st tee' : cutTeeTime(info.seed) + ' · 1st tee', n: P ? nm + ', ' + P.name : nm };
    if (!P) {
      you.keys = [{ t: 0, f: -0.35, s: -0.85, yaw: cutYaw(fr, 1, 0.25) }];
      you.acts = [{ c: 'wave', t0: 1.7, t1: 3.3 }, { c: 'nod', t0: 3.4, t1: 4.2 }];
      ev.push({ t: 1.8, fn: () => crowdReact('clap', fr.x, fr.z, { r: 40, fade: 80, min: 0.3, snd: 'applause', gain: 0.45 }) });
      const cam = cutFit(fr, (k) => cutOrbit([-0.35, -0.85, 0.95], 0.45, 4.3 * k, -0.25, 3.7 * k, 1.55, 1.45, 44, 0, 5), [-0.35, -0.85]);
      return { dur: 5.0, fr, figs, cam, ev, cap };
    }
    const pro = cutFigure(P); figs.push(pro);
    // Augusta opens on a shot from behind your caddie (your name on the jumpsuit), then the same front orbit as everywhere
    const T = aug ? 2.8 : 0, dur = aug ? 8.0 : 7.0, tip = T + (aug ? 1.0 : 2.2), F0 = cutYaw(fr, 1, -0.2), F1 = cutYaw(fr, 0.6, -1), Y0 = cutYaw(fr, 1, 0.15);
    pro.keys = [{ t: 0, f: -0.25, s: 0.62, yaw: F0 }, { t: tip - 0.7, f: -0.25, s: 0.62, yaw: F0 }, { t: tip, f: -0.25, s: 0.62, yaw: F1 }, { t: tip + 1.7, f: -0.25, s: 0.62, yaw: F1 }, { t: tip + 2.4, f: -0.25, s: 0.62, yaw: F0 }];
    pro.acts = [{ c: P.hat ? 'tip' : 'wave', t0: tip + 0.1, t1: tip + 1.6 }];
    you.keys = [{ t: 0, f: -0.45, s: -0.62, yaw: Y0 }, { t: tip + 0.9, f: -0.45, s: -0.62, yaw: Y0 }, { t: tip + 1.5, f: -0.45, s: -0.62, yaw: cutYaw(fr, 0.6, 1) }];
    you.acts = [{ c: 'nod', t0: tip + 1.4, t1: tip + 2.2 }, { c: 'wave', t0: tip + 1.9, t1: tip + 3.3 }];
    ev.push({ t: tip + 0.2, fn: () => crowdReact('clap', fr.x, fr.z, { r: 40, fade: 90, min: 0.35, snd: 'applause', gain: 0.55 }) });
    const front = cutFit(fr, (k) => cutOrbit([-0.35, 0, 0.95], 0.3, 5.6 * k, -0.22, 4.9 * k, 1.6, 1.5, 44, T, dur), [-0.35, 0]);
    // round 27: the pro's line as he tips his cap (Tiger: "Big dog."; your rival's changes with your head-to-head)
    const said = window.Pros && Pros.line(key, kind, info.seed, null, save.career && save.career.rival);
    const say = said ? { t0: tip + 0.15, t1: Math.min(dur - 0.3, tip + 3.4), who: P.name, line: said } : null;
    if (!aug) return { dur, fr, figs, cam: front, ev, cap, say };
    const cad = cutFigure(CUT_CADDIE); figs.push(cad);
    cad.keys = [{ t: 0, f: -1.4, s: -1.0, yaw: cutYaw(fr, 1, 0.05) }]; cad.acts = [];
    cad.plate = cutNamePlate(cad, bibName(save.career));
    const back = cutFit(fr, (k) => cutKeys([[0, -1.4 - 3.6 * k, -1.5 - 0.4 * k, 1.6, 0, -0.2, 1.05, 44], [T, -1.4 - 3.1 * k, -1.4 - 0.3 * k, 1.55, 0, -0.15, 1.05, 44]]), [-1.4, -1.0]);
    cap.t0 = T + 0.4;
    return { dur, fr, figs, cam: (t) => (t < T ? back(t) : front(t)), ev, cap, say };
  };
  // after the final round: off the last green with that stop's pro, a handshake, a cap tip
  CUTSC.walkoff = (info) => {
    const key = cutCast(info.stop, info.seed), P = key && CUT_PRO[key]; if (!P) return null;
    const St = CS[info.stop], h = G.hole, pin = h.pin, axis = Math.atan2(pin.x, pin.z);
    const ang = cutPickDir(pin.x, pin.z, axis + Math.PI * 0.62, [[-1, -0.45], [-1, 0.45], [1, 0], [3, -0.45], [3, 0.45]], [[6.2, 2.4], [8, 1.4]]);
    const fr = cutFrame(pin.x, pin.z, ang), you = cutFigure(CUT_YOU), pro = cutFigure(P), figs = [you, pro], ev = [];
    const fwd = cutYaw(fr, 1, 0);
    you.keys = [{ t: 0, f: -1.0, s: -0.5, yaw: fwd }, { t: 0.3, f: -1.0, s: -0.5, yaw: fwd }, { t: 3.3, f: 3.0, s: -0.5, yaw: fwd }, { t: 3.9, f: 3.0, s: -0.45, yaw: cutYaw(fr, 0, 1) }, { t: 5.3, f: 3.0, s: -0.45, yaw: cutYaw(fr, 0, 1) }, { t: 5.9, f: 3.0, s: -0.45, yaw: cutYaw(fr, 1, 0.35) }];
    pro.keys = [{ t: 0, f: -1.1, s: 0.5, yaw: fwd }, { t: 0.35, f: -1.1, s: 0.5, yaw: fwd }, { t: 3.35, f: 2.95, s: 0.5, yaw: fwd }, { t: 3.95, f: 3.0, s: 0.45, yaw: cutYaw(fr, 0, -1) }, { t: 5.3, f: 3.0, s: 0.45, yaw: cutYaw(fr, 0, -1) }, { t: 5.9, f: 3.0, s: 0.45, yaw: cutYaw(fr, 1, -0.35) }];
    you.acts = [{ c: 'shake', t0: 3.9, t1: 5.3 }, { c: 'wave', t0: 5.8, t1: 7.2 }];
    pro.acts = [{ c: 'shake', t0: 3.95, t1: 5.3 }, { c: P.hat ? 'tip' : 'wave', t0: 5.7, t1: 7.1 }];
    ev.push({ t: 4.0, fn: () => crowdReact(info.won ? 'cheer' : 'applaud', fr.x, fr.z, { r: 60, fade: 120, min: 0.4, snd: info.won ? 'cheer' : 'applause', gain: info.won ? 0.9 : 0.7, then: info.won ? 'applaud' : null }) });
    // the camera backs away ahead of them as they walk, then holds on the handshake
    const cam0 = cutFit(fr, (k) => cutKeys([[0, 3 + 5 * k, 1.4 * k, 1.55, 0, 0, 1.05, 42], [7.6, 3 + 3.4 * k, 2.4 * k, 1.45, 3, 0, 1.05, 42]]), [1.5, 0]);
    const cam = (t) => { const q = cam0(t); q[3] = t < 3.3 ? -1 + 4 * cutEase((t - 0.3) / 3) : 3; return q; };
    const nm = yourName(), said = window.Pros && Pros.line(key, 'walkoff', info.seed, info.res, info.rv);   // round 27: a line on the handshake
    return { dur: 7.6, fr, figs, cam, ev, say: said ? { t0: 4.0, t1: 7.3, who: P.name, line: said } : null, cap: { t0: 0.6, t: St.event.toUpperCase() + (St.rounds > 1 ? ' · FINAL ROUND' : ''), s: (info.line ? info.line + ' · ' : '') + 'off the ' + ordinal(holeNo(G.holeIdx)) + ' green', n: nm + ', ' + P.name } };
  };
  // the green jacket: Tiger holds it open, you slip it on, a handshake, then you celebrate; your caddie with your name on the back
  CUTSC.jacket = (info) => {
    const h = G.hole, pin = h.pin, axis = Math.atan2(pin.x, pin.z);
    const ang = cutPickDir(pin.x, pin.z, axis + Math.PI, [[0, 0], [0, 1.0], [-0.6, 0.3], [1.9, -1.45]], [[4.2, -2.6], [3.2, -1.2]]);
    const fr = cutFrame(pin.x, pin.z, ang), you = cutFigure(CUT_YOU, { jacket: true }), tig = cutFigure(CUT_PRO.tiger), cad = cutFigure(CUT_CADDIE), ev = [];
    const held = cutHeldJacket(), figs = [you, tig, cad], fwd = cutYaw(fr, 1, 0);
    you.keys = [{ t: 0, f: 0, s: 0, yaw: fwd }, { t: 5.5, f: 0, s: 0, yaw: fwd }, { t: 5.9, f: 0, s: 0, yaw: cutYaw(fr, 0, 1) }, { t: 7.0, f: 0, s: 0, yaw: cutYaw(fr, 0, 1) }, { t: 7.4, f: 0, s: 0, yaw: fwd }];
    tig.keys = [{ t: 0, f: 0.1, s: 1.15, yaw: cutYaw(fr, 0.4, -1) }, { t: 1.5, f: 0.1, s: 1.15, yaw: cutYaw(fr, 0.4, -1) }, { t: 3.0, f: -0.62, s: 0.2, yaw: fwd }, { t: 4.4, f: -0.62, s: 0.2, yaw: fwd }, { t: 5.5, f: 0, s: 0.92, yaw: cutYaw(fr, 0, -1) }, { t: 7.0, f: 0, s: 0.92, yaw: cutYaw(fr, 0, -1) }, { t: 7.4, f: 0.05, s: 0.9, yaw: cutYaw(fr, 1, -0.4) }];
    cad.keys = [{ t: 0, f: 1.9, s: -1.45, yaw: cutYaw(fr, -1.9, 1.45) }];
    tig.acts = [{ c: 'hold', t0: 0, t1: 4.4, fi: 0.01 }, { c: 'shake', t0: 5.8, t1: 7.0 }, { c: 'applaud', t0: 7.4, t1: 9.2 }];
    you.acts = [{ c: 'back', t0: 3.2, t1: 4.6 }, { c: 'shake', t0: 5.8, t1: 7.0 }, { c: 'cheer', t0: 7.3, t1: 9.2 }];
    cad.acts = [{ c: 'applaud', t0: 4.4, t1: 6.6 }];
    cad.plate = cutNamePlate(cad, bibName(save.career));
    ev.push({ t: 4.15, fn: () => { for (const m of you.jackets) m.visible = true; held.root.visible = false; CUT.pop = 0.3; crowdReact('cheer', fr.x, fr.z, { r: 400, fade: 500, min: 1, snd: 'cheer', gain: 1.0, then: 'applaud' }); } });
    // the held jacket: between Tiger's hands, then onto your back
    const _a = new V3(), _b = new V3();
    const step = (t) => {
      if (!held.root.visible) return;
      const W = tig.o.w, H = tig.o.h;
      tig.bones[4].localToWorld(_a.set(0.007 * W, -0.29 * H, 0.015)); tig.bones[6].localToWorld(_b.set(-0.007 * W, -0.29 * H, 0.015));
      _a.add(_b).multiplyScalar(0.5);
      const pw = cutW(fr, -0.12, 0), gy = cutGround(pw[0], pw[1]), k = cutEase((t - 3.0) / 1.15);
      held.root.position.set(_a.x + (pw[0] - _a.x) * k, _a.y - 1.25 + (gy - _a.y + 1.25) * k, _a.z + (pw[1] - _a.z) * k);
      let dy = you.root.rotation.y - tig.root.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      held.root.rotation.y = tig.root.rotation.y + dy * k;
    };
    // over your caddie's shoulder (the name), in on the jacket going on, then round to you and Tiger
    const cam = cutFit(fr, (k) => cutKeys([[0, 1.25 + 3.0 * k, -1.9 - 0.8 * k, 1.5, 0, 0.35, 1.3, 44], [3.0, 1.25 + 2.6 * k, -1.9 - 0.6 * k, 1.5, 0, 0.3, 1.3, 42], [5.6, 0.6 + 2.4 * k, -1.0 * k, 1.55, 0, 0.3, 1.3, 38], [9.0, 0.4 + 2.9 * k, 0.4, 1.45, 0, 0.45, 1.25, 38]]), [0, 0.3]);
    const said = window.Pros && Pros.line('tiger', 'jacket', 'j');   // round 27
    return { dur: 9.0, fr, figs, cam, ev, extra: [held], step, say: said ? { t0: 5.6, t1: 8.8, who: CUT_PRO.tiger.name, line: said } : null, cap: { t0: 4.4, t: 'AUGUSTA NATIONAL · APRIL 2019', s: 'The green jacket', n: yourName() + ', Masters champion' } };
  };

  // ---- running a scene
  const CUT = { on: false, t: 0, sc: null, done: null, kind: null, pill: 0, saved: null, ms: 0, msMax: 0, frames: 0, pop: 0, ended: 0, wall: 0 };
  const _cp = new V3(), _cl = new V3();
  function cutPose(fg, t, dt) {
    // where it stands: the keyframes, eased; it walks while it moves
    const K = fg.keys; let i = 0; while (i < K.length - 2 && K[i + 1].t <= t) i++;
    const a = K[i], b = K[Math.min(i + 1, K.length - 1)], u = b === a || b.t <= a.t ? 1 : cutEase((t - a.t) / (b.t - a.t));
    const f = a.f + (b.f - a.f) * u, s = a.s + (b.s - a.s) * u;
    let dy = b.yaw - a.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); const yaw = a.yaw + dy * u;
    const p = cutW(CUT.sc.fr, f, s), moved = Math.hypot(p[0] - fg.pos.x, p[1] - fg.pos.z);
    const sp = dt > 0 && fg.posOk ? moved / dt : 0; fg.pos.x = p[0]; fg.pos.z = p[1]; fg.pos.yaw = yaw; fg.posOk = true;
    fg.walkW = (fg.walkW || 0) + (Math.min(1, sp / 0.7) - (fg.walkW || 0)) * (1 - Math.exp(-8 * dt));   // round 29: the same at any frame rate
    fg.phase += moved / 1.15;
    const lift = fg.walkW * 0.022 * Math.abs(Math.sin(fg.phase * Math.PI * 2));
    fg.root.position.set(p[0], cutGround(p[0], p[1]) + lift, p[1]); fg.root.rotation.y = yaw;
    cutAnimPose(fg, t, dt);   // round 29: idle, walk, the keyed clips and the springs (Tiger's cap tip)
  }
  function cutCam(t) {
    const sc = CUT.sc, q = sc.cam(Math.min(t, sc.dur)), fr = sc.fr, gy = cutGround(fr.x, fr.z);
    const p = cutW(fr, q[0], q[1]), l = cutW(fr, q[3], q[4]);
    const floor = cutGround(p[0], p[1]) + 0.5;
    _cp.set(p[0], Math.max(floor, gy + q[2]), p[1]); _cl.set(l[0], gy + q[5], l[1]);
    camera.position.copy(_cp); camera.lookAt(_cl);
    if (Math.abs(camera.fov - q[6]) > 1e-6) { camera.fov = q[6]; camera.updateProjectionMatrix(); }
  }
  function cutStep(dt) {
    if (!CUT.on) return;
    const t0 = performance.now();
    try {
      CUT.t += dt; const t = CUT.t, sc = CUT.sc;
      while (sc.ev.length && sc.ev[0].t <= t) { const e = sc.ev.shift(); try { e.fn(); } catch (er) { console.error(er); } }
      for (const fg of sc.figs) cutPose(fg, Math.min(t, sc.dur), dt);
      if (CUT.pop > 0) { CUT.pop = Math.max(0, CUT.pop - dt); const k = 1 + 0.25 * CUT.pop; for (const m of sc.figs[0].jackets) m.scale.set(k, 1 + 0.1 * CUT.pop, k); }
      for (const fg of sc.figs) fg.root.updateMatrixWorld(true);
      if (sc.step) sc.step(t);
      cutCam(t);
      const capOn = t >= sc.cap.t0 && t < sc.dur - 0.25; if (capOn !== CUT.capOn) { CUT.capOn = capOn; $('cutCap').classList.toggle('on', capOn); }
      const sayOn = !!(sc.say && t >= sc.say.t0 && t < sc.say.t1); if (sayOn !== CUT.sayOn) { CUT.sayOn = sayOn; $('cutSay').classList.toggle('on', sayOn); }   // round 27
      const pillOn = t < CUT.pill; if (pillOn !== CUT.pillOn) { CUT.pillOn = pillOn; $('cutSkip').classList.toggle('on', pillOn); }
      CUT.frames++;
      if (t >= sc.dur) cutEnd('done');
    } catch (e) { console.error(e); cutEnd('error'); }
    const ms = performance.now() - t0; CUT.ms += ms; if (ms > CUT.msMax) CUT.msMax = ms;
  }
  // the public hook the career code calls
  window.__cutscene = function (kind, info, done) {
    let called = false;
    const fin = () => { if (called) return; called = true; try { done && done(); } catch (e) { console.error(e); } };
    if (CUT.on) cutEnd('abort');
    let sc = null;
    try { if (G.hole && G.ball && CUTSC[kind] && info && CS[info.stop]) sc = CUTSC[kind](info); } catch (e) { console.error(e); sc = null; }
    if (!sc) { fin(); return; }
    // what to put back: the mode, the camera (spring state and lens), the HUD
    CUT.saved = { mode: G.mode, hud: hudOn, timer: G.timer, cam: { pos: cam.pos.clone(), look: cam.look.clone(), tPos: cam.tPos.clone(), tLook: cam.tLook.clone(), vel: cam.vel.clone(), lvel: cam.lvel.clone(), fov: cam.fov, tFov: cam.tFov, fovV: cam.fovV, k: cam.k },
      cpos: camera.position.clone(), cquat: camera.quaternion.clone(), cfov: camera.fov };
    if (G.crowdCam) Bub.camEnd();
    for (const fg of sc.figs) scene.add(fg.root);
    for (const x of sc.extra || []) scene.add(x.root);
    Object.assign(CUT, { on: true, t: 0, sc, done: fin, kind, pill: 0, pillOn: false, capOn: false, ms: 0, msMax: 0, frames: 0, pop: 0, wall: performance.now() });
    G.mode = 'cut';
    hideScreens(); hideTransients(); flyCaption(null); showHUD(false);
    $('cutT').textContent = sc.cap.t; $('cutS').textContent = sc.cap.s || ''; $('cutN').textContent = sc.cap.n || '';
    $('cutCap').classList.remove('on'); $('cutSkip').classList.remove('on');
    $('cutSayL').textContent = sc.say ? '\u201C' + sc.say.line + '\u201D' : ''; $('cutSayW').textContent = sc.say ? sc.say.who : ''; $('cutSay').classList.remove('on'); CUT.sayOn = false;   // round 27
    const L = $('cutLayer'); L.hidden = false; L.classList.add('on');
    cutStep(0);
    CUT.awake = 0; CUT.seenF = CUT.frames || 0; cutWatch();
  };
  // a scene that stops getting frames (an error each frame, a stalled loop) still ends, a few seconds after it should have
  function cutWatch() {
    setTimeout(() => { if (!CUT.on) return; if (!document.hidden && CUT.frames > (CUT.seenF || 0)) CUT.awake = (CUT.awake || 0) + 1500; CUT.seenF = CUT.frames; if (CUT.awake > (CUT.sc.dur + 6) * 1000 && CUT.t < CUT.sc.dur) cutEnd('watchdog'); else cutWatch(); }, 1500);   // review fix: only time on screen with frames arriving counts
  }
  function cutEnd(why) {
    if (!CUT.on) return;
    const sc = CUT.sc, S0 = CUT.saved, fin = CUT.done;
    CUT.on = false; CUT.ended = why; CUT.last = { kind: CUT.kind, why, t: CUT.t, frames: CUT.frames, ms: CUT.frames ? CUT.ms / CUT.frames : 0, msMax: CUT.msMax };
    for (const fg of sc.figs) { scene.remove(fg.root); for (const g of fg.geos) g.dispose(); if (fg.plate) { fg.plate.geo.dispose(); fg.plate.mat.dispose(); fg.plate.tex.dispose(); } }
    for (const x of sc.extra || []) { scene.remove(x.root); for (const g of x.geos) g.dispose(); }
    CUT.sc = null; CUT.done = null;
    const L = $('cutLayer'); L.classList.remove('on'); L.hidden = true; $('cutCap').classList.remove('on'); $('cutSkip').classList.remove('on'); $('cutSay').classList.remove('on'); CUT.sayOn = false;
    // the camera, its spring and its lens exactly as they were; the HUD and the mode
    const c = S0.cam; cam.pos.copy(c.pos); cam.look.copy(c.look); cam.tPos.copy(c.tPos); cam.tLook.copy(c.tLook); cam.vel.copy(c.vel); cam.lvel.copy(c.lvel); cam.fov = c.fov; cam.tFov = c.tFov; cam.fovV = c.fovV; cam.k = c.k;
    camera.position.copy(S0.cpos); camera.quaternion.copy(S0.cquat); camera.fov = S0.cfov; camera.updateProjectionMatrix();
    if (G.mode === 'cut') { G.mode = S0.mode; G.timer = S0.timer; }
    showHUD(S0.hud);
    CUT.saved = null;
    fin();
  }
  function cutTap() { if (!CUT.on) return; CUT.pill = CUT.t + 3; if (!CUT.pillOn) { CUT.pillOn = true; $('cutSkip').classList.add('on'); } }
  function cutSkip() { if (!CUT.on || !CUT.pillOn) return; Snd.play('tick'); cutEnd('skip'); }
  $('cutLayer').addEventListener('pointerdown', (e) => { if (e.target && e.target.id === 'cutSkip') return; cutTap(); });
  $('cutSkip').addEventListener('pointerdown', (e) => e.stopPropagation());
  $('cutSkip').addEventListener('click', (e) => { e.stopPropagation(); cutSkip(); });
  function safeTop() { const k = VW + 'x' + VH; if (k !== stKey) { stKey = k; stVal = parseFloat(getComputedStyle($('safeProbe')).paddingTop) || 0; } return stVal; }
  let stKey = '', stVal = 0;

