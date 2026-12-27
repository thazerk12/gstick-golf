// Round 17.2: the crowd cam in the rig with a real WebGL1 context (headless-gl, no browser). Pictures of a cut after a shot
// and at a hole-out (with the second bubble), checks that the settle waits, that a tap skips, and that the camera comes back.
// usage: xvfb-run -a node test/rig17/cam172.js SITE OUTDIR [course keys]
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const boot = require('../rig16/boot');
const NC = require(process.env.NAPI_CANVAS || '/opt/node-tools/node_modules/@napi-rs/canvas');
const site = path.resolve(process.argv[2] || '.'), out = path.resolve(process.argv[3] || '/tmp/cam172'); fs.mkdirSync(out, { recursive: true });
const W = 393, H = 852;
const errs = []; console.error = (...a) => errs.push(a.map((x) => (x && x.stack) ? x.stack.split('\n').slice(0, 3).join(' / ') : String(x)).join(' ').slice(0, 300));
const gl = require(process.env.GL || '/tmp/r17tools/node_modules/gl')(W, H, { preserveDrawingBuffer: true, antialias: true });
const g = boot(site, { gl, glW: W, glH: H }), T = g.T, w = g.win, E = T.E;
const tick = (n) => { for (let i = 0; i < n; i++) { g.sim.t += 1000 / 60; T.tick(1 / 60, true); } };
function snap(file) {
  const px = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px);
  const c = NC.createCanvas(W, H), x = c.getContext('2d'), id = x.createImageData(W, H);
  for (let y = 0; y < H; y++) id.data.set(px.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4);
  x.putImageData(id, 0, 0); const fxc = w.document.getElementById('fx'); if (fxc && fxc._nc) x.drawImage(fxc._nc, 0, 0, W, H);
  fs.writeFileSync(path.join(out, file), c.toBuffer('image/png'));
}
const res = [];
for (const key of (process.argv.slice(4).length ? process.argv.slice(4) : ['augusta', 'sawgrass-stadium', 'franklin-bridge'])) {
  const ci = E.COURSES.findIndex((c) => c.key === key), C = E.COURSES[ci];
  if (C.file) vm.runInContext(fs.readFileSync(path.join(site, C.file), 'utf8'), w);
  const ev = E.EVENTS.findIndex((e) => e.course === ci && E.TOUR.indexOf(e.idx) >= 0);
  T.startRound(T.defFor('tour', ev)); tick(300);
  const G = T.G, h = G.hole, r = { key };
  // a drive, then a cut while it settles
  T.takeShot(1, 0, 1); for (let i = 0; i < 900 && G.mode === 'flight'; i++) tick(1);
  r.afterShot = G.mode; const t0 = G.timer;
  T.Bub.offer('pure', { force: true }); tick(20);
  r.cut = !!G.crowdCam; r.settleHeld = Math.abs(G.timer - t0) < 0.05; r.bubble = T.Bub.state().cur.map((c) => c.text);
  if (G.crowdCam) snap(key + '-1-shot.png');
  let n = 0; while (G.crowdCam && n++ < 400) tick(1); r.cutSecs = +(n / 60).toFixed(2); r.back = !G.freeCam;
  tick(120);
  // a hole-out: eagle (two bubbles), then a tap skips
  G.ball.place(h, h.pin.x + 1.2, h.pin.z - 1.6); G.lie = E.S.GREEN; G.club = E.CLUBS.findIndex((c) => c.putter); G.aim = Math.atan2(h.pin.x - G.ball.x, h.pin.z - G.ball.z); G.mode = 'aim'; tick(60);
  G.shot = { putt: false, sx: G.ball.x - 40, sz: G.ball.z, calls: [] }; G.strokes = 2; G.ball.place(h, h.pin.x, h.pin.z); T.finishHole(2, false);
  T.Bub.offer('eagle', { force: true, two: true, delay: 0.7, holed: true }); tick(110);
  r.holedCut = !!G.crowdCam; r.holedBubbles = T.Bub.state().cur.map((c) => c.text);
  if (G.crowdCam) snap(key + '-2-holed.png');
  T.Bub.skip(); tick(2); r.skipped = !G.crowdCam && !G.freeCam;
  res.push(r); console.log(JSON.stringify(r));
  G.round = null;
}
console.log('errors', errs.filter((e) => !/resized/.test(e)).length, JSON.stringify(errs.filter((e) => !/resized/.test(e)).slice(0, 3)));
