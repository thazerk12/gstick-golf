# Round 27: the game.js / game.src.html integration, applied once the round 26 lock is released (on top of main).
# usage: python3 patch.py REPO_DIR
import sys, os
R = sys.argv[1]
def edit(fn, pairs):
    p = os.path.join(R, fn); s = open(p).read()
    for a, b in pairs:
        n = s.count(a)
        if n != 1: raise SystemExit('anchor %d times in %s: %r' % (n, fn, a[:90]))
        s = s.replace(a, b)
    open(p, 'w').write(s)

G = []
# 1. the cast: pros.js's looks and who you meet
G.append(("""  const CUT_YOU = { w: 1.0, h: 1.0,""", """  // round 27: the looks live in pros.js (the seven above plus Schauffele, Morikawa, Matsuyama and Fleetwood)
  if (window.Pros) for (const k in Pros.LOOKS) CUT_PRO[k] = Pros.LOOKS[k];
  const CUT_YOU = { w: 1.0, h: 1.0,"""))
G.append(("""  function cutCast(stop, seed) {
    const St = CS[stop]; if (!St) return null;
    let k = CUT_CAST[St.id]; if (!k) return null;""", """  function cutCast(stop, seed, kind) {
    const St = CS[stop]; if (!St) return null;
    if (window.Pros) { const pk = Pros.cast(St.id, seed, kind || 'intro'); return pk && CUT_PRO[pk] ? pk : null; }   // round 27
    if (kind === 'welcome') return null;
    let k = CUT_CAST[St.id]; if (!k) return null;"""))
# 2. long hair (Fleetwood): a mass behind the head down to the collar
G.append(("""      blob([0, 1.655, -0.012], [0.108, 0.1, 0.118], 8, 4, 2, C.hair, (x, y, z) => z > 0.03 && y < 1.69);""", """      blob([0, 1.655, -0.012], [0.108, 0.1, 0.118], 8, 4, 2, C.hair, (x, y, z) => z > 0.03 && y < 1.69);
      if (o.hairLong) { prism(8, [0, 1.66, -0.035], [0.112, 0.085], [0, 1.47, -0.055], [0.1, 0.06], 2, C.hair, 2); blob([0, 1.47, -0.055], [0.1, 0.03, 0.06], 8, 2, 2, C.hair); }   // round 27"""))
# 3. lines in the intro (and the Augusta welcome), the walk-off and the jacket
G.append(("""  CUTSC.intro = (info) => {
    const St = CS[info.stop], key = cutCast(info.stop, info.seed), P = key && CUT_PRO[key], b = G.ball, fr = cutFrame(b.x, b.z, G.aim);
    const you = cutFigure(CUT_YOU), figs = [you], ev = [], aug = St.level === 'masters';
    const nm = yourName(), cap = { t0: 0.7, t: St.event.toUpperCase() + ' · ROUND 1', s: cutTeeTime(info.seed) + ' · 1st tee', n: P ? nm + ', ' + P.name : nm };""", """  CUTSC.intro = (info) => {
    const St = CS[info.stop], kind = info.welcome ? 'welcome' : 'intro', key = cutCast(info.stop, info.seed, kind), P = key && CUT_PRO[key], b = G.ball, fr = cutFrame(b.x, b.z, G.aim);
    if (info.welcome && !P) return null;
    const you = cutFigure(CUT_YOU), figs = [you], ev = [], aug = St.level === 'masters' && !info.welcome;
    const nm = yourName(), cap = { t0: 0.7, t: St.event.toUpperCase() + ' · ROUND 1', s: info.welcome ? 'Augusta National · the 1st tee' : cutTeeTime(info.seed) + ' · 1st tee', n: P ? nm + ', ' + P.name : nm };"""))
G.append(("""    const front = cutFit(fr, (k) => cutOrbit([-0.35, 0, 0.95], 0.3, 5.6 * k, -0.22, 4.9 * k, 1.6, 1.5, 44, T, dur), [-0.35, 0]);
    if (!aug) return { dur, fr, figs, cam: front, ev, cap };""", """    const front = cutFit(fr, (k) => cutOrbit([-0.35, 0, 0.95], 0.3, 5.6 * k, -0.22, 4.9 * k, 1.6, 1.5, 44, T, dur), [-0.35, 0]);
    // round 27: the pro's line as he tips his cap (Tiger: "Big dog."; your rival's changes with your head-to-head)
    const said = window.Pros && Pros.line(key, kind, info.seed, null, save.career && save.career.rival);
    const say = said ? { t0: tip + 0.15, t1: Math.min(dur - 0.3, tip + 3.4), who: P.name, line: said } : null;
    if (!aug) return { dur, fr, figs, cam: front, ev, cap, say };"""))
