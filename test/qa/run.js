// Round 32: the AI playtest team, one command. See test/qa/README.md.
//   node test/qa/run.js --round   [--site DIR] [--out DIR] [--label NAME]   cheap measured checks for every round (~10 min)
//   node test/qa/run.js --release [--site DIR] [--out DIR] [--label NAME]   the full pass before a release (~1.5-2.5 h)
//   node test/qa/run.js --gate    [--site DIR] [--label NAME]   the Beta gate: release pass + every hole, 3 phone sizes, full bots
//   node test/qa/run.js --report RUN_DIR [--digest FILE] [--label NAME]      merge testers + reviewers into the report
// --quick shortens everything (a smoke test of the kit itself). Testers run 3 browsers at a time (4 cores).
// The reviewer step is not in this script: the session running it starts one reviewer subagent per packet with
// test/qa/REVIEWER.md (README, "The review step"), then runs --report.
'use strict';
const path = require('path'), fs = require('fs'), cp = require('child_process');
const REPO = path.resolve(__dirname, '../..');
const a = process.argv.slice(2), xi = (k, d) => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : d; }, has = (k) => a.includes(k);
const SITE = path.resolve(xi('--site', REPO)), QUICK = has('--quick');
const LABEL = xi('--label', 'build');
const OUT = path.resolve(xi('--out', path.join(REPO, 'test/qa/out', new Date().toISOString().slice(0, 10) + '-' + LABEL)));
const REPORTS = '/mnt/project-files/gstick-golf/qa/reports';

function sh(cmd, args, opt) { return new Promise((ok) => { const t0 = Date.now(); const p = cp.spawn(cmd, args, Object.assign({ cwd: REPO, stdio: ['ignore', 'pipe', 'pipe'] }, opt || {})); let log = ''; p.stdout.on('data', (d) => { log += d; }); p.stderr.on('data', (d) => { log += d; }); p.on('close', (code) => { const s = ((Date.now() - t0) / 1000).toFixed(0); console.log((code ? 'FAIL ' : 'done ') + path.basename(args[0]) + ' ' + (args.find((x) => /^--(shard|stops|courses)$/.test(x)) ? args[args.indexOf(args.find((x) => /^--(shard|stops|courses)$/.test(x))) + 1] : '') + ' (' + s + ' s)'); fs.mkdirSync(OUT, { recursive: true }); fs.appendFileSync(path.join(OUT, 'run.log'), '\n### ' + args.join(' ') + ' (exit ' + code + ', ' + s + ' s)\n' + log.slice(-4000)); ok(code); }); }); }
async function pool(jobs, n) { const q = jobs.slice(); const w = []; for (let i = 0; i < n; i++) w.push((async () => { while (q.length) await q.shift()(); })()); await Promise.all(w); }
const T = (name, file, extra) => () => sh('node', [path.join(__dirname, file), '--site', SITE, '--out', path.join(OUT, name)].concat(extra || []).concat(QUICK ? ['--quick'] : []));
const K = (name, extra) => () => sh('node', [path.join(REPO, 'test/kit', name + '.js'), '--site', SITE, '--out', path.join(OUT, 'kit-' + name)].concat(extra || []));

function build() {
  if (SITE !== REPO) return;
  const r = cp.spawnSync('python3', ['build.py'], { cwd: REPO, encoding: 'utf8' });
  if (r.status) { console.error(r.stdout + r.stderr); process.exit(1); }
  console.log('built: ' + r.stdout.trim().split('\n').pop());
}

(async () => {
  if (has('--report')) {
    const run = path.resolve(xi('--report')), dest = path.join(REPORTS, path.basename(run));
    const args = [path.join(__dirname, 'report.js'), run, dest, '--label', xi('--label', path.basename(run))];
    if (xi('--digest')) args.push('--digest', xi('--digest')); if (xi('--usage')) args.push('--usage', xi('--usage'));
    process.exit(await sh('node', args));
  }
  const GATE = has('--gate'); if (GATE && !has('--release')) a.push('--release');   // the Beta gate: the release pass, harder
  if (!has('--round') && !has('--release')) { console.log('say --round or --release (or --report RUN_DIR); see test/qa/README.md'); process.exit(2); }
  build(); fs.mkdirSync(OUT, { recursive: true });
  const t0 = Date.now();
  // cheap, every round: ball flight, the simulated tour, every hole's numbers and pictures against the last release
  // Dec 30: what a golfer sees and hears: bumps, things in play and holes on top of each other on every course (courselook),
  // looks that went back to a replaced version (looks), loops that hum or whir (hum). Blocking where course-rules.json says
  const cheap = [T('flight', 'flight.js'), T('simtour', 'simtour.js'), T('cliffs', 'cliffs.js'), K('course', ['--quick']), K('physics', ['--quick', '--no-browser']),
    T('courselook', 'courselook.js'), T('looks', 'looks.js'), T('hum', 'hum.js')];
  const holes = [0, 1, 2].map((i) => T('holes-' + i, 'holes.js', ['--shard', i + '/3'].concat(has('--accept-baseline') ? ['--accept'] : [])));
  if (has('--round')) { await pool(cheap, 3); await pool(holes, 3); }
  else {
    // the full pass: everything above, the players, the screens, the old saves and the bot squad
    const tourStops = QUICK ? [['0,4'], ['8,15']] : [['0,1,2,3,4,5'], ['6,7,8,9,10'], ['11,12,13,14,15']];
    const heavy = [
      ...[0, 1, 2].map((i) => T('play-' + i, 'play.js', ['--shard', i + '/3'].concat(GATE ? ['--all-holes'] : []))),
      ...(GATE ? ['375x667', '430x932'].flatMap((sz) => [0, 1].map((i) => T('play-' + sz + '-' + i, 'play.js', ['--shard', i + '/2', '--size', sz, '--holes', '1,9,18']))) : []),
      ...tourStops.map((s, i) => T('tour-' + i, 'tour.js', ['--stops', s[0]])),
      T('screens', 'screens.js'), T('menu', 'menu.js'),
      ...holes,
      K('saves'),
    ];
    await pool(cheap, 3);
    await pool(heavy, 3);
    await sh('node', [path.join(REPO, 'test/kit/bots.js'), '--site', SITE, '--out', path.join(OUT, 'kit-bots')].concat(GATE ? [] : ['--quick']));
  }
  await sh('node', [path.join(__dirname, 'packets.js'), OUT]);
  const mins = ((Date.now() - t0) / 60000).toFixed(0);
  fs.writeFileSync(path.join(OUT, 'RUN.md'), '# Playtest run ' + path.basename(OUT) + '\n\n' + (has('--round') ? 'Round checks' : 'Full release pass') + ', ' + mins + ' min. Site: ' + SITE + '\n\nNext: the review step (one reviewer per folder in packets/, brief test/qa/REVIEWER.md), then `node test/qa/run.js --report ' + OUT + '`.\n');
  console.log('\nall testers done in ' + mins + ' min -> ' + OUT + '\nnext: reviewers on ' + path.join(OUT, 'packets') + ' (test/qa/REVIEWER.md), then: node test/qa/run.js --report ' + OUT);
})();
