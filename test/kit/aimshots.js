// Robot test kit: the address view at chosen ball spots (round 20, aim). For each spot the ball is put there as after a shot
// (G.pending + nextShot, so the game's own autoClub / autoAim run), the camera settles, and the picture is taken with the aim
// line on. Records the club, the aim against the pin's bearing, and where the flag is on screen (share of the width from the
// centre; on screen or not) and where the aim line points on screen.
//   node test/kit/aimshots.js [--site DIR] [--out DIR] --spots FILE.json [--tag before]
// spots: [{ course, hole, x, z, name }] (hole frame, metres; test/kit/aim.js's cases give them)
'use strict';
const fs = require('fs');
const K = require('./lib.js');
const o = K.args('aimshots'), rep = new K.Report('aimshots', o);
const xi = (k) => { const i = o.extra.indexOf(k); return i >= 0 ? o.extra[i + 1] : null; };

async function main() {
  const E = K.engine(o.site), spots = JSON.parse(fs.readFileSync(xi('--spots'), 'utf8')), tag = xi('--tag') || 'shot', out = [];
  const g = await K.openGame(o.site, { dpr: 2 }), pg = g.pg;
  await pg.evaluate(() => { const T = window.__tempo; T.save().settings.flyover = false; T.save().seenHow = true; });
  let cur = null;
  for (const s of spots) {
    const c = K.courseList(E, [s.course])[0];
    if (!cur || cur.k !== s.course || cur.h !== s.hole) { await K.playHole(pg, c.ev, s.hole); cur = { k: s.course, h: s.hole }; }
    const r = await pg.evaluate((s) => {
      const T = window.__tempo, G = T.G, h = G.hole, V = T.cam.pos.constructor;
      G.strokes = 1; G.pending = { x: s.x, z: s.z }; G.mode = 'settle'; T.nextShot();
      for (let i = 0; i < 240; i++) T.tick(1 / 60, false);
      G.beamT = 0; T.tick(1 / 60, false); T.tick(0.0001, true);
      const cam = T.camera, b = G.ball, proj = (x, y, z) => { const v = new V(x, y, z).project(cam); return { sx: v.x / 2, sy: -v.y / 2, front: v.z < 1 }; };
      const fp = T.world.flag ? T.world.flag.getWorldPosition(new V()) : new V(h.pin.x, h.pin.y, h.pin.z);
      const flag = proj(fp.x, fp.y + 1.2, fp.z), d = 30, ax = b.x + Math.sin(G.aim) * d, az = b.z + Math.cos(G.aim) * d, aimP = proj(ax, h.height(ax, az), az);
      const bear = Math.atan2(h.pin.x - b.x, h.pin.z - b.z), off = Math.atan2(Math.sin(G.aim - bear), Math.cos(G.aim - bear)) * 180 / Math.PI;
      return { club: T.E.CLUBS[G.club].id, lie: T.E.SURF_NAMES[G.lie], distM: Math.round(Math.hypot(h.pin.x - b.x, h.pin.z - b.z)), aimOffDeg: Math.round(off * 10) / 10,
        camYawOffDeg: Math.round(Math.atan2(Math.sin(T.camYaw() - G.aim), Math.cos(T.camYaw() - G.aim)) * 1800 / Math.PI) / 10,
        flagX: Math.round(flag.sx * 1000) / 1000, flagOn: flag.front && Math.abs(flag.sx) <= 0.5 && Math.abs(flag.sy) <= 0.5, aimLineX: Math.round(aimP.sx * 1000) / 1000, mode: G.mode };
    }, s);
    const img = rep.img((s.name || s.course + '_' + s.hole) + '_' + tag + '.png'); await pg.screenshot({ path: img, timeout: 180000 });
    r.spot = s; r.img = img; out.push(r); console.log(JSON.stringify(r));
    rep.find('info', 'aim-shot', r.club + ' from ' + r.distM + ' m: aim ' + r.aimOffDeg + ' deg off the pin, flag at ' + r.flagX + ' of the width from centre' + (r.flagOn ? '' : ' (off screen)'), { where: s.course + ' ' + s.hole, img, numbers: r });
  }
  fs.writeFileSync(require('path').join(o.out, 'aimshots-' + tag + '.json'), JSON.stringify(out, null, 1));
  if (g.errs.length) rep.find('high', 'aimshots-page-errors', g.errs.slice(0, 3).join(' | '));
  await g.close();
}
(async () => { try { await main(); } catch (e) { rep.error(e); console.error(e); } rep.write(); })();
