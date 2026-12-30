  /* =================== round 34: the tour's home screen ===================
     Taylor (Dec 29): "Should the tour have more of like its own menu as well with more detail" ... "let's max it out". The Tour
     opens on one calm screen that makes it a career, top to bottom:
       1. Next up: the event, the course, the purse, the score that opens the next stop, your group (your rival in it) and Tee off
       2. The road to the Stick Piece: all 16 stops as one winding path, wins and finishes marked; tap a stop for its page
       3. Your standing: the money list (the juniors' rankings before your first pro event), prize money, wins, your rivals
       4. The trophy case: your trophies on a shelf, the pink ball and the green jacket; tap for the Trophy Room
       5. Your sponsor: the deal, an offer waiting, what earns the next one, and My Bag and the Pro Shop one tap away
     The old list of every stop is still there as "Full schedule". The money list and the season numbers are in career.js. */
  const TH = { back: null };   // where the Trophy Room, the bag, the shop and the letter go back to when opened from here
  // a small head-and-shoulders badge in a golfer's own colours (pros.js LOOKS; you in your cutscene colours)
  const hexc = (n) => '#' + (n >>> 0).toString(16).padStart(6, '0');
  function faceSVG(look) {
    const C = (look && look.col) || CUT_YOU.col, hat = look ? look.hat : CUT_YOU.hat;   // round 37: your own hat (or none)
    let h = '<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="19" fill="#E4DAC0"/>' +
      '<path d="M5 40 C6 29 12 26 20 26 C28 26 34 29 35 40 Z" fill="' + hexc(C.shirt) + '" stroke="#13221a" stroke-width="2"/>' +
      '<circle cx="20" cy="17" r="7.6" fill="' + hexc(C.skin) + '" stroke="#13221a" stroke-width="2"/>';
    if (hat === 'cap' || hat === 'flat') h += '<path d="M12 15.5 C12 8.5 28 8.5 28 15.5 Z" fill="' + hexc(C.hat != null ? C.hat : 0x13221a) + '" stroke="#13221a" stroke-width="2" stroke-linejoin="round"/><path d="M' + (hat === 'flat' ? '11 15.5 H31' : '12 15.5 Q24 14.2 31 16.6') + '" stroke="#13221a" stroke-width="2.6" stroke-linecap="round" fill="none"/>';
    else if (hat === 'visor') h += '<path d="M12 13.5 H28" stroke="' + hexc(C.hat != null ? C.hat : 0xffffff) + '" stroke-width="3.4"/><path d="M12 15 Q24 13.5 31 16.4" stroke="#13221a" stroke-width="2.4" fill="none" stroke-linecap="round"/><path d="M12.6 12 C14 9.2 26 9.2 27.4 12" fill="' + hexc(C.hair != null ? C.hair : 0x3a2b22) + '"/>';
    else h += '<path d="M12.4 15 C12 8.6 28 8.6 27.6 15 C25 12.4 15 12.4 12.4 15 Z" fill="' + hexc(C.hair != null ? C.hair : 0x3a2b22) + '" stroke="#13221a" stroke-width="1.6"/>';
    return h + '</svg>';
  }
  // a pro's own look (pros.js), else a steady made-up one from the name, so two juniors never look like you or each other
  const SHIRTS = [0x2E7D4F, 0xB94529, 0x6A4C93, 0x1F6FB2, 0xD98E04, 0x24395E, 0xC2185B, 0x00897B], CAPS = [0x13221a, 0xF4F1EA, 0x8E2C2C, 0x24395E, null];
  const proByName = (name) => {
    if (window.Pros) for (const k in Pros.LOOKS) if (Pros.LOOKS[k].full === name) return Pros.LOOKS[k];
    const h = CAR.hashStr('look:' + name), cap = CAPS[(h >>> 8) % CAPS.length];
    return { hat: cap == null ? null : 'cap', col: { skin: [0xF4D2B3, 0xE0AC80, 0xA0663F, 0xF1C9A5][(h >>> 4) % 4], shirt: SHIRTS[h % SHIRTS.length], hat: cap, hair: [0x3a2b22, 0x8E6A3A, 0x141414, 0xC9A060][(h >>> 12) % 4] } };
  };
  /* round 31 / 34: rivals change through the career (Taylor, Dec 29: "I want to have different rivals as well. Don't want to stay
     stuck on one rival the whole time"). Who you're up against at a stop comes from career.js (Career.rivalsAt, round 31); a save
     keeps a record per rival (c.rivals[name]: met, wins, losses, last), and round 27's single c.rival counts for Rickie Fowler.
     Without rivalsAt (before round 31) the pro tour has Rickie and the local stops have none. */
  function rivalRec(c, n) { return Object.assign({ name: n, met: 0, wins: 0, losses: 0 }, (c.rivals && c.rivals[n]) || (n === CAR.RIVAL && c.rival) || {}, { name: n }); }
  const rivalsAt = (i, c) => (typeof CAR.rivalsAt === 'function' ? [].concat(CAR.rivalsAt(i, c) || []) : CS[i].level === 'local' ? [] : [CAR.RIVAL]).filter(Boolean);
  function rivalsView(c, i) {
    const now = rivalsAt(i, c), names = Object.keys(c.rivals || {});
    if (c.rival && c.rival.met && CAR.RIVAL && names.indexOf(CAR.RIVAL) < 0) names.push(CAR.RIVAL);
    const past = names.filter((n) => now.indexOf(n) < 0).map((n) => rivalRec(c, n)).filter((r) => r.met);
    let next = null;
    if (!now.length) for (let j = i + 1; j < CS.length && !next; j++) { const r = rivalsAt(j, c); if (r.length) next = { names: r, stop: j }; }
    return { now: now.map((n) => rivalRec(c, n)), past, next };
  }
  const initName = (n) => { const p = String(n).trim().split(/\s+/); return p.length > 1 ? p[0][0] + '. ' + p.slice(1).join(' ') : n; };
  // your group for a stop: you, the pro you meet in its first-tee scene, and your rival when he's in the field (locals: the two
  // strongest juniors). A made-up tee time that stays the same for the stop
  function pairingFor(i) {
    const St = CS[i], out = [], seen = {};
    const add = (name, look, rival) => { if (!name || seen[name]) return; seen[name] = 1; out.push({ name, look, rival: !!rival }); };
    for (const n of rivalsAt(i, save.career)) add(n, proByName(n), true);   // your rival(s) at this stop first
    if (St.level === 'local') {
      const L = CAR.pickField(i, 'group').filter((p) => !p.fill).concat(CAR.pickField(i, 'group').filter((p) => p.fill)).slice(0, 3);
      L.forEach((p) => add(p.name, proByName(p.name), false));
    } else {
      const k = window.Pros ? Pros.cast(St.id, 'group', 'intro') : null, L = k && Pros.LOOKS[k];
      if (L) add(L.full, L, false);
      if (out.length < 2) { const F = CAR.pickField(i, 'preview').slice().sort((a, b) => b.z - a.z); for (const p of F) { if (out.length >= 2) break; add(p.name, proByName(p.name), false); } }
    }
    const h = CAR.hashStr('tee:' + St.id), mins = 7 * 60 + 20 + (h % 34) * 11, hh = Math.floor(mins / 60), mm = mins % 60;
    return { group: out.slice(0, 2), tee: ((hh + 11) % 12 + 1) + ':' + String(mm).padStart(2, '0') + (hh < 12 ? ' AM' : ' PM') };
  }
  // where you stand in an event that's under way (after your last finished round), or null
  function liveStanding(ev) {
    try {
      if (!ev || !ev.you || !ev.you.length) return null;
      const k = ev.you.length - 1, B = CAR.board(ev, ev.you[k], k, ev.you[k].length), me = B.find((r) => r.you);
      return me ? { pos: me.mc ? null : CAR.posStr(me), rel: me.rel, mc: !!me.mc } : null;
    } catch (e) { return null; }
  }
  const finishTxt = (b) => (!b ? '' : b.pos ? ordinal(b.pos) : 'MC');
  const nextStop = () => { const c = save.career; return c.ev ? c.ev.stop : Math.min(c.open, CS.length - 1); };

  function renderTourHome() {
    const c = save.career, box = $('tourHome'); box.hidden = false; box.innerHTML = '';
    $('tSign').textContent = 'The Tour'; $('tCase').hidden = true; $('tourEvent').hidden = true; $('tourList').hidden = true;
    box.appendChild(heroCard(nextStop()));
    box.appendChild(elx('div', 'rk-h', 'Road to the Stick Piece'));
    box.appendChild(roadCard());
    box.appendChild(elx('div', 'rk-h', 'Your standing'));
    box.appendChild(standingCard());
    box.appendChild(elx('div', 'rk-h', 'Trophy case'));
    box.appendChild(caseCard());
    box.appendChild(elx('div', 'rk-h', 'Sponsor and gear'));
    box.appendChild(sponsorCard());
    box.appendChild(footer());
    fitLbNames(box);   // gate fix R1-11: the money list's long names, when the screen is already up
  }

  /* ---------- 1. next up ---------- */
  function heroCard(i) {
    const c = save.career, St = CS[i], C = E.COURSES[courseIdx(St.course)], live = c.ev && c.ev.stop === i ? c.ev : null, best = c.best[St.id];
    const major = St.level === 'major' || St.level === 'masters', el = elx('div', 'th-hero' + (St.level === 'masters' ? ' masters' : ''));
    const lbl = c.beaten && !live ? 'Champion · every stop pays' : (live ? 'In progress' : 'Next up') + ' · stop ' + (i + 1) + ' of ' + CS.length;
    const sg = stageInfo(i);   // gate fix: the stage's name on the strip, and its final marked
    el.appendChild(elx('div', 'th-strip', '<span>' + esc(lbl) + '</span>' + (major ? '<b class="th-major">Major</b>' : sg ? '<b class="th-lvl">' + esc(sg.name) + '</b>' : St.level === 'local' ? '<b class="th-lvl">Local</b>' : St.level === 'dev' ? '<b class="th-lvl">Pro debut</b>' : '<b class="th-lvl">Tour</b>')));
    if (stageFinal(i)) el.appendChild(elx('div', 'tr-final th-fin', FINAL_BADGE));
    const top = elx('div', 'th-top');
    const fmt = St.rounds > 1 ? St.rounds + ' rounds · cut after 36' : C.par === 27 ? '9 holes · par 27' : '18 holes · par ' + (C.par || 72);
    top.appendChild(elx('div', 'th-tt', '<div class="th-ev">' + esc(St.event) + '</div><div class="th-cs">' + esc(C.name) + '</div><div class="th-fm">' + esc(fmt) + '</div>'));
    const tb = elx('button', 'th-troph', trophySVG(St.trophy, false));   // the trophy you're playing for, in colour
    tb.setAttribute('aria-label', 'About ' + St.event);
    tb.onclick = () => { Snd.play('tick'); TR.open = i; renderTour(); $('scrTour').scrollTop = 0; };
    top.appendChild(tb); el.appendChild(top);
    // the three numbers a golfer looks for: the purse, what moves you on, how you've done here (or where you stand right now)
    const L = live ? liveStanding(live) : null;
    el.appendChild(elx('div', 'th-facts',
      '<div><b>' + money(St.win) + '</b>to the winner</div>' +
      '<div><b>' + esc(St.target == null ? (c.jacket ? 'Win again' : 'Win it') : relStr(St.target * St.rounds)) + '</b>' + (St.target == null ? (c.jacket ? 'for another jacket' : 'beats the game') : 'or better ' + (i < CS.length - 1 ? 'opens ' + esc(CAR.SHORT[CS[i + 1].id]) : '')) + '</div>' +
      (L ? '<div class="now"><b>' + (L.mc ? 'Cut' : esc(L.pos) + ' · ' + relStr(L.rel)) + '</b>after round ' + live.you.length + '</div>' : (best ? '<div><b>' + esc(finishTxt(best)) + ' · ' + relStr(best.rel) + '</b>your best here</div>' : '<div><b>' + (St.level === 'masters' ? 88 : St.field) + '</b>' + (St.level === 'local' ? 'juniors' : 'players') + ' in the field</div>'))));
    // your group
    const P = pairingFor(i), g = elx('div', 'th-group');
    g.appendChild(elx('div', 'th-gl', 'Your group · ' + esc(P.tee)));
    const row = elx('div', 'th-gr');
    row.appendChild(elx('div', 'th-p you', faceSVG(null) + '<span>' + esc(c.name ? initName(c.name) : 'You') + '</span>'));
    for (const p of P.group) row.appendChild(elx('div', 'th-p' + (p.rival ? ' rv' : ''), faceSVG(p.look) + '<span>' + esc(initName(p.name)) + '</span>' + (p.rival ? ' <i>RIVAL</i>' : '')));
    g.appendChild(row); el.appendChild(g);
    if (St.prize && B.BALL[St.prize] && !(c.wins[St.id] || 0)) el.appendChild(elx('div', 'th-prize', St.prize === 'tl-prov1x' ? 'Win it for the green jacket and the green-jacket Pro V1x.' : 'Win it for the ' + esc(B.BALL[St.prize].name) + ' 4 ball.'));
    const go = elx('button', 'tr-btn th-go', live ? (live.phase === 'playoff' ? 'Playoff · tee off' : 'Continue · round ' + (live.r + 1)) : 'Tee off');
    go.onclick = () => {
      if (!c.name) { Snd.play('tick'); TR.open = i; renderTour(); $('scrTour').scrollTop = 0; return; }   // the stop's page asks for your name first
      startStop(i);
    };
    el.appendChild(go);
    return el;
  }

  /* ---------- 2. the road: the 16 stops as one path, four to a row, winding like a board game ---------- */
  function roadCard() {
    const c = save.career, s = CAR.season(c), el = elx('div', 'th-card th-road'), N = CS.length, COLS = 4, rows = Math.ceil(N / COLS), RH = 92, H0 = 12;
    const majorsWon = CS.filter((St, i) => CAR.isMajor(i) && c.wins[St.id]).length;
    el.appendChild(elx('div', 'th-sum', '<span><b>' + (Math.min(c.open, N - 1) + 1) + '</b> of ' + N + ' stops open</span><span><b>' + s.wins + '</b> win' + (s.wins === 1 ? '' : 's') + '</span><span><b>' + majorsWon + '</b> of 4 majors</span>'));
    const map = elx('div', 'th-map'); map.style.height = rows * RH + H0 + 'px';
    const at = (k) => { const r = Math.floor(k / COLS), col = r % 2 ? COLS - 1 - (k % COLS) : k % COLS; return { x: (col + 0.5) * 100 / COLS, y: r * RH + 38 }; };
    // the path: straight along each row, a half-loop at the row's end
    const W = 400, sx = (x) => x * W / 100, done = Math.max(0, Math.min(c.open, N - 1));
    let d = '', dd = '';
    for (let k = 0; k < N; k++) {
      const p = at(k);
      if (!k) { d += 'M' + sx(p.x) + ' ' + p.y; continue; }
      const q = at(k - 1);
      const seg = q.y === p.y ? 'L' + sx(p.x) + ' ' + p.y : (() => { const out = q.x > 50 ? W - 8 : 8; return 'C' + out + ' ' + q.y + ' ' + out + ' ' + p.y + ' ' + sx(p.x) + ' ' + p.y; })();
      d += seg; if (k <= done) dd = d;
    }
    map.innerHTML = '<svg class="th-line" viewBox="0 0 ' + W + ' ' + (rows * RH + H0) + '" preserveAspectRatio="none" aria-hidden="true"><path d="' + d + '" class="todo"/>' + (dd ? '<path d="' + dd + '" class="done"/>' : '') + '</svg>';
    CS.forEach((St, i) => {
      const p = at(i), st = stopState(i), b = c.best[St.id], w = c.wins[St.id] || 0, maj = CAR.isMajor(i);
      const nx = i === nextStop() && !c.beaten, n = elx('button', 'th-node ' + (st === 'lock' ? 'lock' : st === 'live' ? 'next live' : nx && !b ? 'next' : w ? 'won' : b ? 'played' : 'open') + (nx && b && st !== 'live' ? ' here' : '') + (maj ? ' maj' : '') + (St.level === 'masters' ? ' aug' : ''));
      n.style.left = p.x + '%'; n.style.top = p.y + 'px';
      const dot = st === 'lock' ? (St.level === 'masters' ? FLAG_SVG : String(i + 1)) : w ? CUP_SVG : b ? esc(finishTxt(b)) : St.level === 'masters' ? FLAG_SVG : String(i + 1);
      n.innerHTML = '<span class="dot">' + dot + '</span><span class="nl">' + esc(CAR.SHORT[St.id] || St.event) + '</span>' + (st === 'live' ? '<span class="pip">R' + (c.ev.r + 1) + '</span>' : nx ? '<span class="pip">Next</span>' : stageFinal(i) ? '<span class="pip fin">Final</span>' : '');   // gate fix: a stage final says so
      n.setAttribute('aria-label', St.event + (stageFinal(i) ? ', ' + FINAL_BADGE : '') + (st === 'lock' ? ', locked: ' + lockWhy(i) : w ? ', won' : b ? ', best ' + finishTxt(b) : ''));
      n.onclick = () => { if (st === 'lock') { lockToast(i); return; } TR.open = i; Snd.play('tick'); renderTour(); $('scrTour').scrollTop = 0; };
      map.appendChild(n);
    });
    el.appendChild(map);
    el.appendChild(elx('div', 'th-legend', '<span><i class="k won"></i>Won</span><span><i class="k played"></i>Your best finish</span><span><i class="k maj"></i>Major</span>'));
    { const st = []; for (let i = 0; i < CS.length; i++) { const g = stageInfo(i); if (g && !st.some((x) => x.name === g.name)) st.push({ name: g.name, a: (g.first != null ? g.first : i) + 1, b: (g.last != null ? g.last : i) + 1 }); }   // gate fix: the stages, by stop number
      if (st.length) el.appendChild(elx('div', 'th-stages', st.map((x) => '<span><b>' + esc(x.name) + '</b> ' + (x.a === x.b ? 'stop ' + x.a : 'stops ' + x.a + '–' + x.b) + '</span>').join(''))); }
    return el;
  }
  const CUP_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4h10v4a5 5 0 0 1-10 0z M7 6H4.5a2.5 2.5 0 0 0 3 3.6 M17 6h2.5a2.5 2.5 0 0 1-3 3.6 M12 13v3.5 M8.5 20h7l-1-3.5h-5z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/></svg>';
  const FLAG_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 21V3.5 M8 4.2l10 3.3-10 3.4" fill="currentColor" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/></svg>';

  /* ---------- 3. your standing: the money list, the numbers, your rivals ---------- */
  function standingCard() {
    const c = save.career, s = CAR.season(c), M = CAR.moneyList(c), el = elx('div', 'th-card');
    el.appendChild(elx('div', 'th-cols',
      '<div><b>' + (M.events ? '#' + M.rank : '–') + '</b>' + (M.pro ? 'money list' : 'junior rank') + '</div>' +
      '<div><b>' + money(s.earn) + '</b>career prize money</div>' +
      '<div><b>' + s.wins + ' · ' + s.top10 + '</b>wins · top 10s</div>'));
    // the list itself: the top three, then you and your rival where you are
    if (M.events) {
      const RV = rivalsAt(nextStop(), c), R = M.rows.map((r) => Object.assign({}, r, { rival: !r.you && RV.indexOf(r.name) >= 0 })), me = R.findIndex((r) => r.you), rv = R.findIndex((r) => r.rival && r.earn > 0);
      let show = [0, 1, 2].filter((k) => k < R.length); for (const k of [me, rv]) if (k >= 0 && show.indexOf(k) < 0) show.push(k);
      show.sort((a, b) => a - b);
      let h = '<table class="lb fx th-ml"><colgroup><col class="c-pos"><col><col class="c-m"></colgroup><tr><td class="ttl" colspan="3">' + esc(M.title) + '</td></tr><tr><th>POS</th><th class="nm">PLAYER</th><th>EARNED</th></tr>';
      show.forEach((k, j) => {
        if (j && k > show[j - 1] + 1) h += '<tr class="gap"><td colspan="3">···</td></tr>';
        const r = R[k]; h += '<tr' + (r.you ? ' class="you"' : '') + '><td>' + r.rank + '</td><td class="nm">' + lbName(r.you ? yourName() : r.name, r.rival) + '</td><td>' + money(r.earn) + '</td></tr>';
      });
      el.appendChild(elx('div', 'th-mlw', h + '</table>'));
      el.appendChild(elx('div', 'th-note', M.pro ? 'Prize money from your pro events this season, against everyone on the tour.' : 'Prize money from the local events, against the other juniors. The tour’s money list starts at Grey Oaks.'));
    } else el.appendChild(elx('div', 'th-note', 'Play your first event to get on the ' + (M.pro ? 'money list' : 'junior rankings') + '.'));
    // your rivals: who you're up against now, head to head, and the ones you've had before
    const V = rivalsView(c, nextStop());
    for (const r of V.now) {
      const row = elx('div', 'th-rival'), first = r.name.split(' ')[0];
      row.innerHTML = faceSVG(proByName(r.name)) + '<div class="tx"><div class="nm"><span class="n">' + esc(r.name) + '</span> <i>RIVAL</i></div><div class="sb">' +
        (r.met ? 'Met ' + r.met + ' time' + (r.met === 1 ? '' : 's') + (r.last && CAR.stopIdx(r.last) >= 0 ? ' · last at ' + esc(CS[CAR.stopIdx(r.last)].event) : '') : 'New rival · you first meet at ' + esc(CS[nextStop()].event)) + '</div></div>' +
        '<div class="h2h"><b>' + r.wins + '<span>–</span>' + r.losses + '</b>you · ' + esc(first) + '</div>';
      el.appendChild(row);
    }
    if (!V.now.length && V.next) el.appendChild(elx('div', 'th-note', 'Your next rival' + (V.next.names.length > 1 ? 's' : '') + ': ' + esc(V.next.names.join(' and ')) + ', from ' + esc(CS[V.next.stop].event) + '.'));
    if (V.past.length) el.appendChild(elx('div', 'th-past', '<span class="pl">Past rivals</span>' + V.past.map((r) => '<span class="pr">' + esc(initName(r.name)) + ' <b>' + r.wins + '–' + r.losses + '</b></span>').join('')));
    return el;
  }

  /* ---------- 4. the trophy case ---------- */
  function caseCard() {
    const c = save.career, el = elx('button', 'th-case'), won = CS.filter((St) => c.wins[St.id]);
    let h = '<div class="sh">';
    if (!won.length) h += '<div class="emp">Win an event and its trophy goes here.</div>';
    for (const St of won.slice(-6)) h += '<div class="t">' + trophySVG(St.trophy) + ((c.wins[St.id] || 0) > 1 ? '<i>×' + c.wins[St.id] + '</i>' : '') + '</div>';
    h += '</div><div class="ex">';
    const pink = c.wins['tn-junior-pga'], jk = c.jacket;
    h += '<div class="x' + (pink ? '' : ' off') + '"><span class="pb"></span><div><b>Pink U.S. Kids ball</b>' + (pink ? 'Won at Franklin Bridge' : 'Win at Franklin Bridge') + '</div></div>';
    h += '<div class="x' + (jk ? '' : ' off') + '"><span class="gj">' + trophySVG('green-jacket', !jk) + '</span><div><b>Green jacket</b>' + (jk ? 'Masters champion' : 'Win the Masters') + '</div></div>';
    h += '</div><div class="ft"><span>' + won.length + ' of ' + CS.length + ' trophies</span><span class="go">Trophy Room ›</span></div>';
    el.innerHTML = h;
    el.onclick = () => { TH.back = 'tour'; openTrophies(); };
    return el;
  }

  /* ---------- 5. sponsor and gear ---------- */
  // what earns the next deal (career.js tierEarned), in a golfer's words
  const NEXT_DEAL = ['A top 3 at a local event brings the home pro shop\u2019s offer.', 'Beat the target at the Mason Rudolph or later for a brand deal.', 'A top 5 at a Korn Ferry Tour event makes you a staff player.', 'Win a tour event for a tour staff deal.', 'Win a major to become a signature player.'];
  function sponsorCard() {
    const c = save.career, el = elx('div', 'th-card th-spon'), sp = c.sponsor, T = sp && CAR.TIERS[sp.tier];
    if (c.letter) {
      const o = c.letter, OT = CAR.TIERS[o.tier];
      const b = elx('button', 'th-offer', '<span class="env"></span><div><b>An offer is waiting</b>' + esc(OT.home ? 'From the home pro shop' : CAR.BRAND_NAME[o.brand] + ' \u00b7 ' + OT.name.toLowerCase()) + '</div><span class="go">Read \u203a</span>');
      b.onclick = () => { Snd.init(); Snd.play('tick'); showLetter(() => { renderTour(); showScreen('scrTour'); }); };
      el.appendChild(b);
    }
    if (sp && T) {
      // round 31: a deal is one line (a discount on the brand, a check each event you play its one signature item)
      const brand = T.home ? 'Home pro shop' : CAR.BRAND_NAME[sp.brand], it = CAR.dealItem ? CAR.dealItem(sp) : null;
      el.appendChild(elx('div', 'th-deal', '<div class="bn">' + esc(brand) + '</div><div class="tr">' + esc(T.home ? 'Your local deal' : T.name) + '</div>'));
      el.appendChild(elx('div', 'th-line1', esc(CAR.dealLine ? CAR.dealLine(sp, money) : Math.round(T.disc * 100) + '% off, plus ' + money(T.per) + ' each event.')));
      if (it && B.carries) {
        const has = B.carries(save.eq, sp.brand, it), w = (CAR.ITEM_WORD && CAR.ITEM_WORD[it]) || it;
        el.appendChild(elx('div', 'th-note' + (has ? ' ok' : ' warn'), has ? (it === 'ball' ? 'You play a ' + esc(brand) + ' ball, so the check is on.' : 'Your ' + esc(brand) + ' ' + esc(w) + (it === 'irons' ? ' are' : ' is') + ' in the bag, so the check is on.') : (it === 'irons' ? 'Put ' + esc(brand) + ' irons in your bag' : it === 'ball' ? 'Play a ' + esc(brand) + ' ball' : 'Put a ' + esc(brand) + ' ' + esc(w) + ' in your bag') + ' to get the ' + money(T.per) + ' check.'));
      }
      el.appendChild(elx('div', 'th-note', money(sp.earned || 0) + ' from ' + esc(brand) + ' so far' + (sp.tier < CAR.TIERS.length - 1 ? '. Next: ' + esc(NEXT_DEAL[sp.tier + 1]) : '.')));
    } else if (!c.letter) {
      el.appendChild(elx('div', 'th-deal none', '<div class="bn">No sponsor yet</div><div class="tr">' + esc(NEXT_DEAL[0]) + '</div>'));
    }
    const row = elx('div', 'th-gear');
    const bag = elx('button', 'th-gb', '<b>My Bag</b><span>' + esc(bagSub()) + '</span>'); bag.onclick = () => { Snd.init(); Snd.play('tick'); TH.back = 'tour'; BG.open = null; renderBag(); showScreen('scrBag'); };
    const shop = elx('button', 'th-gb', '<b>Pro Shop</b><span>' + (sp && T && T.disc ? Math.round(T.disc * 100) + '% off ' + esc(T.home ? 'everything' : CAR.BRAND_NAME[sp.brand]) : 'Clubs and balls') + '</span>'); shop.onclick = () => { Snd.init(); Snd.play('tick'); TH.back = 'tour'; SH.open = null; SH.from = null; renderShop(); showScreen('scrShop'); };
    row.appendChild(bag); row.appendChild(shop); el.appendChild(row);
    return el;
  }

  /* ---------- the footer: the whole schedule, how the fields score, the courses' data credits ---------- */
  function footer() {
    const c = save.career, f = elx('div', 'th-foot');
    const all = elx('button', 'tr-btn ghost', 'Full schedule · all ' + CS.length + ' stops'); all.onclick = () => { Snd.play('tick'); TR.all = true; renderTour(); $('scrTour').scrollTop = 0; };
    f.appendChild(all);
    const sc = elx('div', 'th-score');
    sc.appendChild(elx('div', 'tx', '<b>Fields</b>' + (c.mode === 'real' ? 'The pros score like they really do. Few rounds beat them.' : 'The field is scaled to the game, so the target is fair.')));
    const seg = elx('div', 'tr-seg');
    for (const [k, nm] of [['normal', 'Game'], ['real', 'Real']]) {
      const b = elx('button', c.mode === k ? 'on' : '', nm);
      b.onclick = () => { if (c.ev) { showToast('FIELDS', 'Change it between events', 1400); return; } c.mode = k; persist(); Snd.play('tick'); renderTour(); };
      seg.appendChild(b);
    }
    sc.appendChild(seg); f.appendChild(sc);
    return f;
  }

  // the Trophy Room, the bag, the shop: their Back comes here when they were opened from here (their own pages inside them first)
  function backToTour(e) { if (TH.back !== 'tour') return; e.stopImmediatePropagation(); TH.back = null; Snd.play('tick'); renderTour(); showScreen('scrTour'); }
  $('yBack').addEventListener('click', backToTour, true);
  $('bBack').addEventListener('click', (e) => { if (!BG.open) backToTour(e); }, true);
  $('sBack').addEventListener('click', (e) => { if (!SH.open && SH.from !== 'bag') backToTour(e); }, true);
  $('mTour').addEventListener('click', () => { TH.back = null; TR.all = false; }, true);
