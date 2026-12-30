  /* =================== round 18: course scenery =================== */
  // Each real course's scenery file (scenery/<key>.js, window.CourseScenery[key]; scenery/FORMAT.md) adds what the survey can't
  // show: buildings, bridges, walls, nets, roads, cart paths and parked carts, the real ground out to the horizon, the rest of the
  // course round the hole you are on, the trees' species, the light and the flyover. Built once per course in "course space":
  // the map frame drawn as x = e, z = -n (y up, the survey's absolute heights). A hole's own frame is course space turned and
  // moved (hole.real.frame, courseXform), so one set of meshes serves every hole
  const SCN = { key: null, S: null, size: 0, ready: false, holder: null, geos: [], tex: null, light: null };
  const sceneryOf = (hole) => (hole && hole.real && window.CourseScenery && window.CourseScenery[hole.courseKey]) || null;
  function courseXform(hole, obj) {
    const F = hole.real.frame;
    obj.rotation.set(0, Math.atan2(-F.fE, -F.fN), 0); obj.position.set(F.fN * F.oE - F.fE * F.oN, 0, -F.fE * F.oE - F.fN * F.oN); obj.updateMatrix();
  }
  function map2hole(hole, e, n, out) { const F = hole.real.frame; out.x = -(e - F.oE) * F.fN + (n - F.oN) * F.fE; out.z = (e - F.oE) * F.fE + (n - F.oN) * F.fN; return out; }
  const hexN = (v, d) => (v == null ? d : typeof v === 'number' ? v : parseInt(String(v).replace('#', ''), 16));
  const sceneryLight = () => save.settings.scenery === 'light';
  // round 18: the native ground's colour, a little toward the rough so a whole course of pine straw or scrub doesn't shout
  const nativeC = (S, th) => new THREE.Color(hexN(S.native.colour)).lerp(new THREE.Color(th.rough), S.native.tone != null ? S.native.tone : 0.4).getHex();   // round 20: `tone` (scenery file), how far it leans to the rough
  // round 18: the course's theme: THEMES[key] with the scenery file's palette and flag on top
  const THEME18 = {};
  // Beta 1.2 (Taylor, Dec 29: "greens overall should be a bit darker across the board... Maybe even same for fairways" / "I don't
  // want it to not look real"): on every course, greens and their collar 13% darker and a touch cooler, fairways and tees 6% darker.
  // Each course keeps its own hue; nothing gains saturation
  // (each channel scaled, so the colour gets darker without getting more vivid; blue kept a little more for the cooler green)
  const TONE = { green: [0.86, 0.87, 0.91], fair: [0.94, 0.94, 0.95] }, TONED = new Map();
  function grassTone(th) {
    if (TONED.has(th)) return TONED.get(th);
    const o = Object.assign({}, th);
    const adj = (k, m) => { const v = o[k]; if (typeof v !== 'number') return; o[k] = (Math.round(((v >> 16) & 255) * m[0]) << 16) | (Math.round(((v >> 8) & 255) * m[1]) << 8) | Math.round((v & 255) * m[2]); };
    for (const k of ['green', 'green2', 'fringe']) adj(k, TONE.green);
    for (const k of ['fairway', 'fairway2', 'first', 'tee']) adj(k, TONE.fair);
    TONED.set(th, o); return o;
  }
  function themeFor(hole) { return grassTone(themeFor0(hole)); }
  function themeFor0(hole) {
    const base = THEMES[hole.courseKey] || THEMES.meadow, S = sceneryOf(hole);
    if (!S) return base;
    if (THEME18[hole.courseKey] && THEME18[hole.courseKey].src === S) return THEME18[hole.courseKey].th;
    const th = Object.assign({}, base);
    for (const k in S.theme || {}) { const v = S.theme[k]; th[k] = Array.isArray(v) ? v.map((x) => hexN(x)) : hexN(v); }
    if (S.flag) {
      const F = S.flag, o = { bg: hexN(F.bg, 0xffffff), ink: hexN(F.ink, PALETTE.green) };
      if (F.name) o.name = F.name; if (F.emblem) o.emblem = F.emblem; if (F.v === 33) o.d33 = F;   // round 33: the redrawn flags (08 flagTexture33)
      if (F.pattern) { o.pattern = F.pattern; o.bg2 = hexN(F.bg2, 0xffffff); } if (F.fly) o.fly = hexN(F.fly); if (F.script) { o.script = true; ballFonts(); }
      if (F.byHole) { const BH = {}; for (const n in F.byHole) BH[n] = { bg: hexN(F.byHole[n].bg), ink: hexN(F.byHole[n].ink) }; o.byHole = (n) => BH[n] || null; }
      else if (base.flag && base.flag.byHole) o.byHole = base.flag.byHole;
      th.flag = o;
    }
    if (S.woods) th.straw = new THREE.Color(hexN(S.woods)).lerp(new THREE.Color(th.rough), S.woodsTone != null ? S.woodsTone : 0.5).multiplyScalar(0.96).getHex();   // round 20: woodsTone
    THEME18[hole.courseKey] = { src: S, th };
    return th;
  }

  /* ---- the course's ground: the survey inside its square, the real terrain rings (scenery `far`) outside, blended over 250 m ---- */
  function makeGround(ci, S, size) {
    const g = E.realGround(ci), F = S.far;
    const farH = !F ? null : (e, n) => {
      const de = e - F.c[0], dn = n - F.c[1], d = Math.hypot(de, dn), b = ((Math.atan2(de, dn) / D2R) + 360) % 360, R = F.r, H = F.h;
      const bi = b / 5, i0 = Math.floor(bi) % 72, i1 = (i0 + 1) % 72, tb = bi - Math.floor(bi);
      const at = (j) => lerp(H[j][i0], H[j][i1], tb);
      if (d <= R[0]) return at(0);
      let j = 0; while (j < R.length - 2 && R[j + 1] < d) j++;
      const t = clamp((d - R[j]) / (R[j + 1] - R[j]), 0, 1); return lerp(at(j), at(j + 1), t);
    };
    const seaAtFar = !F ? () => false : (e, n) => {
      const de = e - F.c[0], dn = n - F.c[1], d = Math.hypot(de, dn), b = ((Math.atan2(de, dn) / D2R) + 360) % 360, R = F.r;
      let j = 0; while (j < R.length - 1 && R[j] < d) j++; const row = F.sea[Math.max(0, j - (R[j] > d && j > 0 && d - R[j - 1] < R[j] - d ? 1 : 0))];
      return row && row[Math.round(b / 5) % 72] === '1';
    };
    const ground = (e, n) => {
      const ce = clamp(e, 1, size - 1), cn = clamp(n, 1, size - 1), out = Math.hypot(e - ce, n - cn), h = g(ce, cn);
      if (out <= 0 || !farH) return h;
      return lerp(h, farH(e, n), E.smoothstep(0, 250, out));
    };
    return { ground, farH, seaAtFar, inSurvey: (e, n, m) => e > (m || 0) && n > (m || 0) && e < size - (m || 0) && n < size - (m || 0) };
  }

  /* ---- a little geometry kit: one vertex-coloured triangle soup per course (flat-shaded, drawn double-sided) ---- */
  function GB() { this.p = []; this.c = []; }
  GB.prototype.tri = function (a, b, c, col) { this.p.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]); for (let i = 0; i < 3; i++) this.c.push(col.r, col.g, col.b); };
  GB.prototype.quad = function (a, b, c, d, col) { this.tri(a, b, c, col); this.tri(a, c, d, col); };
  // a box in a local frame: centre (u, v) across / forward, from y0 up h, w across, d deep, turned by the frame
  GB.prototype.boxF = function (fr, u, v, y0, w, d, h, col, colTop, noBottom) {
    const P = (uu, vv, y) => fr.pt(u + uu, v + vv, y);
    const a = [P(-w / 2, -d / 2, y0), P(w / 2, -d / 2, y0), P(w / 2, d / 2, y0), P(-w / 2, d / 2, y0)];
    const b = [P(-w / 2, -d / 2, y0 + h), P(w / 2, -d / 2, y0 + h), P(w / 2, d / 2, y0 + h), P(-w / 2, d / 2, y0 + h)];
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; this.quad(a[i], a[j], b[j], b[i], col); }
    this.quad(b[0], b[1], b[2], b[3], colTop || col);
    if (!noBottom) this.quad(a[3], a[2], a[1], a[0], col);
  };
  // a vertical prism round a centre (columns, towers, posts), n sides, radius r0 at the foot, r1 at the top
  GB.prototype.cyl = function (x, y0, z, r0, r1, h, n, col, cap) {
    for (let i = 0; i < n; i++) {
      const a0 = i / n * 6.2832, a1 = (i + 1) / n * 6.2832;
      const A = [x + Math.cos(a0) * r0, y0, z + Math.sin(a0) * r0], B = [x + Math.cos(a1) * r0, y0, z + Math.sin(a1) * r0];
      const C = [x + Math.cos(a1) * r1, y0 + h, z + Math.sin(a1) * r1], D = [x + Math.cos(a0) * r1, y0 + h, z + Math.sin(a0) * r1];
      this.quad(A, B, C, D, col);
      if (cap && r1 > 0) this.tri([x, y0 + h, z], D, C, cap);
    }
  };
  GB.prototype.mesh = function (mat) {   // round 29: the geometry kept as this.geo (anchors move its pieces onto the drawn ground per hole)
    if (!this.p.length) return null;
    const g = this.geo = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.computeVertexNormals(); SHARED.add(g); SCN.geos.push(g);
    const m = new THREE.Mesh(g, mat); m.frustumCulled = false; return m;
  };
  // round 19: the same, as tiles of about `tile` metres (cullTiles; the soup gets an index in order), for the opaque structures
  GB.prototype.tiles = function (mat, tile) {
    const m = this.mesh(mat); if (!m || !CULL.on) return m ? [m] : [];
    const g = m.geometry, P = g.attributes.position.array, nv = P.length / 3, box = { minX: 1e9, maxX: -1e9, minZ: 1e9, maxZ: -1e9 };
    for (let i = 0; i < nv; i++) { const x = P[i * 3], z = P[i * 3 + 2]; if (x < box.minX) box.minX = x; if (x > box.maxX) box.maxX = x; if (z < box.minZ) box.minZ = z; if (z > box.maxZ) box.maxZ = z; }
    const ix = new (nv > 65535 ? Uint32Array : Uint16Array)(nv); for (let i = 0; i < nv; i++) ix[i] = i;
    g.setIndex(new THREE.BufferAttribute(ix, 1));
    const ms = cullTiles(g, mat, tile, box); for (const t of ms) { SHARED.add(t.geometry); SCN.geos.push(t.geometry); t.geometry.boundingSphere.radius += 6; }   // kept with the course, like g (round 29: room for the anchors' moves, down to 6 m)
    return ms;
  };
  // round 29: anchors. The structures are built once per course on the survey's height, but the course mesh round the hole (the
  // estate) is drawn 0.8 m under it on a grid of 8 to 27 m, so outside the hole's own ground carts, huts, flagpoles and walls stood
  // 0.5 to 3 m above what is drawn. Each piece built between anchorAt() and the next anchorAt() / anchorEnd() is one anchor: per
  // hole (anchorsApply) it is moved down or up onto the ground actually drawn there, whole (a cart, a house: by its lowest corner)
  // or, for walls and hedges (per), vertex by vertex. Pieces inside the hole's own ground stay on the survey, as before
  const ANCH = { list: null, gbs: null };
  const anchLen = () => ANCH.gbs.map((b) => (b ? b.p.length / 3 : 0));
  function anchorEnd() { const L = ANCH.list; if (L && L.length && !L[L.length - 1].t) L[L.length - 1].t = anchLen(); }
  function anchorAt(e, n, per) { if (!ANCH.list) return; anchorEnd(); ANCH.list.push({ e, n, per: !!per, s: anchLen(), t: null, d: 0 }); }
  // a local frame for a structure: origin (e, n) in the map, rot deg clockwise from north (front = +v), heights from the ground
  function frameAt(e, n, rotDeg, y) {
    const r = (rotDeg || 0) * D2R, c = Math.cos(r), s = Math.sin(r);
    return { y, c, s, pt: (u, v, yy) => [e + u * c + v * s, yy, -(n - u * s + v * c)], map: (u, v) => [e + u * c + v * s, n - u * s + v * c] };
  }
  const col3 = (v, d) => new THREE.Color(hexN(v, d));
  const shadeC = (c, k) => new THREE.Color(c.r * k, c.g * k, c.b * k);
  // the materials: matte vertex colours, lifted in the shade a little like the foliage, fogged as the course
  const matStruct = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  matStruct.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <fog_fragment>', '  gl_FragColor.rgb += diffuseColor.rgb * vec3(0.22, 0.22, 0.2);\n#include <fog_fragment>'); };
  matStruct.customProgramCacheKey = () => 'struct18';
  // round 24: windows and their trims sat 6 to 8 cm off the wall in the same mesh, so far away the depth buffer couldn't tell
  // them apart and distant windows flickered. They're built in their own meshes now, drawn with a depth offset that scales
  // with distance (trims a step in front of the wall, panes a step in front of the trims)
  const WINB = { t: null, p: null };
  const winMat = (f, u) => { const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: f, polygonOffsetUnits: u }); m.onBeforeCompile = matStruct.onBeforeCompile; m.customProgramCacheKey = () => 'struct18'; return m; };
  const matWinT = winMat(-1, -4), matWinP = winMat(-2, -8);
  const matNet = new THREE.MeshBasicMaterial({ color: 0x2b2f2c, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false });
  const matRoad = new THREE.MeshLambertMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6 });
  const matEstate = new THREE.MeshLambertMaterial({ color: 0xffffff, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 6 });
  // round 18: the far land is coloured toward the haze by distance itself (aerial perspective, at most 85%), not by the scene's fog,
  // so the real skyline still shows as a soft ridge line kilometres out
  const matFarLand = new THREE.MeshLambertMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide });
  // round 26: both sides lit as the front (the normals face up, farLandBuild), so a fold seen from below isn't a dark band at the horizon
  matFarLand.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace(/\( ?gl_FrontFacing ?\) \? (\w+)Front : \w+Back/g, '$1Front').replace('#include <fog_fragment>', '  gl_FragColor.rgb += diffuseColor.rgb * vec3(0.12, 0.12, 0.12);\n#include <fog_fragment>'); };
  matFarLand.customProgramCacheKey = () => 'farland26';

  /* ---- buildings ---- */
  function roofOn(B, fr, u, v, w, d, y, roof, roofH, col, eave) {
    const o = eave == null ? 0.45 : eave, W = w / 2 + o, D = d / 2 + o, top = y + roofH, P = (a, b, yy) => fr.pt(u + a, v + b, yy);
    if (roof === 'flat') { B.boxF(fr, u, v, y, w + 0.3, d + 0.3, 0.5, shadeC(col, 0.9), col); return; }
    // eave soffit
    B.quad(P(-W, -D, y), P(W, -D, y), P(W, D, y), P(-W, D, y), shadeC(col, 0.7));
    if (roof === 'gable') {
      const long = w >= d;
      if (long) {
        B.quad(P(-W, D, y), P(W, D, y), P(W, 0, top), P(-W, 0, top), col); B.quad(P(W, -D, y), P(-W, -D, y), P(-W, 0, top), P(W, 0, top), shadeC(col, 0.92));
        B.tri(P(-W, -D, y), P(-W, D, y), P(-W, 0, top), shadeC(col, 0.85)); B.tri(P(W, D, y), P(W, -D, y), P(W, 0, top), shadeC(col, 0.85));
      } else {
        B.quad(P(W, -D, y), P(W, D, y), P(0, D, top), P(0, -D, top), col); B.quad(P(-W, D, y), P(-W, -D, y), P(0, -D, top), P(0, D, top), shadeC(col, 0.92));
        B.tri(P(-W, -D, y), P(W, -D, y), P(0, -D, top), shadeC(col, 0.85)); B.tri(P(W, D, y), P(-W, D, y), P(0, D, top), shadeC(col, 0.85));
      }
      return;
    }
    // hip (and mansard, drawn as a steeper hip): a ridge along the longer side
    const r = Math.max(0, (Math.max(W, D) - Math.min(W, D))), long = W >= D;
    const R1 = long ? P(-r, 0, top) : P(0, -r, top), R2 = long ? P(r, 0, top) : P(0, r, top);
    if (long) {
      B.quad(P(-W, D, y), P(W, D, y), R2, R1, col); B.quad(P(W, -D, y), P(-W, -D, y), R1, R2, shadeC(col, 0.92));
      B.tri(P(-W, -D, y), P(-W, D, y), R1, shadeC(col, 0.86)); B.tri(P(W, D, y), P(W, -D, y), R2, shadeC(col, 0.86));
    } else {
      B.quad(P(W, -D, y), P(W, D, y), R2, R1, col); B.quad(P(-W, D, y), P(-W, -D, y), R1, R2, shadeC(col, 0.92));
      B.tri(P(-W, -D, y), P(W, -D, y), R1, shadeC(col, 0.86)); B.tri(P(W, D, y), P(-W, D, y), R2, shadeC(col, 0.86));
    }
  }
  function windowsOn(B, fr, u, v, w, d, y0, h, floors, cWin, cTrim, shutter, sides, skipMid) {
    const fl = Math.max(1, floors || Math.round(h / 3.4)), fh = h / fl, BT = WINB.t || B, BP = WINB.p || B;   // round 24: own layers
    const faces = [[0, d / 2, 1, 0, w], [0, -d / 2, -1, 0, w]];
    if (sides) faces.push([w / 2, 0, 0, 1, d], [-w / 2, 0, 0, -1, d]);
    for (const [cu, cv, nv, nu, len] of faces) {
      const nWin = Math.max(1, Math.floor(len / 3.2)), step = len / nWin;
      for (let k = 0; k < nWin; k++) {
        const t = -len / 2 + step * (k + 0.5);
        if (skipMid && nv === 1 && Math.abs(t) < skipMid) continue;
        for (let f = 0; f < fl; f++) {
          const yb = y0 + f * fh + fh * 0.3, yt = yb + fh * 0.48, hw = Math.min(0.62, step * 0.25), off = 0.06;
          const Q = (a, yy) => (nu === 0 ? fr.pt(u + cu + t + a, v + cv + nv * off, yy) : fr.pt(u + cu + nu * off, v + cv + t + a, yy));
          if (cTrim) BT.quad(Q(-hw - 0.12, yb - 0.12), Q(hw + 0.12, yb - 0.12), Q(hw + 0.12, yt + 0.12), Q(-hw - 0.12, yt + 0.12), cTrim);
          const Qi = (a, yy) => (nu === 0 ? fr.pt(u + cu + t + a, v + cv + nv * (off + 0.02), yy) : fr.pt(u + cu + nu * (off + 0.02), v + cv + t + a, yy));
          BP.quad(Qi(-hw, yb), Qi(hw, yb), Qi(hw, yt), Qi(-hw, yt), cWin);
          if (shutter) for (const sd of [-1, 1]) BP.quad(Qi(sd * hw + sd * 0.14, yb), Qi(sd * hw + sd * 0.56, yb), Qi(sd * hw + sd * 0.56, yt), Qi(sd * hw + sd * 0.14, yt), shutter);
        }
      }
    }
  }
  function usFlag3(B, x, y, z, ax, az, w, h) {   // a plain US flag as quads: 13 stripes and a blue canton (no stars), ax/az the fly direction
    const red = new THREE.Color(0xb3243a), white = new THREE.Color(0xf4f1ea), blue = new THREE.Color(0x2c3a6e), P = (a, b) => [x + ax * a, y - b, z + az * a];
    for (let i = 0; i < 13; i++) { const b0 = i * h / 13, b1 = (i + 1) * h / 13; B.quad(P(0, b0), P(w, b0), P(w, b1), P(0, b1), i & 1 ? white : red); }
    const cw = w * 0.4, ch = h * 7 / 13; const Pc = (a, b) => [x + ax * a + 0.01, y - b, z + az * a + 0.01];
    B.quad(Pc(0, 0), Pc(cw, 0), Pc(cw, ch), Pc(0, ch), blue);
  }
  function buildingStruct(B, s, ground) {
    const y = ground(s.e, s.n), fr = frameAt(s.e, s.n, s.rot, y), C = s.colours || {};
    const cWall = col3(C.wall, 0xe8e2d4), cRoof = col3(C.roof, 0x5a5a56), cTrim = col3(C.trim, 0xf4f1ea), cWin = col3(C.window, 0x2c3a40);
    const h = s.h || 7, w = s.w || 12, d = s.d || 10, roofH = s.roofH != null ? s.roofH : Math.min(w, d) * 0.28, light = sceneryLight();
    const part = (u, v, ww, dd, hh, roof, rH) => {
      B.boxF(fr, u, v, y - 1.2, ww, dd, hh + 1.2, cWall, cWall, true);
      B.boxF(fr, u, v, y + hh - 0.3, ww + 0.16, dd + 0.16, 0.3, cTrim, cTrim, true);   // the cornice
      roofOn(B, fr, u, v, ww, dd, y + hh, roof || 'hip', rH != null ? rH : Math.min(ww, dd) * 0.28, cRoof);
      if (s.windows !== false && !light) windowsOn(B, fr, u, v, ww, dd, y, hh - 0.3, Math.max(1, Math.round((s.floors || Math.round(h / 3.4)) * hh / h)), cWin, cTrim, s.shutters ? col3(s.shutters) : null, ww * dd < 1400, 0);
    };
    for (const W of s.wings || []) part(W.dx || 0, W.dz || 0, W.w || 8, W.d || 8, W.h || h * 0.8, W.roof || s.roof, W.roofH);
    // gate fix (Beta 1): `bays` {n, w, d, gap, h, roofH}: gabled bays standing out d m from the front, their gable ends to the front,
    // so a big clubhouse reads as a building with form, not a box with a grid of windows (Torrey, the R&A, Royal Melbourne)
    if (s.bays) {
      const BY = s.bays, nb = BY.n || 2, bw = BY.w || 6, bd = BY.d || 2, Dp = Math.max(bw + 1, bd + 2), gap = BY.gap || w / nb;
      for (let k = 0; k < nb; k++) part((k - (nb - 1) / 2) * gap, d / 2 + bd - Dp / 2, bw, Dp, BY.h || h, 'gable', BY.roofH != null ? BY.roofH : Math.max(roofH, bw * 0.45));
    }
    B.boxF(fr, 0, 0, y - 1.2, w, d, h + 1.2, cWall, cWall, true);
    B.boxF(fr, 0, 0, y + h - 0.35, w + 0.2, d + 0.2, 0.35, cTrim, cTrim, true);
    roofOn(B, fr, 0, 0, w, d, y + h, s.roof || 'hip', roofH, cRoof);
    if (s.windows !== false) windowsOn(B, fr, 0, 0, w, d, y, h - 0.35, s.floors, cWin, cTrim, s.shutters ? col3(s.shutters) : null, true, s.porch ? (s.porch.w || 6) / 2 + 0.4 : 1.1);
    // the front door
    { const dw = 0.7, Q = (a, yy) => fr.pt(a, d / 2 + 0.09, yy); B.quad(Q(-dw - 0.18, y), Q(dw + 0.18, y), Q(dw + 0.18, y + 2.9), Q(-dw - 0.18, y + 2.9), cTrim); B.quad(Q(-dw, y), Q(dw, y), Q(dw, y + 2.6), Q(-dw, y + 2.6), new THREE.Color(0x3b2b22)); }
    for (let i = 0; i < (s.chimneys || 0); i++) {
      const u = (i % 2 ? 1 : -1) * w * 0.3, v = i >= 2 ? d * 0.18 : -d * 0.05;
      B.boxF(fr, u, v, y + h, 1.1, 0.9, roofH + 1.4, col3(C.chimney || C.wall, 0x8e4a36), shadeC(col3(C.chimney || C.wall, 0x8e4a36), 0.6));
    }
    const Pc = s.porch;
    if (Pc) {
      const pw = Pc.w || 6, pd = Pc.d || 3, ph = Pc.h || Math.min(h, 4.5), cP = col3(Pc.colour, 0xf4f1ea), v0 = d / 2 + pd / 2, nC = Pc.columns || 4;
      B.boxF(fr, 0, v0, y - 0.2, pw, pd, 0.45, shadeC(cP, 0.9));   // the porch floor and step
      B.boxF(fr, 0, d / 2 + pd + 0.4, y - 0.2, pw * 0.7, 0.8, 0.22, shadeC(cP, 0.85));
      for (let k = 0; k < nC; k++) { const u = -pw / 2 + 0.35 + (pw - 0.7) * (nC === 1 ? 0.5 : k / (nC - 1)), p = fr.pt(u, d / 2 + pd - 0.35, 0); B.cyl(p[0], y + 0.25, p[2], 0.2, 0.17, ph - 0.25, 8, cP); }
      B.boxF(fr, 0, v0, y + ph, pw + 0.3, pd + 0.2, 0.45, cP);   // the entablature
      if (Pc.pediment) { const top = y + ph + 0.45 + Math.min(1.6, pw * 0.22), Q = (a, b, yy) => fr.pt(a, b, yy);
        B.tri(Q(-pw / 2 - 0.15, d / 2 + pd + 0.1, y + ph + 0.45), Q(pw / 2 + 0.15, d / 2 + pd + 0.1, y + ph + 0.45), Q(0, d / 2 + pd + 0.1, top), cP);
        B.quad(Q(pw / 2 + 0.25, d / 2 + pd + 0.15, y + ph + 0.45), Q(pw / 2 + 0.25, d / 2 - 0.2, y + ph + 0.45), Q(0, d / 2 - 0.2, top + 0.05), Q(0, d / 2 + pd + 0.15, top + 0.05), cRoof);
        B.quad(Q(-pw / 2 - 0.25, d / 2 - 0.2, y + ph + 0.45), Q(-pw / 2 - 0.25, d / 2 + pd + 0.15, y + ph + 0.45), Q(0, d / 2 + pd + 0.15, top + 0.05), Q(0, d / 2 - 0.2, top + 0.05), shadeC(cRoof, 0.9)); }
    }
    if (s.flagpole) {
      const p = fr.pt(-(Pc ? (Pc.w || 6) / 2 + 2.2 : w / 2 - 1.5), d / 2 + (Pc ? Pc.d || 3 : 0) + 2.5, 0), ph = 9;
      B.cyl(p[0], y, p[2], 0.07, 0.05, ph, 6, new THREE.Color(0xf4f4f0)); usFlag3(B, p[0], y + ph - 0.1, p[2], fr.c, fr.s, 2.1, 1.25);
    }
  }
  function footprintStruct(B, s, ground) {
    const P = s.p, n = P.length / 2; if (n < 3) return;
    let ce = 0, cn = 0, gy = 1e9; for (let i = 0; i < n; i++) { ce += P[2 * i] / n; cn += P[2 * i + 1] / n; }
    for (let i = 0; i < n; i++) gy = Math.min(gy, ground(P[2 * i], P[2 * i + 1]));
    const C = s.colours || {}, cWall = col3(C.wall, 0xe2dccd), cRoof = col3(C.roof, 0x5f5c55), cTrim = col3(C.trim, 0xf0ede4), h = s.h || 6, y0 = gy - 1, y1 = gy + h;
    // walls, the roof's outline turned to run anticlockwise (map frame)
    let ar = 0; for (let i = 0; i < n; i++) { const j = (i + 1) % n; ar += P[2 * i] * P[2 * j + 1] - P[2 * j] * P[2 * i + 1]; }
    const idx = []; for (let i = 0; i < n; i++) idx.push(ar >= 0 ? i : n - 1 - i);
    const V = (i, y) => [P[2 * idx[i]], y, -P[2 * idx[i] + 1]];
    const winOk = !sceneryLight() && (s.name || h >= 10) && s.windows !== false, cWin = col3(C.window, 0x34414a);
    let nWin = 0;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n; B.quad(V(i, y0), V(j, y0), V(j, y1), V(i, y1), cWall);
      if (winOk && nWin < 60) {
        const a = V(i, 0), b = V(j, 0), L = Math.hypot(b[0] - a[0], b[2] - a[2]); if (L < 4) continue;
        const ux = (b[0] - a[0]) / L, uz = (b[2] - a[2]) / L, nx = uz, nz = -ux, fl = Math.max(1, Math.round(h / 3.4)), k = Math.floor(L / 3.4);
        // outward normal (anticlockwise in the map is clockwise in course space)
        const sgn = 1;
        for (let q = 0; q < k && nWin < 60; q++) for (let f = 0; f < fl; f++) {
          const t = (q + 0.5) * L / k, cx = a[0] + ux * t + nx * 0.07 * sgn, cz = a[2] + uz * t + nz * 0.07 * sgn, yb = gy + f * h / fl + 0.9, yt = yb + h / fl * 0.45, hw = 0.55;
          (WINB.p || B).quad([cx - ux * hw, yb, cz - uz * hw], [cx + ux * hw, yb, cz + uz * hw], [cx + ux * hw, yt, cz + uz * hw], [cx - ux * hw, yt, cz - uz * hw], cWin); nWin++;
        }
      }
    }
    const v2 = []; for (let i = 0; i < n; i++) v2.push(new THREE.Vector2(P[2 * i], P[2 * i + 1]));
    let tri; try { tri = THREE.ShapeUtils.triangulateShape(v2, []); } catch (e) { tri = []; }
    if (s.roof === 'hip' && n <= 24) {
      // a hipped roof: the outline raised to a smaller copy of itself round its centre, then a cap
      let mn = 1e9; for (let i = 0; i < n; i++) { const j = (i + 1) % n; mn = Math.min(mn, Math.hypot(P[2 * i] - ce, P[2 * i + 1] - cn)); }
      const rH = s.roofH != null ? s.roofH : Math.min(4, mn * 0.55), k = s.pitch != null ? clamp(s.pitch, 0.08, 0.85) : clamp(1 - rH * 1.3 / Math.max(1, mn), 0.12, 0.85), top = y1 + rH;   // gate fix: `pitch` (the cap's share of the outline) for a roof that rises to near a ridge, not a flat-topped box
      const T = (i) => [ce + (P[2 * idx[i]] - ce) * k, top, -(cn + (P[2 * idx[i] + 1] - cn) * k)];
      for (let i = 0; i < n; i++) { const j = (i + 1) % n; B.quad(V(i, y1), V(j, y1), T(j), T(i), (i & 1) ? cRoof : shadeC(cRoof, 0.9)); }
      for (const [a, b, c] of tri) B.tri([ce + (P[2 * a] - ce) * k, top, -(cn + (P[2 * a + 1] - cn) * k)], [ce + (P[2 * b] - ce) * k, top, -(cn + (P[2 * b + 1] - cn) * k)], [ce + (P[2 * c] - ce) * k, top, -(cn + (P[2 * c + 1] - cn) * k)], cRoof);
    } else {
      for (const [a, b, c] of tri) B.tri([P[2 * a], y1 + 0.02, -P[2 * a + 1]], [P[2 * b], y1 + 0.02, -P[2 * b + 1]], [P[2 * c], y1 + 0.02, -P[2 * c + 1]], cRoof);
      for (let i = 0; i < n; i++) { const j = (i + 1) % n; B.quad(V(i, y1 - 0.3), V(j, y1 - 0.3), V(j, y1 + 0.35), V(i, y1 + 0.35), cTrim); }   // a parapet band
    }
  }
  /* ---- bridges, walls, nets, stands, towers, huts, houses, towns ---- */
  // a polyline in map metres walked in steps of `step` m: f(e, n, ux, un, len, along)
  function walkLine(P, step, f) {
    for (let i = 0; i + 3 < P.length; i += 2) {
      const e0 = P[i], n0 = P[i + 1], e1 = P[i + 2], n1 = P[i + 3], L = Math.hypot(e1 - e0, n1 - n0); if (L < 0.05) continue;
      const k = Math.max(1, Math.ceil(L / step));
      for (let j = 0; j < k; j++) f(e0 + (e1 - e0) * (j + 0.5) / k, n0 + (n1 - n0) * (j + 0.5) / k, (e1 - e0) / L, (n1 - n0) / L, L / k, i);
    }
  }
  function segBox(B, e, n, ue, un, len, y0, h, t, col, colTop) {   // a box along a segment's direction (map frame)
    const rot = Math.atan2(ue, un) / D2R;   // the segment's heading: its length along the frame's forward (v)
    B.boxF(frameAt(e, n, rot, y0), 0, 0, y0, t, len, h, col, colTop || col);
  }
  function bridgeStruct(B, s, ground, waterY) {
    const P = s.p; if (!P || P.length < 4) return;
    const e0 = P[0], n0 = P[1], e1 = P[P.length - 2], n1 = P[P.length - 1], L = Math.hypot(e1 - e0, n1 - n0); if (L < 1) return;
    const ue = (e1 - e0) / L, un = (n1 - n0) / L, w = s.w || 2.4, st = s.style || 'flat', C = s.colours || {};
    const deck = col3(C.deck, st === 'stone' ? 0xb4aa98 : st === 'arch' || st === 'truss' ? 0xb8352c : 0x8a7458), rail = col3(C.rail, st === 'arch' || st === 'truss' ? 0xc23b30 : st === 'stone' ? 0xa89e8c : 0x7a6650), pier = col3(C.pier, st === 'stone' ? 0x9c9282 : 0x6a5a48);
    const ya = ground(e0, n0) + 0.15, yb = ground(e1, n1) + 0.15, rise = s.rise != null ? s.rise : st === 'truss' ? 0.15 : st === 'arch' ? Math.min(2.2, L * 0.09) : st === 'stone' ? Math.min(2.6, L * 0.12) : 0.3;
    const N = Math.max(6, Math.ceil(L / 1.5)), yAt = (t) => lerp(ya, yb, t) + rise * Math.sin(Math.PI * t);
    const lo = Math.min(waterY != null ? waterY : 1e9, Math.min(ground(lerp(e0, e1, 0.5), lerp(n0, n1, 0.5)), ya, yb) - 0.5);
    const pt = (t, side, y) => [lerp(e0, e1, t) + side * un * w / 2, y, -(lerp(n0, n1, t) - side * ue * w / 2)];
    for (let i = 0; i < N; i++) {
      const t0 = i / N, t1 = (i + 1) / N, y0 = yAt(t0), y1 = yAt(t1);
      B.quad(pt(t0, -1, y0), pt(t1, -1, y1), pt(t1, 1, y1), pt(t0, 1, y0), deck);
      const th = st === 'stone' ? 0.9 : 0.25;
      B.quad(pt(t0, -1, y0 - th), pt(t0, 1, y0 - th), pt(t1, 1, y1 - th), pt(t1, -1, y1 - th), shadeC(deck, 0.7));
      for (const sd of [-1, 1]) {
        B.quad(pt(t0, sd, y0 - th), pt(t1, sd, y1 - th), pt(t1, sd, y1), pt(t0, sd, y0), shadeC(deck, 0.82));
        if (st === 'stone') { B.quad(pt(t0, sd, y0), pt(t1, sd, y1), pt(t1, sd, y1 + 0.75), pt(t0, sd, y0 + 0.75), rail); B.quad(pt(t0, sd * 0.86, y0 + 0.75), pt(t1, sd * 0.86, y1 + 0.75), pt(t1, sd, y1 + 0.75), pt(t0, sd, y0 + 0.75), shadeC(rail, 1.08)); }
        else if (st !== 'truss') { const a = pt(t0, sd, y0 + 1.0), b = pt(t1, sd, y1 + 1.0); B.quad(a, b, [b[0], b[1] + 0.12, b[2]], [a[0], a[1] + 0.12, a[2]], rail); if (st !== 'trestle' || i % 2 === 0) { const q = pt(t0, sd * 0.97, y0); B.cyl(q[0], y0, q[2], 0.07, 0.07, 1.05, 4, rail); } }
      }
    }
    // the stone arch's spandrel walls down to the water, trestle legs, small piers at the ends
    if (st === 'stone') {   // spandrel walls from the arch's curve up to the deck, solid at the ends (the abutments)
      const under = (t) => lo + (yAt(t) - 0.9 - lo) * Math.sqrt(Math.max(0, 1 - (2 * t - 1) * (2 * t - 1))) * 0.88;
      for (const sd of [-1, 1]) for (let i = 0; i < N; i++) { const t0 = i / N, t1 = (i + 1) / N; B.quad(pt(t0, sd, under(t0)), pt(t1, sd, under(t1)), pt(t1, sd, yAt(t1) - 0.9), pt(t0, sd, yAt(t0) - 0.9), shadeC(pier, 0.95)); B.quad(pt(t0, -1, under(t0)), pt(t0, 1, under(t0)), pt(t1, 1, under(t1)), pt(t1, -1, under(t1)), shadeC(pier, 0.55)); }
    }
    if (st === 'truss') {   // round 18: a red steel Warren pony truss each side (Franklin Bridge's bridge on 4 and the little one by 18), two crossed quads a bar
      const H = s.trussH || Math.min(3.2, Math.max(1.1, L * 0.16)), NP = Math.max(3, Math.round(L / Math.max(1.6, H * 1.1)));
      const bar = (a, b, r) => { const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], dl = Math.hypot(dx, dy, dz) || 1;
        let ux = -dz, uz = dx, ul = Math.hypot(ux, uz); if (ul < 1e-3) { ux = 1; uz = 0; ul = 1; } ux *= r / ul; uz *= r / ul;
        const vx = (dy * uz) / dl, vy = (dz * ux - dx * uz) / dl, vz = (-dy * ux) / dl;
        B.quad([a[0] - ux, a[1], a[2] - uz], [b[0] - ux, b[1], b[2] - uz], [b[0] + ux, b[1], b[2] + uz], [a[0] + ux, a[1], a[2] + uz], rail);
        B.quad([a[0] - vx, a[1] - vy, a[2] - vz], [b[0] - vx, b[1] - vy, b[2] - vz], [b[0] + vx, b[1] + vy, b[2] + vz], [a[0] + vx, a[1] + vy, a[2] + vz], shadeC(rail, 0.85)); };
      const r = Math.min(0.16, 0.05 + L * 0.003);
      for (const sd of [-1, 1]) for (let i = 0; i < NP; i++) {
        const t0 = i / NP, t1 = (i + 1) / NP, tm = (t0 + t1) / 2, y0 = yAt(t0), y1 = yAt(t1), ym = yAt(tm);
        const b0 = pt(t0, sd, y0), b1 = pt(t1, sd, y1), top0 = pt(t0, sd, y0 + H), top1 = pt(t1, sd, y1 + H);
        bar(b0, b1, r); if (i > 0) bar(top0, top1, r); bar(pt(tm, sd, ym), pt(tm, sd, ym + H), r * 0.7);
        if (i === 0) bar(b0, top1, r * 1.1); else if (i === NP - 1) bar(top0, b1, r * 1.1); else bar(i % 2 ? b0 : top0, i % 2 ? top1 : b1, r * 0.8);
      }
    }
    if (st === 'trestle') for (let i = 1; i < N; i += 2) { const t = i / N; for (const sd of [-1, 1]) { const q = pt(t, sd * 0.8, 0); B.cyl(q[0], lo - 1, q[2], 0.16, 0.14, yAt(t) - lo + 0.8, 5, pier); } }
    for (const t of [0, 1]) for (const sd of [-1, 1]) { const q = pt(t, sd * 1.05, 0); B.cyl(q[0], yAt(t) - 1.2, q[2], 0.22, 0.2, st === 'truss' ? 1.25 : 2.4, 4, st === 'arch' ? rail : pier, rail); }
  }
  // round 29: a wall on a coast drawn from the survey's heights (Pebble's seawall on 18) moved onto the land's edge. The map's line
  // runs 10 to 30 m out in what the survey (and so the game) has as sea and doubles back on itself, so the wall stood zig-zagging
  // in the ocean. Every 3 m of it goes to the nearest point within 40 m where the ground is `lvl` or more (dropped where there is
  // none), then the doubling back is taken out: points closer than 2.5 m, sharp reversals and little loops. Returns the runs
  function coastSnap(P, ground, lvl) {
    let wet = false; for (let i = 0; i + 1 < P.length; i += 2) if (ground(P[i], P[i + 1]) < lvl) wet = true;
    if (!wet) return [P];   // all on land: as it was
    const pts = [];
    walkLine(P, 3, (e, n) => {
      if (ground(e, n) >= lvl) { pts.push([e, n]); return; }
      let best = null, bd = 1e9;
      const shore = (x, y) => { let k = 0; for (let q = 0; q < 8; q++) if (ground(x + Math.cos(q * 0.785) * 5, y + Math.sin(q * 0.785) * 5) >= lvl) k++; return k >= 3; };   // the mainland's edge, not a rock
      for (let r = 1.5; r <= 40 && !best; r += 1.5) for (let k = 0, m = Math.ceil(r * 4.2); k < m; k++) { const a = k / m * 6.2832, x = e + Math.cos(a) * r, y = n + Math.sin(a) * r; if (ground(x, y) >= lvl && shore(x, y)) { const d = r; if (d < bd) { bd = d; best = [x, y]; } } }
      if (best) pts.push(best);
    });
    let Q = pts;
    for (let pass = 0; pass < 6; pass++) {
      const R = [];
      for (const p of Q) if (!R.length || Math.hypot(p[0] - R[R.length - 1][0], p[1] - R[R.length - 1][1]) >= 2.5) R.push(p);
      for (let i = 0; i < R.length; i++) for (let j = Math.min(R.length - 1, i + 40); j >= i + 3; j--) if (Math.hypot(R[i][0] - R[j][0], R[i][1] - R[j][1]) < 3) { R.splice(i + 1, j - i - 1); break; }   // loops
      const T = []; for (let i = 0; i < R.length; i++) {
        if (i > 0 && i < R.length - 1) { const a = R[i - 1], b = R[i], c = R[i + 1], ux = b[0] - a[0], uy = b[1] - a[1], vx = c[0] - b[0], vy = c[1] - b[1]; if ((ux * vx + uy * vy) / (Math.hypot(ux, uy) * Math.hypot(vx, vy) || 1) < -0.2) continue; }   // a spike
        T.push(R[i]);
      }
      const same = T.length === Q.length; Q = T; if (same) break;
    }
    // in runs: broken where a step is long or its middle is in the sea (a cove's mouth the line used to cut across)
    const runs = []; let cur = [];
    for (let i = 0; i < Q.length; i++) {
      if (i > 0) { const a = Q[i - 1], b = Q[i]; if (Math.hypot(b[0] - a[0], b[1] - a[1]) > 10 || ground((a[0] + b[0]) / 2, (a[1] + b[1]) / 2) < lvl - 1.4) { runs.push(cur); cur = []; } }
      cur.push(Q[i][0], Q[i][1]);
    }
    runs.push(cur);
    const len = (r) => { let L = 0; for (let i = 2; i < r.length; i += 2) L += Math.hypot(r[i] - r[i - 2], r[i + 1] - r[i - 1]); return L; };
    return runs.filter((r) => r.length >= 4 && len(r) >= 8);   // no stubs
  }
  function wallStruct(B, s, ground) {
    const P = s.p; if (!P || P.length < 4) return;
    const st = s.style || 'stone', h = s.h || (st === 'hedge' ? 1.4 : st === 'fence' || st === 'rail' ? 1.2 : 1), t = s.t || (st === 'hedge' ? 1.2 : st === 'stone' ? 0.5 : 0.25);
    const col = col3(s.colour, st === 'hedge' ? 0x3f6c34 : st === 'stone' ? 0xa49a88 : st === 'bulkhead' ? 0x6b5640 : 0x8a7a66);
    if (st === 'fence' || st === 'rail') {
      // posts (three-sided) and the rails as thin flat bands (the material is double-sided), about 12 triangles every 3 m
      walkLine(P, 3, (e, n, ue, un, len) => { const y = ground(e, n), a = [e - ue * len / 2, n - un * len / 2], b = [e + ue * len / 2, n + un * len / 2], ya = ground(a[0], a[1]), yb = ground(b[0], b[1]);
        B.cyl(a[0], ya - 0.3, -a[1], 0.07, 0.06, h + 0.3, 3, col);
        for (const f of st === 'rail' ? [0.45, 0.9] : [0.35, 0.7, 1.05]) B.quad([a[0], ya + f * h - 0.05, -a[1]], [b[0], yb + f * h - 0.05, -b[1]], [b[0], yb + f * h + 0.05, -b[1]], [a[0], ya + f * h + 0.05, -a[1]], col); void y; });
      return;
    }
    const bulk = st === 'bulkhead' || st === 'timber';
    walkLine(P, 4, (e, n, ue, un, len) => {
      const y = ground(e, n), y0 = bulk ? y - 1.6 : y - 0.4;
      let H = (bulk ? Math.max(h, 0.5) + 1.6 : h + 0.4) + (st === 'hedge' ? (hash2(e, n) - 0.5) * 0.25 : 0);
      if (s.top != null) { if (y > s.top - 0.3) return; H = Math.min(H, s.top - y0); }
      segBox(B, e, n, ue, un, len + (st === 'hedge' ? 0.4 : 0.05), y0, H, t, st === 'hedge' ? shadeC(col, 0.92 + hash2(n, e) * 0.16) : col, st === 'stone' ? shadeC(col, 1.08) : null);
    });
  }
  function netStruct(B, NB, s, ground) {
    const P = s.p; if (!P || P.length < 4) return;
    const h = s.h || 20, every = s.every || 15, C = s.colours || {}, pole = col3(C.pole, 0x6d6f6c), net = col3(C.net, 0x2b2f2c);
    let prev = null;
    const put = (e, n) => { const y = ground(e, n), p = [e, y, -n]; B.cyl(e, y - 0.5, -n, 0.2, 0.14, h + 0.5, 6, pole);
      if (prev) { NB.quad([prev[0], prev[1] + 0.4, prev[2]], [p[0], p[1] + 0.4, p[2]], [p[0], p[1] + h - 0.2, p[2]], [prev[0], prev[1] + h - 0.2, prev[2]], net);
        // the top cable
        const L = Math.hypot(p[0] - prev[0], p[2] - prev[2]), ue = (p[0] - prev[0]) / L, un = -(p[2] - prev[2]) / L; segBox(B, (e + prev[0]) / 2, (n - prev[2]) / 2, ue, un, L, (y + prev[1]) / 2 + h - 0.12, 0.08, 0.06, pole); }
      prev = p; };
    for (let i = 0; i + 1 < P.length; i += 2) {
      if (i === 0) { put(P[0], P[1]); continue; }
      const e0 = P[i - 2], n0 = P[i - 1], e1 = P[i], n1 = P[i + 1], L = Math.hypot(e1 - e0, n1 - n0), k = Math.max(1, Math.round(L / every));
      for (let j = 1; j <= k; j++) put(lerp(e0, e1, j / k), lerp(n0, n1, j / k));
    }
  }
  function standStruct(B, s, ground) {
    const y = ground(s.e, s.n), fr = frameAt(s.e, s.n, s.rot, y), C = s.colours || {}, w = s.w || 30, d = s.d || 10, h = s.h || 6;
    const seat = col3(C.seat, 0x2f5641), frame = col3(C.frame, 0xd9d6cc), roof = col3(C.roof, 0xf2efe6), rows = Math.max(3, Math.round(d / 1.2));
    for (let r = 0; r < rows; r++) { const v = d / 2 - (r + 0.5) * d / rows, yy = y + (r + 1) * h / rows; B.boxF(fr, 0, v, yy - 0.3, w, d / rows, 0.3, r & 1 ? seat : shadeC(seat, 1.12)); B.boxF(fr, 0, v + d / rows / 2, y, w, 0.08, (r + 1) * h / rows - 0.3, shadeC(frame, 0.8)); }
    for (const u of [-w / 2, w / 2]) B.boxF(fr, u, 0, y, 0.25, d, h + 0.2, frame);
    if (s.roof) { for (const u of [-w / 2 + 0.3, w / 2 - 0.3]) B.boxF(fr, u, -d / 2 + 0.3, y + h, 0.3, 0.3, 3.2, frame); B.boxF(fr, 0, 0, y + h + 3.2, w + 0.6, d + 1, 0.35, roof); }
    if (s.board) { B.boxF(fr, 0, -d / 2 - 0.4, y, w * 0.9, 0.6, h + 3.5, col3(s.board, 0x1f3a2a)); }
  }
  function towerStruct(B, s, ground) {
    const y = ground(s.e, s.n), h = s.h || 20, r = s.r || 1, col = col3(s.colour, 0x9a9ea2), st = s.style || 'mast', x = s.e, z = -s.n;
    if (st === 'lighthouse') { B.cyl(x, y - 0.5, z, r, r * 0.75, h * 0.85, 10, col); B.cyl(x, y + h * 0.85, z, r * 0.8, r * 0.8, h * 0.1, 8, new THREE.Color(0xf0e6c0)); B.cyl(x, y + h * 0.95, z, r * 0.9, 0, h * 0.08, 8, new THREE.Color(0xb3322b)); }
    else if (st === 'spire') { const fr = frameAt(s.e, s.n, s.rot || 0, y); B.boxF(fr, 0, 0, y - 0.5, r * 2, r * 2, h * 0.62, col); B.cyl(x, y + h * 0.62, z, r * 1.25, 0, h * 0.38, 4, shadeC(col, 0.85)); }
    else if (st === 'chimney') B.cyl(x, y - 0.5, z, r, r * 0.8, h, 8, col, shadeC(col, 0.4));
    else if (st === 'water') { for (let k = 0; k < 4; k++) { const a = k * 1.571 + 0.785; B.cyl(x + Math.cos(a) * r, y, z + Math.sin(a) * r, 0.25, 0.2, h * 0.7, 4, shadeC(col, 0.8)); } B.cyl(x, y + h * 0.7, z, r * 1.4, r * 1.4, h * 0.3, 12, col, col); }
    else { B.cyl(x, y - 0.5, z, Math.min(r, 0.9), Math.min(r, 0.9) * 0.35, h, 6, col); for (const f of [0.82, 0.92]) B.cyl(x, y + h * f, z, 0.9, 0.9, 0.5, 6, shadeC(col, 0.85)); }
  }
  function shelterStruct(B, s, ground) {
    const y = ground(s.e, s.n), fr = frameAt(s.e, s.n, s.rot, y), C = s.colours || {}, w = s.w || 4, d = s.d || 3, h = s.h || 2.8, st = s.style || 'hut';
    const wall = col3(C.wall, st === 'tent' ? 0xf4f2ec : 0xd8cdb4), roof = col3(C.roof, st === 'tent' ? 0xf4f2ec : 0x5d4b3a);
    if (st === 'pergola') {
      for (const u of [-w / 2, -w / 6, w / 6, w / 2]) for (const v of [-d / 2, d / 2]) { const p = fr.pt(u, v, 0); B.cyl(p[0], y, p[2], 0.2, 0.18, h, 8, wall); }
      for (let k = 0; k <= 8; k++) B.boxF(fr, -w / 2 + w * k / 8, 0, y + h, 0.14, d + 0.6, 0.22, roof);
      for (const v of [-d / 2, d / 2]) B.boxF(fr, 0, v, y + h - 0.25, w + 0.6, 0.25, 0.25, wall);
      return;
    }
    B.boxF(fr, 0, 0, y - 0.5, w, d, h + 0.5, wall);
    if (st === 'tent') { const P = (a, b, yy) => fr.pt(a, b, yy), top = y + h + Math.min(w, d) * 0.45; B.tri(P(-w / 2, -d / 2, y + h), P(w / 2, -d / 2, y + h), P(0, 0, top), roof); B.tri(P(w / 2, -d / 2, y + h), P(w / 2, d / 2, y + h), P(0, 0, top), shadeC(roof, 0.92)); B.tri(P(w / 2, d / 2, y + h), P(-w / 2, d / 2, y + h), P(0, 0, top), roof); B.tri(P(-w / 2, d / 2, y + h), P(-w / 2, -d / 2, y + h), P(0, 0, top), shadeC(roof, 0.92)); }
    else roofOn(B, fr, 0, 0, w, d, y + h, s.roof === 'flat' ? 'flat' : s.roof === 'gable' ? 'gable' : 'hip', Math.min(w, d) * 0.3, roof, 0.35);
    const Q = (a, yy) => fr.pt(a, d / 2 + 0.05, yy); if (st !== 'tent') B.quad(Q(-0.5, y), Q(0.5, y), Q(0.5, y + 2), Q(-0.5, y + 2), new THREE.Color(0x3b2f26));
  }
  function houseAt(B, e, n, rot, w, d, h, roof, cw, cr, ground, trees, rnd, leaves) {
    anchorAt(e, n);   // round 29
    const y = ground(e, n), fr = frameAt(e, n, rot, y);
    B.boxF(fr, 0, 0, y - 0.8, w, d, h + 0.8, cw, cw, true);
    roofOn(B, fr, 0, 0, w, d, y + h, roof || 'hip', Math.min(w, d) * 0.3, cr, 0.4);
    if (!sceneryLight()) { const Q = (a, yy) => fr.pt(a, d / 2 + 0.05, yy), win = new THREE.Color(0x36434a); for (const a of [-w * 0.3, w * 0.3]) B.quad(Q(a - 0.6, y + 1.1), Q(a + 0.6, y + 1.1), Q(a + 0.6, y + 2.2), Q(a - 0.6, y + 2.2), win); B.quad(Q(-0.5, y), Q(0.5, y), Q(0.5, y + 2.1), Q(-0.5, y + 2.1), new THREE.Color(0x4a3a2e)); }
    for (let k = 0; k < (trees || 0); k++) { const a = rnd() * 6.283, r = Math.max(w, d) * 0.6 + 3 + rnd() * 4, te = e + Math.cos(a) * r, tn = n + Math.sin(a) * r, ty = ground(te, tn), cr2 = 2 + rnd() * 2.5, c = new THREE.Color(leaves[(rnd() * leaves.length) | 0]);
      B.cyl(te, ty, -tn, 0.22, 0.18, 2.5 + cr2 * 0.6, 3, new THREE.Color(0x5b4a3a)); octAt(B, te, ty + 2.5 + cr2 * 1.2, -tn, cr2, c); }
  }
  // a faceted ball (an octahedron split once), for yard trees and far tree tops
  const ICO = (() => { const g = new THREE.IcosahedronGeometry(1, 0), p = g.attributes.position.array; return Array.from(p); })();
  function octAt(B, x, y, z, r, c) { const V = [[r, 0, 0], [0, 0, r], [-r, 0, 0], [0, 0, -r]]; for (let i = 0; i < 4; i++) { const a = V[i], b = V[(i + 1) % 4]; B.tri([x + a[0], y, z + a[2]], [x + b[0], y, z + b[2]], [x, y + r * 0.9, z], c); B.tri([x + b[0], y, z + b[2]], [x + a[0], y, z + a[2]], [x, y - r * 0.8, z], shadeC(c, 0.72)); } }
  function icoAt(B, x, y, z, r, c) { for (let i = 0; i < ICO.length; i += 9) { const k = 0.82 + 0.3 * ((ICO[i + 1] + ICO[i + 4] + ICO[i + 7]) / 3 + 1) / 2; const cc = shadeC(c, k); B.tri([x + ICO[i] * r, y + ICO[i + 1] * r * 0.9, z + ICO[i + 2] * r], [x + ICO[i + 3] * r, y + ICO[i + 4] * r * 0.9, z + ICO[i + 5] * r], [x + ICO[i + 6] * r, y + ICO[i + 7] * r * 0.9, z + ICO[i + 8] * r], cc); } }
  function housesStruct(B, s, ground, th, rnd) {
    const P = s.p; if (!P || P.length < 4) return;
    const C = s.colours || {}, walls = (C.walls || ['#e8e2d4']).map((v) => col3(v)), roofs = (C.roofs || ['#6a5f55']).map((v) => col3(v)), H = s.h || [5, 7], SZ = s.size || [9, 14], N = s.n || 10;
    const one = (e, n, rot) => { const w = lerp(SZ[0], SZ[1], rnd()), d = w * lerp(0.65, 0.9, rnd()); houseAt(B, e, n, rot, w, d, lerp(H[0], H[1], rnd()), s.roof, walls[(rnd() * walls.length) | 0], roofs[(rnd() * roofs.length) | 0], ground, Math.min(1, Math.round((s.trees || 0) / Math.max(1, N) + rnd() * 0.4)), rnd, th.leaves); };
    if (s.area) {
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (let i = 0; i < P.length; i += 2) { x0 = Math.min(x0, P[i]); x1 = Math.max(x1, P[i]); y0 = Math.min(y0, P[i + 1]); y1 = Math.max(y1, P[i + 1]); }
      const poly = E.mapPoly(P, 1);
      for (let k = 0, tries = 0; k < N && tries < N * 20; tries++) { const e = lerp(x0, x1, rnd()), n = lerp(y0, y1, rnd()); if (E.sdPoly(poly, e, n, 0) > -3) continue; one(e, n, rnd() * 360); k++; }
    } else {
      let L = 0; for (let i = 0; i + 3 < P.length; i += 2) L += Math.hypot(P[i + 2] - P[i], P[i + 3] - P[i + 1]);
      const gap = L / Math.max(1, N); let acc = gap / 2;
      for (let i = 0; i + 3 < P.length; i += 2) {
        const e0 = P[i], n0 = P[i + 1], e1 = P[i + 2], n1 = P[i + 3], l = Math.hypot(e1 - e0, n1 - n0); if (l < 0.1) continue;
        while (acc < l) { const t = acc / l, rot = Math.atan2(e1 - e0, n1 - n0) / D2R + 90 + (s.side === 'left' ? 180 : 0); one(lerp(e0, e1, t) + (rnd() - 0.5) * 3, lerp(n0, n1, t) + (rnd() - 0.5) * 3, rot); acc += gap * lerp(0.8, 1.2, rnd()); }
        acc -= l;
      }
    }
  }
  function townStruct(B, s, ground, rnd) {
    const P = s.p; if (!P || P.length < 4) return;
    const C = s.colours || {}, walls = [].concat(C.walls || C.wall || ['#c9b08a']).map((v) => col3(v)), roofs = [].concat(C.roofs || C.roof || ['#4b4e55']).map((v) => col3(v)), H = s.h || [8, 13], dp = s.depth || 10;
    for (let i = 0; i + 3 < P.length; i += 2) {
      const e0 = P[i], n0 = P[i + 1], e1 = P[i + 2], n1 = P[i + 3], l = Math.hypot(e1 - e0, n1 - n0); if (l < 2) continue;
      const rot = Math.atan2(e1 - e0, n1 - n0) / D2R + 90; let t = 0;
      while (t < l) { const seg = Math.min(l - t, lerp(7, 13, rnd())), c = (t + seg / 2) / l, e = lerp(e0, e1, c), n = lerp(n0, n1, c); anchorAt(e, n); const y = ground(e, n), h = lerp(H[0], H[1], rnd()), fr = frameAt(e, n, rot, y), cw = walls[(rnd() * walls.length) | 0], cr = roofs[(rnd() * roofs.length) | 0];
        B.boxF(fr, 0, 0, y - 1, seg + 0.05, dp, h + 1, cw, cw, true); roofOn(B, fr, 0, 0, seg, dp, y + h, 'gable', dp * 0.32, cr, 0.25);
        if (!sceneryLight()) windowsOn(B, fr, 0, 0, seg, dp, y, h, Math.max(2, Math.round(h / 3.2)), new THREE.Color(0x36434a), null, null, false, 0);
        if (rnd() < 0.5) B.boxF(fr, seg * 0.35, 0, y + h, 0.8, 1.4, dp * 0.32 + 1.3, shadeC(cw, 0.85));
        t += seg; }
    }
  }
  function plazaStruct(B, s, ground) {
    const P = s.p; if (!P || P.length < 6) return;
    const n = P.length / 2; let ce = 0, cn = 0, gy = 1e9; for (let i = 0; i < n; i++) { ce += P[2 * i] / n; cn += P[2 * i + 1] / n; gy = Math.min(gy, ground(P[2 * i], P[2 * i + 1])); }
    const top = gy + 0.18, cP = col3(s.colour, 0xcfc8ba), cE = col3(s.edge, 0xa14c35);
    for (let i = 0; i < n; i++) { const j = (i + 1) % n, A = [P[2 * i], top, -P[2 * i + 1]], Bv = [P[2 * j], top, -P[2 * j + 1]];
      B.quad([A[0], gy - 0.3, A[2]], [Bv[0], gy - 0.3, Bv[2]], Bv, A, cE);
      const k = 0.88, Ai = [ce + (A[0] - ce) * k, top + 0.005, -(cn + (-A[2] - cn) * k)], Bi = [ce + (Bv[0] - ce) * k, top + 0.005, -(cn + (-Bv[2] - cn) * k)];
      B.quad(A, Bv, Bi, Ai, cE); B.tri(Ai, Bi, [ce, top + 0.005, -cn], (i & 1) ? cP : shadeC(cP, 0.95)); }
    if (s.pedestal) { const pd = s.pedestal, pc = col3(pd.colour, 0xa14c35); B.cyl(ce, top, -cn, (pd.r || 0.7) * 1.3, (pd.r || 0.7) * 1.3, 0.25, 8, shadeC(pc, 0.9)); B.cyl(ce, top + 0.25, -cn, pd.r || 0.7, (pd.r || 0.7) * 0.85, pd.h || 1.2, 8, pc, col3('#d8d0c0')); }
  }
  function cartAt(B, e, n, heading, ground, k) {
    const y = ground(e, n), fr = frameAt(e, n, heading, y), white = new THREE.Color(0xf2f0ea), dark = new THREE.Color(0x2a2c2b), seat = new THREE.Color(k ? 0x2f5641 : 0x3a3f44);
    B.boxF(fr, 0, 0, y + 0.3, 1.2, 2.35, 0.55, white);           // the body
    B.boxF(fr, 0, 0.75, y + 0.85, 1.15, 0.7, 0.25, white);       // the front cowl
    B.boxF(fr, 0, -0.25, y + 0.85, 1.1, 0.55, 0.22, seat); B.boxF(fr, 0, -0.55, y + 1.05, 1.1, 0.12, 0.6, seat);
    B.boxF(fr, 0, -0.95, y + 0.85, 1.0, 0.5, 0.75, new THREE.Color(0x3a3a38));   // the bag well
    for (const [u, v] of [[-0.52, 0.55], [0.52, 0.55], [-0.52, -0.62], [0.52, -0.62]]) B.boxF(fr, u, v, y + 1.1, 0.06, 0.06, 0.95, dark);
    B.boxF(fr, 0, 0, y + 2.02, 1.3, 1.6, 0.08, white);           // the roof
    for (const [u, v] of [[-0.62, 0.72], [0.62, 0.72], [-0.62, -0.72], [0.62, -0.72]]) B.boxF(fr, u, v, y, 0.16, 0.44, 0.44, dark);
  }
  function roadRibbon(RB, s, ground, inSurvey) {
    const P = s.p; if (!P || P.length < 4) return;
    const w = s.w || 7, col = col3(s.colour, 0x5a5c5e), line = s.line ? col3(s.line) : null;
    walkLine(P, 6, (e, n, ue, un, len) => {
      if (inSurvey(e, n, 2)) return;   // inside the survey the road is painted into the ground picture
      const a0 = [e - ue * len / 2, n - un * len / 2], a1 = [e + ue * len / 2, n + un * len / 2], nx = un, nz = -ue;
      const y0 = ground(a0[0], a0[1]) + 0.12, y1 = ground(a1[0], a1[1]) + 0.12;
      RB.quad([a0[0] - nx * w / 2, y0, -(a0[1] - nz * w / 2)], [a1[0] - nx * w / 2, y1, -(a1[1] - nz * w / 2)], [a1[0] + nx * w / 2, y1, -(a1[1] + nz * w / 2)], [a0[0] + nx * w / 2, y0, -(a0[1] + nz * w / 2)], col);
      if (line) RB.quad([a0[0] - nx * 0.1, y0 + 0.01, -(a0[1] - nz * 0.1)], [a1[0] - nx * 0.1, y1 + 0.01, -(a1[1] - nz * 0.1)], [a1[0] + nx * 0.1, y1 + 0.01, -(a1[1] + nz * 0.1)], [a0[0] + nx * 0.1, y0 + 0.01, -(a0[1] + nz * 0.1)], line);
    });
  }
