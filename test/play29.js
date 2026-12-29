// Round 29 play fixes, in the browser: (3) the results after round 1 of a 4-round event say "1st" (not "1"), ties stay "T3";
// (4) a Developer-mode jump to a hole starts that hole with no course flyover; (8) the DEV MODE tag: on the menu, not in play,
// not in a cutscene, not on a screen with a wooden header. node test/play29.js [site]
'use strict';
const L = require('./kit/lib.js');
const site = process.argv[2] || L.REPO;
const fails = []; const ok = (c, m, v) => { console.log((c ? 'ok   ' : 'FAIL ') + m + (v !== undefined ? '  ' + JSON.stringify(v) : '')); if (!c) fails.push(m); };
(async () => {
  const g = await L.openGame(site, {}), pg = g.pg; pg.on('dialog', (d) => d.accept());
  await pg.waitForTimeout(400);
  await pg.evaluate(() => { const n = document.getElementById('scrNotice'); if (!n.hidden) document.getElementById('nKeep').click(); });
  await pg.evaluate(() => { window.__pre = 1; document.getElementById('mSet').click(); document.getElementById('tDev').click(); });
  await pg.waitForFunction(() => !window.__pre && window.__tempo && window.__tempo.G.mode === 'menu' && window.__tempo.dev.on, null, { timeout: 180000 });
  await pg.evaluate(() => { const T = window.__tempo, S = T.save(); S.seenHow = true; const n = document.getElementById('scrNotice'); if (!n.hidden) document.getElementById('nKeep').click(); });
  await pg.waitForTimeout(300);
  const tag = () => pg.evaluate(() => !document.getElementById('devBadge').hidden);
  ok(await tag(), 'DEV MODE tag on the main menu');
  await pg.evaluate(() => document.getElementById('mTour').click()); await pg.waitForTimeout(300);
  ok(!(await tag()), 'no tag on the tour (wooden header)');
  await pg.evaluate(() => { for (const s of document.querySelectorAll('[id^="scr"]')) s.hidden = s.id !== 'scrMenu'; }); await pg.waitForTimeout(300);
  // (3) The Masters round 1: finish it with a low score
  await pg.evaluate(() => { const T = window.__tempo, S = T.save(); S.career.ev = null; T.startStop(T.CAR.stopIdx('masters')); });
  await pg.waitForFunction(() => window.__tempo.CUT.on, null, { timeout: 60000 }).catch(() => {});
  await pg.waitForTimeout(300);
  ok(!(await tag()), 'no tag in a cutscene');
  await pg.waitForFunction(() => !window.__tempo.CUT.on && window.__tempo.G.mode === 'aim', null, { timeout: 120000 }).catch(() => {});
  await pg.waitForTimeout(300);
  ok(!(await tag()), 'no tag in play', await pg.evaluate(() => window.__tempo.G.mode));
  const v = await pg.evaluate(() => {
    const T = window.__tempo, G = T.G; G.manual = true;
    for (let k = G.holeIdx; k < G.round.holes.length; k++) { T.startHole(k); G.strokes = 3; G.shot = null; T.finishHole(G.round.holes[k].par - 2, false); }
    T.showCard(); document.getElementById('cardNext') && 0; T.careerRoundDone(); let n = 0; while (T.CUT.on && n++ < 2000) T.tick(1 / 60, false);
    return document.getElementById('resVerdict').textContent;
  });
  ok(/^You’re (\d+(st|nd|rd|th)|T\d+) at /.test(v), 'round 1 verdict names the place as 1st / T3', v);
  // (4) a dev jump to Old Course 17
  await pg.evaluate(() => { const T = window.__tempo; T.G.manual = false; for (const s of document.querySelectorAll('[id^="scr"]')) s.hidden = s.id !== 'scrMenu'; T.save().round = null; T.G.mode = 'menu'; });
  const jump = await pg.evaluate(async () => {
    const sel = document.getElementById('dvCourse'), opt = [...sel.options].find((o) => /Old Course/.test(o.textContent)); sel.value = opt.value; sel.dispatchEvent(new Event('change'));
    document.getElementById('dvHole').value = '17'; document.getElementById('dvGo').click();
    const t0 = performance.now(), modes = new Set();
    while (performance.now() - t0 < 60000) { const G = window.__tempo.G; if (G.mode) modes.add(G.mode); if (G.hole && !G.loadingCourse && (G.mode === 'intro' || G.mode === 'aim')) break; await new Promise((r) => setTimeout(r, 50)); }
    const T = window.__tempo; return { hole: T.holeNo(T.G.holeIdx), mode: T.G.mode, modes: [...modes], fly: T.G.flyPending };
  });
  ok(jump.hole === 17 && jump.modes.indexOf('flyover') < 0, 'dev jump to Old Course 17: straight to the hole, no flyover', jump);
  ok(!g.errs.length, 'no page errors', g.errs.slice(0, 3));
  await g.close();
  console.log(fails.length ? fails.length + ' FAILED' : 'all passed'); process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
