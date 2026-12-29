// Round 29 bug sweep (QA only, fixes nothing). Plays the built site (index.html) over http in headless Chrome with the game's own
// test hooks (window.__tempo, G.manual + tick on a simulated clock), and records every page error, console.error (with stack),
// unhandled rejection, stuck state (a mode that doesn't change for 40 s of game time), NaN ball, and ball resting off the ground.
//   node test/rig29/sweep.js --part a --courses augusta,pebble-beach [--out DIR]   Quick Play: flyover, holes 1-3 by bot shots, hole 18
//   node test/rig29/sweep.js --part b    menus and screens
//   node test/rig29/sweep.js --part c    Developer mode: every stop's first tee + cutscenes, walk-off, green jacket, Mark it, real save kept
//   node test/rig29/sweep.js --part d    a short career from a fresh save with Developer mode off: event 1, results, reload, Continue
// env PW, CHROME as test/kit. Writes <out>/<part>[-tag].json and pictures.
'use strict';
const path = require('path'), fs = require('fs');
const K = require('../kit/lib.js');
const A = process.argv.slice(2), arg = (k, d) => { const i = A.indexOf(k); return i >= 0 ? A[i + 1] : d; };
const PART = arg('--part', 'a'), OUT = path.resolve(arg('--out', '/mnt/project-files/gstick-golf/round-29/sweep')), SITE = path.resolve(arg('--site', K.REPO));
const ONLY = arg('--courses', null), TAG = arg('--tag', ONLY ? ONLY.split(',')[0] : '');
const DRAW = +arg('--draw', 12);   // draw every Nth frame (swiftshader is slow); every frame still updates
fs.mkdirSync(path.join(OUT, 'img'), { recursive: true });
const LOG = { part: PART, started: new Date().toISOString(), build: K.buildInfo(SITE), findings: [], runs: [], pageErrors: [] };
const logFile = path.join(OUT, 'part-' + PART + (TAG ? '-' + TAG : '') + '.json');
const save = () => fs.writeFileSync(logFile, JSON.stringify(LOG, null, 1));
const find = (sev, id, what, extra) => { const f = Object.assign({ sev, id, what }, extra || {}); LOG.findings.push(f); console.log('  FIND ' + sev + ' ' + id + ': ' + what); save(); return f; };
const say = (...a) => console.log(...a);

// runs in the page before the game: errors with stacks, rejections, a simulated clock
const INIT = () => {
  const S = window.__sw = { errs: [], rej: [] };
  const ce = console.error.bind(console);
  console.error = function (...a) { try { const T = window.__tempo; S.errs.push({ kind: 'console.error', mode: T && T.G && T.G.mode, msg: a.map((x) => (x && x.stack) ? x.stack : String(x)).join(' ') }); } catch (e) { /* */ } return ce(...a); };
  window.addEventListener('error', (e) => { S.errs.push({ kind: 'error', msg: (e.error && e.error.stack) || e.message + ' @' + e.filename + ':' + e.lineno }); });
  window.addEventListener('unhandledrejection', (e) => { S.rej.push(String((e.reason && e.reason.stack) || e.reason)); S.errs.push({ kind: 'unhandledrejection', msg: String((e.reason && e.reason.stack) || e.reason) }); });
  const real = performance.now.bind(performance); window.__sim = { on: false, t: 0 }; performance.now = () => (window.__sim.on ? window.__sim.t : real());
  window.__realNow = real;
};

// in-page player: steps frames, shoots at address, watches for stuck modes and bad ball states
const HELP = () => {
  const T = window.__tempo, G = T.G, E = T.E, S = window.__sw;
  const gauss = () => { let u = 0; while (!u) u = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * Math.random()); };
  S.manual = (on) => { G.manual = on; if (on) { window.__sim.t = window.__realNow(); window.__sim.on = true; } else window.__sim.on = false; };
  S.where = () => ({ mode: G.mode, hole: G.holeIdx != null ? G.holeIdx + 1 : null, course: G.def ? E.COURSES[G.def.course].key : null, kind: G.def && G.def.kind, strokes: G.strokes, scores: G.scores ? G.scores.slice() : null, ball: G.ball ? [+G.ball.x.toFixed(2), +G.ball.y.toFixed(2), +G.ball.z.toFixed(2), G.ball.state] : null, lie: G.lie, club: G.club, paused: G.paused, cut: T.CUT.on ? T.CUT.kind : null, screens: [...document.querySelectorAll('.screen')].filter((e) => !e.hidden).map((e) => e.id) });
  S.shoot = (sd) => {
    const h = G.hole, b = G.ball, c = E.CLUBS[G.club], out = { club: c.id || c.name, lie: G.lie };
    const gh = h.height(b.x, b.z); out.dy = +(b.y - gh - E.BALL_R).toFixed(3);
    const d = Math.hypot(h.pin.x - b.x, h.pin.z - b.z); out.d = +d.toFixed(1);
    if (c.putter) { G.aim = Math.atan2(h.pin.x - b.x, h.pin.z - b.z); out.pw = T.puttPull ? T.puttPull(d + 0.35) : 0.5; T.takeShot(out.pw, gauss() * 0.03, 1); }
    else { let lo = 0.05, hi = 1; for (let k = 0; k < 22; k++) { const m = (lo + hi) / 2; if (T.pullCarry(m) < d * 0.9) lo = m; else hi = m; } out.pw = +hi.toFixed(3); T.takeShot(hi, gauss() * (sd || 0.08), 1); }
    return out;
  };
  // visible text that reads NaN / undefined / Infinity / [object (a broken label)
  S.badSeen = S.badSeen || {};
  S.badText = () => { const out = []; const t = document.body.innerText || ''; const re = /[^\n]{0,40}\b(NaN|undefined|Infinity|\[object \w+\]|null)\b[^\n]{0,40}/g; let m; while ((m = re.exec(t))) { if (!S.badSeen[m[0]]) { S.badSeen[m[0]] = 1; out.push(m[0]); } } return out; };
  // run: { maxS, until (fn source), play, cards (click cardNext while holes < cardsUpTo), drawEvery, stuckS }
  S.run = (o) => {
    const until = o.until ? new Function('T', 'G', 'return (' + o.until + ')') : null;
    const R = { frames: 0, shots: [], anomalies: [], modes: [], errsBefore: S.errs.length, end: null };
    let lastMode = G.mode, modeT = 0, aimT = 0, n = Math.round((o.maxS || 60) * 60);
    const stuckS = o.stuckS || 40;
    for (let i = 0; i < n; i++) {
      if (until && until(T, G)) { R.end = 'until'; break; }
      if (o.play && G.mode === 'aim' && !G.paused && !T.CUT.on) {
        aimT += 1 / 60;
        if (aimT > 0.6) {
          aimT = 0;
          try { const s = S.shoot(o.sd); s.hole = G.holeIdx + 1; s.stroke = G.strokes; R.shots.push(s);
            if (Math.abs(s.dy) > 0.03) R.anomalies.push({ id: 'rest-off-ground', at: S.where(), dy: s.dy }); }
          catch (e) { R.anomalies.push({ id: 'shot-threw', msg: e.stack, at: S.where() }); }
        }
      } else aimT = 0;
      if (o.cards && G.mode === 'card' && !document.getElementById('scrCard').hidden && G.scores.length < (o.cardsUpTo || 99)) { document.getElementById('cardNext').click(); }
      window.__sim.t += 1000 / 60;
      try { T.tick(1 / 60, !!o.drawEvery && i % o.drawEvery === 0); } catch (e) { R.anomalies.push({ id: 'tick-threw', msg: e.stack, at: S.where() }); }
      R.frames++;
      if (R.frames % 120 === 0) { const bt = S.badText(); for (const x of bt) R.anomalies.push({ id: 'bad-text', text: x, at: S.where() }); }
      if (G.mode !== lastMode) { R.modes.push(lastMode + '>' + G.mode + '@' + (R.frames / 60).toFixed(1)); lastMode = G.mode; modeT = 0; } else modeT += 1 / 60;
      if (modeT > stuckS && !['menu', 'card', 'aim'].includes(G.mode)) { R.anomalies.push({ id: 'stuck', at: S.where(), seconds: stuckS, timer: G.timer, fly: T.fly && T.fly.on, cut: T.CUT.on, cutT: T.CUT.t, bubHold: G.crowdCam ? 'crowdCam' : null }); R.end = 'stuck'; break; }
      if (G.mode === 'aim' && modeT > stuckS && o.play) { R.anomalies.push({ id: 'stuck-aim', at: S.where() }); R.end = 'stuck'; break; }
      const b = G.ball; if (b && !isFinite(b.x + b.y + b.z)) { R.anomalies.push({ id: 'nan-ball', at: S.where() }); R.end = 'nan'; break; }
      if (G.mode === 'flight' && b && b.state === 'air' && b.y < G.hole.height(b.x, b.z) - 0.5) { if (!R._under) { R._under = 1; R.anomalies.push({ id: 'ball-under-ground-in-flight', at: S.where() }); } }
    }
    if (!R.end) R.end = 'max';
    R.errs = S.errs.slice(R.errsBefore); R.where = S.where(); delete R._under;
    if (R.modes.length > 60) R.modes = R.modes.slice(0, 20).concat(['...'], R.modes.slice(-30));
    return R;
  };
};

