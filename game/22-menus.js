  /* =================== screens =================== */
  const SCREENS = ['scrMenu', 'scrTour', 'scrShop', 'scrBag', 'scrNotice', 'scrHow', 'scrCard', 'scrResults', 'scrPause', 'scrCourses', 'scrTrophy', 'scrLetter', 'scrJacket', 'scrRange', 'scrMarks'];
  function hideScreens() { SCREENS.forEach((s) => { $(s).hidden = true; }); }
  function showScreen(id) { hideScreens(); $(id).hidden = false; $(id).scrollTop = 0; $('mSetBox').hidden = true; if (DEV) devTagVis(); fitSigns(); fitLbNames($(id)); }
  // gate fix R1-11: a leaderboard name that won't fit beside its RIVAL badge on a narrow phone reads as a board would print it,
  // "J. Herrington", before it ever falls back to an ellipsis
  function fitLbNames(root) {
    if (!root) return;
    for (const n of root.querySelectorAll('.lb .nmx .n')) {
      if (n.dataset.full) { n.textContent = n.dataset.full; }
      if (n.scrollWidth <= n.clientWidth + 1) continue;
      const full = n.dataset.full || n.textContent, w = full.trim().split(/\s+/);
      if (w.length < 2) continue;
      n.dataset.full = full; n.textContent = w[0][0] + '. ' + w.slice(1).join(' ');
    }
  }
  // round 29: the wooden header signs fit their whole title (no "Sned's Tour C…"): the sign's font steps down from 25 px to 18 px on
  // one line, then the title takes two lines (20 px down to 14 px). Refit when a sign's text changes, a screen shows or the window
  // changes size. The CSS's one-line ellipsis stays as the last resort
  const SIGN = { one: [25, 23, 21, 19.5, 18], two: [20, 18, 16, 14] };
  function fitSign(el) {
    if (!el || !el.offsetParent) return;
    el.classList.remove('two'); el.style.fontSize = '';
    const over = () => el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1;
    if (!over()) return;
    for (const f of SIGN.one) { el.style.fontSize = f + 'px'; if (!over()) return; }
    el.classList.add('two');
    for (const f of SIGN.two) { el.style.fontSize = f + 'px'; if (!over()) return; }
  }
  function fitSigns() { for (const el of document.querySelectorAll('.rk-sign')) fitSign(el); }
  try {
    const mo = new MutationObserver((ms) => { for (const m of ms) { const el = m.target.nodeType === 1 ? m.target.closest('.rk-sign') : m.target.parentElement && m.target.parentElement.closest('.rk-sign'); if (el) fitSign(el); } });
    for (const el of document.querySelectorAll('.rk-sign')) mo.observe(el, { childList: true, characterData: true, subtree: true });
    addEventListener('resize', () => requestAnimationFrame(fitSigns));
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitSigns);   // the brand font's widths, once it has loaded
  } catch (e) { /* no observer: the signs keep the ellipsis */ }
  // round 14.1: the clubhouse menu is opaque, so while it shows the 3D course isn't drawn (the flyover camera still moves)
  // round 16.3: the pro shop and the bag are opaque too
  const menuEl = $('scrMenu'), menuCovers = () => G.mode === 'menu' && ((!menuEl.hidden && !menuLive()) || !$('scrShop').hidden || !$('scrBag').hidden || (GK.el && !GK.el.hidden));   // round 36: menuLive() (26b): the clubhouse window shows the live course; round 37: the locker room covers it too
  // the menu's paper grain: a 128 px tile of soft dark specks, made once (no image file, no blend mode)
  (function menuGrain() {
    try {
      const c = document.createElement('canvas'); c.width = c.height = 128;
      const x = c.getContext('2d'); if (!x) return;
      const im = x.createImageData(128, 128);
      for (let i = 0; i < im.data.length; i += 4) { const v = Math.random(); im.data[i] = 70; im.data[i + 1] = 52; im.data[i + 2] = 36; im.data[i + 3] = v < 0.5 ? 0 : Math.round((v - 0.5) * 70); }
      x.putImageData(im, 0, 0);
      const u = 'url(' + c.toDataURL() + ')';
      for (const id of ['mGrain', 'sGrain', 'bGrain', 'tGrain', 'qGrain', 'yGrain']) $(id).style.backgroundImage = u;   // round 16.3: the shop and the bag too
    } catch (e) { /* no canvas: no grain */ }
  })();

  function goMenu() {
    G.introTok = null; if (CUT.on) cutEnd('abort');   // career round
    G.paused = false; if (G.crowdCam) Bub.camEnd();
    G.menuSnap = false;   // round 36: the live window's camera is placed afresh
    if (!G.hole || !G.round) { G.hole = E.buildHole(E.makeRound('showcase', 2, 0).holes[0]); buildWorld(G.hole); }
    G.mode = 'menu'; showHUD(false);
    hideTransients(); flyCaption(null);   // gate fix R2-9: the HOLE 1 / PAR banner (or a flyover caption) never lingers behind the menu window
    tracer.begin(); tracer.end();
    renderMenu(); showScreen('scrMenu');
  }
  function renderMenu() {
    $('mCoins').textContent = fmtN(save.coins);
    const cr = save.career;   // career round: the trophy count, the tour's next stop or the event in progress, a letter waiting
    $('mStars').textContent = Object.keys(cr.wins).filter((k) => cr.wins[k]).length;
    const r = save.round;
    $('mContinue').hidden = !r;
    $('mTour').classList.toggle('primary', !r);   // round 14.1: with no round to continue, the Tour is the big gold button
    if (r) $('mContinueSub').textContent = roundTitle(r.def).split(' · ').slice(0, 2).join(' · ') + ' · Hole ' + (r.def.only && r.def.only[r.scores.length] != null ? r.def.only[r.scores.length] + 1 : (r.def.nine === 'back' ? 10 : 1) + r.scores.length);   // round 23: a jump round keeps the real hole numbers
    $('mTourSub').textContent = cr.ev ? CAR.STOPS[cr.ev.stop].event + ' · round ' + (cr.ev.r + 1) : cr.beaten ? 'Champion · play any stop for money' : 'Next: ' + CAR.STOPS[cr.open].event;
    $('mLetter').hidden = !cr.letter;
    $('mQuickSub').textContent = CAR.quickCourses(cr).length + ' course' + (CAR.quickCourses(cr).length > 1 ? 's' : '') + ' opened · 18 or 9 holes';
    // round 14.1: Daily Round is off the menu. Its round kind stays (defFor, roundTitle, finishRound), so a daily round
    // saved before the update still continues and scores, and save.daily stays in the save
    $('mBagSub').textContent = bagSub();   // career round: n clubs · driver 156 yd (no mph)
    $('tSoundV').textContent = save.settings.sound ? 'On' : 'Off';
    $('tUnitsV').textContent = yd() ? 'Yards' : 'Meters';
    $('tGuideV').textContent = save.settings.guide ? 'On' : 'Off';
    if ($('tGfxV')) $('tGfxV').textContent = gfxLabel();   // round 26
    renderDev();   // round 23
  }

