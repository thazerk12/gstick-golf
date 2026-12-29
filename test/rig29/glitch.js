// Round 29 visual QA: rendering glitches on every course (test file only; changes nothing in the game).
//   node test/rig29/glitch.js [--courses k1,k2] [--out DIR] [--shard i/n] [--W 390 --H 844 --dpr 3]
// Per course, hole 1 and a mid-round hole; per view (address, mid-flight, landing, approach ~130 m, green):
//   flicker    the frame drawn again after three tiny camera moves (0.05 mm, under a tenth of a pixel even up close): pixels that
//              change colour are surfaces fighting for depth (z-fighting / shimmer), not edges
//   gaps       sky and clouds hidden, clear colour pure magenta: magenta below the horizon is a hole in the ground
//   pin/ball   crops of the ball and the flag at 4x, for the eye
// Per hole (scene data, not pictures):
//   floating / sunk: every instanced object (trees, shrubs, patrons, rope posts, stakes, geese ...) and every connected piece of the
//              merged structure meshes (buildings, carts, walls, stands, flagpoles ...) against the DRAWN ground under it (the hole's
//              terrain grid where it is drawn, else the course mesh, which sits 0.8 m under the survey on an 8 m+ grid)
//   ground holes: points inside the hole's box where neither the hole's terrain nor the course mesh is drawn
//   textures:  materials whose map has no image or a zero-size image
'use strict';
const path = require('path'), fs = require('fs');
const K = require('../kit/lib.js');
const a = process.argv.slice(2), xi = (k, d) => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : d; };
const OUT = path.resolve(xi('--out', '/mnt/project-files/gstick-golf/round-29/graphics/rig'));
const W = +xi('--W', 390), H = +xi('--H', 844), DPR = +xi('--dpr', 3);
const SHARD = xi('--shard', '0/1').split('/').map(Number);
const ONLY = xi('--courses', null);
const VIEWS = (xi('--views', 'address,flight,landing,approach,green')).split(',');
const FLY = a.includes('--fly');   // the course flyover (hole 1's opening) instead: a view every 1.5 s
fs.mkdirSync(path.join(OUT, 'img'), { recursive: true });
const SCR = '/tmp/r29/frames'; fs.mkdirSync(SCR, { recursive: true });

