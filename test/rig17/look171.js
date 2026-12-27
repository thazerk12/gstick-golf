// Round 17.1: pictures of the gallery as you'd see it (real WebGL1 through headless-gl, no browser).
// usage: xvfb-run -a node test/rig17/look171.js SITE OUTDIR [course keys]
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const boot = require('../rig16/boot');
const NC = require(process.env.NAPI_CANVAS || '/opt/node-tools/node_modules/@napi-rs/canvas');
const site = path.resolve(process.argv[2] || '.'), out = path.resolve(process.argv[3] || '/tmp/look171'); fs.mkdirSync(out, { recursive: true });
const W = 393, H = 852;
const gl = require(process.env.GL || '/tmp/r17tools/node_modules/gl')(W, H, { preserveDrawingBuffer: true, antialias: true });
const g = boot(site, { gl, glW: W, glH: H }), T = g.T, w = g.win, E = T.E, V3 = w.THREE.Vector3;
const tick = (n, draw) => { for (let i = 0; i < n; i++) { g.sim.t += 1000 / 60; T.tick(1 / 60, !!draw); } };
function snap(file) {
  T.tick(0.0001, true);
  const px = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px);
  const c = NC.createCanvas(W, H), x = c.getContext('2d'), id = x.createImageData(W, H);
  for (let y = 0; y < H; y++) id.data.set(px.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4);
  x.putImageData(id, 0, 0); fs.writeFileSync(path.join(out, file), c.toBuffer('image/png'));
}
const keys = process.argv.slice(4).length ? process.argv.slice(4) : ['augusta', 'sawgrass-stadium'];
for (const key of keys) {
  const ci = E.COURSES.findIndex((c) => c.key === key), C = E.COURSES[ci];
  if (C.file) vm.runInContext(fs.readFileSync(path.join(site, C.file), 'utf8'), w);
  const ev = E.EVENTS.findIndex((e) => e.course === ci && E.TOUR.indexOf(e.idx) >= 0);
  T.startRound(T.defFor('tour', ev)); tick(300);
  const G = T.G, h = G.hole, L = T.CR.list;
  snap(key + '-a-address.png');   // the game's own view at the tee, lining up (only people near you watch)
  // a group on the rope line seen from the fairway, while you stand on the tee
  const lp = h.pointAtS(Math.min(200, h.len * 0.55)); let best = null, bd = 1e9;
  for (const p of L) { if (p.zone !== 'rope' && p.zone !== 'land') continue; const d = Math.hypot(p.x - lp.x, p.z - lp.z); if (d < bd) { bd = d; best = p; } }
  if (best) { const dx = best.x - lp.x, dz = best.z - lp.z, l = Math.hypot(dx, dz); G.freeCam = { pos: new V3(best.x - dx / l * 11, h.height(best.x, best.z) + 1.7, best.z - dz / l * 11), look: new V3(best.x, h.height(best.x, best.z) + 1.0, best.z) }; tick(90, true); snap(key + '-b-ropes.png'); }
  // the gallery round the green, seen from the green's edge while you're back on the tee (groups talk, drink, look at phones)
  { const gp = L.filter((p) => p.zone === 'green' && p.style !== 6); if (gp.length) { let cx = 0, cz = 0; const c0 = gp[0]; const near = gp.filter((p) => Math.hypot(p.x - c0.x, p.z - c0.z) < 12); for (const p of near) { cx += p.x; cz += p.z; } cx /= near.length; cz /= near.length; const dx = cx - h.pin.x, dz = cz - h.pin.z, l = Math.hypot(dx, dz); G.freeCam = { pos: new V3(cx - dx / l * 16, h.height(cx, cz) + 1.8, cz - dz / l * 16), look: new V3(cx, h.height(cx, cz) + 1.0, cz) }; tick(200, true); snap(key + '-i-gallery.png'); } }
  // the green from the approach, and behind the green where the chairs are
  const ap = h.pointAtS(Math.max(0, h.len - 24)); G.freeCam = { pos: new V3(ap.x, h.height(ap.x, ap.z) + 2, ap.z), look: new V3(h.pin.x, h.pin.y + 1.2, h.pin.z) }; tick(60, true); snap(key + '-c-green.png');
  const seat = L.find((p) => p.style === 6);
  if (seat) { const dx = seat.x - h.pin.x, dz = seat.z - h.pin.z, l = Math.hypot(dx, dz); G.freeCam = { pos: new V3(seat.x - dx / l * 7 + dz / l * 3, h.height(seat.x, seat.z) + 1.5, seat.z - dz / l * 7 - dx / l * 3), look: new V3(seat.x, h.height(seat.x, seat.z) + 0.7, seat.z) }; tick(30, true); snap(key + '-d-chairs.png'); }
  const wk = L.find((p) => p.walk);
  if (wk) { tick(120); G.freeCam = { pos: new V3(wk.x + 6, h.height(wk.x, wk.z) + 1.6, wk.z + 6), look: new V3(wk.x, h.height(wk.x, wk.z) + 0.9, wk.z) }; tick(2, true); snap(key + '-e-walker.png'); }
  // a group close up, between shots
  const grp = L.find((p) => p.zone === 'green' && p.style !== 6 && p.style !== 7 && Math.abs(p.soc) > 0.8);
  if (grp) { G.freeCam = { pos: new V3(grp.x + 4, h.height(grp.x, grp.z) + 1.6, grp.z + 4), look: new V3(grp.x, h.height(grp.x, grp.z) + 1.1, grp.z) }; tick(30, true); snap(key + '-f-group.png'); }
  G.freeCam = null;
  // the game's own cameras: an approach from about 70 m, and a putt (the green's gallery watches you)
  { const q = h.pointAtS(Math.max(0, h.len - 70)); G.ball.place(h, q.x, q.z); G.lie = E.S.FAIRWAY; G.club = E.CLUBS.findIndex((c) => c.id === 'PW' || c.id === 'SW'); if (G.club < 0) G.club = 9; G.aim = Math.atan2(h.pin.x - q.x, h.pin.z - q.z); G.camYaw = null; G.mode = 'aim'; tick(150, true); snap(key + '-g-approach.png'); }
  { const a = Math.atan2(h.green.x - h.pin.x, h.green.z - h.pin.z) + 2.6; G.ball.place(h, h.pin.x + Math.sin(a) * 4, h.pin.z + Math.cos(a) * 4); G.lie = E.S.GREEN; G.club = E.CLUBS.findIndex((c) => c.putter); G.aim = Math.atan2(h.pin.x - G.ball.x, h.pin.z - G.ball.z); G.camYaw = null; G.mode = 'aim'; tick(150, true); snap(key + '-h-putt.png'); }
  console.log(key, 'placed', L.length, 'styles', JSON.stringify(L.reduce((a, p) => { a[p.style] = (a[p.style] || 0) + 1; return a; }, {})), 'chairs', L.chairs ? L.chairs.length : 0, 'path runs', (T.CR.paths || []).length);
  G.round = null;
}
