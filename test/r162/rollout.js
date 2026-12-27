// round 16.2: carry, bounces, first hop and roll-out by club on flat fairway, green, rough and sand (shotParams at the given
// powers, straight). ENGINE= another engine. node rollout.js
const E = require(process.env.ENGINE || '../../engine.js'); E.calibrate();
const S = E.S;
// SPJ='{"1":{"mu":0.6}}' overrides rows of E.SP; ROLLJ='{...}' overrides E.ROLL (round 16.2 knobs)
if (process.env.SPJ) for (const [k, v] of Object.entries(JSON.parse(process.env.SPJ))) Object.assign(E.SP[k], v);
if (process.env.ROLLJ && E.ROLL) Object.assign(E.ROLL, JSON.parse(process.env.ROLLJ));
const mk = (surf, stimp) => ({ pin: { x: 0, z: 1e6, y: 0 }, wind: { x: 0, z: 0 }, trees: [], greenRoll: (1.83 * 1.83) / (2 * (stimp || 11) * 0.3048) / E.G,
  height() { return 0; }, surface() { return surf; }, pondAt() { return null }, normal(x, z, o) { o.x = 0; o.y = 1; o.z = 0; return o; }, treesNear() { return []; } });
const rows = [];
for (const [sn, su] of [['fairway', S.FAIRWAY], ['green', S.GREEN], ['rough', S.ROUGH], ['sand', S.SAND]]) {
  const h = mk(su);
  for (const id of ['DR', '5I', '7I', '9I', 'PW', 'SW']) for (const pw of [1, 0.66, 0.3]) {
    const c = E.CLUBS.find((q) => q.id === id); if (!c) continue; if (id === 'DR' && pw < 1) continue;
    const sp = E.shotParams(c, pw, 0, S.FAIRWAY, null), b = new E.Ball(); b.place(h, 0, 0); b.launch(sp.speed, sp.launch, 0, sp.spin, 0);
    const ev = []; let n = 0, hop = 0, landT = null, land = null, bounces = 0;
    while ((b.state === 'air' || b.state === 'roll') && n++ < 100000) { b.step(h, E.DT, ev); for (const e of ev) { if (e.type === 'land') land = b.z; if (e.type === 'bounce') bounces++; } ev.length = 0; if (land != null && b.state === 'air' && bounces >= 1) hop = Math.max(hop, b.y - E.BALL_R); }
    rows.push([sn, id, pw, land.toFixed(1), (b.z - land).toFixed(1), hop.toFixed(2), bounces, (b.t).toFixed(1)].join('\t'));
  }
}
console.log('surf\tclub\tpow\tcarry\troll\thop\tbnc\tt'); console.log(rows.join('\n'));
