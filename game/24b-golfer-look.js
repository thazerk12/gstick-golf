  /* =================== round 37: your golfer (the locker room) ===================
     Taylor (Dec 29): "customize your golfer, where you can like change the shirt color, pants color, hat, no hat, hat color, shoe
     color, and then belt color if the shirt's going to be tucked in"; "Why can't we put the golfer custom stuff in beta 1? I also
     would like any cutscene to reflect the current outfit." He picked the locker room design (beta2/customizer/A2-*.png in the
     project folder): your golfer on a hitting mat against a brown wall, drag to turn, tabs Shirt / Pants / Hat / Shoes, "Tucked in"
     on the Shirt tab with the belt colours under it, hat styles as little heads.
     - The look lives in save.look (old saves have none and keep today's look, LOOK_DEF = the old CUT_YOU). It is written only when
       you change something, through persist(), so Developer mode's test save keeps its own (D-017).
     - Every place that draws you reads CUT_YOU (17-cutscenes.js): every cutscene and the jacket, and the tour screen's badge
       (23b-tour-home.js). lookApply() changes CUT_YOU in place, so nothing else needed to change. Untucked: the belt band takes the
       shirt's colour, so the shirt reads as hanging over the waist (no change to the figure code).
     - The golfer here is the game's own figure (cutFigure, the idle stance), drawn flat-shaded on a 2D canvas: no second WebGL
       context, and it costs nothing while the screen is shut.
     - Ways in: the shirt button in the clubhouse menu's top bar, and "Your golfer" at the top of My Bag. */
  const LOOK_PAL = {
    shirt: [[0xF4F1EA, 'White'], [0x13221A, 'Black'], [0x24395E, 'Navy'], [0x3B6FA8, 'Blue'], [0xA9C8E6, 'Light blue'], [0x3F8F4E, 'Green'], [0x1C6B44, 'Dark green'], [0xC8102E, 'Red'], [0xEAA6B8, 'Pink'], [0xF0D36A, 'Yellow'], [0xEE8A6E, 'Coral'], [0x7A5AA6, 'Purple']],
    pants: [[0xC8B48A, 'Khaki'], [0xF4F1EA, 'White'], [0x2B3550, 'Navy'], [0x141414, 'Black'], [0x80848A, 'Grey'], [0x6F7348, 'Olive'], [0xB79C74, 'Tan'], [0x1C6B44, 'Green']],
    hatCol: [[0xFFFFFF, 'White'], [0x13221A, 'Black'], [0x24395E, 'Navy'], [0xC8102E, 'Red'], [0x1C6B44, 'Green'], [0xF07A1E, 'Orange'], [0xA9C8E6, 'Light blue'], [0xB79C74, 'Tan']],
    shoes: [[0xFFFFFF, 'White'], [0x13221A, 'Black'], [0x6B3F24, 'Brown'], [0x80848A, 'Grey'], [0x24395E, 'Navy'], [0xC8102E, 'Red']],
    belt: [[0x3A2B22, 'Brown'], [0x13221A, 'Black'], [0xF4F1EA, 'White'], [0x80848A, 'Grey'], [0x24395E, 'Navy'], [0xB79C74, 'Tan']],
  };
  const LOOK_HATS = [['none', 'No hat'], ['cap', 'Cap'], ['flat', 'Flat bill'], ['visor', 'Visor']];
  const LOOK_DEF = { shirt: CUT_YOU.col.shirt, pants: CUT_YOU.col.pants, hat: CUT_YOU.hat || 'none', hatCol: CUT_YOU.col.hat, shoes: CUT_YOU.col.shoes, belt: CUT_YOU.col.belt, tucked: true };
  // a stored look, checked item by item: anything unknown falls back to today's look
  function lookOf(raw) {
    const L = Object.assign({}, LOOK_DEF);
    if (raw && typeof raw === 'object') {
      for (const k of ['shirt', 'pants', 'hatCol', 'shoes', 'belt']) if (LOOK_PAL[k].some((p) => p[0] === raw[k])) L[k] = raw[k];
      if (LOOK_HATS.some((h) => h[0] === raw.hat)) L.hat = raw.hat;
      if (typeof raw.tucked === 'boolean') L.tucked = raw.tucked;
    }
    return L;
  }
  // the figure's own description of a look (what cutFigure takes)
  function lookFig(L, hat) {
    const h = hat || L.hat;
    return { w: 1, h: 1, belly: 1, hat: h === 'none' ? null : h, col: Object.assign({}, CUT_YOU.col, { shirt: L.shirt, pants: L.pants, hat: L.hatCol, shoes: L.shoes, belt: L.tucked ? L.belt : L.shirt }) };
  }
  function lookApply(L) {
    const f = lookFig(L);
    CUT_YOU.hat = f.hat; Object.assign(CUT_YOU.col, f.col);
  }
  let LOOK = lookOf(save.look);
  lookApply(LOOK);
  const lookHex = (n) => '#' + (n >>> 0).toString(16).padStart(6, '0');

  /* ---- drawing the golfer: the game's figure, posed in its idle stance, projected and painted far to near ---- */
  const GK_IDLE = (() => { const A = new Float32Array(33); A[3] = 0.02; A[11] = 0.08; A[12] = -0.12; A[17] = -0.08; A[18] = -0.12; return A; })();   // the cutscenes' idle stance at rest (its own copy, so new posing code elsewhere can't move it)
  const _gkV = new THREE.Vector3();
  function gkTris(fig) {
    const f = cutFigure(fig), out = [];
    try {
      for (let k = 0; k < 11; k++) f.bones[k].rotation.set(GK_IDLE[k * 3], GK_IDLE[k * 3 + 1], GK_IDLE[k * 3 + 2]);
      f.root.updateMatrixWorld(true);
      f.bones.forEach((g) => g.children.forEach((m) => {
        if (!m.isMesh || !m.geometry || !m.visible || !m.geometry.attributes || !m.geometry.attributes.color) return;
        let P = m.geometry.attributes.position.array, C = m.geometry.attributes.color.array;
        const ix = m.geometry.index && m.geometry.index.array;
        if (ix) { const P2 = new Float32Array(ix.length * 3), C2 = new Float32Array(ix.length * 3); for (let k = 0; k < ix.length; k++) for (let q = 0; q < 3; q++) { P2[k * 3 + q] = P[ix[k] * 3 + q]; C2[k * 3 + q] = C[ix[k] * 3 + q]; } P = P2; C = C2; }   // shared corners (if the figure code ever indexes them)
        for (let i = 0; i < P.length; i += 9) {
          const t = new Float32Array(12);
          for (let v = 0; v < 3; v++) { _gkV.set(P[i + v * 3], P[i + v * 3 + 1], P[i + v * 3 + 2]).applyMatrix4(m.matrixWorld); t[v * 3] = _gkV.x; t[v * 3 + 1] = _gkV.y; t[v * 3 + 2] = _gkV.z; }
          t[9] = C[i]; t[10] = C[i + 1]; t[11] = C[i + 2]; out.push(t);
        }
      }));
    } finally { for (const g of f.geos) g.dispose(); }
    return out;
  }
  // a camera: eye on +z looking at (0, ty, 0), elev radians above it, fov in degrees over the canvas height
  function gkCam(w, h, dist, ty, elev, fov) {
    const ey = ty + Math.sin(elev) * dist, ez = Math.cos(elev) * dist;
    let fx = 0, fy = ty - ey, fz = -ez; const fl = Math.hypot(fy, fz); fy /= fl; fz /= fl;
    const ux = 0, uy = -fz, uz = fy;   // up = right x forward, right = (1, 0, 0)
    const foc = (h / 2) / Math.tan(fov * Math.PI / 360);
    return { proj(x, y, z) { const qx = x, qy = y - ey, qz = z - ez, d = qy * fy + qz * fz; return [w / 2 + qx * foc / d, h / 2 - (qy * uy + qz * uz) * foc / d, d]; }, ex: 0, ey, ez, foc, fx, fy, fz, ux };
  }
  const GK_SUN = (() => { const l = Math.hypot(-0.45, 0.75, 0.55); return [-0.45 / l, 0.75 / l, 0.55 / l]; })();
  // painted with a depth buffer, pixel by pixel, over whatever the canvas already holds (the room): sorting whole triangles lets
  // hair show through a face (the dark mark Taylor saw on the figures, F-061), a depth buffer can't
  let GK_Z = null;   // the depth buffer, kept between paints
  function gkPaint(x, tris, cam, yaw, dy) {
    const W = x.canvas.width, H = x.canvas.height, cy = Math.cos(yaw), sy = Math.sin(yaw), list = [];
    let bx0 = W, by0 = H, bx1 = 0, by1 = 0;
    for (const t of tris) {
      const p = [];
      for (let v = 0; v < 3; v++) { const X = t[v * 3], Y = t[v * 3 + 1] + (dy || 0), Z = t[v * 3 + 2]; p.push(X * cy + Z * sy, Y, -X * sy + Z * cy); }
      const ax = p[3] - p[0], ay = p[4] - p[1], az = p[5] - p[2], bx = p[6] - p[0], by = p[7] - p[1], bz = p[8] - p[2];
      let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx; const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
      const mx = (p[0] + p[3] + p[6]) / 3, my = (p[1] + p[4] + p[7]) / 3, mz = (p[2] + p[5] + p[8]) / 3;
      if (nx * (0 - mx) + ny * (cam.ey - my) + nz * (cam.ez - mz) < 0) { nx = -nx; ny = -ny; nz = -nz; }
      const sh = 0.64 + 0.2 * ny + 0.5 * Math.max(0, nx * GK_SUN[0] + ny * GK_SUN[1] + nz * GK_SUN[2]);
      const A = cam.proj(p[0], p[1], p[2]), B = cam.proj(p[3], p[4], p[5]), C = cam.proj(p[6], p[7], p[8]);
      if (A[2] <= 0 || B[2] <= 0 || C[2] <= 0) continue;
      list.push([A, B, C, Math.min(255, Math.round(t[9] * sh * 255)), Math.min(255, Math.round(t[10] * sh * 255)), Math.min(255, Math.round(t[11] * sh * 255))]);
      bx0 = Math.min(bx0, A[0], B[0], C[0]); by0 = Math.min(by0, A[1], B[1], C[1]); bx1 = Math.max(bx1, A[0], B[0], C[0]); by1 = Math.max(by1, A[1], B[1], C[1]);
    }
    const X0 = Math.max(0, Math.floor(bx0) - 1), Y0 = Math.max(0, Math.floor(by0) - 1), X1 = Math.min(W, Math.ceil(bx1) + 2), Y1 = Math.min(H, Math.ceil(by1) + 2);
    const RW = X1 - X0, RH = Y1 - Y0; if (RW <= 0 || RH <= 0) return;
    let img; try { img = x.getImageData(X0, Y0, RW, RH); } catch (e) { return; }
    if (!GK_Z || GK_Z.length < RW * RH) GK_Z = new Float32Array(RW * RH); const D = img.data, Z = GK_Z; Z.fill(1e9, 0, RW * RH);
    for (const [A, B, C, r, g, b] of list) {
      const area = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]); if (Math.abs(area) < 1e-6) continue;
      const ia = 1 / area, i0 = Math.max(X0, Math.floor(Math.min(A[0], B[0], C[0]))), i1 = Math.min(X1 - 1, Math.ceil(Math.max(A[0], B[0], C[0])));
      const j0 = Math.max(Y0, Math.floor(Math.min(A[1], B[1], C[1]))), j1 = Math.min(Y1 - 1, Math.ceil(Math.max(A[1], B[1], C[1])));
      // a third of a pixel of slack on each edge so neighbouring triangles meet with no seam
      const aa = Math.abs(ia), e0 = -0.35 * aa * Math.hypot(C[0] - B[0], C[1] - B[1]), e1 = -0.35 * aa * Math.hypot(A[0] - C[0], A[1] - C[1]), e2 = -0.35 * aa * Math.hypot(B[0] - A[0], B[1] - A[1]);
      for (let j = j0; j <= j1; j++) {
        const py = j + 0.5; let o = (j - Y0) * RW + (i0 - X0);
        for (let i = i0; i <= i1; i++, o++) {
          const px = i + 0.5;
          const w0 = ((B[0] - px) * (C[1] - py) - (B[1] - py) * (C[0] - px)) * ia, w1 = ((C[0] - px) * (A[1] - py) - (C[1] - py) * (A[0] - px)) * ia, w2 = 1 - w0 - w1;
          if (w0 < e0 || w1 < e1 || w2 < e2) continue;
          const z = w0 * A[2] + w1 * B[2] + w2 * C[2]; if (z >= Z[o]) continue;
          Z[o] = z; const k = o * 4; D[k] = r; D[k + 1] = g; D[k + 2] = b; D[k + 3] = 255;
        }
      }
    }
    x.putImageData(img, X0, Y0);
  }
  // the room: brown wall, baseboard, dark wood floor, a hitting mat that stays put, soft shadows under the golfer
  const GK_MAT = { X: 0.62, Z: 0.48, b: 0.045, h: 0.025 };
  function gkPoly(x, cam, pts, fill) { x.fillStyle = fill; x.beginPath(); pts.forEach((p, i) => { const s = cam.proj(p[0], p[1], p[2]); if (i) x.lineTo(s[0], s[1]); else x.moveTo(s[0], s[1]); }); x.closePath(); x.fill(); }
  function gkSoft(x, cam, cx, cz, rx, rz, a) {   // a soft round shadow on the mat, flattened by the view
    const c = cam.proj(cx, GK_MAT.h + 0.003, cz), e = cam.proj(cx + rx, GK_MAT.h + 0.003, cz), f = cam.proj(cx, GK_MAT.h + 0.003, cz + rz);
    const sx = Math.max(1, Math.abs(e[0] - c[0])), sz = Math.max(1, Math.abs(f[1] - c[1]));
    x.save(); x.translate(c[0], c[1]); x.scale(1, sz / sx);
    const g = x.createRadialGradient(0, 0, 0, 0, 0, sx); g.addColorStop(0, 'rgba(0,0,0,' + a + ')'); g.addColorStop(0.55, 'rgba(0,0,0,' + (a * 0.55) + ')'); g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g; x.beginPath(); x.arc(0, 0, sx, 0, Math.PI * 2); x.fill(); x.restore();
  }
  function gkRoom(x, w, h, cam) {
    const wall = x.createLinearGradient(0, 0, 0, h); wall.addColorStop(0, '#6a4128'); wall.addColorStop(1, '#4a2b19');
    x.fillStyle = wall; x.fillRect(0, 0, w, h);
    const base = cam.proj(0, 0, -1.2)[1], top = cam.proj(0, 0.14, -1.2)[1];
    x.fillStyle = '#2e1a0e'; x.fillRect(0, top, w, base - top + 1); x.fillStyle = '#7a4f31'; x.fillRect(0, top - 2, w, 3);
    const fl = x.createLinearGradient(0, base, 0, h); fl.addColorStop(0, '#2a190c'); fl.addColorStop(1, '#3a2414');
    x.fillStyle = fl; x.fillRect(0, base, w, h - base);
    const { X, Z, b, h: mh } = GK_MAT;
    // the mat's own shadow on the floor, then its rubber edge, its sides and the turf, in mown stripes
    { const c = cam.proj(0, 0, 0.02), e = cam.proj(X + 0.14, 0, 0.02), f = cam.proj(0, 0, Z + 0.12); const sx = Math.abs(e[0] - c[0]), sz = Math.abs(f[1] - c[1]);
      x.save(); x.translate(c[0], c[1]); x.scale(1, sz / sx); const g = x.createRadialGradient(0, 0, sx * 0.55, 0, 0, sx); g.addColorStop(0, 'rgba(0,0,0,0.45)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.beginPath(); x.arc(0, 0, sx, 0, Math.PI * 2); x.fill(); x.restore(); }
    gkPoly(x, cam, [[-X, 0, Z], [X, 0, Z], [X, mh, Z], [-X, mh, Z]], '#0d0f0d');
    gkPoly(x, cam, [[-X, mh, Z], [X, mh, Z], [X, mh, -Z], [-X, mh, -Z]], '#1d201c');
    const n = 8, z0 = -Z + b, dz = 2 * (Z - b) / n;
    for (let i = 0; i < n; i++) gkPoly(x, cam, [[-X + b, mh, z0 + (i + 1) * dz], [X - b, mh, z0 + (i + 1) * dz], [X - b, mh, z0 + i * dz], [-X + b, mh, z0 + i * dz]], i % 2 ? '#56913f' : '#4d8738');
  }

  /* ---- the screen ---- */
  const GK = { heads: {}, want: false, el: null, from: 'menu', tab: 'shirt', yaw: 0.42, tris: null, cv: null, panel: null, tabs: [], twn: null, menuBtn: null, bagBtn: null, w: 0, h: 0 };
  const GK_ICON = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M8.5 3 L4 5.5 L2.5 10 L6 11 V21 H18 V11 L21.5 10 L20 5.5 L15.5 3 C15 4.8 13.7 5.8 12 5.8 C10.3 5.8 9 4.8 8.5 3 Z" fill="#E3B93F" stroke="#13221a" stroke-width="2" stroke-linejoin="round"/></svg>';
  (function gkCss() {
    const st = document.createElement('style');
    st.textContent = [
      '#scrGolfer.screen{padding:0;background:#1F3A2A;color:#13221a}',
      '#scrGolfer .gk-stage{position:relative;flex:none;height:clamp(240px,42vh,420px);background:#4a2b19;border-bottom:4px solid var(--ink);overflow:hidden;touch-action:none}',
      '#scrGolfer .gk-stage canvas{position:absolute;inset:0;width:100%;height:100%;display:block}',
      '#scrGolfer .gk-hint{position:absolute;top:10px;left:50%;transform:translateX(-50%);padding:5px 13px;border-radius:999px;background:rgba(19,34,26,.78);color:var(--cr);font:600 13px var(--f-body);pointer-events:none;white-space:nowrap}',
      '#scrGolfer .gk-turn{position:absolute;top:50%;width:46px;height:46px;margin-top:-23px;border-radius:50%;background:var(--cr);border:2.5px solid var(--ink);box-shadow:0 4px 0 var(--ink);display:grid;place-items:center;padding:0}',
      '#scrGolfer .gk-turn.l{left:max(12px,env(safe-area-inset-left,0px))} #scrGolfer .gk-turn.r{right:max(12px,env(safe-area-inset-right,0px))}',
      '#scrGolfer .gk-turn:active,#scrGolfer .gk-sw:active,#scrGolfer .gk-hat:active{transform:translateY(2px)}',
      '#scrGolfer .gk-card{background:var(--cr);border:2.5px solid var(--ink);border-radius:18px;box-shadow:0 5px 0 var(--ink);padding:12px 14px 16px}',
      '#scrGolfer .gk-seg{display:grid;grid-template-columns:repeat(4,1fr);gap:4px;padding:4px;border-radius:14px;background:var(--cr2)}',
      '#scrGolfer .gk-seg button{height:42px;border:0;border-radius:11px;background:transparent;font:800 15px var(--f-body);color:#3a4a3e;padding:0}',
      '#scrGolfer .gk-seg button.on{background:var(--g2);color:var(--cr);box-shadow:0 3px 0 var(--ink)}',
      '#scrGolfer .gk-k{margin:16px 2px 10px;font:800 11.5px var(--f-body);letter-spacing:.16em;text-transform:uppercase;color:#7a7461}',
      '#scrGolfer .gk-sws{display:grid;grid-template-columns:repeat(6,1fr);gap:10px 6px;justify-items:center}',
      '#scrGolfer .gk-sws.four{grid-template-columns:repeat(4,1fr)}',
      '#scrGolfer .gk-sw{position:relative;width:40px;height:40px;border-radius:50%;border:2.5px solid var(--ink);padding:0;box-sizing:border-box}',
      '#scrGolfer .gk-sw.on{box-shadow:0 0 0 4px var(--gold),0 0 0 6.5px var(--ink)}',
      '#scrGolfer .gk-sw.on::after{content:"";position:absolute;left:50%;top:44%;width:11px;height:6px;border:solid var(--ck,#13221a);border-width:0 0 3.5px 3.5px;transform:translate(-50%,-50%) rotate(-45deg)}',
      '#scrGolfer .gk-row{display:flex;align-items:center;gap:12px;margin-top:16px;padding-top:14px;border-top:2px solid var(--cr2)}',
      '#scrGolfer .gk-row b{display:block;font:800 17px var(--f-body)} #scrGolfer .gk-row small{display:block;margin-top:3px;font:600 13px var(--f-body);color:var(--sub)}',
      '#scrGolfer .gk-row{cursor:pointer} #scrGolfer .gk-tog{margin-left:auto;flex:none;position:relative;width:62px;height:40px;border-radius:17px;border:2.5px solid var(--ink);background:#e6ddc4;padding:0}',
      '#scrGolfer .gk-tog::after{content:"";position:absolute;left:6px;width:23px;height:23px;border-radius:50%;background:#fff;border:2.5px solid var(--ink);box-sizing:border-box;transition:left .15s;top:6px}',
      '#scrGolfer .gk-tog.on{background:var(--g3)} #scrGolfer .gk-tog.on::after{left:28px;background:var(--gold)}',
      '#scrGolfer .gk-belt{display:flex;align-items:center;gap:8px;margin-top:12px;padding:8px 10px;border-radius:14px;background:var(--cr2)}',
      '#scrGolfer .gk-belt b{font:800 15px var(--f-body);margin-right:auto} #scrGolfer .gk-belt .gk-sw{width:36px;height:36px}',
      '#scrGolfer .gk-hats{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}',
      '#scrGolfer .gk-hat{display:flex;flex-direction:column;align-items:center;padding:4px 2px 8px;border-radius:14px;background:var(--cr2);border:2.5px solid #d6ccb2;font:800 13px var(--f-body);color:var(--ink)}',
      '#scrGolfer .gk-hat.on{background:#fff8e2;border-color:var(--gold);box-shadow:0 0 0 2px var(--ink)}',
      '#scrGolfer .gk-hat canvas{width:100%;aspect-ratio:1/0.82;display:block}',
      '#scrGolfer .gk-off{opacity:.38;pointer-events:none}',
      '#scrGolfer .rk-big{margin-top:18px}',
      '.cm-sq.gk-menu svg{width:24px;height:24px}',
      '#bGolfer svg{width:38px;height:38px;flex:none}',
    ].join('\n');
    document.head.appendChild(st);
  })();
  function gkBuild() {
    const el = elx('div', 'screen rk'); el.id = 'scrGolfer'; el.hidden = true;
    const head = elx('div', 'rk-head');
    const bar = elx('div', 'rk-bar'); const hin = elx('div', 'rk-hin'); hin.appendChild(bar); head.appendChild(hin);
    const back = elx('button', 'rk-sq', '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M15 4 L7 12 L15 20" fill="none" stroke="#13221a" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></svg>');
    back.setAttribute('aria-label', 'Back'); back.onclick = () => gkClose();
    const mid = elx('div', 'rk-mid', '<div class="rk-sign">Your Golfer</div>'), pad = elx('div'); pad.style.width = '46px'; pad.style.flex = 'none';
    bar.appendChild(back); bar.appendChild(mid); bar.appendChild(pad);
    const stage = elx('div', 'gk-stage'), cv = elx('canvas'); cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'Your golfer, drag to turn');
    stage.appendChild(cv); stage.appendChild(elx('div', 'gk-hint', 'Drag to turn'));
    const tl = elx('button', 'gk-turn l', '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M15 4 L7 12 L15 20" fill="none" stroke="#13221a" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/></svg>');
    const tr = elx('button', 'gk-turn r', '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M9 4 L17 12 L9 20" fill="none" stroke="#13221a" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/></svg>');
    tl.setAttribute('aria-label', 'Turn left'); tr.setAttribute('aria-label', 'Turn right');
    tl.onclick = () => gkTurn(-Math.PI / 4); tr.onclick = () => gkTurn(Math.PI / 4);
    stage.appendChild(tl); stage.appendChild(tr);
    // drag to turn
    let drag = null;
    cv.addEventListener('pointerdown', (e) => { if (e.button > 0) return; drag = { x: e.clientX, yaw: GK.yaw }; GK.twn = null; try { cv.setPointerCapture(e.pointerId); } catch (er) { /* ignore */ } });
    cv.addEventListener('pointermove', (e) => { if (!drag) return; GK.yaw = drag.yaw + (e.clientX - drag.x) * 0.012; gkSoon(); });
    const up = () => { drag = null; }; cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); cv.addEventListener('lostpointercapture', up);
    const body = elx('div', 'rk-body'), bin = elx('div', 'rk-bin'), card = elx('div', 'gk-card'), seg = elx('div', 'gk-seg');
    seg.setAttribute('role', 'tablist');
    GK.tabs = [['shirt', 'Shirt'], ['pants', 'Pants'], ['hat', 'Hat'], ['shoes', 'Shoes']].map(([k, t]) => {
      const b = elx('button', '', t); b.setAttribute('role', 'tab'); b.dataset.k = k;
      b.onclick = () => { if (GK.tab === k) return; Snd.play('tick'); GK.tab = k; gkPanel(); };
      seg.appendChild(b); return b;
    });
    const panel = elx('div'); card.appendChild(seg); card.appendChild(panel);
    const done = elx('button', 'rk-big', 'Done'); done.onclick = () => gkClose();
    bin.appendChild(card); bin.appendChild(done); body.appendChild(bin);
    el.appendChild(head); el.appendChild(stage); el.appendChild(body);
    const ref = $('scrBag'); if (ref && ref.parentNode) ref.parentNode.insertBefore(el, ref.nextSibling || null); else document.body.appendChild(el);
    GK.el = el; GK.cv = cv; GK.panel = panel; GK.stage = stage;
    if (SCREENS.indexOf('scrGolfer') < 0) SCREENS.push('scrGolfer');
    window.addEventListener('resize', () => { if (!el.hidden) gkSoon(); });
  }
  function gkSet(k, v) {
    if (LOOK[k] === v) return;
    LOOK[k] = v; LOOK = lookOf(LOOK); save.look = Object.assign({}, LOOK); persist(); lookApply(LOOK);
    const fl = document.activeElement && document.activeElement.getAttribute ? document.activeElement.getAttribute('aria-label') : null;
    Snd.play('tick'); GK.tris = null; gkDraw(); gkPanel(); gkFaces();
    if (fl && GK.panel.querySelectorAll) { const again = [...GK.panel.querySelectorAll('button')].find((b) => b.getAttribute && b.getAttribute('aria-label') === fl); if (again && again.focus) again.focus(); }   // keep your place for keyboards and screen readers
  }
  function gkSwatches(k, four) {
    const box = elx('div', 'gk-sws' + (four ? ' four' : ''));
    for (const [c, name] of LOOK_PAL[k]) {
      const b = elx('button', 'gk-sw' + (LOOK[k] === c ? ' on' : '')); b.style.background = lookHex(c);
      const lum = ((c >> 16) & 255) * 0.3 + ((c >> 8) & 255) * 0.59 + (c & 255) * 0.11; b.style.setProperty('--ck', lum > 140 ? '#13221a' : '#F3ECD8');
      b.setAttribute('aria-label', name); b.setAttribute('aria-pressed', LOOK[k] === c ? 'true' : 'false');
      b.onclick = () => gkSet(k, c); box.appendChild(b);
    }
    return box;
  }
  function gkPanel() {
    const p = GK.panel; if (!p) return; p.innerHTML = '';
    GK.tabs.forEach((b) => { const on = b.dataset.k === GK.tab; b.className = on ? 'on' : ''; b.setAttribute('aria-selected', on ? 'true' : 'false'); });
    const key = (t) => elx('div', 'gk-k', t);
    if (GK.tab === 'shirt') {
      p.appendChild(key('Color')); p.appendChild(gkSwatches('shirt'));
      const row = elx('div', 'gk-row', '<div><b>Tucked in</b><small>Shows your belt</small></div>');
      const tog = elx('button', 'gk-tog' + (LOOK.tucked ? ' on' : '')); tog.setAttribute('aria-label', 'Tucked in'); tog.setAttribute('aria-pressed', LOOK.tucked ? 'true' : 'false');
      tog.onclick = (e) => { if (e && e.stopPropagation) e.stopPropagation(); gkSet('tucked', !LOOK.tucked); }; row.onclick = () => gkSet('tucked', !LOOK.tucked); row.appendChild(tog); p.appendChild(row);
      if (LOOK.tucked) {
        const bl = elx('div', 'gk-belt', '<b>Belt</b>');
        for (const [c, name] of LOOK_PAL.belt) {
          const b = elx('button', 'gk-sw' + (LOOK.belt === c ? ' on' : '')); b.style.background = lookHex(c);
          const lum = ((c >> 16) & 255) * 0.3 + ((c >> 8) & 255) * 0.59 + (c & 255) * 0.11; b.style.setProperty('--ck', lum > 140 ? '#13221a' : '#F3ECD8');
          b.setAttribute('aria-label', name + ' belt'); b.setAttribute('aria-pressed', LOOK.belt === c ? 'true' : 'false'); b.onclick = () => gkSet('belt', c); bl.appendChild(b);
        }
        p.appendChild(bl);
      }
    } else if (GK.tab === 'pants') { p.appendChild(key('Color')); p.appendChild(gkSwatches('pants', true)); }
    else if (GK.tab === 'shoes') { p.appendChild(key('Color')); p.appendChild(gkSwatches('shoes')); }
    else {
      p.appendChild(key('Style'));
      const hats = elx('div', 'gk-hats');
      for (const [h, name] of LOOK_HATS) {
        const b = elx('button', 'gk-hat' + (LOOK.hat === h ? ' on' : '')), c = elx('canvas');
        b.setAttribute('aria-label', name); b.setAttribute('aria-pressed', LOOK.hat === h ? 'true' : 'false');
        b.appendChild(c); b.appendChild(elx('span', '', name)); b.onclick = () => gkSet('hat', h); hats.appendChild(b);
        gkHead(c, h);
      }
      p.appendChild(hats);
      p.appendChild(key('Color'));
      const sw = gkSwatches('hatCol', true); if (LOOK.hat === 'none') sw.classList.add('gk-off');
      p.appendChild(sw);
    }
  }
  const gkDpr = () => Math.min(2, window.devicePixelRatio || 1);
  function gkHead(c, hat) {
    const x = c.getContext && c.getContext('2d', { willReadFrequently: true }); if (!x) return;
    const W = 198, H = 162; c.width = W; c.height = H;
    const cam = gkCam(W, H, 0.78, 1.62, 0.05, 26), key = hat + ':' + LOOK.hatCol + ':' + LOOK.shirt;
    try { if (!GK.heads[key]) GK.heads[key] = gkTris(lookFig(LOOK, hat)); gkPaint(x, GK.heads[key], cam, 0.55, 0); } catch (e) { /* a head that can't be drawn just stays blank */ }
  }
  function gkDraw() { GK.want = false; try { gkDraw0(); } catch (e) { /* keep the screen usable */ } }
  function gkSoon() { if (GK.want) return; GK.want = true; requestAnimationFrame(() => { if (GK.want) gkDraw(); }); }
  function gkDraw0() {
    const cv = GK.cv; if (!cv || GK.el.hidden) return;
    const x = cv.getContext && cv.getContext('2d', { willReadFrequently: true }); if (!x) return;
    const r = GK.stage.getBoundingClientRect(), dpr = gkDpr(), w = Math.max(1, Math.round(r.width * dpr)), h = Math.max(1, Math.round(r.height * dpr));
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    try { if (!GK.tris) GK.tris = gkTris(lookFig(LOOK)); } catch (e) { GK.tris = []; }   // a figure that can't be built leaves the room empty, never a broken tap
    // frame the golfer to the stage: head to mat in view, a little wider when the stage is wider than tall
    const dist = w / h < 0.9 ? 4.5 : 4.7, cam = gkCam(w, h, dist, 0.95, 0.1, 26);
    x.setTransform(1, 0, 0, 1, 0, 0);
    gkRoom(x, w, h, cam);
    const cy = Math.cos(GK.yaw), sy = Math.sin(GK.yaw), rot = (px, pz) => [px * cy + pz * sy, -px * sy + pz * cy];
    { const c = rot(0, 0.01); gkSoft(x, cam, c[0], c[1], 0.3, 0.22, 0.34); }
    for (const fx of [0.09, -0.09]) { const c = rot(fx, 0.03); gkSoft(x, cam, c[0], c[1], 0.11, 0.11, 0.5); }
    gkPaint(x, GK.tris, cam, GK.yaw, GK_MAT.h);
  }
  function gkTurn(d) {
    Snd.play('tick');
    const from = GK.yaw, to = GK.yaw + d, t0 = performance.now(), tok = {}; GK.twn = tok;
    const step = () => {
      if (GK.twn !== tok) return;
      const u = Math.min(1, (performance.now() - t0) / 260), e = u * u * (3 - 2 * u);
      GK.yaw = from + (to - from) * e; gkDraw();
      if (u < 1) requestAnimationFrame(step); else GK.twn = null;
    };
    step();
  }
  function gkFaces() { if (GK.bagBtn) GK.bagBtn.innerHTML = gkBagHtml(); }
  function gkOpen(from) {
    Snd.init(); Snd.play('tick');
    if (!GK.el) gkBuild();
    GK.from = from || 'menu'; GK.tab = 'shirt'; GK.yaw = 0.42; GK.tris = null;
    hideScreens(); GK.el.hidden = false; GK.el.scrollTop = 0; if ($('mSetBox')) $('mSetBox').hidden = true;
    gkPanel(); gkDraw();
    requestAnimationFrame(() => gkDraw());   // once more after layout, at the stage's real size
  }
  function gkClose() {
    Snd.play('tick'); GK.twn = null; GK.el.hidden = true;
    if (GK.from === 'bag') { BG.open = null; renderBag(); showScreen('scrBag'); }
    else { renderMenu(); showScreen('scrMenu'); }
  }
  // ways in: a shirt button in the clubhouse menu's top bar, and "Your golfer" at the top of My Bag
  const gkBagHtml = () => faceSVG(null) + '<span class="rk-tt"><small>Your golfer</small><b>Outfit, hat and shoes</b></span><span class="arr">Change ›</span>';
  (function gkWays() {
    const how = $('mHow');
    if (how && how.parentNode) {
      const b = elx('button', 'cm-sq gk-menu', GK_ICON); b.id = 'mGolfer'; b.setAttribute('aria-label', 'Your golfer');
      b.addEventListener('click', () => gkOpen('menu')); how.parentNode.insertBefore(b, how); GK.menuBtn = b;
    }
    const bm = $('bagMain');
    if (bm) {
      const b = elx('button', 'rk-ballrow', gkBagHtml()); b.id = 'bGolfer';
      b.addEventListener('click', () => gkOpen('bag')); bm.insertBefore(b, bm.firstChild || null); GK.bagBtn = b;
    }
  })();
