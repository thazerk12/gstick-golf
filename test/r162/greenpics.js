// round 16.2: the painted green (course texture and the sharp near-ball repaint) round the cup, for a generated hole and Augusta 1,
// saved as PNGs to OUT (default /tmp/greens). node test/r162/greenpics.js SITE [tag]
const fs = require('fs'), path = require('path'), boot = require('../rig16/boot');
const NC = require(process.env.NAPI_CANVAS || '/opt/node-tools/node_modules/@napi-rs/canvas');
(async () => {
  const g = boot(process.argv[2]); await new Promise((r) => setTimeout(r, 300)); const T = g.win.__tempo, tag = process.argv[3] || 'x', OUT = process.env.OUT || '/tmp/greens';
  fs.mkdirSync(OUT, { recursive: true });
  for (const [name, def] of [['gen', T.defFor('tour', 0)], ['augusta', T.defFor('tour', 24)]]) {
    T.startRound(def); for (let i = 0; i < 300; i++) T.tick(1 / 60, false);
    const h = T.G.hole, tex = T.world.tex, im = tex.image, b = h.bounds, W = b.maxX - b.minX, D = b.maxZ - b.minZ;
    const R = Math.max(h.grx, h.grz) + 5, sx = im.width / W, sz = im.height / D;
    const x0 = (h.green.x - R - b.minX) * sx, z0 = (h.green.z - R - b.minZ) * sz, w = 2 * R * sx, hh = 2 * R * sz;
    const out = NC.createCanvas(512, Math.round(512 * hh / w)); out.getContext('2d').drawImage(im._nc || im, x0, z0, w, hh, 0, 0, out.width, out.height);
    fs.writeFileSync(path.join(OUT, name + '-' + tag + '.png'), out.toBuffer('image/png'));
    // the near repaint round the pin (4 cm a pixel)
    T.G.ball.x = h.pin.x - 2; T.G.ball.z = h.pin.z - 2; T.paintNear && T.paintNear(h.pin.x, h.pin.z);
    console.log(name, 'green', h.grx.toFixed(1), h.grz.toFixed(1), 'tex', im.width, im.height);
  }
  process.exit(0);
})();
