// Round 25: make rates by distance on every real green, Node, the build's own engine. node test/rig25/putts.js [--courses k1,k2] [--n N]
// Each bot paces a putt the way the game does (flat roll = 24 m x pull^2, E.puttSpeedLine along the line) with a thumb that is off by
// a normal 6% of the pull and an aim off by a normal 0.6 deg. Each bot plays for 17 in (0.43 m) past the hole and reads the break: the
// aim (1 deg steps, then 0.25) whose ball at the bot's own intended pace, with no error, passes closest to the cup.
//  numbers: reads the round 16.2 "plays" number exactly (the round 22 game: match roll to plays)
//  quick:   the same intended pull, but stroked on Taylor's logged rhythm before he adapts: the pull cut as test/rig25/stroke.js measured
//  words:   knows only what round 25 shows: the distance to the hole and the green read in words (puttRead buckets), and has
//           learned the stroke: pull for distance x (1 + the bucket's middle), + 0.6 m when the card says fringe
'use strict';
const K = require('../kit/lib.js');
const o = K.args('rig25-putts'), E = K.engine(o.site), S = E.S;
const N = +(o.extra[o.extra.indexOf('--n') + 1] || 0) || 12;
// pace kept on Taylor's logged rhythm (thumb at the bottom in 250-700 ms, held 120-180 ms), from test/rig25/stroke.js: 4 ft 0.975, 12 ft 0.996, 30 ft 1
const loadK = (ft) => ft <= 4 ? 0.975 : ft >= 30 ? 1 : ft <= 12 ? 0.975 + (ft - 4) / 8 * 0.021 : 0.996 + (ft - 12) / 18 * 0.004;
const FT = [3, 5, 8, 12, 16, 20, 30, 40], dMax = 24, R = { flat: 0.05, slight: 0.15, steep: 0.35 };
const rnd = E.mulberry32(25), gauss = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(6.2832 * rnd());
const pullFor = (d) => Math.sqrt(Math.max(0, d) / dMax);
function word(sl) { const a = Math.abs(sl), s = Math.sign(sl); return a < R.flat ? 0 : a < R.slight ? s * 0.10 : a < R.steep ? s * 0.25 : s * 0.5; }
function roll(h, x, z, f, aim) {
  const t = dMax * Math.min(f, 1.12) ** 2, b = new E.Ball(); b.place(h, x, z); b.putt(h, E.puttSpeedLine(h, x, z, aim, t), aim);
  let n = 0; while ((b.state === 'air' || b.state === 'roll') && ++n < 100000) b.step(h, E.DT, []);
  return b;
}
const PAST = 0.43;
// the line a player would read: the closest pass to the cup at this pace (pin moved far away so nothing drops while reading)
function readAim(h, x, z, f, a0) {
  const sim = Object.create(h); sim.pin = { x: 1e9, z: 1e9, y: 0 };
  const pass = (aim) => { const t = dMax * f * f, b = new E.Ball(); b.place(h, x, z); b.putt(sim, E.puttSpeedLine(h, x, z, aim, t), aim); let md = 1e9, n = 0;
    while ((b.state === 'air' || b.state === 'roll') && ++n < 100000) { b.step(sim, E.DT, []); const q = Math.hypot(b.x - h.pin.x, b.z - h.pin.z); if (q < md) md = q; } return md; };
  let best = a0, bd = pass(a0);
  for (let k = -6; k <= 6; k++) if (k) { const a = a0 + k * Math.PI / 180, m = pass(a); if (m < bd) { bd = m; best = a; } }
  const c = best; for (const k of [-0.5, -0.25, 0.25, 0.5]) { const a = c + k * Math.PI / 180, m = pass(a); if (m < bd) { bd = m; best = a; } }
  return best;
}
const bots = ['numbers', 'quick', 'words'], tab = {};
for (const b of bots) tab[b] = FT.map(() => ({ n: 0, holed: 0, left: 0, three: 0 }));
const list = K.courseList(E, o.courses).filter((c) => c.real);
const t0 = Date.now();
for (const c of list) {
  K.holesOf(E, c).forEach((h) => {
    FT.forEach((ft, fi) => {
      const d = ft * 0.3048;
      for (let k = 0; k < N; k++) {
        let x, z, tries = 0;
        do { const a = rnd() * 6.2832; x = h.pin.x + Math.sin(a) * d; z = h.pin.z + Math.cos(a) * d; } while (h.surface(x, z) !== S.GREEN && ++tries < 30);
        if (h.surface(x, z) !== S.GREEN) continue;
        const pl = E.puttPlays(h, x, z, h.pin.x, h.pin.z), rd = E.puttRead(h, x, z, h.pin.x, h.pin.z);
        const eT = gauss() * 0.06, eA = gauss() * 0.6 * Math.PI / 180, a0 = Math.atan2(h.pin.x - x, h.pin.z - z);
        const fN = pullFor(pl.plays + PAST), fW = pullFor(d * (1 + word(rd.slope)) + (rd.off > 0.5 ? 0.6 : 0) + PAST);
        const want = { numbers: fN * (1 + eT), quick: fN * (1 + eT) * loadK(ft), words: fW * (1 + eT) };
        const read = { numbers: readAim(h, x, z, fN, a0), words: readAim(h, x, z, fW, a0) }; read.quick = read.numbers;
        for (const bn of bots) {
          const b = roll(h, x, z, want[bn], read[bn] + eA), T = tab[bn][fi];
          T.n++; if (b.state === 'holed') T.holed++; else { const L = Math.hypot(b.x - h.pin.x, b.z - h.pin.z); T.left += L; if (L > 0.9144) T.three++; }
        }
      }
    });
  });
}
const out = { courses: list.map((c) => c.key), N, secs: Math.round((Date.now() - t0) / 1000), rows: FT.map((ft, fi) => { const r = { ft }; for (const b of bots) { const T = tab[b][fi]; r[b] = { made: +(T.holed / T.n * 100).toFixed(1), leaveFt: +(T.left / Math.max(1, T.n - T.holed) / 0.3048).toFixed(1), over3ft: +(T.three / T.n * 100).toFixed(1), n: T.n }; } return r; }) };
if (process.argv.includes('--json')) console.log(JSON.stringify(out, null, 1));
else { console.log('putts per cell ~' + out.rows[0].numbers.n + ', ' + out.courses.length + ' courses, ' + out.secs + ' s'); console.log('ft   ' + bots.map((b) => (b + ' made% / leave ft / >3ft%').padEnd(30)).join(''));
  for (const r of out.rows) console.log(String(r.ft).padEnd(5) + bots.map((b) => (r[b].made + ' / ' + r[b].leaveFt + ' / ' + r[b].over3ft).padEnd(30)).join('')); }
