  /* =================== round 36: the UI kit's screens ===================
     One look for the menus (ui-kit.css, UI-KIT.md). This part changes no game rule and no saved setting: it rearranges the
     settings, pause, how-to-play and loading screens that game.src.html already holds, keeping every button, id and handler,
     and dresses them in the kit. The old buttons stay the real controls (their own click handlers in 25 and 26 do the work);
     the switches and choices drawn here only show their state and, for a choice, press the old button until it matches.
       - Settings: one sheet (felt, leather header, paper cards) grouped Play / Sound / Graphics / You / Help / Developer, the
         same sheet from the clubhouse gear and from Pause. It follows #mSetBox's hidden flag, which the older code sets.
       - Pause: Resume, Scorecard + How to play, Settings, Quit; the in-round settings pills now live in the sheet.
       - Loading: the launch screen's design (logo, brass rule, the tagline) with the course, a smooth bar and a golfer's quote (26a).
       - The clubhouse window shows the live course (the game's own menu camera) on Balanced and Sharp graphics; Smooth keeps
         the painting and doesn't draw the course behind the menu (menuLive(), read by menuCovers in 22).
       - The header sign of every rk- screen shrinks its letters to fit instead of cutting the name off ("Trophy Ro..."). */
  const UK = { live: false, lastQ: null, ld: null };
  const ukEl = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  // is WebGL drawing? (03 writes a message into #loading when it isn't)
  const ukGL = () => !!(renderer && renderer.getContext && renderer.getContext());
  function menuLive() { return UK.live && G.mode === 'menu' && !$('scrMenu').hidden; }
  // the camera and the flag keep the window's view under the menu's own screens (Tour, Shop...), so coming back doesn't swoop
  function menuLiveView() { return UK.live && G.mode === 'menu'; }
  function ukSetLive() {
    UK.live = ukGL() && (save.settings.gfx || 'balanced') !== 'smooth';
    $('scrMenu').classList.toggle('ck-live', UK.live);
  }

  /* ---------- Settings sheet ---------- */
  const SET_CHOICES = {
    units: { get: () => (yd() ? 'yd' : 'm'), opts: [['yd', 'Yards'], ['m', 'Meters']] },
    gfx: { get: () => save.settings.gfx || 'balanced', opts: [['smooth', 'Smooth'], ['balanced', 'Balanced'], ['sharp', 'Sharp']] },
    scenery: { get: () => (save.settings.scenery === 'light' ? 'light' : 'full'), opts: [['full', 'Full'], ['light', 'Light']] },
    crowd: { get: () => save.settings.crowd || 'full', opts: [['full', 'Full'], ['light', 'Light'], ['off', 'Off']] },
    chatter: { get: () => Bub.mode(), opts: [['cam', 'Crowd cam'], ['bubbles', 'Bubbles'], ['off', 'Off']] },
    dots: { get: () => (save.settings.dots === 'white' ? 'white' : 'charcoal'), opts: [['charcoal', 'Charcoal'], ['white', 'White']] },   // Beta 1.2
  };
  const SET_SWITCH = {
    sound: () => !!save.settings.sound, guide: () => !!save.settings.guide, flyover: () => save.settings.flyover !== false,
    perf: () => !!save.settings.perf, dev: () => !!DEV,
  };
  // one old toggle button becomes a row: its label, an optional line under it, and a switch, a choice or a value
  function ukRow(id, label, sub, kind, key) {
    const b = $(id); if (!b) return null;
    const val = b.querySelector('i');
    b.textContent = ''; b.classList.add('ck-row'); b.dataset.gk = kind + ':' + (key || '');
    const L = ukEl('span', 'ck-lbl'); L.appendChild(document.createTextNode(label));
    if (sub) L.appendChild(ukEl('small', null, sub));
    b.appendChild(L); if (val) b.appendChild(val);
    if (kind === 'switch') b.appendChild(ukEl('span', 'ck-sw'));
    else if (kind === 'choice') {
      b.classList.add('stack');
      const seg = ukEl('span', 'ck-seg'), C = SET_CHOICES[key];
      for (const [v, t] of C.opts) {
        const s = ukEl('span', null, t); s.dataset.v = v;
        s.addEventListener('click', (ev) => {
          ev.stopPropagation(); if (C.get() === v) return;
          Snd.init(); Snd.play('tick');
          for (let n = 0; n < C.opts.length && C.get() !== v; n++) toggleSetting(key);
          ukSync();
        });
        seg.appendChild(s);
      }
      b.appendChild(seg);
    } else if (kind === 'value') { const v = ukEl('span', 'ck-val'); b.appendChild(v); b.appendChild(ukEl('span', 'ck-chev')); }
    else if (kind === 'go') b.appendChild(ukEl('span', 'ck-chev'));
    return b;
  }
  function ukSync() {
    for (const b of document.querySelectorAll('#ckSet [data-gk]')) {
      const [kind, key] = b.dataset.gk.split(':');
      if (kind === 'switch') b.querySelector('.ck-sw').classList.toggle('on', !!(SET_SWITCH[key] && SET_SWITCH[key]()));
      else if (kind === 'choice') { const v = SET_CHOICES[key].get(); for (const s of b.querySelectorAll('.ck-seg > span')) s.classList.toggle('on', s.dataset.v === v); }
      else if (kind === 'value') { const i = b.querySelector('i'), v = b.querySelector('.ck-val'); if (i && v) v.textContent = i.textContent; }
    }
    const lv = UK.live; ukSetLive(); if (lv !== UK.live && G.mode === 'menu') renderMenu();
  }
  function ukSettings() {
    const box = $('mSetBox'), app = $('app');
    const scrim = ukEl('div', 'ck-scrim'); scrim.id = 'ckSet'; scrim.hidden = true;
    const sheet = ukEl('div', 'ck-sheet ck-felt'); sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-label', 'Settings');
    const head = ukEl('div', 'ck-sheet-h ck-leather'); head.appendChild(ukEl('h2', 'ck-title', 'Settings'));
    const close = $('mSetClose'); close.removeAttribute('style'); close.className = 'ck-sq'; close.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6 L18 18 M18 6 L6 18" stroke="#13221a" stroke-width="3.2" stroke-linecap="round"/></svg>';
    head.appendChild(close);
    const body = ukEl('div', 'ck-sheet-b');
    sheet.appendChild(head); sheet.appendChild(body); scrim.appendChild(sheet); app.appendChild(scrim);
    box.classList.add('ck-in'); body.appendChild(box);
    // the sections, built from the old buttons (menu ones and the pause pills)
    const credit = box.querySelector('.set-credit'), nameBox = $('nameBox'), devBox = $('devBox');
    const sec = (title, rows, after) => {
      const S = ukEl('section', 'ck-sec'); S.appendChild(ukEl('h3', 'ck-over', title));
      const card = ukEl('div', 'ck-paper ck-list'); for (const r of rows) if (r) card.appendChild(r);
      S.appendChild(card); if (after) for (const a of after) if (a) S.appendChild(a);
      box.appendChild(S); return card;
    };
    const how = ukEl('button', 'ck-row'); how.type = 'button'; how.id = 'tHowK';
    how.addEventListener('click', () => { Snd.play('tick'); box.hidden = true; if (!$('scrPause').hidden) $('pHow').click(); else $('mHow').click(); });
    sec('Play', [ukRow('tUnits', 'Distances in', null, 'choice', 'units'), ukRow('tGuide', 'Landing guide', 'The ring where a full shot lands, with no wind', 'switch', 'guide'),
      ukRow('pFly', 'Course flyover', 'A flight over the course before a new round', 'switch', 'flyover'),
      ukRow('pDots', 'Break dots', 'The dots that show the slope on the green', 'choice', 'dots')]);   // Beta 1.2 (Taylor: White or Charcoal)
    sec('Sound', [ukRow('tSound', 'Sound', 'Swings, the ball, the crowd and the course', 'switch', 'sound')], [credit]);
    sec('Graphics', [ukRow('tGfx', 'Graphics', 'Smooth saves battery. Sharp is the crispest picture', 'choice', 'gfx'),
      ukRow('pScen', 'Scenery', 'Light leaves out far buildings and trees', 'choice', 'scenery'),
      ukRow('pCrowd', 'Crowd', 'The gallery round tees and greens', 'choice', 'crowd'),
      ukRow('pChat', 'Patron chatter', 'What the gallery says between shots', 'choice', 'chatter')]);
    const you = sec('You', [ukRow('tName', 'Your name', 'On leaderboards and your caddie’s bib', 'value')]);
    if (nameBox) you.appendChild(nameBox);
    sec('Help', [(how.appendChild(ukEl('span', 'ck-lbl', 'How to play')), how.appendChild(ukEl('span', 'ck-chev')), how),
      ukRow('tLog', 'Send shot log', 'Your last swings, to help tune the feel', 'value'), ...fbSection()]);   // Beta 1: Feedback (26c)
    const dev = sec('Developer', [ukRow('tDev', 'Developer mode', 'Only Taylor should turn this on', 'switch', 'dev'),
      ukRow('pPerf', 'Frame-time readout', 'A small timing panel during play', 'switch', 'perf')]);
    if (devBox) { dev.appendChild(devBox); for (const t of devBox.querySelectorAll('.tog')) { const i = t.querySelector('i'); ukRow(t.id, t.firstChild && t.firstChild.nodeType === 3 ? t.firstChild.textContent.trim() : t.id, null, 'value'); if (!i) t.querySelector('.ck-val').remove(); } }
    { const sv = $('nameSave'); if (sv) { sv.className = 'ck-btn primary'; sv.style.minHeight = '50px'; sv.style.fontSize = '17px'; } }
    { const g = $('dvGo'); if (g) g.className = 'ck-btn primary'; }
    // the sheet shows whenever #mSetBox does (the older code opens and closes it by that flag)
    let tick = 0;
    const follow = () => {
      scrim.hidden = box.hidden; clearInterval(tick); tick = 0;
      if (!box.hidden) { ukSync(); body.scrollTop = 0; tick = setInterval(ukSync, 1000); }   // values that change on their own (shot log count, name)
    };
    new MutationObserver(follow).observe(box, { attributes: true, attributeFilter: ['hidden'] });
    scrim.addEventListener('click', (e) => { if (e.target === scrim) { Snd.play('tick'); box.hidden = true; } });
    // capture phase, before the old buttons' own handlers:
    body.addEventListener('click', (e) => {
      const t = e.target;
      // a choice row changes only by its options; a tap on its label must not cycle the setting (Scenery would rebuild the world)
      if (t.closest('[data-gk^="choice:"]') && !t.closest('.ck-seg > span')) { e.stopPropagation(); return; }
      // opened from Pause: Mark it notes and Play from this hole act for the paused round
      const paused = !!(G.round && G.paused);
      if (paused && t.closest('#tMarks')) { e.stopPropagation(); box.hidden = true; $('pMarks').click(); return; }
      if (paused && t.closest('#dvGo')) { G.paused = false; $('scrPause').hidden = true; }
    }, true);
    // Escape closes the sheet first (from Pause it would otherwise resume play under it)
    window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !scrim.hidden) { box.hidden = true; e.stopImmediatePropagation(); e.preventDefault(); } }, true);
    sheet.addEventListener('click', () => requestAnimationFrame(ukSync));
    follow();
  }

  /* ---------- Pause ---------- */
  function ukPause() {
    const P = $('scrPause'), pb = P.querySelector('.pausebox'), panel = P.querySelector('.panel'), resume = $('pResume');
    panel.classList.add('ck-felt');
    $('pResume').className = 'ck-btn primary';
    const two = ukEl('div', 'ck-two'); for (const id of ['pCard', 'pHow']) { const b = $(id); b.className = 'ck-btn'; two.appendChild(b); }
    const set = ukEl('button', 'ck-btn'); set.type = 'button'; set.id = 'pSet';
    set.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path fill="#13221a" d="M19.4 13a7.5 7.5 0 0 0 0-2l2.1-1.6-2-3.4-2.5 1a7.6 7.6 0 0 0-1.7-1L15 3.3h-4l-.4 2.7a7.6 7.6 0 0 0-1.7 1l-2.5-1-2 3.4L6.6 11a7.5 7.5 0 0 0 0 2l-2.1 1.6 2 3.4 2.5-1a7.6 7.6 0 0 0 1.7 1l.3 2.7h4l.4-2.7a7.6 7.6 0 0 0 1.7-1l2.5 1 2-3.4zM13 15.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7z" transform="translate(-1 0)"/></svg>Settings';
    set.addEventListener('click', () => { Snd.play('tick'); renderPause(); $('mSetBox').hidden = false; });
    const mk = $('pMarks'); if (mk) { mk.className = 'ck-btn'; const i = mk.querySelector('i'); if (i) { i.style.fontStyle = 'normal'; i.style.color = '#B94529'; } }
    const quit = $('pQuit'); quit.className = 'ck-btn quiet';
    while (pb.firstChild) pb.removeChild(pb.firstChild);
    pb.appendChild(resume); pb.appendChild(two); pb.appendChild(set); if (mk) pb.appendChild(mk); pb.appendChild(quit);
    // the duplicates of the menu's toggles go (Sound, Landing guide, Graphics are one row each in the sheet now)
    for (const id of ['pSound', 'pGuide', 'pGfx']) { const b = $(id); if (b) b.hidden = true; }
  }

  /* ---------- How to play ---------- */
  function ukHow() {
    const S = $('scrHow'), h = S.querySelector('.h2'), back = $('howBack');
    const bar = ukEl('div', 'ck-hbar'), sq = ukEl('button', 'ck-sq');
    sq.type = 'button'; sq.setAttribute('aria-label', 'Back');
    sq.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 4 L7 12 L15 20" fill="none" stroke="#13221a" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    sq.addEventListener('click', () => back.click());
    h.parentNode.insertBefore(bar, h); bar.appendChild(sq); bar.appendChild(h);
    for (const b of S.querySelectorAll('.howlist li b')) b.textContent = b.textContent.charAt(0) + b.textContent.slice(1).toLowerCase();
  }

  /* ---------- header signs that fit ---------- */
  function ukFitSigns() {
    for (const s of document.querySelectorAll('.rk-sign')) {
      if (!s.offsetParent) continue;
      s.style.fontSize = ''; s.classList.remove('ck-fit');
      const base = parseFloat(getComputedStyle(s).fontSize) || 24;
      if (s.scrollWidth <= s.clientWidth + 1) continue;
      s.classList.add('ck-fit');
      for (let f = base - 1; f >= base * 0.62 && s.scrollWidth > s.clientWidth + 1; f -= 1) s.style.fontSize = f + 'px';
    }
  }
  let ukFitQ = 0;
  const ukFitSoon = () => { if (!ukFitQ) ukFitQ = requestAnimationFrame(() => { ukFitQ = 0; ukFitSigns(); }); };

  /* ---------- Loading ---------- */
  // a quote for this load: weighted by w, never the one just shown
  function ukQuote() {
    const L = LOAD_QUOTES.filter((q) => q.on && q.id !== UK.lastQ); if (!L.length) return null;
    let r = Math.random() * L.reduce((a, q) => a + (q.w || 1), 0);
    for (const q of L) { r -= q.w || 1; if (r <= 0) { UK.lastQ = q.id; return q; } }
    UK.lastQ = L[L.length - 1].id; return L[L.length - 1];
  }
  function ukLoading() {
    const L = $('loading'); if (!L) return;
    const logo = document.querySelector('.cm-sign .logo');
    let t0 = 0, raf = 0;
    const build = (msg) => {
      const m = /^LOADING\s+(.*?)…?$/.exec(msg || ''), course = m ? m[1].replace(/…$/, '') : null, err = !m && !!msg && !/^LOADING/.test(msg);
      L.textContent = ''; L.classList.add('ck-load');
      if (logo) { const lg = logo.cloneNode(true); lg.removeAttribute('id'); lg.classList.add('ck-ld-logo'); L.appendChild(lg); }
      else L.appendChild(ukEl('div', 'ck-title', 'G$tick Golf'));
      L.appendChild(ukEl('div', 'ck-ld-rule')); if (LOAD_TAGLINE) { const tg = ukEl('div', 'ck-ld-tag'); tg.textContent = LOAD_TAGLINE; L.appendChild(tg); }
      const foot = ukEl('div', 'ck-ld-foot');
      const what = ukEl('div', 'ck-ld-what'); what.textContent = err ? msg : course && course !== 'COURSE' ? 'Loading ' + course.toLowerCase().replace(/(^|\s|-)([a-z])/g, (a, p, c) => p + c.toUpperCase()) : 'Loading';
      foot.appendChild(what);
      if (!err) {
        const bar = ukEl('div', 'ck-ld-bar'); UK.ld = ukEl('i'); bar.appendChild(UK.ld); foot.appendChild(bar);
        const q = ukQuote();
        if (q) {
          const tip = ukEl('figure', 'ck-ld-q'), bq = ukEl('blockquote'), who = ukEl('figcaption');
          bq.textContent = '\u201c' + q.text + '\u201d'; who.textContent = q.who; if (q.ctx) { const c = ukEl('small'); c.textContent = q.ctx; who.appendChild(c); }
          tip.appendChild(bq); tip.appendChild(who); foot.appendChild(tip);
        }
      } else UK.ld = null;
      L.appendChild(foot);
    };
    // the bar: it can't know how far a download has got, so it eases toward 92% and fills when the screen goes
    const step = (t) => { if (L.hidden || !UK.ld) { raf = 0; return; } const s = (t - t0) / 1000; UK.ld.style.width = (92 * (1 - Math.exp(-s / 1.4))).toFixed(1) + '%'; raf = requestAnimationFrame(step); };
    const start = () => { t0 = performance.now(); if (UK.ld) UK.ld.style.width = '0%'; if (!raf) raf = requestAnimationFrame(step); };
    build(L.textContent.trim()); if (!L.hidden) start();
    // the older code writes plain text into #loading ("LOADING PEBBLE BEACH…"): rebuild only then, never on our own changes
    // (rebuilding on them would loop for ever and freeze the page)
    const plain = () => L.childNodes.length === 1 && L.firstChild.nodeType === 3;
    new MutationObserver(() => { if (plain()) { build(L.textContent.trim()); start(); } }).observe(L, { childList: true, characterData: true, subtree: true });
    new MutationObserver(() => {
      if (L.hidden) {   // fade out: a copy, full bar, over the game for a moment
        if (UK.ld) UK.ld.style.width = '100%';
        const c = L.cloneNode(true); c.removeAttribute('id'); c.removeAttribute('hidden'); c.classList.add('ck-load-out'); c.style.display = 'flex';
        L.parentNode.appendChild(c); setTimeout(() => c.remove(), 450);
      } else start();
    }).observe(L, { attributes: true, attributeFilter: ['hidden'] });
  }

  function ukInit() {
    // a stand-in page (the Node test rigs' hand-made DOM) has no observers or text nodes: keep the old screens there
    if (typeof MutationObserver === 'undefined' || typeof document.createTextNode !== 'function' || !$('app') || !$('app').appendChild) return;
    for (const f of [ukLoading, ukSettings, ukPause, ukHow, ukSetLive]) { try { f(); } catch (e) { console.error('round 36 ' + f.name + ': ' + (e && e.stack || e)); } }
    new MutationObserver((ms) => { for (const m of ms) if (m.target.id && m.target.id.startsWith('scr')) { ukFitSoon(); break; } })
      .observe($('app'), { attributes: true, attributeFilter: ['hidden'], subtree: true });
    window.addEventListener('resize', ukFitSoon);
  }
  ukInit();
