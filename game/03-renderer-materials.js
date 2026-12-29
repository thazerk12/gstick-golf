  /* =================== renderer =================== */
  const app = $('app'), glc = $('gl'), fxc = $('fx'), fx = fxc.getContext('2d');
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: glc, antialias: true, powerPreference: 'high-performance' });
  } catch (e) {
    $('loading').textContent = 'WEBGL IS NOT AVAILABLE IN THIS BROWSER';
    return;
  }
  // round 26 (Taylor: a speed setting): Graphics trades sharpness for smoothness. Pixels a point in play and in the flyover /
  // intro / cutscenes (on a 3x iPhone: Sharp 2.5 / 3, Balanced 2 / 2.5 = rounds 24-25, Smooth 1.5 / 1.5, about half the pixels of Balanced)
  const GFX = { sharp: { play: 2.5, cut: 3 }, balanced: { play: 2, cut: 2.5 }, smooth: { play: 1.5, cut: 1.5 } }, GFX_ORDER = ['balanced', 'smooth', 'sharp'];
  const gfxLabel = () => ({ sharp: 'Sharp', balanced: 'Balanced', smooth: 'Smooth' }[(save.settings && save.settings.gfx) || 'balanced'] || 'Balanced');
  const gfxOf = () => GFX[(typeof save !== 'undefined' && save.settings && save.settings.gfx) || 'balanced'] || GFX.balanced;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, gfxOf().play));
  const maxAniso = Math.min(16, renderer.capabilities.getMaxAnisotropy());
  // round 9: one colour grade for the whole course (a gentle S-curve and a little more colour), just before the fog
  THREE.ShaderChunk.fog_fragment = '{ vec3 gc = clamp(gl_FragColor.rgb, 0.0, 1.0); gc = mix(gc, gc * gc * (3.0 - 2.0 * gc), 0.12); float gl9 = dot(gc, vec3(0.299, 0.587, 0.114)); gl_FragColor.rgb = clamp(mix(vec3(gl9), gc, 1.06), 0.0, 1.0); }\n' + THREE.ShaderChunk.fog_fragment;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(52, 1, 0.03, 5000);
  const hemi = new THREE.HemisphereLight(0xffffff, 0x445533, 0.58); scene.add(hemi);
  const sunL = new THREE.DirectionalLight(0xffffff, 0.62); sunL.position.set(-0.55, 1, 0.3); scene.add(sunL);
  scene.fog = new THREE.Fog(0xd4e6ef, 260, 1500);
  // world-space sky dome: zenith-to-horizon gradient that meets the fog color, plus a sun glow
  const skyMat = new THREE.ShaderMaterial({
    uniforms: {
      top: { value: new THREE.Color(0x3c80d2) }, horizon: { value: new THREE.Color(0xd4e6ef) },
      sunDir: { value: new V3(-0.5, 0.5, 0.7).normalize() }, sunCol: { value: new THREE.Color(0xfff2d2) }, noiseMap: { value: null },
    },
    vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: [
      'uniform vec3 top; uniform vec3 horizon; uniform vec3 sunDir; uniform vec3 sunCol; uniform sampler2D noiseMap;',
      'varying vec3 vDir;',
      'void main() {',
      '  vec3 d = normalize(vDir);',
      '  float h = d.y;',
      '  vec3 col = mix(horizon, top, pow(clamp(h, 0.0, 1.0), 0.44));',
      '  if (h > 0.02) { vec2 q = d.xz / (h + 0.12) * vec2(0.05, 0.13); float ci = dot(texture2D(noiseMap, q).gb, vec2(0.6, 0.4)); col = mix(col, vec3(1.0), smoothstep(0.5, 0.85, ci) * 0.16 * smoothstep(0.03, 0.22, h)); }',   // round 9
      '  col = mix(col, horizon, (1.0 - smoothstep(0.0, 0.06, h)) * 0.35);',
      '  if (h < 0.0) col = horizon;',
      '  float s = max(dot(d, sunDir), 0.0);',
      '  col += sunCol * (smoothstep(0.9993, 0.9997, s) * 1.6 + pow(s, 60.0) * 0.32 + pow(s, 8.0) * 0.1);',
      '  gl_FragColor = vec4(col, 1.0);',
      '}',
    ].join('\n'),
    side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(4000, 32, 20), skyMat);
  sky.renderOrder = -100; sky.frustumCulled = false; scene.add(sky);

  // round 6: one measured size, #app's (fixed, inset 0: the whole screen once the page has its full viewport). The renderer,
  // the FX canvas, swingLen, the gestures and the HUD all read VW x VH. It is re-measured whenever #app changes size, and on
  // window resize, orientation change and visualViewport changes
  let VW = 1, VH = 1, DPR = 1;
  function resize() {
    const w = app.clientWidth || window.innerWidth, hh = app.clientHeight || window.innerHeight, d = Math.min(window.devicePixelRatio || 1, gfxOf().play);   // round 26: Graphics
    if (w === VW && hh === VH && d === DPR) return;
    VW = w; VH = hh; DPR = d;
    renderer.setPixelRatio(DPR); if (typeof SHARP !== 'undefined') SHARP.on = false;
    renderer.setSize(VW, VH, false);
    camera.aspect = VW / VH; camera.updateProjectionMatrix();
    fxc.width = Math.round(VW * DPR); fxc.height = Math.round(VH * DPR);
    fx.setTransform(DPR, 0, 0, DPR, 0, 0);
    if (typeof sizeInfoDirty === 'function') sizeInfoDirty();
  }
  // round 24: the flyover, hole intros and cutscenes (nothing to aim or swing) draw at up to 2.5 pixels a point on a 3x phone
  // (play stays at 2), so they're as sharp as the screen. If those frames run slow, it drops back to 2 for the session
  const SHARP = { on: false, off: false, slow: 0, n: 0 };
  function sharpStep(raw) {
    const dev = window.devicePixelRatio || 1, gx = gfxOf(), want = !SHARP.off && gx.cut > gx.play && dev > gx.play + 0.2 && (G.mode === 'flyover' || G.mode === 'intro' || G.mode === 'cut') && !menuCovers();
    if (want && PACE.P > 0) { SHARP.n++; if (raw > PACE.P * 1.6) SHARP.slow++; if (SHARP.n > 40 && SHARP.slow > SHARP.n * 0.25) SHARP.off = true; }
    const on = want && !SHARP.off;
    if (on === SHARP.on) return;
    SHARP.on = on; renderer.setPixelRatio(on ? Math.min(dev, gx.cut) : DPR); renderer.setSize(VW, VH, false);
  }
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', () => { resize(); setTimeout(resize, 300); });
  if (window.visualViewport) window.visualViewport.addEventListener('resize', resize);
  if (window.ResizeObserver) new ResizeObserver(resize).observe(app);
  resize();

  function applyTheme(th) {
    skyMat.uniforms.top.value.setHex(th.skyTop);
    skyMat.uniforms.horizon.value.setHex(th.fog);
    scene.fog.color.setHex(th.fog);
    renderer.setClearColor(th.fog);
    hemi.color.setHex(th.hemiSky); hemi.groundColor.setHex(th.hemiGround); hemi.intensity = th.hemiI;
    sunL.color.setHex(th.sun); sunL.intensity = th.sunI * 1.12;
    hemi.intensity *= 0.94;   // round 9: a stronger sun over slightly cooler shade
  }

  /* =================== materials =================== */
  // round 16.3: what's printed on a ball, in face units (the ball is a circle of radius 40 round 50, 50; every print is centred on x 50)
  // Shared by the shop's picture (ballPic) and the ball in play (ballTexFor). Plain text in ordinary fonts, a drawn sharp B,
  // putting lines, an arched name, three track lines, a plain flag: never a maker's wordmark or logo
  function ballFace(g, L) {
    const font = (px) => (L.fs ? L.fs + ' ' : '') + (L.fw || 700) + ' ' + px.toFixed(1) + 'px ' + (L.ff || 'Archivo, sans-serif');
    const ny = L.sub ? 79 : L.arc ? 63 : L.mark ? 75 : 68, X = 50;
    g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillStyle = L.text;
    if (L.flag) usFlag(g, X - 7.5, 30, 15, 9);
    if (L.mark === 'b') sharpB(g, X, 41, 25, L.text);
    else if (L.arc) arcText(g, L.label, X, 67, 24, font(10.5 * (L.big || 1)), L.text);
    else {
      const sz = (L.label.length > 9 ? 8.5 : L.label.length > 5 ? 11 : 14) * (L.big || 1);
      g.font = font(sz); g.fillStyle = L.text; g.fillText(L.label, X, 50, 60);
      if (L.lines) { const w = Math.min(60, g.measureText(L.label).width), y = 50 - sz * 0.36; g.fillRect(10, y - 0.55, X - w / 2 - 13, 1.1); g.fillRect(X + w / 2 + 3, y - 0.55, 90 - (X + w / 2 + 3), 1.1); }
    }
    if (L.sub) { g.font = '700 8px Archivo, sans-serif'; g.fillStyle = L.text; g.fillText(L.sub, X, 62); }
    if (L.no) { g.fillStyle = L.num; g.font = '700 15px Archivo, sans-serif'; g.fillText(L.no, X, ny); }
    if (L.track) for (const [dy, h, k] of [[5, 1.5, 0], [7.4, 2.2, 1], [10.5, 1.5, 2]]) { g.fillStyle = L.track[k]; g.fillRect(X - 20, ny + dy, 40, h); }
  }
  // letters set round an arch above (cx, cy), radius r
  function arcText(g, text, cx, cy, r, font, col) {
    g.font = font; g.fillStyle = col;
    const ch = [...text], ws = ch.map((c) => g.measureText(c).width), tot = ws.reduce((a, b) => a + b, 0);
    let a = -Math.PI / 2 - tot / r / 2;
    for (let i = 0; i < ch.length; i++) { a += ws[i] / 2 / r; g.save(); g.translate(cx + r * Math.cos(a), cy + r * Math.sin(a)); g.rotate(a + Math.PI / 2); g.fillText(ch[i], 0, 0); g.restore(); a += ws[i] / 2 / r; }
  }
  // a bold capital B drawn with sharp, cut corners and a slight lean, h tall round (cx, cy)
  function sharpB(g, cx, cy, h, col) {
    const k = h / 22, P = (pts) => { g.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]); g.closePath(); };
    g.save(); g.translate(cx, cy); g.transform(1, 0, -0.14, 1, 0, 0); g.scale(k, k); g.translate(-8, -11);
    g.beginPath();
    P([[0, 0], [11, 0], [15, 3.5], [15, 8], [12.6, 10.6], [16.4, 13.4], [16.4, 18.4], [12.4, 22], [0, 22]]);
    P([[4.2, 3.6], [9.8, 3.6], [11, 4.8], [11, 7.2], [9.8, 8.6], [4.2, 8.6]]);
    P([[4.2, 12.6], [10.8, 12.6], [12.2, 14], [12.2, 17.2], [10.8, 18.5], [4.2, 18.5]]);
    g.fillStyle = col; g.fill('evenodd'); g.restore();
  }
  // the balls' two free fonts (fonts/, SIL OFL). Canvas text uses a font only once it has loaded, so the ball pictures and the ball in
  // play are drawn again when they arrive (until then a phone's own script stands in)
  let ballFontsState = 0;
  function ballFonts() {
    if (ballFontsState || typeof FontFace !== 'function' || !document.fonts) return;
    ballFontsState = 1;
    const list = [['Dancing Script', 'fonts/dancing-script-700.woff2', '700'], ['Pacifico', 'fonts/pacifico-400.woff2', '400']];
    Promise.all(list.map(([f, u, w]) => new FontFace(f, 'url(' + u + ')', { weight: w }).load().then((ff) => { document.fonts.add(ff); }))).then(() => {
      ballFontsState = 2;
      for (const k of Object.keys(PIC)) if (/^ball\|/.test(k)) delete PIC[k];
      for (const k of Object.keys(BALL_TEX)) delete BALL_TEX[k];
      const cur = ballId; ballId = null; setBallLook(B.BALL[cur] || B.BALLS[0]);
      if (!$('scrShop').hidden) renderShop(); if (!$('scrBag').hidden) renderBag();
    }).catch(() => { ballFontsState = 3; });
  }
  // round 16.3: the ball's texture follows the ball in play: its colour, printed name and number, a range ball's stripe, alignment lines, a flag
  const ballTexFor = (L) => {
    const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d');
    if (L) {
      g.fillStyle = L.base; g.fillRect(0, 0, 512, 256);
      for (let y = 5, r = 0; y < 256; y += 9, r++) for (let x = (r & 1) ? 4.5 : 0; x < 512; x += 9) { g.fillStyle = 'rgba(0,0,0,0.07)'; g.beginPath(); g.arc(x, y, 3, 0, 6.283); g.fill(); }
      for (const x0 of [40, 296]) { g.save(); g.translate(x0 + 88, 128); g.scale(2.6, 2.6); g.translate(-50, -50); ballFace(g, L); g.restore(); }   // the same print as the shop's picture
      return new THREE.CanvasTexture(c);
    }
    g.fillStyle = '#f8f8f5'; g.fillRect(0, 0, 512, 256);
    for (let y = 5, r = 0; y < 256; y += 9, r++) for (let x = (r & 1) ? 4.5 : 0; x < 512; x += 9) {
      g.fillStyle = 'rgba(0,0,0,0.07)'; g.beginPath(); g.arc(x, y, 3, 0, 6.283); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.5)'; g.beginPath(); g.arc(x - 0.8, y - 0.8, 1.2, 0, 6.283); g.fill();
    }
    g.fillStyle = '#d6402f'; g.fillRect(0, 124, 512, 8);          // alignment line round the equator
    g.fillStyle = '#1c1c1c'; g.font = 'bold 34px Arial, sans-serif'; g.fillText('G$TICK', 52, 112); g.fillText('G$TICK', 308, 112);
    g.font = 'bold 30px Arial, sans-serif'; g.fillStyle = '#d6402f'; g.fillText('1', 190, 180); g.fillText('1', 446, 180);
    return new THREE.CanvasTexture(c);
  };
  const ballTex = ballTexFor(B.BALLS[0].look), BALL_TEX = { [B.BALLS[0].id]: ballTex };
  const matBall = new THREE.MeshPhongMaterial({ map: ballTex, color: 0xffffff, emissive: 0x6c6c68, specular: 0x777777, shininess: 80 });
  let ballId = B.BALLS[0].id;
  function setBallLook(bl) {
    if (!bl || bl.id === ballId) return;
    ballId = bl.id;
    matBall.map = BALL_TEX[bl.id] || (BALL_TEX[bl.id] = ballTexFor(bl.look));
    matBall.emissive.setHex(/^#f[6-8]f[6-8]f/.test(bl.look.base) ? 0x6c6c68 : 0x4a4448); matBall.needsUpdate = true;
  }
  setBallLook(B.ballOf(playEq()));
  ballFonts();
  // round 16.2: the ball turns at its real rolling speed now (it used to be held to 20 rad/s, a quarter of a firm putt's, so it slid).
  // Turning 40-80 deg a frame strobes, so the markings get a rotational motion blur: the texture is averaged over BLUR_N turned copies
  // about the spin axis, across `uBlurAng` rad (FEEL.ballBlur.shutter of this frame's turn). At rest or slow it's one plain sample
  const ballBlur = { axis: new THREE.Vector3(1, 0, 0), ang: { value: 0 }, ax: { value: new THREE.Vector3(1, 0, 0) } };
  matBall.onBeforeCompile = (sh) => {
    sh.uniforms.uBlurAng = ballBlur.ang; sh.uniforms.uBlurAx = ballBlur.ax;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vObjDir;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvObjDir = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vObjDir;\nuniform float uBlurAng;\nuniform vec3 uBlurAx;\n' +
      'vec2 ballUv(vec3 d) { d = normalize(d); float ph = atan(d.z, -d.x); if (ph < 0.0) ph += 6.2831853; return vec2(ph / 6.2831853, 1.0 - acos(clamp(d.y, -1.0, 1.0)) / 3.1415927); }\n' +
      'vec3 rotAx(vec3 v, vec3 k, float a) { float c = cos(a), s = sin(a); return v * c + cross(k, v) * s + k * dot(k, v) * (1.0 - c); }')
      .replace('#include <map_fragment>', '#ifdef USE_MAP\n vec4 texelColor = texture2D(map, vUv);\n if (uBlurAng > 0.05) {\n  vec4 acc = vec4(0.0);\n' +
        '  for (int k = 0; k < 7; k++) { float t = (float(k) / 6.0 - 0.5) * uBlurAng; acc += texture2D(map, ballUv(rotAx(vObjDir, uBlurAx, t))); }\n' +
        '  texelColor = mix(texelColor, acc / 7.0, smoothstep(0.05, 0.25, uBlurAng));\n }\n texelColor = mapTexelToLinear(texelColor);\n diffuseColor *= texelColor;\n#endif');
  };
  const matShadow = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.3, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -16 });
  const matRing = new THREE.MeshBasicMaterial({ color: 0xf4c531, transparent: true, opacity: 0.95, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -20 });
  const matFlag = new THREE.MeshLambertMaterial({ color: 0xf4c531, side: THREE.FrontSide, emissive: 0x3a2a00 });   // two-sided cloth geometry (buildPin), so front faces only
  const matPole = new THREE.MeshLambertMaterial({ color: 0xf5f5f0 });
  const matFerrule = new THREE.MeshLambertMaterial({ color: 0x2a2a28 });   // round 16.2

  // strips of quads (dynamic)
  function Strip(maxQuads, mat, order) {
    this.max = maxQuads; this.pos = new Float32Array(maxQuads * 18);
    this.geo = new THREE.BufferGeometry();
    this.attr = new THREE.BufferAttribute(this.pos, 3); this.attr.setUsage(THREE.DynamicDrawUsage);
    this.geo.setAttribute('position', this.attr);
    this.mesh = new THREE.Mesh(this.geo, mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = order || 5;
    this.n = 0; scene.add(this.mesh);
  }
  Strip.prototype.begin = function () { this.n = 0; };
  Strip.prototype.quad = function (ax, ay, az, sx, sy, sz, bx, by, bz, tx, ty, tz) {
    if (this.n >= this.max) return;
    const p = this.pos, o = this.n * 18;
    p[o] = ax - sx; p[o + 1] = ay - sy; p[o + 2] = az - sz;
    p[o + 3] = ax + sx; p[o + 4] = ay + sy; p[o + 5] = az + sz;
    p[o + 6] = bx + tx; p[o + 7] = by + ty; p[o + 8] = bz + tz;
    p[o + 9] = ax - sx; p[o + 10] = ay - sy; p[o + 11] = az - sz;
    p[o + 12] = bx + tx; p[o + 13] = by + ty; p[o + 14] = bz + tz;
    p[o + 15] = bx - tx; p[o + 16] = by - ty; p[o + 17] = bz - tz;
    this.n++;
  };
  Strip.prototype.end = function () { this.geo.setDrawRange(0, this.n * 6); this.attr.needsUpdate = true; this.mesh.visible = this.n > 0; };

  // shot tracer: one core ribbon (round 4: no edge; round 7: no glow) with per-vertex colour and alpha; every buffer is sized
  // once for TR_MAX points and rewritten in place
  const TR_MAX = 1500;
  const matTrace = new THREE.ShaderMaterial({
    uniforms: { uFade: { value: 1 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: 'attribute vec3 color;\nattribute float alpha;\nvarying vec3 vC;\nvarying float vA;\nvoid main() { vC = color; vA = alpha; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform float uFade;\nvarying vec3 vC;\nvarying float vA;\nvoid main() { gl_FragColor = vec4(vC, vA * uFade); }',
  });
  function traceRibbon(across, quads, order, mat) {
    const nv = TR_MAX * across, geo = new THREE.BufferGeometry();
    const pos = new Float32Array(nv * 3), col = new Float32Array(nv * 3), al = new Float32Array(nv), idx = new Uint16Array((TR_MAX - 1) * quads.length * 6);
    let o = 0;
    for (let i = 0; i < TR_MAX - 1; i++) for (const [a, b] of quads) { const A = i * across + a, B = i * across + b, C = A + across, D = B + across; idx[o++] = A; idx[o++] = B; idx[o++] = C; idx[o++] = B; idx[o++] = D; idx[o++] = C; }
    const pa = new THREE.BufferAttribute(pos, 3), ca = new THREE.BufferAttribute(col, 3), aa = new THREE.BufferAttribute(al, 1);
    pa.setUsage(THREE.DynamicDrawUsage); ca.setUsage(THREE.DynamicDrawUsage); aa.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', pa); geo.setAttribute('color', ca); geo.setAttribute('alpha', aa); geo.setIndex(new THREE.BufferAttribute(idx, 1));
    const mesh = new THREE.Mesh(geo, mat || matTrace); mesh.frustumCulled = false; mesh.renderOrder = order; mesh.visible = false; scene.add(mesh);
    return { mesh, geo, pos, col, al, pa, ca, aa, across, perSeg: quads.length * 6 };
  }
  // core: one band, left to right (round 7: the glow ribbon under it is gone)
  const trCore = traceRibbon(2, [[0, 1]], 6.5);
  const TRP = { x: new Float32Array(TR_MAX), y: new Float32Array(TR_MAX), z: new Float32Array(TR_MAX), cum: new Float32Array(TR_MAX) };
  const tracer = { n: 0, pure: null, begin() { this.n = 0; }, end() { trCore.mesh.visible = false; this.n = 0; } };
  // aim beam (round 6, replaces the always-on aim line and the live landing ring): a soft cream ribbon, alpha per vertex (0 at
  // both edges, so they are soft), faded as a whole by uFade. Same three-across ribbon the tracer's glow used (gone in round 7)
  const matBeam = new THREE.ShaderMaterial({
    uniforms: { uFade: { value: 1 }, uCol: { value: new THREE.Color(PALETTE.cream) } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -20,
    vertexShader: 'attribute float alpha;\nvarying float vA;\nvoid main() { vA = alpha; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform float uFade;\nuniform vec3 uCol;\nvarying float vA;\nvoid main() { gl_FragColor = vec4(uCol, vA * uFade); }',
  });
  const beam = traceRibbon(3, [[0, 1], [1, 2]], 7, matBeam);
  const ring = new Strip(64, matRing, 8);

  const ballMesh = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 18), matBall); scene.add(ballMesh);
  ballMesh.renderOrder = -4; // drawn before the cup lid so it stays visible inside the hole
  const shadowMesh = new THREE.Mesh(new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2), matShadow); scene.add(shadowMesh);

