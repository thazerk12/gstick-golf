// Round 32, the tour player: a career from a new save through the Road to the Stick Piece in a phone-size browser. At every
// stop it watches the cutscenes frame by frame (every moving part of every pro, caddie and you, and the camera), plays the
// event's rounds through the real screens (scores set per hole, as test/cutscene27.js does), and captures the first tee, the
// scorecard, the results screen, the walk-off and the green jacket.
//   node test/qa/tour.js [--site DIR] [--out DIR] [--quick] [--stops 0,4,15]
// Measured: page errors; scenes that pop between poses, freeze, move figures in step or teleport them, and camera jerks
// (qalib MOTION); pros showing during play; money never goes down, prize money paid, the next stop opens after a win; text
// checks on every captured screen. --quick plays the Little Course, Grey Oaks, the U.S. Open (missing the cut on purpose) and
// the Masters.
'use strict';
const path = require('path'), fs = require('fs');
const Q = require('./qalib.js');
const o = Q.args('qa-tour'), rep = new Q.QAReport('qa-tour', o);
const DT = 1 / 60;

(async () => {
  const dir = path.join(o.out, 'img'); fs.mkdirSync(dir, { recursive: true });
  const g = await Q.openGame(o.site, { W: 393, H: 852, dpr: 2 });
  const pg = g.pg;
  const shot = async (name, scale) => { const f = path.join(dir, name + '.png'); await pg.screenshot({ path: f, scale: scale || 'device', timeout: 180000 }); return f; };
  const check = async (where, img) => Q.checkFindings(rep, await pg.evaluate(`(${Q.CHECK.toString()})()`), where, img);
  const scenes = [];
  // watch scenes until none is running (one stop can chain two: Tiger, then Matsuyama)
  async function watchScenes(where, tag) {
    let k = 0;
    for (let guard = 0; guard < 4; guard++) {
      const on = await pg.evaluate(() => { const T = window.__tempo; for (let i = 0; i < 20 && !T.CUT.on; i++) T.tick(1 / 60, false); return T.CUT.on ? { kind: T.CUT.kind, dur: T.CUT.sc.dur } : null; });
      if (!on) break;
      // is your outfit on a figure in this scene? (the saved shirt colour in a figure's vertex colours)
      const sceneHasYou = outfit ? await pg.evaluate((shirt) => { const T = window.__tempo, sc = T.CUT.sc; if (!sc) return false; const r = ((shirt >> 16) & 255) / 255, g = ((shirt >> 8) & 255) / 255, b = (shirt & 255) / 255; let hit = false;
        for (const fg of sc.figs || []) (fg.root || fg).traverse((o) => { const c = o.geometry && o.geometry.attributes && o.geometry.attributes.color; if (!c || hit) return; for (let i = 0; i < c.count; i += 3) { if (Math.abs(c.getX(i) - r) + Math.abs(c.getY(i) - g) + Math.abs(c.getZ(i) - b) < 0.12) { hit = true; break; } } }); return hit; }, outfit.set.shirt) : false;
      // sample 15 frames per call without drawing (the motion needs the poses, not pixels), draw and photograph every 0.5 s
      const frames = [], pics = [];
      for (let guard2 = 0; guard2 < 200; guard2++) {
        const fr = await pg.evaluate(`(() => { const T = window.__tempo, S = (${Q.SAMPLE_CUT.toString()}), out = []; for (let i = 0; i < 30; i++) { const s = S(); if (!s) break; out.push(s); T.CUT.awake = 0; T.tick(${DT}, i === 29); } return out; })()`);
        frames.push(...fr);
        if (fr.length < 30) break;
        if (pics.length < 24) pics.push(await shot(tag + '_scene' + k + '_' + String(pics.length).padStart(2, '0'), 'css'));
      }
      const m = Q.analyseMotion(frames, DT), sw = where + ', ' + on.kind + ' scene';
      if (outfit) { outfit.scenes++; if (sceneHasYou) outfit.seen++; }
      const sayWho = await pg.evaluate(() => (document.getElementById('cutSayW') || {}).textContent || '');
      scenes.push({ where: sw, kind: on.kind, frames: frames.length, figs: frames[0] ? frames[0].figs.length : 0, motion: Object.assign({}, m, { snaps: m.snaps.length, frozen: m.frozen, sync: m.sync, teleports: m.teleports.length, camJerks: m.camJerks.length }) });
      rep.cap({ area: 'people', kind: 'strip', where: sw, moment: 'cutscene, every 0.5 s', files: pics, who: sayWho });
      const parts = m.snaps.length;
      if (parts) { const worst = m.snaps.slice().sort((a, b) => b.dv - a.dv).slice(0, 3); rep.add('fluid', parts > 8 ? 'fix' : 'polish', 'pose-snap', parts + ' moments where a body part jumps to a new pose in one frame (worst at ' + worst.map((s) => s.t.toFixed(2) + ' s').join(', ') + ')', { where: sw, img: pics[Math.min(pics.length - 1, Math.floor(worst[0].t / 0.5))], numbers: { worst } }); }
      for (const fz of m.frozen) rep.add('fluid', fz.s > 3.5 ? 'fix' : 'polish', 'frozen-figure', 'figure ' + (fz.fig + 1) + ' stands completely still for ' + fz.s + ' s from ' + (fz.from || 0).toFixed(1) + ' s (reads as stiff)', { where: sw, img: pics[Math.min(pics.length - 1, Math.floor((fz.from || 0) / 0.5))] });
      for (const sy of m.sync) rep.add('fluid', 'polish', 'figures-in-step', 'figures ' + (sy.a + 1) + ' and ' + (sy.b + 1) + ' move in step (correlation ' + sy.r + '), like copies', { where: sw });
      if (m.teleports.length) rep.add('fluid', 'fix', 'figure-teleport', 'a figure jumps ' + m.teleports[0].m + ' m in one frame at ' + m.teleports[0].t.toFixed(2) + ' s', { where: sw });
      if (m.camJerks.length > 2) rep.add('fluid', 'polish', 'camera-jerk', 'the camera changes its turning speed abruptly ' + m.camJerks.length + ' times', { where: sw, numbers: m.camJerks.slice(0, 5) });
      k++;
    }
    return k;
  }
  const money = () => pg.evaluate(() => window.__tempo.save().coins);
  let outfit = null;
  try {
    await pg.evaluate(() => { const T = window.__tempo, S = T.save(); S.seenHow = true; S.settings.flyover = false; T.G.manual = true; if (S.career) { S.career.name = 'Taylor Hays'; } });
    // round 37 (Beta 1): your golfer. A distinctive outfit is saved, the page reloaded, and it must survive the reload and show
    // on you in the cutscenes (pink shirt, navy pants, orange flat bill). Skipped on builds without the locker room.
    const LOOK = { shirt: 0xEAA6B8, pants: 0x2B3550, hat: 'flat', hatCol: 0xF07A1E, shoes: 0x13221A, belt: 0x13221A, tucked: true };
    if (await pg.evaluate(() => !!window.__tempo.CUT_YOU && /look/.test(String(Object.keys(window.__tempo.save())) + (document.body.innerHTML.match(/locker|Your golfer/) ? 'look' : '')))) {
      await pg.evaluate((L) => { const S = window.__tempo.save(); S.look = L; localStorage.setItem('tempo-golf-v1', JSON.stringify(S)); }, LOOK);
      await pg.reload({ waitUntil: 'load' }); await pg.waitForFunction(() => window.__tempo && window.__tempo.G.mode === 'menu', null, { timeout: 180000 });
      const got = await pg.evaluate(() => { const T = window.__tempo; T.G.manual = true; return { look: T.save().look || null, you: T.CUT_YOU ? { shirt: T.CUT_YOU.col.shirt, pants: T.CUT_YOU.col.pants, hat: T.CUT_YOU.hat } : null }; });
      outfit = { set: LOOK, got, seen: 0, scenes: 0 };
      if (!got.look || got.look.shirt !== LOOK.shirt) rep.add('solid', 'blocker', 'outfit-not-saved', 'the golfer\'s outfit did not survive a reload', { numbers: got });
      if (!got.you || got.you.shirt !== LOOK.shirt || got.you.hat !== 'flat') rep.add('ship', 'fix', 'outfit-not-applied', 'after a reload your golfer is not wearing the saved outfit', { numbers: got });
    }
    // the tour screen as a new player sees it
    await pg.evaluate(() => { const b = document.getElementById('mTour'); b && b.click(); });
    await pg.evaluate(() => { const T = window.__tempo; T.tick(1 / 60, true); });
    const tr = await shot('tour_new'); await check('tour screen, new career', tr); rep.cap({ area: 'ui', kind: 'still', where: 'Tour screen, new career', moment: 'tour list', file: tr });
    const N = await pg.evaluate(() => window.__tempo.CAR.STOPS.length);
    const sx = o.xi('--stops');
    const stops = sx ? sx.split(',').map(Number) : o.quick ? [0, 4, 8, N - 1] : Array.from({ length: N }, (_, i) => i);
    const missCut = new Set([8]);   // one major where you play badly: the missed-cut screens
    for (const i of stops) {
      const St = await pg.evaluate((i) => { const T = window.__tempo, S = T.save(), St = T.CAR.STOPS[i]; S.career.name = S.career.name || 'Taylor Hays'; S.career.open = Math.max(S.career.open || 0, i); S.career.ev = null; return { id: St.id, event: St.event, rounds: St.rounds, level: St.level, course: St.course, win: St.win }; }, i);
      const where = St.event, tag = 's' + String(i).padStart(2, '0') + '_' + St.id;
      const m0 = await money();
      await pg.evaluate((i) => window.__tempo.startStop(i), i);
      await pg.waitForFunction(() => !window.__tempo.G.loadingCourse, null, { timeout: 180000 });
      for (let r = 0; r < 8; r++) {
        await watchScenes(where + (r ? ' round ' + (r + 1) : ''), tag + '_r' + r);
        await pg.evaluate(() => { const T = window.__tempo, G = T.G; let n = 0; while (G.mode !== 'aim' && n++ < 3000) T.tick(1 / 60, false); for (let k = 0; k < 30; k++) T.tick(1 / 60, k === 29); });
        if (r === 0) {
          const te = await shot(tag + '_tee'); await check(where + ', first tee', te); rep.cap({ area: 'courses', kind: 'still', where: where + ', first tee', moment: 'tour round, first tee with the crowd', file: te });
          const pros = await pg.evaluate(() => { const T = window.__tempo; return { cut: T.CUT.on, layer: !document.getElementById('cutLayer').hidden }; });
          if (pros.cut || pros.layer) rep.add('golf', 'fix', 'pro-during-play', 'a pro scene is showing during play', { where, img: te });
        }
        const bad = missCut.has(i);
        await pg.evaluate((bad) => { const T = window.__tempo, G = T.G; for (let k = G.scores.length; k < G.round.holes.length; k++) { T.startHole(k); G.strokes = 2; G.shot = null; const par = G.round.holes[k].par; T.finishHole(bad ? par + 2 : par - 1, false); } T.showCard(); for (let k = 0; k < 5; k++) T.tick(1 / 60, k === 4); }, bad);
        if (r === 0) { const sc = await shot(tag + '_card'); await check(where + ', scorecard', sc); rep.cap({ area: 'ui', kind: 'still', where: where + ', scorecard', moment: 'scorecard', file: sc }); }
        await pg.evaluate(() => window.__tempo.finishRound());
        await watchScenes(where + ', after round ' + (r + 1), tag + '_end' + r);
        await pg.evaluate(() => { const T = window.__tempo; for (let k = 0; k < 30; k++) T.tick(1 / 60, k === 29); });
        const res = await shot(tag + '_results' + r); await check(where + ', results after round ' + (r + 1), res);
        const rs = await pg.evaluate(() => { const T = window.__tempo, G = T.G, nx = document.getElementById('resNext'); return { next: !!G.resNext && !nx.hidden, label: nx.textContent, verdict: document.getElementById('resVerdict').textContent, shown: !document.getElementById('scrResults').hidden }; });
        rep.cap({ area: 'ui', kind: 'still', where: where + ', results after round ' + (r + 1), moment: 'results / leaderboard: ' + rs.verdict, file: res });
        if (!rs.shown) rep.add('solid', 'blocker', 'no-results', 'the results screen did not show after round ' + (r + 1), { where, img: res });
        if (rs.next && /^Round|Playoff/.test(rs.label)) { await pg.evaluate(() => window.__tempo.G.resNext()); await pg.waitForFunction(() => !window.__tempo.G.loadingCourse, null, { timeout: 180000 }); continue; }
        if (rs.next && /jacket/i.test(rs.label)) { await pg.evaluate(() => window.__tempo.G.resNext()); await watchScenes(where + ', green jacket', tag + '_jacket'); await pg.evaluate(() => { const T = window.__tempo; for (let k = 0; k < 30; k++) T.tick(1 / 60, k === 29); }); const j = await shot(tag + '_jacket_after'); await check(where + ', after the jacket', j); rep.cap({ area: 'ui', kind: 'still', where: where + ', after the green jacket', moment: 'game beaten screen', file: j }); }
        // checks once the event is over
        const m1 = await money(), st = await pg.evaluate((i) => { const S = window.__tempo.save(); return { open: S.career.open, rival: S.career.rival || null }; }, i);
        if (m1 < m0) rep.add('earn', 'fix', 'money-went-down', 'money went from $' + m0 + ' to $' + m1 + ' over the event', { where, img: res });
        if (!bad && m1 === m0) rep.add('earn', 'fix', 'no-prize-money', 'a win paid nothing', { where, img: res });
        if (!bad && i < N - 1 && st.open <= i) rep.add('earn', 'fix', 'next-stop-shut', 'winning did not open the next stop', { where, img: res });
        rep.metric('stop_' + St.id, { won: !bad, rounds: r + 1, money: [m0, m1], open: st.open, verdict: rs.verdict });
        break;
      }
      await pg.evaluate(() => { const T = window.__tempo; document.getElementById('scrResults').hidden = true; });
    }
    await pg.evaluate(() => { const T = window.__tempo; T.renderTour && T.renderTour(); for (const s of document.querySelectorAll('section[id^=scr], div[id^=scr]')) s.hidden = true; const t = document.getElementById('scrTour'); if (t) t.hidden = false; T.tick(1 / 60, true); });
    const te = await shot('tour_end'); await check('tour screen at the end', te); rep.cap({ area: 'ui', kind: 'still', where: 'Tour screen, end of the run', moment: 'tour list with stops opened', file: te });
  } catch (e) { rep.error(e.stack || e); rep.add('solid', 'blocker', 'tour-run-failed', 'the tour player could not finish: ' + String(e.message || e).slice(0, 200)); }
  if (g.errs.length) rep.add('solid', 'blocker', 'page-errors', g.errs.length + ' page errors during the tour: ' + [...new Set(g.errs)].slice(0, 3).join(' | '));
  rep.metric('scenes', scenes);
  if (outfit) { rep.metric('outfit', outfit); if (outfit.scenes && !outfit.seen) rep.add('ship', 'fix', 'outfit-not-in-scenes', 'your saved outfit (pink shirt) shows in none of the ' + outfit.scenes + ' cutscenes'); else if (outfit.scenes) rep.add('ship', 'note', 'outfit-in-scenes', 'your saved outfit shows in ' + outfit.seen + ' of ' + outfit.scenes + ' cutscenes (scenes without you excepted)'); }
  await g.close();
  rep.write();
})();