async function open(opts) {
  opts = opts || {};
  const g = await K.openGame(SITE, Object.assign({ dpr: 1, init: INIT }, opts));
  g.pg.on('dialog', (d) => { (g.dialogs = g.dialogs || []).push(d.message()); d.accept(); });
  g.pg.on('pageerror', (e) => LOG.pageErrors.push({ part: PART, msg: e.stack || e.message }));
  await g.pg.evaluate(HELP);
  await dismiss(g.pg);
  return g;
}
async function dismiss(pg) {
  await pg.waitForTimeout(300);
  await pg.evaluate(() => { const n = document.getElementById('scrNotice'); if (n && !n.hidden) document.getElementById('nKeep').click(); });
}
const run = (pg, o) => pg.evaluate((o) => window.__sw.run(o), o);
const where = (pg) => pg.evaluate(() => window.__sw.where());
async function textCheck(pg, label) { const bt = await pg.evaluate(() => window.__sw.badText()); for (const x of bt) find('med', 'bad-text', label + ': visible text "' + x + '"', { img: await shot(pg, 'badtext-' + label.replace(/\W/g, ''), true) }); }
async function shot(pg, name, full) {
  const p = path.join(OUT, 'img', name + '.png'); let ok = null;
  try {   // the 3D view straight off the canvas (reliable under load); full: also the page with its HTML screens (slow under load)
    const url = await pg.evaluate(() => { const T = window.__tempo; try { T.tick(1 / 60, true); } catch (e) { /* */ } try { return T.renderer.domElement.toDataURL('image/png'); } catch (e) { return null; } });
    if (url && url.length > 2000) { fs.writeFileSync(p.replace(/\.png$/, '.3d.png'), Buffer.from(url.split(',')[1], 'base64')); ok = path.relative(OUT, p.replace(/\.png$/, '.3d.png')); }
  } catch (e) { /* */ }
  if (full) { try { await pg.screenshot({ path: p, timeout: 45000 }); ok = path.relative(OUT, p); } catch (e) { console.log('  page shot failed ' + name + ': ' + e.message.split('\n')[0]); } }
  return ok;
}
async function report(pg, label, R, extra) {
  LOG.runs.push(Object.assign({ label, frames: R.frames, end: R.end, shots: R.shots.length, shotList: R.shots.map((x) => [x.hole, x.stroke, x.club, x.lie, x.d, x.pw, x.dy]), modes: R.modes, where: R.where, anomalies: R.anomalies, errs: R.errs }, extra || {}));
  for (const a of R.anomalies) {
    const img = await shot(pg, (label + '-' + a.id).replace(/[^a-z0-9-]+/gi, '_'), true);
    find(a.id === 'rest-off-ground' || a.id === 'bad-text' ? 'med' : 'high', a.id, label + ': ' + a.id + (a.text ? ' "' + a.text + '"' : '') + ' ' + JSON.stringify(a.at || {}) + (a.msg ? ' ' + a.msg.split('\n').slice(0, 4).join(' | ') : '') + (a.dy != null ? ' dy=' + a.dy : ''), { img, anomaly: a });
  }
  for (const e of R.errs) find('high', 'js-error', label + ': ' + e.kind + ' in mode ' + e.mode + ': ' + e.msg.split('\n').slice(0, 6).join(' | '), { stack: e.msg });
  save();
}

