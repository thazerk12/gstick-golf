// Round 33: every course's pin flag on one sheet, drawn by the game's own code: node test/kit/flags.js OUT_DIR [--old REF]
// REF: a git ref whose scenery flags are drawn as "before" (the old drawing), beside this build's flags. Writes flag-<key>-<n>[-before].png
'use strict';
const path = require('path'), fs = require('fs'), cp = require('child_process'), K = require('./lib.js');
(async () => {
  const out = process.argv[2], ref = process.argv.indexOf('--old') > 0 ? process.argv[process.argv.indexOf('--old') + 1] : null;
  fs.mkdirSync(out, { recursive: true });
  const G = await K.openGame(K.REPO, { W: 393, H: 852, dpr: 1 });
  await G.pg.evaluate(() => document.fonts.ready);
  const keys = fs.readdirSync(path.join(K.REPO, 'scenery')).filter((f) => f.endsWith('.js')).map((f) => f.slice(0, -3));
  const holes = { 'old-course': [1, 12, 18], 'royal-melbourne-composite': [1, 3] };
  for (const key of keys) {
    const now = require(path.join(K.REPO, 'scenery', key + '.js')).flag;
    let old = null; if (ref) { const t = cp.execSync('git show ' + ref + ':scenery/' + key + '.js', { cwd: K.REPO, maxBuffer: 1 << 28 }).toString(); old = JSON.parse(t.slice(t.indexOf('const d = ') + 10, t.indexOf(';\n  if (typeof module'))).flag; }
    for (const n of holes[key] || [7]) {
      // warm up the fonts once, then draw
      await G.pg.evaluate(({ F, n }) => (F.v === 33 ? window.__flag33(F, n) : window.__flagOld(F, n)), { F: now, n });
      await G.pg.waitForTimeout(400);
      const a = await G.pg.evaluate(({ F, n }) => (F.v === 33 ? window.__flag33(F, n) : window.__flagOld(F, n)), { F: now, n });
      fs.writeFileSync(path.join(out, 'flag-' + key + '-' + n + '.png'), Buffer.from(a.split(',')[1], 'base64'));
      if (old) { const b = await G.pg.evaluate(({ F, n }) => window.__flagOld(F, n), { F: old, n }); fs.writeFileSync(path.join(out, 'flag-' + key + '-' + n + '-before.png'), Buffer.from(b.split(',')[1], 'base64')); }
    }
  }
  await G.close(); console.log('flags ->', out);
})().catch((e) => { console.error(e); process.exit(1); });
