// round 15: the catalog. Every round 14 club and shaft is still there with the same numbers (players own them), ids are unique,
// every head's shafts exist, the playing numbers stay in their bands (SPEC.md 7.2), wedges' builds parse, and every head's
// default build gives finite numbers at 75 and 105 mph. node test/catalog15.js
const Q = require('../equipment.js'), B = require('../bag.js'), fs = require('fs'), path = require('path');
let fails = 0;
const ok = (name, cond, info) => { if (!cond) fails++; console.log((cond ? 'ok   ' : 'FAIL ') + name + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 300) : '')); };
const OLD = { heads: JSON.parse(fs.readFileSync(path.join(__dirname, 'catalog14.json'), 'utf8')) };
const noAid = (p) => { if (!p) return p; const q = Object.assign({}, p); delete q.alignAid; return q; };   // putters gained an alignment-aid field
const ids = new Set(), sh = new Set(Q.SHAFTS.map((s) => s.id));
const dup = Q.HEADS.filter((h) => (ids.has(h.id) ? true : (ids.add(h.id), false)));
ok('unique head ids (' + Q.HEADS.length + ' heads, ' + Q.SHAFTS.length + ' shafts, ' + Q.GRIPS.length + ' grips)', !dup.length, dup.map((h) => h.id));
const lost = OLD.heads.filter((o) => { const n = B.HEAD[o.id]; return !n || JSON.stringify(n.fx) !== JSON.stringify(o.fx) || JSON.stringify(noAid(n.pfx)) !== JSON.stringify(noAid(o.pfx)) || n.usd !== o.usd || o.slots.some((s) => n.lofts[s] !== o.lofts[s]); });
ok('every round 14 head kept with the same numbers, price and lofts', !lost.length, lost.map((o) => o.id));
const noShaft = Q.HEADS.filter((h) => !h.shafts.length || h.shafts.some((s) => !sh.has(s)));
ok('every head\'s stock shafts exist', !noShaft.length, noShaft.map((h) => h.id));
const out = Q.HEADS.filter((h) => h.fx && !h.special && h.maker !== 'uskids' && (h.fx.carryMul < 0.94 || h.fx.carryMul > 1.06));
ok('head carry within ±6% (specialty clubs aside)', !out.length, out.map((h) => h.id + ' ' + h.fx.carryMul));
const badW = [];
for (const h of Q.HEADS.filter((x) => x.kind === 'wedge' && x.wedge)) for (const s of h.slots) { const d = B.wedgeDefault(h, s); if (d && !B.grindFx(h, d)) badW.push(h.id + ' ' + s + ' ' + d); }
ok('every wedge slot has a default build with a grind', !badW.length, badW);
const nan = [];
for (const h of Q.HEADS) for (const s of h.slots) for (const ss of [75, 105]) {
  const fx = B.clubFx({ uid: 'x', item: h.id, slot: s, shaft: h.shafts[0], flex: null, wb: h.kind === 'wedge' ? B.wedgeDefault(h, s) : undefined }, ss);
  const vals = h.kind === 'putter' ? [fx.puttDevMul] : [fx.carryMul, fx.launchDelta, fx.spinMul, fx.devMul, fx.curveMul, fx.drawBias, fx.mishitKeep];
  if (vals.some((v) => !Number.isFinite(v))) nan.push(h.id + ' ' + s);
}
ok('every head in every slot builds finite numbers at 75 and 105 mph', !nan.length, nan.slice(0, 10));
const logo = Q.HEADS.filter((h) => /logo|wordmark|emblem/i.test(JSON.stringify(h.look) + h.blurb)).concat(Q.GRIPS.filter((g) => /logo|wordmark|emblem/i.test(JSON.stringify(g.colors))));
ok('no logo or wordmark fields anywhere', !logo.length, logo.map((h) => h.id));
const gfx = Q.GRIPS.filter((g) => Object.entries(g.fx || {}).some(([k, v]) => (k === 'lineMul' ? v < 1 || v > 1.12 : k === 'launchDelta' ? Math.abs(v) > 0.5 : k === 'mishitAdd' ? Math.abs(v) > 0.006 : v < 0.96 || v > 1.03)));
ok('grip effects stay small', !gfx.length, gfx.map((g) => g.id));
console.log(fails ? fails + ' FAILED' : 'all passed'); process.exit(fails ? 1 : 0);
