// Course looks regression check (Dec 30; Taylor: "On Augusta, the pink space trees are back too" / "I think our original one
// looked even better"). Each course's scenery (every field of scenery/<key>.js, each tree rule, each hole's edits, each ground edit)
// and the code that draws the courses (every function in game/03-09 parts) is fingerprinted. The fingerprints of the version Taylor
// last approved are kept in test/qa/looks-approved.json, with the older ones each replaced. A piece that now matches an older
// fingerprint went back to a look that was replaced: a revert (sev high). A piece that differs from the approved one is listed
// (info): a round changed it on purpose, and the lead accepts it once Taylor has seen it.
//   node test/qa/looks.js [--out DIR]                       check this build
//   node test/qa/looks.js --accept "label"                  this build becomes the approved looks (old ones go to history)
//   node test/qa/looks.js --seed REV1,REV2,... --approve REV  build the file from git: history from the REVs, approved = REV
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto'), cp = require('child_process');
const K = require('../kit/lib.js');
const o = K.args('looks'), rep = new K.Report('looks', o);
const xi = (k) => { const i = o.extra.indexOf(k); return i >= 0 ? o.extra[i + 1] : null; };
const FILE = path.join(__dirname, 'looks-approved.json'), REPO = K.REPO;
const H = (v) => crypto.createHash('sha1').update(typeof v === 'string' ? v : JSON.stringify(v)).digest('hex').slice(0, 12);
const PARTS = /^0[3-9][a-z]?-.*\.js$/;

// a snapshot from a reader (file path -> text or null)
function snapshot(read, list) {
  const items = {};
  for (const f of list('scenery').filter((f) => f.endsWith('.js'))) {
    const src = read('scenery/' + f); if (!src) continue; const a = src.indexOf('const d = '), b = src.indexOf(';\n  if (typeof module'); if (a < 0 || b < 0) continue;
    let d; try { d = JSON.parse(src.slice(a + 10, b)); } catch (e) { continue; }
    const key = d.key || f.replace('.js', '');
    for (const k of Object.keys(d)) {
      if (k === 'trees' && Array.isArray(d.trees)) d.trees.forEach((r, i) => { items[key + ':trees:' + i + '-' + (r.kit || '')] = H(r); });
      else if (k === 'holeEdits') for (const h in d.holeEdits) items[key + ':holeEdits:' + h] = H(d.holeEdits[h]);
      else if (k === 'terrain' && Array.isArray(d.terrain)) items[key + ':terrain'] = H(d.terrain);
      else items[key + ':' + k] = H(d[k]);
    }
  }
  for (const f of list('game').filter((f) => PARTS.test(f))) {
    const src = read('game/' + f); if (!src) continue;
    const re = /\n  function (\w+)\s*\(/g; let m; const starts = [];
    while ((m = re.exec(src))) starts.push([m[1], m.index]);
    starts.forEach(([name, at], i) => { const end = i + 1 < starts.length ? starts[i + 1][1] : src.length; const body = src.slice(at, end).split('\n').filter((l) => !/^\s*\/\//.test(l)).join('\n').replace(/\s+/g, ' '); items['code:' + name] = H(body); });
  }
  return items;
}
const disk = () => snapshot((p) => (fs.existsSync(path.join(REPO, p)) ? fs.readFileSync(path.join(REPO, p), 'utf8') : null), (d) => (fs.existsSync(path.join(REPO, d)) ? fs.readdirSync(path.join(REPO, d)) : []));
const atRev = (rev) => snapshot((p) => { try { return cp.execSync('git show ' + rev + ':' + p, { cwd: REPO, maxBuffer: 1 << 28 }).toString(); } catch (e) { return null; } },
  (d) => { try { return cp.execSync('git ls-tree --name-only ' + rev + ' ' + d + '/', { cwd: REPO }).toString().trim().split('\n').map((x) => path.basename(x)); } catch (e) { return []; } });

function save(J) { fs.writeFileSync(FILE, JSON.stringify(J, null, 1) + '\n'); }
function accept(J, items, label) {
  for (const [id, h] of Object.entries(J.approved.items || {})) if (items[id] !== h) { const L = J.history[id] = J.history[id] || []; if (!L.includes(h)) L.push(h); }
  J.approved = { label, at: new Date().toISOString(), items };
  for (const id in J.history) J.history[id] = J.history[id].filter((h) => h !== items[id]);
}

if (xi('--seed')) {
  const J = { note: 'Approved course looks (test/qa/looks.js). approved: the fingerprints of the looks Taylor last approved; history: older fingerprints each one replaced (a build matching one of them has gone back to an old look).', approved: { items: {} }, history: {} };
  for (const rev of xi('--seed').split(',')) { accept(J, atRev(rev), rev); console.log('seeded ' + rev); }
  if (xi('--approve')) accept(J, atRev(xi('--approve')), xi('--label') || xi('--approve'));
  save(J); console.log('approved: ' + J.approved.label + ', ' + Object.keys(J.approved.items).length + ' pieces');
} else if (xi('--accept')) {
  const J = JSON.parse(fs.readFileSync(FILE, 'utf8')); accept(J, disk(), xi('--accept')); save(J); console.log('accepted: ' + xi('--accept'));
} else {
  const J = JSON.parse(fs.readFileSync(FILE, 'utf8')), now = disk(), A = J.approved.items;
  let rev = 0, chg = 0;
  for (const [id, h] of Object.entries(now)) {
    if (A[id] === h) continue;
    const old = (J.history[id] || []).includes(h);
    const [course, kind, ...rest] = id.split(':'), what = course === 'code' ? 'the drawing code "' + kind + '"' : course + "'s " + kind + (rest.length ? ' ' + rest.join(':') : '');
    if (old) { rev++; rep.find('high', 'looks-reverted', what + ' went back to a look that was replaced before (' + J.approved.label + ' is the approved one)', { where: course, id }); }
    else { chg++; rep.find('info', 'looks-changed', what + (A[id] ? ' changed since ' : ' is new since ') + J.approved.label, { where: course, id }); }
  }
  for (const id of Object.keys(A)) if (!(id in now)) rep.find('info', 'looks-gone', id + ' is gone since ' + J.approved.label, { id });
  rep.metric('approved', J.approved.label); rep.metric('reverted', rev); rep.metric('changed', chg);
  const r = rep.write(); process.exitCode = r.counts.high ? 1 : 0;
}
