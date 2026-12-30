  /* ---- the course itself, painted at high resolution so every edge is crisp ---- */
  function roundRectPath(g, x, y, w, h, r) {
    g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  }
  // round 8: the same layers for a real hole, from its surveyed outlines
  const polyPath = (L) => { const q = new Path2D(); for (const P of L) { const a = P.p; q.moveTo(a[0], a[1]); for (let i = 2; i < a.length; i += 2) q.lineTo(a[i], a[i + 1]); q.closePath(); } return q; };
  // round 13.1: the same with every ring turned the same way round, so a nonzero fill or clip is the union of the rings even where they overlap
  const polyPathU = (L) => {
    const q = new Path2D();
    for (const P of L) {
      const a = P.p, n = a.length; let ar = 0; for (let i = 0; i < n; i += 2) { const j = (i + 2) % n; ar += a[i] * a[j + 1] - a[j] * a[i + 1]; }
      if (ar >= 0) { q.moveTo(a[0], a[1]); for (let i = 2; i < n; i += 2) q.lineTo(a[i], a[i + 1]); }
      else { q.moveTo(a[n - 2], a[n - 1]); for (let i = n - 4; i >= 0; i -= 2) q.lineTo(a[i], a[i + 1]); }
      q.closePath();
    }
    return q;
  };
  // round 16.2: the green's turf, shared by both painters. A crosscut mowing pattern (two sets of mower-width bands at right angles,
  // turned 45 deg to the line of play, so it reads as soft diamonds), the clean-up pass (a darker band round the inside of the edge,
  // where the mower turns), and a two-tone collar (the step cut: a lighter inner ring against the green). `gp` is the green's outline
  // (Path2D), `ang` the line of play into the green (rad, world x/z), R a radius that covers the green. FEEL.green.mow
  function greenTurf(g, gp, gx, gz, R, ang, th, fringeW) {
    const M = FEEL.green.mow, lift = (hex, k) => { const m = (c, t) => (c + (t - c) * k) | 0; return 'rgb(' + m((hex >> 16) & 255, 246) + ',' + m((hex >> 8) & 255, 244) + ',' + m(hex & 255, 214) + ')'; };   // toward a warm white
    g.lineJoin = 'round';
    g.lineWidth = fringeW * 2 + 1.6; g.strokeStyle = 'rgba(25,55,15,0.2)'; g.stroke(gp);           // the collar's soft outer shade
    g.lineWidth = fringeW * 2; g.strokeStyle = css(th.fringe); g.stroke(gp);
    g.lineWidth = fringeW * M.collarIn * 2; g.strokeStyle = lift(th.fringe, M.collarLift); g.stroke(gp);   // the step cut
    g.fillStyle = css(th.green); g.fill(gp);
    g.save(); g.clip(gp); g.translate(gx, gz); g.rotate(ang + Math.PI / 4);
    const w = M.band, Rg = R + 2;
    g.fillStyle = rgba(th.green2, M.a1); for (let v = -Rg; v < Rg; v += 2 * w) g.fillRect(-Rg, v, 2 * Rg, w);
    g.fillStyle = rgba(th.green2, M.a2); for (let u = -Rg; u < Rg; u += 2 * w) g.fillRect(u, -Rg, w, 2 * Rg);
    g.restore();
    g.save(); g.clip(gp); g.lineWidth = M.cleanW * 2; g.strokeStyle = rgba(th.green2, M.cleanA); g.stroke(gp); g.restore();   // the clean-up pass
    g.lineWidth = 0.12; g.strokeStyle = 'rgba(255,255,255,0.16)'; g.stroke(gp);                    // the crisp cut where green meets collar
  }
  // the line of play into the green (rad): from the centreline 25 m short of the green to the green's centre
  function greenAng(hole) { const p = hole.pointAtS ? hole.pointAtS(Math.max(0, (hole.len || 0) - 25)) : { x: 0, z: 0 }; return Math.atan2(hole.green.z - p.z, hole.green.x - p.x); }
  function paintReal(g, hole, th, pathBand, inB, ux, uz) {
    const R = hole.real, b = hole.bounds, each = (L, f) => { for (const P of L) f(polyPath([P]), P); };
    const stroke = (q, w, c) => { g.lineWidth = w; g.strokeStyle = c; g.stroke(q); };
    const stripes = (w, a) => { g.fillStyle = a; const s1 = hole.len + 60; for (let o = -hole.obDist - 40; o < hole.obDist + 40; o += w * 2) { pathBand(-60, s1, () => o, () => o + w, 6); g.fill(); } };
    g.lineJoin = 'round';
    g.fillStyle = css(th.rough); g.fillRect(b.minX, b.minZ, b.maxX - b.minX, b.maxZ - b.minZ);
    // round 18: the native band (fescue, pine straw, scrub, heath...) from the scenery file, from `from` m off the line of play out
    const SN = sceneryOf(hole) && sceneryOf(hole).native;
    if (SN && SN.colour) { const f0 = SN.from || 40, f1 = SN.to || hole.obDist + 40; g.fillStyle = css(nativeC(sceneryOf(hole), th)); for (const sd of [-1, 1]) { pathBand(-60, hole.len + 70, () => sd * f0, () => sd * f1, 6); g.fill(); }
      if (SN.alt) { g.fillStyle = rgba(hexN(SN.alt), 0.5); for (const sd of [-1, 1]) { pathBand(-60, hole.len + 70, () => sd * (f0 + 12), () => sd * (f0 + 26), 6); g.fill(); } }
      g.strokeStyle = rgba(th.rough, 0.6); g.lineWidth = 4; for (const sd of [-1, 1]) { pathBand(-60, hole.len + 70, () => sd * f0 - 2, () => sd * f0 + 2, 6); g.fill(); } }
    g.fillStyle = css(th.straw); each(R.woods, (q) => { g.fill(q); stroke(q, 2.5, rgba(th.straw, 0.35)); });
    const water = polyPath(R.water);
    stroke(water, 3, css(th.bank)); g.fillStyle = css(th.bed); g.fill(water);
    // first cut, fairway and the mowing pattern
    // round 13.1: the fairways are painted as one surface (nonzero), as the lie works (inside any fairway piece and no island). The
    // course tools cut a fairway with an island into pieces along a straight line; painted even-odd, every place two pieces met or
    // overlapped by a few cm showed the first cut and the outline through the fairway (the straight strips and thin double lines on
    // Torrey Pines South). Edges are stroked before the fill now, so only their outer half shows; islands are cut out after
    const fw = polyPathU(R.fair), isl = polyPathU(R.fairHoles);
    g.save(); const land = polyPath(R.water); land.rect(b.minX, b.minZ, b.maxX - b.minX, b.maxZ - b.minZ); g.clip(land, 'evenodd');
    stroke(fw, 5, css(th.first)); stroke(fw, 0.35, 'rgba(25,55,15,0.18)'); g.fillStyle = css(th.fairway); g.fill(fw);
    g.save(); g.clip(fw);
    g.fillStyle = rgba(th.fairway2, 0.9); for (let s = -60, k = 0; s < hole.len + 60; s += 9, k++) if (k & 1) { pathBand(s, s + 9, () => -hole.obDist - 40, () => hole.obDist + 40, 9); g.fill(); }
    stripes(6, 'rgba(255,255,255,0.05)');
    g.restore();
    if (R.fairHoles.length) { g.save(); g.clip(isl); g.fillStyle = css(th.rough); g.fill(isl); stroke(isl, 5, css(th.first)); stroke(isl, 0.35, 'rgba(25,55,15,0.18)'); g.restore(); }
    each(R.others, (q) => { stroke(q, 3.6, css(th.fringe)); g.fillStyle = css(th.green); g.fill(q); });
    // round 13.1: other holes' tee boxes, mown like fairway, with a soft edge (they were bright tee-coloured slabs out in the rough);
    // this hole's own tee keeps the tee colour. Round 33: on a real course the pads left after the tee audit (scenery `tees.remove`)
    // are all real tees for holes in the game, so they are all mown as tees, with tee markers (buildTee), and read as tee boxes
    const allTees = !!(hole.real && hole.real.frame && sceneryOf(hole) && sceneryOf(hole).tees);
    each(R.tees, (q, P) => { const own = allTees || (P.x0 < 3 && P.x1 > -3 && P.z0 < 3 && P.z1 > -3); stroke(q, 1.2, own ? 'rgba(25,55,15,0.22)' : rgba(th.first, 0.9)); g.fillStyle = css(own ? th.tee : th.fairway); g.fill(q); });
    g.restore();
    // round 18: the cart paths, roads and ground paint (map frame), drawn in the hole's frame
    if (hole.real.frame && sceneryOf(hole) && SCN.ready && SCN.key === hole.courseKey) { const q = { x: 0, z: 0 }; paintExtras(g, (e, n) => { map2hole(hole, e, n, q); return [q.x, q.z]; }, 1, hole.bounds); }
    // bunkers: grass lip, sand, lip shadow on the sun side
    each(R.sand, (q) => {
      stroke(q, 1.4, 'rgba(40,60,22,0.4)');
      g.save(); g.clip(q); g.fillStyle = css(th.sandRim); g.fill(q); g.translate(ux * 0.7, uz * 0.7); g.fillStyle = css(th.sand); g.fill(q); g.restore();
      stroke(q, 0.18, 'rgba(60,45,20,0.25)');
    });
    // green with collar and mowing stripes
    const gp = polyPath([R.green]);
    greenTurf(g, gp, hole.green.x, hole.green.z, Math.max(hole.grx, hole.grz), greenAng(hole), th, hole.fringeW);   // round 16.2
  }
  // near (round 10): a sharp repaint of a small square { x, z, half, px, cv } of the same picture, for the ground at your feet
  function paintCourse(hole, th, sun, shadows, near) {
    const b = near ? { minX: near.x - near.half, maxX: near.x + near.half, minZ: near.z - near.half, maxZ: near.z + near.half } : hole.bounds, W = b.maxX - b.minX, D = b.maxZ - b.minZ;
    const MAXT = Math.min(4096, renderer.capabilities.maxTextureSize || 4096);
    let cw, ch;
    if (D >= W) { ch = MAXT; cw = Math.min(MAXT, pow2(W / D * MAXT)); } else { cw = MAXT; ch = Math.min(MAXT, pow2(D / W * MAXT)); }
    if (near) cw = ch = near.px;
    const cv = near ? near.cv : document.createElement('canvas'); if (!near) { cv.width = cw; cv.height = ch; }
    const g = cv.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0);
    const kx = cw / W, kz = ch / D;
    g.setTransform(kx, 0, 0, kz, -b.minX * kx, -b.minZ * kz); // draw in world metres
    const rnd = E.mulberry32(hole.cfg.seed ^ 0x9e37);
    const pathBand = (s0, s1, lo, hi, step) => {
      const A = [], B = [];
      for (let s = s0; ; s += step) {
        const ss = Math.min(s, s1), p = centerPt(hole, ss), o1 = lo(ss), o2 = hi(ss);
        A.push(p.x + p.nx * o2, p.z + p.nz * o2); B.push(p.x + p.nx * o1, p.z + p.nz * o1);
        if (ss >= s1) break;
      }
      g.beginPath(); g.moveTo(A[0], A[1]);
      for (let i = 2; i < A.length; i += 2) g.lineTo(A[i], A[i + 1]);
      for (let i = B.length - 2; i >= 0; i -= 2) g.lineTo(B[i], B[i + 1]);
      g.closePath();
    };
    const band = (s0, s1, wf, step) => pathBand(s0, s1, (s) => -wf(s), wf, step);
    const ell = (x, z, rx, rz, rot) => { g.beginPath(); g.ellipse(x, z, Math.max(rx, 0.01), Math.max(rz, 0.01), -rot, 0, Math.PI * 2); };
    const blob = (x, z, r, col, a) => {
      const gr = g.createRadialGradient(x, z, 0, x, z, r); gr.addColorStop(0, rgba(col, a)); gr.addColorStop(1, rgba(col, 0));
      g.fillStyle = gr; g.fillRect(x - r, z - r, 2 * r, 2 * r);
    };
    const inB = () => band(-45, hole.len + 48, () => hole.obDist, 2);
    const hl = Math.hypot(sun.x, sun.z) || 1, ux = -sun.x / hl, uz = -sun.z / hl;
    if (hole.real) paintReal(g, hole, th, pathBand, inB, ux, uz); else {

    // out of bounds, then the in-bounds rough as one clean surface: wide mowing bands that follow the first-cut edge,
    // and a narrow darker band of taller grass just outside the first cut
    g.fillStyle = css(th.deep); g.fillRect(b.minX, b.minZ, W, D);
    g.fillStyle = css(th.rough); inB(); g.fill();
    g.save(); inB(); g.clip();
    const RP = FEEL.roughPaint, lum8 = (c) => 0.2126 * ((c >> 16) & 255) + 0.7152 * ((c >> 8) & 255) + 0.0722 * (c & 255);
    const fcS0 = hole.fwStart - 4, fcS1 = hole.len + 2;
    const fcEdge = (s) => { const t = Math.min(s, fcS1); return t < fcS0 ? 0 : hole.fwHalf(t) + 3.2 * E.smoothstep(fcS0, hole.fwStart + 8, t); };   // first-cut outer edge
    const sideBand = (sA, sB, o0, o1, step) => { for (const sd of [1, -1]) { pathBand(sA, sB, (s) => sd * (fcEdge(s) + (sd > 0 ? o0 : o1)), (s) => sd * (fcEdge(s) + (sd > 0 ? o1 : o0)), step); g.fill(); } };
    g.fillStyle = rgba(th.rough2, Math.min(1, RP.bandContrast / Math.abs(lum8(th.rough2) / lum8(th.rough) - 1)).toFixed(3));
    for (let k = 1; RP.shadeW + k * RP.bandW < hole.obDist + 10; k += 2) sideBand(-45, hole.len + 48, RP.shadeW + k * RP.bandW, RP.shadeW + (k + 1) * RP.bandW, 2);
    g.fillStyle = rgba(th.deep, Math.min(1, RP.shadeDark / (1 - lum8(th.deep) / lum8(th.rough))).toFixed(3));
    sideBand(fcS0, fcS1, 0, RP.shadeW, 1.2);
    g.restore();
    for (let i = 0; i < 1240; i++) rnd();   // the dropped soft patches used 1240 draws; keep the sequence so the later mottle offset is unchanged
    for (const [w, a] of [[7, 0.12], [4, 0.14], [1.6, 0.16]]) { g.strokeStyle = rgba(th.deep, a); g.lineWidth = w; inB(); g.stroke(); }

    // ponds: muddy bank and bed under the water surface
    for (const pd of hole.ponds) {
      g.fillStyle = css(th.bank); ell(pd.x, pd.z, pd.rx * 1.44, pd.rz * 1.44, pd.rot); g.fill();
      g.fillStyle = css(th.bed); ell(pd.x, pd.z, pd.rx * 1.3, pd.rz * 1.3, pd.rot); g.fill();
    }

    // first cut, fairway and a checkerboard mowing pattern
    const s0 = hole.fwStart, s1 = hole.len + 2, fwW = (s) => hole.fwHalf(s);
    g.fillStyle = css(th.first); band(s0 - 4, s1, (s) => fwW(s) + 3.2 * E.smoothstep(s0 - 4, s0 + 8, s), 1.2); g.fill();
    g.fillStyle = css(th.fairway); band(s0, s1, fwW, 1.2); g.fill();
    g.save(); band(s0, s1, fwW, 1.2); g.clip();
    g.fillStyle = rgba(th.fairway2, 0.9);
    for (let s = s0 - 9, k = 0; s < s1 + 9; s += 9, k++) if (k & 1) { pathBand(s, s + 9, () => -hole.W * 2.5, () => hole.W * 2.5, 9); g.fill(); }
    g.fillStyle = 'rgba(255,255,255,0.05)';
    for (let o = -hole.W * 2; o < hole.W * 2; o += 12) { pathBand(s0 - 6, s1 + 6, () => o, () => o + 6, 3); g.fill(); }
    g.restore();
    g.strokeStyle = 'rgba(25,55,15,0.18)'; g.lineWidth = 0.35; band(s0, s1, fwW, 1.2); g.stroke();

    // tee box
    g.save(); g.rotate(-hole.tee.rot);
    g.fillStyle = 'rgba(25,55,15,0.22)'; roundRectPath(g, -6.5, -9.5, 13, 19, 1); g.fill();
    g.fillStyle = css(th.tee); roundRectPath(g, -6, -9, 12, 18, 0.7); g.fill();
    g.fillStyle = rgba(th.fairway2, 0.85); for (let v = -9, k = 0; v < 9; v += 2, k++) if (k & 1) g.fillRect(-6, v, 12, 2);
    g.restore();

    // bunkers: grass lip, sand, lip shadow on the sun side, rake lines
    // round 8: the greens got smaller but the bunkers keep the outline they had, so nothing is painted inside the old collar
    g.save(); g.beginPath(); g.rect(b.minX, b.minZ, W, D); g.ellipse(hole.green.x, hole.green.z, hole.grx0 * hole.footEdge, hole.grz0 * hole.footEdge, -hole.grot, 0, Math.PI * 2); g.clip('evenodd');
    for (const bk of hole.bunkers) {
      g.fillStyle = 'rgba(40,60,22,0.4)'; ell(bk.x, bk.z, bk.rx + 0.7, bk.rz + 0.7, bk.rot); g.fill();
      g.save(); ell(bk.x, bk.z, bk.rx, bk.rz, bk.rot); g.clip();
      g.fillStyle = css(th.sandRim); g.fillRect(bk.x - 40, bk.z - 40, 80, 80);
      g.fillStyle = css(th.sand); ell(bk.x + ux * 0.7, bk.z + uz * 0.7, bk.rx, bk.rz, bk.rot); g.fill();
      blob(bk.x, bk.z, Math.max(bk.rx, bk.rz) * 0.9, 0xffffff, 0.18);
      g.translate(bk.x, bk.z); g.rotate(-bk.rot);
      g.strokeStyle = rgba(th.sandRim, 0.22); g.lineWidth = 0.06;
      for (let v = -bk.rz; v < bk.rz; v += 0.38) {
        g.beginPath(); g.moveTo(-bk.rx, v);
        for (let u = -bk.rx; u <= bk.rx; u += 0.5) g.lineTo(u, v + Math.sin(u * 0.5 + v) * 0.12);
        g.stroke();
      }
      g.restore();
      g.strokeStyle = 'rgba(60,45,20,0.25)'; g.lineWidth = 0.18; ell(bk.x, bk.z, bk.rx, bk.rz, bk.rot); g.stroke();
    }
    g.restore();

    // green with collar and mowing stripes
    const gx = hole.green.x, gz = hole.green.z, grx = hole.grx, grz = hole.grz, grot = hole.grot;
    // round 16.2: the shared turf (crosscut mowing, clean-up pass, step-cut collar). The collar is the outline's stroke now, so it
    // follows the ellipse as the lie does (greenQ), as before within a few cm
    { const gp = new Path2D(); gp.ellipse(gx, gz, Math.max(grx, 0.01), Math.max(grz, 0.01), -grot, 0, Math.PI * 2);
      greenTurf(g, gp, gx, gz, Math.max(grx, grz), greenAng(hole), th, hole.fringeW); }

    }

    // round 17.1: the gallery path at tour events (a cart-path coloured walk 2.6 m wide, behind the rope line)
    if (CR.hole === hole && CR.paths && !CR.pathsCart) for (const P of CR.paths) {   // round 18: not over a real cart path
      g.lineCap = 'round'; g.lineJoin = 'round';
      for (const [wd, col] of [[2.9, 'rgba(150,138,108,0.55)'], [2.5, 'rgba(206,196,170,0.95)']]) { g.strokeStyle = col; g.lineWidth = wd; g.beginPath(); g.moveTo(P[0][0], P[0][1]); for (let i = 1; i < P.length; i++) g.lineTo(P[i][0], P[i][1]); g.stroke(); }
    }
    // soft tree shadows thrown away from the sun, plus contact shading at the trunk
    const sy = Math.max(sun.y, 0.25), kk = hl / sy, ang = Math.atan2(uz, ux);
    for (const p of shadows) {
      if (near && Math.abs(p.x - near.x) + Math.abs(p.z - near.z) > near.half * 2.9 + (p.h + p.r + p.e) * (1 + kk) * 1.5) continue;
      const cx = p.x + ux * kk * p.h, cz = p.z + uz * kk * p.h, along = p.r + p.e * kk;
      g.save(); g.translate(cx, cz); g.rotate(ang); g.scale(along / p.r, 1);
      const gr = g.createRadialGradient(0, 0, 0, 0, 0, p.r);
      gr.addColorStop(0, 'rgba(22,52,20,0.34)'); gr.addColorStop(0.9, 'rgba(22,52,20,0.32)'); gr.addColorStop(1, 'rgba(12,30,8,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(0, 0, p.r, 0, 6.2832); g.fill();
      g.restore();
      if (p.t) {
        g.strokeStyle = 'rgba(12,30,8,0.26)'; g.lineWidth = p.t * 2; g.lineCap = 'round';
        g.beginPath(); g.moveTo(p.x, p.z); g.lineTo(p.x + ux * kk * p.h * 0.75, p.z + uz * kk * p.h * 0.75); g.stroke();
      }
      blob(p.x, p.z, (p.t || 0.25) * 3 + 0.7, 0x0c1e08, 0.22);
    }
    // round 26: the course's structures and carts (sceneryCourse), thrown away from this hole's sun
    if (hole.real && SCN.ready && SCN.key === hole.courseKey && SCN.shTris && SCN.shTris.length && SHADOWS.on) {
      if (!SCN.shHole || SCN.shHole.hole !== hole || SCN.shHole.src !== SCN.shTris) {   // this hole's part, in the hole's frame, once
        const T = SCN.shTris, B0 = hole.bounds, mg0 = 120, qq = { x: 0, z: 0 }, o = [];
        for (let i = 0; i < T.length; i += 9) {
          map2hole(hole, T[i], T[i + 1], qq); if (qq.x < B0.minX - mg0 || qq.x > B0.maxX + mg0 || qq.z < B0.minZ - mg0 || qq.z > B0.maxZ + mg0) continue;
          o.push(qq.x, qq.z, T[i + 2]); for (const k of [3, 6]) { map2hole(hole, T[i + k], T[i + k + 1], qq); o.push(qq.x, qq.z, T[i + k + 2]); }
        }
        let hm = 0; for (let i = 2; i < o.length; i += 3) hm = Math.max(hm, o[i]);
        SCN.shHole = { hole, src: SCN.shTris, T: new Float32Array(o), hMax: hm };
      }
      const sk = Math.hypot(sun.x, sun.z) / sy;   // a shadow's reach per metre of height
      paintShadowTris(g, SCN.shHole.T, (x, z, q) => { q[0] = x; q[1] = z; }, -sun.x / sy, -sun.z / sy, (x, z, h) => { const mg = 30 + h * sk; return x > b.minX - mg && x < b.maxX + mg && z > b.minZ - mg && z < b.maxZ + mg; }, 'rgba(22,48,20,0.34)');
    }

    // very light large-scale mottling only (the pixel grain pass is gone: cleaner, less photographic)
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'overlay';
    g.globalAlpha = near ? 0 : 0.08;
    const T = 256 * 9, ox = -rnd() * T, oy = -rnd() * T;
    for (let y = oy; y < ch; y += T) for (let x = ox; x < cw; x += T) g.drawImage(NOISE.mottle, x, y, T, T);
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;

    if (near) return null;
    const tex = new THREE.CanvasTexture(cv);
    tex.flipY = false; tex.anisotropy = maxAniso;
    return tex;
  }

  // bilinear lookups on the mesh grids, for visuals and the landing preview only (physics uses hole.height)
  const HG = { t: null, g: null };
  function gridH(gd, x, z) {
    const fx = (x - gd.x0) / gd.cell, fz = (z - gd.z0) / gd.cell;
    const i = Math.max(0, Math.min(gd.nx - 1, Math.floor(fx))), j = Math.max(0, Math.min(gd.nz - 1, Math.floor(fz)));
    const tx = clamp(fx - i, 0, 1), tz = clamp(fz - j, 0, 1), w = gd.nx + 1, h = gd.h;
    const a = h[j * w + i], b2 = h[j * w + i + 1], c = h[(j + 1) * w + i], d = h[(j + 1) * w + i + 1];
    return (a + (b2 - a) * tx) * (1 - tz) + (c + (d - c) * tx) * tz;
  }
  // visual green relief (round 5, drawing only): h + (relief - 1) * w * (h - pin.y), w = 1 on the green, 0 at the fringe's outer
  // edge (the tint weight), so the cup, the flagstick and the green's edge stay where they are. visOff fades the offset out
  // between reliefFade m above the surface, so a ball in the air never jumps. Physics never sees any of this
  function greenW(hole, x, z) { return 1 - E.smoothstep(1, 1 + hole.fringeW / Math.min(hole.grx, hole.grz), hole.greenQ(x, z)); }
  const reliefOf = (hole) => hole.real ? FEEL.green.reliefReal : FEEL.green.relief;   // round 8: the real greens are already 2-3x as steep
  function hVis(x, z, hole) { const h = hole || G.hole, y = h.height(x, z); return y + (reliefOf(h) - 1) * greenW(h, x, z) * (y - h.pin.y); }
  function visOff(x, z, above) {
    const h = G.hole; if (!h || reliefOf(h) === 1) return 0;
    const w = greenW(h, x, z); if (w <= 0) return 0;
    const F = FEEL.green.reliefFade;
    return (reliefOf(h) - 1) * w * (h.height(x, z) - h.pin.y) * (1 - E.smoothstep(F[0], F[1], Math.max(0, above)));
  }
  function hFast(x, z) {
    const g = HG.g;
    if (g && x > g.x0 && z > g.z0 && x < g.x0 + g.nx * g.cell && z < g.z0 + g.nz * g.cell) return gridH(g, x, z);
    return HG.t ? gridH(HG.t, x, z) : G.hole.height(x, z);
  }
  function buildTerrain(hole, group, tex) {
    const b = hole.bounds, W = b.maxX - b.minX, D = b.maxZ - b.minZ;
    const cell = Math.max(1.5, Math.sqrt(W * D / 72000));
    const nx = Math.ceil(W / cell), nz = Math.ceil(D / cell), NV = (nx + 1) * (nz + 1);
    const pos = new Float32Array(NV * 3), uv = new Float32Array(NV * 2);
    let minH = 1e9;
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
      const x = Math.min(b.minX + i * cell, b.maxX), z = Math.min(b.minZ + j * cell, b.maxZ), k = j * (nx + 1) + i;
      const h = hole.height(x, z); if (h < minH) minH = h;
      pos[k * 3] = x; pos[k * 3 + 1] = h; pos[k * 3 + 2] = z;
      uv[k * 2] = (x - b.minX) / W; uv[k * 2 + 1] = (z - b.minZ) / D;
    }
    const farY = minH - 10;
    const th = new Float32Array(NV); for (let k = 0; k < NV; k++) th[k] = pos[k * 3 + 1];
    HG.t = { x0: b.minX, z0: b.minZ, cell, nx, nz, h: th };
    // the edge drops away (a skirt); round 20: with a course picture round the hole (round 18's estate, 0.8 m under this ground) it
    // only dips under that, so from above the hole's box no longer shows as a dark straight line
    const est = !!(sceneryOf(hole) && sceneryOf(hole).geo), eY = (k) => (est ? pos[k * 3 + 1] - 1.0 : farY);
    for (let i = 0; i <= nx; i++) { pos[i * 3 + 1] = eY(i); const k = nz * (nx + 1) + i; pos[k * 3 + 1] = eY(k); }
    for (let j = 0; j <= nz; j++) { let k = j * (nx + 1); pos[k * 3 + 1] = eY(k); k += nx; pos[k * 3 + 1] = eY(k); }
    const idx = [];
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      if (hole.footQ(b.minX + (i + 0.5) * cell, b.minZ + (j + 0.5) * cell) < 1.25) continue;
      const a = j * (nx + 1) + i, bb = a + 1, c = a + nx + 1, d = c + 1;
      idx.push(a, c, bb, bb, c, d);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    if (!matTerrain.map) matTerrain.needsUpdate = true;
    matTerrain.map = tex;
    // round 19: drawn as about 12 tiles, so the ground out of view is skipped (cullTiles)
    if (CULL.on) { const ms = cullTiles(geo, matTerrain, Math.max(60, Math.sqrt(W * D / 12)), b); for (const m of ms) group.add(m); return { mesh: ms[0], farY, minH }; }
    const mesh = new THREE.Mesh(geo, matTerrain);
    group.add(mesh);
    return { mesh, farY, minH };
  }

  function buildGreen(hole, group, tex) {
    const b = hole.bounds, W = b.maxX - b.minX, D = b.maxZ - b.minZ;
    const R = Math.max(hole.grx0, hole.grz0) * 1.6 + 2, cell = 0.45, n = Math.ceil(2 * R / cell);
    const x0 = hole.green.x - R, z0 = hole.green.z - R, NV = (n + 1) * (n + 1);
    const pos = new Float32Array(NV * 3), uv = new Float32Array(NV * 2);
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
      const x = x0 + i * cell, z = z0 + j * cell, k = j * (n + 1) + i;
      pos[k * 3] = x; pos[k * 3 + 1] = hVis(x, z, hole); pos[k * 3 + 2] = z;   // round 5: drawn with the relief exaggerated
      uv[k * 2] = (x - b.minX) / W; uv[k * 2 + 1] = (z - b.minZ) / D;
    }
    const gh = new Float32Array(NV); for (let k = 0; k < NV; k++) gh[k] = pos[k * 3 + 1];
    HG.g = { x0, z0, cell, nx: n, nz: n, h: gh };
    const idx = [];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      if (hole.footQ(x0 + (i + 0.5) * cell, z0 + (j + 0.5) * cell) > 1.5) continue;
      const a = j * (n + 1) + i, bb = a + 1, c = a + n + 1, d = c + 1;
      idx.push(a, c, bb, bb, c, d);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(idx); geo.computeVertexNormals();
    // height tint weight: 1 on the green, 0 at the fringe's outer edge, so the green's edge still reads and there is no seam
    const qF = 1 + hole.fringeW / Math.min(hole.grx, hole.grz), tw = new Float32Array(NV);
    for (let k = 0; k < NV; k++) tw[k] = 1 - E.smoothstep(1, qF, hole.greenQ(pos[k * 3], pos[k * 3 + 2]));
    geo.setAttribute('tintW', new THREE.BufferAttribute(tw, 1));
    greenTint.uPinY.value = hole.pin.y; greenTint.uTintA.value = FEEL.green.tintA; greenTint.uTintH.value = FEEL.green.tintH; greenTint.uRelief.value = reliefOf(hole);
    if (!matGreen.map) matGreen.needsUpdate = true;
    matGreen.map = tex;
    const mesh = new THREE.Mesh(geo, matGreen);
    mesh.renderOrder = 1;
    group.add(mesh);
    return mesh;
  }

  function buildWater(hole, th, group) {
    matWater.uniforms.shallow.value.setHex(th.water); matWater.uniforms.deep.value.setHex(th.waterDeep);
    matWater.uniforms.skyc.value.setHex(th.fog);
    for (const P of hole.real ? hole.real.water : []) {
      const v2 = []; for (let i = 0; i < P.p.length; i += 2) v2.push(new THREE.Vector2(P.p[i], P.p[i + 1]));
      const tri = THREE.ShapeUtils.triangulateShape(v2, []), pos = [], idx = [];
      for (const v of v2) pos.push(v.x, hole.real.levelAt(P, v.x, v.y), v.y);
      for (const [a, b2, c] of tri) { const A = v2[a], B = v2[b2], C = v2[c]; if ((B.x - A.x) * (C.y - A.y) - (B.y - A.y) * (C.x - A.x) > 0) idx.push(a, c, b2); else idx.push(a, b2, c); }   // facing up
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx);
      const m = new THREE.Mesh(geo, matWater); m.renderOrder = 2; group.add(m);
    }
    for (const pd of hole.ponds) {
      const N = 64, pos = [pd.x, pd.y, pd.z];
      for (let k = 0; k <= N; k++) {
        const a = k / N * Math.PI * 2, u = Math.cos(a) * pd.rx * 1.32, v = Math.sin(a) * pd.rz * 1.32;
        pos.push(pd.x + u * pd.c + v * pd.s, pd.y, pd.z - u * pd.s + v * pd.c);
      }
      const idx = []; for (let k = 1; k <= N; k++) idx.push(0, k + 1, k);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx);
      const m = new THREE.Mesh(geo, matWater); m.renderOrder = 2;
      group.add(m);
    }
  }

  function buildStakes(hole, group) {
    if (hole.real) return;
    const P = [];
    for (let s = hole.fwStart * 0.3; s < hole.len + 40; s += 24) {
      const p = hole.pointAtS(s);
      for (const side of [-1, 1]) {
        const x = p.x + p.nx * hole.obDist * side, z = p.z + p.nz * hole.obDist * side;
        hole.centerInfo(x, z, ci);
        if (Math.abs(ci.d - hole.obDist) < 1.5) P.push([x, hole.height(x, z), z]);
      }
    }
    if (!P.length) return;
    const m = new THREE.InstancedMesh(GEO.stake, matInst, P.length); m.frustumCulled = false;
    P.forEach((q, i) => { _obj.position.set(q[0], q[1], q[2]); _obj.rotation.set(0, 0, 0); _obj.scale.set(1, 1, 1); _obj.updateMatrix(); m.setMatrixAt(i, _obj.matrix); m.setColorAt(i, tmpC.setHex(0xf3f3ee)); });
    group.add(m);
  }

  // distant scenery: a near ring of wooded hills and a far range, both softened by the haze
  function buildBackdrop(hole, th, group, farY) {
    const cx = hole.green.x / 2, cz = hole.green.z / 2;
    // round 18: with a scenery file the real course round the hole, its buildings and the real land to the horizon stand in for the
    // flat disc and the made-up hills; only the sea past the coastline and the trees past the survey are added here
    const S18 = sceneryHole(hole, group, th);
    const R = Math.max(hole.len * 0.55 + 650, 950);
    const nz = E.makeNoise(E.mulberry32(hole.cfg.seed ^ 0x5151));
    const fbm = (a, o) => {
      let v = 0, amp = 0.55, f = 1.6;
      for (let i = 0; i < 4; i++) { v += amp * nz(Math.cos(a) * f + o, Math.sin(a) * f + o * 1.7); amp *= 0.5; f *= 2.3; }
      return clamp(0.5 + v * 0.75, 0, 1);
    };
    // round 11: on the real coasts, which way is the sea (from the survey's ground, or past the coastline in the theme)
    const co = th.coast, toMap = hole.real && hole.real.toMap;
    const pastLine = (L, x, z) => { const m = toMap(x, z), b = L.brg * D2R; return (m[0] - L.e) * Math.sin(b) + (m[1] - L.n) * Math.cos(b) > 0; };
    const seaAt = !co || !toMap ? null : (x, z) => {
      if (co.h != null) return hole.height(x, z) < co.h;   // beyond the survey the edge's height carries on
      for (const L of co.lines) if (pastLine(L, x, z)) return true;
      return false;
    };
    const seaDir = (a, r0, r1) => { let k = 0, n = 0; for (let r = r0; r <= r1; r += (r1 - r0) / 4) { n++; if (seaAt(cx + Math.cos(a) * r, cz + Math.sin(a) * r)) k++; } return k * 2 > n; };
    // round 13.1: the land's height at a point (the disc below, between its rings), so the trees beyond the course stand on it
    let landAt = () => farY + 2, ringAt = null;   // round 29: ringAt, see below
    if (S18) {
      const C = SCN, F = hole.real.frame;
      landAt = (x, z) => { const e = F.oE - x * F.fN + z * F.fE, n = F.oN + x * F.fE + z * F.fN; return C.farMeshH ? C.farMeshH(e, n) : C.ground(e, n); };
    }
    if (seaAt) {   // the ground round the course: sea at the sea's height, land a little under the lowest ground of the hole
      const NA = 96, RR = [0, 200, 400, 600, 800, 1000, 1300, 1700, R + 400], pos = [], cols = [], idx = [], cS = new THREE.Color(th.far), cL = new THREE.Color(th.land || th.far);
      const ylAt = (r, x, z) => (r < 600 ? farY + 2 : Math.max(farY + 2, hole.height(x, z) - 3));
      // round 29: only without a scenery file. With one this ring is never drawn (the far land is), and the trees past the course
      // stood on it, 5 to 10 m above the far land on the coasts (Torrey's flyover opening: crowns hanging in the air). It is kept
      // (ringAt) for which of those trees are planted, so the same ones stand as before
      ringAt = (x, z) => {
        const r = Math.hypot(x - cx, z - cz), a = Math.atan2(z - cz, x - cx); let j = 0; while (j < RR.length - 2 && RR[j + 1] < r) j++;
        const t = clamp((r - RR[j]) / (RR[j + 1] - RR[j]), 0, 1), y0 = ylAt(RR[j], cx + Math.cos(a) * RR[j], cz + Math.sin(a) * RR[j]), y1 = ylAt(RR[j + 1], cx + Math.cos(a) * RR[j + 1], cz + Math.sin(a) * RR[j + 1]);
        return lerp(y0, y1, t);
      };
      if (!S18) landAt = ringAt;
      // round 13.1: the land is no longer one flat colour: broad patches toward the rough's and the hills' colours
      const cR = new THREE.Color(th.rough), cH = new THREE.Color(th.hill), cc = new THREE.Color();
      for (let j = 0; j < RR.length; j++) for (let k = 0; k < NA; k++) {
        const a = k / NA * Math.PI * 2, x = cx + Math.cos(a) * RR[j], z = cz + Math.sin(a) * RR[j], s = j > 0 && seaAt(x, z);
        // land: under the hole near it, then up to the survey's ground (its edge carried on) from 600 m out, so the hills sit on it
        const yl = ylAt(RR[j], x, z);
        const v = nz(x * 0.004 + 7, z * 0.004 - 3), w = nz(x * 0.011 - 2, z * 0.011 + 5);
        if (!s) cc.copy(cL).lerp(cR, clamp(0.35 + 0.6 * v, 0, 0.8)).lerp(cH, clamp(0.25 * w, 0, 0.25));
        pos.push(x, s ? co.y - (co.lines ? 1.5 : 0.3) : yl, z); const c = s ? cS : cc; cols.push(c.r, c.g, c.b);
      }
      for (let j = 0; j < RR.length - 1; j++) for (let k = 0; k < NA; k++) { const a = j * NA + k, b2 = j * NA + (k + 1) % NA; idx.push(a, b2, a + NA, b2, b2 + NA, a + NA); }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
      g.setIndex(idx); g.computeVertexNormals();
      if (!S18) group.add(new THREE.Mesh(g, matBack)); else g.dispose();
      // the open sea past each coastline: the course's water surface, out to the haze
      for (const [li, L] of (co.lines || []).entries()) {
        const ring = []; for (let k = 0; k < 128; k++) { const a = k / 128 * Math.PI * 2; ring.push([cx + Math.cos(a) * 4800, cz + Math.sin(a) * 4800]); }
        const inS = (p) => pastLine(L, p[0], p[1]), P = [];
        for (let k = 0; k < ring.length; k++) {   // the circle cut by the coastline (one edge)
          const A = ring[k], B = ring[(k + 1) % ring.length], a = inS(A), b = inS(B);
          if (a) P.push(A);
          if (a !== b) { let lo = 0, hi = 1; for (let it = 0; it < 30; it++) { const t = (lo + hi) / 2, q = [lerp(A[0], B[0], t), lerp(A[1], B[1], t)]; if (inS(q) === a) lo = t; else hi = t; } P.push([lerp(A[0], B[0], lo), lerp(A[1], B[1], lo)]); }
        }
        if (P.length < 3) continue;
        const v2 = P.map((p) => new THREE.Vector2(p[0], p[1])), tri = THREE.ShapeUtils.triangulateShape(v2, []), pos2 = [], idx2 = [];
        for (const v of v2) pos2.push(v.x, co.y - 0.02 * li, v.y);
        for (const [a, b2, c] of tri) { const A = v2[a], B = v2[b2], C = v2[c]; if ((B.x - A.x) * (C.y - A.y) - (B.y - A.y) * (C.x - A.x) > 0) idx2.push(a, c, b2); else idx2.push(a, b2, c); }
        const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(pos2, 3)); sg.setIndex(idx2);
        if (co.haze != null) matSea.uniforms.uFogK.value = co.haze;   // gate fix: a sea that reads to the horizon (matSea)
        const sm = new THREE.Mesh(sg, co.haze != null ? matSea : matWater); sm.renderOrder = 2; group.add(sm);
      }
    } else if (!S18) {
      const N = 64, pos = [cx, farY + 2, cz], cols = [];
      tmpC.setHex(th.far); cols.push(tmpC.r, tmpC.g, tmpC.b);
      for (let k = 0; k <= N; k++) { const a = k / N * Math.PI * 2; pos.push(cx + Math.cos(a) * (R + 400), farY + 2, cz + Math.sin(a) * (R + 400)); cols.push(tmpC.r, tmpC.g, tmpC.b); }
      const idx = []; for (let k = 1; k <= N; k++) idx.push(0, k + 1, k);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
      g.setIndex(idx); g.computeVertexNormals();
      group.add(new THREE.Mesh(g, matBack));
    }
    const ring = (r0, depth, hfn, cLo, cHi, snowAt, base) => {   // round 11: base(a), the ring's foot at that bearing (else farY)
      const N = 240, pos = [], cols = [], idx = [];
      const lo = new THREE.Color(cLo), hi = new THREE.Color(cHi), snow = new THREE.Color(0xf2f4f7), c = new THREE.Color();
      for (let k = 0; k <= N; k++) {
        const a = k / N * Math.PI * 2, h = hfn(a), ca = Math.cos(a), sa = Math.sin(a);
        const rows = [[0, 0], [0.45, 0.82], [1, 1]];
        for (const [fr, fh] of rows) {
          const r = r0 + depth * fr, y = (base ? base(a) : farY) + h * fh;
          pos.push(cx + ca * r, y, cz + sa * r);
          c.copy(lo).lerp(hi, fh * clamp(h / 60, 0.3, 1));
          if (snowAt && h * fh > snowAt) c.lerp(snow, clamp((h * fh - snowAt) / 40, 0, 1));
          cols.push(c.r, c.g, c.b);
        }
      }
      for (let k = 0; k < N; k++) for (let r = 0; r < 2; r++) {
        const a = k * 3 + r, b2 = a + 3;
        idx.push(a, a + 1, b2, b2, a + 1, b2 + 1);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
      g.setIndex(idx); g.computeVertexNormals();
      group.add(new THREE.Mesh(g, matBack));
    };
    // round 10: low-poly mountains: peaks as faceted cones round the horizon, each face one colour, snow above a ragged line
    const range = (r0, n, hLo, hHi, wK, cLo, cHi, snowAt, sd) => {
      const rnd = E.mulberry32(hole.cfg.seed ^ sd), pos = [], cols = [], lo = new THREE.Color(cLo), hi = new THREE.Color(cHi), sn = new THREE.Color(0xf7fbff), c = new THREE.Color();
      for (let q = 0; q < n; q++) {
        const a = (q + rnd() * 0.8) / n * 6.2832, h = lerp(hLo, hHi, Math.pow(rnd(), 1.5)), w = h * (wK + rnd() * 0.5), px = cx + Math.cos(a) * r0, pz = cz + Math.sin(a) * r0, M = 9, L = [], ph = rnd() * 6;
        const lv = [[1, 0], [0.62, 0.34], [0.27, 0.7]];
        for (const [k, f] of lv) { const row = []; for (let m = 0; m < M; m++) { const b = ph + m / M * 6.2832, j = 0.78 + rnd() * 0.44; row.push([px + Math.cos(b) * w * k * j, farY + h * (f ? f * (0.88 + rnd() * 0.24) : 0) - (f ? 0 : 6), pz + Math.sin(b) * w * k * j]); } L.push(row); }
        const top = [px, farY + h, pz], shade = 0.95 + rnd() * 0.1;
        const tri = (A, B, C) => { const y = (A[1] + B[1] + C[1]) / 3 - farY; pos.push(...A, ...B, ...C); if (snowAt && y > snowAt * (0.85 + rnd() * 0.3)) c.copy(sn); else c.copy(lo).lerp(hi, clamp(y / hHi * 1.6, 0, 1)).multiplyScalar(shade * (0.94 + rnd() * 0.12)); for (let i = 0; i < 3; i++) cols.push(c.r, c.g, c.b); };
        for (let m = 0; m < M; m++) { const u = (m + 1) % M; for (let l = 0; l < 2; l++) { tri(L[l][m], L[l + 1][m], L[l][u]); tri(L[l][u], L[l + 1][m], L[l + 1][u]); } tri(L[2][m], top, L[2][u]); }
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3)); g.computeVertexNormals();
      group.add(new THREE.Mesh(g, matPeak));
    };
    // round 10: a skyline of conifers: overlapping spires, light at the tips
    const spires = (r0, n, hLo, hHi, col, sd) => {
      const rnd = E.mulberry32(hole.cfg.seed ^ sd), pos = [], cols = [], c = new THREE.Color(col);
      for (let q = 0; q < n; q++) {
        const a = (q + rnd() * 0.9) / n * 6.2832, r = r0 + rnd() * 40, h = lerp(hLo, hHi, rnd()), w = h * 0.2 / r, k = 0.86 + rnd() * 0.28;
        for (let l = 0; l < 3; l++) { const y0 = farY + h * [0, 0.34, 0.62][l], y1 = farY + h * [0.56, 0.82, 1][l], ww = w * [1, 0.74, 0.46][l]; for (const [da, y, m] of [[-ww, y0, 0.74], [0, y1, 1.12], [ww, y0, 0.86]]) { pos.push(cx + Math.cos(a + da) * r, y, cz + Math.sin(a + da) * r); cols.push(c.r * k * m, c.g * k * m, c.b * k * m); } }
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3)); g.computeVertexNormals();
      group.add(new THREE.Mesh(g, matFar));
    };
    const st = S18 ? 'scenery18' : th.style;
    if (st === 'scenery18') { /* round 18: the real land is drawn (farLandBuild) */ }
    else if (st === 'links') {
      const sea = (a) => Math.cos(a - 0.6) > 0.15;
      ring(R * 0.8, 60, (a) => (sea(a) ? 0 : 10 + fbm(a, 3) * 32), th.hill, th.ridgeTop);
      ring(R, 80, (a) => (sea(a) ? 0 : 25 + fbm(a, 9) * 60), th.hill2, th.hill2);
    } else if (st === 'desert') {
      ring(R * 0.78, 50, (a) => 12 + Math.floor(fbm(a, 3) * 4) / 4 * 70, th.hill, th.ridgeTop);
      ring(R, 70, (a) => 40 + Math.floor(fbm(a, 7) * 5) / 5 * 150, th.hill2, th.ridgeTop);
    } else if (st === 'augusta') {   // round 8: flat country: a low line of pines all round, no hills
      ring(R * 0.5, 40, (a) => 10 + fbm(a, 3) * 6, th.far, th.hill);
      spires(R * 0.5, 460, 24, 44, 0x5fa552, 0x71);
      spires(R * 0.72, 420, 40, 64, 0x86bb84, 0x72);
    } else if (st === 'coast') {   // round 11: the real coast: no ring on the sea side; low hills inland, standing on the survey's ground
      const landY = (a) => Math.min(hole.height(cx + Math.cos(a) * R * 0.8, cz + Math.sin(a) * R * 0.8), hole.height(cx + Math.cos(a) * (R * 0.8 + 60), cz + Math.sin(a) * (R * 0.8 + 60))) - 5;
      const sea = []; for (let k = 0; k <= 240; k++) sea.push(seaDir(k / 240 * Math.PI * 2, R * 0.5, R * 1.1));
      const seaA = (a) => sea[Math.round(((a % 6.2832) + 6.2832) % 6.2832 / 6.2832 * 240)];
      const HH = th.hillH || [14, 36];
      ring(R * 0.8, 60, (a) => (seaA(a) ? 0 : HH[0] + fbm(a, 3) * HH[1]), th.hill, th.ridgeTop, 0, (a) => (seaA(a) ? co.y - 3 : Math.max(farY, landY(a))));
    } else if (st === 'florida') {   // round 11: flat and wooded: low tree lines all round
      ring(R * 0.5, 40, (a) => 6 + fbm(a, 3) * 5, th.far, th.hill);
      spires(R * 0.5, 420, 18, 32, 0x5d8f4c, 0x81);
      spires(R * 0.72, 380, 26, 42, 0x7fa98a, 0x82);
    } else if (st === 'tennessee') {   // round 13: Middle Tennessee: rolling wooded hills all round, a softer blue ridge behind, no peaks
      ring(R * 0.62, 50, (a) => 12 + fbm(a, 3) * 22, th.far, th.hill);
      spires(R * 0.62, 420, 18, 34, 0x4f8a44, 0x91);
      ring(R * 0.95, 80, (a) => 30 + fbm(a, 7) * 40, th.hill2, th.hill2);
    } else if (st === 'chaparral') {   // round 13: inland San Diego: tan hills near, blue-grey ranges further out, no snow
      ring(R * 0.78, 60, (a) => 18 + fbm(a, 3) * 42, th.hill, th.ridgeTop);
      range(R * 1.15, 23, 70, 160, 1.1, 0x9a9f8e, 0xa3adba, 1e9, 0x93);
    } else if (st === 'forest') {
      ring(R * 0.78, 60, (a) => 30 + fbm(a, 3) * 55, th.far, th.hill);
      range(R * 1.12, 26, 135, 300, 0.95, 0x8a9f70, 0x9aacba, 120, 0x77);
      spires(R * 0.76, 420, 26, 48, th.far, 0x73);
    } else {
      ring(R * 0.78, 60, (a) => 22 + fbm(a, 3) * 48, th.far, th.hill);
      range(R * 1.15, 23, 120, 265, 1.0, 0x8ba56f, 0x98abb8, 112, 0x78);
      spires(R * 0.74, 380, 22, 42, th.far, 0x74);
    }
    if (hole.real && (th.backTrees || S18)) scatterBeyond(hole, th, group, cx, cz, R, seaAt, landAt, nz, S18, S18 ? ringAt : null);
  }
  // round 13.1: past the edge of the course the land was bare and flat to the horizon. Clumps of low-poly trees (or, on a links,
  // gorse) are scattered over it, thicker where a noise field says so, out to about 1.2 km: two instanced meshes, a few thousand
  // triangles. Never on the sea, never inside the hole's own ground
  const BACK_TPL = {
    blob: new THREE.IcosahedronGeometry(0.5, 0).translate(0, 0.5, 0),
    cone: new THREE.ConeGeometry(0.5, 1, 7).translate(0, 0.5, 0),
  };
  SHARED.add(BACK_TPL.blob); SHARED.add(BACK_TPL.cone);
  const matBackTree = new THREE.MeshLambertMaterial({ color: 0xffffff });
  // round 20: the trees past the course hazed like the far land behind them (farLandBuild hazes from fogNear to 1.6 fogFar, at most
  // 85%; these from 0.6 fogNear, 90% by fogFar, so they melt into it), not the scene's fog, which turned the far ones pale grey-white spikes
  const FAR_FOG = '#ifdef USE_FOG\n  float fogFactor = clamp((fogDepth - fogNear * 0.6) / (fogFar - fogNear * 0.6), 0.0, 0.9);\n  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, fogFactor);\n#endif';
  matBackTree.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <fog_fragment>', FAR_FOG); };
  matBackTree.customProgramCacheKey = () => 'backtree20';
  // round 29: wasAt, the ground the trees on a coast used to be planted on (buildBackdrop's ring): it still decides where they go and
  // which were wholly under the land (those stay unplanted, so the skyline is the one Taylor has seen); landAt is what is drawn
  function scatterBeyond(hole, th, group, cx, cz, R, seaAt, landAt, nz, S18, wasAt) {
    const oldAt = wasAt || landAt, none = { blob: [], cone: [], stick: [] }, seen = (x, z, hgt) => !wasAt || wasAt(x, z) - 0.8 + hgt * 0.93 > landAt(x, z);
    const SB = S18 && SCN.S && SCN.S.backTrees, BT0 = th.backTrees || { n: 900, pine: 0.3, h: [10, 18], clump: -0.2 };
    // round 18: the scenery file's trees past the course (its kits' shares: the cone-shaped ones as cones), only outside the survey
    const BT = SB ? { n: Math.round((SB.n || BT0.n) * (sceneryLight() ? 0.5 : 1)), h: SB.h || BT0.h, clump: SB.clump != null ? SB.clump : BT0.clump, pine: (SB.kits || []).reduce((a, k) => a + (/cedar|pine-cone|pine-tall/.test(k.kit) ? k.share || 0 : 0), 0) } : BT0;
    const fol = SB && SB.kits ? [].concat(...SB.kits.map((k) => (k.foliage || []).map((c) => hexN(c)))) : null;
    const b = hole.bounds, pad = 18, rnd = E.mulberry32(hole.cfg.seed ^ 0x7e57), r1 = S18 ? 1900 : Math.min(R * 0.85, 1250), F = hole.real.frame;
    const inHole = S18 ? (x, z) => SCN.GR.inSurvey(F.oE - x * F.fN + z * F.fE, F.oN + x * F.fE + z * F.fN, -12) : (x, z) => x > b.minX - pad && x < b.maxX + pad && z > b.minZ - pad && z < b.maxZ + pad;
    const PT = { blob: [], cone: [], stick: [] }, WM = S18 ? woodsMaskAt(SCN.S) : null;
    for (let tries = 0, n = 0; tries < BT.n * 6 && n < BT.n; tries++) {
      const a = rnd() * 6.2832, r = Math.sqrt(lerp(0.0, 1, rnd())) * r1, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
      const wm = WM ? WM(F.oE - x * F.fN + z * F.fE, F.oN + x * F.fE + z * F.fN) : -1;   // round 20: the real woods near the survey
      if (inHole(x, z) || (wm === 0 && rnd() < 0.9) || (wm < 0 && nz(x * 0.008 + 11, z * 0.008 - 4) < BT.clump)) continue;
      if (seaAt && seaAt(x, z)) continue;
      if (S18) { const e = F.oE - x * F.fN + z * F.fE, n = F.oN + x * F.fE + z * F.fN; if (SCN.GR.seaAtFar(e, n) || (th.coast && oldAt(x, z) < (th.coast.y || 0) + 4)) continue; }
      if (SB && SB.kits && SB.kits.length) {   // round 20: each tree its own kit and colours; tall pines as a crown on a trunk, not a spike
        let u = rnd(), K = SB.kits[0]; for (const q of SB.kits) { u -= q.share || 0; if (u <= 0) { K = q; break; } }
        const kit = K.kit || 'oak-round', hgt = lerp(BT.h[0], BT.h[1], rnd()), cs = K.foliage && K.foliage.length ? K.foliage.map((c) => hexN(c)) : th.leaves, y0 = Math.min(landAt(x, z), oldAt(x, z)) - 0.8;   // round 29: down onto the land drawn where it stood above it; one sunk into it as before stays (the skyline Taylor has seen)
        let c = cs[(rnd() * cs.length) | 0]; if (K.bloom && rnd() < 0.5) c = farBloom(c, hexN(K.bloom));
        const sh = 0.85 + rnd() * 0.25, rot = rnd() * 6.28, P = seen(x, z, hgt) ? PT : none;   // round 29
        if (/cedar|pine-cone|cypress-column/.test(kit)) P.cone.push([x, y0, z, hgt * 0.5, hgt, rot, c, sh]);
        else if ((kit === 'pine-tall' || /palm/.test(kit)) && r < 750) { const cw = hgt * (kit === 'pine-tall' ? 0.4 : 0.3), ch = hgt * (kit === 'pine-tall' ? 0.5 : 0.3); P.blob.push([x, y0 + hgt - ch, z, cw, ch, rot, c, sh]); P.stick.push([x, y0, z, 0.45, hgt - ch * 0.6, 0, hexN(K.trunk, th.trunk || 0x5a4a3c), 1]); }
        else if (kit === 'pine-tall' || /palm/.test(kit)) P.blob.push([x, y0 + hgt * 0.15, z, hgt * 0.42, hgt * 0.85, rot, c, sh]);   // far off: the crowns and the trunks' shade as one
        else if (r < 600) { const ch = hgt * 0.68; P.blob.push([x, y0 + hgt * 0.27, z, hgt * lerp(0.7, 1.05, rnd()), ch, rot, c, sh]); P.stick.push([x, y0, z, 0.4, hgt * 0.27 + ch * 0.4, 0, hexN(K.trunk, th.trunk || 0x5a4a3c), 1]); }   // round 29: a crown on a trunk, not a ball hung over the ground (Torrey's flyover)
        else P.blob.push([x, y0 - hgt * 0.12, z, hgt * lerp(0.7, 1.05, rnd()), hgt, rot, c, sh]);   // round 29: far off, set into the ground a little so it meets it
        n++; continue;
      }
      const pine = rnd() < BT.pine, hgt = pine ? lerp(BT.h[0], BT.h[1], rnd()) * 1.3 : lerp(BT.h[0], BT.h[1], rnd()), w = hgt * (pine ? 0.42 : lerp(0.7, 1.1, rnd()));
      const cols = fol && fol.length ? fol : pine ? th.pine : th.leaves, c = cols[(rnd() * cols.length) | 0];
      (seen(x, z, hgt) ? PT : none)[pine ? 'cone' : 'blob'].push([x, Math.min(landAt(x, z), oldAt(x, z)) - 0.8, z, w, hgt, rnd() * 6.28, c, 0.85 + rnd() * 0.25]); n++;
    }
    for (const k of ['blob', 'cone', 'stick']) {
      const L = PT[k]; if (!L.length) continue;
      const m = new THREE.InstancedMesh(k === 'stick' ? FAR_TPL.stick : BACK_TPL[k], matBackTree, L.length); m.frustumCulled = false;
      L.forEach((q, i) => {
        _obj.position.set(q[0], q[1], q[2]); _obj.rotation.set(0, q[5], 0); _obj.scale.set(q[3], q[4], q[3]); _obj.updateMatrix(); m.setMatrixAt(i, _obj.matrix);
        tmpC.setHex(q[6]).multiplyScalar(q[7]); m.setColorAt(i, tmpC);
      });
      m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true;
      group.add(cullInst(m));   // round 19
    }
  }