G.append(("""    return { dur, fr, figs, cam: (t) => (t < T ? back(t) : front(t)), ev, cap };
  };""", """    return { dur, fr, figs, cam: (t) => (t < T ? back(t) : front(t)), ev, cap, say };
  };"""))
G.append(("""    const nm = yourName();
    return { dur: 7.6, fr, figs, cam, ev, cap: { t0: 0.6,""", """    const nm = yourName(), said = window.Pros && Pros.line(key, 'walkoff', info.seed, info.res, info.rv);   // round 27: a line on the handshake
    return { dur: 7.6, fr, figs, cam, ev, say: said ? { t0: 4.0, t1: 7.3, who: P.name, line: said } : null, cap: { t0: 0.6,"""))
G.append(("""    return { dur: 9.0, fr, figs, cam, ev, extra: [held], step, cap: { t0: 4.4,""", """    const said = window.Pros && Pros.line('tiger', 'jacket', 'j');   // round 27
    return { dur: 9.0, fr, figs, cam, ev, extra: [held], step, say: said ? { t0: 5.6, t1: 8.8, who: CUT_PRO.tiger.name, line: said } : null, cap: { t0: 4.4,"""))
# the speech card: shown over its window of the scene
G.append(("""      const pillOn = t < CUT.pill; if (pillOn !== CUT.pillOn)""", """      const sayOn = !!(sc.say && t >= sc.say.t0 && t < sc.say.t1); if (sayOn !== CUT.sayOn) { CUT.sayOn = sayOn; $('cutSay').classList.toggle('on', sayOn); }   // round 27
      const pillOn = t < CUT.pill; if (pillOn !== CUT.pillOn)"""))
G.append(("""    $('cutCap').classList.remove('on'); $('cutSkip').classList.remove('on');
    const L = $('cutLayer'); L.hidden = false; L.classList.add('on');""", """    $('cutCap').classList.remove('on'); $('cutSkip').classList.remove('on');
    $('cutSayL').textContent = sc.say ? '\\u201C' + sc.say.line + '\\u201D' : ''; $('cutSayW').textContent = sc.say ? sc.say.who : ''; $('cutSay').classList.remove('on'); CUT.sayOn = false;   // round 27
    const L = $('cutLayer'); L.hidden = false; L.classList.add('on');"""))
G.append(("""    const L = $('cutLayer'); L.classList.remove('on'); L.hidden = true; $('cutCap').classList.remove('on'); $('cutSkip').classList.remove('on');
    // the camera, its spring""", """    const L = $('cutLayer'); L.classList.remove('on'); L.hidden = true; $('cutCap').classList.remove('on'); $('cutSkip').classList.remove('on'); $('cutSay').classList.remove('on'); CUT.sayOn = false;
    // the camera, its spring"""))
# 4. Augusta: after Tiger's first-tee scene, Matsuyama welcomes you (one pro a scene)
G.append(("""    cutscene('intro', { stop: P.stop, seed: P.seed }, () => {
      if (G.introTok !== tok) return; G.introTok = null;
      G.mode = 'intro';""", """    const wel = window.Pros && CS[P.stop] && Pros.cast(CS[P.stop].id, P.seed, 'welcome');   // round 27: the Augusta welcome
    const go = () => {
      if (G.introTok !== tok) return; G.introTok = null;
      G.mode = 'intro';"""))
G.append(("""      const h = G.hole; showBanner('HOLE ' + holeNo(G.holeIdx), 'PAR ' + h.par + ' · ' + fmtD(h.len).toUpperCase(), '', 2600);
    });
    return true;
  }""", """      const h = G.hole; showBanner('HOLE ' + holeNo(G.holeIdx), 'PAR ' + h.par + ' · ' + fmtD(h.len).toUpperCase(), '', 2600);
    };
    cutscene('intro', { stop: P.stop, seed: P.seed }, () => { if (G.introTok !== tok) return; if (wel && CUT.ended !== 'skip') cutscene('intro', { stop: P.stop, seed: P.seed, welcome: true }, go); else go(); });
    return true;
  }"""))
