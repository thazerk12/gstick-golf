  function cardTable(el, upto) {
    const holes = G.round.holes;
    let html = '', pt = 0, st = 0; el.classList.toggle('nine', holes.length > 9);
    for (let i0 = 0; i0 < holes.length; i0 += 9) {   // round 8: 18 holes go in two nines
      let h1 = '<tr><th>HOLE</th>', h2 = '<tr><td>PAR</td>', h3 = '<tr><td>SCORE</td>', p9 = 0, s9 = 0;
      holes.slice(i0, i0 + 9).forEach((hc, k) => {
        const i = i0 + k;
        h1 += '<th>' + (hc.index != null ? hc.index + 1 : i + 1) + '</th>'; h2 += '<td>' + hc.par + '</td>'; p9 += hc.par;
        const s = G.scores[i];
        if (s != null && i < upto) {
          s9 += s; const r = s - hc.par;
          const cls = s === 1 || r <= -2 ? 'b2' : r === -1 ? 'b1' : r === 1 ? 'o1' : r >= 2 ? 'o2' : '';
          h3 += '<td><span class="mk ' + cls + '">' + s + '</span></td>';
        } else h3 += '<td><span class="mk">·</span></td>';
      });
      pt += p9; st += s9; const last = i0 + 9 >= holes.length;
      html += h1 + '<th>' + (last ? 'TOT' : 'OUT') + '</th></tr>' + h2 + '<td>' + (last ? pt : p9) + '</td></tr>' + h3 + '<td class="tot">' + ((last ? st : s9) || '–') + '</td></tr>';
    }
    el.innerHTML = html;
  }

  function showCard() {
    showHUD(false);
    cardTable($('cardTable'), G.scores.length);
    let rel = 0; G.scores.forEach((s, i) => { rel += s - G.round.holes[i].par; });
    $('cardTitle').textContent = 'Thru ' + G.scores.length + ' · ' + relStr(rel);
    $('cardSub').textContent = roundTitle(G.def);
    const last = G.scores.length >= G.round.holes.length;
    $('cardNext').textContent = last ? 'Finish round' : 'Hole ' + holeNo(G.scores.length) + ' · Par ' + G.round.holes[G.scores.length].par;
    G.cardSeen = last ? G.round : null;   // gate fix 11: the results screen won't show this card a second time
    // career round: the leaderboard pops up after every hole of a tour round, the field through the same hole as you
    const cb = $('cardBoard'), ev = save.career.ev;
    if (G.def.kind === 'career' && !G.def.playoff && ev && ev.stop === G.def.stop && (ev.pars || CAR.STOPS[ev.stop].level === 'masters')) {
      const St = CAR.STOPS[ev.stop];
      cb.innerHTML = boardHTML(CAR.board(ev, G.scores, ev.r, G.scores.length), 5, true, St.rounds > 1 ? 'Round ' + (ev.r + 1) : 'Leaderboard', St.level === 'masters'); cb.hidden = false;
    } else cb.hidden = true;
    showScreen('scrCard');
  }
  $('cardNext').addEventListener('click', () => {
    Snd.play('tick');
    if (G.paused) { $('scrCard').hidden = true; $('scrPause').hidden = false; return; }
    if (G.scores.length >= G.round.holes.length) finishRound();
    else { hideScreens(); startHole(G.scores.length); }
  });

  // gate fix 11: the results screen's card. After the last hole's scorecard (Finish round) it folds behind "Your scorecard" rather
  // than showing the same card again; a round finished without that card (a resumed round) shows it open
  function resCard() {
    cardTable($('resTable'), G.scores.length);
    const seen = !!G.round && G.cardSeen === G.round, b = $('resCardBtn'), w = $('resCardWrap');
    G.cardSeen = null;
    b.hidden = !seen; w.hidden = seen; b.setAttribute('aria-expanded', String(!seen));
  }
  $('resCardBtn').addEventListener('click', () => {
    Snd.play('tick'); const w = $('resCardWrap'); w.hidden = !w.hidden; $('resCardBtn').setAttribute('aria-expanded', String(!w.hidden));
    if (!w.hidden) requestAnimationFrame(() => { try { w.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (e) { } });
  });
  // the money rows (gate fix 11): each line earned, then the wallet as it stands now (bold, the last row)
  function earnRows(earn, extra) {
    const paid = earn.some((e) => e[1] > 0);
    return earn.map((e) => '<div' + (e[1] > 0 ? ' class="gain"' : '') + '><span>' + esc(e[0]) + (e[2] > 1 ? ' ×' + e[2] : '') + '</span><b>' + (e[1] ? '+' + money(e[1]) : '') + '</b></div>').join('') +
      (extra || '') + '<div class="bal"><span>' + (paid ? 'Wallet now' : 'Wallet') + '</span><b>' + money(save.coins) + '</b></div>';
  }

  function finishRound() {
    hideTransients();   // gate fix R2-7: no hole's callout (DOUBLE BOGEY) carries into the walk-off or the results
    const def = G.def, R = G.round;
    const total = G.scores.reduce((a, b) => a + b, 0), rel = total - R.par;
    save.stats.rounds++;
    save.round = null;
    $('resBoard').hidden = true; $('resLetter').hidden = true; $('resRival').hidden = true; $('resAgain').hidden = false; G.resNext = null;   // review fix: no leftover career widgets
    if (def.kind === 'career') { careerRoundDone(); return; }   // career round
    const earn = [];
    let verdict = '', ok = true, stars = -1, newStarsN = 0;
    $('resNext').hidden = true;
    if (def.kind === 'tour') {
      const ev = E.EVENTS[def.idx], cut = R.par + ev.cutRel;
      const made = total <= cut;
      stars = made ? 1 + (total <= cut - 2 ? 1 : 0) + (total <= cut - 4 ? 1 : 0) : 0;
      const prev = save.events[def.idx] || { best: 999, stars: 0, passed: false };
      const newStars = Math.max(0, stars - prev.stars); newStarsN = newStars;
      // career round: the old six-hole tour pays nothing now (money comes from the career)
      // round 14: prize money by finish band against the cut (half on a replay that doesn't beat your best finish)
      const band = B.finishBand(total, cut, R.holes.length), prevBand = prev.best < 999 ? B.finishBand(prev.best, cut, R.holes.length) : null;
      const pz = B.prize(def.idx, band, prevBand);
      if (false && pz) { save.coins += pz; earn.push(['Prize · ' + B.FIN[band] + (prevBand != null && band <= prevBand ? ' (replay, half)' : ''), pz]); }
      save.events[def.idx] = { best: Math.min(prev.best, total), stars: Math.max(prev.stars, stars), passed: prev.passed || made };
      ok = made;
      verdict = made ? (nextEvent(def.idx) ? 'Made the cut. Event ' + evNo(nextEvent(def.idx)) + ' unlocked.' : realEv(def.idx) ? 'Made the cut.' : 'Made the cut. Tour complete.') : 'Missed the cut by ' + (total - cut) + '.';
      $('resNext').hidden = true; $('resAgain').hidden = true;   // career round: the old tour ends here
      $('resEvent').textContent = roundTitle(def) + ' · cut ' + relStr(ev.cutRel);
    } else if (def.kind === 'daily') {
      const prev = save.daily[def.date];

      save.daily[def.date] = { rel: prev ? Math.min(prev.rel, rel) : rel };
      verdict = prev && prev.rel < rel ? 'Today’s best is still ' + relStr(prev.rel) + '.' : 'Daily best: ' + relStr(save.daily[def.date].rel) + '.';
      $('resEvent').textContent = roundTitle(def);
    } else {
      verdict = rel <= 0 ? 'Solid round.' : 'Round complete.';
      $('resEvent').textContent = roundTitle(def);
    }
    // round 14: every finished round grows the swing speed a little (more for 18 holes and new stars); the next round uses it
    const gain = B.growSS(save.eq, R.holes.length, newStarsN);
    applyBag(save.eq);
    persist();
    $('resRel').textContent = relStr(rel);
    $('resK').innerHTML = 'Total <b>' + total + '</b><br>Par <b>' + R.par + '</b>';
    const vEl = $('resVerdict'); vEl.textContent = verdict; vEl.className = 'verdict ' + (ok ? 'ok' : 'no');
    $('resStars').innerHTML = stars >= 0 ? '★'.repeat(stars) + '<span class="off">' + '★'.repeat(3 - stars) + '</span>' : '';
    $('resStars').hidden = stars < 0;
    resCard();
    $('resEarn').innerHTML = earnRows(earn, gain > 0 ? '<div><span>Your swing grew</span><b>driver ' + Math.round(yd() ? B.driverYd(save.eq.ss) : B.driverYd(save.eq.ss) / E.M2YD) + (yd() ? ' yd' : ' m') + '</b></div>' : '');   // career round: dollars, and no mph
    showHUD(false);
    showScreen('scrResults');
    Snd.play(ok ? 'fanfare' : 'sad');
    G.mode = 'card';
  }
  $('resNext').addEventListener('click', () => { if (G.resNext) { const f = G.resNext; G.resNext = null; f(); return; } if (G.def && G.def.kind === 'tour') beginRound(defFor('tour', nextEvent(G.def.idx))); });
  $('resAgain').addEventListener('click', () => {
    const d = G.def;
    if (d.kind === 'career') { startStop(G.resAgainStop != null ? G.resAgainStop : d.stop); return; }   // career round: a fresh run at the stop
    beginRound(d.kind === 'quick' ? (d.course != null && E.isReal(d.course) ? Object.assign(quickDef(d.course, d.nine), d.only && d.dev ? { only: d.only.slice(), dev: true } : {}) : defFor('quick')) : d.kind === 'daily' ? defFor('daily') : defFor('tour', d.idx));
  });
  $('resMenu').addEventListener('click', () => { G.round = null; goMenu(); });

  function beginRound(def) {
    Snd.init(); Snd.play('tick');
    if (!save.seenHow) { save.seenHow = true; persist(); G.pendingDef = def; showScreen('scrHow'); $('howGo').hidden = false; return; }
    startRound(def);
  }

  // menu buttons
  $('mContinue').addEventListener('click', () => { Snd.init(); if (save.round) startRound(save.round.def, save.round.scores); });
  $('mTour').addEventListener('click', () => { Snd.init(); Snd.play('tick'); TR.open = null; renderTour(); showScreen('scrTour'); });
  // round 14.1: settings (sound, units, landing guide) sit behind the menu's gear
  $('mSet').addEventListener('click', () => { Snd.init(); Snd.play('tick'); $('mSetBox').hidden = !$('mSetBox').hidden; });
  $('mSetClose').addEventListener('click', () => { Snd.play('tick'); $('mSetBox').hidden = true; });
  $('mQuick').addEventListener('click', () => { Snd.init(); Snd.play('tick'); renderCourses(); showScreen('scrCourses'); });   // career round: Quick Play
  $('mRange').addEventListener('click', () => { Snd.init(); startRange(); });   // round 29: the driving range, its own menu entry (was in Quick Play)
  $('mShop').addEventListener('click', () => { Snd.init(); Snd.play('tick'); SH.open = null; SH.from = null; renderShop(); showScreen('scrShop'); });
  $('mHow').addEventListener('click', () => { Snd.init(); $('howGo').hidden = true; G.howFrom = 'menu'; showScreen('scrHow'); });
  document.querySelectorAll('[data-back]').forEach((b) => b.addEventListener('click', () => { Snd.play('tick'); renderMenu(); showScreen('scrMenu'); }));
  $('howBack').addEventListener('click', () => {
    if (G.howFrom === 'pause') { G.howFrom = null; showScreen('scrPause'); return; }
    G.pendingDef = null; renderMenu(); showScreen('scrMenu');
  });
  $('howGo').addEventListener('click', () => { const d = G.pendingDef; G.pendingDef = null; if (d) startRound(d); });
  function toggleSetting(k) {
    if (k === 'sound') { save.settings.sound = !save.settings.sound; Snd.init(); Snd.setOn(save.settings.sound); if (G.hole) Snd.setWind(G.hole.wind.speed); }
    if (k === 'units') save.settings.units = yd() ? 'm' : 'yd';
    if (k === 'guide') save.settings.guide = !save.settings.guide;
    if (k === 'perf') { save.settings.perf = !save.settings.perf; setPerf(save.settings.perf); }
    if (k === 'crowd') { const o = ['full', 'light', 'off'], c = o.indexOf(save.settings.crowd); save.settings.crowd = o[(c + 1 + o.length) % o.length]; if (G.hole && world.group) { if (CR.far || save.settings.crowd !== 'off') crowdRebuild(); } }   // round 17
    if (k === 'scenery') { save.settings.scenery = save.settings.scenery === 'light' ? 'full' : 'light'; if (G.hole && world.group && G.hole.real) { sceneryDispose(); buildWorld(G.hole); paintNear(G.ball.x, G.ball.z); } }   // round 18
    if (k === 'flyover') save.settings.flyover = save.settings.flyover === false;
    if (k === 'gfx') { const c = GFX_ORDER.indexOf(save.settings.gfx || 'balanced'); save.settings.gfx = GFX_ORDER[(c + 1) % GFX_ORDER.length]; DPR = -1; SHARP.on = false; SHARP.off = false; SHARP.n = SHARP.slow = 0; resize(); }   // round 26: Graphics
    if (k === 'chatter') { const o = ['cam', 'bubbles', 'off'], c = Bub.mode(); save.settings.chatter = o[(o.indexOf(c) + 1) % 3]; if (save.settings.chatter === 'off') Bub.camEnd(); }   // round 17.2: Crowd cam / Bubbles / Off
    if (k === 'dots') { save.settings.dots = save.settings.dots === 'white' ? 'charcoal' : 'white'; dotLook(); }   // Beta 1.2
    persist(); renderMenu(); renderPause(); updateHUD(true);
  }
  $('tSound').addEventListener('click', () => toggleSetting('sound'));
  $('tUnits').addEventListener('click', () => toggleSetting('units'));
  $('tGuide').addEventListener('click', () => toggleSetting('guide'));
  $('tLog').addEventListener('click', () => { Snd.init(); Snd.play('tick'); sendShotLog(); });   // round 15
  updateLogCount();
