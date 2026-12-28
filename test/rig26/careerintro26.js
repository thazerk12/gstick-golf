// Round 26: a career event's first tee: (flyover) -> the first-tee cutscene -> the hole intro -> the address, frame by frame at a
// steady 1/60 s, with the course flyover on and off. Every camera step over 20 m, what mode drew it, and pictures of the frames
// around the cutscene's hand-back (what the player sees: 3D canvas + fx + the intro's haze layer).
//   node test/rig26/careerintro26.js [--site DIR] [--out DIR] [--stops 0,3] [--fly on,off] [--fps 60]
'use strict';
const path = require('path'), fs = require('fs');
const K = require('../kit/lib.js');
const o = K.args('careerintro26');
const xi = (k, d) => { const i = o.extra.indexOf(k); return i >= 0 ? o.extra[i + 1] : d; };
const STOPS = xi('--stops', '0').split(',').map(Number), FLY = xi('--fly', 'on,off').split(','), FPS = +xi('--fps', '60');
(async () => {
  const g = await K.openGame(o.site, { sim: true, dpr: 1 }), pg = g.pg, rows = [];
  await pg.evaluate(() => {
    window.__ijPic = () => {
      const gl = document.getElementById('gl'), fx = document.getElementById('fx'), f = document.getElementById('introFade');
      const c = document.createElement('canvas'); c.width = gl.width; c.height = gl.height; const x = c.getContext('2d');
      x.drawImage(gl, 0, 0, c.width, c.height); x.drawImage(fx, 0, 0, c.width, c.height);
      if (f) { const cs = getComputedStyle(f); x.globalAlpha = parseFloat(cs.opacity) || 0; x.fillStyle = cs.backgroundColor; x.fillRect(0, 0, c.width, c.height); x.globalAlpha = 1; }
      return c.toDataURL('image/png').split(',')[1];
    };
    window.__st = () => { const T = window.__tempo, G = T.G, p = T.camera.position, f = document.getElementById('introFade');
      return { mode: G.mode, cut: T.CUT.on, p: [p.x, p.y, p.z].map((v) => +v.toFixed(2)), fade: f ? +(parseFloat(getComputedStyle(f).opacity) || 0).toFixed(3) : 0, timer: +G.timer.toFixed(3) }; };
  });
  const dt = 1 / FPS;
  for (const stop of STOPS) for (const fly of FLY) {
    const start = async () => {
      await pg.evaluate(({ stop, fly }) => { const T = window.__tempo, S = T.save(); S.seenHow = true; S.career.name = 'Test Player'; S.career.open = Math.max(S.career.open || 0, stop); S.career.ev = null; S.round = null;
        S.settings.flyover = fly === 'on'; T.G.manual = true; T.startStop(stop); }, { stop, fly });
      await pg.waitForFunction(() => !window.__tempo.G.loadingCourse && window.__tempo.G.hole, null, { timeout: 180000 });
    };
    await start();
    const F = await pg.evaluate(({ dt }) => { const T = window.__tempo, out = []; for (let k = 0; k < 60 * 60; k++) { T.tick(dt, false); const s = window.__st(); out.push(s); if (s.mode === 'aim') break; } return out; }, { dt });
    const J = [];
    for (let i = 1; i < F.length; i++) { const a = F[i - 1], b = F[i], s = Math.hypot(b.p[0] - a.p[0], b.p[1] - a.p[1], b.p[2] - a.p[2]); if (s > 20) J.push({ i, s, a, b }); }
    const modes = []; for (const f of F) { const m = f.cut ? 'cut' : f.mode; if (!modes.length || modes[modes.length - 1][0] !== m) modes.push([m, 1]); else modes[modes.length - 1][1]++; }
    console.log('stop', stop, 'fly', fly, 'frames', F.length, 'modes', modes.map((m) => m.join(':')).join(' '));
    for (const j of J) { console.log('  jump f' + j.i, j.s.toFixed(0) + ' m', j.a.mode + (j.a.cut ? '(cut)' : '') + ' -> ' + j.b.mode + (j.b.cut ? '(cut)' : ''), 'fade', j.a.fade, '->', j.b.fade, 'next', F[j.i + 1] && F[j.i + 1].mode, F[j.i + 1] && Math.hypot(F[j.i + 1].p[0] - j.b.p[0], F[j.i + 1].p[1] - j.b.p[1], F[j.i + 1].p[2] - j.b.p[2]).toFixed(0) + ' m');
      rows.push({ stop, fly, fps: FPS, frame: j.i, stepM: +j.s.toFixed(1), modeBefore: j.a.cut ? 'cut' : j.a.mode, modeAt: j.b.cut ? 'cut' : j.b.mode, fadeBefore: j.a.fade, fadeAt: j.b.fade, pBefore: j.a.p.join(' '), pAt: j.b.p.join(' ') }); }
    // pictures around the cutscene's end
    const iEnd = F.findIndex((f, i) => i > 0 && F[i - 1].cut && !f.cut);
    if (iEnd > 0) {
      await start();
      const pics = await pg.evaluate(({ dt, a, b }) => { const T = window.__tempo, out = []; for (let k = 0; k <= b; k++) { const draw = k >= a; T.tick(dt, draw); if (draw) out.push({ k, s: window.__st(), png: window.__ijPic() }); } return out; }, { dt, a: iEnd - 2, b: iEnd + 3 });
      for (const q of pics) { const nm = 'career_stop' + stop + '_fly' + fly + '_f' + q.k + (q.k === iEnd ? '_CUTEND' : '') + '.png'; fs.writeFileSync(path.join(o.out, 'img', nm), Buffer.from(q.png, 'base64')); console.log('   pic', nm, q.s.mode, q.s.cut ? 'cut' : '', q.s.p.join(' '), 'fade', q.s.fade, 'pass1', F[q.k] && F[q.k].p.join(' ')); }
    }
  }
  const cols = Object.keys(rows[0] || { stop: 0 });
  fs.writeFileSync(path.join(o.out, 'career-jumps.csv'), [cols.join(',')].concat(rows.map((r) => cols.map((k) => r[k]).join(','))).join('\n') + '\n');
  console.log('errors', g.errs.length, g.errs.slice(0, 3));
  await g.close();
})().catch((e) => { console.error(e); process.exit(1); });