# 5. results: the walk-off knows how you did; prize names; the rival's line
G.append(("""      walk = { stop, seed, won: !!res.won, line:""", """      if (rec.rival && window.Pros) rivalSaid = { line: Pros.rivalLine(rec.rival, St.id, seed), r: rec.rival };   // round 27
      walk = { stop, seed, won: !!res.won, res: { won: !!res.won, pos: res.pos, passed: res.passed }, rv: rec.rival, line:"""))
G.append(("""      if (res.won && St.prize && B.giveBall(save.eq, St.prize)) earn.push(['Prize: the ' + B.BALL[St.prize].name + ' 4 ball (in your bag)', 0]);""",
          """      if (res.won && St.prize && B.BALL[St.prize]) { const got = B.giveBall(save.eq, St.prize), nm = St.prize === 'tl-prov1x' ? 'green-jacket Pro V1x' : B.BALL[St.prize].name + ' 4 ball'; if (got || St.prize === 'tl-prov1x') earn.push(['Prize: the ' + nm + (got ? ' (in your bag)' : ' (already in your bag)'), 0]); }   // round 27"""))
G.append(("""    $('resLetter').hidden = true;
    if (!ev || ev.stop !== def.stop""", """    $('resLetter').hidden = true; $('resRival').hidden = true; let rivalSaid = null;   // round 27
    if (!ev || ev.stop !== def.stop"""))
G.append(("""    const vEl = $('resVerdict'); vEl.textContent = verdict; vEl.className = 'verdict ' + (ok ? 'ok' : 'no');
    $('resStars').hidden = true;
    cardTable($('resTable'), G.scores.length);
    const rb = $('resBoard');
    if (rows) { rb.innerHTML = boardHTML(rows, 10, live,""", """    const vEl = $('resVerdict'); vEl.textContent = verdict; vEl.className = 'verdict ' + (ok ? 'ok' : 'no');
    $('resStars').hidden = true;
    cardTable($('resTable'), G.scores.length);
    const rb = $('resBoard');
    if (rivalSaid && rivalSaid.line) {   // round 27: your rival noticed
      const rr = rivalSaid.r, first = (window.Pros ? Pros.RIVAL_NAME : 'Your rival').split(' ')[0];
      $('resRival').innerHTML = '<div class="rv-h"><span class="rv-tag">RIVAL</span><b>' + esc(window.Pros ? Pros.RIVAL_NAME : '') + '</b></div><div class="rv-l">\\u201C' + esc(rivalSaid.line) + '\\u201D</div><div class="rv-s">Head to head: you ' + rr.wins + ', ' + esc(first) + ' ' + rr.losses + '</div>';
      $('resRival').hidden = false;
    }
    if (rows) { rb.innerHTML = boardHTML(rows, 10, live,"""))
G.append(("""    if (St.prize && B.BALL[St.prize]) p.appendChild(elx('div', 'tr-note', 'Win it for the ' + esc(B.BALL[St.prize].name) + ' 4 ball.'));""",
          """    if (St.prize && B.BALL[St.prize]) p.appendChild(elx('div', 'tr-note', St.prize === 'tl-prov1x' ? 'Win it for the green jacket and the green-jacket Pro V1x.' : 'Win it for the ' + esc(B.BALL[St.prize].name) + ' 4 ball.'));"""))
# 6. the board: your rival is tagged, and always on it
G.append(("""    const me = rows.findIndex((r) => r.you); let show = rows.slice(0, top);
    if (me >= top) show = show.concat([{ gap: true }, rows[me]]);""", """    const me = rows.findIndex((r) => r.you), rv = rows.findIndex((r) => r.rival); let show = rows.slice(0, top);
    for (const k of [me, rv].filter((k) => k >= top).sort((a, b) => a - b)) show = show.concat(show[show.length - 1] === rows[k - 1] ? [rows[k]] : [{ gap: true }, rows[k]]);   // round 27: the rival too"""))
G.append(("""<td class="nm">' + esc(r.you ? yourName() : r.name) + '</td>""", """<td class="nm">' + esc(r.you ? yourName() : r.name) + (r.rival ? '<span class="rv">RIVAL</span>' : '') + '</td>"""))
# 7. the shop's ball shelf: the ladder, locked until the tour gets there
G.append(("""    el.appendChild(elx('div', 'rk-price', bl.prize ? 'Tour prize' : coinHTML + (bl.coins ? fmtN(bl.coins) : 'Free')));
    el.addEventListener('click', () => { SH.scroll = $('scrShop').scrollTop; SH.open = 'ball:' + bl.id;""", """    const shut = !own && !bl.prize && !B.ballOpen(save, bl);   // round 27: the ladder
    if (shut) el.classList.add('shut');
    el.appendChild(elx('div', 'rk-price' + (shut ? ' shut' : ''), bl.prize ? 'Tour prize' : shut ? 'Opens at ' + esc(stopShort(bl.opensAt)) : coinHTML + (bl.coins ? fmtN(bl.coins) : 'Free')));
    el.addEventListener('click', () => { SH.scroll = $('scrShop').scrollTop; SH.open = 'ball:' + bl.id;"""))