const PAGE = () => {
  const T = window.__tempo, G = T.G, cam = T.camera, R = T.renderer, gl = R.getContext();
  const V = window.__g = {};
  if (T.mark) { if (T.mark.matWinT && !T.mark.matWinT.name) T.mark.matWinT.name = 'matWinT'; if (T.mark.matWinP && !T.mark.matWinP.name) T.mark.matWinP.name = 'matWinP'; }
  const sim = window.__sim; sim.base = performance.now(); sim.on = true; let k = 0;
  V.tick = (n, draw) => { for (let i = 0; i < n; i++) { k++; sim.t = sim.base + k * 1000 / 60; T.tick(1 / 60, !!draw && i === n - 1); } };
  const root = () => { let s = T.world.group; while (s.parent) s = s.parent; return s; };
  V.root = root;
  const matName = (o) => { const m = Array.isArray(o.material) ? o.material[0] : o.material; return (m && m.name) || o.name || (o.isInstancedMesh ? 'inst?' : '?'); };
  V.toMap = (x, z) => { const F = G.hole.real.frame; return [F.oE - x * F.fN + z * F.fE, F.oN + x * F.fE + z * F.fN]; };
  // ---- the drawn ground ----
  V.ground = () => {
    const h = G.hole, b = h.bounds, Wd = b.maxX - b.minX, D = b.maxZ - b.minZ, cell = Math.max(1.5, Math.sqrt(Wd * D / 72000));
    const nx = Math.ceil(Wd / cell), nz = Math.ceil(D / cell), S = T.scn(), Es = S && S.ready && S.estate;
    const cellOn = (i, j) => i >= 0 && j >= 0 && i < nx && j < nz && h.footQ(b.minX + (i + 0.5) * cell, b.minZ + (j + 0.5) * cell) >= 1.25;
    const skirt = (i, j) => i <= 0 || j <= 0 || i >= nx - 1 || j >= nz - 1;
    // the course mesh: cells removed under the hole (all four corners inside the box less 6 m)
    const q = { x: 0, z: 0 }, insideB = (e, n) => { T.map2hole(h, e, n, q); return q.x > b.minX + 6 && q.x < b.maxX - 6 && q.z > b.minZ + 6 && q.z < b.maxZ - 6; };
    const estOn = (i, j) => { if (!Es) return false; if (i < 0 || j < 0 || i >= Es.n || j >= Es.n) return false; const c = Es.cell, e0 = i * c, n0 = j * c, e1 = Math.min(Es.size, e0 + c), n1 = Math.min(Es.size, n0 + c); return !(insideB(e0, n0) && insideB(e1, n0) && insideB(e0, n1) && insideB(e1, n1)); };
    const estAt = (e, n) => {
      if (!Es) return null; const c = Es.cell, fi = e / c, fj = n / c, i = Math.floor(fi), j = Math.floor(fj);
      if (i < 0 || j < 0 || i >= Es.n || j >= Es.n) return null;
      const node = (ii, jj) => S.ground(Math.min(ii * c, Es.size), Math.min(jj * c, Es.size)) - 0.8;
      const tx = fi - i, tz = fj - j, A = node(i, j), B = node(i + 1, j), C = node(i, j + 1), Dd = node(i + 1, j + 1);
      return { y: tx + tz <= 1 ? A + (B - A) * tx + (C - A) * tz : Dd + (C - Dd) * (1 - tx) + (B - Dd) * (1 - tz), on: estOn(i, j) };
    };
    const at = (x, z) => {   // { y, src: 'hole' | 'green' | 'course' | null }
      if (h.footQ(x, z) <= 1.45) return { y: T.hFast(x, z), src: 'green' };
      const fx = (x - b.minX) / cell, fz = (z - b.minZ) / cell, i = Math.floor(fx), j = Math.floor(fz);
      if (cellOn(i, j) && !skirt(i, j)) return { y: T.hFast(x, z), src: 'hole' };
      if (h.real && Es) { const m = V.toMap(x, z), r = estAt(m[0], m[1]); if (r && r.on) return { y: r.y, src: 'course' }; if (r) return { y: r.y, src: null }; }
      return { y: T.hFast(x, z), src: cellOn(i, j) ? 'hole' : null };
    };
    return { at, cell, nx, nz, cellOn, skirt, estAt };
  };
  // holes in the ground: a 3 m grid inside the box (not on the skirt): neither surface drawn
  V.groundHoles = () => {
    const h = G.hole, b = h.bounds, Gd = V.ground(), out = [];
    if (!h.real) return { n: 0, ex: [] };
    let n = 0, tot = 0;
    for (let x = b.minX + 8; x < b.maxX - 8; x += 3) for (let z = b.minZ + 8; z < b.maxZ - 8; z += 3) {
      tot++; const r = Gd.at(x, z); if (r.src) continue; n++; if (out.length < 6) out.push([Math.round(x), Math.round(z), V.toMap(x, z).map(Math.round)]);
    }
    return { n, tot, ex: out };
  };
  // ---- floating / sunk ----
  const M4 = new THREE.Matrix4(), P = new THREE.Vector3(), Sc = new THREE.Vector3(), Q = new THREE.Quaternion(), vv = new THREE.Vector3();
  V.floaters = () => {
    const Gd = V.ground(), h = G.hole, out = [], skip = /^(matTerrain|matGreen|matEstate|matFarLand|matFar|matPeak|matBack|skyMat|matCloud|matWater|matTrace|matBeam|matRing|matBall|matShadow|matLie|matGrid|matCupWall|matCupBottom|matCupMask|matMark|matScuff|matDivot|matDivotV|matCrater|matClub|matRoad|matFlag|matFerrule|matPole|matWinT|matWinP)$/;
    const B = h.bounds, near = (x, z, pad) => x > B.minX - pad && x < B.maxX + pad && z > B.minZ - pad && z < B.maxZ + pad;
    const cullSrc = new Map(); for (const e of T.CULL.list) cullSrc.set(e.m, e);
    const seenInst = new Set(), seenGeo = new Set();
    // instanced: per instance base vs ground
    root().traverse((o) => {
      if (!o.isInstancedMesh) return; const nm = matName(o); if (skip.test(nm) || /Leaf|Pine$|matPine|FarTree/.test(nm) && false) return;
      let e = cullSrc.get(o), n = e ? e.n : o.count, src = e ? e.src : o.instanceMatrix.array; if (seenInst.has(src)) return; seenInst.add(src);
      if (/Leaf|matPine|matFarTree/.test(nm)) return;   // crowns sit on trunks
      const g = o.geometry; if (!g.boundingBox) g.computeBoundingBox(); const bb = g.boundingBox; o.updateWorldMatrix(true, false);
      let nf = 0, ns = 0, cnt = 0; const ex = [];
      for (let i = 0; i < n; i++) {
        M4.fromArray(src, i * 16).premultiply(o.matrixWorld); M4.decompose(P, Q, Sc);
        if (!near(P.x, P.z, 300)) continue;
        const base = P.y + bb.min.y * Sc.y, top = P.y + bb.max.y * Sc.y, ht = Math.max(0.05, top - base);
        if (Sc.y < 1e-4) continue;   // hidden instance (scale 0)
        const gr = Gd.at(P.x, P.z); if (!gr.src) continue; cnt++;
        const gap = base - gr.y;
        if (gap > Math.max(0.15, 0.06 * ht)) { nf++; if (ex.length < 5) ex.push({ k: 'float', gap: +gap.toFixed(2), ht: +ht.toFixed(1), at: [Math.round(P.x), Math.round(P.z)], map: V.toMap(P.x, P.z).map(Math.round), src: gr.src }); }
        else if (top < gr.y - 0.02 || -gap > Math.max(1.0, 0.45 * ht)) { ns++; if (ex.length < 5) ex.push({ k: 'sunk', gap: +gap.toFixed(2), ht: +ht.toFixed(1), at: [Math.round(P.x), Math.round(P.z)], map: V.toMap(P.x, P.z).map(Math.round), src: gr.src }); }
      }
      if (nf || ns) out.push({ kind: 'inst', mat: nm, name: o.name || '', n: cnt, float: nf, sunk: ns, ex });
    });
    // merged meshes (structures, carts, flagpoles, tee markers, pin ...): connected pieces, then pieces whose boxes touch joined
    root().traverse((o) => {
      if (!o.isMesh || o.isInstancedMesh || !o.geometry || !o.geometry.attributes.position) return; const nm = matName(o); if (skip.test(nm)) return;
      { let vis = true; for (let p = o; p; p = p.parent) if (!p.visible) vis = false; if (!vis && !/matStruct|matWin|matNet|matEstate/.test(nm)) return; }
      if (seenGeo.has(o.geometry.attributes.position)) return; seenGeo.add(o.geometry.attributes.position);
      o.updateWorldMatrix(true, false);
      const pa = o.geometry.attributes.position, nv = pa.count; if (nv > 600000) return;
      const X = new Float32Array(nv), Y = new Float32Array(nv), Z = new Float32Array(nv);
      let anyNear = false;
      for (let i = 0; i < nv; i++) { vv.fromBufferAttribute(pa, i).applyMatrix4(o.matrixWorld); X[i] = vv.x; Y[i] = vv.y; Z[i] = vv.z; if (!anyNear && near(vv.x, vv.z, 250)) anyNear = true; }
      if (!anyNear) return;
      // union-find over vertices by position (1 cm) and by triangle
      const par = new Int32Array(nv); for (let i = 0; i < nv; i++) par[i] = i;
      const f = (i) => { while (par[i] !== i) { par[i] = par[par[i]]; i = par[i]; } return i; }, u = (i, j) => { i = f(i); j = f(j); if (i !== j) par[i] = j; };
      const key = new Map();
      for (let i = 0; i < nv; i++) { const kk = Math.round(X[i] * 50) + ',' + Math.round(Y[i] * 50) + ',' + Math.round(Z[i] * 50); const p0 = key.get(kk); if (p0 != null) u(i, p0); else key.set(kk, i); }
      const ix = o.geometry.index; if (ix) for (let t = 0; t < ix.count; t += 3) { u(ix.getX(t), ix.getX(t + 1)); u(ix.getX(t), ix.getX(t + 2)); } else for (let t = 0; t + 2 < nv; t += 3) { u(t, t + 1); u(t, t + 2); }
      const comp = new Map();
      for (let i = 0; i < nv; i++) { const r = f(i); let c = comp.get(r); if (!c) { c = { x0: 1e9, x1: -1e9, y0: 1e9, y1: -1e9, z0: 1e9, z1: -1e9, v: [] }; comp.set(r, c); } c.v.push(i); if (X[i] < c.x0) c.x0 = X[i]; if (X[i] > c.x1) c.x1 = X[i]; if (Y[i] < c.y0) c.y0 = Y[i]; if (Y[i] > c.y1) c.y1 = Y[i]; if (Z[i] < c.z0) c.z0 = Z[i]; if (Z[i] > c.z1) c.z1 = Z[i]; }
      // join pieces whose boxes touch (0.35 m): a roof to its walls, a flag to its pole, a cart's wheels to its body
      let C = [...comp.values()].filter((c) => near((c.x0 + c.x1) / 2, (c.z0 + c.z1) / 2, 250));
      const pad = 0.35, cellS = 20, grid = new Map(), cp = C.map((_, i) => i);
      const cf = (i) => { while (cp[i] !== i) { cp[i] = cp[cp[i]]; i = cp[i]; } return i; };
      C.forEach((c, i) => { for (let gx = Math.floor((c.x0 - pad) / cellS); gx <= Math.floor((c.x1 + pad) / cellS); gx++) for (let gz = Math.floor((c.z0 - pad) / cellS); gz <= Math.floor((c.z1 + pad) / cellS); gz++) { const kk = gx * 100000 + gz; let L = grid.get(kk); if (!L) grid.set(kk, (L = [])); for (const j of L) { const d = C[j]; if (c.x0 - pad <= d.x1 && d.x0 - pad <= c.x1 && c.z0 - pad <= d.z1 && d.z0 - pad <= c.z1 && c.y0 - pad <= d.y1 && d.y0 - pad <= c.y1) { const a = cf(i), b2 = cf(j); if (a !== b2) cp[a] = b2; } } L.push(i); } });
      const grp = new Map(); C.forEach((c, i) => { const r = cf(i); let g = grp.get(r); if (!g) { g = { x0: 1e9, x1: -1e9, y0: 1e9, y1: -1e9, z0: 1e9, z1: -1e9, v: [] }; grp.set(r, g); } g.x0 = Math.min(g.x0, c.x0); g.x1 = Math.max(g.x1, c.x1); g.y0 = Math.min(g.y0, c.y0); g.y1 = Math.max(g.y1, c.y1); g.z0 = Math.min(g.z0, c.z0); g.z1 = Math.max(g.z1, c.z1); for (const v of c.v) g.v.push(v); });
      let nf = 0, ns = 0, cnt = 0; const ex = [];
      for (const g of grp.values()) {
        const ht = g.y1 - g.y0; if (ht < 0.02) continue;   // flat paint
        // the lowest gap: over its vertices within 3 m of its lowest point
        let minGap = 1e9, maxAbove = -1e9, at = null, srcs = new Set();
        for (const v of g.v) { if (Y[v] > g.y0 + 3) { continue; } const gr = Gd.at(X[v], Z[v]); if (!gr.src) continue; srcs.add(gr.src); const gp = Y[v] - gr.y; if (gp < minGap) { minGap = gp; at = [X[v], Z[v]]; } }
        for (const v of g.v) { const gr = Gd.at(X[v], Z[v]); if (gr.src) maxAbove = Math.max(maxAbove, Y[v] - gr.y); }
        if (minGap > 1e8) continue; cnt++;
        const w = Math.max(g.x1 - g.x0, g.z1 - g.z0);
        const rec = { gap: +minGap.toFixed(2), ht: +ht.toFixed(1), w: +w.toFixed(1), at: [Math.round((g.x0 + g.x1) / 2), Math.round((g.z0 + g.z1) / 2)], map: V.toMap((g.x0 + g.x1) / 2, (g.z0 + g.z1) / 2).map(Math.round), src: [...srcs].join('+'), d: Math.round(Math.hypot((g.x0 + g.x1) / 2 - G.ball.x, (g.z0 + g.z1) / 2 - G.ball.z)) };
        if (minGap > Math.max(0.2, 0.05 * ht)) { nf++; ex.push(Object.assign({ k: 'float' }, rec)); }
        else if (maxAbove < -0.02) { ns++; ex.push(Object.assign({ k: 'buried' }, rec)); }
      }
      ex.sort((p, q) => Math.abs(q.gap) - Math.abs(p.gap));
      if (nf || ns) out.push({ kind: 'mesh', mat: nm, name: o.name || '', path: (() => { const a = []; for (let p = o; p; p = p.parent) a.push((p.name || p.type) + (p.visible ? '' : '(hidden)')); return a.slice(0, 5).join('<'); })(), vis: (() => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; })(), n: cnt, float: nf, sunk: ns, ex: ex.slice(0, 6) });
    });
    return out;
  };
  // ---- textures ----
  V.textures = () => {
    const bad = [], seen = new Set();
    root().traverse((o) => {
      if (!o.material) return; for (const m of [].concat(o.material)) {
        if (seen.has(m)) continue; seen.add(m);
        for (const k of ['map', 'alphaMap', 'emissiveMap', 'normalMap']) { const t = m[k]; if (!t) continue; const im = t.image; const w = im && (im.width || im.videoWidth), hh = im && (im.height || im.videoHeight); if (!im || !w || !hh) bad.push({ mat: matName(o), slot: k, why: !im ? 'no image' : 'size 0', obj: o.name }); }
        if (m.uniforms) for (const u in m.uniforms) { const t = m.uniforms[u].value; if (t && t.isTexture) { const im = t.image; if (!im || !(im.width || (im.data && im.data.length))) bad.push({ mat: matName(o), slot: 'uniform ' + u, why: 'empty' }); } }
      }
    });
    return bad;
  };
  // ---- pictures ----
  const rawRender = () => { cam.updateMatrixWorld(); if (T.cullFrame) T.cullFrame(); R.render(root(), cam); };
  V.rawRender = rawRender;
  const readFull = () => { const Wd = gl.drawingBufferWidth, Hd = gl.drawingBufferHeight, px = new Uint8Array(Wd * Hd * 4); gl.readPixels(0, 0, Wd, Hd, gl.RGBA, gl.UNSIGNED_BYTE, px); return { w: Wd, h: Hd, px }; };
  const jpg = (q) => R.domElement.toDataURL('image/jpeg', q || 0.82).split(',')[1];
  const UI = /^(matGrid|matRing|matBeam|matTrace|matLie|matShadow)$/;
  const hideUI = () => { const off = []; root().traverse((o) => { if ((o.isMesh || o.isInstancedMesh || o.isLine) && o.visible && UI.test(matName(o))) { o.visible = false; off.push(o); } }); return off; };
  const rc = new THREE.Raycaster();
  V.pick = (sx, sy) => {   // device px
    const Wd = gl.drawingBufferWidth, Hd = gl.drawingBufferHeight; rc.setFromCamera({ x: (sx / Wd) * 2 - 1, y: -(sy / Hd) * 2 + 1 }, cam);
    const hits = []; const walk = (o) => { if (!o.visible) return; if ((o.isMesh || o.isInstancedMesh) && o.layers.mask) { try { const b0 = hits.length; o.raycast(rc, hits); for (let i = b0; i < hits.length; i++) hits[i].mat = matName(o); } catch (e) { } } for (const c of o.children) walk(c); };
    walk(root()); hits.sort((a, b) => a.distance - b.distance);
    return hits.slice(0, 3).map((h) => h.mat + '@' + h.distance.toFixed(1) + 'm');
  };
  // components of a mask (8-neighbour), biggest first
  const comps = (w, h, M) => {
    const lab = new Int32Array(w * h), out = [], st = []; let nl = 0;
    for (let i = 0; i < w * h; i++) {
      if (!M[i] || lab[i]) continue; nl++; lab[i] = nl; st.push(i); const c = { n: 0, x0: 1e9, y0: 1e9, x1: -1, y1: -1, sx: 0, sy: 0 };
      while (st.length) { const j = st.pop(), x = j % w, y = (j / w) | 0; c.n++; c.sx += x; c.sy += y; if (x < c.x0) c.x0 = x; if (x > c.x1) c.x1 = x; if (y < c.y0) c.y0 = y; if (y > c.y1) c.y1 = y;
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue; const q = yy * w + xx; if (M[q] && !lab[q]) { lab[q] = nl; st.push(q); } } }
      c.cx = c.sx / c.n; c.cy = c.sy / c.n; out.push(c);
    }
    return out.sort((a, b) => b.n - a.n);
  };
  // the view now: picture, flicker test, gap test, ball and flag crops
  V.view = (label) => {
    const res = { label, mode: G.mode };
    const off = hideUI(); rawRender(); res.jpg = jpg(0.8); const A = readFull();
    // ball and flag on screen (the base frame), crops at 4x
    const w = A.w, h = A.h;
    const proj = (x, y, z) => { const v = new THREE.Vector3(x, y, z).project(cam); return { x: (v.x + 1) / 2 * w, y: (1 - v.y) / 2 * h, on: v.z < 1 && v.x > -1 && v.x < 1 && v.y > -1 && v.y < 1 }; };
    const bm = T.ballMesh, fl = T.world.flag, out = {};
    if (bm) { const p = new THREE.Vector3(); bm.getWorldPosition(p); out.ball = Object.assign(proj(p.x, p.y, p.z), { vis: bm.visible, wy: +p.y.toFixed(3), ground: +T.hFast(p.x, p.z).toFixed(3) }); }
    if (fl) { const pin = G.hole.pin; out.flagBase = proj(pin.x, pin.y, pin.z); out.flagTop = proj(pin.x, pin.y + 2.3, pin.z); out.flagVis = fl.visible; }
    const crop = (cx, cy, s, k) => { const cv = document.createElement('canvas'); cv.width = 2 * s * k; cv.height = 2 * s * k; const g = cv.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(R.domElement, cx - s, cy - s, 2 * s, 2 * s, 0, 0, 2 * s * k, 2 * s * k); return cv.toDataURL('image/png').split(',')[1]; };
    if (out.ball && out.ball.on) res.ballCrop = crop(out.ball.x, out.ball.y, 40, 4);
    if (out.flagBase && out.flagBase.on) { const L = Math.abs(out.flagBase.y - out.flagTop.y), fy = out.flagBase.y + 0.62 * (out.flagTop.y - out.flagBase.y), sz = Math.max(30, Math.min(330, L * 0.62)); res.flagCrop = crop(out.flagBase.x + sz * 0.35, fy, sz, Math.max(1, Math.round(160 / sz))); }
    // flicker: three tiny moves, union of changed pixels
    const p0 = cam.position.clone(), N = w * h, M = new Uint8Array(N); let n = 0;
    const moves = [[5e-5, 3e-5, 0], [0, -3e-5, 5e-5]];
    let Bkeep = null;
    for (const mv of moves) {
      cam.position.set(p0.x + mv[0], p0.y + mv[1], p0.z + mv[2]); rawRender(); const B = readFull();
      for (let i = 0; i < N; i++) { const o = i * 4; if (Math.abs(A.px[o] - B.px[o]) + Math.abs(A.px[o + 1] - B.px[o + 1]) + Math.abs(A.px[o + 2] - B.px[o + 2]) > 40 && !M[i]) { M[i] = 1; n++; } }
      if (!Bkeep) Bkeep = B;
    }
    cam.position.copy(p0);
    const C = comps(w, h, M).filter((c) => c.n >= 6).slice(0, 4);
    res.flicker = { share: n / N, px: n, blobs: C.map((c) => ({ n: c.n, box: [c.x0, c.y0, c.x1, c.y1], what: V.pick(c.cx, c.cy) })) };
    // a crop of the biggest flicker blob: frame A, frame B, mask (device px -> 3x scaled 2D canvas)
    if (C.length && C[0].n >= 30) {
      const c = C[0], cx = Math.round(c.cx), cy = Math.round(c.cy), s = 90, x0 = Math.max(0, Math.min(w - 2 * s, cx - s)), y0 = Math.max(0, Math.min(h - 2 * s, cy - s));
      const cv = document.createElement('canvas'); cv.width = 6 * s * 3 + 20; cv.height = 6 * s; const g = cv.getContext('2d'); g.imageSmoothingEnabled = false;
      const put = (pxArr, mask, dx) => { const id = g.createImageData(2 * s, 2 * s); for (let yy = 0; yy < 2 * s; yy++) for (let xx = 0; xx < 2 * s; xx++) { const sy = h - 1 - (y0 + yy), si = (sy * w + x0 + xx) * 4, di = (yy * 2 * s + xx) * 4; if (mask) { const m = M[(y0 + yy) * w + x0 + xx]; id.data[di] = m ? 255 : pxArr[si] * 0.4; id.data[di + 1] = m ? 0 : pxArr[si + 1] * 0.4; id.data[di + 2] = m ? 0 : pxArr[si + 2] * 0.4; } else { id.data[di] = pxArr[si]; id.data[di + 1] = pxArr[si + 1]; id.data[di + 2] = pxArr[si + 2]; } id.data[di + 3] = 255; } const t = document.createElement('canvas'); t.width = t.height = 2 * s; t.getContext('2d').putImageData(id, 0, 0); g.drawImage(t, dx, 0, 6 * s, 6 * s); };
      put(A.px, false, 0); put(Bkeep.px, false, 6 * s + 10); put(A.px, true, 12 * s + 20);
      res.flickerCrop = cv.toDataURL('image/png').split(',')[1];
    }
    // gaps: sky dome and clouds off, magenta clear
    { const hid = []; root().traverse((o) => { if (o.visible && /skyMat|matCloud/.test(matName(o))) { o.visible = false; hid.push(o); } });
      const sc = root(), bg = sc.background; sc.background = null; const cc = R.getClearColor(new THREE.Color()), ca = R.getClearAlpha(); R.setClearColor(0xff00ff, 1);
      rawRender(); const Mg = readFull(); for (const o of hid) o.visible = true; sc.background = bg; R.setClearColor(cc, ca);
      const inv = new THREE.Matrix4().copy(cam.projectionMatrixInverse), cw = new THREE.Matrix4().copy(cam.matrixWorld), d = new THREE.Vector3();
      let nb = 0; const MM = new Uint8Array(N);
      for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) {
        const o = ((h - 1 - y) * w + x) * 4; if (!(Mg.px[o] > 235 && Mg.px[o + 1] < 25 && Mg.px[o + 2] > 235)) continue;
        d.set((x / w) * 2 - 1, -(y / h) * 2 + 1, 0.5).applyMatrix4(inv).applyMatrix4(cw).sub(cam.position).normalize();
        if (d.y < -0.012) { nb++; MM[y * w + x] = 1; }
      }
      const CC = comps(w, h, MM).slice(0, 3);
      res.gaps = { px: nb * 4, share: nb * 4 / N, blobs: CC.map((c) => ({ n: c.n * 4, box: [c.x0, c.y0, c.x1, c.y1] })) };
      if (nb > 20) { for (const o of hid) o.visible = false; sc.background = null; R.setClearColor(0xff00ff, 1); rawRender(); res.gapJpg = jpg(0.8); for (const o of hid) o.visible = true; sc.background = bg; R.setClearColor(cc, ca); }
    }
    for (const o of off) o.visible = true;
    res.obj = out; res.cam = { p: cam.position.toArray().map((v) => +v.toFixed(1)), near: cam.near, far: cam.far, fov: cam.fov };
    return res;
  };
};

