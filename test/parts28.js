// Round 28: the game's code lives in game/ (one file per topic, game/README.md). This checks the parts still make one valid
// script and that the built game.js is up to date with them. Run after `python3 build.py`: node test/parts28.js
// Optional: `--same-as FILE` also checks the joined parts are byte-for-byte FILE (round 28 used it against the pre-split game.js).
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..'), DIR = path.join(ROOT, 'game');
const parts = fs.readdirSync(DIR).filter((f) => f.endsWith('.js')).sort();
let bad = 0; const fail = (m) => { bad++; console.log('FAIL ' + m); };
for (const f of parts) if (!/^\d\d[a-z]?-[a-z0-9-]+\.js$/.test(f)) fail('part name ' + f + ' (want NN-topic.js)');
const joined = parts.map((f) => fs.readFileSync(path.join(DIR, f), 'utf8')).join('');
if (!joined.startsWith('(function () {')) fail('the first part must open the script');
if (!/\}\)\(\);\s*$/.test(joined)) fail('the last part must close the script');
try { new vm.Script(joined, { filename: 'game.js (joined parts)' }); } catch (e) { fail('the joined parts do not parse: ' + e.message); }
const built = path.join(ROOT, 'game.js');
if (!fs.existsSync(built)) fail('no game.js: run python3 build.py');
else if (fs.readFileSync(built, 'utf8') !== joined) fail('game.js is out of date with game/ (run python3 build.py)');
const i = process.argv.indexOf('--same-as');
if (i > 0) { const ref = fs.readFileSync(process.argv[i + 1], 'utf8'); if (ref !== joined) fail('joined parts differ from ' + process.argv[i + 1]); else console.log('same as ' + process.argv[i + 1] + ': yes, byte for byte'); }
console.log(parts.length + ' parts, ' + joined.split('\n').length + ' lines, ' + joined.length + ' chars' + (bad ? '' : ': OK'));
process.exit(bad ? 1 : 0);
