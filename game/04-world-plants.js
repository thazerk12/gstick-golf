  /* =================== world build =================== */
  const world = { group: null, terrain: null, greenMesh: null, flag: null, flagGeo: null, flagBase: null, dots: null, dotData: null, grid: null, clouds: null, tex: null, th: null };
  const ci = { d: 0, s: 0, side: 1 };
  const tmpC = new THREE.Color();
  const _obj = new THREE.Object3D();
  const D2R = Math.PI / 180;
  function hash2(x, z) { const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return s - Math.floor(s); }
  function pow2(v) { let p = 64; while (p < v) p *= 2; return p; }
  // centerline point with straight extensions past the tee and the green
  function centerPt(hole, s) {
    if (s >= 0 && s <= hole.len) return hole.pointAtS(s);
    const p = hole.pointAtS(s < 0 ? 0 : hole.len), k = s < 0 ? s : s - hole.len;
    return { x: p.x + p.tx * k, z: p.z + p.tz * k, tx: p.tx, tz: p.tz, nx: p.nx, nz: p.nz };
  }

  /* ---- noise shared by the course paint, terrain detail and water ---- */
  const NOISE = (() => {
    const N = 256, rnd = E.mulberry32(91731);
    const lat = (n) => { const a = new Float32Array(n * n); for (let i = 0; i < a.length; i++) a[i] = rnd(); return a; };
    const L8 = lat(8), L32 = lat(32);
    const vn = (L, n, x, y) => {
      const fx = x / N * n, fy = y / N * n, ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy;
      const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
      const i0 = ix % n, i1 = (ix + 1) % n, j0 = iy % n, j1 = (iy + 1) % n;
      return lerp(lerp(L[j0 * n + i0], L[j0 * n + i1], sx), lerp(L[j1 * n + i0], L[j1 * n + i1], sx), sy);
    };
    const mk = () => { const c = document.createElement('canvas'); c.width = c.height = N; return c; };
    const rgb = mk(), grain = mk(), mottle = mk();
    const A = rgb.getContext('2d').createImageData(N, N), B = grain.getContext('2d').createImageData(N, N), M = mottle.getContext('2d').createImageData(N, N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const o = (y * N + x) * 4, w = rnd(), s8 = vn(L8, 8, x, y), s32 = vn(L32, 32, x, y);
      A.data[o] = w * 255; A.data[o + 1] = s8 * 255; A.data[o + 2] = s32 * 255; A.data[o + 3] = 255;
      const gv = 128 + (w - 0.5) * 64 + (s32 - 0.5) * 44; B.data[o] = B.data[o + 1] = B.data[o + 2] = gv; B.data[o + 3] = 255;
      const mv = 128 + (s8 - 0.5) * 110; M.data[o] = M.data[o + 1] = M.data[o + 2] = mv; M.data[o + 3] = 255;
    }
    rgb.getContext('2d').putImageData(A, 0, 0); grain.getContext('2d').putImageData(B, 0, 0); mottle.getContext('2d').putImageData(M, 0, 0);
    return { rgb, grain, mottle };
  })();
  const detailTex = new THREE.CanvasTexture(NOISE.rgb);
  // round 19: no anisotropic filtering on this soft noise (cloud shadows, sky; the water has its own copy): the picture changes by
  // at most 1 of 255 in a colour channel, and 16x filtering cost a sixth of the frame in the test renderer
  detailTex.wrapS = detailTex.wrapT = THREE.RepeatWrapping; detailTex.anisotropy = 1;
  const shaderTime = { value: 0 }, swayAmt = { value: 0.5 };

  // close-up grass grain on the ground so it does not go blurry near the camera
  // green height tint (drawing only): brightness x (1 + A*tanh((y - pinY)/H)), faded to 0 across the fringe by a vertex weight
  const greenTint = { uPinY: { value: 0 }, uTintA: { value: 0 }, uTintH: { value: 1 }, uRelief: { value: 1 } };
  // round 10: the course picture is about 15 cm a pixel, which blurs at your feet; round the ball it is painted again at NEAR.half * 200 / NEAR.px cm
  const SHADOWS = { on: true };   // round 26: the structures' painted shadows (a switch for tests)
  const NEAR = { x: 1e9, z: 0, half: 20, px: 1024, cv: document.createElement('canvas'), rect: { value: new THREE.Vector4(1e9, 0, 1, 0) }, map: { value: null } };
  NEAR.cv.width = NEAR.cv.height = NEAR.px;
  function paintNear(x, z) {
    if (!world.near || Math.hypot(x - NEAR.x, z - NEAR.z) < 3) return;
    pBeg('paintNear'); NEAR.x = x; NEAR.z = z; world.near(NEAR);
    if (!NEAR.map.value) { const t = new THREE.CanvasTexture(NEAR.cv); t.flipY = false; t.anisotropy = Math.min(4, maxAniso); NEAR.map.value = t; }
    NEAR.map.value.needsUpdate = true; NEAR.rect.value.set(x - NEAR.half, z - NEAR.half, 1 / (2 * NEAR.half), 1);
    if (renderer.initTexture) renderer.initTexture(NEAR.map.value);   // round 19: up now (the same frame, or before the flyover), not when first in view
    pEnd('paintNear');
  }
  function addDetail(mat, amt, tint) {
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.detailMap = { value: detailTex }; sh.uniforms.uTime = shaderTime; sh.uniforms.nearMap = NEAR.map; sh.uniforms.uNear = NEAR.rect;
      if (tint) Object.assign(sh.uniforms, greenTint);
      sh.vertexShader = 'varying vec3 vWPos;\n' + (tint ? 'attribute float tintW;\nvarying float vTintW;\n' : '') + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;' + (tint ? '\n  vTintW = tintW;' : ''));
      sh.fragmentShader = 'uniform sampler2D detailMap;\nuniform sampler2D nearMap;\nuniform vec4 uNear;\nuniform float uTime;\nvarying vec3 vWPos;\n' + (tint ? 'uniform float uPinY;\nuniform float uTintA;\nuniform float uTintH;\nuniform float uRelief;\nvarying float vTintW;\n' : '') + sh.fragmentShader.replace('#include <map_fragment>', [
        '#include <map_fragment>',
        // round 19: the sharp picture by the ball is read only inside its square (outside, its weight was 0: same picture)
        '  vec2 nu = (vWPos.xz - uNear.xy) * uNear.z; vec2 ne = min(nu, 1.0 - nu);',
        '  if (min(ne.x, ne.y) > 0.0) { vec3 nc = texture2D(nearMap, nu).rgb; diffuseColor.rgb = mix(diffuseColor.rgb, nc, uNear.w * smoothstep(0.0, 0.12, min(ne.x, ne.y))); }',
        // round 9: clean, matte turf: no grain, only soft cloud shadows drifting over the course
        '  float cs = texture2D(detailMap, vWPos.xz * 0.0011 + vec2(uTime * 0.0012, uTime * 0.0007)).g;',
        '  diffuseColor.rgb *= mix(vec3(1.0), vec3(0.88, 0.90, 0.94), smoothstep(0.56, 0.82, cs));',
        // GLSL ES 1.0 has no tanh
        // round 5: the green mesh is drawn with its relief exaggerated; the tint works from the physical height
        // gate fix (Beta 1): the high side used to be the colour x (1 + tint), which pushed a light green's green channel past 255,
        // so the green by the camera went flat neon lime and lost its mowing; now it lifts part of the way, then toward a pale sunlit
        // green, which stays under 255 (about two thirds of the old lift in brightness, no hue shift). The low side is as it was.
        // Beta 1.1 (Taylor: "You just really can't see the breaks. The greens are so light"): the pale wash flattened the slopes. Back
        // to the colour x (1 + tint), scaled down as a whole where a channel would pass 0.95, so no neon and no washed-out green
        tint ? '  float tz = clamp((vWPos.y - uPinY) / (1.0 + (uRelief - 1.0) * vTintW) / uTintH, -8.0, 8.0); float te = exp(2.0 * tz);\n  float tk = uTintA * vTintW * (te - 1.0) / (te + 1.0);\n  vec3 tc = diffuseColor.rgb * (1.0 + tk); float tm = max(tc.r, max(tc.g, tc.b));\n  diffuseColor.rgb = tm > 0.95 ? tc * (0.95 / tm) : tc;' : '',
      ].join('\n'));
    };
    mat.customProgramCacheKey = () => 'detail' + amt + (tint ? 't' : '');
  }
  // gentle wind sway for foliage (template space, so it scales with each instance)
  function addSway(mat, base, amp) {
    mat.userData.sway = [base, amp];   // round 19: cullInst pads each tree's sphere by the most this can move it
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = shaderTime; sh.uniforms.uSway = swayAmt;
      sh.vertexShader = 'uniform float uTime;\nuniform float uSway;\n' + sh.vertexShader.replace('#include <begin_vertex>', [
        '#include <begin_vertex>',
        '  #ifdef USE_INSTANCING',
        '  vec2 ip = vec2(instanceMatrix[3][0], instanceMatrix[3][2]);',
        '  #else',
        '  vec2 ip = vec2(0.0);',
        '  #endif',
        '  float swH = max(transformed.y + ' + base.toFixed(2) + ', 0.0);',
        '  float swP = uTime * 1.3 + ip.x * 0.19 + ip.y * 0.23;',
        '  transformed.x += (sin(swP) + 0.35 * sin(swP * 2.7)) * uSway * swH * ' + amp.toFixed(4) + ';',
        '  transformed.z += cos(swP * 0.8) * uSway * swH * ' + (amp * 0.6).toFixed(4) + ';',
      ].join('\n'));
    };
    { const f0 = mat.onBeforeCompile; mat.onBeforeCompile = (sh) => { f0(sh); sh.fragmentShader = sh.fragmentShader.replace('#include <fog_fragment>', '  gl_FragColor.rgb += diffuseColor.rgb * vec3(0.38, 0.36, 0.22);\n#include <fog_fragment>'); }; }
    mat.customProgramCacheKey = () => 'sway' + base + '_' + amp;
  }

  /* ---- materials ---- */
  const matTerrain = new THREE.MeshLambertMaterial({ color: 0xffffff }); addDetail(matTerrain, 0.08);   // round 9: 0.3 -> 0.08
  const matGreen = new THREE.MeshLambertMaterial({ color: 0xffffff, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 }); addDetail(matGreen, 0, true);
  const matBack = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const matPeak = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false, emissive: 0x1c262c });
  const matFar = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });   // round 10: the distant tree line
  const matInst = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const matLeaf = new THREE.MeshLambertMaterial({ vertexColors: true }); addSway(matLeaf, 1.0, 0.016);
  const matPine = new THREE.MeshLambertMaterial({ vertexColors: true }); addSway(matPine, 0.0, 0.026);
  const matShrub = new THREE.MeshLambertMaterial({ vertexColors: true }); addSway(matShrub, 0.7, 0.02);
  const matPalm = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }); addSway(matPalm, 0.6, 0.03);   // round 18: fronds are single sheets
  const matWood = new THREE.MeshLambertMaterial({ vertexColors: true });
  // slope grid (round 5): ribbons a fixed number of CSS px wide, built from segment ends (position, other end, side)
  const matGrid = new THREE.ShaderMaterial({
    // round 29: uCup (pin x, pin z, r0, r1): the lines fade out between r1 and r0 m from the pin and are gone inside r0, so no line
    // ever crosses the hole (they were drawn 12 mm over the green, above the cup's depth lid, straight across the hole)
    // gate fix (Beta 1): uGap (m, the lines' spacing): a line fades out where the next line over is fewer than ~4 line widths away on
    // screen (vFade), so far off, where the lines pack together at a grazing angle, they no longer break into a shimmering moire
    uniforms: { uRes: { value: new THREE.Vector2(1, 1) }, uW: { value: 1.5 }, uColor: { value: new THREE.Color(PALETTE.cream) }, uA: { value: 0.35 }, uCup: { value: new THREE.Vector4(1e9, 1e9, 0, 1e-4) }, uGap: { value: 0.9 } },
    vertexShader: 'uniform vec2 uRes; uniform float uW; uniform float uGap; attribute vec3 other; attribute float side; varying vec2 vXZ; varying float vFade;\n' +
      'void main() { vec4 a = projectionMatrix * modelViewMatrix * vec4(position, 1.0); vec4 b = projectionMatrix * modelViewMatrix * vec4(other, 1.0);\n' +
      '  vXZ = (modelMatrix * vec4(position, 1.0)).xz;\n' +
      '  vec2 e = other.xz - position.xz; float el = length(e); e = el > 1e-6 ? e / el : vec2(1.0, 0.0);\n' +
      '  vec4 c = projectionMatrix * modelViewMatrix * vec4(position + vec3(-e.y, 0.0, e.x) * uGap, 1.0);\n' +
      '  vFade = (a.w > 0.0 && c.w > 0.0) ? smoothstep(uW * 1.0, uW * 2.2, length((c.xy / c.w - a.xy / a.w) * uRes * 0.5)) : 1.0;\n' +
      '  vec2 d = (b.xy / b.w - a.xy / a.w) * uRes; float l = length(d); d = l > 1e-6 ? d / l : vec2(1.0, 0.0);\n' +
      '  a.xy += vec2(-d.y, d.x) * side * uW / uRes * a.w; gl_Position = a; }',
    fragmentShader: 'uniform vec3 uColor; uniform float uA; uniform vec4 uCup; varying vec2 vXZ; varying float vFade;\n' +
      'void main() { float k = smoothstep(uCup.z, uCup.w, length(vXZ - uCup.xy)) * vFade; if (k <= 0.0) discard; gl_FragColor = vec4(uColor, uA * k); }',
    transparent: true, depthWrite: false });
  const matCupWall = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.BackSide });
  const matCupBottom = new THREE.MeshLambertMaterial({ color: 0x2b2017 });
  // depth-only lid at the cup: drawn after the cup and ball, before the green, so the green cannot paint over the hole
  const matCupMask = new THREE.MeshBasicMaterial({ colorWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -40 });
  const matDivot = new THREE.MeshLambertMaterial({ color: 0x6b5236 });   // round 13.1: the lifted turf's soil side (the scar itself is matDivotV)
  const matWater = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      shallow: { value: new THREE.Color(0x4a95c9) }, deep: { value: new THREE.Color(0x1f5b86) }, skyc: { value: new THREE.Color(0xd8e8f0) },
      sunDir: { value: new V3(0, 1, 0) }, time: { value: 0 }, noiseMap: { value: null },
    }]),
    vertexShader: [
      'varying vec3 vW;',
      '#include <fog_pars_vertex>',
      'void main() {',
      '  vec4 w = modelMatrix * vec4(position, 1.0);',
      '  vW = w.xyz;',
      '  vec4 mvPosition = viewMatrix * w;',
      '  gl_Position = projectionMatrix * mvPosition;',
      '  #include <fog_vertex>',
      '}',
    ].join('\n'),
    fragmentShader: [
      'uniform vec3 shallow; uniform vec3 deep; uniform vec3 skyc; uniform vec3 sunDir; uniform float time; uniform sampler2D noiseMap;',
      'varying vec3 vW;',
      '#include <fog_pars_fragment>',
      'void main() {',
      '  vec3 V = normalize(cameraPosition - vW);',
      '  float n1 = texture2D(noiseMap, vW.xz * 0.045 + vec2(time * 0.012, time * 0.008)).g;',
      '  float n2 = texture2D(noiseMap, vW.xz * 0.11 + vec2(-time * 0.016, time * 0.011)).g;',
      '  float n3 = texture2D(noiseMap, vW.xz * 0.55 + vec2(time * 0.03, -time * 0.02)).b;',
      '  vec3 N = normalize(vec3((n1 + n2 - 1.0) * 0.2 + (n3 - 0.5) * 0.08, 1.0, (n2 - n1) * 0.2 + (n3 - 0.5) * 0.08));',
      '  float fres = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 4.0);',
      '  vec3 col = mix(deep, shallow, 0.45 + 0.4 * n1);',
      '  col = mix(col, skyc, clamp(0.06 + fres * 0.6, 0.0, 0.6));',
      '  vec3 H = normalize(sunDir + V);',
      '  col += vec3(1.0, 0.97, 0.88) * pow(max(dot(N, H), 0.0), 260.0) * 1.5;',
      '  float gl2 = texture2D(noiseMap, vW.xz * 1.9 + vec2(time * 0.05, time * 0.04)).r * texture2D(noiseMap, vW.zx * 1.3 - vec2(time * 0.04, 0.0)).r;',
      '  col += vec3(1.0, 0.98, 0.9) * smoothstep(0.66, 0.8, gl2) * (0.08 + 0.6 * pow(max(dot(N, H), 0.0), 24.0)) * (1.0 - smoothstep(20.0, 140.0, length(cameraPosition - vW)));',   // round 9
      '  gl_FragColor = vec4(col, 1.0);',
      '  #include <fog_fragment>',
      '}',
    ].join('\n'),
    fog: true,
    // round 29: a few depth steps toward the eye. The camera's near plane is 3 cm, so 1 km out the depth buffer can't tell apart
    // surfaces a metre or two apart: the sea shimmered in a grid where the course mesh or the far land lies just under it (Pebble,
    // Torrey, Old Course, Cypress from the flyover). The water now wins those ties; up close the step is millimetres
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4,
  });
  // round 19: the water keeps its 16x filtering (its glints read the noise at a grazing angle), on its own copy of the noise
  { const wt = new THREE.CanvasTexture(NOISE.rgb); wt.wrapS = wt.wrapT = THREE.RepeatWrapping; wt.anisotropy = maxAniso; matWater.uniforms.noiseMap.value = wt; }
  skyMat.uniforms.noiseMap.value = detailTex;
  matWater.uniforms.time = shaderTime;
  // gate fix (Beta 1): the open sea past a coastline (buildBackdrop) where the theme's coast has `haze` (0-1): the same water, its
  // haze reaching only that share as thick, so from a mesa 100 m up (Torrey Pines North) the Pacific 2-4 km out reads as ocean, not
  // as more sky. It shares the water's uniforms (time, colours, sun, fog), plus its own uFogK
  const matSea = new THREE.ShaderMaterial({ uniforms: Object.assign({ uFogK: { value: 1 } }, matWater.uniforms), vertexShader: matWater.vertexShader,
    fragmentShader: 'uniform float uFogK;\n' + matWater.fragmentShader.replace('#include <fog_fragment>', '#ifdef USE_FOG\n  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, smoothstep(fogNear, fogFar, fogDepth * uFogK));\n#endif'),
    fog: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 });

  /* ---- low-poly templates (built once) ---- */
  const SHARED = new Set();
  function mergeGeos(list) {
    const gs = list.map((g) => (g.index ? g.toNonIndexed() : g));
    let n = 0; for (const g of gs) n += g.attributes.position.count;
    const pos = new Float32Array(n * 3); let o = 0;
    for (const g of gs) { pos.set(g.attributes.position.array, o * 3); o += g.attributes.position.count; }
    const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    out.computeVertexNormals();
    return out;
  }
  // flat per-face color (grayscale or rgb) so instance tint multiplies it
  function shadeFaces(geo, fn) {
    const p = geo.attributes.position.array, col = new Float32Array(p.length);
    for (let f = 0; f < p.length / 9; f++) {
      const o = f * 9;
      const ax = p[o + 3] - p[o], ay = p[o + 4] - p[o + 1], az = p[o + 5] - p[o + 2];
      const bx = p[o + 6] - p[o], by = p[o + 7] - p[o + 1], bz = p[o + 8] - p[o + 2];
      let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx; const nl = Math.hypot(nx, ny, nz) || 1;
      nx /= nl; ny /= nl; nz /= nl;
      const v = fn((p[o] + p[o + 3] + p[o + 6]) / 3, (p[o + 1] + p[o + 4] + p[o + 7]) / 3, (p[o + 2] + p[o + 5] + p[o + 8]) / 3, nx, ny, nz, f);
      const r = typeof v === 'number' ? v : v[0], g = typeof v === 'number' ? v : v[1], b = typeof v === 'number' ? v : v[2];
      for (let k = 0; k < 3; k++) { col[o + k * 3] = r; col[o + k * 3 + 1] = g; col[o + k * 3 + 2] = b; }
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    SHARED.add(geo);
    return geo;
  }
  function tplCanopy(seed, nb, squash) {
    const r = E.mulberry32(seed), parts = [];
    for (let i = 0; i < nb; i++) {
      const g = new THREE.IcosahedronGeometry(1, 1);
      const rad = i === 0 ? 0.7 : 0.4 + r() * 0.28;
      const a = r() * 6.283, el = -0.25 + r() * 0.9, d = i === 0 ? 0 : 0.38 + r() * 0.24;
      g.scale(rad, rad * (0.82 + r() * 0.2), rad);
      g.translate(Math.cos(a) * Math.cos(el) * d, Math.sin(el) * d * 0.75 - 0.05, Math.sin(a) * Math.cos(el) * d);
      parts.push(g);
    }
    const m = mergeGeos(parts);
    if (squash) { m.scale(1, squash, 1); m.computeVertexNormals(); }
    return shadeFaces(m, (x, y, z, nx, ny, nz, f) => {
      const ao = 0.66 + 0.42 * E.smoothstep(-0.9, 0.8, y);
      const rim = 0.8 + 0.2 * Math.min(1, Math.hypot(x, y, z));
      return ao * rim * (0.89 + 0.2 * hash2(f * 1.7, seed));
    });
  }
  // round 10: tiers of drooping boughs with a zigzag hem, light on top and deep underneath
  function tplPine(seed) {
    const r = E.mulberry32(seed), T = [], tiers = 5, N = 12;
    for (let i = 0; i < tiers; i++) {
      const t0 = i / tiers, R = (1 - t0 * 0.8) * 0.98, y0 = t0 * 0.76, y1 = y0 + 0.36 - t0 * 0.08 + (i === tiers - 1 ? 0.04 : 0), ph = r() * 3, tip = [(r() - 0.5) * 0.06, y1, (r() - 0.5) * 0.06], P = [];
      for (let k = 0; k < N; k++) { const a = ph + k / N * 6.2832, o = k & 1, q = R * (o ? 0.7 : 1) * (0.92 + r() * 0.16); P.push([Math.cos(a) * q, y0 + (o ? 0.055 : -0.015) + r() * 0.012, Math.sin(a) * q]); }
      for (let k = 0; k < N; k++) { const a = P[k], b = P[(k + 1) % N]; T.push(...b, ...a, ...tip, ...a, ...b, 0, y0 + 0.1, 0); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(T), 3)); g.computeVertexNormals();
    return shadeFaces(g, (x, y, z, nx, ny, nz, f) => (ny < 0 ? 0.5 : 0.78 + 0.26 * y) * (0.9 + 0.2 * hash2(f, seed)));
  }
  function tplTrunk() {
    return shadeFaces(mergeGeos([new THREE.CylinderGeometry(0.6, 1, 1, 7, 1, true).translate(0, 0.5, 0)]), (x, y, z, nx, ny, nz, f) => (0.55 + 0.45 * y) * (0.9 + 0.2 * hash2(f, 3)));
  }
  function tplCactus() {
    const cap = (r, x, y) => new THREE.SphereGeometry(r, 10, 4, 0, 6.283, 0, Math.PI / 2).translate(x, y, 0);
    const parts = [
      new THREE.CylinderGeometry(0.38, 0.42, 3.9, 10).translate(0, 1.95, 0), cap(0.38, 0, 3.9),
      new THREE.CylinderGeometry(0.24, 0.24, 0.62, 8).rotateZ(Math.PI / 2).translate(0.6, 1.6, 0),
      new THREE.CylinderGeometry(0.24, 0.26, 1.3, 8).translate(0.88, 2.2, 0), cap(0.24, 0.88, 2.85),
      new THREE.CylinderGeometry(0.22, 0.22, 0.52, 8).rotateZ(Math.PI / 2).translate(-0.56, 2.3, 0),
      new THREE.CylinderGeometry(0.22, 0.24, 0.95, 8).translate(-0.8, 2.75, 0), cap(0.22, -0.8, 3.22),
    ];
    return shadeFaces(mergeGeos(parts), (x, y, z, nx, ny, nz, f) => (0.6 + 0.1 * y) * (f & 1 ? 0.9 : 1.04));
  }
  function tplRock(seed) {
    const g = new THREE.DodecahedronGeometry(1, 0), p = g.attributes.position;
    for (let k = 0; k < p.count; k++) {
      const x = p.getX(k), y = p.getY(k), z = p.getZ(k), j = 0.82 + 0.36 * hash2(x * 3.1 + seed, y * 2.7 + z * 1.3);
      p.setXYZ(k, x * j, y * j * 0.62, z * j * 0.85);
    }
    g.computeVertexNormals();
    return shadeFaces(g, (x, y, z, nx, ny, nz, f) => 0.62 + 0.38 * Math.max(0, ny) + 0.06 * hash2(f, seed));
  }
  const TPL = {
    canopy: [0, 1, 2, 3, 4].map((i) => tplCanopy(101 + i * 17, 4 + (i % 3))),
    pine: [0, 1].map((i) => tplPine(301 + i * 7)),
    shrub: [0, 1].map((i) => tplCanopy(501 + i * 13, 4, 0.66)),
    trunk: tplTrunk(), cactus: tplCactus(), rock: [0, 1].map((i) => tplRock(701 + i * 5)),
  };
  const GEO = { stake: new THREE.BoxGeometry(0.1, 1.0, 0.1).translate(0, 0.5, 0), ropePost: new THREE.CylinderGeometry(0.022, 0.03, 0.95, 6).translate(0, 0.475, 0),   // round 20: the gallery rope's posts (ROPE.post tall)
     chair: (() => {   // round 17.1: a folding chair (seat toward +z)
    const L = [new THREE.BoxGeometry(0.46, 0.035, 0.4).translate(0, 0.43, 0.08), new THREE.BoxGeometry(0.46, 0.34, 0.03).rotateX(-0.16).translate(0, 0.66, -0.13)];
    for (const x of [-0.21, 0.21]) { L.push(new THREE.BoxGeometry(0.025, 0.62, 0.025).rotateX(0.55).translate(x, 0.27, 0.06)); L.push(new THREE.BoxGeometry(0.025, 0.62, 0.025).rotateX(-0.55).translate(x, 0.27, 0.06)); }
    const g = mergeGeos(L); return g; })() };   // round 17: the gallery ropes' stakes
  SHARED.add(GEO.stake);
  const dotTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 32;
    // gate fix (Beta 1): a soft pale-green dot, not a hard white disc (on a still frame the drifting slope dots read as white specks
    // all over the green); alphaTest 0.2 trims it to about 10 px of the 32
    const g = c.getContext('2d'), gr = g.createRadialGradient(16, 16, 0, 16, 16, 14); gr.addColorStop(0, 'rgba(250,252,240,1)'); gr.addColorStop(0.7, 'rgba(250,252,240,0.95)'); gr.addColorStop(1, 'rgba(250,252,240,0)');   // Beta 1.1: near the old white disc again (the faint dots hid the slope's direction), only its edge soft
    g.fillStyle = gr; g.fillRect(0, 0, 32, 32);
    return new THREE.CanvasTexture(c);
  })();

  // Beta 1.2 (Taylor, Dec 29: break dots White or Charcoal, both slightly translucent; Charcoal to start, it reads on the lighter greens)
  function dotLook() {
    const P = world.dots; if (!P) return; const w = save.settings.dots === 'white';
    P.material.color.setHex(w ? 0xffffff : 0x2a2d2f); P.material.opacity = w ? 0.72 : 0.7; P.material.needsUpdate = true;
  }

  /* ---- plants: engine trees (they have collision) plus framing tree lines, shrubs and rocks ---- */
  function makePlants(hole, th) {
    const P = [], SH = [];
    const rnd = E.mulberry32(hole.cfg.seed ^ 0x3c3c);
    const pick = (arr) => arr[Math.floor(rnd() * arr.length) % arr.length];
    const canopyTree = (x, z, y, cy, cr, tr, ry, colors) => {
      P.push({ g: 'trunk', x, y: y - 0.3, z, ry, sx: tr, sy: cy - cr * 0.3 + 0.3, sz: tr, c: th.trunk, v: 0.12 });
      P.push({ g: 'canopy' + Math.floor(rnd() * 5), x, y: y + cy, z, ry, sx: cr, sy: cr * (0.85 + rnd() * 0.15), sz: cr, c: pick(colors), v: 0.12 });
      SH.push({ x, z, h: cy, r: cr * 0.95, e: cr * 0.9, t: tr });
    };
    const pineTree = (x, z, y, trunkH, ch, cr, tr, ry) => {
      P.push({ g: 'trunk', x, y: y - 0.3, z, ry, sx: tr, sy: trunkH + ch * 0.3, sz: tr, c: th.trunk, v: 0.12 });
      P.push({ g: 'pine' + Math.floor(rnd() * 2), x, y: y + trunkH * 0.75, z, ry, sx: cr, sy: ch, sz: cr, c: pick(th.pine), v: 0.1 });
      SH.push({ x, z, h: trunkH + ch * 0.35, r: cr * 0.7, e: ch * 0.45, t: tr });
    };
    const shrub = (x, z, y, cr, ry, colors) => {
      P.push({ g: 'shrub' + Math.floor(rnd() * 2), x, y: y + cr * 0.12, z, ry, sx: cr, sy: cr * 0.95, sz: cr, c: pick(colors), v: 0.12 });
      SH.push({ x, z, h: cr * 0.45, r: cr * 0.9, e: cr * 0.45, t: 0 });
    };
    const cactus = (x, z, y, sc, ry) => {
      P.push({ g: 'cactus', x, y: y - 0.15, z, ry, sx: sc, sy: sc, sz: sc, c: pick(th.cactus), v: 0.1 });
      SH.push({ x, z, h: 2.0 * sc, r: 0.6 * sc, e: 2 * sc, t: 0 });
    };
    const rock = (x, z, y, s, ry) => {
      P.push({ g: 'rock' + Math.floor(rnd() * 2), x, y: y - s * 0.22, z, ry, sx: s, sy: s, sz: s, c: pick(th.rock), v: 0.1 });
      SH.push({ x, z, h: s * 0.2, r: s * 0.95, e: s * 0.2, t: 0 });
    };
    const S18 = hole.real ? sceneryOf(hole) : null;
    for (const t of hole.trees) {
      const ry = t.rnd * 6.283;
      if (t.kit) { kitTree(P, SH, t, th, S18, rnd); continue; }   // round 18: the tree's species (its kit)
      if (t.kind === 'round') canopyTree(t.x, t.z, t.y, t.cy, t.cr, t.trunkR, ry, th.leaves);
      else if (t.kind === 'pine') pineTree(t.x, t.z, t.y, t.trunkH, t.ch, t.cr, t.trunkR, ry);
      else if (t.kind === 'shrub') shrub(t.x, t.z, t.y, t.cr, ry, rnd() < 0.3 && th.flower.length ? th.flower : th.shrub);
      else if (t.kind === 'cactus') cactus(t.x, t.z, t.y, t.trunkH / 4.2, ry);
    }
    if (hole.real) return { list: P, shadows: SH };   // round 8: the surveyed trees are the whole picture
    // framing tree lines beyond the out-of-bounds stakes
    const style = th.style, L = hole.len;
    const ok = (x, z) => !hole.pondAt(x, z) && hole.footQ(x, z) > 2.6 && x * x + z * z > 28 * 28;
    const frame = (x, z) => {
      if (!ok(x, z)) return;
      const y = hole.height(x, z), ry = rnd() * 6.283, q = rnd();
      if (style === 'park') {
        if (q < 0.32) pineTree(x, z, y, 2 + rnd() * 1.5, 9 + rnd() * 5, 2.6 + rnd() * 1, 0.32, ry);
        else canopyTree(x, z, y, 5.5 + rnd() * 2.5, 3.4 + rnd() * 1.6, 0.4, ry, th.leaves);
      } else if (style === 'forest') {
        if (q < 0.45) pineTree(x, z, y, 2.2 + rnd() * 1.5, 11 + rnd() * 6, 2.8 + rnd() * 1.1, 0.34, ry);
        else canopyTree(x, z, y, 6 + rnd() * 2.5, 3.6 + rnd() * 1.6, 0.42, ry, th.leaves);
      } else if (style === 'links') {
        if (q < 0.07) canopyTree(x, z, y, 3.2, 2.6 + rnd(), 0.3, ry, th.leaves);
        else shrub(x, z, y, 1.3 + rnd() * 1.6, ry, rnd() < 0.3 ? th.flower : th.shrub);
      } else {
        if (q < 0.42) cactus(x, z, y, 0.8 + rnd() * 0.6, ry);
        else if (q < 0.75) shrub(x, z, y, 0.8 + rnd() * 0.9, ry, th.shrub);
        else rock(x, z, y, 1.2 + rnd() * 2.6, ry);
      }
    };
    const rows = style === 'forest' ? 3 : style === 'desert' ? 1 : 2;
    const step = style === 'desert' ? 10 : style === 'links' ? 6 : 5.5;
    for (const side of [-1, 1]) for (let s = -60; s < L + 64; s += step * (0.75 + rnd() * 0.5)) {
      for (let r = 0; r < rows; r++) {
        if (style === 'desert' && rnd() < 0.4) continue;
        const p = centerPt(hole, s), off = side * (hole.obDist + 6 + r * 8.5 + rnd() * 5);
        frame(p.x + p.nx * off + (rnd() - 0.5) * 3, p.z + p.nz * off + (rnd() - 0.5) * 3);
      }
    }
    for (let s = L + 54; s < L + 66; s += 7) for (let o = -hole.obDist - 20; o <= hole.obDist + 20; o += step * (0.8 + rnd() * 0.4)) {
      const p = centerPt(hole, s); frame(p.x + p.nx * o, p.z + p.nz * o);
    }
    for (let s = -64; s < -52; s += 7) for (let o = -hole.obDist; o <= hole.obDist; o += step * 1.4) {
      const p = centerPt(hole, s); frame(p.x + p.nx * o, p.z + p.nz * o);
    }
    // rocks scattered in the rough on the rugged courses
    const nRocks = style === 'desert' ? 46 : style === 'links' ? 16 : 6;
    for (let i = 0; i < nRocks; i++) {
      const s = rnd() * L, p = centerPt(hole, s), side = rnd() < 0.5 ? -1 : 1;
      const off = side * (Math.max(hole.fwHalf(s), hole.W * 0.6) + 8 + rnd() * (hole.obDist - hole.W * 0.6));
      const x = p.x + p.nx * off, z = p.z + p.nz * off;
      if (!ok(x, z)) continue;
      let bad = false; for (const b of hole.bunkers) if (hole.ellQ(b, x, z) < 1.5) { bad = true; break; }
      if (bad) continue;
      rock(x, z, hole.height(x, z), 0.35 + rnd() * (style === 'desert' ? 1.4 : 0.8), rnd() * 6.283);
    }
    return { list: P, shadows: SH };
  }

  /* ---- round 19: frustum culling for the big static layers ----
     three.js culls a whole mesh by one bounding sphere, and instanced meshes not at all (they had frustumCulled off), so every
     frame drew every tree of the hole, the far and back trees all round the course, the whole hole's ground and the whole course
     mesh, also behind the camera: at a tee only 25-35% of the triangles drawn were in view, at a putt about 12%. Two ways round
     it, both drawing exactly the same picture:
     - cullInst(m): each frame the camera moved, the instances whose bounding sphere is in view are packed to the front of the
       instance buffers and only they are drawn (one draw call as before). For layers whose instances never change after the build.
     - cullTiles(geo, mat, tiles): a big static mesh drawn as square tiles that share its buffers (one index, sorted by tile, and
       a draw range each), each with its own bounding sphere, so three skips the tiles out of view.
     CULL.on = false (tests) builds and draws as round 18 did. */
  const CULL = { on: true, list: [], cam: new Float32Array(32), fr: new THREE.Frustum(), pm: new THREE.Matrix4(), moved: true, inst: 0, drawn: 0 };
  function cullInst(m, pad) {
    if (!CULL.on || !m.count) return m;
    const geo = m.geometry; if (!geo.boundingSphere) geo.computeBoundingSphere();
    const n = m.count, src = m.instanceMatrix.array.slice(0, n * 16), col = m.instanceColor ? m.instanceColor.array.slice(0, n * 3) : null;
    // the wind's sway (addSway) moves a vertex at template height y by up to 1.35 x uSway x (y + base) x amp, uSway up to ~2.5
    const sw = m.material.userData.sway, bs = geo.boundingSphere, swPad = sw ? 1.35 * 2.5 * (bs.center.y + bs.radius + sw[0]) * sw[1] * 1.6 : 0;
    CULL.list.push({ m, n, src, col, pad: pad || 0, swPad, c: null, r: null, vis: new Uint8Array(n).fill(1) });
    m.frustumCulled = false; CULL.moved = true;
    return m;
  }
  // the sphere of each instance in world space: the template's sphere through the instance and the mesh's world matrix
  const _cv = new THREE.Vector3(), _cm = new THREE.Matrix4();
  function cullPrep(e) {
    const m = e.m, bs = m.geometry.boundingSphere, n = e.n, A = e.src; m.updateWorldMatrix(true, false);
    e.c = new Float32Array(n * 3); e.r = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      _cm.fromArray(A, i * 16).premultiply(m.matrixWorld);
      _cv.copy(bs.center).applyMatrix4(_cm); e.c[i * 3] = _cv.x; e.c[i * 3 + 1] = _cv.y; e.c[i * 3 + 2] = _cv.z;
      e.r[i] = (bs.radius * 1.02 + e.swPad) * _cm.getMaxScaleOnAxis() + e.pad;
    }
  }
  function cullFrame() {
    if (!CULL.on) return;
    camera.updateMatrixWorld();
    const K = CULL.cam, a = camera.matrixWorld.elements, b = camera.projectionMatrix.elements;
    let same = !CULL.moved; CULL.moved = false;
    for (let i = 0; i < 16; i++) { if (K[i] !== a[i] || K[16 + i] !== b[i]) same = false; K[i] = a[i]; K[16 + i] = b[i]; }
    cullNear();
    cullPack(same);
  }
  // round 17's near patrons (up to 64 by the camera): one sphere round them, every frame (walkers move them)
  function cullNear() {
    const nr = CR.near;
    if (nr && nr.count) {
      const A = nr.instanceMatrix.array; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9;
      for (let i = 0; i < nr.count; i++) { const x = A[i * 16 + 12], y = A[i * 16 + 13], z = A[i * 16 + 14]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; }
      const g = nr.geometry, sp = g.boundingSphere || (g.boundingSphere = new THREE.Sphere());
      sp.center.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); sp.radius = Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2 + 3;
      nr.frustumCulled = true;
    }
  }
  // the instanced layers, packed when the camera moved (split from cullFrame: smaller functions stay optimized, no garbage)
  function cullPack(same) {
    if (same) return;
    CULL.pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); CULL.fr.setFromProjectionMatrix(CULL.pm);
    const P = CULL.fr.planes; let tot = 0, drawn = 0;
    for (let j = 0; j < 6; j++) CROWD_U.uPl.value[j].set(P[j].normal.x, P[j].normal.y, P[j].normal.z, P[j].constant);   // the patrons' own test (patronShader)
    CROWD_U.uPlOn.value = 1;
    for (let li = 0; li < CULL.list.length; li++) {
      const e = CULL.list[li]; if (!e.c) cullPrep(e);
      const m = e.m, C = e.c, R = e.r, S = e.src, D = m.instanceMatrix.array, SC = e.col, DC = SC ? m.instanceColor.array : null;
      // which are in view; nothing to pack or send when that set is the one already drawn
      const V = e.vis; let k = 0, ch = false;
      for (let i = 0; i < e.n; i++) {
        const x = C[i * 3], y = C[i * 3 + 1], z = C[i * 3 + 2], r = -R[i]; let inV = 1;
        for (let j = 0; j < 6; j++) { const q = P[j], nn = q.normal; if (nn.x * x + nn.y * y + nn.z * z + q.constant < r) { inV = 0; break; } }
        if (V[i] !== inV) { V[i] = inV; ch = true; }
        k += inV;
      }
      tot += e.n; drawn += k;
      if (!ch) continue;
      k = 0;
      for (let i = 0; i < e.n; i++) {
        if (!V[i]) continue;
        for (let t = 0; t < 16; t++) D[k * 16 + t] = S[i * 16 + t];
        if (SC) { DC[k * 3] = SC[i * 3]; DC[k * 3 + 1] = SC[i * 3 + 1]; DC[k * 3 + 2] = SC[i * 3 + 2]; }
        k++;
      }
      // the packed part only goes up (r128: updateRange, reset after the upload)
      {
        const im = m.instanceMatrix; im.updateRange.offset = 0; im.updateRange.count = k * 16; im.needsUpdate = true;
        if (SC) { const ic = m.instanceColor; ic.updateRange.offset = 0; ic.updateRange.count = k * 3; ic.needsUpdate = true; }
      }
      m.count = k; m.layers.mask = k > 0 ? 1 : 0;   // none in view: skipped by three (layers, so `visible` stays the game's and tests')
    }
    CULL.inst = tot; CULL.drawn = drawn;
  }
  // a big static indexed mesh as square tiles of `tile` metres over `box` (x / z): each triangle goes to the tile of its centre, the
  // index is re-sorted by tile, and each tile is a mesh with a draw range in it, sharing every buffer (and its bounding sphere from
  // its own triangles). Returns the tile meshes, to add in the place of one mesh
  function cullTiles(geo, mat, tile, box) {
    const ix = geo.index.array, P = geo.attributes.position.array, nt = ix.length / 3;
    const tx = Math.max(1, Math.ceil((box.maxX - box.minX) / tile)), tz = Math.max(1, Math.ceil((box.maxZ - box.minZ) / tile));
    const tOf = new Int32Array(nt), cnt = new Int32Array(tx * tz);
    for (let t = 0; t < nt; t++) {
      const a = ix[t * 3], b2 = ix[t * 3 + 1], c = ix[t * 3 + 2];
      const x = (P[a * 3] + P[b2 * 3] + P[c * 3]) / 3, z = (P[a * 3 + 2] + P[b2 * 3 + 2] + P[c * 3 + 2]) / 3;
      const i = clamp(Math.floor((x - box.minX) / tile), 0, tx - 1), j = clamp(Math.floor((z - box.minZ) / tile), 0, tz - 1);
      tOf[t] = j * tx + i; cnt[j * tx + i]++;
    }
    const start = new Int32Array(tx * tz + 1); for (let k = 0; k < tx * tz; k++) start[k + 1] = start[k] + cnt[k];
    const out = new (ix instanceof Uint32Array || P.length / 3 > 65535 ? Uint32Array : Uint16Array)(ix.length), fill = start.slice(0, tx * tz);
    const lo = [], hi = [];
    for (let k = 0; k < tx * tz; k++) { lo.push(new THREE.Vector3(1e9, 1e9, 1e9)); hi.push(new THREE.Vector3(-1e9, -1e9, -1e9)); }
    for (let t = 0; t < nt; t++) {
      const k = tOf[t], o = fill[k]++ * 3;
      for (let q = 0; q < 3; q++) { const v = ix[t * 3 + q]; out[o + q] = v; const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2], L = lo[k], H = hi[k]; if (x < L.x) L.x = x; if (y < L.y) L.y = y; if (z < L.z) L.z = z; if (x > H.x) H.x = x; if (y > H.y) H.y = y; if (z > H.z) H.z = z; }
    }
    geo.setIndex(new THREE.BufferAttribute(out, 1));
    const meshes = [];
    for (let k = 0; k < tx * tz; k++) {
      if (!cnt[k]) continue;
      const g = new THREE.BufferGeometry();
      for (const a in geo.attributes) g.setAttribute(a, geo.attributes[a]);
      g.setIndex(geo.index); g.setDrawRange(start[k] * 3, cnt[k] * 3);
      const bb = new THREE.Box3(lo[k], hi[k]); g.boundingBox = bb; g.boundingSphere = bb.getBoundingSphere(new THREE.Sphere());
      const m = new THREE.Mesh(g, mat); m.frustumCulled = true; meshes.push(m);
    }
    return meshes;
  }

  const _vq = new THREE.Quaternion(), _vUp = new THREE.Vector3(0, 1, 0), _vD = new THREE.Vector3();
  function buildVegetation(P, group) {
    const by = {};
    for (const p of P) (by[p.g] = by[p.g] || []).push(p);
    for (const k in by) {
      const arr = by[k];
      let geo, mat;
      if (k === 'trunk') { geo = TPL.trunk; mat = matWood; }
      else if (k.startsWith('canopy')) { geo = TPL.canopy[+k.slice(6)]; mat = matLeaf; }
      else if (k.startsWith('pine')) { geo = TPL.pine[+k.slice(4)]; mat = matPine; }
      else if (k.startsWith('shrub')) { geo = TPL.shrub[+k.slice(5)]; mat = matShrub; }
      else if (k[0] === 'K') { const [kit, vi] = k.slice(1).split('|'); geo = (KIT_TPL[kit] || TPL.canopy)[+vi]; mat = PINEKITS[kit] ? matPine : kit === 'azalea' ? matLeaf : kit === 'gorse' || kit === 'shrub' ? matShrub : PALMS[kit] ? matPalm : matLeaf; }   // round 18
      else if (k === 'Xbloom') { geo = KIT_EXTRA.bloom; mat = matLeaf; }
      else if (k.startsWith('Xaz')) { geo = KIT_EXTRA[k[3] === 'A' ? 'azBloomA' : 'azBloomB'][+k.slice(5)]; mat = matLeaf; }   // round 33: azalea blossoms (same sway as their mound)
      else if (k === 'Xmoss') { geo = KIT_EXTRA.moss; mat = matLeaf; }
      else if (k === 'trunkPalm') { geo = KIT_EXTRA.trunkPalm; mat = matWood; }
      else if (k === 'cactus') { geo = TPL.cactus; mat = matWood; }
      else { geo = TPL.rock[+k.slice(4)]; mat = matWood; }
      const m = new THREE.InstancedMesh(geo, mat, arr.length);
      m.frustumCulled = false;
      arr.forEach((p, i) => {
        _obj.position.set(p.x, p.y, p.z); _obj.rotation.set(0, p.ry, 0); _obj.scale.set(p.sx, p.sy, p.sz);
        if (p.tx || p.tz) { _vq.setFromUnitVectors(_vUp, _vD.set(p.tx, Math.sqrt(Math.max(0.2, 1 - p.tx * p.tx - p.tz * p.tz)), p.tz)); _obj.quaternion.premultiply(_vq); }   // round 18: a leaning trunk
        _obj.updateMatrix();
        m.setMatrixAt(i, _obj.matrix);
        tmpC.setHex(p.c).multiplyScalar(1 - p.v + Math.random() * p.v * 2);
        m.setColorAt(i, tmpC);
      });
      m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true;
      group.add(cullInst(m));   // round 19
    }
  }

