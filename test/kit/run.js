// Robot test kit: run every tester in parallel and rank what they found.
// node test/kit/run.js [--site DIR] [--out DIR] [--only course,physics,...] [--jobs N] [--quick] [--shards N]
//  - Each tester runs as its own process (the optimization round can instead give each one to its own subagent, with the same
//    command line: see README.md). The browser testers share the CPU, so --jobs defaults to 3 on a 4-core machine.
//  - --shards N splits the slow browser testers (speed, visual) by course into N processes, then merges speed's shards.
//  - --collect: run nothing, just rank the reports already in <out>/<tester>/.
//  - Writes <out>/SUMMARY.md and <out>/summary.json: every finding from every tester, highest severity first.
'use strict';
const cp = require('child_process'), path = require('path'), fs = require('fs'), os = require('os');
const K = require('./lib.js');
const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : d; };
const SITE = path.resolve(opt('--site', K.REPO)), OUT = path.resolve(opt('--out', path.join(K.REPO, 'test/kit/out/run'))), QUICK = a.includes('--quick');
const JOBS = +opt('--jobs', Math.max(1, Math.min(3, os.cpus().length - 1))), SHARDS = +opt('--shards', 1);
// fastest first, so the engine testers finish while the browser ones run
const ALL = ['course', 'physics', 'saves', 'feel', 'speed', 'visual'];
const only = opt('--only', null), names = only ? only.split(',') : ALL;
fs.mkdirSync(OUT, { recursive: true });

const jobs = [];
for (const n of names) {
  const base = ['test/kit/' + n + '.js', '--site', SITE].concat(QUICK ? ['--quick'] : []);
  if (SHARDS > 1 && (n === 'speed' || n === 'visual')) for (let i = 0; i < SHARDS; i++) jobs.push({ n, out: path.join(OUT, n + '.' + i), argv: base.concat(['--shard', i + '/' + SHARDS, '--out', path.join(OUT, n + '.' + i)]) });
  else jobs.push({ n, out: path.join(OUT, n), argv: base.concat(['--out', path.join(OUT, n)]) });
}

const t0 = Date.now();
function runOne(j) {
  return new Promise((ok) => {
    fs.mkdirSync(j.out, { recursive: true });
    const log = fs.openSync(path.join(j.out, 'run.log'), 'w'), t = Date.now();
    const p = cp.spawn(process.execPath, j.argv, { cwd: K.REPO, stdio: ['ignore', log, log] });
    p.on('exit', (code) => { j.code = code; j.s = Math.round((Date.now() - t) / 1000); console.log('done', path.basename(j.out), 'exit', code, j.s + ' s'); ok(); });
  });
}
(async () => {
  const q = a.includes('--collect') ? [] : jobs.slice(); await Promise.all(Array.from({ length: JOBS }, async () => { while (q.length) await runOne(q.shift()); }));
  // speed shards merge into one report (speed.js --merge)
  const speedParts = jobs.filter((j) => j.n === 'speed' && /\.\d+$/.test(j.out));
  if (speedParts.length && !a.includes('--collect')) cp.spawnSync(process.execPath, ['test/kit/speed.js', '--merge', speedParts.map((j) => j.out).join(','), '--out', path.join(OUT, 'speed')], { cwd: K.REPO, stdio: 'inherit' });
  const reps = [];
  for (const j of jobs) {
    if (j.n === 'speed' && /\.\d+$/.test(j.out)) continue;
    const f = path.join(j.out, 'report.json');
    if (fs.existsSync(f)) reps.push(Object.assign(JSON.parse(fs.readFileSync(f, 'utf8')), { dir: j.out, exit: j.code, s: j.s }));
    else reps.push({ tester: path.basename(j.out), dir: j.out, exit: j.code, s: j.s, findings: [], errors: ['no report.json; see ' + path.join(j.out, 'run.log')], counts: {} });
  }
  if (speedParts.length && fs.existsSync(path.join(OUT, 'speed/report.json'))) reps.push(Object.assign(JSON.parse(fs.readFileSync(path.join(OUT, 'speed/report.json'), 'utf8')), { dir: path.join(OUT, 'speed') }));
  const all = [];
  for (const r of reps) for (const f of r.findings || []) all.push(Object.assign({ tester: r.tester }, f, f.img ? { img: path.relative(OUT, path.isAbsolute(f.img) ? f.img : path.join(r.dir, f.img)) } : {}));
  all.sort((x, y) => K.SEV[y.sev] - K.SEV[x.sev] || (y.score || 0) - (x.score || 0));
  const b = (a.includes('--collect') && reps[0] && reps[0].build) || K.buildInfo(SITE), L = ['# Test kit summary', '', 'Build ' + b.hash + ' (' + b.label + '), ' + Math.round((Date.now() - t0) / 60000) + ' min, ' + JOBS + ' at a time' + (QUICK ? ', quick' : ''), '',
    '| Tester | High | Med | Low | Info | Errors | Time |', '|---|---|---|---|---|---|---|'];
  for (const r of reps) { const c = r.counts || {}; L.push('| ' + r.tester + ' | ' + (c.high || 0) + ' | ' + (c.med || 0) + ' | ' + (c.low || 0) + ' | ' + (c.info || 0) + ' | ' + ((r.errors || []).length + (r.exit ? ' (exit ' + r.exit + ')' : '')) + ' | ' + (r.s != null ? r.s + ' s' : '') + ' |'); }
  L.push('', '## Findings, highest first', '');
  for (const f of all.filter((f) => f.sev !== 'info')) L.push('- **' + f.sev + '** ' + f.tester + ' `' + f.id + '`' + (f.where ? ' (' + f.where + ')' : '') + ': ' + f.what + (f.img ? ' [picture](' + f.img + ')' : ''));
  L.push('', '## Measurements (info)', '', ...all.filter((f) => f.sev === 'info').map((f) => '- ' + f.tester + ' `' + f.id + '`' + (f.where ? ' (' + f.where + ')' : '') + ': ' + f.what));
  fs.writeFileSync(path.join(OUT, 'SUMMARY.md'), L.join('\n') + '\n');
  fs.writeFileSync(path.join(OUT, 'summary.json'), JSON.stringify({ build: b, testers: reps.map((r) => ({ tester: r.tester, counts: r.counts, errors: r.errors, exit: r.exit, s: r.s, dir: r.dir })), findings: all }, null, 1));
  console.log('summary', path.join(OUT, 'SUMMARY.md'), 'high', all.filter((f) => f.sev === 'high').length, 'med', all.filter((f) => f.sev === 'med').length);
})();
