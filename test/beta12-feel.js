// Beta 1.2 (Taylor, Dec 29): full-swing power is smooth and even ("It feels very 0-46-100 percent"), small wedge pulls make short
// chips ("Chipping is also goes so far"), the putter's backstroke is 10% longer for the same roll ("needs to go slower"), the birds
// are quieter and further apart ("intrusive"). No browser: the game's own functions run in Node with the real engine.
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const dir = path.join(__dirname, '..', 'game'), src = fs.readdirSync(dir).filter((f) => f.endsWith('.js')).sort().map((f) => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n');
const fn = (name) => { const i = src.indexOf('function ' + name + '('); if (i < 0) throw new Error('no ' + name); let d = 0, j = src.indexOf('{', i); for (; j < src.length; j++) { if (src[j] === '{') d++; else if (src[j] === '}' && --d === 0) break; } return src.slice(i, j + 1); };
const obj = (key) => { const i = src.indexOf(key); let d = 0, j = src.indexOf('{', i); const s = j; for (; j < src.length; j++) { if (src[j] === '{') d++; else if (src[j] === '}' && --d === 0) break; } return vm.runInNewContext('(' + src.slice(s, j + 1) + ')'); };
const fail = []; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fail.push(m); };
const E = require('../engine.js'); E.calibrate();
const FEEL = { power: obj('    power: {'), putt: obj('    putt: { dMax'), swingZone: obj('swingZone: {') };
const ctx = { E, G: { club: 0 }, FEEL, Math, clamp: (v, a, b) => Math.min(b, Math.max(a, v)) };
vm.createContext(ctx);
vm.runInContext(['isPutter', 'pullCap', 'powerCurve', 'pullPower'].map(fn).join('\n') + '\nthis.T = { pullPower };', ctx);
const T = ctx.T, G = ctx.G;
function carry(ci, p, lie) {
  const c = E.CLUBS[ci], sp = E.shotParams(c, p, 0, lie, null), b = new E.Ball(); b.place(E.FLAT, 0, 0); b.launch(sp.speed, sp.launch, 0, sp.spin, sp.side);
  let n = 0; const ev = []; while (b.state === 'air' && !b.landed && n < 20000) { b.step(E.FLAT, 1 / 240, ev); n++; } return b.carry || Math.hypot(b.x, b.z);
}
const pulls = []; for (let x = 0.05; x <= 1.0001; x += 0.05) pulls.push(+x.toFixed(2));
for (const ci of [3, 5, 7, 8, 9, 10, 11]) {
  G.club = ci; const id = E.CLUBS[ci].id, full = carry(ci, 1, 0);
  const pw = pulls.map((x) => T.pullPower(x)), cr = pulls.map((x, i) => carry(ci, pw[i], 0) / full);
  ok(pw.every((v, i) => i === 0 || v > pw[i - 1]) && cr.every((v, i) => i === 0 || v > cr[i - 1]), id + ': power and carry rise with every bit of pull');
  ok(Math.abs(T.pullPower(1) - 1) < 1e-9 && T.pullPower(1.12) === 1 && Math.abs(cr[cr.length - 1] - 1) < 1e-9, id + ': a full pull is still 100% (' + full.toFixed(0) + ' m)');
  const steps = cr.map((v, i) => (i ? v - cr[i - 1] : v)).slice(4), mx = Math.max(...steps), mn = Math.min(...steps);
  ok(mx < 0.09 && mn > 0.02, id + ': no jumps or flat spots from 25% pull up (each 5% of pull adds ' + (mn * 100).toFixed(1) + '-' + (mx * 100).toFixed(1) + '% carry)');
  const at = (x) => cr[pulls.indexOf(x)];
  if (ci < 8) ok(Math.abs(at(0.5) - 0.5) < 0.03 && Math.abs(at(0.7) - 0.7) < 0.03, id + ': half a pull ~ half the carry (50% -> ' + (at(0.5) * 100).toFixed(0) + '%, 70% -> ' + (at(0.7) * 100).toFixed(0) + '%)');
  else ok(at(0.6) >= 0.4 && at(0.8) >= 0.7 && at(0.7) >= 0.58, id + ': 60-80% shots at a 60-80% pull (60 -> ' + (at(0.6) * 100).toFixed(0) + '%, 70 -> ' + (at(0.7) * 100).toFixed(0) + '%, 80 -> ' + (at(0.8) * 100).toFixed(0) + '%)');
}
// short chips: Taylor's chip pulls were 0.41-0.52 for 7-13 m pins; the same pull now carries less, and a small pull carries a few metres
G.club = 10; const sw = (x) => carry(10, T.pullPower(x), 0), old = (x) => carry(10, Math.pow(x, 1.55), 0);
ok(sw(0.443) < old(0.443) * 0.85, 'SW chip at his 44% pull: ' + old(0.443).toFixed(1) + ' m before, ' + sw(0.443).toFixed(1) + ' m now');
ok(sw(0.25) > 1.5 && sw(0.25) < 7, 'SW at a quarter pull (' + Math.round(0.25 * 255) + ' px on his phone) carries ' + sw(0.25).toFixed(1) + ' m');
// putter: same roll for a given power; 10% more stroke for it
const K = FEEL.swingZone.clubK; ok(Math.abs(K[12] / 1.5 - 1.1) < 1e-9, 'putter backstroke 10% longer for the same roll (clubK 1.5 -> ' + K[12] + ')');
G.club = 12; ok([0.2, 0.6, 1, 1.3].every((x) => T.pullPower(x) === x), 'putt power is still the pull, so putt distances at a given power are unchanged');
// birds
const amb = obj('amb: {'); ok(amb.birds <= 0.06 && amb.bed <= 0.06 && amb.spread.gapK > 1.5, 'birds -5 dB, bed quieter, calls ' + amb.spread.gapK + 'x further apart');
const SK = vm.runInNewContext('(' + (() => { const i = src.indexOf('const SoundKitMake = function () {') + 'const SoundKitMake = '.length; let d = 0, j = src.indexOf('{', i); for (; j < src.length; j++) { if (src[j] === '{') d++; else if (src[j] === '}' && --d === 0) break; } return src.slice(i, j + 1); })() + ')()', { Math, Float32Array, Int16Array, Uint8Array, console });
let seed = 7; const R = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const count = (sp) => { seed = 7; const st = {}; let n = 0; for (let t = 0; t < 600; t += 0.4) n += SK.plan(SK.REGIONS.tn, st, t, t + 0.4, R, () => 2.5, () => 4, sp).length; return n; };
const before = count(null), now = count(amb.spread);
ok(now < before * 0.65, 'Little Course: ' + (before / 10).toFixed(1) + ' calls a minute before, ' + (now / 10).toFixed(1) + ' now');
console.log(fail.length ? fail.length + ' failed' : 'all passed'); process.exit(fail.length ? 1 : 0);
