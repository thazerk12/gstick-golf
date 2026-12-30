  /* =================== HUD =================== */
  let hudT = 0;
  // round 6: which HUD parts show. In flight (to the next address) the strip replaces the top cards; look mode hides everything
  // but the look button; fast-forward only while the ball moves
  let hudOn = false;
  function showHUD(on) { hudOn = on; hudVis(); }
  let toastKey = '';   // round 29: what the side buttons were when the toast last stepped clear of them
  function hudVis() {
    const on = hudOn && G.mode !== 'flyover', m = G.hold ? 'impact' : G.mode, look = !!G.look;   // round 8: nothing swaps until the cards' turn after contact
    // round 24: no HUD over the course flyover (its caption sat on the bottom buttons and Skip on the hole card)
    const strip = on && !!(G.shot && G.shot.stats) && (m === 'flight' || m === 'settle');
    hudSet('hudTop', 'hidden', !(on && !look && !strip));
    hudSet('rangeCard', 'hidden', !(on && !look && !strip && isRange() && !G.paused));   // career round: the driving range's card
    hudSet('hudStats', 'hidden', !strip);
    hudSet('hudBot', 'hidden', !(on && !look));
    // the look button stands on the horizon, where a leaning beam's far end or a moving camera's landing spot can pass, so it
    // shows once the address view has settled and the beam has faded (and always in look mode)
    const B = FEEL.beam, still = G.camLock && !G.aimDrag && !G.aimCoast && (G.beamT == null || G.beamT >= B.holdT + B.fadeT);
    hudSet('btnLook', 'hidden', !(on && m === 'aim' && !G.map && (look || still)));
    hudSet('btnFF', 'hidden', !(on && m === 'flight' && (G.ball.state === 'air' || G.ball.state === 'roll')));
    { const te = $('toast'), k = te.classList.contains('show') ? hudLast['btnLook.hidden'] + '|' + hudLast['btnLook.style'] + '|' + hudLast['btnFF.hidden'] : '';   // round 29: the side buttons came or moved under a toast
      if (k && k !== toastKey) toastClear(te); toastKey = k; }
    hudSet('btnCam', 'hidden', m !== 'aim' && m !== 'swing');   // the camera preset only matters at address (and keeps the low toast slot clear)
    if (DEV) devTagVis();   // round 29: the DEV MODE tag hides in play and in cutscenes
  }
  // the flight strip's values, set once at contact. Putts: power as the flat roll, and through
  function angTxt(v) { if (v == null || !isFinite(v)) return '–'; const r = Math.round(v); return Math.abs(r) + '°' + (r > 0 ? 'R' : r < 0 ? 'L' : ''); }
  function unitHtml(t) { const i = t.lastIndexOf(' '); return i < 0 ? t : t.slice(0, i) + '<small>' + t.slice(i + 1) + '</small>'; }
  function fillStats() {
    const st = G.shot && G.shot.stats; if (!st) return;
    for (const id of ['stBack', 'stTempo']) hudSet(id, 'hidden', st.putt);
    hudSet('stSpeed', 'hidden', true);   // career round (Taylor): no mph on screen; the strip keeps power, path and tempo
    hudSet('stPower', 'hidden', !!(st.putt && FEEL.puttFeel.on));   // round 25: no stroke number on a putt
    if (st.putt) hudSet('stPowerV', 'html', unitHtml(fmtFt(st.roll)));
    else {
      hudSet('stPowerV', 'html', Math.round(st.power) + '<small>%</small>');
      hudSet('stPowerV', 'class', 'brandtxt num' + (st.over ? ' warn' : ''));   // round 13.1: power stops at 100%; warn marks an overswing
      hudSet('stBackV', 'text', angTxt(st.back));
      hudSet('stTempoV', 'text', st.slow ? 'SLOW' : 'OK');
      hudSet('stTempoV', 'class', 'brandtxt num' + (st.slow ? ' warn' : ''));
    }
    if (st.putt) hudSet('stPowerV', 'class', 'brandtxt num');
    hudSet('stThruV', 'text', angTxt(st.through));
  }
  // the HUD refreshes about 8 times a second; the DOM is only touched when a value changed
  const hudLast = {};
  function hudSet(id, key, v) {
    const k = id + '.' + key; if (hudLast[k] === v) return; hudLast[k] = v;
    const el = $(id);
    if (key === 'text') el.textContent = v; else if (key === 'html') el.innerHTML = v; else if (key === 'class') el.className = v;
    else if (key === 'hidden') el.hidden = v; else if (key === 'opacity') el.style.opacity = v; else el.setAttribute(key, v);
  }
  // HUD glyph for each lie (24 px, stroked)
  const LIE_GLYPH = {
    [S.TEE]: 'M7 8h10 M12 8v12 M9.5 20h5', [S.FAIRWAY]: 'M3 19h18 M7 19l1-4 M11 19v-5 M15 19l-1-4 M18.5 19l1-3', [S.FRINGE]: 'M3 19h18 M7 19l1-4 M11 19v-5 M15 19l-1-4 M18.5 19l1-3',
    [S.ROUGH]: 'M3 20h18 M6 20l2-10 M10 20V7 M14 20l-1-11 M18 20l2-9', [S.SAND]: 'M3 18c3-5 6-7 9-7s6 2 9 7z M8 15.5h.01 M12 13.5h.01 M16 15.5h.01',
    [S.GREEN]: 'M4 17c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3z M12 16V4 M12 4.5h6l-2 2 2 2h-6',
  };
  const CLUB_SHORT = { DR: 'D', PT: 'P' };
  // round 5: power in the lie card while swinging (every frame; DOM writes only when a value changes); back to the lie at contact
  function updatePowerCard() {
    const on = !!(G.round && G.hole) && ((G.mode === 'swing' && G.swing) || (G.mode === 'impact' && G.pendingShot) || (G.hold && G.shot)) && !(FEEL.puttFeel.on && E.CLUBS[G.club] && E.CLUBS[G.club].putter);   // round 25: no roll number on a putt
    // round 19: a putt's readout ("20 ft" over "roll · plays 11 ft") stacks in two lines; on one line it ran under the hole card
    hudSet('lieChip', 'class', 'card info' + (on ? ' power' : '') + (on && E.CLUBS[G.club] && E.CLUBS[G.club].putter ? ' putt' : ''));
    hudSet('liePw', 'hidden', !on);
    if (!on) return;
    const pw = Math.min((G.swing || G.pendingShot || G.shot).power, 1.12), club = E.CLUBS[G.club];
    // round 13.1: a full swing reads 100% at most; past the overswing point (round 16.1: 1.6 x the pull) the number turns warn
    const ovD = FEEL.over.dead, ovr = club.putter ? pw > 1 : G.swing ? (G.swing.pullRaw || G.swing.pull) - 1 > ovD : G.pendingShot ? G.pendingShot.over > ovD : false;   // round 16: warn only where overswing starts
    hudSet('pwPct', 'class', 'brandtxt num' + (ovr ? ' over' : ''));
    if (club.putter) {
      // round 6: the flat roll this pull gives (big) and, smaller, the last putt on this hole
      hudSet('pwPct', 'text', fmtFt(puttRoll(pw)));
      // round 16.2: next to the roll, what the putt plays like (pull until they match); off the green, the last putt as before
      const pl = puttPlays();
      hudSet('pwCarry', 'text', pl ? 'roll · plays ' + fmtFt(pl.plays) : 'roll' + (G.lastPutt != null ? ' · last ' + fmtFt(G.lastPutt) : ''));   // round 13.1: says what the big number is
    } else {
      hudSet('pwPct', 'text', Math.round(pw * 100) + '%');
      hudSet('pwCarry', 'text', fmtD(pullCarry(pw)));
    }
    targetTickCard();   // round 22: target ticks
  }
  function updateHUD(force) {
    if (!G.hole || !G.round) return;
    const now = performance.now();
    if (!force && (now - hudT < 120 || G.hold)) return;
    hudT = now;
    pBeg('updateHUD');
    const h = G.hole;
    hudSet('hHole', 'text', holeNo(G.holeIdx));
    hudSet('hL1', 'text', 'PAR ' + h.par);
    hudSet('hLen', 'text', fmtD(h.len).toUpperCase());
    const d = distToPin();
    const onG = G.lie === S.GREEN || (G.lie === S.FRINGE && d < 25);
    hudSet('hShot', 'text', 'Shot ' + (G.strokes + (G.mode === 'flight' || G.mode === 'settle' ? 0 : 1)));
    if (isRange()) {   // round 29: the range has no pin to play to: this card shows the last ball's carry
      const L = RNG.last; hudSet('pinDist', 'text', L && L.c != null ? fmtD(L.c) : '\u2014'); hudSet('pinSub', 'text', 'last carry');
    } else { hudSet('pinDist', 'text', onG ? fmtPuttTo(d) : fmtD(d)); hudSet('pinSub', 'text', onG ? 'to hole' : 'to pin'); }   // Beta 1.2 (Taylor): "2 feet to hole" when putting
    // lie: name, any penalty in warn, and the bunker / green detail
    let det = '', pen = '';
    if (G.lie === S.ROUGH) { pen = '−16%'; det = 'distance'; }
    else if (G.lie === S.SAND) { if (E.CLUBS[G.club].sand) { pen = '−12%'; det = 'with wedge'; } else { pen = '−38%'; det = 'distance'; } }
    else if (G.lie === S.GREEN) det = 'Stimp ' + h.stimp.toFixed(1);
    // round 16.2: with the putter out on the green or fringe: what the putt plays like and the rise or fall to the hole
    if ((G.lie === S.GREEN || G.lie === S.FRINGE) && E.CLUBS[G.club].putter && G.mode !== 'flight' && G.mode !== 'settle' && FEEL.puttFeel.on) { const rd = puttReadWords(); if (rd) det = rd; }   // round 25: the read in words
    else if ((G.lie === S.GREEN || G.lie === S.FRINGE) && E.CLUBS[G.club].putter && G.mode !== 'flight' && G.mode !== 'settle') { const pl = puttPlays(); if (pl) det = 'Plays ' + fmtFt(pl.plays) + (fmtRise(pl.rise) ? ' ' + fmtRise(pl.rise) : ''); }
    hudSet('lieTxt', 'text', (G.lie === S.ROUGH && h.lieName && G.ball && h.lieName(G.ball.x, G.ball.z)) || E.SURF_NAMES[G.lie]);   // gate R2-5: Augusta's pine straw reads as such
    hudSet('lieDet', 'text', det); hudSet('lieDet', 'hidden', !det);
    hudSet('liePen', 'text', pen); hudSet('liePen', 'hidden', !pen);
    hudSet('lieGlyph', 'd', LIE_GLYPH[G.lie] || LIE_GLYPH[S.ROUGH]);
    // round rel
    let rel = 0; for (let i = 0; i < G.scores.length; i++) rel += G.scores[i] - G.round.holes[i].par;
    hudSet('relChip', 'text', relStr(rel));
    // wind
    const ws = h.wind.speed;
    hudSet('windSpd', 'text', yd() ? Math.round(ws * 2.237) : Math.round(ws));
    hudSet('windUnit', 'text', yd() ? 'MPH' : 'M/S');
    const aw = Math.atan2(h.wind.x, h.wind.z), rr = aw - G.aim;
    hudSet('windArrow', 'transform', 'rotate(' + (-rr * 180 / Math.PI).toFixed(1) + ')');
    let desc = 'Calm';
    if (ws > 0.6) {
      const along = Math.cos(rr), across = Math.sin(rr);
      const parts = [];
      if (Math.abs(along) > 0.38) parts.push(along > 0 ? 'Helping' : 'Into');
      if (Math.abs(across) > 0.38) parts.push(across > 0 ? 'R → L' : 'L → R');
      desc = parts.join(' · ');
    }
    hudSet('windDesc', 'text', desc);
    // club: short name on the round button, carry (putter: full-pull length) under it
    const c = E.CLUBS[G.club];
    const sn = CLUB_SHORT[c.id] || c.id;
    hudSet('clubName', 'html', /^\d[A-Z]$/.test(sn) ? sn[0] + '<i>' + sn[1] + '</i>' : sn);
    hudSet('clubCarry', 'text', c.putter ? '' : fmtD(effCarry(c)));   // round 13.1: no distance under the putter (the full-pull roll read as a third, different distance to the pin)
    hudSet('btnMap', 'class', 'rbtn map' + (G.map ? ' on' : ''));
    hudSet('btnMap', 'aria-pressed', G.map ? 'true' : 'false');
    // round 6: camera preset, look button (on the address view's horizon, below the top cards)
    hudSet('camName', 'text', CAM_NAMES[camPreset()]);
    hudSet('btnLook', 'class', 'rbtn look' + (G.look ? ' on' : ''));
    hudSet('btnLook', 'aria-pressed', G.look ? 'true' : 'false');
    if (G.mode === 'aim' && !G.look) hudSet('btnLook', 'style', 'top:' + Math.round(clamp(addrHorizonY(), FEEL.look.btnY[0], FEEL.look.btnY[1]) * VH - 26) + 'px');
    hudVis();
    const interactive = G.mode === 'aim';
    hudSet('hudBot', 'opacity', interactive ? 1 : G.mode === 'swing' ? FEEL.hudSwingDim : 0.45);
    rangeHUD();   // career round: the driving range's card in place of the hole card
    pEnd('updateHUD');
  }

  let toastTimer = 0, toastAt = -1e9;
  // one transient card at a time (round 5): a new toast or score popup replaces whatever is showing (round 6: no map hint)
  function hideTransients(keep) {
    if (keep !== 'toast') { $('toast').classList.remove('show'); clearTimeout(toastTimer); }
    if (keep !== 'banner') { $('banner').classList.remove('show'); clearTimeout(bannerTimer); }
  }
  // slot 'low' (round 5): the contact toast sits above the bottom buttons, under the ball's start, because the ball climbs
  // through the band under the HUD cards in flight; every other toast uses that band
  function showToast(q, d, ms, slot, cls) {
    // shot label in the brand face; tags after it smaller (overswing in warn); PURE underlined in yellow; penalties in warn
    const el0 = $('tQ'), parts = (q || '').split(' · '), penalty = /^(WATER|OUT OF BOUNDS)$/.test(parts[0]);
    el0.textContent = '';
    if (q) {
      const lab = document.createElement('span'); lab.className = 'lab'; lab.textContent = parts[0]; el0.appendChild(lab);
      for (let i = 1; i < parts.length; i++) { const t = document.createElement('span'); t.className = 'tag' + (parts[i] === 'OVERSWING' ? ' pen' : ''); t.textContent = ' · ' + parts[i]; el0.appendChild(t); }
    }
    el0.className = 'q brandtxt' + (parts[0] === 'PURE' || cls === 'pure' ? ' pure' : '') + (penalty ? ' pen' : '') + (parts[0].length > 14 ? ' long' : '');
    $('tD').textContent = d || '';
    $('tD').hidden = !d;
    const el = $('toast');
    if (!q && !d) { el.classList.remove('show'); return; }
    hideTransients('toast');
    el.classList.toggle('low', slot === 'low');
    el.classList.add('show'); toastAt = performance.now();
    toastClear(el);   // round 29: never over a button
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), ms || 1600);
  }
  // round 29: if the toast's box would cover a side button (Look at 360 x 780 on the green), narrow it to the band between them
  function toastClear(el) {
    el.style.width = ''; el.style.top = '';
    const r = el.getBoundingClientRect(); let pad = 0;
    for (const id of ['btnLook', 'btnFF']) {
      const b = $(id); if (!b || b.hidden || !b.offsetParent) continue;
      const q = b.getBoundingClientRect();
      if (q.bottom > r.top && q.top < r.bottom && q.right > r.left && q.left < r.right) pad = Math.max(pad, q.left > window.innerWidth / 2 ? window.innerWidth - q.left + 8 : q.right + 8);
    }
    if (pad > 0) el.style.width = Math.max(180, window.innerWidth - 2 * pad) + 'px';
  }
  let bannerTimer = 0;
  // the score / hole popup: the toast's card. kind 'under' (yellow underline), 'over' (warn underline) or '' (none)
  function showBanner(w, s, kind, ms) {
    const q = $('bW'); q.textContent = '';
    const lab = document.createElement('span'); lab.className = 'lab'; lab.textContent = w; q.appendChild(lab);
    q.className = 'q brandtxt' + (kind ? ' ' + kind : '');
    $('bS').textContent = s || '';
    const el = $('banner'); hideTransients('banner'); el.classList.add('show');
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => el.classList.remove('show'), ms || 2000);
  }

