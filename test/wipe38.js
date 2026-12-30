// Beta 1 (Taylor, Dec 29: "With beta 1 comes a full wipe of all my progress"): the first load of Beta 1 on a device clears every
// career (the real save, the Developer-mode test save, the old-save backup) and turns Developer mode off, keeps the device's
// settings, and never wipes again. Seeds an old career save from test/kit/ref/saves (and a test save with Developer mode on)
// into a fresh browser, boots, checks a fresh start; changes the new save, reloads, checks it is kept.
// node test/wipe38.js [--site DIR]
'use strict';
const K = require('./kit/lib.js'), fs = require('fs'), path = require('path');
const site = process.argv.indexOf('--site') > 0 ? path.resolve(process.argv[process.argv.indexOf('--site') + 1]) : path.join(__dirname, '..');
const FIX = path.join(__dirname, 'kit/ref/saves');
const pick = fs.readdirSync(FIX).filter((f) => /-career\.json$/.test(f)).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })).pop();
const F = JSON.parse(fs.readFileSync(path.join(FIX, pick), 'utf8'));
// an old career that went far: the fixture plus tour progress, money, trophies and an outfit, and a Developer-mode test save
const old = JSON.parse(F.store);
Object.assign(old, { coins: 54321, career: { v: 1, open: 9, best: { sned: { rel: -2, pos: 1 } }, wins: { sned: 1, 'mason-rudolph': 1 }, played: { sned: 3 }, ev: null, jacket: false, earn: 9000, log: [] }, look: { shirt: 0xEAA6B8, hat: 'flat' } });
old.settings = Object.assign({}, old.settings, { units: 'm', cam: 'high', scenery: 'light', sound: false });
const devSave = JSON.stringify(Object.assign({}, old, { coins: 1000000, dev: true }));
let bad = 0; const ok = (n, v, x) => { if (!v) bad++; console.log((v ? 'ok   ' : 'FAIL ') + n + (v || x === undefined ? '' : '  ' + JSON.stringify(x))); };
(async () => {
  const init = ({ s, d }) => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('tempo-golf-v1', s); localStorage.setItem('gstick-dev-save-v1', d); localStorage.setItem('gstick-devmode-v1', '1'); sessionStorage.setItem('seeded', '1'); } };
  const g = await K.openGame(site, { dpr: 1, init: '(' + init.toString() + ')(' + JSON.stringify({ s: JSON.stringify(old), d: devSave }) + ')' });
  try {
    const a = await g.pg.evaluate(() => { const T = window.__tempo, S = T.save(), ls = (k) => localStorage.getItem(k);
      return { dev: T.dev.on, devKey: ls('gstick-devmode-v1'), devSave: ls('gstick-dev-save-v1'), marker: !!ls('gstick-beta1-wiped'), kept: !!ls('gstick-beta1-wiped-old'),
        coins: S.coins, open: S.career.open, wins: Object.keys(S.career.wins).length, played: Object.keys(S.career.played).length, earn: S.career.earn, look: S.look || null,
        rounds: S.stats.rounds, units: S.settings.units, cam: S.settings.cam, scenery: S.settings.scenery, sound: S.settings.sound, events: Object.keys(S.events || {}).length,
        kids: !!(S.eq && S.eq.inv && S.eq.inv.every((c) => /uskids|kids/i.test(c.item || c.id || ''))) }; });
    ok('first Beta 1 load: Developer mode is off and its test save is gone', !a.dev && a.devKey == null && a.devSave == null, a);
    ok('first Beta 1 load: the career starts over (no tour progress, wins, prize money or outfit)', a.open === 0 && a.wins === 0 && a.played === 0 && !a.earn && !a.look && a.events === 0 && a.rounds === 0, a);
    ok('first Beta 1 load: a new player\'s money and the U.S. Kids set', a.coins === 100 && a.kids, { coins: a.coins, kids: a.kids });
    ok('first Beta 1 load: the device settings carry over', a.units === 'm' && a.cam === 'high' && a.scenery === 'light' && a.sound === false, a);
    ok('the wipe is marked done (and the old saves kept aside)', a.marker && a.kept);
    // play on: the new save changes, then a reload must keep it
    await g.pg.evaluate(() => { const s = JSON.parse(localStorage.getItem('tempo-golf-v1')); s.coins = 777; s.career = Object.assign(s.career || {}, { open: 2, wins: { sned: 1 } }); localStorage.setItem('tempo-golf-v1', JSON.stringify(s)); });
    await g.pg.reload({ waitUntil: 'load' }); await g.pg.waitForFunction(() => window.__tempo && window.__tempo.G.mode === 'menu', null, { timeout: 180000 });
    const b = await g.pg.evaluate(() => { const S = window.__tempo.save(); return { coins: S.coins, open: S.career.open, wins: S.career.wins.sned || 0 }; });
    ok('a second load does not wipe again', b.coins === 777 && b.open === 2 && b.wins === 1, b);
    ok('no page errors', !g.errs.length, g.errs.slice(0, 3));
  } finally { await g.close(); }
  console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.log('FAIL', e.message); process.exit(1); });
