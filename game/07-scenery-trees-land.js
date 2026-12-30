  /* ---- round 18: the tree kits (scenery/FORMAT.md). Each crown fits a unit ball round its centre (cones: the round 10 pine's
     frame, 0..1 up); the instance scales it by the survey's crown (engine kitShape). Grey vertex shading, tinted per tree ---- */
  function lobes(seed, L, shade) {   // L: [x, y, z, r, sy] lobes merged
    const r = E.mulberry32(seed), parts = [];
    for (const [x, y, z, rad, sy] of L) { const g = new THREE.IcosahedronGeometry(1, 1); g.scale(rad, rad * (sy || 0.85) * (0.9 + r() * 0.2), rad); g.translate(x, y, z); parts.push(g); }
    return shadeFaces(mergeGeos(parts), shade || ((x, y, z, nx, ny, nz, f) => (0.66 + 0.42 * E.smoothstep(-0.9, 0.8, y)) * (0.89 + 0.2 * hash2(f * 1.7, seed))));
  }
  function ringLobes(seed, n, R, y0, y1, r0, r1, sy, extra) {
    const r = E.mulberry32(seed), L = extra ? extra.slice() : [];
    for (let i = 0; i < n; i++) { const a = i / n * 6.283 + r() * 0.6, rr = R * (0.75 + r() * 0.3); L.push([Math.cos(a) * rr, lerp(y0, y1, r()), Math.sin(a) * rr, lerp(r0, r1, r()), sy]); }
    return L;
  }
  function tplFlame(seed, tiers, wK) {   // a narrow column of drooping tiers (eastern red cedar), the pine's frame
    const r = E.mulberry32(seed), T = [], N = 9;
    for (let i = 0; i < tiers; i++) {
      const t0 = i / tiers, R = Math.sin(Math.PI * Math.min(1, 0.18 + t0 * 0.95)) * wK * (1 - t0 * 0.35) + 0.05, y0 = t0 * 0.86, y1 = y0 + 0.2, ph = r() * 3, tip = [0, y1 + 0.04, 0], P = [];
      for (let k = 0; k < N; k++) { const a = ph + k / N * 6.2832, o = k & 1, q = R * (o ? 0.75 : 1) * (0.9 + r() * 0.2); P.push([Math.cos(a) * q, y0 + (o ? 0.04 : -0.01), Math.sin(a) * q]); }
      for (let k = 0; k < N; k++) { const a = P[k], b = P[(k + 1) % N]; T.push(...b, ...a, ...tip, ...a, ...b, 0, y0 + 0.06, 0); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(T), 3)); g.computeVertexNormals();
    return shadeFaces(g, (x, y, z, nx, ny, nz, f) => (ny < 0 ? 0.48 : 0.72 + 0.3 * y) * (0.9 + 0.2 * hash2(f, seed)));
  }
  function tplFronds(seed, n, droop, len, wid, up) {   // palm fronds: arching blades from the head (y 0.25), drooping to the tips
    const r = E.mulberry32(seed), T = [], seg = 5;
    for (let i = 0; i < n; i++) {
      const a = i / n * 6.2832 + r() * 0.3, el = (up ? lerp(-0.2, 1.1, r()) : lerp(0.15, 0.75, r())), L = len * (0.8 + r() * 0.3), ca = Math.cos(a), sa = Math.sin(a);
      const pts = []; for (let k = 0; k <= seg; k++) { const t = k / seg, d = L * t, y = 0.25 + Math.sin(el) * d - droop * t * t * L; pts.push([ca * d * Math.cos(el * 0.4), y, sa * d * Math.cos(el * 0.4)]); }
      for (let k = 0; k < seg; k++) { const w0 = wid * Math.sin(Math.PI * Math.min(1, (k + 0.2) / seg)), w1 = wid * Math.sin(Math.PI * Math.min(1, (k + 1.2) / seg)) * (k === seg - 1 ? 0.2 : 1), A = pts[k], B = pts[k + 1];
        const px = -sa, pz = ca;
        T.push(A[0] - px * w0, A[1] - 0.02, A[2] - pz * w0, B[0] - px * w1, B[1] - 0.02, B[2] - pz * w1, B[0], B[1] + 0.03, B[2]);
        T.push(A[0] - px * w0, A[1] - 0.02, A[2] - pz * w0, B[0], B[1] + 0.03, B[2], A[0], A[1] + 0.03, A[2]);
        T.push(A[0], A[1] + 0.03, A[2], B[0], B[1] + 0.03, B[2], B[0] + px * w1, B[1] - 0.02, B[2] + pz * w1);
        T.push(A[0], A[1] + 0.03, A[2], B[0] + px * w1, B[1] - 0.02, B[2] + pz * w1, A[0] + px * w0, A[1] - 0.02, A[2] + pz * w0); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(T), 3)); g.computeVertexNormals();
    return shadeFaces(g, (x, y, z, nx, ny, nz, f) => (0.7 + 0.3 * Math.abs(ny)) * (0.88 + 0.24 * hash2(f, seed)));
  }
  function withPart(geo, part, k) {   // merge a second piece (a limb, a crownshaft) shaded by k into a crown template
    const pc = part.attributes.position.count, col = new Float32Array(pc * 3); for (let i = 0; i < pc * 3; i++) col[i] = k;
    part.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const a = geo.attributes.position.array, ca = geo.attributes.color.array, b = part.attributes.position.array, cb = part.attributes.color.array;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from([...a, ...b]), 3)); g.setAttribute('color', new THREE.BufferAttribute(Float32Array.from([...ca, ...cb]), 3));
    g.computeVertexNormals(); SHARED.add(g); return g;
  }
  function limbs(L, r0) {   // limbs from under the crown (0, -0.9, 0) out to each tuft
    const parts = [], up = new V3(0, 1, 0);
    for (const [x, y, z] of L) { const d = new V3(x, y + 0.9, z), len = d.length(), g = new THREE.CylinderGeometry(r0 * 0.6, r0, len, 4, 1, true); g.translate(0, len / 2, 0); g.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(up, d.normalize()))); g.translate(0, -0.9, 0); parts.push(g.toNonIndexed()); }
    return mergeGeos(parts);
  }
  // round 33: Augusta's azaleas (a rule with r20 'azalea'). Rounds 18-32 drew them as gorse lobes in the rule's brown with big pink
  // icosahedra on top ("a space rock with pink fungus"). Now: one soft, billowing mound (its own indexed mesh, so its normals and its
  // leaf shading are smooth, no facets) standing on y -1 like every crown here, and many small six-petalled blossoms lying on its
  // own surface in clumps over the top and sides, each a hair off it (no z-fighting), in two sets: the rule's bloom and a shade lighter
  // or deeper. The leaves are a dark green picked in code (the rules' brownish foliage was round 18's mulch-and-bloom stand-in).
  // 192 triangles of mound and 2 a blossom (250 blossoms): 692 a bush (gorse + Xbloom was 920)
  const AZ_LEAF = [0x25491f, 0x2b5124, 0x22431d, 0x2f5727, 0x284c22];
  function tplAzalea(seed) {
    const r = E.mulberry32(seed), W = 16, H = 7, bumps = [];
    for (let i = 0; i < 13; i++) { const a = i / 13 * 6.283 * 2 + r() * 0.8, el = i < 2 ? lerp(0.9, 1.3, r()) : lerp(-0.1, 0.85, r()); bumps.push([Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el), 0.09 + r() * 0.1, Math.cos(0.42 + r() * 0.26)]); }
    const sq = 0.8 + r() * 0.1, ph0 = r() * 6.283;
    // a point of the mound for a longitude th and a latitude ph (-pi/2 .. pi/2): a low dome with near-upright sides, a flat-ish base
    // just under y -1, and soft billows (each a smooth cap over the dome) where the branches mass
    const surf = (th, ph) => {
      const c = Math.cos(ph), s = Math.sin(ph), hr = ph < 0 ? Math.pow(c, 0.38) : Math.pow(c, 0.7), dx = Math.cos(th), dz = Math.sin(th);
      const y = ph < 0 ? -Math.pow(-s, 1.25) * 1.04 : s * sq;
      let k = 0.88 + 0.05 * Math.sin(th * 3 + ph0) * c; const ux = dx * c, uy = s, uz = dz * c;
      for (const [bx, by, bz, h, cw] of bumps) { const d = ux * bx + uy * by + uz * bz, t = clamp((d - cw) / (1 - cw), 0, 1); k += h * t * t * (3 - 2 * t); }
      if (ph < -0.8) k = lerp(k, 0.9, Math.min(1, (-0.8 - ph) / 0.6));   // the base itself stays round
      return [dx * hr * k, y < -0.2 ? y : y * k / 0.97, dz * hr * k];
    };
    const pos = [], idx = [], col = [], phOf = (j) => -Math.PI / 2 + j / H * Math.PI;
    pos.push(...surf(0, -Math.PI / 2));
    for (let j = 1; j < H; j++) for (let i = 0; i < W; i++) pos.push(...surf((i + (j & 1) * 0.5) / W * 6.2832, phOf(j)));
    pos.push(...surf(0, Math.PI / 2));
    const top = 1 + (H - 1) * W, ring = (j, i) => 1 + (j - 1) * W + (i % W);
    const tri = (a, b, c) => {   // wound to face out (the mound is star-shaped round its centre)
      const A = a * 3, B = b * 3, C = c * 3, ux = pos[B] - pos[A], uy = pos[B + 1] - pos[A + 1], uz = pos[B + 2] - pos[A + 2], vx = pos[C] - pos[A], vy = pos[C + 1] - pos[A + 1], vz = pos[C + 2] - pos[A + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, m = (pos[A] + pos[B] + pos[C]) * nx + (pos[A + 1] + pos[B + 1] + pos[C + 1] + 0.3) * ny + (pos[A + 2] + pos[B + 2] + pos[C + 2]) * nz;
      if (m >= 0) idx.push(a, b, c); else idx.push(a, c, b);
    };
    for (let i = 0; i < W; i++) tri(0, ring(1, i), ring(1, i + 1));
    for (let j = 1; j < H - 1; j++) for (let i = 0; i < W; i++) {   // odd rings sit half a step round, so the mesh is triangles, not a grid
      const a = ring(j, i), b = ring(j, i + 1), c = ring(j + 1, i), d = ring(j + 1, i + 1);
      if (j & 1) { tri(a, c, d); tri(a, d, b); } else { tri(a, b, c); tri(b, d, c); }
    }
    for (let i = 0; i < W; i++) tri(top, ring(H - 1, i), ring(H - 1, i + 1));
    for (let v = 0; v < pos.length / 3; v++) {   // the leaves: darker low down and in the hollows between billows, a soft mottle
      const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2], rr = Math.hypot(x, y / sq, z);
      const k = (0.66 + 0.32 * E.smoothstep(-1, 0.7, y)) * (0.84 + 0.24 * clamp((rr - 0.86) / 0.2, 0, 1)) * (0.8 + 0.36 * hash2(x * 7.1 + seed, z * 6.3 + y * 3.7));
      const hv = hash2(z * 5.3 - seed, x * 4.9 + y * 2.1) - 0.5; col.push(k * (0.97 + hv * 0.16), k, k * (0.95 - hv * 0.12));   // some leaves yellower, some bluer
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(col), 3));
    g.setIndex(idx); g.computeVertexNormals(); SHARED.add(g);
    // the blossoms: clumps (trusses) over the upper and outer surface, a few loose ones, in two sets
    const nrm = (th, ph) => { const e = 0.01, p = surf(th, ph), a = surf(th + e, ph), b = surf(th, ph + e), t1 = new V3(a[0] - p[0], a[1] - p[1], a[2] - p[2]), t2 = new V3(b[0] - p[0], b[1] - p[1], b[2] - p[2]); return t1.cross(t2).normalize().negate(); };
    const cl = [];
    for (let tries = 0; cl.length < 30 && tries < 4000; tries++) {
      const th = r() * 6.2832, ph = Math.asin(lerp(Math.sin(-0.5), 0.98, r())), p = surf(th, ph);
      if (cl.some((q) => Math.hypot(q.p[0] - p[0], q.p[1] - p[1], q.p[2] - p[2]) < (tries < 2000 ? 0.44 : 0.34))) continue;
      cl.push({ th, ph, p, set: r() < 0.3 ? 1 : 0 });
    }
    const sets = [[], []], gs = () => (r() + r() + r() - 1.5) * 0.55, NB = 250;
    for (const q of cl) { const n = 6 + Math.floor(r() * 3); for (let k = 0; k < n; k++) { const ph = clamp(q.ph + gs() * 0.36, -0.62, 1.5), th = q.th + gs() * 0.36 / Math.max(0.3, Math.cos(ph)); sets[r() < 0.15 ? 1 - q.set : q.set].push({ p: surf(th, ph), n: nrm(th, ph) }); } }
    for (let k = 0; sets[0].length + sets[1].length < NB; k++) { const th = r() * 6.2832, ph = Math.asin(lerp(Math.sin(-0.6), 0.95, r())); sets[r() < 0.4 ? 1 : 0].push({ p: surf(th, ph), n: nrm(th, ph) }); }
    while (sets[0].length + sets[1].length > NB) sets[sets[0].length > sets[1].length ? 0 : 1].pop();
    // a blossom: a six-petalled flower of two triangles turned about 60 degrees on each other (no centre vertex), resting on the mound
    // a hair off the leaves. Both carry one colour and one normal, so where they overlap they shade the same and can't flicker
    const bloomGeo = (L) => {
      const P = [], N = [], C = [], up = new V3(0, 1, 0), t1 = new V3(), t2 = new V3(), n = new V3();
      for (const q of L) {
        const lift = 0.012 + r() * 0.026, R = 0.12 + r() * 0.06, rot = r() * 6.283, tw = 1.047 + (r() - 0.5) * 0.24, sh = 0.64 + 0.36 * E.smoothstep(-0.8, 0.6, q.p[1]), cc = (0.86 + r() * 0.2) * sh;
        n.copy(q.n).add(new V3(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(0.2)).normalize();
        t1.crossVectors(Math.abs(n.y) > 0.95 ? new V3(1, 0, 0) : up, n).normalize(); t2.crossVectors(n, t1);
        for (const [a0, rr] of [[rot, R], [rot + tw, R * (0.86 + r() * 0.14)]]) for (let k = 0; k < 3; k++) {
          const a = a0 + k * 2.0944, ca = Math.cos(a), sa = Math.sin(a), dx = t1.x * ca + t2.x * sa, dy = t1.y * ca + t2.y * sa, dz = t1.z * ca + t2.z * sa, dn = q.n.x * dx + q.n.y * dy + q.n.z * dz;
          const o = lift + (dn < 0 ? -dn * rr * 1.1 : 0);   // a tipped blossom keeps its low points out of the leaves
          P.push(q.p[0] + q.n.x * o + dx * rr, q.p[1] + q.n.y * o + dy * rr, q.p[2] + q.n.z * o + dz * rr); N.push(n.x, n.y, n.z); C.push(cc, cc, cc);
        }
      }
      const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); bg.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(N), 3)); bg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(C), 3));
      SHARED.add(bg); return bg;
    };
    return { crown: g, bloomA: bloomGeo(sets[0]), bloomB: bloomGeo(sets[1]) };
  }
  const AZ_KIT = [0, 1].map((i) => tplAzalea(1401 + i * 13));   // two shapes (each a crown and two blossom meshes: six draw calls)
  const KIT_TPL = (() => {
    const T = {};
    T['oak-round'] = TPL.canopy;
    T.sycamore = [0, 1, 2].map((i) => lobes(901 + i, ringLobes(911 + i, 4, 0.48, -0.25, 0.4, 0.34, 0.5, 0.8, [[0, 0.05, 0, 0.62, 0.8]])));
    T.magnolia = [0, 1].map((i) => lobes(931 + i, [[0, -0.35, 0, 0.78, 0.7], [0.15, 0.15, 0.1, 0.6, 0.8], [-0.1, 0.55, -0.05, 0.42, 0.85], [0, 0.85, 0, 0.2, 1]], (x, y, z, nx, ny, nz, f) => (0.6 + 0.38 * E.smoothstep(-0.9, 0.9, y)) * (0.86 + 0.3 * hash2(f, 931 + i)) * (ny > 0.5 ? 1.12 : 1)));
    T.flowering = [0, 1].map((i) => tplCanopy(951 + i * 7, 4));
    T.willow = [0, 1].map((i) => {   // a weeping crown: a low dome with long hanging lobes round its rim
      const r = E.mulberry32(977 + i), L = [[0, 0.3, 0, 0.62, 0.6], [0.2, 0.45, -0.1, 0.4, 0.7]];
      for (let k = 0; k < 7; k++) { const a = k / 7 * 6.283 + r() * 0.5, d = 0.62 + r() * 0.15; L.push([Math.cos(a) * d, -0.25 - r() * 0.2, Math.sin(a) * d, 0.26 + r() * 0.08, 2.4]); }
      return lobes(971 + i, L, (x, y, z, nx, ny, nz, f) => (0.62 + 0.4 * E.smoothstep(-1, 0.6, y)) * (0.88 + 0.22 * hash2(f, 971 + i)));
    });
    T['cedar-column'] = [0, 1].map((i) => tplFlame(1001 + i * 5, 8, 0.95));
    T['pine-cone'] = TPL.pine;
    T['pine-tall'] = [0, 1, 2].map((i) => lobes(1021 + i, ringLobes(1025 + i, 3, 0.5, -0.2, 0.3, 0.38, 0.52, 0.62, [[0, 0.1, 0, 0.5, 0.6]])));
    T['monterey-pine'] = [0, 1].map((i) => lobes(1041 + i, ringLobes(1045 + i, 5, 0.55, -0.35, 0.45, 0.34, 0.5, 0.7, [[0, 0.2, 0, 0.6, 0.7]]), (x, y, z, nx, ny, nz, f) => (0.58 + 0.42 * E.smoothstep(-0.9, 0.7, y)) * (0.84 + 0.3 * hash2(f * 2.3, 1041 + i))));
    T['cypress-windswept'] = [0, 1].map((i) => { const r = E.mulberry32(1061 + i), L = []; for (let k = 0; k < 5; k++) { const t = k / 4; L.push([lerp(-0.45, 0.4, t) + (r() - 0.5) * 0.3, lerp(-0.55, 0.65, t) + (r() - 0.5) * 0.1, (r() - 0.5) * 0.5, lerp(0.62, 0.42, t) * (0.85 + r() * 0.3), 0.32]); } L.push([0.1, 0.72, 0, 0.7, 0.22]); return lobes(1065 + i, L); });
    // gate fix (Beta 1): a Torrey pine's open, clumpy crown (tufts at the ends of upturned limbs, at many heights, gaps between them),
    // not a flat ring of lobes (that read as an acacia). Same crown size: the engine's crown ball is unchanged
    T['torrey-pine'] = [0, 1].map((i) => { const r = E.mulberry32(1081 + i), L = []; for (let k = 0; k < 8; k++) { const a = k * 2.4 + r() * 0.8, t = k / 7, d = lerp(0.72, 0.2, t) + (r() - 0.5) * 0.2, y = lerp(-0.45, 0.62, t) + (r() - 0.5) * 0.18; L.push([Math.cos(a) * d, y, Math.sin(a) * d, 0.2 + r() * 0.12, 0.95]); }
      return withPart(lobes(1085 + i, L), limbs(L, 0.07), 0.42); });
    T['live-oak'] = [0, 1, 2].map((i) => lobes(1101 + i, ringLobes(1105 + i, 5, 0.62, -0.3, 0.25, 0.36, 0.5, 0.55, [[0, 0.1, 0, 0.6, 0.55]])));
    T.eucalyptus = [0, 1].map((i) => { const r = E.mulberry32(1121 + i), L = []; for (let k = 0; k < 6; k++) { const a = k * 2.4 + r(), d = 0.35 + r() * 0.45; L.push([Math.cos(a) * d, lerp(-0.6, 0.7, k / 5), Math.sin(a) * d, 0.28 + r() * 0.16, 1.1]); }
      return withPart(lobes(1125 + i, L, (x, y, z, nx, ny, nz, f) => (0.7 + 0.3 * E.smoothstep(-1, 0.8, y)) * (0.86 + 0.26 * hash2(f, 1125 + i))), limbs(L.slice(0, 4), 0.05), 1.6); });
    T['tea-tree'] = [0, 1].map((i) => lobes(1141 + i, ringLobes(1145 + i, 4, 0.5, -0.3, 0.3, 0.35, 0.5, 0.7, [[0, 0, 0, 0.6, 0.7]])));
    T['palm-sabal'] = [0, 1].map((i) => tplFronds(1161 + i, 22, 0.25, 0.85, 0.16, true));
    T['palm-royal'] = [0, 1].map((i) => withPart(tplFronds(1181 + i, 14, 0.9, 1.05, 0.13), new THREE.CylinderGeometry(0.11, 0.13, 0.7, 8, 1, true).translate(0, -0.15, 0).toNonIndexed(), 0.85));
    T['palm-coconut'] = [0, 1].map((i) => tplFronds(1201 + i, 13, 1.0, 1.1, 0.13));
    T['palm-fan'] = [0, 1].map((i) => tplFronds(1221 + i, 18, 0.15, 0.7, 0.2, true));
    T.gorse = [0, 1].map((i) => lobes(1241 + i, ringLobes(1245 + i, 4, 0.5, -0.15, 0.2, 0.36, 0.5, 0.7, [[0, 0, 0, 0.6, 0.7]])));
    T.shrub = TPL.shrub;
    T.azalea = AZ_KIT.map((a) => a.crown);   // round 33
    return T;
  })();
  const KIT_EXTRA = {
    bloom: (() => { const r = E.mulberry32(1301), parts = []; for (let i = 0; i < 26; i++) { const a = r() * 6.283, el = lerp(-0.35, 1.2, r()), g = new THREE.IcosahedronGeometry(0.15 + r() * 0.07, 0); g.translate(Math.cos(a) * Math.cos(el) * 0.93, Math.sin(el) * 0.85, Math.sin(a) * Math.cos(el) * 0.93); parts.push(g); } return shadeFaces(mergeGeos(parts), (x, y) => 0.85 + 0.2 * y); })(),
    moss: (() => { const r = E.mulberry32(1321), T = []; for (let i = 0; i < 16; i++) { const a = r() * 6.283, d = 0.25 + r() * 0.6, x = Math.cos(a) * d, z = Math.sin(a) * d, y0 = -0.2 - r() * 0.2, y1 = y0 - 0.35 - r() * 0.3, w = 0.06; T.push(x - w, y0, z, x + w, y0, z, x, y1, z, x, y0, z - w, x, y0, z + w, x, y1, z); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(T), 3)); g.computeVertexNormals(); return shadeFaces(g, () => 1); })(),
    azBloomA: AZ_KIT.map((a) => a.bloomA), azBloomB: AZ_KIT.map((a) => a.bloomB),   // round 33: the azaleas' two blossom shades
    trunkPalm: shadeFaces(mergeGeos([new THREE.CylinderGeometry(0.72, 1, 1, 7, 6, true).translate(0, 0.5, 0)]), (x, y, z, nx, ny, nz, f) => (0.6 + 0.3 * y) * (((f >> 3) & 1) ? 0.85 : 1.05)),
  };
  const PINEKITS = { 'cedar-column': 1, 'pine-cone': 1 }, PALMS = { 'palm-sabal': 1, 'palm-royal': 1, 'palm-coconut': 1, 'palm-fan': 1 };
  // round 18: one surveyed tree with a kit, as plant instances (crown, trunk, blooms, moss) and its painted shadow
  function kitTree(P, SH, t, th, S, rnd) {
    const Q = (S && S.trees && t.rule >= 0 && S.trees[t.rule]) || {}, kit = t.kit, ry = t.rnd * 6.283;
    const fol = Q.foliage && Q.foliage.length ? Q.foliage : null, pickF = () => (fol ? hexN(fol[Math.floor(rnd() * fol.length) % fol.length]) : th.leaves[Math.floor(rnd() * th.leaves.length) % th.leaves.length]);
    const trunkC = hexN(Q.trunk, kit === 'sycamore' ? 0xddd6c8 : kit === 'eucalyptus' ? 0xcfc6b4 : kit === 'palm-royal' ? 0xc9c3b4 : th.trunk);
    const vars = KIT_TPL[kit] || TPL.canopy, vi = Math.floor(t.rnd * 97) % vars.length;
    let lean = 0, leanA = 0;
    if (Q.lean || kit === 'palm-coconut') { lean = (Q.lean != null ? Q.lean : 9 + t.rnd * 8) * D2R; leanA = (Q.leanAz != null ? Q.leanAz : t.rnd * 360) * D2R; }
    // the lean's direction in the hole frame: a bearing in the map turned like the hole (hole.real.frame)
    let lx = 0, lz = 0; if (lean) { const F = G.hole && G.hole.real && G.hole.real.frame; const be = Math.sin(leanA), bn = Math.cos(leanA); lx = F ? -be * F.fN + bn * F.fE : be; lz = F ? be * F.fE + bn * F.fN : bn; }
    const tilt = (yh) => ({ x: lx * Math.sin(lean) * yh, z: lz * Math.sin(lean) * yh });
    if (PINEKITS[kit]) {
      P.push({ g: 'trunk', x: t.x, y: t.y - 0.3, z: t.z, ry, sx: t.trunkR, sy: t.trunkH + t.ch * 0.3, sz: t.trunkR, c: trunkC, v: 0.12 });
      P.push({ g: 'K' + kit + '|' + vi, x: t.x, y: t.y + t.trunkH * 0.75, z: t.z, ry, sx: t.cr, sy: t.ch, sz: t.cr, c: pickF(), v: 0.1, pine: true });
      SH.push({ x: t.x, z: t.z, h: t.trunkH + t.ch * 0.35, r: t.cr * 0.7, e: t.ch * 0.45, t: t.trunkR });
      return;
    }
    // round 29: a bush with no trunk (gorse, shrub) is seated on the ground: its template's underside sits well above the template's
    // centre (TPL.shrub is a squashed canopy, about 0.46 under it, gorse's lobes about 0.5), so placing the centre at cy (a unit
    // ball's) left the bed hovering by about 0.55 of its own height. The crown's centre goes where its own underside meets the ground
    let cy = t.cy; const cr = t.cr, ey = t.ey || 1;
    if (!(t.trunkR > 0) && !PALMS[kit]) { const tg = vars[vi]; if (!tg.boundingBox) tg.computeBoundingBox(); cy = (-tg.boundingBox.min.y - 0.06) * cr * ey; }
    const top = tilt(cy);
    if (Q.r20 === 'azalea' || Q.azalea) {   // round 33: an azalea in flower (tplAzalea)
      const ai = Math.floor(t.rnd * 89) % AZ_KIT.length, azg = AZ_KIT[ai].crown; if (!azg.boundingBox) azg.computeBoundingBox();
      cy = (-azg.boundingBox.min.y - 0.06) * cr * ey;   // seated on its own underside, as round 29 seats the other bushes
      const b = new THREE.Color(hexN(Q.bloom, 0xe0457b)), hsl = {}; b.getHSL(hsl);
      const b2 = rnd() < 0.5 ? new THREE.Color().setHSL(hsl.h, hsl.s * 0.92, Math.min(0.93, hsl.l + 0.1)) : b.clone().lerp(new THREE.Color(0xc93a7c), 0.3);   // lighter, or deeper toward rose (darkening a coral turns it brick red)
      const wob = 0.94 + rnd() * 0.12, sx = cr * wob, sz = cr * (2 - wob) * (0.97 + rnd() * 0.06);
      P.push({ g: 'Kazalea|' + ai, x: t.x, y: t.y + cy, z: t.z, ry, sx, sy: cr * ey, sz, c: AZ_LEAF[Math.floor(rnd() * AZ_LEAF.length) % AZ_LEAF.length], v: 0.07 });
      if (Q.bloom || Q.azalea) { P.push({ g: 'XazA|' + ai, x: t.x, y: t.y + cy, z: t.z, ry, sx, sy: cr * ey, sz, c: b.getHex(), v: 0.05 }); P.push({ g: 'XazB|' + ai, x: t.x, y: t.y + cy, z: t.z, ry, sx, sy: cr * ey, sz, c: b2.getHex(), v: 0.05 }); }
      SH.push({ x: t.x, z: t.z, h: cy, r: cr * 0.95, e: cr * ey * 0.9, t: 0 });
      return;
    }
    if (t.trunkR > 0) {
      const tk = PALMS[kit] ? 'trunkPalm' : 'trunk';
      P.push({ g: tk, x: t.x, y: t.y - 0.3, z: t.z, ry, sx: t.trunkR, sy: cy + 0.3 - (PALMS[kit] ? cr * ey * 0.2 : cr * ey * 0.25), sz: t.trunkR, c: trunkC, v: 0.1, tx: lx * Math.sin(lean), tz: lz * Math.sin(lean) });
    }
    // Dec 30 (Taylor, Augusta: "the pink space trees are back"): a flowering tree in bloom was a lumpy canopy painted the bloom's
    // pink with round 18's big pink lumps over it, the "space rock with pink fungus" look round 33 took off the azaleas but never off
    // these. Now it is drawn as round 33 draws an azalea, up on its trunk: a soft billowing crown of the rule's green leaves with
    // small six-petalled blossoms in clumps over it, in the bloom's colour and a shade lighter or deeper
    if (kit === 'flowering' && Q.bloom) {
      const ai = Math.floor(t.rnd * 89) % AZ_KIT.length;
      const b = new THREE.Color(hexN(Q.bloom)), hsl = {}; b.getHSL(hsl);
      const b2 = rnd() < 0.5 ? new THREE.Color().setHSL(hsl.h, hsl.s * 0.92, Math.min(0.93, hsl.l + 0.1)) : b.clone().lerp(new THREE.Color(0xc93a7c), 0.3);
      const fy = t.y + cy, sy = cr * ey * 0.9, wob = 0.94 + rnd() * 0.12;
      P.push({ g: 'Kazalea|' + ai, x: t.x + top.x, y: fy, z: t.z + top.z, ry, sx: cr * wob, sy, sz: cr * (2 - wob), c: pickF(), v: 0.1 });
      P.push({ g: 'XazA|' + ai, x: t.x + top.x, y: fy, z: t.z + top.z, ry, sx: cr * wob, sy, sz: cr * (2 - wob), c: b.getHex(), v: 0.06 });
      P.push({ g: 'XazB|' + ai, x: t.x + top.x, y: fy, z: t.z + top.z, ry, sx: cr * wob, sy, sz: cr * (2 - wob), c: b2.getHex(), v: 0.06 });
      SH.push({ x: t.x + top.x * 0.5, z: t.z + top.z * 0.5, h: cy, r: cr * 0.95, e: cr * ey * 0.9, t: t.trunkR });
      return;
    }
    const c = pickF();
    P.push({ g: 'K' + kit + '|' + vi, x: t.x + top.x, y: t.y + cy, z: t.z + top.z, ry, sx: cr, sy: cr * ey, sz: cr, c, v: 0.12 });
    if (Q.bloom && (kit === 'gorse' || kit === 'magnolia')) P.push({ g: 'Xbloom', x: t.x + top.x, y: t.y + cy, z: t.z + top.z, ry, sx: cr * 1.02, sy: cr * ey * 1.02, sz: cr * 1.02, c: hexN(Q.bloom), v: 0.08 });
    if (Q.moss && kit === 'live-oak') P.push({ g: 'Xmoss', x: t.x + top.x, y: t.y + cy, z: t.z + top.z, ry, sx: cr, sy: cr * ey * 1.4, sz: cr, c: 0x9aa58a, v: 0.08 });
    SH.push({ x: t.x + top.x * 0.5, z: t.z + top.z * 0.5, h: cy, r: cr * 0.95, e: cr * ey * 0.9, t: t.trunkR });
  }
  /* ---- round 18: the course's own meshes, built once (structures, nets, roads beyond the survey, carts, the ground picture of the
     whole course, the land out to the horizon), and the lists each hole needs (paths, paint, far trees) ---- */
  // round 26: shadows of the course's structures (buildings, bridges, walls, stands, towers, carts...), painted into the ground the
  // way the trees' and the patrons' are: every triangle of a structure that stands above its base, kept as map points (e, n) with
  // their height over the structure's lowest point; each ground picture throws them away from its own sun and fills them as one
  // shape (all wound the same way, so overlaps don't darken)
  function shadowTris(P, ranges, ground) {
    const out = [], hg = (i) => Math.max(0, P[i + 1] - ground(P[i], -P[i + 2]));   // each corner's height over the ground under it (a row of houses on a hill)
    for (let r = 0; r < ranges.length; r += 2) {
      const a = ranges[r], b = ranges[r + 1];
      for (let i = a; i < b; i += 9) {
        const h0 = hg(i), h1 = hg(i + 3), h2 = hg(i + 6);
        if (Math.max(h0, h1, h2) < 0.35) continue;   // flat on the ground: no shadow worth drawing
        out.push(P[i], -P[i + 2], h0, P[i + 3], -P[i + 5], h1, P[i + 6], -P[i + 8], h2);
      }
    }
    return new Float32Array(out);
  }
  // fill the structures' shadows on a 2D context already set to draw in (x, y) = to(e, n) units: dx, dy = the shadow's step per metre
  // of height in those units; keep(x, y, h) culls a triangle by its first corner as given (before it is moved) and its tallest corner
  function paintShadowTris(g, T, to, dx, dy, keep, col) {
    if (!T || !T.length) return 0;
    const q = [0, 0], A = [0, 0, 0, 0, 0, 0]; let n = 0;
    g.beginPath();
    for (let i = 0; i < T.length; i += 9) {
      if (keep && !keep(T[i], T[i + 1], Math.max(T[i + 2], T[i + 5], T[i + 8]))) continue;
      for (let k = 0; k < 3; k++) { to(T[i + k * 3], T[i + k * 3 + 1], q); const h = T[i + k * 3 + 2]; A[k * 2] = q[0] + dx * h; A[k * 2 + 1] = q[1] + dy * h; }
      const cr = (A[2] - A[0]) * (A[5] - A[1]) - (A[3] - A[1]) * (A[4] - A[0]); if (Math.abs(cr) < 1e-6) continue;
      g.moveTo(A[0], A[1]); if (cr > 0) { g.lineTo(A[2], A[3]); g.lineTo(A[4], A[5]); } else { g.lineTo(A[4], A[5]); g.lineTo(A[2], A[3]); } g.closePath(); n++;
    }
    if (n) { g.fillStyle = col; g.fill('nonzero'); }
    return n;
  }
  function sceneryDispose() {
    for (const g of SCN.geos) { SHARED.delete(g); g.dispose(); }
    SCN.geos = []; if (SCN.tex) SCN.tex.dispose(); SCN.tex = null; SCN.holder = null; SCN.ready = false; SCN.key = null; SCN.S = null;
  }
  function sceneryCourse(hole) {
    const S = sceneryOf(hole); if (!S || !S.geo) return null;
    if (SCN.ready && SCN.key === hole.courseKey && SCN.S === S && SCN.light === sceneryLight()) return SCN;
    sceneryDispose(); SCN.kindTris = {};
    const t0 = performance.now(), ci = hole.course, R = E.realCourse(ci), D = R.d, size = D.grid.n * D.grid.cell, th = themeFor(hole);
    const GR = makeGround(ci, S, size), ground = GR.ground, light = sceneryLight(), co = th.coast || null;
    Object.assign(SCN, { key: hole.courseKey, S, size, GR, ground, light, R, th, co });
    const holder = new THREE.Group(); holder.matrixAutoUpdate = false;
    const B = new GB(), NB = new GB(), RB = new GB(), rnd = E.mulberry32((E.hashStr(hole.courseKey) ^ 0x18) >>> 0);
    WINB.t = new GB(); WINB.p = new GB();   // round 24
    ANCH.list = []; ANCH.gbs = [B, WINB.t, WINB.p];   // round 29
    const waterY = (e, n) => { let best = null, bd = 80; for (const w of D.water) for (const v of w.lev) { const d = Math.hypot(v[0] - e, v[1] - n); if (d < bd) { bd = d; best = v[2]; } } return best; };
    const skip = light ? { houses: 1, town: 1, statue: 1 } : {};
    let nS = 0; const shR = [];
    for (const s of S.structures || []) {
      if (skip[s.kind] || light && s.kind === 'footprint' && !s.name && (s.h || 6) < 9) continue;
      const p0 = B.p.length + RB.p.length, b0 = B.p.length;
      // round 29: what moves onto the drawn ground per hole (anchors): things standing at a point whole, walls and hedges vertex by
      // vertex; bridges (they span water between their banks), nets and roads stay as built; houses and towns anchor each house
      if (s.e != null && /^(building|clubhouse|shelter|grandstand|tower|statue|flagpole)$/.test(s.kind)) anchorAt(s.e, s.n);
      else if (s.p && (s.kind === 'footprint' || s.kind === 'plaza')) anchorAt(s.p[0], s.p[1]);
      else if (s.p && (s.kind === 'wall' || s.kind === 'hedge')) anchorAt(s.p[0], s.p[1], true);
      else anchorEnd();
      try {
        switch (s.kind) {
          case 'building': case 'clubhouse': buildingStruct(B, s, ground); break;
          case 'footprint': footprintStruct(B, s, ground); break;
          case 'bridge': bridgeStruct(B, s, ground, s.p ? waterY((s.p[0] + s.p[s.p.length - 2]) / 2, (s.p[1] + s.p[s.p.length - 1]) / 2) : null); break;
          case 'wall': if (co && co.h != null && s.p && s.p.length >= 4) { const R = coastSnap(s.p, ground, co.h + 0.4), wet = !(R.length === 1 && R[0] === s.p); for (const p of R) wallStruct(B, Object.assign({}, s, { p }, wet ? { top: co.h + 1.6, t: Math.min(s.t || 0.5, 0.8) } : null), ground); } else wallStruct(B, s, ground); break;   // round 29: on the coast, not in the sea; gate fix: one moved onto the shore stays low at the bluff's foot (top at most 1.6 m over the sea, about 1.2 m over the shore it stands on, 0.8 m thick), never a row of blocks up in the tee view (Pebble 18)
          case 'hedge': wallStruct(B, Object.assign({ style: 'hedge' }, s), ground); break;
          case 'net': netStruct(B, NB, s, ground); break;
          case 'grandstand': standStruct(B, s, ground); break;
          case 'tower': towerStruct(B, s, ground); break;
          case 'shelter': shelterStruct(B, s, ground); break;
          case 'houses': housesStruct(B, s, ground, th, rnd); break;
          case 'town': townStruct(B, s, ground, rnd); break;
          case 'road': roadRibbon(RB, s, ground, GR.inSurvey); break;
          case 'plaza': plazaStruct(B, s, ground); break;
          case 'flagpole': { const y = ground(s.e, s.n), h = s.h || 9; B.cyl(s.e, y, -s.n, 0.08, 0.05, h, 6, new THREE.Color(0xf4f4f0)); if (s.flag === 'us' || !s.flag) usFlag3(B, s.e, y + h - 0.1, -s.n, 1, 0, 2.1, 1.25); else { const c = col3(s.colour, s.flag === 'white' ? 0xf4f2ec : 0xe3b93f); B.quad([s.e, y + h - 0.1, -s.n], [s.e + 2, y + h - 0.1, -s.n], [s.e + 2, y + h - 1.3, -s.n], [s.e, y + h - 1.3, -s.n], c); } break; }
          case 'statue': { const y = ground(s.e, s.n), h = s.h || 3, c = col3(s.colour, 0x6b5a44); B.boxF(frameAt(s.e, s.n, s.rot || 0, y), 0, 0, y - 0.3, 1.4, 1.4, h * 0.45 + 0.3, new THREE.Color(0xc8c0b0)); B.boxF(frameAt(s.e, s.n, s.rot || 0, y), 0, 0, y + h * 0.45, 0.5, 0.35, h * 0.45, c); icoAt(B, s.e, y + h * 0.95, -s.n, 0.22, c); break; }
          default: break;
        }
        nS++; (SCN.kindTris = SCN.kindTris || {})[s.kind] = (SCN.kindTris[s.kind] || 0) + (B.p.length + RB.p.length - p0) / 9;
        if (s.kind !== 'road' && s.kind !== 'plaza' && B.p.length > b0) shR.push(b0, B.p.length);   // round 26: casts a shadow
      } catch (err) { console.warn('scenery ' + s.kind + ': ' + err.message); }
      anchorEnd();
    }
    // round 29: no cart parked where the ground can't hold it: in the water or the sea, or on the lip of a cliff (Cypress 1: a cart
    // 5 m from an 11 m drop to the sea, which the course mesh smooths into a slope, so it stood over the water). Each is an anchor
    const wPolys = D.water.map((w) => E.mapPoly(w.p, 0.1));
    const cartOk = (e, n) => {
      const y = ground(e, n); if (co && co.y != null && y < co.y + 1) return false;
      for (const wp of wPolys) if (E.sdPoly(wp, e, n, 3) < 1.5) return false;
      for (let k = 0; k < 8; k++) { const a = k * 0.785, d = 6; if (Math.abs(ground(e + Math.cos(a) * d, n + Math.sin(a) * d) - y) > 2.6) return false; }
      return true;
    };
    for (const c of S.carts || []) { if (!cartOk(c[0], c[1])) continue; anchorAt(c[0], c[1]); const b0 = B.p.length; cartAt(B, c[0], c[1], c[2] || 0, ground, rnd() < 0.15); shR.push(b0, B.p.length); }
    anchorEnd();
    SCN.shTris = shadowTris(B.p, shR, ground); SCN.shHole = null;   // round 26: buildings, bridges, walls, stands and carts cast shadows
    for (const m of [...B.tiles(matStruct, 320), ...WINB.t.tiles(matWinT, 320), ...WINB.p.tiles(matWinP, 320), NB.mesh(matNet), RB.mesh(matRoad)]) if (m) holder.add(m);   // round 19: structures in tiles (round 24: windows in their own)
    // round 29: the anchors and the heights their pieces were built at (anchorsApply moves them from these)
    SCN.anch = ANCH.list; SCN.anchGeo = ANCH.gbs.map((b) => b.geo || null); SCN.anchBase = SCN.anchGeo.map((g) => { if (!g) return null; const P = g.attributes.position.array, Y = new Float32Array(P.length / 3); for (let i = 0; i < Y.length; i++) Y[i] = P[i * 3 + 1]; return Y; });
    ANCH.list = ANCH.gbs = null;
    const nWinTris = (WINB.t.p.length + WINB.p.p.length) / 9; WINB.t = WINB.p = null;
    SCN.tris = (B.p.length + NB.p.length + RB.p.length) / 9 + nWinTris;
    // the paths and paint, kept for each hole's own ground picture
    SCN.paths = (S.paths || []).filter((p) => p && p.length >= 4);
    SCN.paint = (S.paint || []).filter((p) => p && p.p && p.p.length >= 6);
    SCN.roads = (S.structures || []).filter((s) => s.kind === 'road' && s.p && s.p.length >= 4);
    // the course's ground picture and mesh, and the land past it
    SCN.fill = surroundBuild(R, S, th, size, GR, co, light, ground);   // round 20
    estateBuild(holder, R, S, th, size, ground, light);
    farLandBuild(holder, S, th, size, GR, co);
    SCN.holder = holder; SCN.ready = true; SCN.ms = performance.now() - t0;
    return SCN;
  }
  // a map-frame outline (dm or m) as a canvas path in course space (x = e, y = -n)
  function mapPath(list, k) { const q = new Path2D(); for (const a of list) { q.moveTo(a[0] * k, -a[1] * k); for (let i = 2; i < a.length; i += 2) q.lineTo(a[i] * k, -a[i + 1] * k); q.closePath(); } return q; }
  function linePath(list) { const q = new Path2D(); for (const a of list) { q.moveTo(a[0], -a[1]); for (let i = 2; i < a.length; i += 2) q.lineTo(a[i], -a[i + 1]); } return q; }
  /* ---- round 20: the land round the course, inside the survey but past the course's own woods. Round 18 painted all of it in the
     native colour (Augusta's pine straw: a flat olive-brown field in front of the clubhouse in the opening flyover) and the survey
     has no trees there. Now: the native band only hugs the holes, the land past it is the far land's own colours (so it runs on
     into it at the survey's edge), and woods and single trees are filled in where nothing else stands (not on roads, buildings,
     house rows, water, sea, cart paths or where the survey has its own trees), as canopy in the course picture and the nearest of
     them as far trees. Per course (scenery research, scenery/*.md): how much of that land is woods, and how much is native
     ground (chaparral, heath, links) rather than lawn ---- */
  // round 20: the real woods (a scenery file's `woodsMask`, from canopy height; tools/woods_mask.py): 1 woods, 0 open, -1 off the mask
  function woodsMaskAt(S) {
    const W = S && S.woodsMask; if (!W || !W.b) return null;
    if (!W.a) { const s = atob(W.b); W.a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) W.a[i] = s.charCodeAt(i); }
    // two shapes of mask: { e0, n0, nx, ny, cell, b } (Little Course tools) or { cell, n, b } from the map's 0,0 (tools/canopy_fill.py --mask)
    const e0 = W.e0 || 0, n0 = W.n0 || 0, nx = W.nx || W.n, ny = W.ny || W.n;
    return (e, n) => { const i = Math.floor((e - e0) / W.cell), j = Math.floor((n - n0) / W.cell); if (i < 0 || j < 0 || i >= nx || j >= ny) return -1; const b = j * nx + i; return (W.a[b >> 3] >> (b & 7)) & 1; };
  }
  const SURROUND = {
    augusta: { woods: 0.6, straw: true },          // a wall of tall pines all round; lawns, parking and Washington Road
    'sage-valley': { woods: 0.78, straw: true },   // pine forest
    'sawgrass-stadium': { woods: 0.62, straw: true },   // pine and oak woods, tile-roof neighbourhoods
    // straw: the native band is pine straw, so only under the survey's own trees
    'grey-oaks-palm': { woods: 0.45 },             // neighbourhoods under pines, oaks and palms
    'franklin-bridge': { woods: 0.4 },             // farmland and the river's tree wall
    'legends-north': { woods: 0.38 }, 'legends-south': { woods: 0.38 }, 'little-course': { woods: 0.35 },   // suburban Middle Tennessee
    'pebble-beach': { woods: 0.7 }, 'cypress-point': { woods: 0.72, native: 0.15 },   // Del Monte Forest; dunes by the sea
    'royal-melbourne-west': { woods: 0.5, native: 0.2 }, 'royal-melbourne-composite': { woods: 0.5, native: 0.2 },   // a leafy suburb, heath
    'torrey-north': { woods: 0.16, native: 0.7 }, 'torrey-south': { woods: 0.16, native: 0.7 },   // coastal scrub and the mesa
    santaluz: { woods: 0.12, native: 0.75 },        // chaparral hills, tile-roof houses
    'old-course': { woods: 0.04, native: 0.4 },     // links land and the town
  };
  function surroundBuild(R, S, th, size, GR, co, light, ground) {
    const D = R.d, SU = Object.assign({ woods: 0.45, native: 0 }, SURROUND[SCN.key] || {}), M = Math.ceil(size / 4), k = M / size;
    // what is already there: the holes and their band (native `to`, or 60 m), the survey's trees, water, roads, buildings, houses,
    // the town, cart paths
    const mc = document.createElement('canvas'); mc.width = mc.height = M; const g = mc.getContext('2d', { willReadFrequently: true });
    g.fillStyle = '#000'; g.fillRect(0, 0, M, M); g.setTransform(k, 0, 0, k, 0, size * k); g.lineJoin = g.lineCap = 'round';
    g.strokeStyle = g.fillStyle = '#fff';
    const to = S.native && S.native.colour ? (S.native.to || 85) : 60, feat = mapPath(D.fair.concat(D.greens, D.tees), 0.1);
    g.lineWidth = 2 * (to + 8); g.stroke(feat); g.fill(feat);
    for (const t of R.trees2) { g.beginPath(); g.arc(t[0], -t[1], 22, 0, 6.2832); g.fill(); }
    const wat = mapPath(D.water.map((w) => w.p), 0.1); g.lineWidth = 14; g.stroke(wat); g.fill(wat);
    g.lineWidth = 7; if (S.paths) g.stroke(linePath(S.paths.filter((p) => p && p.length >= 4)));
    for (const s of S.structures || []) {
      if (!s.p && s.e == null) continue;
      if (s.kind === 'road') { g.lineWidth = (s.w || 7) + 9; g.stroke(linePath([s.p])); continue; }
      if (s.kind === 'houses' || s.kind === 'town') { const q = linePath([s.p]); g.lineWidth = s.kind === 'town' ? (s.depth || 20) * 2 + 20 : 34; g.stroke(q); if (s.area) { g.fill(mapPath([s.p], 1)); } continue; }
      if (s.p && s.p.length >= 6) { const q = mapPath([s.p], 1); g.lineWidth = 20; g.stroke(q); g.fill(q); continue; }
      if (s.e != null) { g.beginPath(); g.arc(s.e, -s.n, Math.max(10, (s.w || 8) / 2 + 10, (s.r || 0) + 8), 0, 6.2832); g.fill(); }
    }
    const mask = g.getImageData(0, 0, M, M).data, free = (e, n) => { const i = Math.floor(e * k), j = Math.floor((size - n) * k); return i >= 0 && j >= 0 && i < M && j < M && mask[(j * M + i) * 4] < 128; };
    // the woods: a noise field, its threshold set so `woods` of the land is wooded
    const nz = E.makeNoise(E.mulberry32((E.hashStr(SCN.key) ^ 0x2020) >>> 0)), wf = (e, n) => nz(e * 0.0045 + 31, n * 0.0045 - 17) * 0.75 + nz(e * 0.013 - 5, n * 0.013 + 9) * 0.25;
    const qs = []; for (let i = 0; i < 1500; i++) qs.push(wf(i * 37.7 % size, i * 91.3 % size)); qs.sort((a, c) => a - c);
    const thr = qs[clamp(Math.round((1 - SU.woods) * qs.length), 0, qs.length - 1)];
    const BT = S.backTrees || {}, kits = (BT.kits && BT.kits.length ? BT.kits : [{ kit: 'oak-round', share: 1, foliage: [] }]), HH = BT.h || [12, 24];
    // the mapped woods (OpenStreetMap) are woods wherever nothing else stands
    const wc = document.createElement('canvas'); wc.width = wc.height = M; const wg = wc.getContext('2d', { willReadFrequently: true }); wg.fillStyle = '#000'; wg.fillRect(0, 0, M, M);
    wg.setTransform(k, 0, 0, k, 0, size * k); wg.fillStyle = '#fff'; wg.fill(mapPath(D.woods, 0.1)); const wm = wg.getImageData(0, 0, M, M).data;
    const inWoods = (e, n) => { const i = Math.floor(e * k), j = Math.floor((size - n) * k); return i >= 0 && j >= 0 && i < M && j < M && wm[(j * M + i) * 4] > 128; };
    const rnd = E.mulberry32((E.hashStr(SCN.key) ^ 0x7ee5) >>> 0), trees = [], sp = 13, WM = woodsMaskAt(S);
    for (let n = sp / 2; n < size; n += sp) for (let e = sp / 2; e < size; e += sp) {
      const x = e + (rnd() - 0.5) * sp * 0.9, y = n + (rnd() - 0.5) * sp * 0.9, inW = (WM ? WM(x, y) === 1 : wf(x, y) > thr) || inWoods(x, y), r0 = rnd();
      if (r0 > (inW ? 0.85 : 0.05) || !free(x, y) || GR.seaAtFar(x, y) || (co && co.h != null && ground(x, y) < co.h + 1)) continue;
      let u = rnd(), K = kits[0]; for (const q of kits) { u -= q.share || 0; if (u <= 0) { K = q; break; } }
      const h = lerp(HH[0], HH[1], rnd()) * (inW ? 1 : 0.85), kit = K.kit || 'oak-round', fol = K.foliage && K.foliage.length ? K.foliage : (/pine|cedar/.test(kit) ? th.pine : th.leaves);
      const r = kit === 'pine-tall' ? clamp(h * 0.2, 2.5, 5.5) : /cedar|cypress-column/.test(kit) ? clamp(h * 0.16, 1.5, 3) : /palm/.test(kit) ? 3 : kit === 'gorse' || kit === 'shrub' ? clamp(h * 0.9, 1, 3) : clamp(h * 0.34, 3.5, 8);
      trees.push([x, y, h, r, kit, hexN(fol[(rnd() * fol.length) | 0]), K.bloom ? hexN(K.bloom) : null]);
    }
    // Augusta's Magnolia Lane: the double row of magnolias from Washington Road to the clubhouse (61 trees, about 330 yards)
    for (const s of S.structures || []) if (s.kind === 'road' && /Magnolia Lane/.test(s.name || '') && s.p && s.p.length >= 4) {
      const P = s.p, off = (s.w || 6) / 2 + 5;
      for (let i = 0; i + 3 < P.length; i += 2) { const L = Math.hypot(P[i + 2] - P[i], P[i + 3] - P[i + 1]), ux = (P[i + 2] - P[i]) / L, uy = (P[i + 3] - P[i + 1]) / L, m = Math.floor(L / 11);
        for (let j = 0; j <= m; j++) for (const sd of [-1, 1]) { const e = P[i] + ux * j * 11 - uy * off * sd, n = P[i + 1] + uy * j * 11 + ux * off * sd; if (GR.inSurvey(e, n, 2)) trees.push([e, n, lerp(9, 12, rnd()), 4.5, 'magnolia', hexN(['#3f7a3f', '#356c38'][j & 1]), null]); } }
    }
    return { trees, SU };
  }
  // the land's colour at a point past the course: the far land's formula (farLandBuild) without its haze, toward the native colour
  // where the course's surroundings are native ground
  // the woods' colour seen from afar (the back trees' leaves, darkened), and how far the land round the course leans to it
  function woodsTint(S, th) {
    const c = new THREE.Color(0, 0, 0), BT = S.backTrees || {}; let n = 0;
    for (const K of BT.kits || []) for (const f of K.foliage || []) { c.add(new THREE.Color(hexN(f)).multiplyScalar(K.share || 0.1)); n += K.share || 0.1; }
    if (!n) c.setHex(th.far || th.rough); else c.multiplyScalar(1 / n);
    return { c: c.multiplyScalar(0.8), k: ((SCN.fill && SCN.fill.SU) || { woods: 0.45 }).woods * 0.4 };
  }
  function surroundField(S, th, size) {
    const M = 192, cv = document.createElement('canvas'); cv.width = cv.height = M; const g = cv.getContext('2d'), id = g.createImageData(M, M);
    const cLand = new THREE.Color(th.deep || th.rough).lerp(new THREE.Color(th.land || th.far), 0.35), cHill = new THREE.Color(th.hill).multiplyScalar(0.85), cRough = new THREE.Color(th.rough).multiplyScalar(0.92);
    const SU = (SCN.fill && SCN.fill.SU) || { native: 0 }, cN = S.native && S.native.colour ? new THREE.Color(nativeC(S, th)) : null, cc = new THREE.Color();
    const nz = E.makeNoise(E.mulberry32(77)), nz2 = E.makeNoise(E.mulberry32(78)), WT = woodsTint(S, th);
    for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
      const e = (i + 0.5) / M * size, n = size - (j + 0.5) / M * size, v = nz(e * 0.0016 + 3, n * 0.0016 - 7), w = nz(e * 0.006 - 2, n * 0.006 + 5);
      cc.copy(cLand).lerp(cRough, clamp(0.3 + 0.5 * v, 0, 0.7)).lerp(cHill, clamp(0.2 + 0.4 * w, 0, 0.5));
      cc.lerp(WT.c, WT.k);
      if (cN && SU.native) cc.lerp(cN, clamp(SU.native * (0.75 + 0.5 * nz2(e * 0.004 + 1, n * 0.004 + 2)), 0, 1));
      const o = (j * M + i) * 4; id.data[o] = cc.r * 255; id.data[o + 1] = cc.g * 255; id.data[o + 2] = cc.b * 255; id.data[o + 3] = 255;
    }
    g.putImageData(id, 0, 0); return cv;
  }
  function estateBuild(holder, R, S, th, size, ground, light) {
    // round 24: 4096 px (was 2048, about a metre a pixel, soft from the flyover's height) where the phone allows it
    const D = R.d, px = light ? 1024 : (renderer.capabilities.maxTextureSize || 0) >= 4096 ? 4096 : 2048, cv = document.createElement('canvas'); cv.width = cv.height = px;
    // the mesh's heights first (round 29: the sea is painted only where the mesh lies under the water, see below): the survey's
    // ground a little under the hole's own (which sits on it), a coarser grid
    const co = th.coast, cell = Math.max(light ? 12 : 8, size / (light ? 90 : 150)), n = Math.ceil(size / cell), NV = (n + 1) * (n + 1);
    const pos = new Float32Array(NV * 3), uv = new Float32Array(NV * 2), sea = co && co.h != null ? co.h : null;
    const past = co && co.lines ? (e, nn) => co.lines.some((L) => { const b = L.brg * D2R; return (e - L.e) * Math.sin(b) + (nn - L.n) * Math.cos(b) > 0; }) : null;
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
      const e = Math.min(i * cell, size), nn = Math.min(j * cell, size), q = j * (n + 1) + i; let y = ground(e, nn) - 0.8;
      if (sea != null && y < sea - 0.8) y = Math.min(y, co.y - 0.6);
      // round 29: past a coastline (Torrey, the Old Course), ground already under the sea's surface goes well under it, so the two
      // don't fight for depth from the flyover's height (land above the sea there stays as it was)
      if (past && y < co.y + 0.3 && past(e, nn)) y = Math.min(y, co.y - 2);
      pos[q * 3] = e; pos[q * 3 + 1] = y; pos[q * 3 + 2] = -nn; uv[q * 2] = e / size; uv[q * 2 + 1] = (size - nn) / size;
    }
    const estH = (e, nn) => {   // round 29: the mesh's own height at a point (its two triangles a cell, as indexed below)
      const fi = clamp(e / cell, 0, n - 1e-6), fj = clamp(nn / cell, 0, n - 1e-6), i = Math.floor(fi), j = Math.floor(fj), tx = fi - i, tz = fj - j, q = j * (n + 1) + i;
      const A = pos[q * 3 + 1], Bh = pos[(q + 1) * 3 + 1], Ch = pos[(q + n + 1) * 3 + 1], Dh = pos[(q + n + 2) * 3 + 1];
      return tx + tz <= 1 ? A + (Bh - A) * tx + (Ch - A) * tz : Dh + (Ch - Dh) * (1 - tx) + (Bh - Dh) * (1 - tz);
    };
    const g = cv.getContext('2d'), k = px / size; g.setTransform(k, 0, 0, k, 0, size * k);   // course space (x, z) -> pixels
    g.lineJoin = 'round'; g.lineCap = 'round';
    g.fillStyle = css(th.rough); g.fillRect(0, -size, size, size);
    g.imageSmoothingEnabled = true; g.drawImage(surroundField(S, th, size), 0, -size, size, size);   // round 20: the land round the course
    // the sea and low ground on the coasts painted from the survey's heights (the ocean is the survey's own low ground there)
    // round 29: only where the mesh lies under the sea's surface: on the coarse grid a cell from a cliff top down to the sea stands
    // above the water in places the survey calls sea, and those showed as light-cyan shards along the shore (Pebble's 18th)
    let dryMask = null;
    if (co && co.h != null) {   // a soft-edged mask from the heights, scaled up smoothly
      const M = 512, mc = document.createElement('canvas'); mc.width = mc.height = M; const mg = mc.getContext('2d'), id = mg.createImageData(M, M), cf = new THREE.Color(th.water);
      dryMask = document.createElement('canvas'); dryMask.width = dryMask.height = M; const dg = dryMask.getContext('2d'), dd = dg.createImageData(M, M);
      for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { const e = (i + 0.5) / M * size, n = size - (j + 0.5) / M * size, o = (j * M + i) * 4, under = estH(e, n) < co.y + 0.05; id.data[o] = cf.r * 255; id.data[o + 1] = cf.g * 255; id.data[o + 2] = cf.b * 255; id.data[o + 3] = ground(e, n) < co.h && under ? 255 : 0; dd.data[o + 3] = under ? 255 : 0; }
      mg.putImageData(id, 0, 0); g.imageSmoothingEnabled = true; g.drawImage(mc, 0, -size, size, size); dg.putImageData(dd, 0, 0); mc.width = mc.height = 0;   // round 29 review: free the scratch canvas (iOS counts canvas memory)
    }
    // the native ground beyond the rough (as each hole paints it): native everywhere, then a rough band round the fairways, greens and tees
    // round 20: only in a band round the holes (as each hole paints it), fading out, not over the whole survey
    const feat = mapPath(D.fair.concat(D.greens, D.tees), 0.1);
    if (S.native && S.native.colour) {
      const to = S.native.to || 85, SU = (SCN.fill && SCN.fill.SU) || {}, NC = 320, nk = NC / size, nc = document.createElement('canvas'); nc.width = nc.height = NC;
      const ng = nc.getContext('2d'); ng.setTransform(nk, 0, 0, nk, 0, size * nk); ng.lineJoin = ng.lineCap = 'round'; ng.strokeStyle = css(nativeC(S, th));
      for (const [w, a] of [[to + 20, 0.4], [to, 1]]) { ng.globalAlpha = a; ng.lineWidth = 2 * w; ng.stroke(feat); }
      if (SU.straw) { const mc = document.createElement('canvas'); mc.width = mc.height = NC; const mg = mc.getContext('2d'); mg.setTransform(nk, 0, 0, nk, 0, size * nk); mg.fillStyle = '#fff'; for (const t of R.trees2) { mg.beginPath(); mg.arc(t[0], -t[1], 24, 0, 6.2832); mg.fill(); } ng.setTransform(1, 0, 0, 1, 0, 0); ng.globalAlpha = 1; ng.globalCompositeOperation = 'destination-in'; ng.drawImage(mc, 0, 0); }
      g.globalAlpha = 1; g.imageSmoothingEnabled = true; g.drawImage(nc, 0, -size, size, size);
      const bw = Math.max(16, (S.native.from || 40) * 1.4); g.strokeStyle = css(th.rough); g.lineWidth = bw;
      g.stroke(mapPath(D.fair, 0.1)); g.stroke(mapPath(D.greens.concat(D.tees), 0.1)); g.fillStyle = css(th.rough); g.fill(mapPath(D.fair, 0.1));
    } else { g.strokeStyle = css(th.rough); for (const [w, a] of [[80, 0.35], [60, 1]]) { g.globalAlpha = a; g.lineWidth = 2 * w; g.stroke(feat); } g.globalAlpha = 1; }
    // gate fix (Beta 1): bare bluffs and canyon walls (scenery `bluffs`: Torrey Pines North): the survey's steep ground, past the
    // holes' rough band, painted as the theme's sandstone (th.rock, light to dark by a noise), fading in from `slope` (rise over run);
    // the grass ran down every cliff to the Pacific, so the mesa read as inland savanna. Paint only: the ground is the survey's
    if (S.bluffs) {
      const BL = S.bluffs, NB = 384, bs = size / NB, bc = document.createElement('canvas'); bc.width = bc.height = NB; const bg = bc.getContext('2d'), bd = bg.createImageData(NB, NB);
      const RK = (BL.colours || th.rock || ['#dccaa6', '#c9a77a', '#a8683f']).map((c) => new THREE.Color(typeof c === 'string' ? hexN(c) : c)), s0 = BL.slope || 0.55, nzB = E.makeNoise(E.mulberry32(0xb1f5)), cB = new THREE.Color();
      for (let j = 0; j < NB; j++) for (let i = 0; i < NB; i++) {
        const e = (i + 0.5) * bs, nn = size - (j + 0.5) * bs, y = ground(e, nn); if (y < (co && co.y != null ? co.y : 0) + 1.5) continue;
        const sl = Math.hypot(ground(e + bs, nn) - ground(e - bs, nn), ground(e, nn + bs) - ground(e, nn - bs)) / (2 * bs), a = E.smoothstep(s0, s0 + 0.4, sl); if (a <= 0) continue;
        const v = clamp(0.5 + 0.9 * nzB(e * 0.02, nn * 0.02), 0, 1); if (v < 0.5) cB.copy(RK[0]).lerp(RK[1], v * 2); else cB.copy(RK[1]).lerp(RK[2], (v - 0.5) * 1.2);
        const o = (j * NB + i) * 4; bd.data[o] = cB.r * 255; bd.data[o + 1] = cB.g * 255; bd.data[o + 2] = cB.b * 255; bd.data[o + 3] = 255 * a * (BL.a || 0.9);
      }
      bg.putImageData(bd, 0, 0);
      bg.setTransform(NB / size, 0, 0, NB / size, 0, NB); bg.globalCompositeOperation = 'destination-out'; bg.lineJoin = bg.lineCap = 'round';   // clear of the holes and their rough band
      bg.lineWidth = 2 * ((S.native && S.native.from ? S.native.from * 1.4 : 40) + 8); bg.stroke(feat); bg.fill(feat);
      g.imageSmoothingEnabled = true; g.drawImage(bc, 0, -size, size, size); bc.width = bc.height = 0;
    }
    g.fillStyle = css(th.straw); g.fill(mapPath(D.woods, 0.1));
    // round 29: the sea's own outlines (at the coast's level) only where the mesh is under the water too (dryMask, above)
    const seaW = (w) => dryMask && w.lev && w.lev.length && Math.abs(w.lev[0][2] - co.y) < 0.4;
    const water = mapPath(D.water.filter((w) => !seaW(w)).map((w) => w.p), 0.1);
    g.lineWidth = 3; g.strokeStyle = css(th.bank); g.stroke(water); g.fillStyle = css(th.water); g.fill(water);
    if (dryMask && D.water.some(seaW)) {
      const SW = Math.min(2048, px || 2048), sc = document.createElement('canvas'); sc.width = sc.height = SW; const sg = sc.getContext('2d'), sk = SW / size; sg.setTransform(sk, 0, 0, sk, 0, size * sk);
      const sw = mapPath(D.water.filter(seaW).map((w) => w.p), 0.1); sg.lineWidth = 3; sg.strokeStyle = css(th.bank); sg.stroke(sw); sg.fillStyle = css(th.water); sg.fill(sw);
      sg.setTransform(1, 0, 0, 1, 0, 0); sg.globalCompositeOperation = 'destination-in'; sg.imageSmoothingEnabled = true; sg.drawImage(dryMask, 0, 0, SW, SW);
      g.imageSmoothingEnabled = true; g.drawImage(sc, 0, -size, size, size); sc.width = sc.height = 0;
    }
    if (dryMask) dryMask.width = dryMask.height = 0;   // round 29 review: done with it
    const fw = mapPath(D.fair, 0.1);
    g.lineWidth = 5; g.strokeStyle = css(th.first); g.stroke(fw); g.fillStyle = css(th.fairway); g.fill(fw);
    if (D.fairHoles.length) { g.fillStyle = css(th.rough); g.fill(mapPath(D.fairHoles, 0.1)); }
    const gr = mapPath(D.greens.concat(D.others), 0.1); g.lineWidth = 3.6; g.strokeStyle = css(th.fringe); g.stroke(gr); g.fillStyle = css(th.green); g.fill(gr);
    g.fillStyle = css(th.tee); g.fill(mapPath(D.tees, 0.1));
    const sd = mapPath(R.bunkers, 0.1); g.lineWidth = 0.8; g.strokeStyle = css(th.sandRim); g.stroke(sd); g.fillStyle = css(th.sand); g.fill(sd);
    paintExtras(g, (e, n) => [e, -n], 1);
    // the trees' soft shadows, thrown away from the course's sun
    const az = ((S.light && S.light.az) != null ? S.light.az : 200) * D2R, sx = -Math.sin(az), sz = Math.cos(az);   // course space: north = -z
    g.fillStyle = 'rgba(22,52,20,0.26)';
    const FT = (SCN.fill && SCN.fill.trees) || [];
    for (const L of [R.trees2, FT]) for (const t of L) { const r = Math.min(t[3], 8), o = t[2] * 0.45; g.beginPath(); g.ellipse(t[0] + sx * o, -t[1] + sz * o, r, r * 0.85, 0, 0, 6.2832); g.fill(); }
    { const ev = (S.light && S.light.elev) || [27, 45], k = 1 / Math.tan((ev[0] + ev[1]) / 2 * D2R);   // round 26: the structures', the sun at its middle height
      paintShadowTris(g, SCN.shTris, (e, n, q) => { q[0] = e; q[1] = -n; }, sx * k, sz * k, null, 'rgba(22,40,20,0.3)'); }
    // round 20: under the filled-in woods the ground is the woods' own (shaded, a little of the crowns' colour), so from afar, where
    // only the nearest of them stand as trees, the woods still read as woods
    g.globalAlpha = 0.55;
    for (const t of FT) { const ed = Math.min(t[0], t[1], size - t[0], size - t[1]); g.globalAlpha = 0.55 * clamp(ed / 160, 0, 1); g.fillStyle = css(new THREE.Color(t[5]).lerp(new THREE.Color(th.deep || th.rough), 0.5).multiplyScalar(0.72).getHex()); g.beginPath(); g.arc(t[0], -t[1], t[3] * 1.25, 0, 6.2832); g.fill(); }   // faded out toward the survey's edge, where the far land takes over
    g.globalAlpha = 1;
    const tex = new THREE.CanvasTexture(cv); tex.flipY = false; tex.anisotropy = maxAniso; SCN.tex = tex; SCN.estateCanvas = cv;
    // the mesh (its heights are made above)
    const idx = []; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1; idx.push(a, b, c, b, d, c); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
    SHARED.add(geo); SCN.geos.push(geo);
    const mat = matEstate; mat.map = tex; mat.needsUpdate = true;
    const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; holder.add(m);
    SCN.estate = { geo, n, cell, size, mesh: m };
    SCN.estH = estH;   // round 29: for what stands on it
  }
  // round 29: the ground as drawn at a map point while `hole` is played: the hole's own ground (the survey) inside its box where it
  // is drawn, else the course mesh (0.8 m under the survey on its coarse grid), past the survey the far land. Returns the offset
  // from the survey's height (ground), which is what everything was built on
  function drawnOff(hole, e, n) {
    const C = SCN, g = C.ground(e, n);
    if (!C.GR.inSurvey(e, n, 0.5)) { const f = C.farMeshH ? C.farMeshH(e, n) : g; return clamp(f - g, -6, 2); }
    if (hole && hole.real) {
      const q = map2hole(hole, e, n, DRQ), b = hole.bounds, m = Math.max(1.5, Math.sqrt((b.maxX - b.minX) * (b.maxZ - b.minZ) / 72000)) + 0.5;
      if (q.x > b.minX + m && q.x < b.maxX - m && q.z > b.minZ + m && q.z < b.maxZ - m && hole.footQ(q.x, q.z) >= 1.25) return 0;
    }
    return C.estH ? C.estH(e, n) - g : 0;
  }
  const DRQ = { x: 0, z: 0 };
  // round 29: move each anchored piece of the course's structures onto the ground drawn for this hole (anchors, part 06)
  function anchorsApply(hole) {
    const C = SCN; if (!C.anch || !C.anchGeo) return 0;
    const Gs = C.anchGeo, Ys = C.anchBase, changed = [false, false, false]; let moved = 0;
    for (const a of C.anch) {
      if (!a.t) continue;
      if (a.per) {   // walls and hedges: each vertex onto the ground under it
        for (let k = 0; k < 3; k++) { const g = Gs[k]; if (!g || a.t[k] <= a.s[k]) continue; const P = g.attributes.position.array, Y = Ys[k];
          for (let v = a.s[k]; v < a.t[k]; v++) { const y = Y[v] + drawnOff(hole, P[v * 3], -P[v * 3 + 2]); if (Math.abs(P[v * 3 + 1] - y) > 0.005) { P[v * 3 + 1] = y; changed[k] = true; } } }
        moved++; continue;
      }
      // whole pieces: by the ground under their lowest corners (the most it has to come down, so no corner is left in the air); one
      // that is partly on the hole's own ground (the survey) sinks at most 0.4 m there
      const g0 = Gs[0]; if (!g0 || a.t[0] <= a.s[0]) continue;
      const P = g0.attributes.position.array, Y = Ys[0]; let lo = 1e9;
      for (let v = a.s[0]; v < a.t[0]; v++) if (Y[v] < lo) lo = Y[v];
      const nv = a.t[0] - a.s[0], st = Math.max(1, Math.floor(nv / 160)); let dmin = 1e9, onHole = false;
      for (let v = a.s[0]; v < a.t[0]; v += st) { if (Y[v] > lo + 1.4) continue; const d = drawnOff(hole, P[v * 3], -P[v * 3 + 2]); if (d === 0) onHole = true; else if (d < dmin) dmin = d; }
      let d = dmin > 1e8 ? 0 : dmin; if (onHole) d = Math.max(d, -0.4);
      if (Math.abs(d - a.d) < 0.005) continue;
      a.d = d; moved++;
      for (let k = 0; k < 3; k++) { const g = Gs[k]; if (!g || a.t[k] <= a.s[k]) continue; const Q = g.attributes.position.array, Yk = Ys[k]; for (let v = a.s[k]; v < a.t[k]; v++) Q[v * 3 + 1] = Yk[v] + d; changed[k] = true; }
    }
    for (let k = 0; k < 3; k++) if (changed[k]) Gs[k].attributes.position.needsUpdate = true;
    return moved;
  }
  // round 20: a flower bed (Augusta's azaleas, the yellow bed at Founders Circle) painted as shrubs in flower, a dark green bed
  // with the bloom in clumps, not one flat saturated shape (round 18's hot-pink ovals)
  function floralC(hex) { const c = new THREE.Color(hex), hsl = {}; c.getHSL(hsl); const hd = hsl.h * 360; return hsl.s > 0.45 && hsl.l > 0.3 && hsl.l < 0.85 && (hd >= 280 || hd <= 62); }
  function bedPaint(g, A, P, k, col, bb) {
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (let i = 0; i < A.p.length; i += 2) { const p = P(A.p[i], A.p[i + 1]); x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
    if (bb && (x1 < bb.minX || x0 > bb.maxX || y1 < bb.minZ || y0 > bb.maxZ)) return;   // off this hole's picture
    g.save(); g.clip();
    g.fillStyle = '#3c6b34'; g.fill();
    const rnd = E.mulberry32(((A.p[0] * 131 + A.p[1] * 7) | 0) >>> 0), c0 = new THREE.Color(col), cs = [c0.clone().lerp(new THREE.Color(0x4a7a3a), 0.12), c0.clone().multiplyScalar(0.82), c0.clone().lerp(new THREE.Color(0xffffff), 0.18)], st = 0.85 * k;
    const n = Math.min(4000, Math.ceil((x1 - x0) * (y1 - y0) / (st * st)));
    for (let i = 0; i < n; i++) { g.fillStyle = css(cs[i % 3].getHex()); const x = lerp(x0, x1, rnd()), y = lerp(y0, y1, rnd()), r = st * (0.45 + rnd() * 0.5); g.beginPath(); g.arc(x, y, r, 0, 6.2832); g.fill(); }
    g.restore();
  }
  // round 18: cart paths, ground paint and the roads, in whichever picture: P(e, n) -> canvas coordinates, k = metres per unit
  function paintExtras(g, P, k, bb) {
    const S = SCN.S || {}, PS = S.pathStyle || {}, w = (PS.w || 2.4) * k, path = (L) => { g.beginPath(); for (const a of L) { let p = P(a[0], a[1]); g.moveTo(p[0], p[1]); for (let i = 2; i < a.length; i += 2) { p = P(a[i], a[i + 1]); g.lineTo(p[0], p[1]); } } };
    for (const R of SCN.roads || []) { path([R.p]); g.lineCap = 'butt'; g.lineWidth = (R.w || 7) * k + 1.2 * k; g.strokeStyle = 'rgba(60,62,58,0.35)'; g.stroke(); g.lineWidth = (R.w || 7) * k; g.strokeStyle = css(hexN(R.colour, 0x5a5c5e)); g.stroke(); if (R.line) { g.lineWidth = 0.2 * k; g.strokeStyle = css(hexN(R.line)); g.setLineDash([3 * k, 3 * k]); g.stroke(); g.setLineDash([]); } }
    for (const A of SCN.paint || []) {
      g.beginPath(); let p = P(A.p[0], A.p[1]); g.moveTo(p[0], p[1]); for (let i = 2; i < A.p.length; i += 2) { p = P(A.p[i], A.p[i + 1]); g.lineTo(p[0], p[1]); } g.closePath();
      const col = hexN(A.colour, 0xb8b2a4);
      if (floralC(col)) { bedPaint(g, A, P, k, col, bb); continue; }   // round 20
      g.fillStyle = css(col); g.fill(); if (A.edge) { g.lineWidth = 0.4 * k; g.strokeStyle = css(hexN(A.edge)); g.stroke(); }
    }
    if (SCN.paths && SCN.paths.length) { path(SCN.paths); g.lineCap = 'round'; g.lineJoin = 'round'; g.lineWidth = w + 0.5 * k; g.strokeStyle = css(hexN(PS.edge, 0x9c967f)); g.stroke(); g.lineWidth = w; g.strokeStyle = css(hexN(PS.colour, 0xcfc8b6)); g.stroke(); }
  }
  // the land out to the horizon: rings round the horizon file's centre from the survey's edge out to 20 km (past 4 km drawn nearer
  // and lower, keeping each ridge's angle above the course), sea where the file says, coloured toward the haze with distance
  // round 26: the far land's haze stops short of the sky's colour (was 0.85; with the land lit from above again it read as a white
  // strip on the hazier courses, Santaluz most)
  const FAR_HAZE = 0.68;
  function farLandBuild(holder, S, th, size, GR, co) {
    const F = S.far, c = F ? F.c : [size / 2, size / 2], ground = GR.ground, eye = ground(c[0], c[1]) + 25;
    const RR = [0, 90, 180, 280, 400, 550, 720, 920, 1150, 1450, 1800, 2250, 2800, 3400, 4000, 5000, 6500, 8000, 10000, 13000, 16500, 20000], NA = 144;
    const fogC = new THREE.Color(th.fog), cLand = new THREE.Color(th.deep || th.rough).lerp(new THREE.Color(th.land || th.far), 0.35), cHill = new THREE.Color(th.hill).multiplyScalar(0.85), cRough = new THREE.Color(th.rough).multiplyScalar(0.92), cSea = new THREE.Color(co ? th.far : th.water), seaHz = co && co.haze != null;   // gate fix: a coast with `haze` (Torrey North) has the far sea as sea, not as far land
    if (seaHz) cSea.setHex(th.waterDeep || th.water).lerp(new THREE.Color(th.water), 0.5).lerp(new THREE.Color(th.fog), 0.25);
    const nz = E.makeNoise(E.mulberry32(77)), L = S.light || {}, fN = L.fogNear || 450, fF = (L.fogFar || 2300) * 1.6, WT = woodsTint(S, th);
    const pos = [], posR = [], col = [], cc = new THREE.Color(), seaY = co ? co.y - 0.6 : 0, ins = [], FH = new Float32Array(RR.length * NA);
    for (let j = 0; j < RR.length; j++) for (let k = 0; k < NA; k++) {
      const b = k / NA * 6.2832, d = RR[j], e = c[0] + Math.sin(b) * d, n = c[1] + Math.cos(b) * d;
      let y, isSea = false;
      if (GR.inSurvey(e, n, 3)) { y = ground(e, n) - 1.5; ins.push(1); }
      else { ins.push(0); y = ground(e, n); isSea = (d >= 250 && GR.seaAtFar(e, n)) || (co && co.h != null && y < co.h); if (isSea) y = seaY - (co && co.lines && d < 3600 ? 6 : 1); }   // round 20: well under the coastline's water plane (which covers it to 4.8 km), not 1 m: the two fought for depth far out (olive streaks on the Torrey sea)
      FH[j * NA + k] = y;
      let dd = d, yy = y;
      if (d > 4000) { dd = 4000 + (d - 4000) * 0.045; yy = eye + (y - eye) * dd / d; }
      pos.push(c[0] + Math.sin(b) * dd, yy, -(c[1] + Math.cos(b) * dd)); posR.push(e, y, -n);
      if (isSea) cc.copy(cSea); else { const v = nz(e * 0.0016 + 3, n * 0.0016 - 7), w = nz(e * 0.006 - 2, n * 0.006 + 5); cc.copy(cLand).lerp(cRough, clamp(0.3 + 0.5 * v, 0, 0.7)).lerp(cHill, clamp(0.2 + 0.4 * w, 0, 0.5)).lerp(WT.c, WT.k); }   // round 20: toward the woods
      cc.lerp(fogC, clamp((d - fN) / (fF - fN), 0, FAR_HAZE) * (isSea && seaHz ? co.haze * 1.4 : 1)); col.push(cc.r, cc.g, cc.b);
    }
    // no triangle wholly inside the survey (a long one would cut through the course's valleys)
    const idx = [], tri = (a, b2, c) => { if (!(ins[a] && ins[b2] && ins[c])) idx.push(a, b2, c); };
    for (let j = 0; j < RR.length - 1; j++) for (let k = 0; k < NA; k++) { const a = j * NA + k, b2 = j * NA + (k + 1) % NA; tri(a, a + NA, b2); tri(b2, a + NA, b2 + NA); }
    // round 26: lit as the land really lies. Past 4 km the rings are drawn nearer and lifted toward the eye, a steep strip that
    // the sun lit as a dark wall at the horizon (Taylor's jagged band): the normals come from the land's true shape instead
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(posR, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setIndex(idx); geo.computeVertexNormals();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    { // the rings are wound facing down, so the land was lit from below wherever its front faces showed: every normal faces up, leaning
      // a little with the true slope (matFarLand lights both sides alike), so the hills keep a touch of shape and none goes dark
      const N = geo.attributes.normal.array;
      for (let i = 0; i < N.length; i += 3) { let x = N[i], y = N[i + 1], z = N[i + 2]; if (y < 0) { x = -x; y = -y; z = -z; } x *= 0.45; z *= 0.45; y = y * 0.45 + 0.55; const l = Math.hypot(x, y, z) || 1; N[i] = x / l; N[i + 1] = y / l; N[i + 2] = z / l; }
      geo.attributes.normal.needsUpdate = true;
    }
    // the mesh's own height at a point (so the trees past the course stand on what is drawn, not on the finer ground under it)
    SCN.farMeshH = (e, n) => {
      const de = e - c[0], dn = n - c[1], d = Math.hypot(de, dn); if (d >= 4000) return ground(e, n);
      let j = 0; while (j < RR.length - 2 && RR[j + 1] < d) j++;
      const t = (d - RR[j]) / (RR[j + 1] - RR[j]), a = (((Math.atan2(de, dn)) / 6.2832 + 1) % 1) * NA, k0 = Math.floor(a) % NA, k1 = (k0 + 1) % NA, u = a - Math.floor(a);
      const h0 = lerp(FH[j * NA + k0], FH[j * NA + k1], u), h1 = lerp(FH[(j + 1) * NA + k0], FH[(j + 1) * NA + k1], u); return lerp(h0, h1, t);
    };
    SHARED.add(geo); SCN.geos.push(geo); const m = new THREE.Mesh(geo, matFarLand); m.frustumCulled = false; m.renderOrder = -5; holder.add(m);
  }
  // round 18: the hole's part of the course scenery: the course meshes placed in the hole's frame, the far trees (every surveyed tree
  // outside this hole's own box, drawn simply), the skyline's tree line on flat wooded courses
  const FAR_TPL = { blob: new THREE.IcosahedronGeometry(1, 0), cone: new THREE.ConeGeometry(1, 1, 6).translate(0, 0.5, 0), stick: new THREE.CylinderGeometry(0.6, 1, 1, 5, 1, true).translate(0, 0.5, 0) };
  for (const k in FAR_TPL) SHARED.add(FAR_TPL[k]);
  function sceneryHole(hole, group, th) {
    const C = sceneryCourse(hole); if (!C) return false;
    courseXform(hole, C.holder); group.add(C.holder);
    // the course picture's mesh without the cells under this hole's own ground (drawn there by the hole's sharper terrain)
    if (C.estate) {
      const Es = C.estate, n = Es.n, cell = Es.cell, bq = hole.bounds, qq = { x: 0, z: 0 }, idx = [];
      const inside = (e, nn) => { map2hole(hole, e, nn, qq); return qq.x > bq.minX + 6 && qq.x < bq.maxX - 6 && qq.z > bq.minZ + 6 && qq.z < bq.maxZ - 6; };
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const e0 = i * cell, n0 = j * cell, e1 = Math.min(Es.size, e0 + cell), n1 = Math.min(Es.size, n0 + cell);
        if (inside(e0, n0) && inside(e1, n0) && inside(e0, n1) && inside(e1, n1)) continue;
        const a = j * (n + 1) + i, b2 = a + 1, c = a + n + 1, d = c + 1; idx.push(a, b2, c, b2, d, c);
      }
      Es.geo.setIndex(idx); Es.geo.index.needsUpdate = true;
      // round 19: in tiles (cullTiles), so the course mesh behind and beside the camera is skipped
      if (Es.tiles) for (const m of Es.tiles) C.holder.remove(m);
      Es.tiles = null; if (Es.mesh) Es.mesh.visible = true;
      if (CULL.on && Es.mesh && idx.length) { Es.tiles = cullTiles(Es.geo, matEstate, Math.max(250, Es.size / 6), { minX: 0, maxX: Es.size, minZ: -Es.size, maxZ: 0 }); for (const m of Es.tiles) C.holder.add(m); Es.mesh.visible = false; }
    }
    G.anchMoved = anchorsApply(hole);   // round 29: the structures onto the ground drawn round this hole
    // far trees
    const b = hole.bounds, S = C.S, R = C.R, q = { x: 0, z: 0 }, rMax = C.light ? 650 : 1400, cx = (b.minX + b.maxX) / 2, cz = (b.minZ + b.maxZ) / 2;
    const L = { blob: [], cone: [], stick: [] }, cand = [];
    for (let i = 0; i < R.trees2.length; i++) {
      const [e, n, h, r] = R.trees2[i]; map2hole(hole, e, n, q);
      if (q.x > b.minX + 4 && q.x < b.maxX - 4 && q.z > b.minZ + 4 && q.z < b.maxZ - 4) continue;   // drawn in full by the hole
      const dd = Math.hypot(q.x - cx, q.z - cz) - Math.hypot(b.maxX - b.minX, b.maxZ - b.minZ) / 2; if (dd > rMax) continue;
      if (h > 40 || Math.abs(C.ground(e + 3, n) - C.ground(e - 3, n)) + Math.abs(C.ground(e, n + 3) - C.ground(e, n - 3)) > 9) continue;   // the survey's false "trees" on cliff faces
      cand.push([dd, i, q.x, q.z]);
    }
    // the nearest few hundred to a couple of thousand only (Scenery: Light keeps fewer); past them the land's colour carries the woods
    cand.sort((a, c) => a[0] - c[0]); cand.length = Math.min(cand.length, C.light ? 400 : 1600);
    for (const [dd, i, qx, qz] of cand) {
      const [e, n, h, r] = R.trees2[i]; q.x = qx; q.z = qz;
      const kit = R.kit[i] || (h > 13 || h > r * 4 ? 'pine-cone' : 'oak-round'), t = kitShapeFar(kit, h, r), Q = (S.trees && R.rule[i] >= 0 && S.trees[R.rule[i]]) || {};
      const fol = Q.foliage && Q.foliage.length ? hexN(Q.foliage[i % Q.foliage.length]) : (t.cone ? th.pine[i % th.pine.length] : th.leaves[i % th.leaves.length]);
      const y = C.ground(e, n) + drawnOff(hole, e, n) - 0.15;   // round 29: on the ground as drawn (was the survey's, 0.3 under it)
      if (t.cone) L.cone.push([q.x, y + t.base, q.z, t.cr, t.ch, fol]);
      else if (Q.r20 === 'azalea' || Q.azalea) L.blob.push([q.x, y + t.cy, q.z, t.cr, t.cr * t.ey, Q.bloom && i % 5 < 2 ? farAzalea(AZ_LEAF[i % AZ_LEAF.length], hexN(Q.bloom)) : AZ_LEAF[i % AZ_LEAF.length]]);   // round 33: green mounds and pink ones, not the rules' brown
      else { L.blob.push([q.x, y + t.cy, q.z, t.cr, t.cr * t.ey, kit === 'flowering' && Q.bloom ? farBloom(fol, hexN(Q.bloom)) : fol]); const tk = farStick(t); if (tk) L.stick.push([q.x, y, q.z, t.tr, tk, hexN(Q.trunk, th.trunk)]); }
    }
    // round 20: the nearest of the filled-in trees round the course (surroundBuild), the same simple shapes
    const FT = (C.fill && C.fill.trees) || [], fc = [];
    for (let i = 0; i < FT.length; i++) { map2hole(hole, FT[i][0], FT[i][1], q); const dd = Math.hypot(q.x - cx, q.z - cz) - Math.hypot(b.maxX - b.minX, b.maxZ - b.minZ) / 2; if (dd < rMax) fc.push([dd, i, q.x, q.z]); }
    fc.sort((a, c) => a[0] - c[0]); fc.length = Math.min(fc.length, C.light ? 600 : 3200);
    for (const [dd, i, qx, qz] of fc) {
      const [e, n, h, r, kit, fol, bloom] = FT[i], t = kitShapeFar(kit, h, r), y = C.ground(e, n) + drawnOff(hole, e, n) - 0.15;   // round 29: as drawn
      if (t.cone) L.cone.push([qx, y + t.base, qz, t.cr, t.ch, fol]);
      else { L.blob.push([qx, y + t.cy, qz, t.cr, t.cr * t.ey, bloom != null && (i % 3 === 0) ? farBloom(fol, bloom) : fol]); const tk = farStick(t); if (tk) L.stick.push([qx, y, qz, t.tr, tk, th.trunk]); }
    }
    for (const k of ['blob', 'cone', 'stick']) {
      const A = L[k]; if (!A.length) continue;
      const m = new THREE.InstancedMesh(FAR_TPL[k], k === 'stick' ? matBackTree : matFarTree, A.length); m.frustumCulled = false;
      A.forEach((p, i) => { _obj.position.set(p[0], p[1], p[2]); _obj.rotation.set(0, (i * 2.399) % 6.283, 0); _obj.scale.set(p[3], p[4], p[3]); _obj.updateMatrix(); m.setMatrixAt(i, _obj.matrix); tmpC.setHex(p[5]).multiplyScalar(0.92 + ((i * 7) % 13) / 60); m.setColorAt(i, tmpC); });
      m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; group.add(cullInst(m));   // round 19
    }
    G.farTrees = L.blob.length + L.cone.length;
    return true;
  }
  const matFarTree = new THREE.MeshLambertMaterial({ color: 0xffffff }); matFarTree.flatShading = true;
  matFarTree.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <fog_fragment>', '  gl_FragColor.rgb += diffuseColor.rgb * vec3(0.3, 0.29, 0.18);\n' + FAR_FOG); };   // round 20: FAR_FOG
  matFarTree.customProgramCacheKey = () => 'fartree20';
  // round 20: a flowering tree seen from afar: its leaves toned toward the bloom, not a blob of the bloom colour alone (Augusta's
  // pink and magenta dogwoods and redbuds read as flat hot-pink ovals)
  // Dec 30 (Taylor: "the pink space trees are back"): a far crown is one faceted blob, so a flowering tree's (0.55 of the bloom, on
  // every other one) read as a pink space rock up in the trees. Now every one is its leaves with a touch of the bloom (0.22), a green
  // crown in flower from afar; the near ones carry the blossoms. (Far azaleas stay round 33's: low pink and green mounds)
  const farBloom = (fol, bloom) => new THREE.Color(fol).lerp(new THREE.Color(bloom), 0.22).getHex();
  // round 29: every far crown that clears the ground gets a trunk up into it (a short or flat crown had none and hung in the air);
  // the blob (an icosahedron) reaches 0.85 of its height under its centre
  const farStick = (t) => { const under = t.cy - t.cr * t.ey * 0.85; return under > 0.2 ? Math.max(t.trunk, under + t.cr * t.ey * 0.35) : 0; };
  const farAzalea = (leaf, bloom) => new THREE.Color(bloom).lerp(new THREE.Color(leaf), 0.3).getHex();   // round 33: a mound seen in flower (an even mix of the two reads as a brown blob)   // round 33: a mound seen in flower (an even mix of the two reads as a brown blob)
  function kitShapeFar(kit, h, r) {   // the far tree's simple shape, from the same rule as the engine's kitShape
    if (kit === 'cedar-column') return { cone: true, cr: Math.min(r, h * 0.2 + 0.6, 3.2), ch: h * 0.95, base: h * 0.05 };
    if (kit === 'pine-cone') return { cone: true, cr: Math.min(r, 5, h * 0.34), ch: h * 0.85, base: h * 0.15 };
    if (kit === 'torrey-pine') return { cr: Math.min(r, h * 0.42, 8), ey: 0.85, cy: h - Math.min(r, h * 0.42, 8) * 0.85, trunk: h - Math.min(r, h * 0.42, 8) * 0.85 * 1.4, tr: 0.3 };   // gate fix: a far Torrey pine is a deep, rounded crown, not a flat plate on a tall bare trunk (that read as an acacia)
    const flat = { 'live-oak': 1, 'cypress-windswept': 1, 'tea-tree': 1 }[kit], palm = /^palm/.test(kit), low = kit === 'gorse' || kit === 'shrub';
    const cr = low ? Math.min(r, Math.max(1, Math.min(h, 4.5) * 0.9)) : palm ? Math.min(r, 3.2, h * 0.28) : kit === 'pine-tall' ? Math.min(r, h * 0.24, 5) : flat ? Math.min(r * 1.05, h * 0.75, 11) : Math.min(r, h * 0.6, 12);
    const ey = low ? 0.6 : palm ? 0.5 : flat ? 0.55 : kit === 'pine-tall' ? 0.75 : kit === 'eucalyptus' ? 0.95 : kit === 'monterey-pine' ? 0.8 : clamp(h * 0.35 / Math.max(0.5, cr), 0.7, 1.45);
    return { cr, ey, cy: low ? cr * ey * 0.85 : h - cr * ey, trunk: low ? 0 : h - cr * ey * 1.4, tr: palm ? 0.22 : 0.3 };   // round 29: a low crown's blob (0.85 of it under its centre) sits on the ground
  }
  // round 18: the cart paths inside a hole's ground as runs of points (hole frame) for the gallery's walkers, where they are rough
  function cartPathRuns(hole, ok) {
    const S = sceneryOf(hole); if (!S || !S.paths || !S.paths.length || !hole.real || !hole.real.frame) return [];
    const runs = [], q = { x: 0, z: 0 };
    for (const P of S.paths) {
      let run = [];
      const flush = () => { if (run.length >= 7) runs.push(run); run = []; };
      for (let i = 0; i + 3 < P.length; i += 2) {
        const L = Math.hypot(P[i + 2] - P[i], P[i + 3] - P[i + 1]), k = Math.max(1, Math.round(L / 4));
        for (let j = 0; j < k; j++) { map2hole(hole, lerp(P[i], P[i + 2], j / k), lerp(P[i + 1], P[i + 3], j / k), q); if (ok(q.x, q.z)) run.push([q.x, q.z]); else flush(); }
      }
      flush();
    }
    return runs;
  }
  /* ---- round 18: Canada geese (Franklin Bridge; scenery `geese`). They graze and wander on the grass by the water, and when a ball
     comes down near them they run a few steps, honk and fly off away from it ---- */
  const GOOSE = (() => {
    const B = new GB(), body = new THREE.Color(0x7d6d5a), breast = new THREE.Color(0xc9bfae), black = new THREE.Color(0x1d1d1c), white = new THREE.Color(0xf1efe8);
    // the goose faces +z (forward), 1 unit = 1 m: an egg of a body, a long black neck, black head with the white chin strap, black tail
    const egg = (cx, cy, cz, rx, ry, rz, top, bot) => { for (let i = 0; i < ICO.length; i += 9) { const vs = [0, 3, 6].map((o) => [cx + ICO[i + o] * rx, cy + ICO[i + o + 1] * ry, cz + ICO[i + o + 2] * rz]); const y = (ICO[i + 1] + ICO[i + 4] + ICO[i + 7]) / 3; B.tri(vs[0], vs[1], vs[2], y > -0.1 ? top : bot); } };
    egg(0, 0.32, 0, 0.2, 0.17, 0.42, body, breast);
    egg(0, 0.36, -0.42, 0.12, 0.08, 0.14, black, white);
    const neck = [[0, 0.42, 0.3], [0, 0.62, 0.38], [0, 0.8, 0.4]]; for (let i = 0; i < 2; i++) { const a = neck[i], b = neck[i + 1]; B.cyl(a[0], a[1], a[2], 0.055, 0.05, b[1] - a[1], 5, black); }
    egg(0, 0.84, 0.46, 0.06, 0.06, 0.1, black, black); egg(0.045, 0.82, 0.44, 0.02, 0.035, 0.05, white, white); egg(-0.045, 0.82, 0.44, 0.02, 0.035, 0.05, white, white);
    B.tri([0, 0.83, 0.55], [0.025, 0.83, 0.62], [-0.025, 0.83, 0.62], black);
    for (const x of [-0.07, 0.07]) B.cyl(x, 0, 0.02, 0.018, 0.018, 0.2, 4, black);
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(B.p, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(B.c, 3)); geo.computeVertexNormals(); SHARED.add(geo);
    const W = new GB(), wc = new THREE.Color(0x6a5c4c), tip = new THREE.Color(0x2a2724);   // a wing: +x from the shoulder
    W.quad([0, 0, 0.15], [0.55, 0, 0.1], [0.55, 0, -0.18], [0, 0, -0.2], wc); W.quad([0.55, 0, 0.1], [0.85, 0, -0.02], [0.82, 0, -0.2], [0.55, 0, -0.18], tip);
    const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(W.p, 3)); wg.setAttribute('color', new THREE.Float32BufferAttribute(W.c, 3)); wg.computeVertexNormals(); SHARED.add(wg);
    return { geo, wg };
  })();
  const matGoose = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const GS = { list: [], body: null, wl: null, wr: null };
  function buildGeese(hole, group) {
    GS.list = []; GS.body = GS.wl = GS.wr = null;
    const S = sceneryOf(hole), C = SCN.ready ? SCN : null; if (!S || !S.geese || !C) return;
    const rnd = E.mulberry32(hole.cfg.seed ^ 0x600e), q = { x: 0, z: 0 }, b = hole.bounds;
    for (const F of S.geese) {
      map2hole(hole, F.e, F.n, q); if (q.x < b.minX - 250 || q.x > b.maxX + 250 || q.z < b.minZ - 250 || q.z > b.maxZ + 250) continue;
      const inB = (x, z) => x > b.minX + 2 && x < b.maxX - 2 && z > b.minZ + 2 && z < b.maxZ - 2;
      for (let k = 0, tries = 0; k < (F.count || 8) && tries < 200; tries++) {
        const a = rnd() * 6.283, r = Math.sqrt(rnd()) * (F.r || 12), x = q.x + Math.cos(a) * r, z = q.z + Math.sin(a) * r;
        if (inB(x, z)) { const sf = hole.surface(x, z); if (sf === S_.WATER || sf === S_.GREEN || sf === S_.SAND || sf === S_.TEE) continue; if (Math.hypot(x - G.ball.x, z - G.ball.z) < 30) continue; }
        GS.list.push({ x, z, cx: q.x, cz: q.z, h: rnd() * 6.283, mode: 'graze', t: rnd() * 4, wait: rnd() * 3, sp: 0, y: 0, vy: 0, alt: 0, flap: rnd() * 6, fx: 0, fz: 0, gone: false, inB: inB(x, z), flock: F });
        k++;
      }
    }
    if (!GS.list.length) return;
    const N = GS.list.length;
    GS.body = new THREE.InstancedMesh(GOOSE.geo, matGoose, N); GS.wl = new THREE.InstancedMesh(GOOSE.wg, matGoose, N); GS.wr = new THREE.InstancedMesh(GOOSE.wg, matGoose, N);
    for (const m of [GS.body, GS.wl, GS.wr]) { m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); group.add(m); }
    GS.hole = hole; stepGeese(0);
  }
  const S_ = E.S, _gq = new THREE.Quaternion(), _gq2 = new THREE.Quaternion(), _gE = new THREE.Euler(), _gUp = new V3(0, 1, 0);
  function geeseGround(g) { return g.inB ? GS.hole.height(g.x, g.z) : SCN.ground ? (() => { const F = GS.hole.real.frame, e = F.oE - g.x * F.fN + g.z * F.fE, n = F.oN + g.x * F.fE + g.z * F.fN; return SCN.ground(e, n) + drawnOff(GS.hole, e, n); })() : 0; }   // round 29: the ground as drawn
  function geeseAlarm(x, z, r) {
    let any = false;
    for (const g of GS.list) if (g.mode !== 'fly' && g.mode !== 'run' && Math.hypot(g.x - x, g.z - z) < (r || 22)) {
      for (const o of GS.list) if (o.flock === g.flock && o.mode !== 'fly' && o.mode !== 'run') { const dx = o.x - x, dz = o.z - z, l = Math.hypot(dx, dz) || 1; o.fx = dx / l; o.fz = dz / l; o.mode = 'run'; o.t = -Math.random() * 0.5; o.h = Math.atan2(o.fx, o.fz); any = true; }
    }
    if (any) Snd.play('honk', 1);
  }
  function stepGeese(dt) {
    if (!GS.body) return;
    const L = GS.list;
    if (G.mode === 'flight' && G.ball.y - (G.hole.height(G.ball.x, G.ball.z) || 0) < 4) geeseAlarm(G.ball.x, G.ball.z, 16);
    for (let i = 0; i < L.length; i++) {
      const g = L[i]; g.t += dt;
      if (g.mode === 'graze' || g.mode === 'walk') {
        g.wait -= dt;
        if (g.wait <= 0) { if (g.mode === 'graze' && Math.random() < 0.6) { g.mode = 'walk'; g.h += (Math.random() - 0.5) * 1.6; g.wait = 1.5 + Math.random() * 3; } else { g.mode = 'graze'; g.wait = 2 + Math.random() * 5; } }
        if (g.mode === 'walk') { const nx = g.x + Math.sin(g.h) * 0.35 * dt, nz = g.z + Math.cos(g.h) * 0.35 * dt; const sf = g.inB ? GS.hole.surface(nx, nz) : 0; if (sf === S_.WATER || sf === S_.GREEN || sf === S_.SAND || Math.hypot(nx - g.cx, nz - g.cz) > (g.flock.r || 12) * 1.6) { g.h += 2.5; } else { g.x = nx; g.z = nz; } }
      } else if (g.mode === 'run') {
        if (g.t > 0) { g.sp = Math.min(6, g.sp + 9 * dt); g.x += g.fx * g.sp * dt; g.z += g.fz * g.sp * dt; if (g.t > 0.55) { g.mode = 'fly'; g.t = 0; } }
      } else if (g.mode === 'fly' && !g.gone) {
        g.sp = Math.min(12, g.sp + 4 * dt); g.alt += (1.5 + Math.min(3.5, g.t * 2)) * dt; g.x += g.fx * g.sp * dt; g.z += g.fz * g.sp * dt; g.flap += dt * 22;
        if (g.t > 12) g.gone = true;
      }
      const y = (g.gone ? -500 : geeseGround(g) + g.alt), graze = g.mode === 'graze' ? 0.45 + 0.1 * Math.sin(g.t * 2.3 + i) : 0, pitch = g.mode === 'fly' ? -0.18 : graze;
      _gE.set(pitch, g.h, 0, 'YXZ'); _gq.setFromEuler(_gE);
      _obj.position.set(g.x, y, g.z); _obj.quaternion.copy(_gq); _obj.scale.set(1, 1, 1); _obj.updateMatrix(); GS.body.setMatrixAt(i, _obj.matrix);
      const flap = g.mode === 'fly' ? Math.sin(g.flap) * 0.85 : g.mode === 'run' ? Math.sin(g.t * 26) * 0.6 + 0.4 : -1.35;
      for (const [m, sd] of [[GS.wr, 1], [GS.wl, -1]]) {
        _gE.set(pitch, g.h, 0, 'YXZ'); _gq.setFromEuler(_gE); _gq2.setFromAxisAngle(new V3(0, 0, 1), sd > 0 ? flap : Math.PI - flap);
        _obj.position.set(g.x, y + 0.42, g.z).add(new V3(sd * 0.1, 0, 0).applyQuaternion(_gq)); _obj.quaternion.copy(_gq).multiply(_gq2); _obj.updateMatrix(); m.setMatrixAt(i, _obj.matrix);
      }
    }
    GS.body.instanceMatrix.needsUpdate = true; GS.wl.instanceMatrix.needsUpdate = true; GS.wr.instanceMatrix.needsUpdate = true;
  }

