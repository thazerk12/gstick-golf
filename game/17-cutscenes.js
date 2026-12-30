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
  // round 38 (Beta 1 gate: skin and shirts went muddy at Legends and Santaluz): while a scene runs, the figures' own light is
  // evened out, on this material only (the course keeps its look). The hemisphere's ground tint (green or tan) and some of the
  // sun's warmth are taken out of the light on the figures, and any side the sun doesn't reach gets a soft fill from the camera's
  // side up to about full light, so a colour reads as itself; lit sides are left as they are
  const cutFill = { value: 0 };
  matCut.onBeforeCompile = (sh) => {
    sh.uniforms.cutFill = cutFill;
    sh.vertexShader = 'uniform float cutFill;\n' + sh.vertexShader.replace('#include <lights_lambert_vertex>', `#include <lights_lambert_vertex>
      if (cutFill > 0.0) {
        vec3 lumW = vec3(0.299, 0.587, 0.114);
        vIndirectFront = mix(vIndirectFront, vec3(dot(vIndirectFront, lumW)), 0.65 * cutFill);
        vLightFront = mix(vLightFront, vec3(dot(vLightFront, lumW)), 0.35 * cutFill);
        float cutLv = dot(vLightFront + vIndirectFront, lumW) / PI;
        float cutFace = max(dot(normalize(transformedNormal), vec3(0.0, 0.0, 1.0)), 0.0);
        vIndirectFront += vec3(PI * cutFill * max(0.0, 0.92 - cutLv) * (0.45 + 0.55 * cutFace));
      }`);
  };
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
      // Beta 1 gate: wound outward whichever way the prism runs (a prism drawn downward, like every arm and the jacket's
      // sleeves, came out inside out, so the green sleeves only showed as a rim behind the shirt's arms: "a sleeveless vest")
      const u = [A[1][0] - A[0][0], A[1][1] - A[0][1], A[1][2] - A[0][2]], v = [Q[1][0] - A[0][0], Q[1][1] - A[0][1], Q[1][2] - A[0][2]];
      const nx = u[1] * v[2] - u[2] * v[1], nz = u[0] * v[1] - u[1] * v[0], inv = nx * (A[0][0] + A[1][0] - 2 * c0[0]) + nz * (A[0][2] + A[1][2] - 2 * c0[2]) < 0;
      for (let i = 0; i < n; i++) { const j = (i + 1) % n; if (inv) quad(A[j], A[i], Q[i], Q[j], bone, col, fl); else quad(A[i], A[j], Q[j], Q[i], bone, col, fl); }
      if (caps & 1) for (let i = 1; i < n - 1; i++) { if (inv) tri(A[0], A[i], A[i + 1], bone, col, fl); else tri(A[0], A[i + 1], A[i], bone, col, fl); }
      if (caps & 2) for (let i = 1; i < n - 1; i++) { if (inv) tri(Q[0], Q[i + 1], Q[i], bone, col, fl); else tri(Q[0], Q[i], Q[i + 1], bone, col, fl); }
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
    root.rotation.order = 'YXZ';   // round 38: the yaw, then a lean and a sway from the ankles
    const sd = Math.random();   // each figure's own phase and tempo (round 38: nobody breathes, sways or walks in step)
    return { root, bones, geos, jackets, tris: nTris, jTris: tris - nTris, o, A: new Float32Array(33), pos: { x: 0, z: 0, yaw: 0 }, phase: sd, keys: [], acts: [], sd, sp: 0.88 + 0.24 * ((sd * 7.31) % 1), ikq: [] };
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
  // Bone 5 / 6 is the right arm, 3 / 4 the left; the figure faces +z. Round 38 (Beta 1 gate, Taylor: the interactions are "stiff",
  // "don't feel real"): the same low-poly figures and the same keyframed scenes, posed in layers. Under everything an idle that never
  // stops (breathing, a slow weight shift from foot to foot, the head drifting), each figure at its own tempo so nobody moves in step.
  // A gesture adds the body to the arm: the torso leans and turns into a handshake, the head turns to the other person and nods,
  // the weight goes onto the front foot (a lean from the ankles). Arms that reach for something (a hand, a cap's brim, a wave
  // beside the head, a clap) are bent at the elbow by a two-bone solve on the figure's own upper-arm and forearm bones, so the hands
  // really meet and never pass through a head. Timing: a small wind-up before, the arm leading and the body following a beat later,
  // a slight overshoot and a settle after.
  //   clip(t, B, M, D, w, fg, c): t from the act's start, w its fade; B / M absolute angles (mixed by w), D added (already times w),
  //   D[33] / D[34] a lean / sway from the ankles; arm reaches go on fg.ikq as { side, w, pole, at(v) -> a point in torso space }
  const cutCl = (u) => (u < 0 ? 0 : u > 1 ? 1 : u);
  const cutR = (t, a, b) => cutEase((t - a) / (b - a));
  const cutBack = (u) => { u = cutEase(u); const c1 = 1.5, c3 = c1 + 1, v = u - 1; return 1 + c3 * v * v * v + c1 * v * v; };   // ease out with a small overshoot
  const cutBump = (t, a, b) => { const u = (t - a) / (b - a); return u <= 0 || u >= 1 ? 0 : Math.pow(Math.sin(u * Math.PI), 2); };
  function add(D, b, x, y, z, w) { D[b * 3] += x * w; D[b * 3 + 1] += y * w; D[b * 3 + 2] += z * w; }
  const _mo = new V3(), _md = new V3(), _mh = new V3();
  // the point where two people's right hands meet: halfway between their right shoulders, drop below them; toward pulls it back to
  // your own side, up lifts it (both figures ask for the same point, so the hands meet)
  function cutMeet(fg, o, drop, toward, up, v) {
    fg.bones[5].getWorldPosition(v);
    if (o) o.bones[5].getWorldPosition(_mo); else fg.bones[1].localToWorld(_mo.set(-0.1, 0.4, 0.9));
    _md.subVectors(_mo, v); _md.y = 0; const L = _md.length() || 1; _md.multiplyScalar(1 / L);
    v.add(_mo).multiplyScalar(0.5); v.y += up - drop; v.addScaledVector(_md, -toward);
    return fg.bones[1].worldToLocal(v);
  }
  const cutLoc = (fg, x, y, z, v) => v.set(x * (fg.o.w || 1), y * (fg.o.h || 1), z * (fg.o.w || 1));
  const CUT_CLIP = {
    // the base under everything (absolute): breathing in the chest and shoulders, the weight drifting between the feet, the head
    // looking about; fg.sd and fg.sp give each figure its own phase and tempo
    idle(t, fg, A) {
      const sd = fg.sd, k = t * fg.sp, b = k * 1.75 + sd * 6.28, br = Math.sin(b), bc = Math.cos(b);
      const sw = Math.sin(k * 0.52 + sd * 9.1), s2 = Math.sin(k * 0.37 + sd * 3.1), s3 = Math.sin(k * 0.83 + sd * 5.3), s4 = Math.sin(k * 0.61 + sd * 2.2);
      A.fill(0);
      A[0] = 0; A[2] = 0.022 * sw;   // hips drop to the free leg
      A[3] = 0.02 + 0.02 * br; A[4] = 0.03 * s2; A[5] = -0.014 * sw;   // chest: the breath, a little turn, upright over the hips
      A[6] = 0.03 * Math.sin(k * 0.5 + sd) - 0.012 * br; A[7] = 0.1 * s2 + 0.05 * s3; A[8] = 0.02 * s4;   // head
      A[9] = 0.04 * s4; A[11] = 0.08 + 0.02 * bc; A[12] = -0.2 - 0.04 * s3;   // left arm hangs, the elbow a little bent
      A[15] = 0.04 * Math.sin(k * 0.61 + sd * 2.2 + 1.3); A[17] = -0.08 - 0.02 * bc; A[18] = -0.2 + 0.04 * s3;   // right
      A[21] = -0.02 * Math.max(0, sw); A[23] = -0.022 * sw; A[24] = -0.02 * Math.max(0, -sw); A[26] = -0.022 * sw;   // legs stay upright
      A[27] = 0.05 * Math.max(0, sw); A[30] = 0.05 * Math.max(0, -sw);   // the free knee softens
    },
    walk(ph, A, M) {
      const w = Math.sin(ph * Math.PI * 2), c = Math.cos(ph * Math.PI * 2);
      set(A, M, 7, 0.42 * w, 0, 0); set(A, M, 8, -0.42 * w, 0, 0); set(A, M, 9, 0.55 * Math.max(-w, 0) + 0.1, 0, 0); set(A, M, 10, 0.55 * Math.max(w, 0) + 0.1, 0, 0);
      set(A, M, 3, -0.3 * w, 0, 0.08); set(A, M, 5, 0.3 * w, 0, -0.08); set(A, M, 4, -0.3 - 0.22 * Math.max(w, 0), 0, 0); set(A, M, 6, -0.3 - 0.22 * Math.max(-w, 0), 0, 0);
      set(A, M, 0, 0, -0.045 * w, 0.025 * c); set(A, M, 1, 0.05, 0.09 * w, -0.02 * c); set(A, M, 2, 0.03 - 0.02 * Math.abs(c), -0.06 * w, 0);
    },
    // a cap tip: the hand comes up to the front of the brim (elbow out to the side), a nod with a small bow from the chest that the
    // hand rides, then the hand comes off the brim forward, toward the person, and down
    tip(t, B, M, D, w, fg, c) {
      const up = cutR(t, -0.05, 0.5), fl = cutR(t, 0.8, 1.15), nod = cutBump(t, 0.42, 1.0);
      fg.ikq.push({ side: 'R', w: w * up, pole: [1, -0.3, 0.15], at: (v) => {
        const visor = fg.o.hat === 'visor', flat = fg.o.hat === 'flat';
        fg.bones[2].localToWorld(v.set(-0.075 * (fg.o.w || 1), (visor ? 0.11 : 0.13) * (fg.o.h || 1), (flat ? 0.26 : 0.245) * (fg.o.w || 1)));
        fg.bones[1].worldToLocal(v);
        return fl > 0 ? v.lerp(cutLoc(fg, -0.3, 0.34, 0.42, _mh), fl) : v;
      } });
      add(D, 2, 0.16 * nod, 0, -0.03 * up, w); add(D, 1, 0.05 * cutBump(t, 0.48, 1.08) - 0.015 * cutBump(t, 0, 0.3), 0.05 * up, 0, w);
      D[33] += 0.012 * cutBump(t, 0.45, 1.1) * w; add(D, 3, -0.06 * up, 0, 0.03, w);
    },
    // a wave to the gallery: the hand up beside the head, the elbow down and out, the hand going side to side from the elbow; the
    // body tips away from the raised arm and sways with it
    wave(t, B, M, D, w, fg, c) {
      const up = cutBack((t - 0.02) / 0.45), wag = Math.sin((t - 0.32) * Math.PI * 2 * 1.9 * fg.sp) * cutR(t, 0.25, 0.5) * (1 - 0.5 * cutR(t, 0.8, 1.3));
      fg.ikq.push({ side: 'R', w: w * cutR(t, 0, 0.32), pole: [0.35, -0.6, -1], at: (v) => cutLoc(fg, -(0.4 + 0.07 * wag), 0.58 - 0.025 * wag * wag + 0.05 * (up - 1), 0.12, v) });
      add(D, 1, -0.02 * up, 0.06 * up, -0.045 * up + 0.012 * wag, w); add(D, 2, -0.04 * up, 0, 0.03 * up, w); D[34] += -0.012 * up * w;
      add(D, 3, 0, 0, 0.05 * up, w);
    },
    // a handshake: the hand reaches for the other's (meeting halfway, the elbow bent), the chest leans and turns into it a beat behind
    // the arm, the weight goes onto the front foot; two or three pumps the body rides, a nod; c.two: the left hand on the other's arm
    shake(t, B, M, D, w, fg, c) {
      const o = c.with, k = c.k || 1, reach = cutR(t, 0.04, 0.42), pT = t - 0.44;
      const pump = pT > 0 ? 0.03 * Math.sin(pT * Math.PI * 2 * 2.3) * Math.max(0, 1 - pT / 0.8) : 0;
      fg.ikq.push({ side: 'R', w: w * reach, pole: [0.7, -1, -0.6], at: (v) => cutMeet(fg, o, 0.42, 0, pump, v) });
      if (c.two && o) fg.ikq.push({ side: 'L', w: w * cutR(t, 0.3, 0.62) * (1 - cutR(t, 0.95, 1.25)), pole: [0.8, -1, -0.3], at: (v) => { o.bones[6].getWorldPosition(v); v.y += 0.03; return fg.bones[1].worldToLocal(v); } });
      else add(D, 3, -0.18 * reach, 0, 0.06 * reach, w), add(D, 4, -0.25 * reach, 0, 0, w);
      const lean = cutBack((t - 0.1) / 0.5) * k;
      add(D, 1, 0.09 * lean + 0.5 * pump * cutCl(pT * 4), 0.13 * k * cutR(t, 0.06, 0.42), 0, w);
      add(D, 2, 0.13 * cutBump(t, 0.5, 1.05) - 0.03 * reach, 0, 0, w);
      D[33] += 0.03 * k * cutBack((t - 0.16) / 0.55) * w;
      add(D, 9, 0.08 * reach, 0, 0, w); add(D, 7, -0.04 * reach, 0, 0, w);   // the back knee softens as the weight goes forward
    },
    // round 29: Tiger's dap ("Big dog."): a wind-up (the hand drawn back and up, the chin lifts), the hand swings in to meet the
    // other's (a slap with a touch of overshoot that turns into a clasp), the bodies lean in, a little shake, then the hands slide
    // apart and everyone settles; c.k < 1 for the one who answers it
    dap(t, B, M, D, w, fg, c) {
      const o = c.with, k = c.k || 1, wind = cutR(t, 0.05, 0.26) * (1 - cutR(t, 0.26, 0.42)), sw = cutBack((t - 0.22) / 0.3), sl = cutR(t, 0.8, 1.08);
      const sh = t > 0.5 ? 0.035 * Math.sin((t - 0.5) * 15) * Math.max(0, 1 - (t - 0.5) / 0.45) : 0;
      fg.ikq.push({ side: 'R', w: w * cutR(t, -0.1, 0.38), pole: [0.8, -0.9, -0.5], at: (v) => cutMeet(fg, o, 0.22 + 0.06 * sl, 0.17 * (1 - sw) + 0.12 * sl, 0.08 * wind + sh, v) });
      const lean = cutBack((t - 0.26) / 0.42) * k;
      add(D, 1, -0.04 * wind + 0.1 * lean, 0.16 * k * cutR(t, 0.2, 0.44), 0, w);
      add(D, 2, -0.11 * wind * k + 0.13 * cutBump(t, 0.5, 1.0), 0, 0, w);
      add(D, 3, -0.12 * lean, 0, 0.06 * lean, w); add(D, 4, -0.3 * lean, 0, 0, w);
      D[33] += (0.035 * lean - 0.012 * wind) * w; add(D, 9, 0.07 * lean, 0, 0, w);
    },
    applaud(t, B, M, D, w, fg, c) {
      const ph = t * 3.0 * fg.sp * Math.PI * 2, op = 0.5 + 0.5 * Math.sin(ph), on = cutR(t, 0, 0.3);
      for (const [sd, s] of [['L', 1], ['R', -1]]) fg.ikq.push({ side: sd, w: w * on, pole: [1, -1, -0.4], at: (v) => cutLoc(fg, s * (0.022 + 0.075 * op), 0.12 + 0.01 * op, 0.34, v) });
      add(D, 1, 0.03 + 0.012 * Math.sin(ph - 0.6), 0, 0, w); add(D, 2, 0.04 + 0.02 * Math.sin(ph - 1.0), 0, 0, w);
    },
    // both arms up, elbows out, fists pumping, the chest and head back
    cheer(t, B, M, D, w, fg, c) {
      const L = c.t1 - c.t0, up = cutBack(t / 0.62), dn = cutR(t, L - 0.6, L - 0.2), b = Math.sin(t * 2.2 * fg.sp * Math.PI * 2) * cutR(t, 0.35, 0.6) * (1 - dn);
      const k = cutCl(up) * (1 - dn);   // the fists go up in front and come down in front (not out round the sides)
      for (const [sd, s] of [['L', 1], ['R', -1]]) fg.ikq.push({ side: sd, w: w * cutR(t, -0.05, 0.42), pole: [1, -0.1, -0.8], at: (v) => cutLoc(fg, s * (0.16 + 0.08 * k), 0.22 + (0.62 + 0.05 * b * s) * up * (1 - dn), 0.38 - 0.18 * k, v) });
      add(D, 1, -0.07 * up * (1 - dn) + 0.02 * b, 0.03 * b, 0, w); add(D, 2, -0.2 * up * (1 - dn), 0, 0, w); D[33] -= 0.015 * up * (1 - dn) * w;
    },
    // Tiger holds the jacket open (the held jacket rides these hands: the arm angles are as they were); a small lean over it
    hold(t, B, M, D, w) { set(B, M, 3, -1.25, -0.3, 0.15); set(B, M, 5, -1.25, 0.3, -0.15); set(B, M, 4, -0.55, 0, 0); set(B, M, 6, -0.55, 0, 0); add(D, 1, 0.04, 0, 0, w); add(D, 2, 0.08, 0, 0, w); },
    // your arms going back into the sleeves: shoulders back, a little bow, the head down to see the buttons
    back(t, B, M, D, w) { set(B, M, 3, 0.6, 0, 0.3); set(B, M, 5, 0.6, 0, -0.3); set(B, M, 4, -0.3, 0, 0); set(B, M, 6, -0.3, 0, 0); add(D, 1, 0.06 * cutR(t, 0.1, 0.5), 0, 0, w); add(D, 2, 0.14 * cutR(t, 0.2, 0.6), 0, 0, w); },
    // a nod the chest follows a beat behind
    nod(t, B, M, D, w) { add(D, 2, 0.22 * cutBump(t, 0, 0.8), 0, 0, w); add(D, 1, 0.04 * cutBump(t, 0.08, 0.9), 0, 0, w); },
    // round 38 (the 1st tee's starter): the clipboard held against the chest in the left hand, all scene long
    board(t, B, M, D, w, fg) { fg.ikq.push({ side: 'L', w, pole: [1, -1, -0.3], at: (v) => cutLoc(fg, 0.06, 0.2 + 0.006 * Math.sin(t * 1.7), 0.27, v) }); },
    // the starter calls you to the tee: the right hand opens toward you, palm up, the head with it, a small bow on your name
    present(t, B, M, D, w, fg, c) {
      const up = cutBack((t - 0.05) / 0.5), o = c.to && c.to.root ? c.to : null;
      fg.ikq.push({ side: 'R', w: w * cutR(t, 0, 0.4), pole: [1, -1, -0.2], at: (v) => {
        if (!o) return cutLoc(fg, -0.32, 0.12, 0.36, v);
        o.root.getWorldPosition(v); v.y = fg.root.position.y + 1.05 * (fg.o.h || 1); fg.bones[1].worldToLocal(v);
        const d = Math.hypot(v.x, v.z) || 1; return v.set((v.x / d) * 0.42 * (fg.o.w || 1), 0.12 + 0.03 * up, Math.max(0.2, (v.z / d) * 0.42) * (fg.o.w || 1));
      } });
      add(D, 1, 0.05 * cutBump(t, 0.5, 1.4), 0.08 * up, 0, w); add(D, 2, 0.12 * cutBump(t, 0.6, 1.3), 0, 0, w);
    },
  };
  function set(A, M, b, x, y, z) { A[b * 3] = x; A[b * 3 + 1] = y; A[b * 3 + 2] = z; M[b] = 1; }
  const _cutB = new Float32Array(33), _cutM = new Uint8Array(11), _cutD = new Float32Array(36);
  const cutEase = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u));
  const cutWin = (t, t0, t1, fi, fo) => cutEase((t - t0) / fi) * (1 - cutEase((t - (t1 - fo)) / fo));
  function cutMix(A, w) { if (w <= 0) return; for (let b = 0; b < 11; b++) if (_cutM[b]) for (let k = 0; k < 3; k++) A[b * 3 + k] += (_cutB[b * 3 + k] - A[b * 3 + k]) * w; }
  // the arm reaches: a two-bone solve in torso space (the shoulder, the elbow on the side the pole points to, the hand on the point),
  // turned into the upper arm's and forearm's rotations and blended in by the reach's weight
  const _ik = { sq: new THREE.Quaternion(), q0: new THREE.Quaternion(), h: new V3(), t: new V3(), d: new V3(), p: new V3(), u: new V3(), f: new V3(), x: new V3(), y: new V3(), z: new V3(), m: new THREE.Matrix4(), q: new THREE.Quaternion(), q2: new THREE.Quaternion(), ax: new V3(1, 0, 0) };
  function cutIK(fg) {
    const W = fg.o.w || 1, H = fg.o.h || 1, I = _ik;
    for (const r of fg.ikq) {
      if (!(r.w > 0.001)) continue;
      const sg = r.side === 'L' ? 1 : -1, ub = r.side === 'L' ? 3 : 5, lb = ub + 1, S0 = fg.bones[ub].position;
      const L1 = fg.bones[lb].position.length(), L2 = Math.hypot(0.007 * W, 0.29 * H, 0.015 * W);
      r.at(I.t);
      const w = Math.min(1, r.w);
      if (w < 1) {   // on the way in or out the hand travels from where the pose underneath has it, round the shoulder (direction
        // and reach blended apart, so a hand going overhead swings up in front and never through the shoulder)
        fg.bones[lb].localToWorld(I.h.set(0.007 * W * sg, -0.29 * H, 0.015 * W)); fg.bones[1].worldToLocal(I.h);
        I.h.sub(S0); I.t.sub(S0); const dh = I.h.length() || 1e-4, dt = I.t.length() || 1e-4;
        I.h.multiplyScalar(1 / dh); I.t.multiplyScalar(1 / dt);
        I.sq.setFromUnitVectors(I.h, I.t); I.sq.slerp(I.q0, 1 - w); I.t.copy(I.h).applyQuaternion(I.sq).multiplyScalar(dh + (dt - dh) * w).add(S0);
      }
      I.d.subVectors(I.t, S0); let d = I.d.length(); if (!(d > 1e-4)) continue; I.d.multiplyScalar(1 / d);
      d = Math.min(Math.max(d, Math.abs(L1 - L2) + 0.03), (L1 + L2) * 0.985);
      const ca = Math.min(1, Math.max(-1, (L1 * L1 + d * d - L2 * L2) / (2 * L1 * d))), sa = Math.sqrt(1 - ca * ca);
      I.p.set(r.pole[0] * sg, r.pole[1], r.pole[2]); I.p.addScaledVector(I.d, -I.p.dot(I.d));
      if (I.p.lengthSq() < 1e-8) I.p.set(sg, -0.5, -0.6).addScaledVector(I.d, -I.p.dot(I.d)); I.p.normalize();
      I.u.copy(I.d).multiplyScalar(ca).addScaledVector(I.p, sa);
      I.f.copy(I.d).multiplyScalar(d).addScaledVector(I.u, -L1).normalize();
      I.y.copy(I.u).negate(); I.z.copy(I.f).addScaledVector(I.u, -I.f.dot(I.u));
      if (I.z.lengthSq() < 1e-8) I.z.copy(I.p).negate().addScaledVector(I.u, -I.z.dot(I.u));
      I.z.normalize(); I.x.crossVectors(I.y, I.z);
      I.m.makeBasis(I.x, I.y, I.z); I.q.setFromRotationMatrix(I.m);
      I.q2.setFromAxisAngle(I.ax, -Math.acos(Math.min(1, Math.max(-1, I.f.dot(I.u)))));
      const wr = cutEase(w * 2.2);   // smooth at both ends (no kink in the arm's speed)
      fg.bones[ub].quaternion.slerp(I.q, wr); fg.bones[lb].quaternion.slerp(I.q2, wr);
      fg.bones[ub].updateMatrixWorld(true);
    }
    fg.ikq.length = 0;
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
  // round 38: one smooth move through a few points (Catmull-Rom), u from 0 to 1 over the whole path
  function cutSpline(P, u) {
    const n = P.length - 1, x = Math.min(n - 1e-6, Math.max(0, u * n)), i = Math.floor(x), s = x - i;
    const p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(n, i + 2)], o = [];
    for (let k = 0; k < p1.length; k++) o.push(0.5 * (2 * p1[k] + (p2[k] - p0[k]) * s + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * s * s + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * s * s * s));
    return o;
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
  // ---- round 38 (Beta 1 gate: the 1st-tee scenes showed you alone on open fairway): the 1st tee itself. The tee's own ground (a
  // raised, finely mown box, striped, with its edge), the tee markers, a starter with a clipboard, your playing partners (the group
  // and tee time the tour card shows), and from the Farmers on a gallery behind ropes (a few onlookers before that). Taylor's rule:
  // the crowd grows event by event, so the gallery follows the course's crowd size (Little Course ~10 a hole up to Augusta ~520)
  const matTee = new THREE.MeshLambertMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6 }); matTee.name = 'matTee';
  { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0.01, 0, 0, 0, 0.01, 0], 3)); g.setAttribute('color', new THREE.Float32BufferAttribute([1, 1, 1, 1, 1, 1, 1, 1, 1], 3)); g.computeVertexNormals(); const pr = new THREE.Mesh(g, matTee); pr.visible = false; scene.add(pr); }
  const CUT_STARTER = { w: 1.04, h: 0.97, belly: 1.12, hat: null, long: true, col: { skin: 0xE8BE9C, shirt: 0x1F2D4A, pants: 0x8A8478, shoes: 0x2A2018, hair: 0xB9B3A8, belt: 0x2A2018, collar: 0xF4F1EA } };
  const CUT_MARK = { local: 0x2F63B5, dev: 0xF4F1EA, tour: 0x1A1A1A, major: 0xC9A43C, masters: 0x1C6B44 };
  const CUT_LOOK0 = { pants: 0x2B3550, shoes: 0xF4F1EA, belt: 0x2A2420, hair: 0x3A2B22, hat: 0xF4F1EA };
  function cutRng(seed) { let h = 2166136261; for (const ch of String(seed)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0; return () => { h = (Math.imul(h ^ (h >>> 15), 2246822507) + 0x9e3779b9) >>> 0; return (h >>> 8) / 16777216; }; }
  // flat-shaded pieces in world space: triangles, boxes on three axes, a box along a segment
  function cutKit() {
    const p = [], c = [], _c = new THREE.Color(), _a = new V3(), _b = new V3();
    const tri = (a, b, d, col, up) => {
      if (up) { _a.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); _b.set(d[0] - a[0], d[1] - a[1], d[2] - a[2]); if (_a.cross(_b).y < 0) { const t = b; b = d; d = t; } }
      _c.setHex(col); for (const v of [a, b, d]) { p.push(v[0], v[1], v[2]); c.push(_c.r, _c.g, _c.b); }
    };
    const K = {
      tri, quad: (a, b, d, e, col, up) => { tri(a, b, d, col, up); tri(a, d, e, col, up); },
      box(o, ex, ey, ez, col, top) {   // centre o, half axes ex, ey, ez (right-handed); top: another colour on the +y face
        const P = (x, y, z) => [o[0] + ex[0] * x + ey[0] * y + ez[0] * z, o[1] + ex[1] * x + ey[1] * y + ez[1] * z, o[2] + ex[2] * x + ey[2] * y + ez[2] * z];
        const F = [[[1, -1, -1], [1, 1, -1], [1, 1, 1], [1, -1, 1]], [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]], [[-1, 1, -1], [-1, 1, 1], [1, 1, 1], [1, 1, -1]],
          [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]], [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]], [[-1, -1, -1], [-1, 1, -1], [1, 1, -1], [1, -1, -1]]];
        F.forEach((q, i) => K.quad(P(...q[0]), P(...q[1]), P(...q[2]), P(...q[3]), i === 2 && top != null ? top : col));
      },
      ybox(x, y, z, hx, hy, hz, yaw, col, top) { const cs = Math.cos(yaw), sn = Math.sin(yaw); K.box([x, y, z], [cs * hx, 0, -sn * hx], [0, hy, 0], [sn * hz, 0, cs * hz], col, top); },
      seg(A, B, r, col) {
        const d = new V3(B[0] - A[0], B[1] - A[1], B[2] - A[2]), L = d.length(); if (L < 1e-4) return; d.multiplyScalar(1 / L);
        const ex = new V3(0, 1, 0).cross(d); if (ex.lengthSq() < 1e-6) ex.set(1, 0, 0); ex.normalize(); const ey = new V3().crossVectors(d, ex);
        K.box([(A[0] + B[0]) / 2, (A[1] + B[1]) / 2, (A[2] + B[2]) / 2], ex.multiplyScalar(r).toArray(), ey.multiplyScalar(r).toArray(), d.multiplyScalar(L / 2).toArray(), col);
      },
      mesh(mat) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.computeVertexNormals(); return { m: new THREE.Mesh(g, mat), g }; },
    };
    return K;
  }
  // figures that only stand there, posed once and merged into one mesh (one draw for the whole gallery), shadows into another
  function cutMerge(list) {
    const p = [], c = [], sp = [], v = new V3();
    for (const fg of list) {
      fg.root.updateMatrixWorld(true);
      fg.root.traverse((m) => {
        if (!m.isMesh || !m.geometry) return;
        const P = m.geometry.getAttribute('position'), C = m.geometry.getAttribute('color');
        if (m.material === matShadow) { for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld); sp.push(v.x, v.y, v.z); } return; }
        for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld); p.push(v.x, v.y, v.z); c.push(C.getX(i), C.getY(i), C.getZ(i)); }
      });
      for (const g of fg.geos) g.dispose();
    }
    const root = new THREE.Group(), geos = [];
    if (p.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.computeVertexNormals(); root.add(new THREE.Mesh(g, matCut)); geos.push(g); }
    if (sp.length) {   // the shadows' circles come indexed (CircleGeometry): rebuilt as fans per figure
      const one = new THREE.CircleGeometry(1, 14).rotateX(-Math.PI / 2), idx = one.index.array, n = one.getAttribute('position').count, q = [];
      for (let k = 0; k + n <= sp.length / 3; k += n) for (let i = 0; i < idx.length; i++) { const j = (k + idx[i]) * 3; q.push(sp[j], sp[j + 1], sp[j + 2]); }
      one.dispose();
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(q, 3)); const m = new THREE.Mesh(g, matShadow); m.renderOrder = 2; root.add(m); geos.push(g);
    }
    return { root, geos };
  }
  // a figure's look from a pairing (pros.js LOOKS, or the tour home's made-up junior looks), filled out to everything a figure needs
  const cutLookOf = (L) => { L = L || {}; return Object.assign({ w: 1, h: 1, belly: 1 }, L, { col: Object.assign({}, CUT_LOOK0, L.col || {}) }); };
  // the group and tee time the tour card shows for this stop (23b's pairingFor), or null
  function cutPairing(stop) { try { return typeof pairingFor === 'function' ? pairingFor(stop) : null; } catch (e) { return null; } }
  // the tee: the ground, the markers, the starter (keys/acts set by the scene), and the gallery. Returns { extra, figs, starter, clap(t) }
  function cutTeeBox(fr, St, info, opts) {
    const h = G.hole, th = themeFor(h), K = cutKit(), extra = [], figs = [], rnd = cutRng('tee:' + St.id + ':' + (info.seed || ''));
    const Y = (f, s, up) => { const q = cutW(fr, f, s); return [q[0], cutGround(q[0], q[1]) + (up || 0), q[1]]; };
    // the ground: a raised box of finer grass, mown in stripes across the line of play, with a darker cut edge round it
    const f0 = -3.8, f1 = 1.7, s0 = -2.5, s1 = 2.5, E = 0.32, fs = [f0 - E], ss = [s0 - E];
    for (let f = f0; f < f1 - 1e-6; f += 0.55) fs.push(f); fs.push(f1, f1 + E);
    for (let s = s0; s < s1 - 1e-6; s += 0.5) ss.push(s); ss.push(s1, s1 + E);
    const lift = (col, k) => { const q = new THREE.Color(col); q.offsetHSL(0, 0, k); return q.getHex(); };
    const T0 = lift(th.tee, 0.035), T1 = lift(th.tee, -0.02), EDGE = lift(th.first != null ? th.first : th.tee, -0.06);
    const yAt = (i, j) => (i === 0 || j === 0 || i === fs.length - 1 || j === ss.length - 1 ? 0.004 : 0.045);
    for (let i = 0; i < fs.length - 1; i++) for (let j = 0; j < ss.length - 1; j++) {
      const edge = i === 0 || j === 0 || i === fs.length - 2 || j === ss.length - 2, col = edge ? EDGE : (Math.floor((fs[i] - f0) / 1.1 + 1e-6) % 2 ? T1 : T0);
      K.quad(Y(fs[i], ss[j], yAt(i, j)), Y(fs[i + 1], ss[j], yAt(i + 1, j)), Y(fs[i + 1], ss[j + 1], yAt(i + 1, j + 1)), Y(fs[i], ss[j + 1], yAt(i, j + 1)), col, true);
    }
    const pad = K.mesh(matTee), padRoot = new THREE.Group(); padRoot.add(pad.m); extra.push({ root: padRoot, geos: [pad.g] });
    // the markers, just ahead of the ball, either side; then the rope, its posts and the gallery behind it
    const M = cutKit(), mc = CUT_MARK[St.level] || CUT_MARK.tour, yaw = fr.ang;
    for (const s of [-1.3, 1.3]) { const q = Y(0.45, s, 0.045); M.ybox(q[0], q[1] + 0.025, q[2], 0.1, 0.025, 0.07, yaw, 0x2A2A2A); M.ybox(q[0], q[1] + 0.1, q[2], 0.085, 0.05, 0.06, yaw, mc); }
    const ropes = St.level === 'tour' || St.level === 'major' || St.level === 'masters';
    const size = Math.max(crowdSizeFor(G.def, h) || 0, CROWD_SIZE[h.courseKey] || 0) * (CROWD_TIER[save.settings && save.settings.crowd] != null ? CROWD_TIER[save.settings.crowd] : 1);
    const n = !size ? 0 : ropes ? Math.min(42, Math.max(10, Math.round(6 + size * 0.065))) : Math.round(size * 0.07);
    const RF = opts && opts.far ? 7.8 : 4.7, SW = 6.2;
    if (ropes && n) {
      let prev = null;
      for (let s = -SW; s <= SW + 1e-6; s += SW / 3.5) {
        const b = Y(-RF, s, 0), t = [b[0], b[1] + 0.72, b[2]];
        M.seg(b, t, 0.022, 0x3D4B3A);
        if (prev) { const mid = [(prev[0] + t[0]) / 2, (prev[1] + t[1]) / 2 - 0.07, (prev[2] + t[2]) / 2]; M.seg(prev, mid, 0.011, 0xF1EAD8); M.seg(mid, t, 0.011, 0xF1EAD8); }
        prev = t;
      }
    }
    const mk = M.mesh(matCut), mkRoot = new THREE.Group(); mkRoot.add(mk.m); extra.push({ root: mkRoot, geos: [mk.g] });
    // the gallery: spots behind the rope (or loosely behind the tee), the middle first (what the camera sees), clear of water and trunks
    const spots = [];
    for (let r = 0; r < 4; r++) for (let s = -SW + 0.4; s <= SW - 0.4; s += 0.72) {
      const f = ropes ? -RF - 0.7 - 0.78 * r + (rnd() - 0.5) * 0.25 : -4.3 - 0.95 * r + (rnd() - 0.5) * 0.5, ss2 = s + (rnd() - 0.5) * 0.3 + (r % 2) * 0.36;
      const q = cutW(fr, f, ss2); if (h.surface(q[0], q[1]) === S.WATER) continue;
      let bad = false; for (const t of h.treesNear(q[0], q[1])) if ((t.x - q[0]) ** 2 + (t.z - q[1]) ** 2 < 1.1) bad = true; if (bad) continue;
      spots.push({ f, s: ss2, k: Math.abs(ss2) * (ropes ? 1 : 0.6) + r * 1.4 + rnd() * 0.8 });
    }
    spots.sort((a, b) => a.k - b.k);
    const pick = (A) => A[Math.floor(rnd() * A.length) % A.length], still = [], live = [];
    spots.slice(0, n).forEach((q, i) => {
      const hat = rnd(), look = { w: 0.92 + rnd() * 0.18, h: 0.92 + rnd() * 0.14, belly: 0.95 + rnd() * 0.25, hat: hat < 0.45 ? 'cap' : hat < 0.55 ? 'visor' : null, hairLong: rnd() < 0.25,
        col: { skin: pick(PAT_COL.skin), hair: pick(PAT_COL.hair), shirt: pick(PAT_COL.shirt), pants: pick(PAT_COL.pants), hat: pick(PAT_COL.hat), shoes: rnd() < 0.5 ? 0xF4F1EA : 0x3A2B22, belt: 0x2A2420 } };
      const fg = cutFigure(look), to = cutYaw(fr, -q.f - 0.4, -q.s * 0.85) + (rnd() - 0.5) * 0.3;
      if (i < 4) { fg.keys = [{ t: 0, f: q.f, s: q.s, yaw: to }]; fg.acts = []; fg.noFit = true; live.push(fg); return; }
      const p = Y(q.f, q.s, 0); fg.root.position.set(p[0], p[1], p[2]); fg.root.rotation.set(0, to, 0);
      CUT_CLIP.idle(rnd() * 20, fg, fg.A); for (let k = 0; k < 11; k++) fg.bones[k].rotation.set(fg.A[k * 3], fg.A[k * 3 + 1], fg.A[k * 3 + 2]);
      still.push(fg);
    });
    if (still.length) extra.push(cutMerge(still));
    figs.push(...live);
    // the starter: to the side of the tee, behind you, a clipboard in his left hand
    const starter = opts && opts.starter === false ? null : cutFigure(CUT_STARTER);
    if (starter) {
      const B = cutKit(); B.ybox(0, -0.27, 0.075, 0.11, 0.008, 0.15, 0, 0x8A6A44, 0xF6F4EE);   // board and paper, in the hand's own bone
      const bm = B.mesh(matCut); bm.m.position.copy(new V3(0.222 - PAT.PIVOT[4][0], 0.83 - PAT.PIVOT[4][1] + 0.27, 0.03 - PAT.PIVOT[4][2])); bm.m.rotation.x = -0.25;
      starter.bones[4].add(bm.m); starter.geos.push(bm.g); figs.push(starter);
    }
    // the live gallery claps at t (and keeps watching the tee)
    const clap = (t0, t1) => { for (const fg of live) fg.acts.push({ c: 'applaud', t0: t0 + rnd() * 0.3, t1: t1 + rnd() * 0.4 }); };
    return { extra, figs, starter, clap, n, ropes };
  }
  // first tee, round 1: you, the stop's pro (or just you and the gallery at the local events), the TV caption. Round 38: on the
  // tee box itself, with the starter, your playing partners (the group and tee time the tour card shows) and the gallery
  CUTSC.intro = (info) => {
    const St = CS[info.stop], kind = info.welcome ? 'welcome' : 'intro', key = cutCast(info.stop, info.seed, kind), P = key && CUT_PRO[key], b = G.ball, fr = cutFrame(b.x, b.z, G.aim);
    if (info.welcome && !P) return null;
    const you = cutFigure(CUT_YOU), figs = [you], ev = [], aug = St.level === 'masters' && !info.welcome;
    const pair = info.welcome ? null : cutPairing(info.stop), nm = yourName();
    const inits = (n) => (typeof initName === 'function' ? initName(n) : n), mates = [];
    let names = P ? [nm, P.name] : [nm];
    if (pair) {
      names = [nm];
      for (const m of pair.group) { if (P && (m.name === P.full || inits(m.name) === P.name)) { names.push(P.name); continue; } names.push(inits(m.name)); mates.push(m); }
      if (P && names.indexOf(P.name) < 0) names.push(P.name);   // a pro who isn't in your group still comes over to greet you
    }
    const cap = { t0: 0.7, t: St.event.toUpperCase() + ' · ROUND 1', s: info.welcome ? 'Augusta National · the 1st tee' : (pair ? pair.tee : cutTeeTime(info.seed)) + ' · 1st tee', n: names.join(', ') };
    // the tee: ground, markers, the gallery (in sc.extra), the starter and your partners (posed with the scene, sc.crew)
    const tee = cutTeeBox(fr, St, info, { far: St.level === 'masters', starter: !info.welcome });
    const crew = tee.figs.slice(), crewRoot = new THREE.Group(), crewGeos = [];
    const extra = tee.extra.concat([{ root: crewRoot, geos: crewGeos }]);
    const at = (fg, f, s, lookF, lookS) => { fg.keys = [{ t: 0, f, s, yaw: cutYaw(fr, lookF - f, lookS - s) }]; };
    const solo = !P, Yf = solo ? -0.35 : -0.45, Ys = solo ? -0.85 : -0.62, A = aug ? 0.5 : 0.35;   // A: the starter calls you to the tee
    const slots = solo ? [[-1.25, 0.05], [-1.9, 0.6]] : aug ? [[-2.1, 0.95], [-2.7, 0.15]] : [[-1.9, 1.0], [-2.4, -0.1]];
    mates.slice(0, 2).forEach((m, i) => {
      const fg = cutFigure(cutLookOf(m.look)); crew.push(fg);
      at(fg, slots[i][0], slots[i][1], Yf * 0.5, Ys * 0.4 + (solo ? -0.2 : 0));
      fg.acts = [{ c: 'applaud', t0: A + 1.0 + 0.2 * i, t1: A + 2.3 + 0.25 * i, to: you }, { c: 'nod', t0: A + 2.6 + 0.3 * i, t1: A + 3.4 + 0.3 * i, to: you }];
      fg.fitMax = 54; if (aug) fg.noFit = true;   // Augusta: the dap fills the shot; the group stands behind it
    });
    const st = tee.starter;
    if (st) {
      const sf = solo ? -1.6 : aug ? -2.7 : -2.15, ss = solo ? -1.75 : aug ? -1.25 : -1.1; at(st, sf, ss, Yf, Ys);
      st.acts = [{ c: 'board', t0: -1, t1: 99, fi: 0.01, fo: 0.01 }, { c: 'present', t0: A, t1: A + 1.7, to: you }, { c: 'nod', t0: A + 1.9, t1: A + 2.7, to: you }];
      st.fitMax = 54; if (aug) st.noFit = true;
    }
    tee.clap(A + 0.9, A + 2.6);
    for (const fg of crew) { crewRoot.add(fg.root); crewGeos.push(...fg.geos); }
    const out = (o) => Object.assign(o, { extra, crew });
    if (!P) {
      you.keys = [{ t: 0, f: Yf, s: Ys, yaw: cutYaw(fr, 1, 0.25) }];
      you.acts = [{ c: 'wave', t0: 2.0, t1: 3.6, to: 'cam' }, { c: 'nod', t0: 3.7, t1: 4.5, to: 'cam' }];
      ev.push({ t: 1.4, fn: () => crowdReact('clap', fr.x, fr.z, { r: 40, fade: 80, min: 0.3, snd: 'applause', gain: 0.45 }) });
      const cam = cutFit(fr, (k) => cutOrbit([-0.6, -0.5, 0.95], 0.45, 4.6 * k, -0.25, 4.0 * k, 1.55, 1.45, 44, 0, 5.6), [-0.6, -0.5]);
      return out({ dur: 5.6, fr, figs, cam, ev, cap });
    }
    const pro = cutFigure(P); figs.push(pro);
    // Augusta opens on a shot from behind your caddie (your name on the jumpsuit), then the same front orbit as everywhere
    const dap = aug && key === 'tiger';   // round 29: Taylor: Tiger daps you up and says "Big dog." (the 2023 PNC first tee)
    const T = aug ? 2.8 : 0, tip = T + (aug ? 1.0 : 2.2), D = T + 1.6, dur = dap ? D + 2.8 : aug ? 8.0 : 7.0, F0 = cutYaw(fr, 1, -0.2), F1 = cutYaw(fr, 0.6, -1), Y0 = cutYaw(fr, 1, 0.15);
    if (dap) {   // Taylor: keep the dap, the cap tip can go: he turns, walks straight over, you step in, the dap and "Big dog.", a nod
      const Pf = -0.4, Ps = 0.27, W = T + 0.45;
      pro.keys = [{ t: 0, f: -0.25, s: 0.62, yaw: F0 }, { t: W - 0.3, f: -0.25, s: 0.62, yaw: F0 }, { t: W, f: -0.25, s: 0.62, yaw: F1 }, { t: D - 0.15, f: Pf, s: Ps, yaw: cutYaw(fr, 0, -1) }, { t: D + 1.5, f: Pf, s: Ps, yaw: cutYaw(fr, 0, -1) }, { t: D + 2.2, f: Pf + 0.05, s: Ps + 0.18, yaw: F0 }];
      pro.acts = [{ c: 'dap', t0: D, t1: D + 1.15, fi: 0.3, fo: 0.34, with: you, to: you }];
      you.keys = [{ t: 0, f: -0.45, s: -0.62, yaw: Y0 }, { t: W, f: -0.45, s: -0.62, yaw: Y0 }, { t: W + 0.35, f: -0.45, s: -0.62, yaw: cutYaw(fr, 0.6, 1) }, { t: D - 0.1, f: Pf, s: -Ps, yaw: cutYaw(fr, 0, 1) }, { t: D + 1.6, f: Pf, s: -Ps, yaw: cutYaw(fr, 0, 1) }, { t: D + 2.3, f: Pf, s: -Ps, yaw: cutYaw(fr, 0.6, 1) }];
      you.acts = [{ c: 'dap', t0: D + 0.06, t1: D + 1.2, fi: 0.3, fo: 0.34, with: pro, to: pro, k: 0.75 }, { c: 'nod', t0: D + 1.35, t1: D + 2.15, to: pro }];   // round 38: you answer it a beat behind him
    } else {
    pro.keys = [{ t: 0, f: -0.25, s: 0.62, yaw: F0 }, { t: tip - 0.7, f: -0.25, s: 0.62, yaw: F0 }, { t: tip, f: -0.25, s: 0.62, yaw: F1 }, { t: tip + 1.7, f: -0.25, s: 0.62, yaw: F1 }, { t: tip + 2.4, f: -0.25, s: 0.62, yaw: F0 }];
    pro.acts = [{ c: P.hat ? 'tip' : 'wave', t0: tip + 0.1, t1: tip + 1.6, to: you }];
    you.keys = [{ t: 0, f: -0.45, s: -0.62, yaw: Y0 }, { t: tip + 0.9, f: -0.45, s: -0.62, yaw: Y0 }, { t: tip + 1.5, f: -0.45, s: -0.62, yaw: cutYaw(fr, 0.6, 1) }];
    you.acts = [{ c: 'nod', t0: tip + 1.4, t1: tip + 2.2, to: pro }, { c: 'wave', t0: tip + 1.9, t1: tip + 3.3, to: 'cam' }];
    }
    ev.push({ t: dap ? D + 0.4 : tip + 0.2, fn: () => crowdReact('clap', fr.x, fr.z, { r: 40, fade: 90, min: 0.35, snd: 'applause', gain: 0.55 }) });
    const front = cutFit(fr, (k) => cutOrbit([-0.45, 0.05, 0.95], 0.3, 5.6 * k, -0.22, (dap && !aug ? 3.9 : 4.9) * k, 1.6, 1.5, 44, T, dur), [-0.45, 0.05]);
    // round 27: the pro's line as he tips his cap (Tiger: "Big dog."; your rival's changes with your head-to-head)
    const said = window.Pros && Pros.line(key, kind, info.seed, null, save.career && save.career.rival);
    const say = said ? (dap ? { t0: D + 0.3, t1: Math.min(dur - 0.25, D + 2.5), who: P.name, line: said } : { t0: tip + 0.15, t1: Math.min(dur - 0.3, tip + 3.4), who: P.name, line: said }) : null;
    if (!aug) return out({ dur, fr, figs, cam: front, ev, cap, say });
    const cad = cutFigure(CUT_CADDIE); figs.push(cad); cad.noFit = (t) => t < T;   // round 38: the first shot looks past him; after it he stays in the picture
    cad.keys = [{ t: 0, f: -1.4, s: -1.0, yaw: cutYaw(fr, 1, 0.05) }, { t: T + 0.1, f: -1.4, s: -1.0, yaw: cutYaw(fr, 1, 0.05) }, { t: T + 1.3, f: -1.85, s: -0.6, yaw: cutYaw(fr, 1, 0.35) }]; cad.acts = [{ c: 'nod', t0: D + 1.0, t1: D + 1.8, to: you }];   // round 38: once the first shot is done he steps in behind you, so the dap can fill the picture
    cad.plate = cutNamePlate(cad, bibName(save.career));
    const back = cutFit(fr, (k) => cutKeys([[0, -1.4 - 3.6 * k, -1.5 - 0.4 * k, 1.6, 0, -0.2, 1.05, 44], [T, -1.4 - 3.1 * k, -1.4 - 0.3 * k, 1.55, 0, -0.15, 1.05, 44]]), [-1.4, -1.0]);
    cap.t0 = T + 0.4;
    return out({ dur, fr, figs, cam: (t) => (t < T ? back(t) : front(t)), ev, cap, say });
  };
  // after the final round: off the last green with that stop's pro, a handshake, a cap tip. Round 38: two different walk-offs
  // (alternate stops), so no two stops in a row play the same one. A: you walk off side by side toward the camera, stop, turn in
  // and shake, then he tips his cap to you and you wave to the gallery. B: he has walked off ahead and waits at the edge of the green;
  // you walk over to him, seen from the side, he steps in and shakes with his other hand on your arm, then the cap tip and your wave
  CUTSC.walkoff = (info) => {
    const key = cutCast(info.stop, info.seed), P = key && CUT_PRO[key]; if (!P) return null;
    const St = CS[info.stop], h = G.hole, pin = h.pin, axis = Math.atan2(pin.x, pin.z), alt = (info.stop | 0) % 2 === 1;
    const ang = alt ? cutPickDir(pin.x, pin.z, axis + Math.PI * 0.62, [[-1.2, 0], [1, 0], [2.35, 0], [3.1, 0], [3.7, 0.65]], [[-5.3, -0.6], [-1.6, -2.6], [1.3, -3.4]])
      : cutPickDir(pin.x, pin.z, axis + Math.PI * 0.62, [[-1, -0.45], [-1, 0.45], [1, 0], [3, -0.45], [3, 0.45]], [[6.2, 2.4], [8, 1.4]]);
    const fr = cutFrame(pin.x, pin.z, ang), you = cutFigure(CUT_YOU), pro = cutFigure(P), figs = [you, pro], ev = [];
    const fwd = cutYaw(fr, 1, 0), greet = P.hat ? 'tip' : 'wave';
    let cam, sh = 3.9;
    if (!alt) {
      you.keys = [{ t: 0, f: -1.0, s: -0.5, yaw: fwd }, { t: 0.3, f: -1.0, s: -0.5, yaw: fwd }, { t: 3.3, f: 3.0, s: -0.5, yaw: fwd }, { t: 3.9, f: 3.0, s: -0.38, yaw: cutYaw(fr, 0, 1) }, { t: 5.3, f: 3.0, s: -0.38, yaw: cutYaw(fr, 0, 1) }, { t: 5.9, f: 3.0, s: -0.4, yaw: cutYaw(fr, 1, 0.35) }];
      pro.keys = [{ t: 0, f: -1.1, s: 0.5, yaw: fwd }, { t: 0.35, f: -1.1, s: 0.5, yaw: fwd }, { t: 3.35, f: 2.95, s: 0.5, yaw: fwd }, { t: 3.95, f: 3.0, s: 0.38, yaw: cutYaw(fr, 0, -1) }, { t: 5.3, f: 3.0, s: 0.38, yaw: cutYaw(fr, 0, -1) }, { t: 5.9, f: 3.0, s: 0.42, yaw: cutYaw(fr, 1, -0.35) }];
      you.acts = [{ c: 'shake', t0: 3.9, t1: 5.3, fi: 0.15, with: pro, to: pro, k: 0.8 }, { c: 'wave', t0: 5.8, t1: 7.2, to: 'cam' }];
      pro.acts = [{ c: 'shake', t0: 3.95, t1: 5.3, fi: 0.15, with: you, to: you }, { c: greet, t0: 5.7, t1: 7.1, to: you }];
      // the camera backs away ahead of them as they walk, then holds on the handshake
      const cam0 = cutFit(fr, (k) => cutKeys([[0, 3 + 5 * k, 1.4 * k, 1.55, 0, 0, 1.05, 42], [7.6, 3 + 3.4 * k, 2.4 * k, 1.45, 3, 0, 1.05, 42]]), [1.5, 0]);
      cam = (t) => { const q = cam0(t); q[3] = t < 3.3 ? -1 + 4 * cutEase((t - 0.3) / 3) : 3; return q; };
    } else {
      const Yf = 2.35, Pf = 3.1, meet = cutYaw(fr, -1, 0);
      you.keys = [{ t: 0, f: -1.2, s: -0.02, yaw: fwd }, { t: 0.3, f: -1.2, s: -0.02, yaw: fwd }, { t: 3.4, f: Yf, s: 0, yaw: fwd }, { t: 5.25, f: Yf, s: 0, yaw: fwd }, { t: 5.85, f: Yf, s: -0.03, yaw: cutYaw(fr, 0.35, -1) }];
      pro.keys = [{ t: 0, f: 3.7, s: 0.65, yaw: cutYaw(fr, -1, -0.5) }, { t: 2.5, f: 3.7, s: 0.65, yaw: cutYaw(fr, -1, -0.5) }, { t: 3.55, f: Pf, s: 0.02, yaw: meet }, { t: 5.3, f: Pf, s: 0.02, yaw: meet }, { t: 5.9, f: Pf + 0.02, s: 0.05, yaw: cutYaw(fr, -1, -0.45) }];
      sh = 3.95;
      you.acts = [{ c: 'shake', t0: 3.9, t1: 5.25, fi: 0.15, with: pro, to: pro, k: 0.8 }, { c: 'wave', t0: 5.75, t1: 7.2, to: 'cam' }];
      pro.acts = [{ c: 'shake', t0: 3.95, t1: 5.3, fi: 0.15, with: you, to: you, two: true }, { c: greet, t0: 5.6, t1: 7.1, to: you }];
      // from behind you as you walk over to him (both of you down the lens of a portrait screen), swinging round to the side as you
      // meet, then a slow drift on the two of them; one smooth move through the points, the look on the pair
      const C = [(Yf + Pf) / 2, 0], mid = (t) => { const yf = -1.2 + (Yf + 1.2) * cutEase((t - 0.3) / 3.1), pf = t < 2.5 ? 3.7 : 3.7 + (Pf - 3.7) * cutEase((t - 2.5) / 1.05); return (yf + pf) / 2; };
      cam = cutFit(fr, (k) => {
        const P0 = [[-5.3, -0.6], [-2.2, -1.9], [0.9, -3.3], [1.5, -3.25]].map((q) => [C[0] + (q[0] - C[0]) * k, C[1] + (q[1] - C[1]) * k]);
        return (t) => { const q = cutSpline(P0, cutEase(t / 4.8) * 0.85 + 0.15 * cutEase((t - 4.8) / 2.8)); return [q[0], q[1], 1.6 + 0.06 * cutEase((t - 4.8) / 2.8), mid(t), 0.25 * (1 - cutEase((t - 2.2) / 2)), 1.1, 40 - 2 * cutEase((t - 4.8) / 2.8)]; };
      }, C);
    }
    ev.push({ t: sh + 0.05, fn: () => crowdReact(info.won ? 'cheer' : 'applaud', fr.x, fr.z, { r: 60, fade: 120, min: 0.4, snd: info.won ? 'cheer' : 'applause', gain: info.won ? 0.9 : 0.7, then: info.won ? 'applaud' : null }) });
    const nm = yourName(), said = window.Pros && Pros.line(key, 'walkoff', info.seed, info.res, info.rv && (!info.rv.name || info.rv.name === Pros.RIVAL_NAME) ? info.rv : null);   // round 27: a line on the handshake (round 31: only Rickie's own result)
    return { dur: 7.6, fr, figs, cam, ev, say: said ? { t0: 4.0, t1: 7.3, who: P.name, line: said } : null, cap: { t0: 0.6, t: St.event.toUpperCase() + (info.res && !info.res.won && !info.res.pos ? ' · MISSED CUT' : St.rounds > 1 ? ' · FINAL ROUND' : ''),   // round 38: a missed cut isn't the final round
       s: (info.line ? info.line + ' · ' : '') + 'off the ' + ordinal(holeNo(G.holeIdx)) + ' green', n: nm + ', ' + P.name } };
  };
  // the green jacket: Tiger holds it open, you slip it on, a handshake, then you celebrate; your caddie with your name on the back
  CUTSC.jacket = (info) => {
    const h = G.hole, pin = h.pin, axis = Math.atan2(pin.x, pin.z);
    const ang = cutPickDir(pin.x, pin.z, axis + Math.PI, [[0, -2.2], [0, -1.2], [-0.6, -1.9], [-0.9, -3.9]], [[3.6, -1.2], [2.8, -1.7]]);
    // Beta 1 gate: you stand 2 m to the side of the cup (the flagstick stood up through you), the flag in the shot
    const fr0 = cutFrame(pin.x, pin.z, ang), o0 = cutW(fr0, 0, -2.2), fr = cutFrame(o0[0], o0[1], ang), you = cutFigure(CUT_YOU, { jacket: true }), tig = cutFigure(CUT_PRO.tiger), cad = cutFigure(CUT_CADDIE), ev = [];
    const held = cutHeldJacket(), figs = [you, tig, cad], fwd = cutYaw(fr, 1, 0);
    you.keys = [{ t: 0, f: 0, s: 0, yaw: fwd }, { t: 5.5, f: 0, s: 0, yaw: fwd }, { t: 5.9, f: 0, s: 0, yaw: cutYaw(fr, 0, 1) }, { t: 7.0, f: 0, s: 0, yaw: cutYaw(fr, 0, 1) }, { t: 7.4, f: 0, s: 0, yaw: fwd }];
    tig.keys = [{ t: 0, f: 0.1, s: 1.15, yaw: cutYaw(fr, 0.4, -1) }, { t: 1.5, f: 0.1, s: 1.15, yaw: cutYaw(fr, 0.4, -1) }, { t: 3.0, f: -0.62, s: 0.2, yaw: fwd }, { t: 4.4, f: -0.62, s: 0.2, yaw: fwd }, { t: 5.5, f: 0, s: 0.78, yaw: cutYaw(fr, 0, -1) }, { t: 7.0, f: 0, s: 0.78, yaw: cutYaw(fr, 0, -1) }, { t: 7.4, f: 0.05, s: 0.82, yaw: cutYaw(fr, 1, -0.4) }];
    cad.keys = [{ t: 0, f: -0.9, s: -1.7, yaw: cutYaw(fr, 0.9, 1.7) }];   // Beta 1 gate: beside and behind you, out of the shot (his back filled the frame)
    tig.acts = [{ c: 'hold', t0: 0, t1: 4.4, fi: 0.01, to: you }, { c: 'shake', t0: 5.8, t1: 7.0, fi: 0.15, with: you, to: you }, { c: 'applaud', t0: 7.4, t1: 9.2, to: you }];
    you.acts = [{ c: 'back', t0: 3.2, t1: 4.6 }, { c: 'shake', t0: 5.85, t1: 7.0, fi: 0.15, with: tig, to: tig, k: 0.8 }, { c: 'cheer', t0: 7.3, t1: 9.2, to: 'cam' }];
    cad.acts = [{ c: 'applaud', t0: 4.4, t1: 6.6, to: you }]; cad.noFit = true;   // round 38: Tiger 0.78 m from you so the hands meet; the shots look past your caddie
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
    const cam = cutFit(fr, (k) => cutKeys([[0, 1.6 + 2.0 * k, 0.6 + 0.6 * k, 1.5, -0.1, 0.4, 1.3, 40], [3.0, 1.3 + 1.4 * k, 0.2 + 0.3 * k, 1.5, -0.25, 0.1, 1.35, 34], [4.6, 1.3 + 1.4 * k, 0.2 + 0.3 * k, 1.5, -0.2, 0.1, 1.3, 34], [5.6, 1.5 + 1.6 * k, 0.9 + 0.7 * k, 1.5, 0, 0.4, 1.3, 38], [9.0, 1.7 + 2.0 * k, 0.6 + 0.6 * k, 1.45, 0, 0.4, 1.25, 40]]), [0, 0.3]);   // Beta 1 gate (Taylor: "Go with your picks"): close and in front of you the whole way, so the jacket goes on in view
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
    let yr = 0; if (dt > 0 && fg.posOk) { const d = yaw - fg.pos.yaw; yr = Math.atan2(Math.sin(d), Math.cos(d)) / dt; }
    const sp = dt > 0 && fg.posOk ? moved / dt : 0; fg.pos.x = p[0]; fg.pos.z = p[1]; fg.pos.yaw = yaw; fg.posOk = true;
    fg.walkW = (fg.walkW || 0) + (Math.min(1, sp / 0.7) - (fg.walkW || 0)) * Math.min(1, dt * 8);
    // round 38: a turn on the spot is a few small steps with the head leading it, not a statue on a turntable
    fg.turn = (fg.turn || 0) + (yr - (fg.turn || 0)) * Math.min(1, dt * 10);
    const tw = 0.5 * Math.tanh(Math.abs(fg.turn) / 2.5) * (1 - fg.walkW), H = fg.o.h || 1;
    fg.phase += moved / (1.15 * H) + Math.abs(fg.turn) * dt * 0.28 * (1 - fg.walkW);
    const A = fg.A, D = _cutD; CUT_CLIP.idle(t, fg, A); D.fill(0);
    const ww = Math.max(fg.walkW, tw);
    if (ww > 0.01) { _cutM.fill(0); CUT_CLIP.walk(fg.phase, _cutB, _cutM); cutMix(A, ww); }
    const tl = 0.35 * Math.tanh((0.15 * fg.turn) / 0.35); D[7] += tl; D[4] += 0.4 * tl;
    // the gestures; and the head (then a little of the chest) turned to whoever a gesture is for
    let lw = 0, ly = 0, lk = 1;
    for (const c of fg.acts) {
      if (c.to) {
        const l = cutWin(t, c.t0 - 0.25, c.t1 + 0.15, 0.35, 0.5);
        if (l > 0) {
          const q = c.to === 'cam' ? camera.position : c.to.root.position;
          let r = Math.atan2(q.x - p[0], q.z - p[1]) - yaw; r = Math.atan2(Math.sin(r), Math.cos(r));
          ly += Math.tanh(r) * l; lw += l; lk *= 1 - Math.min(1, l);
        }
      }
      const fi = c.fi != null ? c.fi : 0.35, fo = c.fo != null ? c.fo : 0.4, w = cutWin(t, c.t0, c.t1, fi, fo); if (w <= 0) continue;
      _cutM.fill(0); CUT_CLIP[c.c](t - c.t0, _cutB, _cutM, D, w, fg, c); cutMix(A, w);
    }
    if (lw > 0) { const r = ly / lw, k = 1 - lk; D[7] += 0.55 * r * k; D[4] += 0.22 * r * k; }
    for (let k = 0; k < 33; k++) A[k] += D[k];
    const lift = fg.walkW * 0.022 * Math.abs(Math.sin(fg.phase * Math.PI * 2));
    const sw = Math.sin(t * fg.sp * 0.52 + fg.sd * 9.1);   // the idle's weight shift, from the ankles too
    fg.root.position.set(p[0], cutGround(p[0], p[1]) + lift, p[1]);
    fg.root.rotation.set(D[33] + 0.006 * Math.sin(t * fg.sp * 0.43 + fg.sd * 4), yaw, D[34] + 0.008 * sw * (1 - fg.walkW));
    for (let k = 0; k < 11; k++) fg.bones[k].rotation.set(A[k * 3], A[k * 3 + 1], A[k * 3 + 2]);
  }
  // round 38: keep everyone in the picture. The lens widens (quickly) when a head, a hand or a foot would leave the frame, with a
  // margin, and eases back (slowly) to the shot's own when there is room; figs marked noFit (a caddie we look past) don't count
  const _fv = new V3(), _fH = [[2, 0, 0.24, 0], [4, 0.007, -0.33, 0.015], [6, -0.007, -0.33, 0.015]];
  function cutLens(base, dt) {
    const sc = CUT.sc, asp = camera.aspect || 0.46, inv = camera.matrixWorldInverse;
    let need = Math.tan((base * Math.PI) / 360), cap = 1e9;
    // clear of the letterbox bars (9% top and bottom), the caption card below and the speech card above; + a body's half width
    // across (the whole figure, not just its middle)
    const fit = (v) => { v.applyMatrix4(inv); const dz = -v.z; if (dz < 0.6) return; need = Math.max(need, Math.min(cap, Math.max((v.y > 0 ? v.y / 0.64 : -v.y / 0.6) / dz, (Math.abs(v.x) + 0.24) / dz / (0.86 * asp)))); };
    for (const fg of sc.all || sc.figs) {
      if (fg.root.visible === false || (typeof fg.noFit === 'function' ? fg.noFit(CUT.t) : fg.noFit)) continue;
      const W = fg.o.w || 1, H = fg.o.h || 1;
      cap = fg.fitMax ? Math.tan((fg.fitMax * Math.PI) / 360) : 1e9;   // round 38: the tee's crew (starter, partners) widen the shot only so far
      fit(_fv.copy(fg.root.position));
      for (const [b, x, y, z] of _fH) fit(fg.bones[b].localToWorld(_fv.set(x * W, y * H, z * W)));
    }
    const want = Math.min(68, (Math.atan(need) * 360) / Math.PI);
    if (CUT.lens == null || dt <= 0) CUT.lens = want;
    else CUT.lens += (want - CUT.lens) * Math.min(1, dt * (want > CUT.lens ? 14 : 1.6));
    return Math.max(base, CUT.lens);
  }
  function cutCam(t, dt) {
    const sc = CUT.sc, q = sc.cam(Math.min(t, sc.dur)), fr = sc.fr, gy = cutGround(fr.x, fr.z);
    const p = cutW(fr, q[0], q[1]), l = cutW(fr, q[3], q[4]);
    const floor = cutGround(p[0], p[1]) + 0.5;
    _cp.set(p[0], Math.max(floor, gy + q[2]), p[1]); _cl.set(l[0], gy + q[5], l[1]);
    camera.position.copy(_cp); camera.lookAt(_cl); camera.updateMatrixWorld(true);
    const fov = cutLens(q[6], dt);
    if (Math.abs(camera.fov - fov) > 1e-6) { camera.fov = fov; camera.updateProjectionMatrix(); }
  }
  function cutStep(dt) {
    if (!CUT.on) return;
    const t0 = performance.now();
    try {
      CUT.t += dt; const t = CUT.t, sc = CUT.sc;
      while (sc.ev.length && sc.ev[0].t <= t) { const e = sc.ev.shift(); try { e.fn(); } catch (er) { console.error(er); } }
      const all = sc.all || (sc.all = sc.figs.concat(sc.crew || []));   // round 38: the scene's people and the tee's (starter, partners, gallery)
      for (const fg of all) cutPose(fg, Math.min(t, sc.dur), dt);
      for (const fg of all) fg.root.updateMatrixWorld(true);
      for (const fg of all) cutIK(fg);   // round 38: the reaches, once every body is where it is this frame
      if (CUT.pop > 0) { CUT.pop = Math.max(0, CUT.pop - dt); const k = 1 + 0.25 * CUT.pop; for (const m of sc.figs[0].jackets) m.scale.set(k, 1 + 0.1 * CUT.pop, k); }
      for (const fg of all) fg.root.updateMatrixWorld(true);
      if (sc.step) sc.step(t);
      if ($('banner').classList.contains('show') || $('toast').classList.contains('show')) hideTransients();   // round 38: a hole's callout (DOUBLE BOGEY) never carries into a scene
      cutCam(t, dt);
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
    Object.assign(CUT, { on: true, t: 0, sc, done: fin, kind, pill: 0, pillOn: false, capOn: false, ms: 0, msMax: 0, frames: 0, pop: 0, wall: performance.now(), lens: null });
    cutFill.value = 1;   // round 38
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
    CUT.on = false; CUT.ended = why; cutFill.value = 0; CUT.last = { kind: CUT.kind, why, t: CUT.t, frames: CUT.frames, ms: CUT.frames ? CUT.ms / CUT.frames : 0, msMax: CUT.msMax };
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

