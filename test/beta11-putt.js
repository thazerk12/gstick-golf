// Beta 1.1 (Taylor, Dec 29): putting. No browser needed: the game's own functions are lifted from game/*.js and run in Node.
// 1. putts keep their own camera preset (Standard to start; the button on the green changes only putts, a full swing's only full
//    swings; both are saved settings); 2. short and medium pulls roll exactly as before, a long backstroke reaches long putts;
// 3. the putting view is no longer pushed back for the flag (puttFlag.kMax 1).   node test/beta11-putt.js
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const dir = path.join(__dirname, '..', 'game'), src = fs.readdirSync(dir).filter((f) => f.endsWith('.js')).sort().map((f) => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n');
const fn = (name) => { const i = src.indexOf('function ' + name + '('); if (i < 0) throw new Error('no ' + name); let d = 0, j = src.indexOf('{', i); for (; j < src.length; j++) { if (src[j] === '{') d++; else if (src[j] === '}' && --d === 0) break; } return src.slice(i, j + 1); };
const num = (re) => { const m = src.match(re); if (!m) throw new Error('missing ' + re); return +m[1]; };
const fail = []; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fail.push(m); };
const CL = Array.from({ length: 13 }, (_, i) => ({ putter: i === 12 }));
const ctx = { E: { CLUBS: CL }, G: { club: 0, mode: 'aim', look: null }, save: { settings: { cam: 'high' } }, persisted: 0, Math,
  FEEL: { putt: { dMax: num(/putt: \{ dMax: ([\d.]+)/), cap: num(/putt: \{ dMax: [\d.]+, cap: ([\d.]+)/) }, power: { exp: 1.25, wedgeExp: 1.55 } },
  CAM_PRESETS: ['close', 'std', 'high'], clamp: (v, a, b) => Math.min(b, Math.max(a, v)), Snd: { play() {} }, updateHUD() {} };
ctx.persist = () => { ctx.persisted++; };
vm.createContext(ctx);
vm.runInContext(['isPutter', 'camPreset', 'cycleCam', 'pullCap', 'pullPower', 'puttRoll'].map(fn).join('\n') + '\nthis.T = { isPutter, camPreset, cycleCam, pullPower, puttRoll };', ctx);
const T = ctx.T, G = ctx.G, S = ctx.save.settings, PUT = 12;
G.club = 0; ok(T.camPreset() === 'high', 'full swings keep their preset (High)');
G.club = PUT; ok(T.camPreset() === 'std', 'putts start on Standard, the low view');
T.cycleCam(); ok(T.camPreset() === 'high' && S.camPutt === 'high' && S.cam === 'high', 'the button on the green sets only the putting preset');
G.club = 0; T.cycleCam(); ok(S.cam === 'close', 'the button on a full swing sets only the full-swing preset');
G.club = PUT; ok(T.camPreset() === 'high', 'the putting pick holds after a full swing (no reset each putt)');
ok(ctx.persisted === 2, 'each pick is saved with the settings');
const old = (p) => 24 * Math.min(p, 1.12) ** 2;
ok([0.2, 0.5, 0.8, 1.0, 1.12].every((p) => Math.abs(T.puttRoll(T.pullPower(p)) - old(p)) < 1e-9), 'short and medium putts roll exactly as before');
const far = T.puttRoll(T.pullPower(ctx.FEEL.putt.cap)), past = T.puttRoll(T.pullPower(2));
ok(far >= 45 && far === past, 'a longer backstroke reaches ' + far.toFixed(1) + ' m (' + (far * 3.28).toFixed(0) + ' ft) flat, was 30 m; capped');
G.club = 0; ok(T.pullPower(1.4) === 1, 'full swings unchanged (still stop at 100%)');
ok(num(/puttFlag: \{ top: [\d.]+, pad: \d+, kMax: ([\d.]+)/) === 1, 'putting camera no longer backs off for the flag');
console.log(fail.length ? fail.length + ' failed' : 'all passed'); process.exit(fail.length ? 1 : 0);
