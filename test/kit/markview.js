// Round 33: Mark it views. Draws every Mark it note's own camera on a build, so a course fix can be shown before and after
// from exactly where Taylor stood. Reads a MARKS-JSON list (the line his Mark it list sends, or a file of it).
//   node test/kit/markview.js --marks FILE.json [--site DIR] [--out DIR] [--tag before|after] [--only 1,4,6]
// Writes <out>/<tag>-mark-<n>-<course>-h<hole>.png (393 x 852 at 2x, the phone's view without the HUD). The camera keeps its
// height above the ball's spot, so a hole whose ground was raised or lowered is seen from the same place over the new ground.
'use strict';
// the ball's centre sits this far over the ground at rest on a tee or lie, as the Mark it note records it (measured on round 28)
const BALL_UP = 0.02;
const path = require('path'), fs = require('fs'), K = require('./lib.js');

(async () => {
  const o = K.args('markview'), a = process.argv.slice(2), opt = (k) => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : null; };
  const marks = JSON.parse(fs.readFileSync(opt('--marks'), 'utf8')), tag = opt('--tag') || 'view', only = opt('--only') ? opt('--only').split(',').map(Number) : null;
  const E = K.engine(o.site), G = await K.openGame(o.site, { W: 393, H: 852, dpr: 2 });
  const evOf = (key) => { const ci = E.COURSES.findIndex((c) => c.key === key); const ev = E.EVENTS.find((e) => e.course === ci); return ev ? ev.idx : null; };
  let n = 0;
  for (let i = 0; i < marks.length; i++) {
    const m = marks[i], no = i + 1; if (only && !only.includes(no)) continue;
    const ev = evOf(m.course); if (ev == null) { console.log('no event for', m.course); continue; }
    await G.pg.evaluate(({ ev, hole }) => { const T = window.__tempo; T.save().seenHow = true; T.save().settings.flyover = false; T.G.manual = true; T.mark.MK.on = false; T.G.paused = false; T.startRound(T.defFor('tour', ev), Array(hole - 1).fill(3)); }, { ev, hole: m.hole });
    await G.pg.waitForFunction(() => !window.__tempo.G.loadingCourse, null, { timeout: 180000 });
    const png = await G.pg.evaluate((m) => {
      const T = window.__tempo, Gm = T.G; let k = 0; while (Gm.mode !== 'aim' && k++ < 3000) T.tick(1 / 60, false);
      for (let j = 0; j < 30; j++) T.tick(1 / 60, false);
      // the ball's spot now (the tee: the mark's ball, or the tee for later shots) and the mark's ball then: keep the camera's height over it
      const h = Gm.hole, bx = m.ball[0], bz = m.ball[2], dy = h.height(bx, bz) + m.BALL_UP - m.ball[1];
      const cam = T.camera; Gm.paused = true; T.mark.MK.on = true; window.__mvDy = dy;
      for (const id of ['hud', 'btnMark']) { const el = document.getElementById(id); if (el) el.style.visibility = 'hidden'; }
      if (m.cam.atPin) {   // round 33: a close look at the flag: the camera at an offset from the pin, looking at the cloth
        const p = h.pin, o = m.cam.atPin; cam.fov = m.cam.fov || 30; cam.position.set(p.x + o[0], p.y + o[1], p.z + o[2]); cam.lookAt(p.x + 0.3, p.y + 2.08, p.z); cam.updateProjectionMatrix();
      } else {
      // the game keeps its camera 0.35 m over the ground (15-camera): so does this, where an edit raised the ground under the camera
      const cy = Math.max(m.cam.pos[1] + dy, h.height(m.cam.pos[0], m.cam.pos[2]) + 0.35), dl = cy - m.cam.pos[1] - dy;
      cam.fov = m.cam.fov; cam.position.set(m.cam.pos[0], cy, m.cam.pos[2]);
      cam.lookAt(m.cam.pos[0] + m.cam.dir[0], cy + m.cam.dir[1] - dl * 0.05, m.cam.pos[2] + m.cam.dir[2]); cam.updateProjectionMatrix();   // dl: lifted, a touch more down
      }
      T.tick(1 / 60, true); T.tick(1 / 60, true);
      return T.renderer.domElement.toDataURL('image/png');
    }, Object.assign({ BALL_UP }, m));
    const dy = await G.pg.evaluate(() => window.__mvDy);
    const f = path.join(o.out, tag + '-mark-' + no + '-' + m.course + '-h' + m.hole + '.png');
    fs.writeFileSync(f, Buffer.from(png.split(',')[1], 'base64')); n++;
    console.log(f, 'camera raised', dy.toFixed(2), 'm');
  }
  if (G.errs.length) console.log('page errors:', G.errs.slice(0, 5));
  await G.close();
  console.log(n + ' views');
})().catch((e) => { console.error(e); process.exit(1); });
