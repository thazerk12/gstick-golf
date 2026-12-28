// Round 25: the putter stroke in the no-browser rig (test/rig16/boot.js) with the kit's scripted thumb, pull time and hold varied.
// node test/rig25/stroke.js SITE [--old]   (--old: FEEL.puttFeel.on = false, round 22's putter)
// For each rhythm: the pace the ball got (shot power / the thumb's pull: 1 = all of it), the head's reach at the flick, when the
// head topped out after the thumb parked, contact after the thumb crossed its start line, and the follow-through
'use strict';
const vm = require('vm'), boot = require('../rig16/boot');
const site = process.argv[2] || '.', old = process.argv.includes('--old');
(async () => {
  const g = boot(site); await new Promise((r) => setTimeout(r, 300));
  const w = g.win; w.__sim = g.sim;
  vm.runInContext('(' + boot.kitPart('pageLib').replace(/^function pageLib\(\) \{/, 'function () {').replace('tP = 600', 'tP = q.tP || 600') + ')()', w);
  const F = w.__feel; F.begin(); const T = w.__tempo, G = T.G, PT = T.E.CLUBS.length - 1;
  if (T.FEEL.puttFeel) T.FEEL.puttFeel.on = !old;
  const rows = [];
  for (const [name, tP, hold, ft] of [['Taylor short', 250, 120, 4], ['Taylor mid', 400, 130, 12], ['Taylor long', 700, 180, 30], ['patient short', 250, 350, 4], ['patient mid', 400, 350, 12], ['patient long', 700, 400, 30], ['kit default', 600, 100, 12]]) {
    const sp = F.greenSpot(ft * 0.3048, 0); if (!sp) { rows.push({ name, err: 'no spot' }); continue; }
    const pull = T.puttPull(ft * 0.3048);
    const r = F.swing({ ci: PT, pull, up: 90, hold, tP, hz: 60, touch: 60, follow: false, at: sp, aim: sp.aim });
    const fr = r.frames, aMax = Math.max(...fr.map((f) => f.a)), park = tP;
    const top = fr.find((f) => f.a >= 0.95 * aMax), fire = fr[r.fired - 1], hit = fr[r.ci - 1];
    const sh = G.shot, lg = sh && sh.log;
    rows.push({ name, ft, tP, hold, pace: sh ? +(sh.power / pull).toFixed(3) : null, reach: lg && lg.load != null ? lg.load : null, topAfterParkMs: top ? Math.round(top.t - park) : null,
      contactAfterCrossMs: hit ? Math.round(hit.t - r.tCross) : null, fireAfterCrossMs: fire ? Math.round(fire.t - r.tCross) : null, label: sh && sh.label });
  }
  for (const x of rows) console.log(JSON.stringify(x));
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