G.append(("""  function renderBallPage(bl, msg) {""", """  // round 27: a stop's short name for the ball shelf (the event, or its course when the event is long)
  function stopShort(i) { const St = CS[i]; return St ? St.event.replace(/ (Championship|Invitational|Classic)$/, '').replace(/^Tennessee Junior PGA$/, 'Tennessee Junior') : 'a later stop'; }
  function renderBallPage(bl, msg) {"""))
G.append(("""    else if (bl.prize) { const st = window.Career && Career.STOPS[Career.stopIdx(bl.prize)]; buyB.innerHTML = '<span>Win ' + esc(st ? st.event : 'it on the tour') + ' to get it</span>'; buyB.disabled = true; }   // career round: a prize, not for sale""",
          """    else if (bl.prize) { const st = window.Career && Career.STOPS[Career.stopIdx(bl.prize)]; buyB.innerHTML = '<span>Win ' + esc(st ? theEvent(st.event) : 'it on the tour') + ' to get it</span>'; buyB.disabled = true; }   // career round: a prize, not for sale
    else if (!B.ballOpen(save, bl)) { buyB.innerHTML = '<span>Opens when the tour reaches ' + esc(theEvent(CS[bl.opensAt].event)) + '</span>'; buyB.disabled = true; }   // round 27: the ladder"""))
G.append(("""      for (const bl of B.BALLS.slice().sort((a, b) => (a.prize ? 1e9 : a.coins) - (b.prize ? 1e9 : b.coins))) grid.appendChild(ballCard(bl));   // a tour prize goes last
      box.appendChild(grid);
      box.appendChild(elx('p', 'rk-note', 'Prices are for a dozen. A ball is yours to keep once bought, and the one in play counts on every shot.'));""",
          """      for (const bl of B.BALLS) grid.appendChild(ballCard(bl));   // round 27: in ladder order, the green-jacket ball last
      box.appendChild(grid);
      box.appendChild(elx('p', 'rk-note', 'Each ball opens when the tour reaches its stop, and each one up the shelf is a little better. Prices are for a dozen. A ball is yours to keep once bought, and the one in play counts on every shot.'));"""))
# 8. the bag: the club's name above its distance bar, in full (F-034)
G.append(("""      if (h.kind === 'putter') lane.innerHTML = '<span class="rk-fly pt"><span>' + esc(rowName(h, c)) + '</span></span>';
      else {
        const cy = ydOf(carryOf(c.item, sl, c.shaft, c.flex, c)).replace(/ (yd|m)$/, '');
        lane.innerHTML = '<span class="rk-fly' + (frac < 0.5 ? ' short' : '') + '" style="width:' + pct + '"><span>' + esc(rowName(h, c)) + '</span><b>' + cy + '</b></span>';
      }""", """      // round 27 (F-034): the name sits above the bar, the lane's full width, so a long name in a short bar is never cut
      lane.className = 'rk-lane two';
      if (h.kind === 'putter') lane.innerHTML = '<span class="rk-nml">' + esc(rowName(h, c)) + '</span><span class="rk-fly pt"><b>Putter</b></span>';
      else {
        const cy = ydOf(carryOf(c.item, sl, c.shaft, c.flex, c)).replace(/ (yd|m)$/, '');
        lane.innerHTML = '<span class="rk-nml">' + esc(rowName(h, c)) + '</span><span class="rk-fly' + (frac < 0.3 ? ' short' : '') + '" style="width:' + pct + '"><b>' + cy + '</b></span>';
      }"""))
# review fixes: the rival card never lingers on a later non-career results screen; leaving for the menu ends the Augusta chain
G.append(("""    $('resBoard').hidden = true; $('resLetter').hidden = true; $('resAgain').hidden = false; G.resNext = null;""", """    $('resBoard').hidden = true; $('resLetter').hidden = true; $('resRival').hidden = true; $('resAgain').hidden = false; G.resNext = null;"""))
G.append(("""  function goMenu() {
    if (CUT.on) cutEnd('abort');""", """  function goMenu() {
    G.introTok = null; if (CUT.on) cutEnd('abort');"""))
