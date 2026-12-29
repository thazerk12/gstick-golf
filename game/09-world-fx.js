  /* ---- clouds ---- */
  const CLOUD = {
    meadow: { n: 26, lit: 0xffffff, shade: 0xc4d0de, base: 0xaebccc, h0: 170, h1: 430 },
    links: { n: 36, lit: 0xf3f5f7, shade: 0xb7c1cc, base: 0xa1abb7, h0: 130, h1: 320 },
    desert: { n: 10, lit: 0xfffaf3, shade: 0xdbd1c7, base: 0xc9bbad, h0: 260, h1: 540 },
    autumn: { n: 22, lit: 0xfdfcfa, shade: 0xc3c8d1, base: 0xadb3bf, h0: 190, h1: 440 },
  };
  // round 11
  CLOUD['pebble-beach'] = CLOUD['cypress-point'] = CLOUD['torrey-south'] = CLOUD['torrey-north'] = { n: 20, lit: 0xffffff, shade: 0xc9d3de, base: 0xb3bfcc, h0: 190, h1: 460 };
  CLOUD['sawgrass-stadium'] = { n: 30, lit: 0xffffff, shade: 0xc2ccd8, base: 0xa9b6c4, h0: 230, h1: 520 };
  CLOUD['old-course'] = CLOUD.links;
  CLOUD['royal-melbourne-west'] = CLOUD['royal-melbourne-composite'] = { n: 24, lit: 0xffffff, shade: 0xc7d0da, base: 0xb0bccb, h0: 200, h1: 480 };   // round 13
  const cloudSrc = new THREE.IcosahedronGeometry(1, 1).attributes.position.array;
  const matCloud = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false });
  function buildClouds(hole, th, group, sun) {
    const cfg = CLOUD[hole.courseKey] || CLOUD.meadow;
    const rand = E.mulberry32(hole.cfg.seed ^ 0xc10d);
    const cx = hole.green.x / 2, cz = hole.green.z / 2, baseY = hole.tee.y;
    const cLit = new THREE.Color(cfg.lit), cSh = new THREE.Color(cfg.shade), cBase = new THREE.Color(cfg.base), cHz = new THREE.Color(th.fog);
    const col = new THREE.Color();
    const list = [];
    const a = new V3(), b = new V3(), c = new V3(), n = new V3(), t2 = new V3();
    for (let k = 0; k < cfg.n; k++) {
      const ang = rand() * Math.PI * 2, rad = 520 + Math.pow(rand(), 0.75) * 1750;
      const W = 60 + rand() * 150;
      const yaw = rand() * Math.PI * 2, cyw = Math.cos(yaw), syw = Math.sin(yaw);
      const nb = 4 + Math.floor(rand() * 5);
      const haze = clamp((rad - 650) / 2600, 0, 0.42);
      const pos = [], cols = [];
      for (let i = 0; i < nb; i++) {
        const t = i / (nb - 1);
        const r = W * 0.2 * (0.55 + 0.6 * Math.sin(Math.PI * t)) * (0.8 + rand() * 0.45);
        const bx = (t - 0.5) * W * 0.85 + (rand() - 0.5) * W * 0.08;
        const bz = (rand() - 0.5) * W * 0.28;
        const by = r * (0.08 + rand() * 0.3), ry = r * (0.72 + rand() * 0.22);
        for (let v = 0; v < cloudSrc.length; v += 9) {
          const P = [a, b, c];
          for (let q = 0; q < 3; q++) {
            const lx = bx + cloudSrc[v + q * 3] * r, ly = Math.max(0, by + cloudSrc[v + q * 3 + 1] * ry), lz = bz + cloudSrc[v + q * 3 + 2] * r;
            P[q].set(lx * cyw + lz * syw, ly, -lx * syw + lz * cyw);
          }
          n.subVectors(b, a).cross(t2.subVectors(c, a));
          const nl = n.length(); if (nl < 1e-6) continue;
          n.divideScalar(nl);
          if (n.y < -0.6) col.copy(cBase);
          else {
            const lam = Math.max(0, n.dot(sun));
            col.copy(cSh).lerp(cLit, clamp(0.28 + 0.6 * lam + 0.22 * Math.max(0, n.y), 0, 1));
            if (n.y < 0) col.lerp(cBase, -n.y * 0.6);
          }
          col.lerp(cHz, haze);
          for (const p of P) { pos.push(p.x, p.y, p.z); cols.push(col.r, col.g, col.b); }
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
      const m = new THREE.Mesh(geo, matCloud);
      m.position.set(cx + Math.sin(ang) * rad, baseY + cfg.h0 + rand() * (cfg.h1 - cfg.h0), cz + Math.cos(ang) * rad);
      m.renderOrder = -50;
      group.add(m); list.push(m);
    }
    return list;
  }
  function updateClouds(dt) {
    const h = G.hole; if (!h || !world.clouds) return;
    const w = h.wind, sp = 0.8 + w.speed * 0.35;
    const dx = w.speed > 0.1 ? w.x / w.speed : 0.7, dz = w.speed > 0.1 ? w.z / w.speed : 0.7;
    const cx = h.green.x / 2, cz = h.green.z / 2;
    for (const m of world.clouds) {
      m.position.x += dx * sp * dt; m.position.z += dz * sp * dt;
      if ((m.position.x - cx) * dx + (m.position.z - cz) * dz > 2300) { m.position.x -= dx * 4500; m.position.z -= dz * 4500; }
    }
  }

  /* ---- rough lie (round 4): one flat, soft-edged dark ellipse under the ball while it rests in the rough; the ball is drawn
     sunk into it (updateBallVisual). Nothing else marks the rough: no grass blades ---- */
  const _lieN = { x: 0, y: 1, z: 0 };
  // show the lie at (x, z) if the ball rests there in the rough, else hide it
  // round 16.2: in a bunker the ball sits down in the sand (FEEL.sandLie: deeper if it came in hard, a plug), in its little crater
  function sandLie(x, z) {
    const h = G.hole, b = G.ball, L = FEEL.sandLie;
    craterMesh.visible = false; G.lieSand = 0;
    if (!h || x == null || Math.hypot(b.x - x, b.z - z) > 0.05 || h.surface(x, z) !== S.SAND) return;
    const hard = G.shot && G.shot.sandHit ? clamp(G.shot.sandHit / L.plugV, 0, 1) : 0;
    h.normal(x, z, _lieN); craterMesh.quaternion.setFromUnitVectors(_up, _v.set(_lieN.x, _lieN.y, _lieN.z));
    craterMesh.rotateY(G.shot ? Math.atan2(Math.sin(G.shot.aim), Math.cos(G.shot.aim)) : 0);
    const r = lerp(L.rest[0], L.rest[1], hard);
    craterMesh.position.set(x, h.height(x, z) + 0.003, z); craterMesh.scale.set(r, 1, r * 1.15); craterMesh.visible = true;
    G.lieSand = lerp(L.sink[0], L.sink[1], hard); G.lieK = 0;
  }
  function lieDecal(x, z) {
    const h = G.hole, b = G.ball, L = FEEL.lie;
    lieMesh.visible = false; G.lieRough = false;
    sandLie(x, z);
    if (!h || x == null || Math.hypot(b.x - x, b.z - z) > 0.05 || h.surface(x, z) !== S.ROUGH) return;
    h.normal(x, z, _lieN);
    lieMesh.quaternion.setFromUnitVectors(_up, _v.set(_lieN.x, _lieN.y, _lieN.z));
    lieMesh.rotateY(Math.atan2(h.pin.x - x, h.pin.z - z));
    lieMesh.position.set(x, h.height(x, z) + 0.002, z); lieMesh.scale.set(L.wid, 1, L.len);
    lieMesh.visible = true; G.lieRough = true; G.lieK = 0;
  }

  /* ---- impact debris and divots ---- */
  const PART_MAX = 260;
  const partMesh = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(1), new THREE.MeshLambertMaterial({ color: 0xffffff }), PART_MAX);
  partMesh.frustumCulled = false; partMesh.setColorAt(0, new THREE.Color(1, 1, 1)); partMesh.count = 0; scene.add(partMesh);
  const parts = [];
  function spawnDebris(lie, club, x, y, z, dx, dz, pw) {
    const th = world.th; if (!th) return;
    let n, cols, size, up, fwd, spread;
    if (lie === S.SAND) { n = 110; cols = [th.sand, th.sandRim, 0xf5ecd0]; size = 0.012; up = 4.5; fwd = 3.5; spread = 2.6; }
    else if (club.id === 'DR' || club.id === '3W') { n = 14; cols = th.grass; size = 0.01; up = 1.5; fwd = 3; spread = 1; }
    else if (lie === S.ROUGH) { n = 50; cols = th.grass; size = 0.012; up = 2.8; fwd = 5; spread = 1.6; }
    else { n = 44; cols = [th.fairway, th.fairway2, 0x6a5232, 0x5a4428]; size = 0.014; up = 2.6 + pw; fwd = 6 * pw + 2; spread = 1.1; }
    for (let i = 0; i < n; i++) {
      const rx = (Math.random() - 0.5) * spread, f = fwd * (0.4 + Math.random() * 0.9);
      parts.push({
        x: x + dx * 0.05, y: y + 0.01, z: z + dz * 0.05,
        vx: dx * f + dz * rx * f * 0.4, vy: up * (0.4 + Math.random() * 0.9), vz: dz * f - dx * rx * f * 0.4,
        life: 0.9 + Math.random() * 0.8, s: size * (0.6 + Math.random() * 0.9), c: cols[i % cols.length], r: Math.random() * 6, w: (Math.random() - 0.5) * 20,
      });
    }
    if (parts.length > PART_MAX) parts.splice(0, parts.length - PART_MAX);
  }
  function updateParticles(dt) {
    if (!parts.length) { partMesh.count = 0; return; }
    const h = G.hole;
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.life -= dt; if (p.life <= 0) { parts.splice(i, 1); continue; }
      if (p.float) { const dr = Math.exp(-dt * 3); p.vx *= dr; p.vz *= dr; p.vy *= dr; } else p.vy -= 9.8 * dt;   // round 16.2: the sand cloud floats
      const drag = Math.exp(-dt * 1.4); p.vx *= drag; p.vz *= drag;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.r += p.w * dt;
      const gh = h ? hFast(p.x, p.z) : 0;
      if (p.y < gh + p.s) { p.y = gh + p.s; p.vx *= 0.2; p.vz *= 0.2; p.vy = 0; p.w *= 0.3; }
    }
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      _obj.position.set(p.x, p.y, p.z); _obj.rotation.set(p.r, p.r * 0.7, 0);
      _obj.scale.setScalar(p.s * Math.min(1, p.life * 2)); _obj.updateMatrix();
      partMesh.setMatrixAt(i, _obj.matrix); partMesh.setColorAt(i, tmpC.setHex(p.c));
    }
    partMesh.count = parts.length;
    partMesh.instanceMatrix.needsUpdate = true; if (partMesh.instanceColor) partMesh.instanceColor.needsUpdate = true;
  }
  // round 13.1: the divot. It was one flat dark-brown oval, which read as a hole in the ground. Now a torn scar: a squarish, ragged
  // strip of bare soil (lighter in the middle, darker at the torn edge) inside a thin ring of bruised turf that fades into the grass,
  // a little scuffed on the near side, plus the lifted piece of turf lying upside down a short way ahead. Shaded per vertex (one
  // small mesh each); the turf colours come from the course's theme
  const divotGeo = new THREE.CircleGeometry(1, 14).rotateX(-Math.PI / 2); SHARED.add(divotGeo);
  const matDivotV = new THREE.MeshLambertMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -12 });
  const divotProbe = new THREE.Mesh(divotGeo, matDivot); divotProbe.visible = false; scene.add(divotProbe); // lets compile() cover matDivot
  const divotProbe2 = new THREE.Mesh(divotGeo, matDivotV); divotProbe2.visible = false; scene.add(divotProbe2);
  const turfGeo = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0); SHARED.add(turfGeo);
  function divotGeom(rnd, turf) {
    const N = 18, P = [0, 0, 0], C = [], I = [], col = (hx, k) => { const c = new THREE.Color(hx); return [c.r * k, c.g * k, c.b * k]; };
    const soil = [0.5, 0.38, 0.25], soilD = [0.36, 0.27, 0.17], bruise = col(turf, 0.78), edge = col(turf, 1);
    C.push(...soil);
    const rad = [];
    for (let j = 0; j < N; j++) {
      const a = j / N * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
      // a superellipse (squarish, as a clubface cuts it) with a ragged edge
      const r = Math.pow(Math.pow(Math.abs(ca), 3) + Math.pow(Math.abs(sa), 3), -1 / 3) * (0.86 + 0.24 * rnd());
      rad.push([sa * r, ca * r]);
    }
    for (const [k, c] of [[0.6, soil], [1, soilD], [1.22, bruise], [1.5, edge]]) for (let j = 0; j < N; j++) {
      const q = rad[j], back = q[1] < 0 ? 1 + 0.25 * -q[1] : 1;   // the near end (z < 0) is scuffed longer
      P.push(q[0] * k, 0, q[1] * k * (k > 1 ? back : 1)); C.push(...c);
    }
    for (let j = 0; j < N; j++) I.push(0, 1 + j, 1 + (j + 1) % N);
    for (let ring = 0; ring < 3; ring++) for (let j = 0; j < N; j++) {
      const a = 1 + ring * N + j, b = 1 + ring * N + (j + 1) % N; I.push(a, a + N, b, b, a + N, b + N);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
  }
  function addDivot(x, z, aim, pw, lie) {
    if (!world.group || !world.th) return;
    const th = world.th, rnd = E.mulberry32((Math.random() * 1e9) | 0), turf = lie === S.ROUGH ? th.rough : th.fairway;
    // round 13.1 (Taylor): it shows at contact, then fades as if it had been fixed (each divot has its own material to fade)
    const mat = matDivotV.clone(), matT = matDivot.clone(); mat.transparent = matT.transparent = true;
    const m = new THREE.Mesh(divotGeom(rnd, turf), mat);
    const L = 0.07 + 0.05 * pw, Wd = 0.026 + 0.012 * pw, ax = x + Math.sin(aim) * (0.06 + L), az = z + Math.cos(aim) * (0.06 + L);
    m.position.set(ax, G.hole.height(ax, az) + 0.003, az); m.rotation.y = aim;
    m.scale.set(Wd, 1, L);
    world.group.add(m);
    // the turf it took, upside down (soil up) a short way along the shot, turned at random
    const tl = 0.7 + 1.1 * pw * rnd(), side = (rnd() - 0.5) * 0.5, tx = ax + Math.sin(aim) * tl + Math.cos(aim) * side, tz = az + Math.cos(aim) * tl - Math.sin(aim) * side;
    const tm = new THREE.Mesh(turfGeo, matT);
    tm.position.set(tx, G.hole.height(tx, tz) - 0.002, tz); tm.rotation.set(0, aim + (rnd() - 0.5) * 2.4, (rnd() - 0.5) * 0.3);
    tm.scale.set(Wd * 1.6, 0.012, L * 1.5);
    world.group.add(tm);
    divots.push({ t: 0, mats: [mat, matT], meshes: [m, tm], group: world.group });
  }
  const divots = [];
  // fade each divot out FEEL.divot.hold s after it was made, over FEEL.divot.fade s, then remove it
  function updateDivots(dt) {
    const D = FEEL.divot;
    for (let i = divots.length - 1; i >= 0; i--) {
      const v = divots[i]; v.t += dt;
      const a = 1 - E.smoothstep(D.hold, D.hold + D.fade, v.t);
      for (const mt of v.mats) mt.opacity = a;
      if (a <= 0 || v.group !== world.group) {
        for (const ms of v.meshes) { if (ms.parent) ms.parent.remove(ms); if (!SHARED.has(ms.geometry)) ms.geometry.dispose(); }
        for (const mt of v.mats) mt.dispose();
        divots.splice(i, 1);
      }
    }
  }

  // round 8: a small puff of grass where the ball lands (more, and higher, the harder it lands), kicked a little along its way
  function spawnPuff(surf, x, z, vx, vz, amt) {
    const th = world.th, L = FEEL.land; if (!th) return;
    const y = hFast(x, z), n = Math.round(lerp(L.n0, L.n1, amt)), cols = surf === S.GREEN ? [th.green, th.green2, th.fringe] : surf === S.FAIRWAY || surf === S.TEE ? [th.fairway, th.fairway2, th.first] : th.grass;
    const px = camera.position.distanceTo(_v.set(x, y, z)) * 2 * Math.tan(camera.fov * D2R / 2) / VH, r0 = Math.max(L.r, L.minPx / 2 * px);
    // the bits are lighter and darker than the turf under them: in its own colours the puff couldn't be seen
    const tone = (c, k) => k > 0 ? new THREE.Color(c).lerp(new THREE.Color(0xf2f0b8), k).getHex() : new THREE.Color(c).multiplyScalar(1 + k).getHex();
    const sp = Math.hypot(vx, vz) || 1, f = Math.min(1.6, sp * 0.12), up = Math.max(L.up, Math.sqrt(2 * E.G * L.minRise * px)) * (0.45 + 0.55 * amt);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283, o = (0.2 + Math.random() * 0.8) * up * 0.6;
      parts.push({ x, y: y + 0.01, z, vx: vx / sp * f * Math.random() + Math.cos(a) * o, vy: up * (0.35 + Math.random() * 0.65), vz: vz / sp * f * Math.random() + Math.sin(a) * o,
        life: lerp(L.life[0], L.life[1], Math.random()), s: r0 * (0.6 + Math.random() * 0.8), c: tone(cols[i % cols.length], L.tones[i % L.tones.length]), r: Math.random() * 6, w: (Math.random() - 0.5) * 20 });
    }
    if (parts.length > PART_MAX) parts.splice(0, parts.length - PART_MAX);
  }
  // round 16.2: landings by lie. Sand: a spray of grains thrown up and forward, a soft pale cloud that hangs a moment, and a small
  // crater (a dark dish with a lighter thrown-up rim) left where it landed; the ball sits down in it (sandLie). One shared texture
  const craterTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
    const gr = g.createRadialGradient(32, 30, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(70,52,28,0.55)'); gr.addColorStop(0.45, 'rgba(90,70,40,0.35)'); gr.addColorStop(0.62, 'rgba(255,248,225,0.42)');
    gr.addColorStop(0.8, 'rgba(255,248,225,0.18)'); gr.addColorStop(1, 'rgba(255,248,225,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  })();
  const matCrater = new THREE.MeshBasicMaterial({ map: craterTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -18 });
  const craterGeo = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2); SHARED.add(craterGeo);
  const craterMesh = new THREE.Mesh(craterGeo, matCrater); craterMesh.visible = false; craterMesh.renderOrder = 2; scene.add(craterMesh);
  function addCrater(x, z, vx, vz, amt) {
    if (!world.group) return;
    const L = FEEL.sandLie, m = new THREE.Mesh(craterGeo, matCrater), r = lerp(L.crater[0], L.crater[1], amt);
    m.quaternion.setFromUnitVectors(_up, _v.set(hFast(x - 0.1, z) - hFast(x + 0.1, z), 0.2, hFast(x, z - 0.1) - hFast(x, z + 0.1)).normalize());
    m.rotateY(Math.atan2(vx, vz)); m.position.set(x, hFast(x, z) + 0.003, z); m.scale.set(r, 1, r * 1.35); m.renderOrder = 2;
    world.group.add(m);
  }
  function spawnSand(x, z, vx, vz, amt) {
    const th = world.th, L = FEEL.sandLie; if (!th) return;
    const y = hFast(x, z), sp = Math.hypot(vx, vz) || 1, ux = vx / sp, uz = vz / sp;
    const px = camera.position.distanceTo(_v.set(x, y, z)) * 2 * Math.tan(camera.fov * D2R / 2) / VH, g0 = Math.max(L.grain, L.minPx / 2 * px);
    const cols = [th.sand, th.sandRim, 0xf5ecd0, th.sand];
    const n = Math.round(lerp(L.n[0], L.n[1], amt));
    for (let i = 0; i < n; i++) {   // grains: a cone up and on along the ball's way, some back and to the sides
      const a = (Math.random() - 0.5) * 2.4, f = (0.3 + Math.random()) * lerp(1.2, 3.2, amt), side = Math.sin(a), fw = Math.cos(a) * (Math.random() < 0.8 ? 1 : -0.5);
      parts.push({ x: x + (Math.random() - 0.5) * 0.06, y: y + 0.01, z: z + (Math.random() - 0.5) * 0.06, vx: (ux * fw - uz * side) * f, vy: lerp(1.6, 3.6, amt) * (0.4 + Math.random() * 0.8), vz: (uz * fw + ux * side) * f,
        life: 0.5 + Math.random() * 0.6, s: g0 * (0.5 + Math.random() * 0.9), c: cols[i % cols.length], r: Math.random() * 6, w: (Math.random() - 0.5) * 20 });
    }
    for (let i = 0; i < L.puffs; i++) {   // the cloud: a few big pale soft-cornered bits that drift up slowly and shrink away
      const a = Math.random() * 6.283, o = 0.25 + Math.random() * 0.4;
      parts.push({ x, y: y + 0.03, z, vx: Math.cos(a) * o + ux * 0.6, vy: 0.5 + Math.random() * 0.5, vz: Math.sin(a) * o + uz * 0.6, life: 0.45 + Math.random() * 0.35,
        s: Math.max(L.puffR, 4 * px) * (0.7 + Math.random() * 0.6) * (0.6 + amt * 0.6), c: 0xf1e7cc, r: Math.random() * 6, w: (Math.random() - 0.5) * 3, float: true });
    }
    if (parts.length > PART_MAX) parts.splice(0, parts.length - PART_MAX);
  }
  // round 8: the ball mark. Round 13.1: it read as a second cup (a near-black disc). Now a small soft dent that only darkens the
  // green under it (multiplied, so it keeps the green's own shade and tint): darkest in the middle, gone at the rim, a touch deeper
  // on the side the ball came from
  const markGeo = (() => {
    const N = 16, M = 0.78, P = [0, 0, 0], C = [M, M * 1.02, M * 0.96], I = [];
    for (const [r, k] of [[0.55, 0.45], [1, 0]]) for (let j = 0; j < N; j++) {
      const a = j / N * Math.PI * 2, back = Math.max(0, -Math.cos(a)) * 0.35; P.push(Math.sin(a) * r, 0, Math.cos(a) * r);
      const v = 1 - (1 - M) * k * (1 + back); C.push(v, v * 1.01, v * 0.98);
    }
    for (let j = 0; j < N; j++) { const a = 1 + j, b = 1 + (j + 1) % N; I.push(0, a, b, a, a + N, b, b, a + N, b + N); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); return g;
  })(); SHARED.add(markGeo);
  const matMark = new THREE.MeshBasicMaterial({ vertexColors: true, blending: THREE.MultiplyBlending, transparent: true, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -20 });
  const markProbe = new THREE.Mesh(markGeo, matMark); markProbe.visible = false; scene.add(markProbe);   // so compile() covers it
  // round 16.2: the fairway scuff: the same dent, blended toward white so it only darkens about half as much (MultiplyBlending ignores opacity)
  const matScuff = matMark.clone(); matScuff.color = new THREE.Color(1, 1, 1);
  matScuff.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb = mix(vec3(1.0), diffuseColor.rgb, 0.5);'); };
  const scuffProbe = new THREE.Mesh(markGeo, matScuff); scuffProbe.visible = false; scene.add(scuffProbe);
  function addBallMark(x, z, vx, vz, amt, k) {
    if (!world.group) return;
    const L = FEEL.land, m = new THREE.Mesh(markGeo, k ? matScuff : matMark), r = lerp(L.markR[0], L.markR[1], amt) * (k ? 1.3 : 1), d = 0.1;
    m.quaternion.setFromUnitVectors(_up, _v.set(hFast(x - d, z) - hFast(x + d, z), 2 * d, hFast(x, z - d) - hFast(x, z + d)).normalize());
    m.rotateY(Math.atan2(vx, vz)); m.position.set(x, hFast(x, z) + 0.004, z); m.scale.set(r, 1, r * 1.25); m.renderOrder = 2;
    world.group.add(m); G.ballMarks = (G.ballMarks || 0) + 1;
  }

  function clearWorld() {
    if (!world.group) return;
    scene.remove(world.group); CULL.list.length = 0;   // round 19
    world.group.traverse((o) => {
      if (o.geometry && !SHARED.has(o.geometry)) o.geometry.dispose();
      if (o.isInstancedMesh && o.dispose) o.dispose();
    });
    world.group = null;
  }

  function buildWorld(hole) {
    clearWorld();
    const th = themeFor(hole);   // round 18: the scenery file's palette over THEMES[key]
    world.th = th;
    applyTheme(th);
    if (hole.real) sceneryCourse(hole);   // round 18: the course's own meshes and lists, once per course (before the ground is painted)
    const sr = E.mulberry32(hole.cfg.seed ^ 0x51f3);
    let az = sr() * Math.PI * 2, el = (27 + sr() * 18) * D2R;
    let sun = new V3(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az));
    // round 18: the course's own sun: its bearing in the map (scenery light.az) turned into the hole's frame, its height in light.elev
    const SL = sceneryOf(hole) && sceneryOf(hole).light;
    if (SL && SL.az != null && hole.real.frame) {
      const F = hole.real.frame, ev = SL.elev || [27, 45]; el = lerp(ev[0], ev[1], sr()) * D2R;
      const be = Math.sin(SL.az * D2R), bn = Math.cos(SL.az * D2R); sun = new V3(Math.cos(el) * (-be * F.fN + bn * F.fE), Math.sin(el), Math.cos(el) * (be * F.fE + bn * F.fN));
    }
    sunL.position.copy(sun); skyMat.uniforms.sunDir.value.copy(sun); matWater.uniforms.sunDir.value.copy(sun);
    const g = new THREE.Group();
    const plants = makePlants(hole, th);
    makeCrowd(hole, g, plants.shadows);   // round 17: the gallery (tour events), its shadows painted with the trees'
    const oldTex = world.tex;
    world.tex = paintCourse(hole, th, sun, plants.shadows);
    world.near = (n) => paintCourse(hole, th, sun, plants.shadows, n); NEAR.x = 1e9; NEAR.rect.value.w = 0;
    const t = buildTerrain(hole, g, world.tex);
    world.terrain = t.mesh; world.farY = t.farY;
    world.greenMesh = buildGreen(hole, g, world.tex);
    if (oldTex) oldTex.dispose();
    buildWater(hole, th, g);
    buildVegetation(plants.list, g);
    buildStakes(hole, g);
    buildBackdrop(hole, th, g, t.farY);
    world.clouds = buildClouds(hole, th, g, sun);
    buildPin(hole, th, g);
    buildTee(hole, th, g);
    buildDots(hole, g);
    scene.fog.near = 380; scene.fog.far = Math.max(hole.len * 0.55 + 650, 950) + 700;
    if (world.th && world.th.coast && world.th.coast.lines) { scene.fog.near = 600; scene.fog.far = 4600; }   // round 11: clear sea air, so the ocean below the cliffs reaches the horizon
    if (SL && SL.fogFar) { scene.fog.near = Math.max(scene.fog.near, SL.fogNear || 380); scene.fog.far = Math.max(scene.fog.far, SL.fogFar); }   // round 18
    buildGeese(hole, g);   // round 18
    scene.add(g);
    world.group = g;
    lieMesh.visible = false; G.lieRough = false; craterMesh.visible = false; G.lieSand = 0; parts.length = 0; partMesh.count = 0;
    // r128's compile() walks hidden objects too, so the tracer, rings, particles and divot probe are covered.
    // Club models live outside the scene until used, so they hang under the (hidden) club root for the compile
    const extra = [];
    for (const k in clubModels) if (!clubModels[k].grp.parent) { planeG.add(clubModels[k].grp); extra.push(clubModels[k].grp); }
    renderer.compile(scene, camera);
    for (const x of extra) planeG.remove(x);
    // round 19: send the hole's course picture (4096 px) and the course's (2048 px) to the GPU now, while the hole loads. They went
    // up the first frame the ground was in view, which in the flyover is a second or two in: a 70 MB upload mid-flight
    for (const t of [world.tex, SCN.tex]) if (t && renderer.initTexture) renderer.initTexture(t);
  }

