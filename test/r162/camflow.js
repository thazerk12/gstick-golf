// round 16.2: the camera through a whole shot, contact to the next address (driver, 7-iron, sand wedge; 60 fps): speed per frame,
// the biggest frame-to-frame change in speed (a jump), turn rate, and where the ball is on screen (share of frames it's off screen
// or above the HUD's bottom). KIT= the test kit's feel.js. node test/r162/camflow.js SITE
const fs = require('fs'), vm = require('vm'), path = require('path'), boot = require('../rig16/boot');
const src = fs.readFileSync(boot.KIT, 'utf8').split('\n');
(async () => {
  const g = boot(process.argv[2]); await new Promise((r) => setTimeout(r, 300)); const w = g.win; w.__sim = g.sim;
  vm.runInContext('(' + src.slice(95, 198).join('\n').replace(/^function pageLib\(\) \{/, 'function () {') + ')()', w);
  const F = w.__feel; F.begin(); const T = w.__tempo, THREE = w.THREE, rec = [], t0 = T.tick, v = new THREE.Vector3();
  T.tick = function (dt, d) { t0(dt, d); const c = T.camera; c.updateMatrixWorld(); v.copy(T.ballMesh.position).project(c);
    rec.push({ p: c.position.clone(), q: c.quaternion.clone(), m: T.G.mode, ph: T.CV.phase, bx: v.x, by: v.y, bz: v.z, st: T.G.ball.state }); };
  for (const ci of [0, 6, 10]) {
    rec.length = 0; F.swing({ ci, pull: 1, up: 180, hold: 100, hz: 60, touch: 60, follow: true });
    for (let i = 0; i < 60 * 14 && T.G.mode !== 'aim'; i++) T.tick(1 / 60, false);
    for (let i = 0; i < 90; i++) T.tick(1 / 60, false);
    const c = rec.findIndex((x) => x.ph === 'follow'), sp = [], rot = [];
    for (let i = c + 1; i < rec.length; i++) { sp.push(rec[i].p.distanceTo(rec[i - 1].p) * 60); rot.push(rec[i].q.angleTo(rec[i - 1].q) * 180 / Math.PI * 60); }
    const jump = sp.slice(1).map((x, i) => Math.abs(x - sp[i])), ji = jump.indexOf(Math.max(...jump));
    const fl = rec.slice(c).filter((x) => x.m === 'flight'), off = fl.filter((x) => x.bz > 1 || Math.abs(x.bx) > 1 || x.by < -1 || x.by > 1).length, high = fl.filter((x) => x.by > 1 - 2 * 110 / 852).length;
    const modes = []; rec.slice(c).forEach((x, i) => { if (!modes.length || modes[modes.length - 1][0] !== x.m) modes.push([x.m, i]); });
    console.log('club', T.E.CLUBS[ci].id, 'frames', sp.length, 'top speed', Math.max(...sp).toFixed(1), 'm/s; biggest jump', Math.max(...jump).toFixed(1), 'm/s at frame', ji + 1, '(' + rec[c + ji + 1].m + '); top turn', Math.max(...rot).toFixed(0), 'deg/s; ball off screen', off, 'of', fl.length, 'flight frames, behind the cards', high);
    console.log('  modes', modes.map((x) => x[0] + '@' + x[1]).join(' '));
    console.log('  speed every 10th frame', sp.filter((_, i) => i % 10 === 0).map((x) => x.toFixed(0)).join(' '));
    console.log('  turn every 10th frame', rot.filter((_, i) => i % 10 === 0).map((x) => x.toFixed(0)).join(' '));
  }
  process.exit(0);
})();