edit('game.js', G)

H = []
H.append(("""#cutCap.on { opacity: 1; transform: none; }""", """#cutCap.on { opacity: 1; transform: none; }
/* round 27: what the pro says, at the top of the scene */
#cutSay { position: absolute; left: max(16px, env(safe-area-inset-left, 0px)); right: max(16px, env(safe-area-inset-right, 0px)); top: calc(9% + 14px); margin: 0 auto; max-width: 340px; box-sizing: border-box; background: #fffdf6; color: #13221a; border: 3px solid #13221a; border-radius: 14px; padding: 9px 14px 10px; box-shadow: 0 4px 0 #13221a; opacity: 0; transform: translateY(-8px); transition: opacity 0.35s, transform 0.35s; pointer-events: none; }
#cutSay.on { opacity: 1; transform: none; }
#cutSay .cs-l { font: 800 17px var(--f-body); line-height: 1.25; overflow-wrap: anywhere; }
#cutSay .cs-w { margin-top: 4px; font: 800 11px var(--f-body); letter-spacing: 0.08em; text-transform: uppercase; color: #1F6B44; }"""))
H.append(("""    <div id="cutCap"><div class="cc-t" id="cutT"></div>""", """    <div id="cutSay"><div class="cs-l" id="cutSayL"></div><div class="cs-w" id="cutSayW"></div></div>
    <div id="cutCap"><div class="cc-t" id="cutT"></div>"""))
H.append((""".lb td.u { color: #b8282c; }""", """.lb td.u { color: #b8282c; }
.lb .rv { display: inline-block; margin-left: 5px; padding: 1px 4px; border-radius: 4px; background: #F07A1E; color: #fff; font: 800 8.5px var(--f-body); letter-spacing: 0.06em; vertical-align: 1px; }
/* round 27: your rival's line on the results screen */
.res-rival { margin: 10px 0 2px; padding: 9px 12px 10px; background: #fffdf6; color: #13221a; border: 3px solid #13221a; border-radius: 12px; box-shadow: 0 4px 0 #13221a; font-family: var(--f-body); text-align: left; }
.res-rival .rv-h { display: flex; align-items: center; gap: 7px; font: 800 13px var(--f-body); }
.res-rival .rv-tag { padding: 2px 6px; border-radius: 5px; background: #F07A1E; color: #fff; font: 800 10px var(--f-body); letter-spacing: 0.08em; }
.res-rival .rv-l { margin-top: 5px; font: 700 15px var(--f-body); line-height: 1.3; overflow-wrap: anywhere; }
.res-rival .rv-s { margin-top: 5px; font: 700 11.5px var(--f-body); color: #4a5a50; }"""))
H.append(("""      <div class="earn" id="resEarn"></div>""", """      <div class="res-rival" id="resRival" hidden></div>
      <div class="earn" id="resEarn"></div>"""))
H.append((""".rk-price .rk-coin { width: 17px;""", """.rk-card.shut { opacity: 0.72; }
.rk-price.shut { background: transparent; border-style: dashed; padding: 0 9px; height: auto; min-height: 26px; font: 800 11px var(--f-body); line-height: 1.2; white-space: normal; }
.rk-price .rk-coin { width: 17px;"""))
H.append((""".rk-fly.add { max-width: none;""", """/* round 27 (F-034): the club's name on its own line above the bar, the lane's full width */
.rk-lane.two { height: auto; min-height: 30px; display: flex; flex-direction: column; gap: 3px; padding: 1px 0 3px; }
.rk-lane.two .rk-nml { display: block; font: 800 11.5px var(--f-body); line-height: 13px; white-space: normal; overflow-wrap: anywhere; color: var(--cr); }
.rk-lane.two .rk-fly { position: relative; top: 0; height: 22px; min-width: 46px; }
.rk-lane.two .rk-fly.pt { min-width: 0; width: max-content; padding: 0 10px; }
.rk-fly.add { max-width: none;"""))
edit('game.src.html', H)
import re
p = os.path.join(R, 'game.src.html'); s = open(p).read(); s2 = re.sub(r'<div id="verLabel">Round [0-9.]+</div>', '<div id="verLabel">Round 27</div>', s); assert s2 != s; open(p, 'w').write(s2)
print('patched')
