// Round 26: the hole intro's camera, frame by frame, at a steady phone clock (1/60 s and 1/30 s), from the hole's start (hole 1:
// the course flyover first) to the address. Lists every frame-to-frame camera step over JUMP_M metres with what covers the
// screen at that frame (the intro's haze layer #introFade, its opacity), and saves page screenshots (canvas + DOM, what the
// player sees) of the frames before / at / after each jump.
//   node test/rig26/introjump26.js [--site DIR] [--out DIR] [--courses k1,k2] [--holes 1,2,9] [--dts 60,30] [--no-pics]
'use strict';
const path = require('path'), fs = require('fs');
const K = require('../kit/lib.js');
const o = K.args('introjump26');
const xi = (k, d) => { const i = o.extra.indexOf(k); return i >= 0 ? o.extra[i + 1] : d; };
const HOLES = xi('--holes', '1,2,7,12,18').split(',').map(Number), DTS = xi('--dts', '60,30').split(',').map(Number), PICS = !o.extra.includes('--no-pics');
const JUMP_M = 20;
const COURSES = o.courses || ['augusta', 'pebble-beach', 'torrey-south', 'little-course', 'old-course'];

(async () => {
  const E = K.engine(o.site), list = K.courseList(E, COURSES);
  const g = await K.openGame(o.site, { sim: true, dpr: 1 }), pg = g.pg;
  const rows = [], runs = [];
  // one frame: tick, then the state the player sees
  await pg.evaluate(() => {
    // what the player sees, composed in the page right after the draw (same task, before the buffer is presented and cleared):
    // the 3D canvas, the fx canvas, then the intro's haze layer at its opacity (page.screenshot stalls on this loaded machine)
    window.__ijPic = () => {
      const gl = document.getElementById('gl'), fx = document.getElementById('fx'), f = document.getElementById('introFade');
      const c = document.createElement('canvas'); c.width = gl.width; c.height = gl.height; const x = c.getContext('2d');
      x.drawImage(gl, 0, 0, c.width, c.height); x.drawImage(fx, 0, 0, c.width, c.height);
      if (f) { const cs = getComputedStyle(f); x.globalAlpha = parseFloat(cs.opacity) || 0; x.fillStyle = cs.backgroundColor; x.fillRect(0, 0, c.width, c.height); x.globalAlpha = 1; }
      return c.toDataURL('image/png').split(',')[1];
    };
    window.__ij = (dt, draw) => {
      const T = window.__tempo, G = T.G; T.tick(dt, draw);
      const p = T.camera.position, d = T.camera.getWorldDirection(new T.camera.position.constructor());
      const f = document.getElementById('introFade'), op = f ? parseFloat(getComputedStyle(f).opacity) || 0 : 0;
      const I = G.introP;
      return { mode: G.mode, timer: +G.timer.toFixed(4), p: [p.x, p.y, p.z].map((v) => +v.toFixed(2)), d: [d.x, d.y, d.z].map((v) => +v.toFixed(4)), fade: +op.toFixed(3),
        Tg: I ? +I.Tg.toFixed(4) : null, flyT: T.fly.on && T.fly.P ? +T.fly.t.toFixed(3) : null };
    };
  });
  for (const c of list) for (const hn of HOLES) for (const fps of DTS) {
    const nh = c.key === 'little-course' ? 9 : 18; if (hn > nh) continue;
    const dt = 1 / fps;
    await pg.evaluate(({ ev, hn }) => { const T = window.__tempo; T.save().seenHow = true; T.save().settings.flyover = true; T.G.manual = true; T.startRound(T.defFor('tour', ev), Array(hn - 1).fill(4)); }, { ev: c.ev, hn });
    await pg.waitForFunction(() => !window.__tempo.G.loadingCourse, null, { timeout: 180000 });
    const start = await pg.evaluate(() => { const T = window.__tempo; const p = T.camera.position; return { mode: T.G.mode, p: [p.x, p.y, p.z] }; });
    // pass 1: no drawing, every frame recorded
    const F = await pg.evaluate(({ dt }) => { const out = []; for (let k = 0; k < 60 / (dt * 60) * 45; k++) { const r = window.__ij(dt, false); out.push(r); if (r.mode === 'aim') { for (let j = 0; j < 3; j++) out.push(window.__ij(dt, false)); break; } } return out; }, { dt });
    const J = [];
    for (let i = 1; i < F.length; i++) {
      const a = F[i - 1], b = F[i], s = Math.hypot(b.p[0] - a.p[0], b.p[1] - a.p[1], b.p[2] - a.p[2]);
      if (s > JUMP_M) J.push({ i, step: s, a, b, next: F[i + 1] || null });
    }
    const steps = []; for (let i = 1; i < F.length; i++) if (F[i].mode === F[i - 1].mode || true) steps.push(Math.hypot(F[i].p[0] - F[i - 1].p[0], F[i].p[1] - F[i - 1].p[1], F[i].p[2] - F[i - 1].p[2]));
    const nonJump = steps.filter((s) => s <= JUMP_M), maxSmooth = Math.max(0, ...nonJump);
    const run = { course: c.key, hole: hn, fps, frames: F.length, reachedAim: F[F.length - 1].mode === 'aim', flyFrames: F.filter((f) => f.mode === 'flyover').length, introFrames: F.filter((f) => f.mode === 'intro').length, maxSmoothStepM: +maxSmooth.toFixed(2), jumps: J.length };
    runs.push(run);
    for (const j of J) {
      // the jump frame j.i is the first frame drawn at the new place; fade there and on the frame before
      rows.push({ course: c.key, hole: hn, fps, frame: j.i, t: +(j.i * dt).toFixed(3), stepM: +j.step.toFixed(1), modeBefore: j.a.mode, modeAt: j.b.mode, timerBefore: j.a.timer, timerAt: j.b.timer, Tg: j.b.Tg != null ? j.b.Tg : j.a.Tg,
        fadeBefore: j.a.fade, fadeAt: j.b.fade, fadeAfter: j.next ? j.next.fade : '', pBefore: j.a.p.join(' '), pAt: j.b.p.join(' ') });
    }
    console.log(c.key, 'h' + hn, fps + 'fps', 'frames', F.length, 'fly', run.flyFrames, 'intro', run.introFrames, 'jumps', J.map((j) => j.i + ':' + j.step.toFixed(0) + 'm fade ' + j.a.fade + '->' + j.b.fade).join(', ') || '-', 'max smooth step', run.maxSmoothStepM);
    // pass 2: the same opening again, drawn and photographed around each jump (deterministic: same round, same clock steps)
    if (PICS && J.length && (hn <= 2) ) {
      await pg.evaluate(({ ev, hn }) => { const T = window.__tempo; T.G.manual = true; T.startRound(T.defFor('tour', ev), Array(hn - 1).fill(4)); }, { ev: c.ev, hn });
      await pg.waitForFunction(() => !window.__tempo.G.loadingCourse, null, { timeout: 180000 });
      let done = 0;   // ticks done: the next tick makes frame F[done]
      for (const j of J) {
        const from = Math.max(done, j.i - 3), to = j.i + 3;
        await pg.evaluate(({ dt, n }) => { for (let q = 0; q < n; q++) window.__ij(dt, false); }, { dt, n: from - done }); done = from;
        for (let f = from; f <= to && f < F.length; f++) {
          const { r, b64 } = await pg.evaluate(({ dt }) => { const r = window.__ij(dt, true); return { r, b64: window.__ijPic() }; }, { dt }); done = f + 1;
          const nm = c.key + '_h' + hn + '_' + fps + 'fps_f' + f + (f === j.i ? '_JUMP' : '') + '.png';
          fs.writeFileSync(path.join(o.out, 'img', nm), Buffer.from(b64, 'base64'));
          const ref = F[f]; const same = ref && Math.hypot(ref.p[0] - r.p[0], ref.p[1] - r.p[1], ref.p[2] - r.p[2]) < 0.05;
          console.log('   pic', nm, r.mode, 'timer', r.timer, 'fade', r.fade, same ? '(matches pass 1)' : '(DIFFERS from pass 1: ' + (ref && ref.p.join(' ')) + ' vs ' + r.p.join(' ') + ')');
        }
      }
    }
  }
  const cols = Object.keys(rows[0] || { course: 0 });
  fs.writeFileSync(path.join(o.out, 'jumps.csv'), [cols.join(',')].concat(rows.map((r) => cols.map((k) => r[k]).join(','))).join('\n') + '\n');
  fs.writeFileSync(path.join(o.out, 'runs.json'), JSON.stringify({ build: K.buildInfo(o.site), runs, rows, errors: g.errs }, null, 1));
  console.log('errors', g.errs.length, g.errs.slice(0, 3));
  await g.close();
})().catch((e) => { console.error(e); process.exit(1); });
