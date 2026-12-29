  /* =================== round 23: Developer mode ===================
     The switch (menu gear > Developer mode) asks once, flips DEV_KEY and reloads, so the game boots on the test save (on) or the
     real save (off). Turning it on also copies the real save's settings (sound, units, camera...) into the test save; that is the
     only thing ever read across, and nothing is ever written to the real save while it's on. The test tools show only while on. */
  const DEV_SS = [[75, 'Kids'], [90, 'Junior'], [105, 'Adult'], [115, 'Tour']];
  function devSSLabel() { const ss = save.eq ? save.eq.ss : 75, d = B.driverYd(ss), m = DEV_SS.find((o) => Math.abs(o[0] - ss) < 0.5);
    return (m ? m[1] : Math.round(ss) + ' mph') + ' · driver ' + (yd() ? Math.round(d) + ' yd' : Math.round(d / E.M2YD) + ' m'); }
  const devCourses = () => CS.map((St) => St.course).filter((k, j, a) => a.indexOf(k) === j && courseIdx(k) >= 0);
  function devHoles(ci) { const C = E.COURSES[ci]; return C && C.par === 27 ? 9 : 18; }
  function devFillHoles() { const ci = +$('dvCourse').value, n = devHoles(ci), sel = $('dvHole'), was = +sel.value || 1; sel.innerHTML = '';
    for (let i = 1; i <= n; i++) { const o = document.createElement('option'); o.value = i; o.textContent = 'Hole ' + i; sel.appendChild(o); }
    sel.value = String(Math.min(was, n)); }
  function renderDev() {
    $('tDevV').textContent = DEV ? 'On' : 'Off'; $('tDev').classList.toggle('on', DEV);
    try { markCounts(); renderName(); } catch (e) { /* round 24: not set up yet at load */ }
    $('devBox').hidden = !DEV; $('devBadge').hidden = !DEV; delete hudLast['devBadge.hidden'];
    if (!DEV) return;
    $('tDevSSV').textContent = devSSLabel();
    const cs = $('dvCourse');
    if (!cs.options.length) { for (const k of devCourses()) { const ci = courseIdx(k), o = document.createElement('option'); o.value = ci; o.textContent = E.COURSES[ci].name; cs.appendChild(o); } devFillHoles(); }
  }
  if (DEV) { const v = $('verLabel'); if (v && !/DEV/.test(v.textContent)) v.textContent += ' · DEV'; $('devBadge').hidden = false; }
  $('tDev').addEventListener('click', () => {
    Snd.init(); Snd.play('tick');
    const msg = DEV ? 'Turn off Developer mode? The game restarts on your real career, exactly as you left it.'
      : 'Turn on Developer mode? The game restarts on a separate test save with every course open, $1,000,000 and every ball. Your real career is put away and not changed.';
    if (!confirm(msg)) return;
    try {
      if (DEV) localStorage.removeItem(DEV_KEY);
      else {
        localStorage.setItem(DEV_KEY, '1');
        try { const rs = localStorage.getItem(REAL_KEY), ds = localStorage.getItem(DEV_SAVE);   // settings follow you into the test save
          if (rs && ds) { const r = JSON.parse(rs), d = JSON.parse(ds); if (r && d && r.settings) { d.settings = r.settings; localStorage.setItem(DEV_SAVE, JSON.stringify(d)); } }
        } catch (e) { try { localStorage.removeItem(DEV_SAVE); } catch (e2) { /* ignore */ } }   // a broken save: the test save starts over as a fresh copy
      }
    } catch (e) { alert('This browser won’t let the game save, so Developer mode can’t switch.'); return; }
    location.reload();
  });
  $('tDevSS').addEventListener('click', () => {
    Snd.play('tick'); if (!DEV || !save.eq) return;
    const ss = save.eq.ss, k = DEV_SS.findIndex((o) => Math.abs(o[0] - ss) < 0.5), up = DEV_SS.findIndex((o) => o[0] > ss);
    const nx = DEV_SS[k >= 0 ? (k + 1) % DEV_SS.length : up >= 0 ? up : 0];
    save.eq.ss = nx[0]; if (save.round && save.round.eq && save.round.eq.inv) save.round.eq.ss = nx[0];   // a saved test round plays at the new speed too
    persist(); applyBag(playEq()); renderMenu();
  });
  $('dvCourse').addEventListener('change', () => devFillHoles());
  $('dvGo').addEventListener('click', () => {
    if (!DEV) return;
    const ci = +$('dvCourse').value, h = (+$('dvHole').value || 1) - 1, n = devHoles(ci), def = quickDef(ci, null);
    if (h > 0) def.only = Array.from({ length: n - h }, (_, i) => h + i);   // from this hole to the last, each keeping its own number
    def.dev = true;
    if (save.round && !confirm('You have a round in progress on the test save. Start this one instead?')) return;
    $('mSetBox').hidden = true; beginRound(def);
  });
  $('tDevReset').addEventListener('click', () => {
    Snd.play('tick'); if (!DEV) return;
    if (!confirm('Start the test save over? It becomes a fresh copy of your real career, with everything opened again. Your real career isn’t touched.')) return;
    try { localStorage.removeItem(DEV_SAVE); } catch (e) { /* ignore */ }
    location.reload();
  });
  /* ---- round 24: your name in Settings (first and last; the caddie's bib shows the last) ---- */
  const nameBoxI = (() => { const b = $('nameBox'), sv = $('nameSave'), I = nameInputs(document.createElement('div')); b.insertBefore(I.l, sv); b.insertBefore(I.f, I.l); return I; })();
  function renderName() { const c = save.career; $('tNameV').textContent = c && c.name ? c.name : 'Not set'; }
  $('tName').addEventListener('click', () => {
    Snd.play('tick'); const c = save.career; if (!c) return;
    const b = $('nameBox'), open = b.hidden; b.hidden = !open;
    if (open) { nameBoxI.f.value = nameFirst(c); nameBoxI.l.value = nameLast(c); }
  });
  $('nameSave').addEventListener('click', () => {
    const c = save.career; if (!c) return;
    if (!nameSet(c, nameBoxI)) return;
    Snd.play('tick'); $('nameBox').hidden = true; renderName(); showToast('SAVED', c.name, 1200);
  });

  /* ---- round 24: Mark it (Developer mode). A red MARK button in any round stops the game where it is; you tap the spot and
     type (or dictate) a note. Each note keeps the course, hole, the spot (hole and map metres, yards to the pin and from the
     tee, the ground there), the camera, and a picture of the screen with the spot ringed. The notes live outside both saves
     (gstick-marks-v1 for the words, IndexedDB gstick-marks for the pictures), so turning Developer mode off or resetting the
     test save never loses them; Settings > Mark it notes shows, sends (share sheet or clipboard) and deletes them ---- */
  const MARK_KEY = 'gstick-marks-v1', MARK_MAX = 200, MK = { on: false, was: null, hit: null, shot: null, tap: null };
  const markList = () => { try { const v = JSON.parse(localStorage.getItem(MARK_KEY) || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; } };
  const markPut = (L) => { try { localStorage.setItem(MARK_KEY, JSON.stringify(L)); return true; } catch (e) { return false; } };
  // the pictures: IndexedDB (big; localStorage is shared with the saves and stays small). Any failure just loses the picture
  let mkDB = null;
  function mkIDB() {
    if (mkDB) return mkDB;
    mkDB = new Promise((res) => {
      setTimeout(() => res(null), 3000);   // review fix: some iOS builds never answer the open
      try { const r = indexedDB.open('gstick-marks', 1); r.onupgradeneeded = () => r.result.createObjectStore('pics'); r.onsuccess = () => res(r.result); r.onerror = () => res(null); } catch (e) { res(null); }
    });
    return mkDB;
  }
  function mkPic(op, id, val) {
    return mkIDB().then((db) => new Promise((res) => {
      if (!db) return res(null);
      try {
        const tx = db.transaction('pics', op === 'get' ? 'readonly' : 'readwrite'), st = tx.objectStore('pics');
        const q = op === 'get' ? st.get(id) : op === 'put' ? st.put(val, id) : op === 'clear' ? st.clear() : st.delete(id);
        q.onsuccess = () => res(op === 'get' ? q.result || null : true); q.onerror = () => res(null);
      } catch (e) { res(null); }
    }));
  }
  const mkUnit = () => (yd() ? 'yd' : 'm'), mkLen = (m) => Math.round(yd() ? m * 1.09361 : m);
  const r2 = (v) => Math.round(v * 100) / 100;
  // the screen as it is now: the 3D view drawn again this instant (the buffer isn't kept), then the overlay canvas on top
  function markGrab() {
    try {
      sky.position.copy(camera.position); cullFrame(); renderer.render(scene, camera);
      const k = Math.min(1, 900 / Math.max(VW, VH)), w = Math.round(VW * k), h = Math.round(VH * k), c = document.createElement('canvas');
      c.width = w; c.height = h; const g = c.getContext('2d');
      g.drawImage(glc, 0, 0, w, h); g.drawImage(fxc, 0, 0, w, h);
      return c;
    } catch (e) { return null; }
  }
  // where a tap lands: the ray from the camera through the tap, marched over the ground (then halved down to 2 cm)
  function markPick(px, py) {
    const h = G.hole; if (!h) return null;
    const v = new V3((px / VW) * 2 - 1, -(py / VH) * 2 + 1, 0.5).unproject(camera), o = camera.position, d = v.sub(o).normalize();
    const gy = (x, z) => { const y = h.height(x, z); return isFinite(y) ? y : -1e9; };
    let t0 = 0, t = 0.25;
    while (t < 4000) {
      const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t;
      if (y <= gy(x, z)) { for (let i = 0; i < 30 && t - t0 > 0.02; i++) { const m = (t0 + t) / 2; if (o.y + d.y * m <= gy(o.x + d.x * m, o.z + d.z * m)) t = m; else t0 = m; } break; }
      t0 = t; t += Math.max(0.25, t * 0.012);
    }
    if (t >= 4000) return { sky: true, dir: [r2(d.x), r2(d.y), r2(d.z)] };
    const x = o.x + d.x * t, z = o.z + d.z * t;
    return { x, y: gy(x, z), z, dist: t };
  }
  // what the spot is: hole and map metres, yards to the pin / from the tee / off the tee-to-pin line, the ground, a tree there
  function markSpot(p) {
    const h = G.hole; if (!p || p.sky) return p ? { sky: true, dir: p.dir } : null;
    const pin = h.pin, L = Math.hypot(pin.x, pin.z) || 1, ux = pin.x / L, uz = pin.z / L, side = p.x * uz - p.z * ux;
    const o = { x: r2(p.x), y: r2(p.y), z: r2(p.z), toPin: r2(Math.hypot(p.x - pin.x, p.z - pin.z)), fromTee: r2(Math.hypot(p.x, p.z)), along: r2(p.x * ux + p.z * uz), side: r2(side), camDist: r2(p.dist) };
    try { const sf = h.surface(p.x, p.z); o.ground = E.SURF_NAMES ? E.SURF_NAMES[sf] : sf; } catch (e) { /* ignore */ }
    try { if (h.real && h.real.toMap) { const m = h.real.toMap(p.x, p.z); o.map = [r2(m[0]), r2(m[1])]; } } catch (e) { /* ignore */ }
    let tb = null, td = 8; for (const tr of h.trees || []) { const dd = Math.hypot(tr.x - p.x, tr.z - p.z); if (dd < td) { td = dd; tb = tr; } }
    if (tb) o.tree = { d: r2(td), kit: tb.kit || tb.kind || tb.type || null };
    return o;
  }
  function markWhereTxt(s) {
    if (!s) return '';
    if (s.sky) return 'the sky or far off the course';
    const U = mkUnit(), sd = Math.abs(s.side) < 1 ? 'on the line' : mkLen(Math.abs(s.side)) + ' ' + U + (s.side > 0 ? ' left' : ' right');
    return mkLen(s.toPin) + ' ' + U + ' to the pin · ' + mkLen(s.fromTee) + ' ' + U + ' from the tee · ' + sd + (s.ground ? ' · ' + String(s.ground).toLowerCase() : '');
  }
  const markCanOpen = () => DEV && !!G.round && !!G.hole && !MK.on && !G.paused && G.mode !== 'menu' && G.mode !== 'card' && $('scrResults').hidden && $('scrCard').hidden && !menuCovers();
  // round 29: the DEV MODE tag shows on the menus only: not in play (it sat on the top cards and the flight strip), not in a cutscene
  // (the letterbox), not on a screen with a wooden header (the signs and the money pill), not over Mark it
  function devTagVis() {
    let show = DEV && G.mode === 'menu' && $('markLayer').hidden;
    try { if (show && CUT.on) show = false; } catch (e) { show = false; }   // (CUT isn't made yet while the page loads)
    if (show) for (const el of document.querySelectorAll('.screen.rk')) if (!el.hidden) { show = false; break; }
    hudSet('devBadge', 'hidden', !show);
  }
  function markVis() { hudSet('btnMark', 'hidden', !markCanOpen()); devTagVis(); }   // the tag sat on the hole card: in play the red MARK button says Developer mode
  function markOpen() {
    if (!markCanOpen()) return;
    Snd.play('tick');
    MK.shot = markGrab();   // before anything changes on screen
    MK.on = true; MK.was = { hud: hudOn }; MK.hit = null; MK.tap = null; MK.tapR = null;
    G.paused = true; G.swing = null; G.press = null; G.aimDrag = null; if (G.mode === 'swing') G.mode = 'aim';
    MK.mode = G.mode;
    showHUD(false); $('btnMark').hidden = true; hudLast['btnMark.hidden'] = true;
    $('markDot').hidden = true; $('markSheet').hidden = true; $('markHint').hidden = false; $('markNote').value = '';
    $('markWhere').textContent = roundTitle(G.def) + ' · hole ' + holeNo(G.holeIdx);
    $('markLayer').hidden = false;
  }
  function markClose() {
    MK.on = false; MK.shot = null; $('markLayer').hidden = true; $('markNote').blur();
    G.paused = false; showHUD(MK.was ? MK.was.hud : true); if (hudOn) updateHUD(true);   // the frame clock kept running while marking
  }
  function markTap(px, py) {
    MK.tap = [px, py]; MK.tapR = [r2(px / VW), r2(py / VH)]; MK.hit = markSpot(markPick(px, py));
    const dot = $('markDot'); dot.style.left = px + 'px'; dot.style.top = py + 'px'; dot.hidden = false;
    $('markHint').hidden = true; $('markSheet').hidden = false;
    const h = G.hole;
    $('markTitle').textContent = E.COURSES[h.course].name + ' · Hole ' + holeNo(G.holeIdx) + ' · par ' + h.par;
    $('markInfo').textContent = markWhereTxt(MK.hit);
    // the sheet sits at the top; a spot under it moves the sheet to the bottom
    const sh = $('markSheet'); sh.style.top = ''; sh.style.bottom = '';
    if (py < VH * 0.42) { sh.style.top = 'auto'; sh.style.bottom = 'calc(env(safe-area-inset-bottom, 0px) + 14px)'; }
    try { $('markNote').focus(); } catch (e) { /* ignore */ }   // inside the tap, so iOS brings the keyboard up
  }
  // the picture kept with the note: the screen, the spot ringed, as a JPEG
  function markPicData() {
    const c = MK.shot; if (!c) return null;
    try {
      if (MK.tap) {
        const g = c.getContext('2d'), k = c.width / VW, x = MK.tap[0] * k, y = MK.tap[1] * k, r = Math.max(9, 16 * k);
        g.lineWidth = Math.max(2.5, 4 * k); g.strokeStyle = '#F3ECD8'; g.beginPath(); g.arc(x, y, r + 2, 0, Math.PI * 2); g.stroke();
        g.strokeStyle = '#B94529'; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.stroke();
        g.fillStyle = '#B94529'; g.beginPath(); g.arc(x, y, Math.max(2, 3 * k), 0, Math.PI * 2); g.fill();
      }
      return c.toDataURL('image/jpeg', 0.78);
    } catch (e) { return null; }
  }
  function markSave() {
    const note = ($('markNote').value || '').trim();
    if (!note) { $('markNote').focus(); showToast('YOUR NOTE', 'Say what’s off or what should change', 1400); return; }
    const L = markList(); if (L.length >= MARK_MAX) { showToast('NOTES FULL', 'Send and delete some notes first', 2200); return; }
    const h = G.hole, now = new Date(), id = 'm' + now.getTime().toString(36) + Math.floor(Math.random() * 1296).toString(36);
    const cd = new V3(); camera.getWorldDirection(cd);
    const rec = {
      id, at: now.toISOString(), build: ($('verLabel') || {}).textContent || '', note,
      course: h.courseKey || (E.COURSES[h.course] || {}).key, courseName: (E.COURSES[h.course] || {}).name, hole: holeNo(G.holeIdx), par: h.par, len: r2(h.len || Math.hypot(h.pin.x, h.pin.z)),
      round: roundTitle(G.def), mode: MK.mode, shot: (G.strokes || 0) + 1,
      spot: MK.hit, tap: MK.tapR || null,
      cam: { pos: [r2(camera.position.x), r2(camera.position.y), r2(camera.position.z)], dir: [r2(cd.x), r2(cd.y), r2(cd.z)], fov: r2(camera.fov), preset: save.settings.cam || null },
      ball: G.ball ? [r2(G.ball.x), r2(G.ball.y), r2(G.ball.z)] : null, pin: [r2(h.pin.x), r2(h.pin.y), r2(h.pin.z)],
      screen: [VW, VH], pic: false,
    };
    const pic = markPicData(); rec.pic = !!pic;   // set now (the list shows it at once); taken off if the picture can't be kept
    L.push(rec);
    if (!markPut(L)) { showToast('NOT SAVED', 'This browser’s storage is full', 2200); return; }
    if (pic) mkPic('put', id, pic).then((ok) => { if (!ok) { const L2 = markList(), r = L2.find((q) => q.id === id); if (r) { r.pic = false; markPut(L2); } } });
    Snd.play('tick'); markClose(); showToast('MARKED', L.length + (L.length === 1 ? ' note' : ' notes') + ' · Settings > Mark it notes', 1700);
  }
  $('btnMark').addEventListener('click', (e) => { e.stopPropagation(); markOpen(); });
  $('btnMark').addEventListener('pointerdown', (e) => e.stopPropagation());
  $('markLayer').addEventListener('click', (e) => {   // review fix: a click (not pointerdown), so no follow-on click lands on the sheet
    if (!MK.on || e.target.closest('.mk-sheet') || e.target.closest('.mk-hint')) return;
    const r = app.getBoundingClientRect(); markTap(e.clientX - r.left, e.clientY - r.top);
  });
  $('markCancel0').addEventListener('click', () => { Snd.play('tick'); markClose(); });
  $('markCancel').addEventListener('click', () => { Snd.play('tick'); markClose(); });
  $('markRetap').addEventListener('click', () => { Snd.play('tick'); $('markNote').blur(); $('markSheet').hidden = true; $('markDot').hidden = true; $('markHint').hidden = false; });
  $('markSave').addEventListener('click', markSave);

  // the list: Settings > Mark it notes (menu) or Pause > Mark it notes (in a round)
  let mkFrom = 'menu';
  function markLine(r, i) {
    const U = mkUnit(), s = r.spot, d = new Date(r.at);
    const when = d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) + ', ' + d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
    let t = '#' + (i + 1) + ' · ' + when + ' · ' + (r.courseName || r.course) + ' · Hole ' + r.hole + ' (par ' + r.par + ', ' + mkLen(r.len) + ' ' + U + ')' + ' · ' + r.mode + ', shot ' + r.shot + '\n';
    t += 'Note: ' + r.note + '\n';
    if (s && !s.sky) t += 'Spot: ' + markWhereTxt(s) + (s.tree ? ' · a tree ' + mkLen(s.tree.d) + ' ' + U + ' away' : '') + ' · hole x ' + s.x + ' z ' + s.z + ' y ' + s.y + (s.map ? ' · map e ' + s.map[0] + ' n ' + s.map[1] : '') + '\n';
    else if (s && s.sky) t += 'Spot: sky or far off the course (camera ray ' + s.dir.join(', ') + ')\n';
    t += 'Camera: at ' + r.cam.pos.join(', ') + ' looking ' + r.cam.dir.join(', ') + ' · fov ' + r.cam.fov + (r.ball ? ' · ball at ' + r.ball.join(', ') : '') + ' · ' + r.build + '\n';
    return t;
  }
  function markText(L) {
    return 'G$tick Golf · Mark it notes (' + L.length + ')\n\n' + L.map(markLine).join('\n') + '\nMARKS-JSON ' + JSON.stringify(L.map((r) => Object.assign({}, r, { pic: undefined })));
  }
  // review fix: Safari only opens the share sheet straight from a tap, so the files are made when the list opens (MKF)
  const MKF = { files: null, n: -1 };
  function dataFile(u, name) { const b = atob(u.split(',')[1]), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return new File([a], name, { type: 'image/jpeg' }); }
  function markFiles(L) {
    MKF.files = null; const n = L.length; MKF.n = n;
    Promise.all(L.map((r) => (r.pic ? mkPic('get', r.id) : Promise.resolve(null)))).then((P) => {
      if (MKF.n !== n) return;
      const F = []; P.forEach((u, i) => { if (u) try { F.push(dataFile(u, 'mark-' + (i + 1) + '-' + String(L[i].course || 'hole') + '-h' + L[i].hole + '.jpg')); } catch (e) { /* ignore */ } });
      MKF.files = F;
    });
  }
  function renderMarks() {
    const L = markList(), box = $('mkList'); box.innerHTML = ''; markFiles(L);
    $('mkCount').textContent = L.length; $('mkClear').hidden = !L.length; $('mkShare').disabled = !L.length; $('mkCopy').disabled = !L.length;
    if (!L.length) { box.appendChild(elx('div', 'mk-empty', 'No notes yet. In any round in Developer mode, tap the red MARK button, tap the spot and say what’s off.')); return; }
    L.slice().reverse().forEach((r) => {
      const i = L.indexOf(r), it = elx('div', 'mk-item'), img = elx(r.pic ? 'img' : 'div', r.pic ? '' : 'mk-noimg'); img.alt = '';
      if (r.pic) mkPic('get', r.id).then((u) => { if (u) img.src = u; });
      const tx = elx('div', 'mk-tx'), s = r.spot;
      tx.appendChild(elx('div', 'mk-h', esc('#' + (i + 1) + ' · ' + (r.courseName || r.course) + ' · Hole ' + r.hole)));
      tx.appendChild(elx('div', 'mk-n', esc(r.note)));
      tx.appendChild(elx('div', 'mk-d', esc(s && !s.sky ? markWhereTxt(s) : 'Off the course or the sky') + ' · ' + esc(r.mode)));
      const del = elx('button', 'mk-del', 'Delete');
      del.onclick = () => { if (!confirm('Delete note #' + (i + 1) + '?')) return; const L2 = markList().filter((q) => q.id !== r.id); markPut(L2); mkPic('del', r.id); Snd.play('tick'); renderMarks(); markCounts(); };
      tx.appendChild(del); it.appendChild(img); it.appendChild(tx); box.appendChild(it);
    });
  }
  function markCounts() { const n = markList().length; $('tMarksV').textContent = n; $('pMarksV').textContent = n; $('pMarks').hidden = !DEV; }
  function openMarks(from) { mkFrom = from; Snd.play('tick'); renderMarks(); showScreen('scrMarks'); }
  $('tMarks').addEventListener('click', () => { if (DEV) openMarks('menu'); });
  $('pMarks').addEventListener('click', () => { if (DEV) openMarks('pause'); });
  $('mkBack').addEventListener('click', () => {
    Snd.play('tick');
    if (mkFrom === 'pause' && G.round && G.paused) { renderPause(); showScreen('scrPause'); }
    else { renderMenu(); showScreen('scrMenu'); $('mSetBox').hidden = false; renderDev(); }
  });
  function mkCopyText(t) {
    const ok = () => showToast('COPIED', 'Paste them into the chat', 1600);
    const old = () => { try { const a = document.createElement('textarea'); a.value = t; a.setAttribute('readonly', ''); a.style.position = 'fixed'; a.style.opacity = '0'; document.body.appendChild(a); a.select(); a.setSelectionRange(0, t.length); const r = document.execCommand('copy'); a.remove(); if (r) ok(); else showToast('COULDN’T COPY', 'Try Send notes instead', 1800); } catch (e) { showToast('COULDN’T COPY', 'Try Send notes instead', 1800); } };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(ok, old); else old();
  }
  $('mkCopy').addEventListener('click', () => { const L = markList(); if (L.length) mkCopyText(markText(L)); });
  $('mkShare').addEventListener('click', () => {
    const L = markList(); if (!L.length) return;
    const text = markText(L), T = 'G$tick Golf notes';
    if (!navigator.share) { mkCopyText(text); return; }
    let d = { title: T, text };
    if (MKF.files && MKF.files.length && navigator.canShare) {
      const tf = new File([text], 'mark-it-notes.txt', { type: 'text/plain' }), F = [tf].concat(MKF.files);
      if (navigator.canShare({ title: T, text, files: F })) d = { title: T, text, files: F };
      else if (navigator.canShare({ files: F })) d = { title: T, files: F };
    }
    navigator.share(d).catch((e) => { if (e && e.name === 'AbortError') return; mkCopyText(text); });
  });
  $('mkClear').addEventListener('click', () => {
    if (!confirm('Delete all ' + markList().length + ' notes? Send them first if you haven’t.')) return;
    markPut([]); mkPic('clear'); Snd.play('tick'); renderMarks(); markCounts();
  });
  markCounts(); renderName();
  $('pSound').addEventListener('click', () => toggleSetting('sound'));
  $('pGuide').addEventListener('click', () => toggleSetting('guide'));
  $('pPerf').addEventListener('click', () => toggleSetting('perf'));
  $('pCrowd').addEventListener('click', () => toggleSetting('crowd'));   // round 17
  $('pChat').addEventListener('click', () => toggleSetting('chatter'));
  $('pScen').addEventListener('click', () => toggleSetting('scenery'));   // round 18
  $('pFly').addEventListener('click', () => toggleSetting('flyover'));
  for (const id of ['pGfx', 'tGfx']) { const b = $(id); if (b) b.addEventListener('click', () => { Snd.play('tick'); toggleSetting('gfx'); }); }   // round 26

  // pause
  let quitArm = false;
  function renderPause() {
    $('pSoundV').textContent = save.settings.sound ? 'On' : 'Off';
    $('pGuideV').textContent = save.settings.guide ? 'On' : 'Off';
    $('pPerfV').textContent = save.settings.perf ? 'On' : 'Off';
    $('pCrowdV').textContent = { full: 'Full', light: 'Light', off: 'Off' }[save.settings.crowd] || 'Full';   // round 17
    $('pChatV').textContent = { cam: 'Crowd cam', bubbles: 'Bubbles', off: 'Off' }[Bub.mode()];
    $('pScenV').textContent = save.settings.scenery === 'light' ? 'Light' : 'Full'; $('pFlyV').textContent = save.settings.flyover === false ? 'Off' : 'On';   // round 18
    $('pGfxV').textContent = gfxLabel();   // round 26
    sizeInfoDirty();
    try { markCounts(); } catch (e) { /* round 24 */ }
  }
  function pause() {
    if (!G.round) return;
    G.paused = true; G.swing = null; G.press = null; G.aimDrag = null; if (G.mode === 'swing') G.mode = 'aim';
    quitArm = false; $('pQuit').textContent = 'Quit round';
    $('pauseSub').textContent = roundTitle(G.def) + ' · Hole ' + holeNo(G.holeIdx);
    rangePause();   // career round: the driving range has no hole or scorecard
    renderPause(); showHUD(false); showScreen('scrPause');
  }
  function resume() { G.paused = false; hideScreens(); showHUD(true); updateHUD(true); last = performance.now(); }
  $('pResume').addEventListener('click', resume);
  $('pCard').addEventListener('click', () => {
    cardTable($('cardTable'), G.scores.length);
    let rel = 0; G.scores.forEach((s, i) => { rel += s - G.round.holes[i].par; });
    $('cardTitle').textContent = 'Thru ' + G.scores.length + ' · ' + relStr(rel);
    $('cardSub').textContent = roundTitle(G.def);
    $('cardNext').textContent = 'Back';
    showScreen('scrCard');
  });
  $('pHow').addEventListener('click', () => { G.howFrom = 'pause'; $('howGo').hidden = true; showScreen('scrHow'); });
  $('pQuit').addEventListener('click', () => {
    if (!quitArm) { quitArm = true; $('pQuit').textContent = isRange() ? 'Tap again to leave the range' : 'Tap again to quit · progress is saved'; return; }
    G.round = null; G.paused = false; goMenu();
  });