const W2 = (f, b64) => { fs.writeFileSync(f, Buffer.from(b64, 'base64')); return f; };
async function main() {
  const E = K.engine(K.REPO); let list = K.courseList(E, ONLY ? ONLY.split(',') : null).filter((c) => c.real);
  list = K.shard(list, SHARD);
  const tag = SHARD[1] > 1 ? '_s' + SHARD[0] : '';
  const res = { started: new Date().toISOString(), W, H, DPR, courses: {} };
  const resFile = path.join(OUT, 'glitch' + tag + (FLY ? '_fly' : '') + '.json');
  let br = null;
  for (const c of list) {
    const nh = K.holesOf(E, c).length, holes = [1, nh >= 18 ? 10 : Math.ceil(nh / 2) + 1];
    const R = res.courses[c.key] = { name: c.name, holes: {} };
    let gm;
    try {
      gm = await K.openGame(K.REPO, { W, H, dpr: DPR, sim: true, br });
      br = gm.br;
      gm.own = false;
      await gm.pg.evaluate(PAGE);
      if (FLY) {
        const HR = R.holes.fly = { views: {} };
        await gm.pg.evaluate(({ ev }) => { const T = window.__tempo; T.save().seenHow = true; T.save().settings.flyover = true; T.G.manual = true; T.startRound(T.defFor('tour', ev)); }, { ev: c.ev });
        await gm.pg.waitForFunction(() => !window.__tempo.G.loadingCourse, null, { timeout: 240000 });
        for (let k = 0; k < 16; k++) {
          const st = await gm.pg.evaluate(() => { const V = window.__g, G = window.__tempo.G; V.tick(90); return { mode: G.mode }; });
          if (st.mode !== 'flyover' && st.mode !== 'intro') break;
          const name = 'fly' + ((k + 1) * 1.5).toFixed(1), r = await gm.pg.evaluate((n) => window.__g.view(n), name), base = c.key + '_' + name;
          r.img = W2(path.join(SCR, base + '.jpg'), r.jpg); delete r.jpg;
          if (r.flickerCrop) { r.flickerImg = W2(path.join(SCR, base + '_flicker.png'), r.flickerCrop); delete r.flickerCrop; }
          if (r.gapJpg) { r.gapImg = W2(path.join(SCR, base + '_gaps.jpg'), r.gapJpg); delete r.gapJpg; }
          delete r.ballCrop; delete r.flagCrop; HR.views[name] = r;
          console.log('  ', name, st.mode, 'flicker', (r.flicker.share * 100).toFixed(3) + '%', r.flicker.blobs.slice(0, 2).map((b) => b.n + ':' + b.what[0]).join(' '), 'gaps', r.gaps.px);
          fs.writeFileSync(resFile, JSON.stringify(res, null, 1));
        }
        holes.length = 0;
      }
      for (const hn of holes) {
        const VW = hn === 1 ? VIEWS : VIEWS.filter((v) => v !== 'flight' && v !== 'landing');
        const t0 = Date.now(), HR = R.holes[hn] = { views: {} };
        console.log(c.key, 'hole', hn);
        await gm.pg.evaluate(({ ev, hole }) => { const T = window.__tempo; T.save().seenHow = true; T.save().settings.flyover = false; T.G.manual = true; T.startRound(T.defFor('tour', ev), Array(hole - 1).fill(4)); }, { ev: c.ev, hole: hn });
        await gm.pg.waitForFunction(() => !window.__tempo.G.loadingCourse, null, { timeout: 240000 });
        HR.info = await gm.pg.evaluate(() => { const V = window.__g, T = window.__tempo, G = T.G; let n = 0; while (G.mode !== 'aim' && n++ < 3000) V.tick(1); V.tick(40); return { mode: G.mode, par: G.hole.par, yards: G.hole.yards, hole: G.holeIdx + 1 }; });
        HR.scene = await gm.pg.evaluate(() => { const V = window.__g; return { floaters: V.floaters(), holes: V.groundHoles(), textures: V.textures() }; });
        const save = (name, r) => {
          const base = c.key + '_h' + hn + '_' + name;
          r.img = W2(path.join(SCR, base + '.jpg'), r.jpg); delete r.jpg;
          if (r.flickerCrop) { r.flickerImg = W2(path.join(SCR, base + '_flicker.png'), r.flickerCrop); delete r.flickerCrop; }
          if (r.gapJpg) { r.gapImg = W2(path.join(SCR, base + '_gaps.jpg'), r.gapJpg); delete r.gapJpg; }
          if (r.ballCrop) { r.ballImg = W2(path.join(SCR, base + '_ball.png'), r.ballCrop); delete r.ballCrop; }
          if (r.flagCrop) { r.flagImg = W2(path.join(SCR, base + '_flag.png'), r.flagCrop); delete r.flagCrop; }
          HR.views[name] = r;
          console.log('  ', name, 'flicker', (r.flicker.share * 100).toFixed(3) + '%', r.flicker.blobs.slice(0, 2).map((b) => b.n + ':' + b.what[0]).join(' '), 'gaps', r.gaps.px);
        };
        if (VW.includes('address')) save('address', await gm.pg.evaluate(() => window.__g.view('address')));
        if (VW.includes('flight') || VW.includes('landing')) {
          const fl = await gm.pg.evaluate(() => { const T = window.__tempo, G = T.G, V = window.__g; T.takeShot(0.95, 0, 1); let n = 0, top = 0; while (n++ < 900 && !(G.ball.state === 'air' && G.ball.vy < 0)) V.tick(1); V.tick(20); return { n, st: G.ball.state, mode: G.mode }; });
          if (VW.includes('flight')) save('flight', await gm.pg.evaluate(() => window.__g.view('flight')));
          if (VW.includes('landing')) save('landing', await gm.pg.evaluate(() => { const T = window.__tempo, G = T.G, V = window.__g; let n = 0; while (n++ < 900 && G.ball.state === 'air') V.tick(1); V.tick(6); return window.__g.view('landing'); }));
          await gm.pg.evaluate(() => { const T = window.__tempo, G = T.G, V = window.__g; let n = 0; while (n++ < 2400 && G.mode !== 'aim' && G.mode !== 'holed' && G.mode !== 'done') V.tick(1); });
        }
        if (VW.includes('approach')) save('approach', await gm.pg.evaluate(() => {
          const V = window.__g, T = window.__tempo, G = T.G, h = G.hole, E = T.E;
          const pts = h.pts, L = pts[pts.length - 1].s, want = Math.max(20, L - Math.min(130, L * 0.55));
          let i = 0; while (i < pts.length - 1 && pts[i + 1].s < want) i++;
          const a = pts[i], b = pts[Math.min(pts.length - 1, i + 1)], u = b.s > a.s ? (want - a.s) / (b.s - a.s) : 0, x = a.x + (b.x - a.x) * u, z = a.z + (b.z - a.z) * u;
          G.ball.place(h, x, z); G.ball.state = 'rest'; G.lie = h.surface(x, z); G.mode = 'aim'; G.swing = null; G.press = null; G.shot = null; G.camYaw = null; G.camLock = false; G.look = null;
          G.aim = Math.atan2(h.pin.x - x, h.pin.z - z);
          const d = Math.hypot(h.pin.x - x, h.pin.z - z); let best = 0, bd = 1e9; E.CLUBS.forEach((c, k) => { if (c.id === 'PT') return; const e = Math.abs((c.carry || 0) - d * 1.0936); if (e < bd) { bd = e; best = k; } });
          G.club = best; T.setupClub(best); V.tick(1); T.snap(); V.tick(40); T.snap(); V.tick(2);
          return V.view('approach');
        }));
        if (VW.includes('green')) save('green', await gm.pg.evaluate(() => {
          const V = window.__g, T = window.__tempo, G = T.G, h = G.hole, E = T.E, pin = h.pin;
          const pl = Math.hypot(pin.x, pin.z) || 1; let x = pin.x, z = pin.z;
          for (const r of [8, 5, 3]) { x = pin.x - pin.x / pl * r; z = pin.z - pin.z / pl * r; if (h.surface(x, z) === E.S.GREEN) break; }
          G.ball.place(h, x, z); G.ball.state = 'rest'; G.lie = h.surface(x, z); G.mode = 'aim'; G.camYaw = null; G.camLock = false; G.look = null;
          G.aim = Math.atan2(pin.x - x, pin.z - z); const pt = E.CLUBS.findIndex((c) => c.id === 'PT'); G.club = pt; T.setupClub(pt); V.tick(1); T.snap(); V.tick(40); T.snap(); V.tick(2);
          return V.view('green');
        }));
        HR.secs = Math.round((Date.now() - t0) / 1000);
        HR.errs = gm.errs.slice();
        fs.writeFileSync(resFile, JSON.stringify(res, null, 1));
      }
    } catch (e) { R.error = String(e && e.stack || e); console.log('ERR', c.key, R.error.split('\n')[0]); }
    if (gm) { R.errs = gm.errs; await gm.ctx.close(); gm.srv.close(); }
    fs.writeFileSync(resFile, JSON.stringify(res, null, 1));
  }
  if (br) await br.close();
  res.finished = new Date().toISOString();
  fs.writeFileSync(resFile, JSON.stringify(res, null, 1));
  console.log('done ->', resFile);
}
main().catch((e) => { console.error(e); process.exit(1); });
