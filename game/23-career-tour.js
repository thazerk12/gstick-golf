  /* =================== career round: the tour, Quick Play, leaderboards, trophies, sponsors and the green jacket ===================
     The logic is in career.js (window.Career); this draws it and runs the rounds. A tour round is def.kind 'career' (stop, r): the
     event's state (your cards, the cut, a playoff) is save.career.ev, and the field is rebuilt from its seed whenever it's needed.
     Quick Play replays the courses opened on the tour, all 18 or a nine, with your own clubs and no money (Taylor, Dec 27). */
  const CS = CAR.STOPS, BON = CAR.BONUS;
  const courseIdx = (key) => E.COURSES.findIndex((c) => c.key === key);
  const careerDef = (i, r, extra) => {
    const S = CS[i], ev = save.career.ev, c = courseIdx(S.course);
    return Object.assign({ kind: 'career', stop: i, r, seed: 'car-' + S.id + '-' + ev.seed + '-r' + r, tier: E.COURSES[c].tier || 6, course: c }, extra || {});
  };
  const quickDef = (course, nine) => ({ kind: 'quick', course, nine: nine || null, seed: 'quick-' + Date.now() + '-' + Math.floor(Math.random() * 1e6), tier: E.COURSES[course].tier || 6 });
  const yourName = () => save.career.name || 'You';
  // round 24: the name in two parts. c.name stays the full name (the leaderboard, old saves); c.first / c.last are the parts.
  // An old save with one name keeps it whole; the bib then shows its last word
  const nameFirst = (c) => c.first != null ? c.first : String(c.name || '').trim().split(/\s+/).slice(0, -1).join(' ') || String(c.name || '').trim();
  const nameLast = (c) => c.last != null ? c.last : (String(c.name || '').trim().split(/\s+/).length > 1 ? String(c.name).trim().split(/\s+/).pop() : '');
  const bibName = (c) => String((c && (nameLast(c) || nameFirst(c))) || 'YOU').toUpperCase();
  function nameInputs(row, c) {
    const mk = (ph, v, ac) => { const i = elx('input'); i.placeholder = ph; i.maxLength = 16; i.value = v || ''; i.setAttribute('autocomplete', ac); i.setAttribute('autocapitalize', 'words'); i.spellcheck = false; row.appendChild(i); return i; };
    const f = mk('First name', c ? nameFirst(c) : '', 'given-name'), l = mk('Last name', c ? nameLast(c) : '', 'family-name');
    f.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); l.focus(); } });
    return { f, l };
  }
  function nameSet(c, I) {
    const f = (I.f.value || '').trim().replace(/\s+/g, ' ').slice(0, 16), l = (I.l.value || '').trim().replace(/\s+/g, ' ').slice(0, 16);
    if (!f) { I.f.focus && I.f.focus(); showToast('YOUR NAME', 'Type your first name for the leaderboard', 1400); return false; }
    if (!l) { I.l.focus && I.l.focus(); showToast('LAST NAME', 'Your caddie wears your last name', 1400); return false; }
    c.first = f; c.last = l; c.name = (f + ' ' + l).slice(0, 33); persist(); return true;
  }
  const holeNo = (i) => { const h = G.round && G.round.holes[i]; return h && h.index != null ? h.index + 1 : i + 1; };
  const ordinal = (n) => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
  const theEvent = (ev) => (/^the /i.test(ev) || /[’']/.test(ev) || !/(Open|Championship|Invitational|Classic)$/.test(ev) ? ev : 'the ' + ev);
  const trophySVG = (id, locked) => (window.Trophies ? Trophies.svg(id, { locked: !!locked }) : '');
  // a nine (Quick Play), or the playoff's one hole: the round's holes narrowed to those, keeping each hole's own number
  function subsetRound(R, def) {
    let idx = null;
    if (def.only) idx = def.only;
    else if (def.nine && R.holes.length > 9) idx = def.nine === 'back' ? [9, 10, 11, 12, 13, 14, 15, 16, 17] : [0, 1, 2, 3, 4, 5, 6, 7, 8];
    if (!idx) return R;
    R.holes = idx.map((i) => R.holes[i]).filter(Boolean); R.par = R.holes.reduce((a, h) => a + h.par, 0);
    return R;
  }
  // money paid on the spot in a tour round (Quick Play pays nothing)
  function payBonus(label, v) {
    if (!(G.def && G.def.kind === 'career') || !v) return 0;
    if (G.noPayHole === G.holeIdx) return 0;   // review fix: this hole paid before you quit; a replay of it pays nothing again
    save.coins += v; G.bonus.push([label, v]);
    if (save.round) { save.round.bonus = G.bonus.slice(); save.round.paidHole = G.holeIdx; persist(); }
    return v;
  }
  // the long drive and closest to the pin are judged on the tee shot of their marked holes; a PURE strike pays $2
  function careerShotBonus(shot, b, h, lie, total) {
    if (!(G.def && G.def.kind === 'career') || !shot || shot.putt) return;
    if (shot.shape === 'PURE') payBonus('Pure strikes', BON.pure);
    const m = G.marks, St = CS[G.def.stop];
    if (!m || G.strokes !== 1) return;
    if (G.holeIdx === m.ld && St.ld && (lie === S.FAIRWAY || lie === S.FRINGE || lie === S.GREEN)) {
      const yds = Math.round(total * E.M2YD);
      if (yds >= St.ld) { payBonus('Long drive · ' + yds + ' yd', BON.ld); setTimeout(() => showToast('LONG DRIVE · +' + money(BON.ld), yds + ' yd in the fairway', 1600), 1900); }
    }
    if (G.holeIdx === m.ctp && lie === S.GREEN) {
      const ft = Math.hypot(b.x - h.pin.x, b.z - h.pin.z) * 3.2808;
      if (ft <= CAR.CTP_FT) { payBonus('Closest to the pin · ' + Math.round(ft) + ' ft', BON.ctp); setTimeout(() => showToast('CLOSEST TO THE PIN · +' + money(BON.ctp), Math.round(ft) + ' ft', 1600), 1900); }
    }
  }
  // how many of each maker's clubs are in the bag (sponsor offers and their bag rule)
  function makerCounts() { const out = {}; for (const s of B.SLOTS) { if (s === 'PT') continue; const c = B.slotClub(save.eq, s), h = c && B.HEAD[c.item]; if (h) out[h.maker] = (out[h.maker] || 0) + 1; } return out; }
  function syncDiscount() { const d = CAR.discount(save.career); save.eq.disc = Object.keys(d).length ? d : undefined; }
  syncDiscount();

  /* ---------- the leaderboard (Taylor: it pops up like a tournament's). The Masters' is the white board with red under par ---------- */
  // gate fix 11: a leaderboard name with the RIVAL badge as its own piece: the name shortens with an ellipsis, the badge never does
  function lbName(name, rival) { return '<span class="nmx"><span class="n">' + esc(name) + '</span>' + (rival ? ' <span class="rv">RIVAL</span>' : '') + '</span>'; }
  function boardHTML(rows, top, live, title, masters) {
    const me = rows.findIndex((r) => r.you), rvs = rows.map((r, k) => (r.rival ? k : -1)).filter((k) => k >= 0); let show = rows.slice(0, top);   // round 31: a stage can have two rivals
    for (const k of [me].concat(rvs).filter((k) => k >= top).sort((a, b) => a - b)) show = show.concat(show[show.length - 1] === rows[k - 1] ? [rows[k]] : [{ gap: true }, rows[k]]);   // round 27: the rival too
    const fin = G.round ? G.round.holes.length : 18;
    let h = '<table class="lb fx' + (masters ? ' masters' : '') + '"><colgroup><col class="c-pos"><col><col class="c-n"><col class="c-n"></colgroup>' + (title ? '<tr><td class="ttl" colspan="4">' + esc(title) + '</td></tr>' : '') +
      '<tr><th>POS</th><th class="nm">PLAYER</th><th>TOTAL</th><th>' + (live ? 'THRU' : 'TODAY') + '</th></tr>';
    for (const r of show) {
      if (r.gap) { h += '<tr class="gap"><td colspan="4">···</td></tr>'; continue; }
      const last = live ? (r.mc ? 'CUT' : r.thru >= fin ? 'F' : r.thru) : (r.mc ? 'CUT' : r.today == null ? '' : relStr(r.today));
      h += '<tr' + (r.you ? ' class="you"' : r.mc ? ' class="mc"' : '') + '><td>' + CAR.posStr(r) + '</td><td class="nm">' + lbName(r.you ? yourName() : r.name, r.rival) + '</td><td' + (r.rel < 0 ? ' class="u"' : '') + '>' + relStr(r.rel) + '</td><td>' + last + '</td></tr>';
    }
    return h + '</table>';
  }

  /* ---------- the tour screen: the road, one stop at a time, and a stop's page ---------- */
  const TR = { open: null, all: false };   // round 34: all = the Full schedule list (else the home screen, 23b)
  /* gate fix: the career's stages (Amateur, Korn Ferry Tour, PGA Tour) from career.js when it has them: Career.stageOf(i) gives
     { key, name, first, last, final } and Career.stageLock(i, career) null or a short reason. Before that lands (or with the older
     stageOf(stop) that returns a word) these give nothing and the screens read as they did */
  function stageInfo(i) { try { const s = typeof CAR.stageOf === 'function' && typeof i === 'number' ? CAR.stageOf(i) : null; return s && typeof s === 'object' && s.name ? s : null; } catch (e) { return null; } }
  function stageLockWhy(i) { try { const w = typeof CAR.stageLock === 'function' ? CAR.stageLock(i, save.career) : null; return typeof w === 'string' && w ? w : null; } catch (e) { return null; } }
  // a stage final you must win to go on (the last stage's final, the Masters, beats the game instead)
  function stageFinal(i) { const s = stageInfo(i); return !!s && (s.final === true || s.final === i) && s.last < CS.length - 1; }
  const FINAL_BADGE = 'Stage final: win to advance';
  function lockWhy(i) { const c = save.career; return stageLockWhy(i) || 'Beat the target at ' + CS[Math.min(c.open, CS.length - 1)].event + ' first'; }
  function lockToast(i) { Snd.play('tick'); showToast('LOCKED', lockWhy(i), 1800); }
  function stopState(i) { const c = save.career; return i > c.open || (stageLockWhy(i) && !(c.ev && c.ev.stop === i)) ? 'lock' : c.ev && c.ev.stop === i ? 'live' : i === c.open && !c.best[CS[i].id] ? 'next' : c.best[CS[i].id] ? 'done' : 'next'; }
  function renderTour() {
    $('tMoney').textContent = fmtN(save.coins);
    $('tourHome').hidden = true;
    if (TR.open != null) return renderStop(TR.open);
    if (!TR.all) return renderTourHome();   // round 34: the tour opens on its home screen (23b); this list is its Full schedule
    $('tSign').textContent = 'Full schedule'; $('tCase').hidden = true; $('tourEvent').hidden = true;
    const box = $('tourList'); box.hidden = false; box.innerHTML = '';
    const c = save.career, top = elx('div', 'tr-top');
    top.appendChild(elx('div', 'tr-prog', (c.beaten ? 'Green jacket won · ' : '') + 'Stop ' + (c.open + 1) + ' of ' + CS.length));
    const seg = elx('div', 'tr-seg');
    for (const [k, nm] of [['normal', 'Game fields'], ['real', 'Real scoring']]) {
      const b = elx('button', c.mode === k ? 'on' : '', nm);
      b.onclick = () => { if (c.ev) { showToast('FIELDS', 'Change it between events', 1400); return; } c.mode = k; persist(); Snd.play('tick'); renderTour(); };
      seg.appendChild(b);
    }
    top.appendChild(seg); box.appendChild(top);
    const road = elx('div', 'tr-road');
    let lastLevel = null;
    CS.forEach((St, i) => {
      const sg = stageInfo(i), lv = sg ? sg.name : St.level === 'local' ? 'Local events' : St.level === 'dev' ? 'Pro debut' : 'The tour';   // gate fix: the stage's name
      if (lv !== lastLevel) { road.appendChild(elx('div', 'rk-h', lv)); lastLevel = lv; }
      const st = stopState(i), best = c.best[St.id], wins = c.wins[St.id] || 0, C = E.COURSES[courseIdx(St.course)];
      const el = elx('button', 'tr-stop' + (st === 'lock' ? ' lock' : st === 'next' || st === 'live' ? ' next' : ''));
      el.appendChild(elx('span', 'no', String(i + 1)));
      el.appendChild(elx('div', 'pic', trophySVG(St.trophy, !wins)));
      const mid = elx('div', '');
      mid.appendChild(elx('div', 'nm', esc(St.event)));
      if (stageFinal(i)) mid.appendChild(elx('div', 'tr-final', FINAL_BADGE));
      mid.appendChild(elx('div', 'sb', esc(C.name + ' · ' + (St.rounds > 1 ? St.rounds + ' rounds' : (C.par === 27 ? '9 holes' : '18 holes')) + (St.level === 'major' || St.level === 'masters' ? ' · Major' : ''))));
      mid.appendChild(elx('div', 'sb' + (st === 'lock' ? ' why' : ''), st === 'lock' ? esc(lockWhy(i)) : st === 'live' ? 'In progress · round ' + (c.ev.r + 1) + (c.ev.phase === 'playoff' ? ' · playoff' : '') : best ? 'Best: ' + (best.pos ? ordinal(best.pos) + ' · ' : '') + relStr(best.rel) + (wins ? ' · won ×' + wins : '') : St.target != null ? 'Target ' + relStr(St.target * St.rounds) + ' · win ' + money(St.win) : 'Win it to beat the game'));
      el.appendChild(mid);
      el.appendChild(elx('div', 'rt', st === 'lock' ? '<span class="tag">Locked</span>' : st === 'live' ? '<span class="tag">Continue</span>' : st === 'next' ? '<span class="tag">Next up</span>' : '<span class="tag">' + (wins ? 'Won' : 'Played') + '</span>'));
      el.onclick = () => { if (st === 'lock') { lockToast(i); return; } TR.open = i; Snd.play('tick'); renderTour(); $('scrTour').scrollTop = 0; };
      road.appendChild(el);
    });
    box.appendChild(road);
  }
  function fieldPreview(i) {
    const St = CS[i];
    if (St.level === 'masters') return 'The real 2019 field: Tiger Woods, Dustin Johnson, Brooks Koepka, Xander Schauffele, Rickie Fowler, Rory McIlroy and 81 more, plus Scottie Scheffler.';
    const F = CAR.pickField(i, 'preview').slice().sort((a, b) => b.z - a.z).slice(0, 6).map((p) => p.name);
    return 'In the field: ' + F.join(', ') + (St.field - 1 > 6 ? ' and ' + (St.field - 7) + ' more.' : '.');
  }
  function renderStop(i) {
    const St = CS[i], c = save.career, C = E.COURSES[courseIdx(St.course)], st = stopState(i), best = c.best[St.id];
    $('tSign').textContent = St.event; $('tourList').hidden = true;
    const cs = $('tCase'); cs.hidden = false; cs.innerHTML = '<div class="tr-case">' + trophySVG(St.trophy, !(c.wins[St.id] || 0)) + '</div>';
    const box = $('tourEvent'); box.hidden = false; box.innerHTML = '';
    const p = elx('div', 'tr-panel');
    const sg = stageInfo(i);   // gate fix: the stage, its final, and why it's locked
    p.appendChild(elx('div', '', '<h3>' + esc(St.event) + '</h3>' + (stageFinal(i) ? '<p class="tr-final">' + FINAL_BADGE + '</p>' : '') + (st === 'lock' ? '<p class="sb why">' + esc(lockWhy(i)) + '</p>' : '') + '<p class="sb">' + esc(C.name + ' · ' + (sg ? sg.name : CAR.LEVEL[St.level]) + ' · ' + (St.rounds > 1 ? St.rounds + ' rounds, cut after 2' : C.par === 27 ? '9 holes' : '18 holes')) + '</p>'));
    const fin = stageFinal(i), tgt = St.target == null || fin ? 'Win it' : relStr(St.target * St.rounds) + ' or better';   // gate fix: a stage final opens the next stage only with a win
    p.appendChild(elx('div', 'tr-facts', '<div><b>' + money(St.win) + '</b>to the winner</div><div><b>' + tgt + '</b>' + (St.target == null ? 'to beat the game' : i < CS.length - 1 ? 'opens ' + esc(CS[i + 1].event) : '') + '</div>' +
      '<div><b>' + money(Math.round(St.win * (typeof CAR.SHARE === 'function' ? CAR.SHARE(2) : 0.5))) + '</b>for 2nd</div><div><b>' + (best ? (best.pos ? ordinal(best.pos) + ' · ' : '') + relStr(best.rel) : '–') + '</b>your best here</div>'));
    if (St.fact) p.appendChild(elx('div', 'tr-note', esc(St.fact)));
    p.appendChild(elx('div', 'tr-note', esc(fieldPreview(i))));
    if (St.prize && B.BALL[St.prize]) p.appendChild(elx('div', 'tr-note', St.prize === 'tl-prov1x' ? 'Win it for the green jacket and the green-jacket Pro V1x.' : 'Win it for the ' + esc(B.BALL[St.prize].name) + ' 4 ball.'));
    if (c.sponsor) { const T = CAR.TIERS[c.sponsor.tier]; p.appendChild(elx('div', 'tr-note', esc((T.home ? 'Pro shop deal: ' : CAR.BRAND_NAME[c.sponsor.brand] + ' deal: ') + CAR.dealLine(c.sponsor, money)))); }   // round 31: the deal in one line
    if (best) p.appendChild(elx('div', 'tr-note', 'Replays pay half the prize money unless you beat your best finish here.'));
    let nameIn = null;
    if (!c.name) {   // round 24: first and last name (the leaderboard shows both, the caddie's bib the last)
      const row = elx('div', 'tr-name'); nameIn = nameInputs(row); p.appendChild(row);
    }
    const go = elx('button', 'tr-btn', st === 'live' ? (c.ev.phase === 'playoff' ? 'Playoff' : 'Round ' + (c.ev.r + 1)) + ' · tee off' : 'Tee off');
    go.onclick = () => {
      if (nameIn && !nameSet(c, nameIn)) return;
      startStop(i);
    };
    p.appendChild(go);
    if (st === 'live') { const w = elx('button', 'tr-btn ghost', 'Withdraw'); w.onclick = () => { if (!confirm('Withdraw from ' + St.event + '? Your rounds there won’t count.')) return; c.ev = null; dropCareerRound(); persist(); Snd.play('tick'); renderStop(i); }; p.appendChild(w); }
    box.appendChild(p);
  }
  // review fix: a career round you quit part-way is picked up where you left it, never started over
  const careerSaved = (i) => { const r = save.round, ev = save.career.ev; return !!(r && r.def && r.def.kind === 'career' && ev && r.def.stop === i && ev.stop === i && r.def.seed === careerDef(i, ev.r, ev.phase === 'playoff' ? { playoff: true } : null).seed && !!r.def.playoff === (ev.phase === 'playoff') && (r.def.playoff || r.def.r === ev.r)); };
  function dropCareerRound() { if (save.round && save.round.def && save.round.def.kind === 'career') save.round = null; }
  function startStop(i) {
    const c = save.career; let ev = c.ev; G.introStop = null;
    if (ev && ev.stop !== i) { if (!confirm('Withdraw from ' + CS[ev.stop].event + '? Your rounds there won’t count.')) return; ev = c.ev = null; dropCareerRound(); persist(); }
    if (careerSaved(i)) { Snd.init(); Snd.play('tick'); startRound(save.round.def, save.round.scores); return; }
    if (!ev) { ev = c.ev = CAR.startEvent(i, Date.now().toString(36), c.mode); persist(); }
    if (ev.phase === 'playoff') { beginRound(careerDef(i, ev.r, { playoff: true, only: [ev.po.holes[ev.po.k % ev.po.holes.length]] })); return; }
    const def = careerDef(i, ev.r);
    G.introStop = ev.r === 0 && !ev.you.length ? { stop: i, seed: ev.seed } : null;   // the first-tee cutscene plays once hole 1 is built (introCut)
    beginRound(def);
  }
  $('tBack').addEventListener('click', () => { Snd.play('tick'); if (TR.open != null) { TR.open = null; renderTour(); $('scrTour').scrollTop = 0; return; } if (TR.all) { TR.all = false; renderTour(); $('scrTour').scrollTop = 0; return; } renderMenu(); showScreen('scrMenu'); });

  /* ---------- Quick Play: the courses opened on the tour; 18 holes or the front or back nine ---------- */
  function renderCourses() {
    $('qMoney').textContent = fmtN(save.coins);
    const box = $('courseList'); box.innerHTML = '';
    // round 29: the driving range moved out of Quick Play to its own button on the main menu (Taylor: "its own standalone tab from
    // the main menu, not in Quick Play")
    const intro = elx('p', 'tr-note', 'Play any course you’ve opened on the tour, with your own clubs. Quick Play pays no money.'); intro.style.color = 'var(--cr)'; box.appendChild(intro);
    const road = elx('div', 'tr-road');
    for (const key of CAR.quickCourses(save.career)) {
      const ci = courseIdx(key), C = E.COURSES[ci], card = elx('div', 'qp-card');
      card.appendChild(elx('div', '', '<div class="nm">' + esc(C.name) + '</div><div class="sb">' + (C.par === 27 ? '9 holes · par 27' : '18 holes · par ' + (C.par || 72)) + '</div>'));
      const row = elx('div', 'qp-row');
      const opts = C.par === 27 ? [['9 holes', null]] : [['18 holes', null], ['Front 9', 'front'], ['Back 9', 'back']];
      opts.forEach(([nm, nine], k) => { const b = elx('button', 'qp-go' + (k === 0 ? ' main' : ''), nm); b.onclick = () => { if (save.round && save.round.def && save.round.def.kind === 'career' && !confirm('You have a tour round in progress. Start this one instead? The tour round stays saved until you start another round.')) return; beginRound(quickDef(ci, nine)); }; row.appendChild(b); });
      card.appendChild(row); road.appendChild(card);
    }
    const lockedN = CS.filter((St, i) => i > save.career.open).map((St) => St.course).filter((k, j, a) => a.indexOf(k) === j && CAR.quickCourses(save.career).indexOf(k) < 0).length;
    if (lockedN) { const n = elx('p', 'tr-note', lockedN + ' more course' + (lockedN > 1 ? 's open' : ' opens') + ' as you move up the tour.'); n.style.color = 'var(--cr)'; road.appendChild(n); }
    box.appendChild(road);
  }
  $('qBack').addEventListener('click', () => { Snd.play('tick'); renderMenu(); showScreen('scrMenu'); });

  /* =================== career round: the driving range ===================
     Taylor: "Definitely want to include the driving range" (earlier: "a driving range to test gear"). Round 29: its own button on the main menu (mRange; was Quick Play's first card). A range
     session is def.kind 'range': one generated hole with cfg.range (engine.js: 400 yd long, a fairway 92 yd wide, straight, nearly
     flat, calm, no sand or water, the trees well off to the sides), with yardage flags, boards and target rings at 50 to 250 yd (or m,
     with the units setting). Any club in the bag, as many balls as you like; no score, no money, no crowd, no swing-speed growth.
     After each ball settles the toast gives its carry, total and how far left or right of your line it finished; then it is teed up
     again with the same club and aim. The session (RNG.log: every ball by club) lives only in memory. It never writes save.round
     (Continue still resumes the round that was in progress) and never touches the tour, the career or the money. */
  const RNG = { log: {}, n: 0, last: null, targets: [], tex: [], mats: [] };
  const RANGE_YDS = [50, 100, 150, 200, 250], RANGE_COLS = [0xb94529, 0xe3b93f, 0xf3ecd8, 0x2b4fb3, 0x1d1f1c];
  const isRange = () => !!(G.def && G.def.kind === 'range');
  function startRange() {
    if (G.loadingCourse) return;
    Snd.init(); Snd.play('tick');
    applyBag(save.eq);   // the bag as it is now (a round in progress keeps its own snapshot in save.round for Continue)
    const def = { kind: 'range', course: 0, seed: 'driving-range', tier: 1 };
    G.def = def; G.flyPending = false; G.scores = []; G.bonus = []; G.marks = null;
    G.round = { seedStr: def.seed, tier: 1, course: def.course, par: 5, holes: [{ seed: E.hashStr(def.seed), par: 5, tier: 1, course: def.course, index: 0, range: true }] };
    RNG.log = {}; RNG.n = 0; RNG.last = null;
    hideScreens();
    startHole(0);
    G.aim = 0; G.previewDirty = true;
    rangeBuild();
    showBanner('DRIVING RANGE', 'Any club in your bag · as many balls as you like', '', 2600);
    updateHUD(true);
  }
  // round 29 (Taylor: "the yardage signs are way too big ... the flags are too big and don't look real. It looks kind of chunky
  // and sloppy"): real range proportions. At each distance a target green (a mown disc with a fringe, 6 m across at 50 yd to 14 m
  // at 250, as real target greens grow with distance) with a range flagstick in the middle (2.3 m pin, 0.55 x 0.38 m flag, the
  // USGA 7 ft stick and a 20 x 14 in flag), and a yardage board just short of the green, under its own flag (the greens are staggered either side of the line, as on
  // real ranges, so no flag hides another; each green's centre is the full distance from the tee): 1.1 m wide at 50 yd to 1.5 m at
  // 250 (a stock range marker is 31 x 23 in, 0.8 x 0.6 m; the far ones a little larger), 0.3 m off the ground on two short posts,
  // turned to face the tee, a solid colour with a thin white edge and bold numerals (they read by contrast, not size). The flag
  // and the board share the distance's colour, as ranges colour-code them. On the tee: a hitting mat under the ball (1.5 m
  // square, a lighter hitting strip, a rubber edge), the next bays' mats either side and a bucket of balls. Nothing here touches
  // the ball, the swing or what the range measures (RNG.targets keeps its d, z and unit)
  const RANGE_GEO = { pinH: 2.3, pinR: 0.018, flagW: 0.55, flagH: 0.38, boardW: [1.1, 1.5], boardK: 0.74, boardUp: 0.3, greenR: (z) => 4.5 + z * 0.04, side: [3, -4, 5, -5, 4] };   // side: each green's offset from the line (m; + is left), staggered so no flag hides another
  function rangeBuild() {
    for (const t of RNG.tex) t.dispose(); for (const m of RNG.mats) m.dispose(); RNG.tex.length = 0; RNG.mats.length = 0; RNG.targets = [];
    const h = G.hole, grp = world.group; if (!h || !grp) return;
    const th = world.th || {}, toM = yd() ? 1 / E.M2YD : 1, unit = yd() ? 'YD' : 'M', R = RANGE_GEO;
    // the range hole's own pin (397 yd out, past every target) and its far-pin marker would stand over the 50 yd flag: hidden here
    // (world.flag is set again by the next hole's build)
    if (world.flag) { world.flag.visible = false; world.flag = null; }
    const mat = (o, kind) => { const m = kind === 'basic' ? new THREE.MeshBasicMaterial(o) : new THREE.MeshLambertMaterial(o); RNG.mats.push(m); return m; };
    const flat = { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6 };
    const postM = mat({ color: 0x4a3a2a }), pinM = mat({ color: 0xf4f1e6, emissive: 0x2a2a24 }), edgeM = mat({ color: 0xe9e4d4 });
    const greenM = mat(Object.assign({ vertexColors: true }, flat));
    const C = (hex) => new THREE.Color(hex);
    const cG = C(th.green || 0xaade6a), cG2 = C(th.green2 || 0xa0d661), cF = C(th.fringe || 0x8ec950);
    // a disc draped on the ground: rings of vertices, each ring one colour
    const disc = (cx, cz, rings, N, m, lift) => {
      const P = [], Cl = [], Nn = [], I = [];
      P.push(cx, h.height(cx, cz) + lift, cz); Nn.push(0, 1, 0); Cl.push(rings[0][1].r, rings[0][1].g, rings[0][1].b);
      for (const [r, c] of rings) for (let j = 0; j < N; j++) { const a = j / N * Math.PI * 2, x = cx + Math.sin(a) * r, z = cz + Math.cos(a) * r; P.push(x, h.height(x, z) + lift, z); Nn.push(0, 1, 0); Cl.push(c.r, c.g, c.b); }
      for (let j = 0; j < N; j++) I.push(0, 1 + j, 1 + (j + 1) % N);
      for (let k = 0; k < rings.length - 1; k++) for (let j = 0; j < N; j++) { const a = 1 + k * N + j, b = 1 + k * N + (j + 1) % N; I.push(a, a + N, b, b, a + N, b + N); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(Cl, 3)); g.setIndex(I);
      const ms = new THREE.Mesh(g, m); ms.renderOrder = 1; grp.add(ms); return ms;
    };
    // the flag's cloth: one plane with a soft fold baked in (calm air: it hangs a little, no wind to fly it)
    const cloth = () => {
      const g = new THREE.PlaneGeometry(R.flagW, R.flagH, 6, 1), p = g.attributes.position.array;
      for (let i = 0; i < p.length; i += 3) { const u = (p[i] + R.flagW / 2) / R.flagW; p[i] = u * R.flagW * 0.97; p[i + 1] += R.pinH - R.flagH / 2 - 0.03 - u * 0.03; p[i + 2] = Math.sin(u * Math.PI * 1.6) * 0.035 * u; }
      g.computeVertexNormals(); return g;
    };
    RANGE_YDS.forEach((d, k) => {
      const z = d * toM, col = RANGE_COLS[k], gR = R.greenR(z), gx = R.side[k], gz = Math.sqrt(z * z - gx * gx);   // the green's centre is d from the tee
      // the target green: the putting surface in two shades (a soft centre), a fringe band, a clean edge
      disc(gx, gz, [[gR * 0.45, cG], [gR - 0.9, cG2], [gR - 0.85, cF], [gR, cF]], 64, greenM, 0.03);
      // the flagstick and its flag, in the middle of the green
      const fl = new THREE.Group(); fl.position.set(gx, h.height(gx, gz), gz);
      fl.add(new THREE.Mesh(new THREE.CylinderGeometry(R.pinR, R.pinR, R.pinH + 0.05, 6).translate(0, (R.pinH + 0.05) / 2 - 0.05, 0), pinM));
      const fm = new THREE.Mesh(cloth(), mat({ color: col, side: THREE.DoubleSide, emissive: C(col).multiplyScalar(0.2) })); fm.rotation.y = -0.5; fl.add(fm);
      grp.add(fl);
      // the yardage board: canvas face (the number), a thin box for the board, two short posts
      const TW = 256, TH = Math.round(TW * R.boardK), c = document.createElement('canvas'); c.width = TW; c.height = TH; const g2 = c.getContext('2d');
      const light = col === 0xf3ecd8 || col === 0xe3b93f, ink = light ? PALETTE.green : 0xffffff;
      if (g2) {
        g2.fillStyle = css(col); g2.fillRect(0, 0, TW, TH);
        g2.strokeStyle = css(light ? PALETTE.green : 0xffffff); g2.lineWidth = 6; g2.strokeRect(11, 11, TW - 22, TH - 22);
        g2.fillStyle = css(ink); g2.textAlign = 'center'; g2.textBaseline = 'middle';
        g2.font = '900 ' + (String(d).length > 2 ? 112 : 128) + 'px Archivo, system-ui, sans-serif'; g2.fillText(String(d), TW / 2, TH / 2 - 6);
        g2.font = '800 22px Archivo, system-ui, sans-serif'; g2.fillText(unit, TW / 2, TH - 30);
      }
      const tex = new THREE.CanvasTexture(c); tex.anisotropy = maxAniso; RNG.tex.push(tex);
      const bw = R.boardW[0] + (R.boardW[1] - R.boardW[0]) * k / (RANGE_YDS.length - 1), bh = bw * R.boardK, bt = 0.04;
      const bx = gx, bz = gz - gR - 0.8, gy = h.height(bx, bz);   // just short of the green, under its own flag
      const brd = new THREE.Group(); brd.position.set(bx, gy, bz); brd.rotation.y = Math.atan2(bx, bz);
      const faceM = mat({ map: tex, color: 0xf2f2f2 }, 'basic'), sideM = mat({ color: col });
      const box = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bt), [edgeM, edgeM, edgeM, edgeM, sideM, faceM]); box.position.set(0, R.boardUp + bh / 2, 0.03); brd.add(box);
      const ph = R.boardUp + bh * 0.75;   // the posts: from the ground to three quarters up the board, just behind it
      for (const sx of [-0.32, 0.32]) brd.add(new THREE.Mesh(new THREE.BoxGeometry(0.07, ph, 0.07).translate(sx * bw, ph / 2 - 0.05, 0.03 + bt / 2 + 0.035), postM));
      grp.add(brd);
      RNG.targets.push({ d, z, x: gx, zc: gz, unit, pinH: R.pinH, flagW: R.flagW, flagH: R.flagH, boardW: bw, boardH: bh, greenR: gR });   // round 29: sizes in m, for the tests
    });
    // the tee line: a hitting mat under the ball (x -0.45..1.05 here, the stance on the golfer's side), the next bays' mats at 3.4 m,
    // a bucket of balls beside your mat. Flat, a few mm off the turf, so the ball sits on it as it sits on the grass
    const b0 = G.ball || { x: 0, z: 0.6 }, by0 = h.height(b0.x, b0.z);
    const rubM = mat(Object.assign({ color: 0x2c2f2a }, flat)), turfM = mat(Object.assign({ color: 0x3f7f3c }, flat)), stripM = mat(Object.assign({ color: 0x5f9c4c }, flat));
    const quad = (x0, x1, z0, z1, y, m) => { const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, y, (z0 + z1) / 2); const ms = new THREE.Mesh(g, m); ms.renderOrder = 1; grp.add(ms); };
    for (const bay of [-2, -1, 0, 1, 2]) {
      const ox = b0.x + bay * 3.4, x0 = ox - 0.45, z0 = b0.z - 0.75;
      quad(x0 - 0.03, x0 + 1.53, z0 - 0.03, z0 + 1.53, by0 + 0.004, rubM);
      quad(x0, x0 + 1.5, z0, z0 + 1.5, by0 + 0.006, turfM);
      quad(x0 + 0.05, x0 + 0.6, z0 + 0.05, z0 + 1.45, by0 + 0.008, stripM);
    }
    { const bk = new THREE.Group(); bk.position.set(b0.x + 1.3, by0, b0.z + 0.5);
      bk.add(new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.12, 0.24, 12, 1, true).translate(0, 0.12, 0), mat({ color: 0xb94529, side: THREE.DoubleSide })));
      bk.add(new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.01, 12).translate(0, 0.215, 0), mat({ color: 0xf4f4ee })));
      const ballM = mat({ color: 0xf8f8f2 });
      for (let i = 0; i < 7; i++) { const a = i * 2.4, r = i ? 0.075 : 0; bk.add(new THREE.Mesh(new THREE.SphereGeometry(0.0214, 8, 6).translate(Math.sin(a) * r, 0.235, Math.cos(a) * r), ballM)); }
      grp.add(bk); }
  }
  const rangeU = (m) => (yd() ? m * E.M2YD : m);
  function rangeSide(off) {   // + = right of the line
    const v = Math.round(Math.abs(rangeU(off)));
    return v === 0 ? 'right on your line' : v + (yd() ? ' yd ' : ' m ') + (off > 0 ? 'right' : 'left') + ' of your line';
  }
  function rangeShotEnded() {
    const b = G.ball, shot = G.shot, ax = Math.sin(shot.aim), az = Math.cos(shot.aim), early = b.state === 'ob' && b.obFx != null, dx = (early ? b.obFx : b.x) - shot.sx, dz = (early ? b.obFz : b.z) - shot.sz;   // round 29: an early out-of-bounds end counts where it would have stopped
    const total = Math.hypot(dx, dz), carry = shot.putt ? 0 : shot.landed ? shot.carry : total, off = dz * ax - dx * az;
    const c = E.CLUBS.find((k) => k.id === shot.club) || {}, rec = { c: carry, t: total, o: off, putt: !!shot.putt, item: c.item || null };
    (RNG.log[shot.club] || (RNG.log[shot.club] = [])).push(rec);
    RNG.n++; RNG.last = Object.assign({ club: shot.club }, rec);
    lieDecal(null);
    const q = shot.putt ? 'ROLLED ' + fmtD(total).toUpperCase() : (shot.label || '').split(' · ')[0];
    const det = (shot.putt ? '' : 'Carry ' + fmtD(carry) + ' · Total ' + fmtD(total) + ' · ') + rangeSide(off);
    showToast(q, det.charAt(0).toUpperCase() + det.slice(1), 2600);
    G.mode = 'settle'; G.timer = 2.2;   // a tap brings the next ball sooner
    updateHUD(true);
  }
  // per club: its last few carries and the average (putter: the roll)
  function rangeStats(id) {
    const L = RNG.log[id] || [], v = L.map((r) => (r.putt ? r.t : r.c));
    return { n: L.length, last: v.slice(-5).map((x) => Math.round(rangeU(x))), avg: L.length ? rangeU(v.reduce((a, x) => a + x, 0) / L.length) : null,
      tot: L.length ? rangeU(L.reduce((a, r) => a + r.t, 0) / L.length) : null, off: L.length ? rangeU(L.reduce((a, r) => a + Math.abs(r.o), 0) / L.length) : null, putt: !!(L[0] && L[0].putt) };
  }
  function rangeHUD() {
    const on = isRange(); hudSet('holeCard', 'hidden', on);
    if (!on || !G.hole) return;
    const c = E.CLUBS[G.club], st = rangeStats(c.id), u = yd() ? ' yd' : ' m', sn = CLUB_SHORT[c.id] || c.id;
    hudSet('rangeCard', 'html', '<span class="rh"><span class="cap">RANGE</span><b class="brandtxt">' + esc(sn) + '</b></span><span class="rb">' +
      (st.n ? '<span class="l1">' + (c.putter ? 'Avg roll' : 'Avg carry') + ' <b class="brandtxt num">' + Math.round(st.avg) + '</b>' + u + '</span><span class="l2 num">Last ' + st.last.slice(-3).join(' · ') + '</span>'
        : '<span class="l1">No balls yet</span><span class="l2">' + (c.putter ? 'Roll a few' : 'Full carry ' + fmtD(effCarry(c))) + '</span>') +
      '<span class="l3">' + RNG.n + ' ball' + (RNG.n === 1 ? '' : 's') + ' · All clubs ›</span></span>');
  }
  // the session: every club you've hit, in bag order, with its last five carries and the averages; Keep hitting or Done
  function rangeSheet(open) {
    if (!open) { $('scrRange').hidden = true; if (isRange() && G.round) { G.paused = false; showHUD(true); updateHUD(true); last = performance.now(); } return; }
    if (!isRange() || G.mode !== 'aim' || G.look || G.map) return;
    G.paused = true; G.swing = null; G.press = null; G.aimDrag = null;
    const u = yd() ? 'yd' : 'm', ids = E.CLUBS.map((k) => k.id).filter((id) => RNG.log[id] && RNG.log[id].length);
    let h = '';
    if (!ids.length) h = '<p class="lede">Hit a few balls and each club’s carries show up here, so you can see how far your clubs really go.</p>';
    else {
      h = '<table class="rg"><tr><th>CLUB</th><th>LAST</th><th>AVG</th></tr>';
      for (const id of ids) {
        const st = rangeStats(id), L = RNG.log[id], hd = L[L.length - 1].item && B.HEAD[L[L.length - 1].item];
        h += '<tr><td><b class="brandtxt">' + esc(CLUB_SHORT[id] || id) + '</b>' + (hd && hd.maker !== 'house' ? '<small>' + esc(hd.name) + '</small>' : '') + '</td><td class="num">' + st.last.join(' · ') +
          '<small>' + st.n + ' ball' + (st.n === 1 ? '' : 's') + ' · ' + Math.round(st.off) + ' ' + u + ' off line on average</small></td><td class="num"><b class="brandtxt">' + Math.round(st.avg) + '</b>' +
          '<small>' + (st.putt ? 'roll' : 'carry · total ' + Math.round(st.tot)) + '</small></td></tr>';
      }
      h += '</table>';
    }
    $('rgSub').textContent = RNG.n ? RNG.n + ' ball' + (RNG.n === 1 ? '' : 's') + ' · distances in ' + (yd() ? 'yards' : 'meters') + ' · calm and flat' : 'Calm and flat · no score';
    $('rgBody').innerHTML = h;
    showHUD(false); showScreen('scrRange');
  }
  function rangeDone() {
    for (const t of RNG.tex) t.dispose(); for (const m of RNG.mats) m.dispose(); RNG.tex.length = 0; RNG.mats.length = 0;
    Snd.play('tick'); G.round = null; goMenu();   // round 29: back to the main menu, where the range now starts
  }
  function rangePause() {
    const on = isRange(); $('pCard').hidden = on;
    if (on) { $('pauseSub').textContent = 'Driving Range · ' + RNG.n + ' ball' + (RNG.n === 1 ? '' : 's'); $('pQuit').textContent = 'Leave the range'; }
  }
  $('rangeCard').addEventListener('click', () => { if (G.mode === 'aim' && !G.look) { Snd.play('tick'); rangeSheet(true); } });
  $('rgKeep').addEventListener('click', () => { Snd.play('tick'); rangeSheet(false); });
  $('rgDone').addEventListener('click', rangeDone);

  /* ---------- the trophy room: a shelf for every stop, filled as you win; the green jacket up top ---------- */
  const DINNER = [
    { k: 'tn', name: 'Tennessee hot chicken', text: 'Nashville hot chicken, pimento mac and cheese, collards, and banana pudding.' },
    { k: 'steak', name: 'Steakhouse', text: 'Shrimp cocktail, ribeye with creamed spinach and twice-baked potatoes, and chocolate cake.' },
    { k: 'bbq', name: 'Backyard barbecue', text: 'Pulled pork and brisket, cornbread, slaw, baked beans, and peach cobbler.' },
  ];
  function renderTrophies() {
    $('yMoney').textContent = fmtN(save.coins);
    const c = save.career, box = $('trophyRoom'); box.innerHTML = '';
    if (c.jacket) {
      const j = elx('div', 'ty-jacket'), d = DINNER.find((x) => x.k === c.dinner);
      j.innerHTML = trophySVG('green-jacket') + '<div><h3>Masters champion</h3>' + esc(yourName()) + ' won the 2019 Masters and beat G$tick Golf.' + (d ? '<br><b>Champions Dinner:</b> ' + esc(d.text) : '') + '</div>';
      box.appendChild(j);
    }
    const wall = elx('div', 'ty-wall');
    CS.forEach((St) => {
      const n = c.wins[St.id] || 0, t = elx('button', 'tr-tile');
      t.innerHTML = trophySVG(St.trophy, !n) + '<div class="nm">' + esc(St.event) + '</div><div class="x">' + (n > 1 ? '×' + n : n ? 'Won' : '') + '</div>';
      t.onclick = () => { Snd.play('tick'); const b = c.best[St.id]; showToast(St.event.toUpperCase(), n ? 'Won ' + (n > 1 ? n + ' times' : 'once') : b ? 'Best: ' + (b.pos ? ordinal(b.pos) : '') + ' ' + relStr(b.rel) : 'Not won yet', 1600); };
      wall.appendChild(t);
    });
    box.appendChild(wall);
    box.appendChild(elx('p', 'rk-fine', 'Trophies are drawn to look like the real ones, without their engravings or marks. The events and their organisers aren’t connected with the game.'));
  }
  $('yBack').addEventListener('click', () => { Snd.play('tick'); renderMenu(); showScreen('scrMenu'); });
  function openTrophies() { Snd.init(); Snd.play('tick'); renderTrophies(); showScreen('scrTrophy'); }

  /* ---------- sponsor letters ---------- */
  function showLetter(back) {
    const c = save.career, o = c.letter; if (!o) return;
    const T = CAR.TIERS[o.tier], brand = CAR.BRAND_NAME[o.brand], who = T.home ? 'The pro shop at ' + E.COURSES[courseIdx(CS[o.stop].course)].name : brand + ' Golf, tour department';
    const el = $('letterBody');
    el.innerHTML = '<div class="from">' + esc(who) + '</div>' +
      '<p>Dear ' + esc(c.name || 'golfer') + ',</p>' +   // round 34: the name you entered at the start of the tour

      '<p>' + (T.home ? 'We watched you finish at ' + esc(theEvent(CS[o.stop].event)) + ' and we’d love to have you as one of ours. Wear the club’s colours and the shop will look after you.'
        : 'Your play at ' + esc(theEvent(CS[o.stop].event)) + ' caught our eye. We’d like to offer you a ' + esc(T.name.toLowerCase()) + ' deal with ' + esc(brand) + '.') + '</p>' +
      '<p class="deal"><b>' + esc(CAR.dealLine(o, money, 'our')) + '</b> ' + esc(money(T.sign)) + ' for signing.</p>' +   // round 31: the whole deal in one sentence
      (c.sponsor && c.sponsor.brand !== o.brand && !CAR.TIERS[c.sponsor.tier].home ? '<p>Signing with us ends your deal with ' + esc(CAR.BRAND_NAME[c.sponsor.brand]) + '.</p>' : '') +
      // round 34 (Taylor): signed by the brand's own (made-up) rep, his title under the name
      '<p class="sig">' + (T.home ? 'See you on the range,' : 'Welcome to the team,') + '<br><span class="rep">' + esc(T.home ? 'The head pro' : (CAR.REPS && CAR.REPS[o.brand]) || 'The ' + brand + ' tour rep') + '</span>' + (T.home ? '' : '<br><span class="rt">' + esc(brand) + ' Tour Representative</span>') + '</p>' +
      (c.name ? '' : '<div class="tr-name let-name" id="letName"></div>') +   // round 34: no name on the save yet: asked once here
      '<div class="ctarow"><button class="cta gold" id="letYes">Accept</button><button class="cta ghost" id="letNo">Not now</button></div>';
    const nameIn = c.name ? null : nameInputs($('letName'));
    $('letYes').onclick = () => { if (nameIn && !nameSet(c, nameIn)) return; const s = CAR.accept(c, o); save.coins += s; syncDiscount(); persist(); Snd.init(); Snd.play('fanfare'); showToast('SIGNED', (T.home ? 'Pro shop' : brand) + ' · +' + money(s), 1800); back(); };
    $('letNo').onclick = () => { CAR.decline(c, o); persist(); Snd.play('tick'); back(); };
    showScreen('scrLetter');
  }

  /* ---------- the green jacket: winning the 2019 Masters beats the game ---------- */
  function showJacket() {
    const c = save.career, el = $('jacketBody');
    el.innerHTML = '<div class="jk-pics">' + trophySVG('green-jacket') + trophySVG('masters') + '</div>' +
      '<h2>' + esc(yourName()) + ', Masters champion</h2><p>You beat Tiger and the 2019 field at Augusta. You’ve beaten G$tick Golf. The jacket hangs in the clubhouse now, and every course stays open to play for money.</p>' +
      '<p><b>Pick your Champions Dinner menu.</b></p><div class="menu" id="jkMenu"></div><button class="cta gold" id="jkDone">To the clubhouse</button>';
    const m = $('jkMenu');
    for (const d of DINNER) { const b = elx('button', c.dinner === d.k ? 'on' : '', '<b>' + esc(d.name) + '</b>' + esc(d.text)); b.onclick = () => { c.dinner = d.k; persist(); Snd.play('tick'); showJacket(); }; m.appendChild(b); }
    $('jkDone').onclick = () => { Snd.play('tick'); goMenu(); };
    showScreen('scrJacket');
  }

  // cutscenes (intro on the first tee, walk-off after a final round, the jacket): drawn by the cutscene code when it's there
  function cutscene(kind, info, done) { if (window.__cutscene) window.__cutscene(kind, info, done); else done(); }

  /* ---------- a tour round ends: the leaderboard, the next round, the cut, a playoff, the money ---------- */
  function careerRoundDone() {
    hideTransients();   // gate fix R2-7: no hole's callout carries into the walk-off
    const def = G.def, c = save.career, ev = c.ev, St = CS[def.stop], R = G.round;
    const total = G.scores.reduce((a, b) => a + b, 0), rel = total - R.par;
    const earn = (G.bonus || []).reduce((acc, l) => { const k = acc.find((x) => x[0] === l[0]); if (k) { k[1] += l[1]; k[2] = (k[2] || 1) + 1; } else acc.push(l.slice()); return acc; }, []);
    G.bonus = [];
    let verdict = '', ok = true, next = null, final = false, rows = null, live = false, title = St.event, after = null, walk = null, cheer = false, nextNote = '';   // gate fix R2-7: nextNote, the plain line under the money after an event with no prize
    $('resLetter').hidden = true; $('resRival').hidden = true; let rivalSaid = null;   // round 27
    if (!ev || ev.stop !== def.stop || (def.playoff ? ev.phase !== 'playoff' || !ev.po : ev.phase === 'playoff' || ev.r !== def.r)) { verdict = 'Round complete.'; }
    else if (def.playoff) {
      const r = CAR.playoffHole(ev, G.scores[0]), others = Object.keys(r.scores).map((n) => n + ' ' + r.scores[n]).join(', ');
      title = St.event + ' · playoff';
      if (!r.done) { verdict = 'Still tied: ' + others + '. On to hole ' + r.hole + '.'; next = { label: 'Playoff · hole ' + r.hole, go: () => startStop(def.stop) }; }
      else { final = true; verdict = r.won ? 'You won the playoff! (' + others + ')' : 'Lost the playoff: ' + others + '.'; }
    } else {
      const out = CAR.endRound(ev, G.scores);
      rows = CAR.board(ev, ev.you[def.r], def.r, ev.you[def.r].length);
      if (St.rounds > 1) title = St.event + ' · round ' + (def.r + 1) + ' of ' + St.rounds;
      const me = rows.find((r) => r.you);
      if (out.next === 'round') { verdict = 'You’re ' + (me.pos === 'CUT' || me.tie ? CAR.posStr(me) : ordinal(me.pos)) + ' at ' + relStr(me.rel) + ' after ' + (def.r + 1) + ' round' + (def.r ? 's' : '') + '.' + (def.r === 0 && St.rounds === 4 ? ' The cut comes after round 2.' : ''); next = { label: 'Round ' + (ev.r + 1), go: () => startStop(def.stop) }; }
      else if (out.next === 'cut') { verdict = 'Missed the cut: it fell at ' + relStr(out.line - 2 * CAR.sum(St.level === 'masters' ? CAR.data.masters19.par : ev.pars)) + '.'; final = true; ok = false; }
      else if (out.next === 'playoff') { verdict = 'Tied for the lead with ' + out.with.join(', ') + '. Sudden-death playoff!'; next = { label: 'Playoff · hole ' + (ev.po.holes[0] + 1), go: () => startStop(def.stop) }; }
      else final = true;
    }
    if (final && ev) {
      const res = CAR.result(ev), stop = ev.stop, seed = ev.seed;
      const rec = CAR.record(c, ev, res);
      if (rec.pay) { save.coins += rec.pay; earn.push(['Prize money · ' + (res.won ? 'win' : ordinal(res.pos) + (res.tie > 1 ? ' (tied)' : '')) + (rec.half ? ' · replay, half' : ''), rec.pay]); }
      const sp = CAR.sponsorPay(c, res, !!(c.sponsor && B.carries(save.eq, c.sponsor.brand, CAR.dealItem(c.sponsor))));   // round 31: the deal's one item
      if (sp.pay) save.coins += sp.pay;
      for (const l of sp.lines) earn.push(l);
      if (res.won && St.prize && B.BALL[St.prize]) { const got = B.giveBall(save.eq, St.prize), nm = St.prize === 'tl-prov1x' ? 'green-jacket Pro V1x' : B.BALL[St.prize].name + ' 4 ball'; if (got || St.prize === 'tl-prov1x') earn.push(['Prize: the ' + nm + (got ? ' (in your bag)' : ' (already in your bag)'), 0]); }   // round 27
      rows = res.board;
      verdict = (res.won ? 'You won ' + theEvent(St.event) + '!' : !res.pos ? verdict || 'Missed the cut.' : 'You finished ' + ordinal(res.pos) + (res.tie > 1 ? ' (tied)' : '') + ' at ' + relStr(res.rel) + '.');
      if (St.target != null && res.pos) verdict += res.passed ? (rec.opened != null ? ' You beat the target: ' + CS[rec.opened].event + ' is open.' : '') : ' The target was ' + relStr(res.target) + '.';
      ok = res.final && res.advance != null ? res.advance : (res.passed || res.won);   // gate fix: at a stage final only a win goes on
      if (rec.opened != null) next = { label: 'Next: ' + CS[rec.opened].event, go: () => { TR.all = false; TR.open = rec.opened; renderTour(); showScreen('scrTour'); } };
      // gate fix R2-7: no prize says so plainly (shot bonuses are still yours), then what's next by the unlock rule: the next stop if
      // it's already open (you can go on), else play it again and beat the target, or win the stage final
      if (!rec.pay && !res.won) earn.unshift([res.pos ? 'No prize money this time' : 'No prize money · missed the cut', 0]);
      if (!res.won && stop + 1 < CS.length) {
        const nx = stop + 1, lock = typeof CAR.stageLock === 'function' ? CAR.stageLock(nx, c) : null, go = rec.opened != null || (CAR.isOpen(c, nx) && !lock);
        const bon = !rec.pay && earn.some((e) => e[1] > 0) ? 'You keep your shot bonuses. ' : '';
        nextNote = bon + (go ? 'Play it again, or go on to ' + CS[nx].event + '.' : 'Play it again to open ' + CS[nx].event +
          (lock ? ': ' + lock.replace(/^./, (x) => x.toLowerCase()) : St.target != null ? ': shoot ' + relStr(St.target) + (St.rounds > 1 ? ' a round or better and make the cut' : ' or better') : '') + '.');
        if (go && rec.opened == null) next = { label: 'Next: ' + CS[nx].event, go: () => { TR.all = false; TR.open = nx; renderTour(); showScreen('scrTour'); } };
      }
      const o = CAR.offer(c, stop, res, makerCounts(), seed + ':' + stop);
      if (o) { c.letter = o; $('resLetter').hidden = false; }
      if (rec.jacket) after = 'jacket';
      else if (res.won && St.level === 'masters') next = { label: 'The green jacket', go: showJacket };
      cheer = !!res.won;
      if (rec.rival && window.Pros) rivalSaid = { line: Pros.rivalLine(rec.rival, St.id, seed), r: rec.rival };   // round 27
      walk = { stop, seed, won: !!res.won, res: { won: !!res.won, pos: res.pos, passed: res.passed }, rv: rec.rival, line: res.won ? 'Won at ' + relStr(res.rel) : res.pos ? ordinal(res.pos) + (res.tie > 1 ? ' (tied)' : '') + ' at ' + relStr(res.rel) : 'Missed the cut' };
    }
    if (after === 'jacket') next = { label: 'The green jacket', go: () => cutscene('jacket', { stop: def.stop }, showJacket) };
    const gain = B.growSS(save.eq, R.holes.length, 0);
    applyBag(save.eq);
    persist();
    $('resEvent').textContent = title;
    $('resRel').textContent = relStr(rel);
    $('resK').innerHTML = 'Today <b>' + total + '</b><br>Par <b>' + R.par + '</b>';
    const vEl = $('resVerdict'); vEl.textContent = verdict; vEl.className = 'verdict ' + (ok ? 'ok' : 'no');
    $('resStars').hidden = true;
    resCard();   // gate fix 11 (25): the card folds away when you've just seen it
    const rb = $('resBoard');
    if (rivalSaid && rivalSaid.line) {   // round 27: your rival noticed
      const rr = rivalSaid.r, rname = rr.name || (window.Pros ? Pros.RIVAL_NAME : 'Your rival'), first = rname.split(' ')[0];   // round 31: rivals change by stage
      $('resRival').innerHTML = '<div class="rv-h"><span class="rv-tag">' + (rr.took ? 'NEW RIVAL' : 'RIVAL') + '</span> <b>' + esc(rname) + '</b></div><div class="rv-l">\u201C' + esc(rivalSaid.line) + '\u201D</div><div class="rv-s">Head to head: you ' + rr.wins + ', ' + esc(first) + ' ' + rr.losses + '</div>';
      $('resRival').hidden = false;
    }
    if (rows) { rb.innerHTML = boardHTML(rows, 10, live, St.level === 'masters' ? 'Leaders' : 'Leaderboard', St.level === 'masters'); rb.hidden = false; } else rb.hidden = true;
    $('resEarn').innerHTML = earnRows(earn, gain > 0 && B.driverYd ? '<div><span>Your swing grew</span><b>driver ' + Math.round(B.driverYd(save.eq.ss)) + ' yd</b></div>' : '') + (nextNote ? '<p class="res-next">' + esc(nextNote) + '</p>' : '');   // gate fix 11 (25): the money, then the wallet now
    G.resNext = next ? next.go : null;
    $('resNext').hidden = !next;
    if (next) {   // round 24: a long event name ("Next: Tennessee Junior PGA Championship") takes the whole row and wraps, never runs off
      const b = $('resNext'), m = /^Next: (.+)$/.exec(next.label);
      b.innerHTML = m ? 'Next event<small>' + esc(m[1]) + '</small>' : esc(next.label); b.classList.toggle('two', !!m);
    }
    $('resAgain').hidden = !final || !ev; $('resAgain').textContent = 'Play it again';
    G.resAgainStop = def.stop;
    showHUD(false);
    G.mode = 'card';
    // the results screen, after the walk-off cutscene when the event is over (it calls this at once at a stop with no pro)
    const show = () => {
      showHUD(false); showScreen('scrResults'); G.mode = 'card';
      if (cheer) Snd.play('fanfare');
      if (!final || !ok) Snd.play(ok ? 'chime' : 'sad');
    };
    if (walk) cutscene('walkoff', walk, show); else show();
  }
  $('resLetter').addEventListener('click', () => { Snd.play('tick'); showLetter(() => { $('resLetter').hidden = true; showScreen('scrResults'); }); });
  $('mLetter').addEventListener('click', () => { Snd.init(); Snd.play('tick'); showLetter(() => { renderMenu(); showScreen('scrMenu'); }); });
  $('mTrophies').addEventListener('click', openTrophies);
  $('mTrophy').addEventListener('click', openTrophies);

