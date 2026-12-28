// Round 20 (course looks): the horizon files' sea flags (scenery `far.sea`) came from 30 m tiles that give the near-shore sea as
// 0-1.5 m, so a few rings on the sea side were left as "land" a metre or so above the water: drawn as olive strips and
// flickering patches out on the ocean. This marks every ring point at or under MAXH metres as sea, only on the bearings given
// (the sea side; low land on the other side, a beach or a valley, stays land). Edits scenery/<key>.js in place.
//   node tools/far_sea.js KEY FROM_DEG TO_DEG [MAXH=1.6] [--dry]
'use strict';
const fs = require('fs'), path = require('path');
const a = process.argv.slice(2).filter((x) => x !== '--dry'), dry = process.argv.includes('--dry');
const key = a[0], b0 = +a[1], b1 = +a[2], maxH = a[3] != null ? +a[3] : 1.6;
const f = path.join(__dirname, '..', 'scenery', key + '.js'), lines = fs.readFileSync(f, 'utf8').split('\n');
const li = lines.findIndex((l) => l.startsWith('(function (r) { const d = ')), pre = '(function (r) { const d = ';
const json = lines[li].slice(pre.length, lines[li].lastIndexOf(';')), d = JSON.parse(json), F = d.far;
const fa = json.indexOf('"sea":["'), fb = json.indexOf(']', fa) + 1;
if (fa < 0 || json.slice(fa + 6, fb) !== JSON.stringify(F.sea)) throw new Error('format: ' + key);
const inArc = (b) => (b0 <= b1 ? b >= b0 && b <= b1 : b >= b0 || b <= b1);
let n = 0;
F.sea = F.sea.map((row, j) => row.split('').map((c, k) => { if (c === '0' && inArc(k * 5) && F.h[j][k] <= maxH) { n++; return '1'; } return c; }).join(''));
console.log(key + ': ' + n + ' ring points marked sea (bearings ' + b0 + '-' + b1 + ', h <= ' + maxH + ' m)');
if (!dry) { lines[li] = pre + json.slice(0, fa + 6) + JSON.stringify(F.sea) + json.slice(fb) + ';'; fs.writeFileSync(f, lines.join('\n')); }
