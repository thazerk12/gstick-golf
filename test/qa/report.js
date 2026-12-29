// Round 32: the team's report. Merges every tester's report.json and every reviewer's review.json in a run into one ranked
// report for the studio and Taylor, with pictures:
//   - DIGEST.md (five plain lines on top, written by the lead after reading; report.js leaves the slot) + counts
//   - Course integrity first, as its own section
//   - then findings grouped (same problem in many places = one item with a count), ranked: blockers, fixes, polish; tagged
//     "We fix it" (the studio routes it to a round) or "Needs Taylor" (creative / taste / trade-off)
//   - the reviewers' scores and one-star reviews, and what the testers can't judge
//   - findings.json for the lead to route to rounds
//   node test/qa/report.js RUN_DIR OUT_DIR [--digest FILE] [--label NAME] [--usage "text"]
'use strict';
const path = require('path'), fs = require('fs');
const RUN = path.resolve(process.argv[2]), OUT = path.resolve(process.argv[3]);
const xi = (k) => { const i = process.argv.indexOf(k); return i >= 0 ? process.argv[i + 1] : null; };
const PIL = { ship: 'Looks like it shipped', golf: 'Feels like real golf', fluid: 'Alive and fluid', clear: 'Clear for golfers', earn: 'Progress you earn', solid: 'Rock solid', time: 'Respects your time' };
const RANK = { blocker: 3, fix: 2, polish: 1, note: 0 }, FROM_KIT = { high: 'blocker', med: 'fix', low: 'polish', info: 'note' };
const KIT_PILLAR = { bots: 'solid', physics: 'golf', saves: 'solid', course: 'golf', layout: 'clear', look: 'ship', visual: 'ship', speed: 'fluid', feel: 'fluid', scenery: 'ship' };
fs.mkdirSync(path.join(OUT, 'img'), { recursive: true });
const all = [];
let build = null;
for (const d of fs.readdirSync(RUN)) {
  const f = path.join(RUN, d, 'report.json'); if (!fs.existsSync(f)) continue;
  const r = JSON.parse(fs.readFileSync(f, 'utf8')); build = build || r.build;
  for (const x of r.findings) all.push({ src: 'measured', tester: d, pillar: x.pillar || KIT_PILLAR[d.replace(/^kit-/, '')] || 'solid', sev: x.qsev || FROM_KIT[x.sev] || 'polish', id: x.id, where: x.where || '', what: x.what, img: x.img || null, integrity: !!x.integrity, owner: x.owner || (x.id === 'hole-changed' || x.id === 'hole-looks-changed' ? 'taylor' : 'we-fix') });
  for (const e of r.errors || []) all.push({ src: 'measured', tester: d, pillar: 'solid', sev: 'fix', id: 'tester-error', where: d, what: 'the ' + d + ' tester hit an error and could not check everything: ' + String(e).split('\n')[0].slice(0, 160), owner: 'we-fix' });
}
const reviews = [];
const pk = path.join(RUN, 'packets');
const PKS = fs.readdirSync(RUN).filter((d) => /^packets/.test(d)).map((d) => path.join(RUN, d));
for (const pkd of PKS) for (const d of fs.readdirSync(pkd)) {
  if (!fs.statSync(path.join(pkd, d)).isDirectory()) continue;
  const f = path.join(pkd, d, 'review.json'); if (!fs.existsSync(f)) continue;
  let r; try { r = JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { all.push({ src: 'measured', tester: 'report', pillar: 'solid', sev: 'polish', id: 'bad-review', where: d, what: 'the review of ' + d + ' was not valid JSON', owner: 'we-fix' }); continue; }
  reviews.push({ packet: (path.basename(pkd) === 'packets' ? '' : path.basename(pkd) + '/') + d, score: r.score, one: r.one_star_review, praise: r.praise || [] });
  for (const x of r.findings || []) {
    let img = null; const t = (x.tiles || [])[0]; if (t) { const fn = t.split('#')[0]; const p = path.join(pkd, d, fn); if (fs.existsSync(p)) img = p; }
    all.push({ src: 'reviewer', tester: d, persona: x.persona, pillar: PIL[x.pillar] ? x.pillar : 'ship', sev: RANK[x.sev] != null ? x.sev : 'polish', id: 'review', where: x.where || '', what: x.what, evidence: x.evidence, suggest: x.suggest, img, tile: t || null, integrity: !!x.integrity || false, owner: x.owner === 'taylor' ? 'taylor' : 'we-fix', confidence: x.confidence });
  }
}
// checked and known (qa/known.json): intended behaviour or false alarms become notes, with the reason
const KJ = '/mnt/project-files/gstick-golf/qa/known.json', KNOWN = fs.existsSync(KJ) ? JSON.parse(fs.readFileSync(KJ, 'utf8')).known || [] : [];
for (const f of all) { const t = [f.tester, f.id, f.where, f.what].join(' '); const k = KNOWN.find((x) => new RegExp(x.match, 'i').test(t)); if (k && f.src === 'measured') { f.sev = 'note'; f.what = f.what + ' (known: ' + k.why + ')'; } }
// findings an open round is already changing: "Recheck after round N" (qa/rounds.json: { open: [ { round, what, match } ] })
const RJ = '/mnt/project-files/gstick-golf/qa/rounds.json', OPEN = fs.existsSync(RJ) ? JSON.parse(fs.readFileSync(RJ, 'utf8')).open || [] : [];
for (const f of all) { const t = (f.where + ' ' + f.what + ' ' + (f.id || '')).toLowerCase(); const r = OPEN.find((x) => new RegExp(x.match, 'i').test(t)); if (r && f.owner !== 'taylor') { f.owner = 'recheck'; f.round = r.round; } }
// lost realism is a blocker (TASTE.md, course integrity)
for (const f of all) if (f.integrity && f.src === 'reviewer' && /lost realism|away from the real|less like the real/i.test(f.what + ' ' + (f.evidence || ''))) f.sev = 'blocker';
// group measured findings that are the same problem in many places
const groups = new Map();
for (const f of all) {
  const k = f.src === 'measured' && !f.integrity ? [f.tester, f.id, f.pillar, f.sev, f.what.replace(/[0-9.]+/g, '#').replace(/"[^"]*"/g, '"_"')].join('|') : Math.random().toString(36);
  const g = groups.get(k); if (g) { g.n++; if (g.where.length < 12 && f.where && !g.where.includes(f.where)) g.where.push(f.where); if (!g.img && f.img) g.img = f.img; } else groups.set(k, Object.assign({}, f, { n: 1, where: f.where ? [f.where] : [] }));
}
const items = [...groups.values()].filter((g) => g.sev !== 'note');
items.sort((a, b) => (b.integrity - a.integrity) || RANK[b.sev] - RANK[a.sev] || (b.owner === 'taylor') - (a.owner === 'taylor') || b.n - a.n);
let pic = 0; const copy = (p) => { if (!p || !fs.existsSync(p)) return null; const n = String(++pic).padStart(3, '0') + '-' + path.basename(p); fs.copyFileSync(p, path.join(OUT, 'img', n)); return 'img/' + n; };
const line = (g, i) => {
  const im = copy(g.img);
  return (i + 1) + '. **' + g.sev + '** [' + (g.owner === 'taylor' ? 'Needs Taylor' : g.owner === 'recheck' ? 'Recheck after round ' + g.round : 'We fix it') + '] ' + PIL[g.pillar] + (g.persona ? ', ' + g.persona + '\u2019s eyes' : '') + ': ' + g.what +
    (g.where.length ? ' *(' + g.where.slice(0, 6).join('; ') + (g.n > 6 ? '; ' + (g.n - 6) + ' more' : '') + ')*' : '') + (g.n > 1 && g.src === 'measured' ? ' (' + g.n + ' places)' : '') +
    (g.evidence ? '\n   - Evidence: ' + g.evidence : '') + (g.suggest ? '\n   - Good looks like: ' + g.suggest : '') + (im ? '\n   - ![](' + im + ')' : '');
};
const cnt = (f) => ({ blocker: f.filter((x) => x.sev === 'blocker').length, fix: f.filter((x) => x.sev === 'fix').length, polish: f.filter((x) => x.sev === 'polish').length });
const integ = items.filter((g) => g.integrity), rest = items.filter((g) => !g.integrity);
const c = cnt(items), mine = rest.filter((g) => g.owner === 'we-fix'), his = items.filter((g) => g.owner === 'taylor'), later = rest.filter((g) => g.owner === 'recheck');
// the Beta 1 acceptance list
let acc = null; { const f = PKS.map((d) => path.join(d, 'beta1', 'acceptance.json')).filter((x) => fs.existsSync(x)).pop() || path.join(pk, 'beta1', 'acceptance.json'); if (fs.existsSync(f)) try { acc = JSON.parse(fs.readFileSync(f, 'utf8')).items; } catch (e) { acc = null; } }
const B1 = '/mnt/project-files/gstick-golf/qa/beta1.json', asks = fs.existsSync(B1) ? JSON.parse(fs.readFileSync(B1, 'utf8')).items : [];
const digest = xi('--digest') && fs.existsSync(xi('--digest')) ? fs.readFileSync(xi('--digest'), 'utf8').trim() : '_(the lead writes the five-line digest here after reading the report)_';
const L = ['# G$tick Golf playtest report' + (xi('--label') ? ': ' + xi('--label') : ''), '', 'Build ' + (build ? build.hash + ' (' + build.label + ')' : '?') + ', ' + new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC. Judged against qa/TASTE.md (signed off Dec 29).', '',
  '## Digest', '', digest, '',
  ...(acc ? ['## Beta 1 list', '', ['pass', 'fail', 'not built', 'taylor'].map((st) => '**' + acc.filter((a) => a.status === st).length + ' ' + st + '**').join(' · ') + ' (of ' + asks.length + ')', '',
    '| | Ask | Status | Note |', '|---|---|---|---|', ...asks.map((a) => { const r = acc.find((x) => x.id === a.id) || { status: 'not checked', note: '' }; const im = r.proof ? copy(path.resolve(RUN, r.proof)) : null; return '| ' + a.id + ' | ' + a.ask.replace(/\|/g, '/').slice(0, 90) + ' | ' + r.status + ' | ' + (r.note || '').replace(/\|/g, '/') + (im ? ' [picture](' + im + ')' : '') + ' |'; }), ''] : []),
  '**Counts:** ' + c.blocker + ' blockers, ' + c.fix + ' fixes, ' + c.polish + ' polish. ' + mine.length + ' items the studio fixes, ' + later.length + ' wait on open rounds, ' + his.length + ' need Taylor. Reviewer scores (App Store readiness, 0-10): ' + (reviews.length ? reviews.map((r) => r.packet + ' ' + r.score).join(', ') : 'no reviews in this run') + '.' + (xi('--usage') ? ' Usage: ' + xi('--usage') + '.' : ''), '',
  '## Course integrity', '', integ.length ? integ.map(line).join('\n') : 'No course changed away from the real course or his notes in this run.', '',
  '## Needs Taylor', '', his.filter((g) => !g.integrity).length ? his.filter((g) => !g.integrity).map(line).join('\n') : 'Nothing this time.', '',
  '## We fix it (ranked)', ''];
for (const p of Object.keys(PIL)) { const g = mine.filter((x) => x.pillar === p); if (!g.length) continue; L.push('### ' + PIL[p], '', g.map(line).join('\n'), ''); }
if (later.length) L.push('## Recheck after the open rounds land (handed to them as input, not fixed now)', '', later.map(line).join('\n'), '');
L.push('## What the harshest reviewer would write', '');
for (const r of reviews) L.push('- **' + r.packet + '** (' + r.score + '/10): ' + (r.one || '') + (r.praise.length ? ' *Good: ' + r.praise.slice(0, 3).join('; ') + '.*' : ''));
if (!reviews.length) L.push('- no reviewer packets in this run');
L.push('', '## Measurements', '');
for (const g of [...groups.values()].filter((x) => x.sev === 'note')) L.push('- ' + g.what + (g.where.length ? ' (' + g.where.slice(0, 3).join('; ') + ')' : ''));
L.push('', '## What the testers can\u2019t judge (left to Taylor)', '', 'How the swing and putting feel under the thumb on a real iPhone; real frame rate and battery on the phone; how sounds actually sound; whether something is funny or fun; new creative calls; course details where no photo or survey exists.', '');
fs.writeFileSync(path.join(OUT, 'REPORT.md'), L.join('\n'));
fs.writeFileSync(path.join(OUT, 'findings.json'), JSON.stringify({ build, counts: c, reviews, acceptance: acc, items: items.map((g) => Object.assign({}, g, { img: undefined })) }, null, 1));
console.log('report: ' + c.blocker + ' blockers, ' + c.fix + ' fixes, ' + c.polish + ' polish; ' + his.length + ' need Taylor -> ' + path.join(OUT, 'REPORT.md'));
