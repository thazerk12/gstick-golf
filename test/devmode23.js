// Round 23: Developer mode. Seeds a real save, turns Developer mode on and off (on/off/on/off and a reset) through the menu's
// Settings buttons, and checks: the real save in localStorage is byte-for-byte the same after every cycle; the test save has every
// tour stop open, every Quick Play course, $1,000,000 and every ball; the marker shows only while on; jump-to-hole starts the
// chosen hole; a round in progress on the real save is still there afterwards. Usage: node test/devmode23.js [site] [save.json ...]
const path = require('path'), fs = require('fs');
const L = require('./kit/lib.js');
const site = process.argv[2] || L.REPO;
const fixtures = process.argv.slice(3).length ? process.argv.slice(3) : ['r18_1-career.json', 'r18_1-midround-real.json', null].map((f) => f && path.join(L.REPO, 'test/kit/ref/saves', f));
const fails = []; const ok = (c, m) => { console.log((c ? '  ok   ' : '  FAIL ') + m); if (!c) fails.push(m); };
(async () => {
  for (const fx of fixtures) {
    let store = null;
    if (fx) { const j = JSON.parse(fs.readFileSync(fx, 'utf8')); const v = j.store != null ? j.store : j; store = typeof v === 'string' ? v : JSON.stringify(v); }
    console.log('save: ' + (fx ? path.basename(fx) : '(new player)'));
    const g = await L.openGame(site, store ? { store } : {});
    const pg = g.pg; pg.on('dialog', (d) => d.accept());
    const st = () => pg.evaluate(() => { const T = window.__tempo, s = T.save(); return {
      dev: T.dev.on, real: localStorage.getItem(T.dev.keys.REAL_KEY), bak: localStorage.getItem(T.dev.keys.REAL_KEY + '-backup'), devSave: localStorage.getItem(T.dev.keys.DEV_SAVE), coins: s.coins, open: s.career.open,
      quick: T.CAR.quickCourses(s.career).length, balls: T.Bag.BALLS.filter((b) => T.Bag.ownsBall(s.eq, b.id)).length, nBalls: T.Bag.BALLS.length,
      badge: !document.getElementById('devBadge').hidden, box: !document.getElementById('devBox').hidden, tog: document.getElementById('tDevV').textContent,
      ver: document.getElementById('verLabel').textContent, round: s.round ? s.round.def.kind + ':' + s.round.scores.length : null, ss: s.eq && s.eq.ss, sound: s.settings.sound }; });
    const booted = () => pg.waitForFunction(() => !window.__mark && window.__tempo && window.__tempo.G.mode === 'menu' && !document.getElementById('scrMenu').hidden, null, { timeout: 180000 });
    const dismiss = async () => { await pg.waitForTimeout(400); if (await pg.evaluate(() => !document.getElementById('scrNotice').hidden)) await pg.click('#nKeep'); };
    const press = async (...ids) => { await pg.evaluate(() => { window.__mark = 1; }); for (const id of ids) { try { await pg.click(id, { timeout: 8000 }); } catch (e) { await pg.screenshot({ path: '/tmp/fail.png' }); console.log('click failed', id, await pg.evaluate(() => [...document.querySelectorAll('.screen')].filter((e) => !e.hidden).map((e) => e.id).join(',') + ' mode=' + window.__tempo.G.mode + ' mark=' + window.__mark)); throw e; } } await booted(); await dismiss(); };
    const flip = () => press('#mSet', '#tDev');
    await dismiss(); const a = await st(); const R1 = a.real, BK = a.bak;
    ok(!a.dev && !a.badge && !a.box && a.tog === 'Off', 'off at start: no marker, no test tools');
    await flip(); const b = await st();
    ok(b.dev && b.badge && b.box && b.tog === 'On' && /DEV/.test(b.ver), 'on: marker, test tools, version label says DEV');
    ok(b.coins >= 1e6 && b.open === 15 && b.quick === 16 && b.balls === b.nBalls, 'on: $' + b.coins + ', stop ' + b.open + ', ' + b.quick + ' Quick Play courses, ' + b.balls + '/' + b.nBalls + ' balls');
    ok(b.real === R1, 'on: real save untouched');
    ok(b.round === null, 'on: test save starts with no round in progress');
    // play in dev: swing speed, jump to Augusta hole 12, a few shots' worth of state, buy a club
    await pg.click('#mSet'); await pg.click('#tDevSS'); const ss1 = (await st()).ss;
    await pg.selectOption('#dvCourse', { label: 'Augusta National' }).catch(async () => { const v = await pg.evaluate(() => [...document.querySelectorAll('#dvCourse option')].pop().value); await pg.selectOption('#dvCourse', v); });
    await pg.selectOption('#dvHole', '12'); await pg.click('#dvGo');
    await pg.waitForTimeout(800); if (await pg.evaluate(() => !document.getElementById('scrHow').hidden)) await pg.click('#howGo');
    await pg.waitForFunction(() => window.__tempo.G.hole && !window.__tempo.G.loadingCourse && window.__tempo.G.mode !== 'menu', null, { timeout: 180000 });
    const jumped = await pg.evaluate(() => { const T = window.__tempo; return { hole: T.holeNo(T.G.holeIdx), n: T.G.round.holes.length, kind: T.G.def.kind, course: T.E.COURSES[T.G.def.course].name }; });
    ok(jumped.hole === 12 && jumped.n === 7 && jumped.kind === 'quick', 'jump: ' + jumped.course + ' hole ' + jumped.hole + ', ' + jumped.n + ' holes to play');
    await pg.evaluate(() => { const T = window.__tempo, s = T.save(); s.coins -= 12345; });
    await pg.evaluate(() => { window.__tempo.G.paused = false; window.__tempo.G.round = null; }); await pg.evaluate(() => { document.getElementById('tSound').click(); document.getElementById('tSound').click(); });   // persists the test save
    const c = await st(); ok(c.real === R1, 'playing in dev: real save untouched'); ok(ss1 !== b.ss && c.ss === ss1, 'swing speed changed ' + b.ss + ' -> ' + ss1); ok(JSON.parse(c.devSave).coins === 1e6 - 12345, 'test save written while playing (' + JSON.parse(c.devSave).coins + ')');
    await pg.evaluate(() => { window.__mark = 1; }); await pg.reload(); await booted();
    await flip(); const d = await st();
    ok(!d.dev && !d.badge && !d.box && d.real === R1 && d.coins === a.coins && d.open === a.open && d.round === a.round && d.ss === a.ss, 'off: back to the real career exactly ($' + d.coins + ', stop ' + d.open + ', round ' + d.round + ')');
    await flip(); const e = await st();
    ok(e.dev && e.real === R1 && e.round !== null && e.ss === ss1, 'on again: the test save kept its own round and swing speed; real untouched');
    await press('#mSet', '#tDevReset');
    const f = await st(); ok(f.dev && f.round === null && f.coins >= 1e6 && f.real === R1, 'reset test save: fresh copy, real untouched');
    await flip(); const h = await st(); ok(!h.dev && h.real === R1 && h.bak === BK && h.coins === a.coins, 'off again: real career (and its backup) exactly as before');
    // a broken test save: turning on still works and starts a fresh copy
    await pg.evaluate((k) => localStorage.setItem(k, '{broken'), 'gstick-dev-save-v1');
    await flip(); const k = await st(); ok(k.dev && k.coins >= 1e6 && k.open === 15 && k.real === R1, 'broken test save: on starts a fresh copy');
    await flip(); const m = await st(); ok(!m.dev && m.real === R1 && m.bak === BK, 'off: real still untouched');
    ok(!g.errs.length, 'no page errors' + (g.errs.length ? ': ' + g.errs.slice(0, 3).join(' | ') : ''));
    await g.close();
  }
  console.log(fails.length ? fails.length + ' FAILED' : 'all passed'); process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
