// Round 32: review packets. Turns a run's captures into contact sheets an AI reviewer can look at, grouped so one reviewer
// takes one packet: courses (a few courses each), people (every cutscene), screens (every menu at every size), course
// integrity (before / after pairs, the Mark it checks, every hole's tee view and map). Each packet folder holds its sheets
// and PACKET.md: what the pictures are, the measured findings already found there (so reviewers confirm, don't repeat),
// and where to write review.json. The reviewer's brief is test/qa/REVIEWER.md.
//   node test/qa/packets.js RUN_DIR
'use strict';
const path = require('path'), fs = require('fs'), cp = require('child_process');
const RUN = path.resolve(process.argv[2]);
const ax = (k) => { const i = process.argv.indexOf(k); return i >= 0 ? process.argv[i + 1] : null; };
// --dest NAME: a second set of packets (e.g. packets-early, reviewed while the rest of the run finishes); --only t1,t2: these testers
const PK = path.join(RUN, ax('--dest') || 'packets'); fs.mkdirSync(PK, { recursive: true });
const ONLY = ax('--only') ? ax('--only').split(',') : null, SKIP = ax('--skip') ? ax('--skip').split(',') : [];
const reps = {}; for (const d of fs.readdirSync(RUN)) { if (ONLY && !ONLY.includes(d)) continue; const f = path.join(RUN, d, 'report.json'); if (fs.existsSync(f)) reps[d] = JSON.parse(fs.readFileSync(f, 'utf8')); }
const caps = Object.entries(reps).filter(([d]) => !SKIP.includes(d)).flatMap(([, r]) => r.captures || []);   // --skip: these testers' pictures were reviewed already (their findings still count)
const finds = Object.entries(reps).flatMap(([t, r]) => r.findings.map((f) => Object.assign({ tester: t }, f)));
function sheet(title, tiles, out, cols, w) {
  if (!tiles.length) return null;
  const spec = path.join(PK, '.spec.json'); fs.writeFileSync(spec, JSON.stringify({ title, tiles, cols: cols || 4, w: w || 300 }));
  cp.execFileSync('python3', ['-I', path.join(__dirname, 'sheets.py'), 'sheet', spec, out]); return out;
}
const list = [];
function packet(name, area, intro, sheets, measured) {
  const dir = path.join(PK, name); fs.mkdirSync(dir, { recursive: true });
  const made = [];
  for (const s of sheets) { const f = sheet(s.title, s.tiles, path.join(dir, s.file), s.cols, s.w); if (f) made.push({ file: path.basename(f), title: s.title, tiles: s.tiles.map((t) => ({ label: t.label, src: t.file })) }); }
  if (!made.length) return;
  const L = ['# Review packet: ' + name, '', intro, '', '## Sheets (Read each picture)', ''];
  for (const m of made) { L.push('- `' + m.file + '`: ' + m.title); m.tiles.forEach((t, i) => L.push('  ' + (i + 1) + '. ' + t.label + ' (`' + path.relative(RUN, t.src) + '`)')); }
  L.push('', '## Already measured here (confirm or add to these; do not repeat them as new)', '');
  for (const f of measured.slice(0, 60)) L.push('- [' + (f.qsev || f.sev) + ', ' + (f.pillar || '') + '] ' + (f.where ? f.where + ': ' : '') + f.what);
  if (!measured.length) L.push('- nothing');
  L.push('', 'Write your findings to `' + path.join(dir, 'review.json') + '` as test/qa/REVIEWER.md says.');
  fs.writeFileSync(path.join(dir, 'PACKET.md'), L.join('\n') + '\n');
  list.push({ name, area, dir, sheets: made.length });
}
const pre = (s) => (f) => (f.where || '').startsWith(s);
// 1. courses: one sheet per course (stills), one per course for the moving moments (intro, flight, putt)
const byCourse = {};
for (const c of caps.filter((c) => c.area === 'courses')) { const k = / hole /.test(c.where || '') ? c.where.replace(/ hole .*$/, '') : 'Tour first tees'; (byCourse[k] = byCourse[k] || []).push(c); }
const courseNames = Object.keys(byCourse);
for (let i = 0; i < courseNames.length; i += 5) {
  const group = courseNames.slice(i, i + 5), sheets = [];
  for (const cn of group) {
    const cs = byCourse[cn];
    sheets.push({ title: cn + ': the player\u2019s view, hole by hole', file: 'course-' + slug(cn) + '.png', tiles: cs.filter((c) => c.kind === 'still').map((c) => ({ file: c.file, label: c.where.replace(cn, '').replace(/^,? ?/, '') + ' ' + c.moment })), cols: 5, w: 260 });
    const mv = cs.filter((c) => c.kind === 'strip');
    sheets.push({ title: cn + ': moving moments (intro, ball in flight, putts), frame by frame', file: 'course-' + slug(cn) + '-motion.png', tiles: mv.flatMap((c) => c.files.slice(0, 8).map((f, k) => ({ file: f, label: c.where.replace(cn, '').replace(/^,? ?/, '') + ' ' + c.moment.split(' ')[0] + ' ' + (k + 1) }))), cols: 8, w: 170 });
  }
  packet('courses-' + (i / 5 + 1), 'courses', 'Courses: ' + group.join(', ') + '. Judge every picture through the three reviewers\u2019 eyes for Pillars 1 (looks like it shipped), 2 (feels like real golf) and 3 (alive and fluid). Use what you know of the real course (its holes, its look, its famous features); say when you are not sure.', sheets, finds.filter((f) => group.some((g) => pre(g)(f))));
}
// 2. people: every cutscene strip
{
  const sc = caps.filter((c) => c.area === 'people'), sheets = [];
  for (let i = 0; i < sc.length; i += 1) sheets.push({ title: sc[i].where + (sc[i].who ? ' (' + sc[i].who + ')' : '') + ': every 0.5 s', file: 'scene-' + String(i + 1).padStart(2, '0') + '-' + slug(sc[i].where) + '.png', tiles: sc[i].files.map((f, k) => ({ file: f, label: (k * 0.5).toFixed(1) + ' s' })), cols: 6, w: 200 });
  for (let i = 0; i < sheets.length; i += 12) packet('people-' + (i / 12 + 1), 'people', 'Pros, caddies, you and the crowd in the cutscenes. Judge Pillar 3 hard (natural, fluid, believable motion; nothing stiff, robotic, snapping or frozen; real golf body language), Pillar 1 (models, clothes, faces, scale, placement) and Pillar 2 (do these look and act like the real pros at a real event?).', sheets.slice(i, i + 12), finds.filter((f) => f.pillar === 'fluid' && /scene/.test(f.where || '')));
}
// 3. screens: menus and screens, by phone size; tour screens
{
  const ui = caps.filter((c) => c.area === 'ui').flatMap((c) => c.files ? c.files.map((f, k) => Object.assign({}, c, { file: f, where: c.where + ' ' + (k + 1) })) : [c]), bySize = {};
  for (const c of ui) (bySize[c.size || 'tour'] = bySize[c.size || 'tour'] || []).push(c);
  for (const [sz, cs] of Object.entries(bySize)) for (let i = 0; i < cs.length; i += 60) packet('screens-' + sz + (i ? '-' + (i / 60 + 1) : ''), 'ui', 'Menus, shop, bag, range, tour and results screens' + (sz !== 'tour' ? ' on a ' + sz + ' phone' : ' during a career') + '. Judge Pillar 4 (clear for golfers: quick to read, real choices kept, nothing crowded, cut off or overlapping), Pillar 1 (polished, one consistent clubhouse style, nothing placeholder) and Pillar 5 (progress you earn: does the shop and tour make you want to play and buy?). Flag oversimplification too.', [0, 20, 40].map((j) => ({ title: 'Screens ' + sz + ' (' + (j / 20 + 1) + ')', file: 'screens-' + (j / 20 + 1) + '.png', tiles: cs.slice(i + j, i + j + 20).map((c) => ({ file: c.file, label: c.where.replace(' @ ' + sz, '') })), cols: 5, w: 260 })), finds.filter((f) => f.pillar === 'clear' && (f.where || '').includes(sz)));
}
// 4. course integrity: changed holes (before / after) and every hole's tee view and map, a course a sheet
{
  const pairs = caps.filter((c) => c.area === 'integrity'), holes = caps.filter((c) => c.area === 'holes'), byC = {};
  for (const h of holes) { const k = h.where.replace(/ hole .*$/, ''); (byC[k] = byC[k] || []).push(h); }
  const names = Object.keys(byC);
  for (let i = 0; i < names.length; i += 7) {
    const sheets = names.slice(i, i + 7).map((cn) => ({ title: cn + ': every hole, tee view and map', file: 'holes-' + slug(cn) + '.png', tiles: byC[cn].flatMap((h) => h.files.map((f, k) => ({ file: f, label: h.where.replace(cn + ' ', '') + (k ? ' map' : ' tee') }))), cols: 8, w: 170 }));
    if (!i && pairs.length) sheets.unshift({ title: 'Holes that changed since the last release: before (left) and after (right)', file: 'changed.png', tiles: pairs.map((p) => ({ file: p.file, label: p.where + ' ' + p.moment.split(':')[0] })), cols: 2, w: 600 });
    packet('integrity-' + (i / 7 + 1), 'integrity', 'Course integrity (TASTE.md): as the golfer, check each hole against the real course: routing, shape and dogleg direction, which way it plays up or down, hazards, green position, tree lines, and Taylor\u2019s Mark it notes (marks/ in the project folder; his notes outrank the data). For changed holes, say whether the change is closer to the real hole, a bug fix, or lost realism (a blocker). You may propose fixes beyond his notes, with your evidence.', sheets, finds.filter((f) => f.integrity && names.slice(i, i + 7).some((n) => pre(n)(f))));
  }
}
// 5. Beta 1 acceptance: every ask Taylor made for the beta (qa/beta1.json), judged pass / fail / not built with proof
{
  const B1 = process.env.QA_BETA1 || '/mnt/project-files/gstick-golf/qa/beta1.json';
  if (fs.existsSync(B1) && !process.argv.includes('--no-beta1')) {
    const items = JSON.parse(fs.readFileSync(B1, 'utf8')).items, dir = path.join(PK, 'beta1'); fs.mkdirSync(dir, { recursive: true });
    const L = ['# Review packet: beta1 (the Beta 1 acceptance list)', '', 'Judge each of Taylor\u2019s asks below on this build: **pass** (built and done well, a picture proves it), **fail** (built but not done well, or broken), **not built** (no sign of it), or **taylor** (only he can judge; say what you saw). Use the pictures in the other packets (listed below) and the source pictures they name, and the measured findings. Be strict: "done well" means the TASTE.md bar, not just present.', '', '## The asks', ''];
    for (const it of items) L.push('- **' + it.id + '** (' + it.from + ', round ' + it.round + ', ' + it.check + '): ' + it.ask + (it.tester ? ' *Measured by: ' + it.tester + '.*' : '') + (it.captures ? ' *Look at: ' + it.captures + '.*' : ''));
    L.push('', '## Pictures in this run (other packets)', '');
    for (const p of list) L.push('- `' + path.relative(RUN, p.dir) + '/` (' + p.area + ', ' + p.sheets + ' sheets)');
    L.push('', '## Measured findings in this run', '');
    for (const f of finds.filter((x) => x.sev !== 'info').slice(0, 120)) L.push('- [' + f.tester + ' ' + f.id + '] ' + (f.where ? f.where + ': ' : '') + f.what);
    L.push('', 'Write `' + path.join(dir, 'acceptance.json') + '`: `{ "items": [ { "id": "B01", "status": "pass | fail | not built | taylor", "proof": "path to the picture (run-relative)", "note": "one plain sentence" } ] }`, every id once. Then reply with one line of counts.');
    fs.writeFileSync(path.join(dir, 'PACKET.md'), L.join('\n') + '\n');
    list.push({ name: 'beta1', area: 'acceptance', dir, sheets: 0 });
  }
}
function slug(s) { return String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50); }
fs.writeFileSync(path.join(PK, 'index.json'), JSON.stringify(list, null, 1));
console.log(list.length + ' packets in ' + PK + ': ' + list.map((p) => p.name).join(', '));
