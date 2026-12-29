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
    // both faces (brims). Round 29: the underside is drawn a lighter shade of the hat, so from below eye level it no longer reads
    // as a dark band across the face (Taylor: "The sunglasses look bad")
    const _uc = new THREE.Color(), lite = (col) => _uc.setHex(col).lerp(new THREE.Color(0xc8c2b4), 0.55).getHex();
    const quad2 = (a, b, c, d, bone, col) => {
      const ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);   // the y of (b - a) x (c - a)
      quad(a, b, c, d, bone, ny < 0 ? lite(col) : col); quad(d, c, b, a, bone, ny < 0 ? col : lite(col));
    };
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
        if (k === 0) tri(a, d, cc, bone, col, 0, drop); else if (k === rings - 1) tri(a, d, b, bone, col, 0, drop); else { tri(a, cc, b, bone, col, 0, drop); tri(a, d, cc, bone, col, 0, drop); }   // round 29: wound outward (they were inside out: the head showed through the cap and the hair showed on the face as a dark mark)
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
      blob([0, 1.66, 0], [0.113, flat ? 0.108 : 0.1, 0.123], 8, 4, 2, C.hat, (x, y) => y < 1.655);   // round 29: a deeper dome over the head
      if (flat) quad2([-0.1, 1.665, 0.085], [0.1, 1.665, 0.085], [0.098, 1.665, 0.225], [-0.098, 1.665, 0.225], 2, C.hat);
      else { quad2([-0.09, 1.665, 0.09], [0.09, 1.665, 0.09], [0.086, 1.655, 0.15], [-0.086, 1.655, 0.15], 2, C.hat); quad2([-0.086, 1.655, 0.15], [0.086, 1.655, 0.15], [0.074, 1.646, 0.2], [-0.074, 1.646, 0.2], 2, C.hat); }   // round 29: a flatter brim, clear of the eyes
      blob([0, 1.645, -0.005], [0.109, 0.1, 0.121], 8, 4, 2, C.hair, (x, y, z) => !(y < 1.64 && z < -0.045));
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
  const CUT_CLIP = {
    idle(t, sd, A) {
      const s1 = Math.sin(t * 0.7 + sd * 6.28), s2 = Math.sin(t * 0.45 + sd * 3.1);
      A.fill(0); A[1] = 0.03 * s1; A[2] = 0.015 * s2; A[3] = 0.02; A[4] = 0.03 * s2; A[6] = 0.03 * Math.sin(t * 1.1 + sd); A[7] = 0.12 * s2;
      A[9] = 0.03 * s1; A[11] = 0.08; A[12] = -0.12; A[15] = 0.03 * s2; A[17] = -0.08; A[18] = -0.12;
    },
    walk(ph, A, M) {
      const w = Math.sin(ph * Math.PI * 2);
      set(A, M, 7, 0.42 * w, 0, 0); set(A, M, 8, -0.42 * w, 0, 0); set(A, M, 9, 0.55 * Math.max(-w, 0) + 0.1, 0, 0); set(A, M, 10, 0.55 * Math.max(w, 0) + 0.1, 0, 0);
      set(A, M, 3, -0.3 * w, 0, 0.08); set(A, M, 5, 0.3 * w, 0, -0.08); set(A, M, 4, -0.25, 0, 0); set(A, M, 6, -0.25, 0, 0); set(A, M, 1, 0.05, 0.06 * w, 0);
    },
    // the right hand up to the brim, a small nod, then away
    tip(t, A, M) { const fl = Math.max(0, Math.sin(Math.min(1, Math.max(0, (t - 0.55) / 0.5)) * Math.PI)); set(A, M, 5, -1.9 + 0.22 * fl, 0.3, -0.4); set(A, M, 6, -1.8 - 0.12 * fl, 0.9, 0); set(A, M, 2, 0.12 * fl, 0, 0); },
    wave(t, A, M) { set(A, M, 5, -0.25, 0, -2.3); set(A, M, 6, 0, 0, -0.35 + 0.4 * Math.sin(t * 9)); set(A, M, 2, -0.05, 0, 0); },
    shake(t, A, M) { const p = 0.1 * Math.sin(Math.max(0, t - 0.35) * 14) * (t > 0.35 ? 1 : 0); set(A, M, 5, -0.75 + p, 0.48, 0); set(A, M, 6, -0.6 + p * 0.5, 0, 0); set(A, M, 1, 0.08, 0, 0); set(A, M, 2, 0.1, 0, 0); },
    applaud(t, A, M) { const k = 0.5 + 0.5 * Math.sin(t * 3.2 * Math.PI * 2); set(A, M, 3, -1.0, 0, -0.27 - 0.12 * k); set(A, M, 5, -1.0, 0, 0.27 + 0.12 * k); set(A, M, 4, -1.45, 0.55 + 0.25 * k, 0); set(A, M, 6, -1.45, -0.55 - 0.25 * k, 0); },
    cheer(t, A, M) { const b = 0.15 * Math.sin(t * 7); set(A, M, 3, 0, 0, 2.6 + b); set(A, M, 5, 0, 0, -2.6 - b); set(A, M, 4, 0, 0, 0.25); set(A, M, 6, 0, 0, -0.25); set(A, M, 2, -0.25, 0, 0); set(A, M, 1, -0.08, 0, 0); },
    hold(t, A, M) { set(A, M, 3, -1.25, -0.3, 0.15); set(A, M, 5, -1.25, 0.3, -0.15); set(A, M, 4, -0.55, 0, 0); set(A, M, 6, -0.55, 0, 0); },
    back(t, A, M) { set(A, M, 3, 0.6, 0, 0.3); set(A, M, 5, 0.6, 0, -0.3); set(A, M, 4, -0.3, 0, 0); set(A, M, 6, -0.3, 0, 0); set(A, M, 1, -0.05, 0, 0); },
    nod(t, A, M) { set(A, M, 2, 0.22 * Math.sin(Math.min(1, t / 0.8) * Math.PI), 0, 0); },
    // round 29: Tiger's dap ("Big dog."): the right hand comes up, swings in to meet the other's (a slap that turns into a clasp),
    // a short lean in and a little shake, then away (the act's window lets go). Arm angles solved so the two hands meet halfway
    // between two figures 0.54 m apart, facing each other
    dap(t, A, M) {
      const u = cutEase((t - 0.22) / 0.2), sh = t > 0.42 ? 0.05 * Math.sin((t - 0.42) * 15) * Math.max(0, 1 - (t - 0.42) / 0.6) : 0, lean = 0.09 * cutEase((t - 0.3) / 0.25);
      set(A, M, 5, -0.75 + 0.41 * u + sh, 0.64 + 0.14 * u, -0.07 + 0.03 * u); set(A, M, 6, -1.97 + 0.07 * u, 0, 0);
      set(A, M, 1, lean, 0, 0); set(A, M, 2, 0.06 + 0.06 * u, 0, 0);
    },
  };
  function set(A, M, b, x, y, z) { A[b * 3] = x; A[b * 3 + 1] = y; A[b * 3 + 2] = z; M[b] = 1; }
  const _cutB = new Float32Array(33), _cutM = new Uint8Array(11);
  const cutEase = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u));
  const cutWin = (t, t0, t1, fi, fo) => cutEase((t - t0) / fi) * (1 - cutEase((t - (t1 - fo)) / fo));
  function cutMix(A, w) { if (w <= 0) return; for (let b = 0; b < 11; b++) if (_cutM[b]) for (let k = 0; k < 3; k++) A[b * 3 + k] += (_cutB[b * 3 + k] - A[b * 3 + k]) * w; }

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
    const dap = aug && key === 'tiger';   // round 29: Taylor: Tiger daps you up and says "Big dog." (the 2023 PNC first tee)
    const T = aug ? 2.8 : 0, dur = dap ? 9.4 : aug ? 8.0 : 7.0, tip = T + (aug ? 1.0 : 2.2), F0 = cutYaw(fr, 1, -0.2), F1 = cutYaw(fr, 0.6, -1), Y0 = cutYaw(fr, 1, 0.15);
    if (dap) {   // the cap tip as before, then he walks over, you step in, the dap, a word, a nod
      const D = tip + 2.35, Pf = -0.4, Ps = 0.27;
      pro.keys = [{ t: 0, f: -0.25, s: 0.62, yaw: F0 }, { t: tip - 0.7, f: -0.25, s: 0.62, yaw: F0 }, { t: tip, f: -0.25, s: 0.62, yaw: F1 }, { t: tip + 1.4, f: -0.25, s: 0.62, yaw: F1 }, { t: D - 0.15, f: Pf, s: Ps, yaw: cutYaw(fr, 0, -1) }, { t: D + 1.5, f: Pf, s: Ps, yaw: cutYaw(fr, 0, -1) }, { t: D + 2.2, f: Pf + 0.05, s: Ps + 0.18, yaw: F0 }];
      pro.acts = [{ c: 'tip', t0: tip + 0.1, t1: tip + 1.5 }, { c: 'dap', t0: D, t1: D + 1.15, fi: 0.22, fo: 0.32 }];
      you.keys = [{ t: 0, f: -0.45, s: -0.62, yaw: Y0 }, { t: tip + 0.9, f: -0.45, s: -0.62, yaw: Y0 }, { t: tip + 1.5, f: -0.45, s: -0.62, yaw: cutYaw(fr, 0.6, 1) }, { t: tip + 1.7, f: -0.45, s: -0.62, yaw: cutYaw(fr, 0.6, 1) }, { t: D - 0.1, f: Pf, s: -Ps, yaw: cutYaw(fr, 0, 1) }, { t: D + 1.6, f: Pf, s: -Ps, yaw: cutYaw(fr, 0, 1) }, { t: D + 2.3, f: Pf, s: -Ps, yaw: cutYaw(fr, 0.6, 1) }];
      you.acts = [{ c: 'nod', t0: tip + 1.4, t1: tip + 2.2 }, { c: 'dap', t0: D, t1: D + 1.15, fi: 0.22, fo: 0.32 }, { c: 'nod', t0: D + 1.35, t1: D + 2.15 }];
    } else {
    pro.keys = [{ t: 0, f: -0.25, s: 0.62, yaw: F0 }, { t: tip - 0.7, f: -0.25, s: 0.62, yaw: F0 }, { t: tip, f: -0.25, s: 0.62, yaw: F1 }, { t: tip + 1.7, f: -0.25, s: 0.62, yaw: F1 }, { t: tip + 2.4, f: -0.25, s: 0.62, yaw: F0 }];
    pro.acts = [{ c: P.hat ? 'tip' : 'wave', t0: tip + 0.1, t1: tip + 1.6 }];
    you.keys = [{ t: 0, f: -0.45, s: -0.62, yaw: Y0 }, { t: tip + 0.9, f: -0.45, s: -0.62, yaw: Y0 }, { t: tip + 1.5, f: -0.45, s: -0.62, yaw: cutYaw(fr, 0.6, 1) }];
    you.acts = [{ c: 'nod', t0: tip + 1.4, t1: tip + 2.2 }, { c: 'wave', t0: tip + 1.9, t1: tip + 3.3 }];
    }
    ev.push({ t: tip + 0.2, fn: () => crowdReact('clap', fr.x, fr.z, { r: 40, fade: 90, min: 0.35, snd: 'applause', gain: 0.55 }) });
    const front = cutFit(fr, (k) => cutOrbit([-0.35, 0, 0.95], 0.3, 5.6 * k, -0.22, (dap ? 3.9 : 4.9) * k, 1.6, 1.5, 44, T, dur), [-0.35, 0]);
    // round 27: the pro's line as he tips his cap (Tiger: "Big dog."; your rival's changes with your head-to-head)
    const said = window.Pros && Pros.line(key, kind, info.seed, null, save.career && save.career.rival);
    const say = said ? (dap ? { t0: tip + 2.55, t1: Math.min(dur - 0.3, tip + 4.9), who: P.name, line: said } : { t0: tip + 0.15, t1: Math.min(dur - 0.3, tip + 3.4), who: P.name, line: said }) : null;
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
    const nm = yourName(), said = window.Pros && Pros.line(key, 'walkoff', info.seed, info.res, info.rv && (!info.rv.name || info.rv.name === Pros.RIVAL_NAME) ? info.rv : null);   // round 27: a line on the handshake (round 31: only Rickie's own result)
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
    fg.walkW = (fg.walkW || 0) + (Math.min(1, sp / 0.7) - (fg.walkW || 0)) * Math.min(1, dt * 8);
    fg.phase += moved / 1.15;
    const A = fg.A; CUT_CLIP.idle(t, fg.sd, A);
    if (fg.walkW > 0.01) { _cutM.fill(0); CUT_CLIP.walk(fg.phase, _cutB, _cutM); cutMix(A, fg.walkW); }
    for (const c of fg.acts) {
      const fi = c.fi != null ? c.fi : 0.35, fo = c.fo != null ? c.fo : 0.4, w = cutWin(t, c.t0, c.t1, fi, fo); if (w <= 0) continue;
      _cutM.fill(0); CUT_CLIP[c.c](t - c.t0, _cutB, _cutM); cutMix(A, w);
    }
    const lift = fg.walkW * 0.022 * Math.abs(Math.sin(fg.phase * Math.PI * 2));
    fg.root.position.set(p[0], cutGround(p[0], p[1]) + lift, p[1]); fg.root.rotation.y = yaw;
    for (let k = 0; k < 11; k++) fg.bones[k].rotation.set(A[k * 3], A[k * 3 + 1], A[k * 3 + 2]);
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