// ---------------- part a: Quick Play on every real course ----------------
async function partA() {
  const E = K.engine(SITE); const list = K.courseList(E, ONLY ? ONLY.split(',') : null).filter((c) => c.real);
  const { chromium } = require(K.PW);
  const br = await chromium.launch({ executablePath: K.CHROME, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  for (const c of list) {
    const t0 = Date.now(); say('course ' + c.key);
    let g;
    try {
      g = await open({ br });
      const pg = g.pg;
      await pg.evaluate((ci) => { const T = window.__tempo; T.save().seenHow = true; window.__sw.manual(true); T.startRound(T.quickDef(ci)); }, c.idx);
      await pg.waitForFunction(() => !window.__tempo.G.loadingCourse, null, { timeout: 180000 });
      const st0 = await where(pg);
      // the flyover and hole 1's intro, drawn every frame for a stretch (the choppy bits are in drawing)
      let R = await run(pg, { maxS: 120, until: "G.mode === 'aim'", drawEvery: DRAW });
      await report(pg, c.key + ' flyover+intro', R, { start: st0 });
      if (R.end !== 'until') { await shot(pg, c.key + '-flyover-end'); }
      await shot(pg, c.key + '-h1-address');
      // holes 1-3 by bot shots
      R = await run(pg, { maxS: 900, play: true, cards: true, cardsUpTo: 3, drawEvery: DRAW * 2, until: "G.scores.length >= 3 && G.mode === 'card'" });
      await report(pg, c.key + ' holes 1-3', R, { scores: R.where.scores });
      say('  holes 1-3: ' + R.end + ' scores ' + JSON.stringify(R.where.scores) + ' shots ' + R.shots.length);
      await shot(pg, c.key + '-h3-card');
      // the last hole, as a resumed round (Continue's path), then finish: card -> results
      const nH = await pg.evaluate(() => window.__tempo.G.round.holes.length);
      await pg.evaluate((n) => { const T = window.__tempo, G = T.G; const sc = G.scores.slice(); while (sc.length < n - 1) sc.push(4); T.startRound(G.def, sc); }, nH);
      R = await run(pg, { maxS: 400, play: true, drawEvery: DRAW * 2, until: "G.mode === 'card'" });
      await report(pg, c.key + ' hole ' + nH, R, { scores: R.where.scores });
      const card = await pg.evaluate(() => ({ shown: !document.getElementById('scrCard').hidden, next: document.getElementById('cardNext').textContent }));
      if (!card.shown) find('high', 'no-card', c.key + ': last hole ended without the card (' + JSON.stringify(R.where) + ')');
      await pg.evaluate(() => document.getElementById('cardNext').click());
      R = await run(pg, { maxS: 20, drawEvery: 10 });
      const res = await pg.evaluate(() => ({ results: !document.getElementById('scrResults').hidden, rel: document.getElementById('resRel').textContent, verdict: document.getElementById('resVerdict').textContent, round: window.__tempo.save().round, mode: window.__tempo.G.mode }));
      await report(pg, c.key + ' finish', R, { results: res });
      if (!res.results) find('high', 'no-results', c.key + ': Finish round did not show results ' + JSON.stringify(res));
      if (res.round) find('med', 'round-left-in-save', c.key + ': save.round still set after the round finished ' + JSON.stringify(res.round).slice(0, 200));
      await shot(pg, c.key + '-results');
      await pg.evaluate(() => document.getElementById('resMenu').click()); await pg.waitForTimeout(300);
      const back = await where(pg);
      if (back.mode !== 'menu' || !back.screens.includes('scrMenu')) find('med', 'results-menu', c.key + ': Menu from results did not return to the menu ' + JSON.stringify(back));
      LOG.runs.push({ label: c.key + ' done', secs: Math.round((Date.now() - t0) / 1000), card, res, back });
    } catch (e) { find('high', 'harness', c.key + ': ' + (e.stack || e).toString().split('\n').slice(0, 3).join(' | ')); if (g) await shot(g.pg, c.key + '-harness'); }
    if (g) { for (const e of g.errs) if (!LOG.pageErrors.some((p) => p.msg.includes(e))) LOG.pageErrors.push({ part: 'a', course: c.key, msg: e }); await g.close(); }
    save(); say('  ' + Math.round((Date.now() - t0) / 1000) + ' s');
  }
  await br.close();
}

// ---------------- part b: menus and screens ----------------
async function partB() {
  const FX = path.join(K.REPO, 'test/kit/ref/saves/r18_1-career.json');
  const store = (() => { const j = JSON.parse(fs.readFileSync(FX, 'utf8')); const v = j.store != null ? j.store : j; return typeof v === 'string' ? v : JSON.stringify(v); })();
  for (const [nm, opts] of [['fresh', {}], ['career-save', { store }]]) {
    const g = await open(opts), pg = g.pg; say('menus: ' + nm);
    const vis = () => pg.evaluate(() => [...document.querySelectorAll('.screen')].filter((e) => !e.hidden).map((e) => e.id));
    const click = async (sel, label) => {
      const before = await pg.evaluate(() => window.__sw.errs.length);
      try { await pg.click(sel, { timeout: 12000 }); } catch (e) {
        const why = e.message.split('\n').filter((l) => /intercept|not visible|not stable|outside|disabled|detached/.test(l)).slice(-2).join(' / ');
        const st = await pg.evaluate((s) => { const el = document.querySelector(s); if (!el) return 'missing'; const r = el.getBoundingClientRect(); return { hidden: el.hidden || el.closest('[hidden]') ? true : false, r: [r.x, r.y, r.width, r.height] }; }, sel);
        find(st === 'missing' ? 'med' : 'low', 'not-clickable', nm + ': ' + label + ' (' + sel + ') could not be clicked: ' + JSON.stringify(st) + ' ' + e.message.split('\n')[0], { img: await shot(pg, nm + '-noclick-' + sel.replace(/\W/g, ''), true) });
        await pg.evaluate((s) => { const el = document.querySelector(s); if (el) el.click(); }, sel);
      }
      await pg.waitForTimeout(250);
      const errs = await pg.evaluate((n) => window.__sw.errs.slice(n), before);
      for (const e of errs) find('high', 'js-error', nm + ': after ' + label + ': ' + e.kind + ': ' + e.msg.split('\n').slice(0, 6).join(' | '), { stack: e.msg });
      return vis();
    };
    const steps = [];
    const S = async (sel, label, expect) => { const v = await click(sel, label); steps.push({ label, sel, visible: v }); await textCheck(pg, nm + ' ' + label); if (expect && !v.includes(expect)) find('med', 'wrong-screen', nm + ': ' + label + ' -> ' + v.join(',') + ' (expected ' + expect + ')', { img: await shot(pg, nm + '-wrong-' + label.replace(/\W/g, ''), true) }); else if (expect) await shot(pg, nm + '-' + label.replace(/\W/g, '')); };
    await S('#mTour', 'Tour', 'scrTour');
    await pg.evaluate(() => { const b = document.querySelector('#tourList .tr-stop'); if (b) b.click(); }); await pg.waitForTimeout(200); await shot(pg, nm + '-stop1');
    await S('#tBack', 'Tour back (stop)', 'scrTour'); await S('#tBack', 'Tour back', 'scrMenu');
    await S('#mQuick', 'Quick Play', 'scrCourses'); await S('#qBack', 'Quick back', 'scrMenu');
    await S('#mShop', 'Pro Shop', 'scrShop');
    // every category and the first card of each
    const cats = await pg.evaluate(() => [...document.querySelectorAll('#shopCats > *')].map((e) => e.textContent));
    for (let k = 0; k < cats.length; k++) {
      await pg.evaluate((k) => document.querySelectorAll('#shopCats > *')[k].click(), k); await pg.waitForTimeout(150);
      const n = await pg.evaluate(() => document.querySelectorAll('#shopList .citem').length);
      if (n) { await pg.evaluate(() => document.querySelector('#shopList .citem').click()); await pg.waitForTimeout(150); await textCheck(pg, nm + ' shop card ' + k); await shot(pg, nm + '-shop-' + k); await pg.evaluate(() => document.getElementById('sBack').click()); await pg.waitForTimeout(150); }
      steps.push({ label: 'shop cat ' + cats[k], items: n });
    }
    const errsShop = await pg.evaluate(() => window.__sw.errs.slice());
    await S('#sBack', 'Shop back', null); { const v = await vis(); if (!v.includes('scrMenu')) await S('#sBack', 'Shop back 2', 'scrMenu'); }
    await S('#mBag', 'My Bag', 'scrBag');
    await pg.evaluate(() => { const r = document.querySelector('#bagList > :not(.empty)'); if (r) r.click(); }); await pg.waitForTimeout(200); await shot(pg, nm + '-bag-club');
    await S('#bBack', 'Bag back', null); { const v = await vis(); if (!v.includes('scrMenu')) await S('#bBack', 'Bag back 2', 'scrMenu'); }
    await S('#mTrophies', 'Trophies', 'scrTrophy'); await S('#yBack', 'Trophy back', 'scrMenu');
    await S('#mHow', 'How to play', 'scrHow'); await S('#howBack', 'How back', 'scrMenu');
    await click('#mSet', 'Settings'); await shot(pg, nm + '-settings');
    for (const t of ['#tSound', '#tSound', '#tUnits', '#tUnits', '#tGuide', '#tGuide']) await click(t, t);
    const gfx = [];
    for (let k = 0; k < 3; k++) { await click('#tGfx', 'Graphics'); gfx.push(await pg.evaluate(() => ({ label: document.getElementById('tGfxV').textContent, set: window.__tempo.save().settings.gfx, dpr: window.__tempo.renderer.getPixelRatio(), size: window.__tempo.size() }))); }
    steps.push({ label: 'graphics cycle', gfx });
    if (new Set(gfx.map((x) => x.label)).size < 3) find('med', 'gfx-cycle', nm + ': Graphics did not cycle through 3 settings ' + JSON.stringify(gfx));
    await click('#tName', 'Your name'); await shot(pg, nm + '-namebox'); await click('#tName', 'Your name (close)');
    await click('#mSetClose', 'Settings close');
    // a round: the pause menu and everything in it, the scorecard from pause, How from pause, quit
    await pg.evaluate(() => { const T = window.__tempo; T.save().seenHow = true; window.__sw.manual(true); const ci = T.E.COURSES.findIndex((c) => c.key === 'little-course'); T.startRound(T.quickDef(ci)); });
    await pg.waitForFunction(() => !window.__tempo.G.loadingCourse, null, { timeout: 120000 });
    let R = await run(pg, { maxS: 90, until: "G.mode === 'aim'", drawEvery: 30 }); await report(pg, nm + ' little-course start', R);
    await pg.evaluate(() => window.__sw.manual(false)); await pg.waitForTimeout(500);
    await S('#btnPause', 'Pause', 'scrPause'); await shot(pg, nm + '-pause');
    for (const t of ['#pSound', '#pSound', '#pGuide', '#pGuide', '#pPerf', '#pPerf', '#pCrowd', '#pCrowd', '#pCrowd', '#pChat', '#pChat', '#pScen', '#pScen', '#pFly', '#pFly']) await click(t, 'pause ' + t);
    const pg3 = []; for (let k = 0; k < 3; k++) { await click('#pGfx', 'pause Graphics'); pg3.push(await pg.evaluate(() => document.getElementById('pGfxV').textContent)); }
    steps.push({ label: 'pause gfx', pg3 });
    await S('#pCard', 'Pause scorecard', 'scrCard'); await shot(pg, nm + '-pause-card');
    await S('#cardNext', 'Card back to pause', 'scrPause');
    await S('#pHow', 'Pause How', 'scrHow'); await S('#howBack', 'How back to pause', 'scrPause');
    await S('#pResume', 'Resume', null);
    let v = await vis(); const resumed = await where(pg); steps.push({ label: 'resumed', resumed });
    if (resumed.paused || v.includes('scrPause')) find('med', 'resume', nm + ': Resume left the game paused ' + JSON.stringify(resumed));
    // the other HUD buttons
    for (const b of ['#btnCam', '#btnCam', '#btnCam', '#btnMap', '#btnMap', '#btnLook', '#btnLook']) { await click(b, b); }
    await pg.waitForTimeout(600); await shot(pg, nm + '-after-hud-buttons');
    await S('#btnPause', 'Pause again', 'scrPause'); await S('#pQuit', 'Quit (arm)', null); await S('#pQuit', 'Quit (confirm)', null);
    v = await vis(); steps.push({ label: 'after quit', v, w: await where(pg) });
    if (!v.includes('scrMenu')) find('med', 'quit', nm + ': Quit did not reach the menu: ' + v.join(','));
    const cont = await pg.evaluate(() => ({ shown: !document.getElementById('mContinue').hidden, sub: document.getElementById('mContinueSub').textContent }));
    steps.push({ label: 'continue button', cont });
    // the driving range from Quick Play
    await S('#mQuick', 'Quick Play 2', 'scrCourses');
    await pg.evaluate(() => { const b = document.querySelector('#courseList .qp-range .qp-go'); if (b) b.click(); }); await pg.waitForTimeout(400);
    await pg.evaluate(() => window.__sw.manual(true));
    R = await run(pg, { maxS: 60, play: true, drawEvery: 30, until: "window.__sw.__n = (window.__sw.__n||0), false" }); await report(pg, nm + ' range', R);
    await shot(pg, nm + '-range');
    await pg.evaluate(() => window.__sw.manual(false));
    steps.push({ label: 'range', where: await where(pg), shots: R.shots.length });
    await S('#btnPause', 'Range pause', null); await shot(pg, nm + '-range-pause');
    v = await vis(); if (v.includes('scrPause')) { await S('#pQuit', 'Range quit (arm)', null); await S('#pQuit', 'Range quit', null); }
    v = await vis(); if (v.includes('scrRange')) { await shot(pg, nm + '-range-sheet'); await S('#rgDone', 'Range done', null); }
    steps.push({ label: 'after range', v: await vis(), w: await where(pg) });
    LOG.runs.push({ label: 'menus ' + nm, steps, errsShop: errsShop.length, dialogs: g.dialogs || [] });
    for (const e of g.errs) LOG.pageErrors.push({ part: 'b', save: nm, msg: e });
    save(); await g.close();
  }
}

// ---------------- part c: Developer mode ----------------
async function partC() {
  const FX = path.join(K.REPO, 'test/kit/ref/saves/r18_1-career.json');
  const store = (() => { const j = JSON.parse(fs.readFileSync(FX, 'utf8')); const v = j.store != null ? j.store : j; return typeof v === 'string' ? v : JSON.stringify(v); })();
  const g = await open({ store }), pg = g.pg;
  const real0 = await pg.evaluate(() => localStorage.getItem('tempo-golf-v1'));
  const bak0 = await pg.evaluate(() => localStorage.getItem('tempo-golf-v1-backup'));
  await pg.click('#mSet'); await pg.click('#tDev'); await pg.waitForTimeout(500); await dismiss(pg);
  await pg.evaluate(HELP);
  const on = await pg.evaluate(() => ({ dev: window.__tempo.dev.on, open: window.__tempo.save().career.open }));
  say('dev on ' + JSON.stringify(on));
  if (!on.dev) find('high', 'dev-on', 'Developer mode did not turn on from Settings');
  await pg.evaluate(() => { const b = document.getElementById('mSetClose'); if (b) b.click(); });
  const nStops = await pg.evaluate(() => window.__tempo.CAR.STOPS.length);
  const cuts = [];
  for (let i = 0; i < nStops; i++) {
    const id = await pg.evaluate((i) => window.__tempo.CAR.STOPS[i].id, i); say('stop ' + i + ' ' + id);
    try {
      await pg.evaluate((i) => { const T = window.__tempo, s = T.save(); s.seenHow = true; if (!s.career.name) s.career.name = 'Taylor Hays'; s.career.ev = null; s.round = null; window.__sw.manual(true); T.startStop(i); }, i);
      await pg.waitForFunction(() => !window.__tempo.G.loadingCourse, null, { timeout: 180000 });
      // watch the cutscenes on the first tee, noting each kind/speaker
      const seen = await pg.evaluate(() => { const T = window.__tempo, G = T.G, seen = []; let last = null; for (let k = 0; k < 60 * 60 && G.mode !== 'aim'; k++) { window.__sim.t += 1000 / 60; T.tick(1 / 60, k % 15 === 0); const w = T.CUT.on ? T.CUT.kind + ':' + document.getElementById('cutSayW').textContent : null; if (w && w !== last) seen.push(w + '@' + (k / 60).toFixed(1)); last = w; } return { seen, mode: G.mode, hole: G.holeIdx + 1 }; });
      cuts.push({ i, id, seen: seen.seen, mode: seen.mode });
      if (seen.mode !== 'aim') find('high', 'stuck-first-tee', 'Dev mode stop ' + id + ': never reached address on the first tee (mode ' + seen.mode + ')', { img: await shot(pg, 'dev-stuck-' + id) });
      const errs = await pg.evaluate(() => window.__sw.errs.splice(0));
      for (const e of errs) find('high', 'js-error', 'dev stop ' + id + ' first tee: ' + e.kind + ': ' + e.msg.split('\n').slice(0, 6).join(' | '), { stack: e.msg });
      await textCheck(pg, 'dev first tee ' + id);
      if (i === 4 || i === 15) await shot(pg, 'dev-firsttee-' + id);
    } catch (e) { find('high', 'harness', 'dev stop ' + id + ': ' + String(e.stack || e).split('\n')[0]); }
  }
  LOG.runs.push({ label: 'dev first tees', cuts });
  // Mark it: open and cancel at address (real clock)
  await pg.evaluate(() => window.__sw.manual(false)); await pg.waitForTimeout(1200);
  const mk = { btn: await pg.evaluate(() => !document.getElementById('btnMark').hidden) };
  if (!mk.btn) find('med', 'mark-btn', 'Dev mode: no MARK button at address');
  else {
    await pg.click('#btnMark'); await pg.waitForTimeout(300); mk.open = await pg.evaluate(() => ({ on: window.__tempo.mark.MK.on, paused: window.__tempo.G.paused, layer: !document.getElementById('markLayer').hidden }));
    await shot(pg, 'dev-markit-open');
    try { await pg.click('#markCancel0', { timeout: 3000 }); } catch (e) { find('low', 'not-clickable', 'Mark it: Cancel (#markCancel0) not clickable: ' + e.message.split('\n')[0]); await pg.evaluate(() => document.getElementById('markCancel0').click()); }
    await pg.waitForTimeout(300); mk.closed = await pg.evaluate(() => ({ on: window.__tempo.mark.MK.on, paused: window.__tempo.G.paused, layer: !document.getElementById('markLayer').hidden, mode: window.__tempo.G.mode }));
    if (mk.closed.on || mk.closed.paused || mk.closed.layer) find('med', 'mark-close', 'Mark it did not close cleanly ' + JSON.stringify(mk.closed));
  }
  LOG.runs.push({ label: 'mark it', mk });
  // walk-off after a final round (Grey Oaks, 1 round, a pro there): finish every hole, card, results via the real path
  await pg.evaluate(() => window.__sw.manual(true));
  const finishRoundFast = (rel) => pg.evaluate((rel) => { const T = window.__tempo, G = T.G; for (let k = G.scores.length; k < G.round.holes.length; k++) { T.startHole(k); G.strokes = 2; G.shot = null; T.finishHole(G.round.holes[k].par + rel, false); } T.showCard(); document.getElementById('cardNext').click(); }, rel);
  const watchCut = (maxS) => pg.evaluate((maxS) => { const T = window.__tempo, G = T.G, seen = []; let last = null; for (let k = 0; k < maxS * 60; k++) { window.__sim.t += 1000 / 60; T.tick(1 / 60, k % 20 === 0); const w = T.CUT.on ? T.CUT.kind + ':' + document.getElementById('cutSayW').textContent : null; if (w && w !== last) seen.push(w + '@' + (k / 60).toFixed(1)); last = w; if (!T.CUT.on && k > 30 && !document.getElementById('scrResults').hidden) break; if (!T.CUT.on && k > 30 && !document.getElementById('scrJacket').hidden) break; } return { seen, cutOn: T.CUT.on, screens: [...document.querySelectorAll('.screen')].filter((e) => !e.hidden).map((e) => e.id), mode: G.mode }; }, maxS);
  {
    await pg.evaluate(() => { const T = window.__tempo, s = T.save(); s.career.ev = null; s.round = null; T.startStop(T.CAR.stopIdx('grey-oaks')); });
    await pg.waitForFunction(() => !window.__tempo.G.loadingCourse, null, { timeout: 180000 });
    await pg.evaluate(() => { const T = window.__tempo; if (T.CUT.on) T.cutEnd('skip'); });
    await run(pg, { maxS: 60, until: "G.mode === 'aim'" });
    await finishRoundFast(-1);
    const w = await watchCut(40); LOG.runs.push({ label: 'grey-oaks walk-off', w });
    say('walk-off ' + JSON.stringify(w));
    if (!w.seen.some((s) => /^walkoff/.test(s))) find('med', 'no-walkoff', 'Grey Oaks final round: no walk-off cutscene seen ' + JSON.stringify(w));
    if (!w.screens.includes('scrResults')) find('high', 'no-results', 'Grey Oaks final round: results not shown after walk-off ' + JSON.stringify(w), { img: await shot(pg, 'dev-walkoff-end') });
    else { await shot(pg, 'dev-greyoaks-results'); await textCheck(pg, 'grey-oaks results'); }
    const errs = await pg.evaluate(() => window.__sw.errs.splice(0)); for (const e of errs) find('high', 'js-error', 'grey-oaks walk-off: ' + e.kind + ': ' + e.msg.split('\n').slice(0, 6).join(' | '), { stack: e.msg });
  }
  // the Masters for real: four rounds at -10 through careerRoundDone, then Next -> the jacket cutscene -> the jacket screen
  {
    const mi = await pg.evaluate(() => window.__tempo.CAR.stopIdx('masters'));
    await pg.evaluate((mi) => { const T = window.__tempo, s = T.save(); s.career.ev = null; s.round = null; T.startStop(mi); }, mi);
    const rounds = [];
    for (let r = 0; r < 4; r++) {
      await pg.waitForFunction(() => !window.__tempo.G.loadingCourse, null, { timeout: 180000 });
      await pg.evaluate(() => { const T = window.__tempo; if (T.CUT.on) T.cutEnd('skip'); });
      await run(pg, { maxS: 60, until: "G.mode === 'aim' && !T.CUT.on" });
      await pg.evaluate(() => { const T = window.__tempo; if (T.CUT.on) T.cutEnd('skip'); });
      await finishRoundFast(-1);
      const w = await watchCut(40);
      const st = await pg.evaluate(() => ({ ev: window.__tempo.save().career.ev && { r: window.__tempo.save().career.ev.r, phase: window.__tempo.save().career.ev.phase }, verdict: document.getElementById('resVerdict').textContent, next: !document.getElementById('resNext').hidden && document.getElementById('resNext').textContent }));
      await textCheck(pg, 'masters r' + (r + 1) + ' results'); rounds.push({ r, w, st }); say('masters r' + (r + 1) + ' ' + JSON.stringify(st));
      if (r < 3) { await pg.evaluate(() => document.getElementById('resNext').click()); await pg.waitForTimeout(400); }
    }
    await shot(pg, 'dev-masters-final-results');
    const hasNext = await pg.evaluate(() => !document.getElementById('resNext').hidden && document.getElementById('resNext').textContent);
    let jw = null;
    if (hasNext && /jacket/i.test(hasNext)) {
      await pg.evaluate(() => document.getElementById('resNext').click());
      jw = await watchCut(40); await shot(pg, 'dev-jacket');
      if (!jw.seen.some((s) => /^jacket/.test(s))) find('med', 'no-jacket-cut', 'Masters won: no jacket cutscene seen ' + JSON.stringify(jw));
      if (!jw.screens.includes('scrJacket')) find('high', 'no-jacket-screen', 'Masters won: jacket screen not shown ' + JSON.stringify(jw));
      else { await textCheck(pg, 'jacket'); await pg.evaluate(() => { const b = document.querySelector('#jkMenu button'); if (b) b.click(); }); await pg.waitForTimeout(200); await shot(pg, 'dev-jacket-dinner'); await pg.evaluate(() => document.getElementById('jkDone').click()); await pg.waitForTimeout(300); }
    } else find('med', 'masters-no-jacket', 'Masters at -4 a round: no "The green jacket" button on results (' + hasNext + ') ' + JSON.stringify(rounds[3].st));
    const errs = await pg.evaluate(() => window.__sw.errs.splice(0)); for (const e of errs) find('high', 'js-error', 'masters/jacket: ' + e.kind + ': ' + e.msg.split('\n').slice(0, 6).join(' | '), { stack: e.msg });
    LOG.runs.push({ label: 'masters + jacket', rounds, jw, career: await pg.evaluate(() => { const c = window.__tempo.save().career; return { jacket: c.jacket, beaten: c.beaten, wins: c.wins.masters }; }) });
  }
  // dev jump-to-hole from Settings
  {
    await pg.evaluate(() => window.__sw.manual(false));
    await pg.evaluate(() => { if (document.getElementById('scrMenu').hidden) { const b = document.getElementById('resMenu'); if (b && !b.hidden) b.click(); } });
    await pg.waitForTimeout(400);
    const vis = await where(pg);
    if (!vis.screens.includes('scrMenu')) await pg.evaluate(() => { const T = window.__tempo; T.G.paused = false; });
    try {
      await pg.click('#mSet'); await pg.selectOption('#dvCourse', { label: 'Old Course at St Andrews' }).catch(async () => { const v = await pg.evaluate(() => { const o = [...document.querySelectorAll('#dvCourse option')].find((o) => /Old Course/.test(o.textContent)); return o && o.value; }); if (v) await pg.selectOption('#dvCourse', v); });
      await pg.selectOption('#dvHole', '17'); await pg.click('#dvGo'); await pg.waitForTimeout(800);
      await pg.waitForFunction(() => window.__tempo.G.hole && !window.__tempo.G.loadingCourse && window.__tempo.G.mode !== 'menu', null, { timeout: 180000 });
      await pg.evaluate(() => window.__sw.manual(true));
      const R = await run(pg, { maxS: 600, play: true, cards: true, drawEvery: 30, until: "!document.getElementById('scrResults').hidden" });
      await report(pg, 'dev jump Old Course 17-18', R); await shot(pg, 'dev-jump-results');
    } catch (e) { find('med', 'harness', 'dev jump: ' + String(e.stack || e).split('\n')[0], { img: await shot(pg, 'dev-jump-fail') }); }
  }
  // off: the real save untouched
  await pg.evaluate(() => window.__sw.manual(false));
  await pg.evaluate(() => { const r = document.getElementById('resMenu'); if (r && !r.hidden) r.click(); });
  await pg.waitForTimeout(400);
  await pg.evaluate(() => { document.getElementById('mSetBox').hidden = false; }); await pg.click('#tDev'); await pg.waitForTimeout(600);
  const off = await pg.evaluate(() => ({ dev: window.__tempo.dev.on, real: localStorage.getItem('tempo-golf-v1'), bak: localStorage.getItem('tempo-golf-v1-backup'), coins: window.__tempo.save().coins, open: window.__tempo.save().career.open, jacket: window.__tempo.save().career.jacket }));
  LOG.runs.push({ label: 'dev off', dev: off.dev, coins: off.coins, open: off.open, jacket: off.jacket, realSame: off.real === real0, bakSame: off.bak === bak0 });
  if (off.dev) find('high', 'dev-off', 'Developer mode did not turn off');
  if (off.real !== real0) find('high', 'real-save-changed', 'Developer mode off: the real save in localStorage changed', { before: real0.length, after: off.real && off.real.length });
  if (off.jacket) find('high', 'dev-leak', 'Developer mode off: the real save shows the dev green jacket');
  await shot(pg, 'dev-off-menu');
  for (const e of g.errs) LOG.pageErrors.push({ part: 'c', msg: e });
  save(); await g.close();
}

// ---------------- part d: fresh career, Developer mode off ----------------
async function partD() {
  const { chromium } = require(K.PW);
  const br = await chromium.launch({ executablePath: K.CHROME, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await br.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
  await ctx.addInitScript(INIT);
  const pg = await ctx.newPage(), errs = [];
  pg.on('pageerror', (e) => { errs.push(e.stack || e.message); LOG.pageErrors.push({ part: 'd', msg: e.stack || e.message }); });
  pg.on('console', (m) => { if (m.type() === 'error' && !/fonts\.g|net::ERR/.test(m.text())) errs.push('console: ' + m.text()); });
  pg.on('dialog', (d) => { LOG.runs.push({ dialog: d.message() }); d.accept(); });
  await pg.route(/fonts\.(googleapis|gstatic)/, (r) => r.abort());
  const srv = await K.serve(SITE);
  const boot = async () => { await pg.waitForFunction(() => window.__tempo && window.__tempo.G.mode === 'menu', null, { timeout: 180000 }); await pg.evaluate(HELP); await dismiss(pg); };
  await pg.goto(srv.url, { waitUntil: 'domcontentloaded', timeout: 180000 }); await boot();
  const steps = [];
  const vis = () => pg.evaluate(() => [...document.querySelectorAll('.screen')].filter((e) => !e.hidden).map((e) => e.id));
  await pg.click('#mTour'); await pg.waitForTimeout(300); await shot(pg, 'career-tour-fresh'); await textCheck(pg, 'career tour');
  await pg.click('#tourList .tr-stop'); await pg.waitForTimeout(300);
  // the name boxes
  const nameIns = await pg.$$('#tourEvent .tr-name input');
  if (nameIns.length >= 2) { await nameIns[0].fill('Taylor'); await nameIns[1].fill('Hays'); } else if (nameIns.length) await nameIns[0].fill('Taylor Hays');
  steps.push({ label: 'name inputs', n: nameIns.length });
  await shot(pg, 'career-stop1'); await textCheck(pg, 'career stop 1');
  await pg.click('#tourEvent .tr-btn'); await pg.waitForTimeout(500);
  let v = await vis(); steps.push({ label: 'tee off', v });
  if (v.includes('scrHow')) { await shot(pg, 'career-how'); await pg.click('#howGo'); await pg.waitForTimeout(300); }
  await pg.waitForFunction(() => !window.__tempo.G.loadingCourse && window.__tempo.G.hole && window.__tempo.G.mode !== 'menu', null, { timeout: 180000 });
  await pg.evaluate(() => window.__sw.manual(true));
  let R = await run(pg, { maxS: 120, until: "G.mode === 'aim'", drawEvery: DRAW });
  await report(pg, 'career event 1 start', R);
  R = await run(pg, { maxS: 1500, play: true, cards: true, drawEvery: DRAW * 2, until: "!document.getElementById('scrResults').hidden" });
  await report(pg, 'career event 1 play', R, { scores: R.where.scores });
  say('event 1: ' + R.end + ' ' + JSON.stringify(R.where.scores));
  await shot(pg, 'career-results1'); await textCheck(pg, 'career results 1');
  const res1 = await pg.evaluate(() => { const s = window.__tempo.save(); return { verdict: document.getElementById('resVerdict').textContent, next: !document.getElementById('resNext').hidden && document.getElementById('resNext').textContent, coins: s.coins, open: s.career.open, played: s.career.played, best: s.career.best, ev: s.career.ev, round: s.round, stored: !!localStorage.getItem('tempo-golf-v1') }; });
  steps.push({ label: 'results 1', res1 });
  if (res1.round) find('med', 'round-left-in-save', 'Career event 1 finished but save.round still set');
  if (res1.ev) find('med', 'ev-left', 'Career event 1 finished but career.ev still set ' + JSON.stringify(res1.ev).slice(0, 200));
  const stored1 = await pg.evaluate(() => JSON.parse(localStorage.getItem('tempo-golf-v1')));
  if (stored1.coins !== res1.coins) find('high', 'not-persisted', 'Wallet after event 1 not in localStorage (' + stored1.coins + ' vs ' + res1.coins + ')');
  // on to the next event (or replay), play 2 holes, then reload mid-round
  const nextTxt = res1.next;
  await pg.evaluate(() => window.__sw.manual(false));
  if (nextTxt) { await pg.click('#resNext'); await pg.waitForTimeout(400); v = await vis(); steps.push({ label: 'next', v }); await shot(pg, 'career-next');
    if (v.includes('scrTour')) await pg.click('#tourEvent .tr-btn');
  } else { await pg.click('#resAgain').catch(() => pg.evaluate(() => document.getElementById('resAgain').click())); }
  await pg.waitForTimeout(500);
  if ((await vis()).includes('scrLetter')) { await shot(pg, 'career-letter'); }
  await pg.waitForFunction(() => !window.__tempo.G.loadingCourse && window.__tempo.G.hole && window.__tempo.G.mode !== 'menu' && window.__tempo.G.mode !== 'card', null, { timeout: 180000 }).catch(async (e) => { find('med', 'harness', 'event 2 did not start: ' + JSON.stringify(await where(pg))); });
  await pg.evaluate(() => window.__sw.manual(true));
  R = await run(pg, { maxS: 900, play: true, cards: true, cardsUpTo: 2, drawEvery: DRAW * 2, until: "G.scores.length >= 2 && G.mode === 'card'" });
  await report(pg, 'career event 2 holes 1-2', R);
  await pg.evaluate(() => document.getElementById('cardNext').click());
  R = await run(pg, { maxS: 30, until: "G.mode === 'aim'" });
  const before = await where(pg); const store = await pg.evaluate(() => window.__tempo.save());
  steps.push({ label: 'before reload', before, saveRound: store.round && { kind: store.round.def.kind, scores: store.round.scores, stop: store.round.def.stop } });
  await pg.evaluate(() => window.__sw.manual(false));
  await pg.reload({ waitUntil: 'domcontentloaded', timeout: 180000 }); await boot();
  const menu = await pg.evaluate(() => ({ cont: !document.getElementById('mContinue').hidden, sub: document.getElementById('mContinueSub').textContent, coins: window.__tempo.save().coins }));
  steps.push({ label: 'after reload', menu }); await shot(pg, 'career-reload-menu');
  if (!menu.cont) find('high', 'no-continue', 'After reload mid-round: no Continue button');
  else {
    await pg.click('#mContinue'); await pg.waitForTimeout(500);
    await pg.waitForFunction(() => !window.__tempo.G.loadingCourse && window.__tempo.G.hole && window.__tempo.G.mode !== 'menu', null, { timeout: 180000 });
    await pg.evaluate(() => window.__sw.manual(true));
    R = await run(pg, { maxS: 60, until: "G.mode === 'aim'" });
    const after = await where(pg); steps.push({ label: 'continued', after });
    if (after.course !== before.course || after.hole !== before.hole || JSON.stringify(after.scores) !== JSON.stringify(before.scores)) find('high', 'continue-mismatch', 'Continue resumed somewhere else: before ' + JSON.stringify(before) + ' after ' + JSON.stringify(after));
    await report(pg, 'career continue', R); await shot(pg, 'career-continued');
  }
  LOG.runs.push({ label: 'career', steps, errs });
  save(); await br.close(); srv.close();
}

// ---------------- part e: targeted repros ----------------
// e1: a pick-up (par + 5) far from the green: where the camera goes during 'holed' and the first seconds of the card
async function partE() {
  const g = await open(), pg = g.pg; const out = [];
  for (const key of ['sage-valley', 'pebble-beach', 'augusta', 'legends-north']) {
    await pg.evaluate((key) => { const T = window.__tempo; T.save().seenHow = true; T.save().settings.flyover = false; window.__sw.manual(true); const ci = T.E.COURSES.findIndex((c) => c.key === key); T.startRound(T.quickDef(ci)); }, key);
    await pg.waitForFunction(() => !window.__tempo.G.loadingCourse, null, { timeout: 180000 });
    await run(pg, { maxS: 60, until: "G.mode === 'aim'" });
    const r = await pg.evaluate(() => {
      const T = window.__tempo, G = T.G, h = G.hole, cam = T.camera, rows = [];
      G.strokes = h.par + 4; T.takeShot(0.35, 0, 1);   // a short tee shot; it settles far from the green -> pick-up
      for (let k = 0; k < 60 * 12; k++) {
        window.__sim.t += 1000 / 60; T.tick(1 / 60, false);
        if (G.mode === 'holed' || G.mode === 'card') {
          const p = cam.position, gh = h.height(p.x, p.z), pin = h.pin; let bl = false;
          for (let s = 1; s < 40; s++) { const t = s / 40, x = p.x + (pin.x - p.x) * t, z = p.z + (pin.z - p.z) * t, y = p.y + (pin.y + 0.4 - p.y) * t; if (h.height(x, z) > y + 0.05) { bl = true; break; } }
          rows.push({ t: +(k / 60).toFixed(2), mode: G.mode, above: +(p.y - gh).toFixed(2), dPin: +Math.hypot(p.x - pin.x, p.z - pin.z).toFixed(1), blocked: bl });
        }
        if (G.mode === 'card' && rows.filter((x) => x.mode === 'card').length > 180) break;
      }
      return { score: G.scores[G.scores.length - 1], par: h.par, rows };
    });
    const holed = r.rows.filter((x) => x.mode === 'holed'), card = r.rows.filter((x) => x.mode === 'card');
    const sum = { key, score: r.score, par: r.par, holedFrames: holed.length, holedBlocked: holed.filter((x) => x.blocked).length, holedClamped: holed.filter((x) => x.above < 0.4).length,
      cardFirst: card[0], cardBlocked1s: card.slice(0, 60).filter((x) => x.blocked).length, cardBlocked3s: card.slice(0, 180).filter((x) => x.blocked).length, startDist: holed[0] && holed[0].dPin };
    out.push(sum); say('pickup ' + JSON.stringify(sum));
    if (sum.cardBlocked1s > 30) { const img = await shot(pg, 'pickup-card-' + key, true); find('low', 'pickup-camera', key + ': after a pick-up ' + Math.round(sum.startDist) + ' m from the pin, the camera skims the ground to the green; the pin is hidden behind ground for ' + sum.holedBlocked + '/' + sum.holedFrames + ' hole-out frames and ' + sum.cardBlocked1s + '/60 of the card\'s first second', { img, sum }); }
    await pg.evaluate(() => { const T = window.__tempo; T.G.round = null; });
  }
  LOG.runs.push({ label: 'pickup camera', out });
  for (const e of g.errs) LOG.pageErrors.push({ part: 'e', msg: e });
  save(); await g.close();
}

(async () => {
  try { await ({ a: partA, b: partB, c: partC, d: partD, e: partE })[PART](); } catch (e) { find('high', 'harness', 'part ' + PART + ' crashed: ' + String(e.stack || e).split('\n').slice(0, 4).join(' | ')); }
  LOG.finished = new Date().toISOString(); save(); say('done -> ' + logFile + ' findings ' + LOG.findings.length); process.exit(0);
})();
