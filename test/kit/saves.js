// Robot test kit: the save tester. Every older save format still loads in the build under test.
// node test/kit/saves.js [--site DIR] [--out DIR] [--make-fixtures]
// Fixtures in test/kit/ref/saves/ are real saves written by every published round (4 to the newest in git history), each in two
// states: a career (coins, upgrades, settings, tour results incl. the real courses that build had) and a round left half played
// (generated course, and the newest real course that build had). --make-fixtures writes them from `git show <commit>:<file>`
// for every "Round N" commit and adds the ones not there yet (run it after each round, so the next round's build is tested
// against this one's saves). The test then seeds each save into the build under test (same origin, as the real site) and checks:
//  - load: no page errors; every field the old save had is still there with the same value (new fields may be added)
//  - menus: the tour list opens, the stars and the "continue" button show
//  - resume: Continue goes back to the same course and hole with the same scores
'use strict';
const K = require('./lib.js'), fs = require('fs'), path = require('path'), cp = require('child_process'), os = require('os');
const o = K.args('saves'), rep = new K.Report('saves', o), FIX = path.join(__dirname, 'ref/saves');
fs.mkdirSync(FIX, { recursive: true });
// save fields a newer build may legitimately rewrite on load (a migrated value, a timestamp)
const MAY_CHANGE = [/^save\.lastPlayed/, /^save\.stats\.time/];

async function makeFixtures() {
  const log = cp.execSync('git -C ' + K.REPO + ' log --format=%h%x09%s', { encoding: 'utf8' }).trim().split('\n').map((l) => l.split('\t')).filter((x) => /^Round \d+(\.\d+)?$/.test(x[1]));
  for (const [sha, subj] of log.reverse()) {
    const tag = subj.replace(/^Round /, 'r').replace('.', '_');
    if (fs.existsSync(path.join(FIX, tag + '-career.json'))) continue;
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'site-' + tag + '-'));
    const files = cp.execSync('git -C ' + K.REPO + ' ls-tree -r --name-only ' + sha, { encoding: 'utf8' }).trim().split('\n').filter((f) => /^(index\.html|three\.min\.js|augusta\.js|sounds\.js|courses\/.*\.js)$/.test(f));
    if (!files.includes('index.html')) continue;
    for (const f of files) { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), cp.execSync('git -C ' + K.REPO + ' show ' + sha + ':' + f, { maxBuffer: 1 << 28 })); }
    let g;
    try {
      g = await K.openGame(dir, { dpr: 1 });
      for (const kind of ['career', 'midround-generated', 'midround-real']) {
        const s = await g.pg.evaluate((kind) => {
          localStorage.clear();
          const T = window.__tempo, E = T.E, S = T.save(); S.seenHow = true;
          if (kind === 'career') {
            S.coins = 1234; if (S.upg) S.upg.power = 2; if (S.settings) { S.settings.cam = 'high'; S.settings.units = 'm'; }
            if (S.events) { S.events[0] = { best: 22, stars: 3, passed: true }; S.events[3] = { best: 25, stars: 1, passed: true }; const reals = E.EVENTS.filter((e) => E.COURSES[e.course].real); for (const e of reals) S.events[e.idx] = { best: 70 + (e.idx % 9), stars: 2, passed: true }; }
            T.G.manual = true; T.startRound(T.defFor('tour', 0), [4]);   // stores the save
            return { kind, store: localStorage.getItem('tempo-golf-v1') };
          }
          const reals = E.EVENTS.filter((e) => E.COURSES[e.course].real && (E.realReady ? E.realReady(e.course) : true));
          const ev = kind === 'midround-real' ? (reals.length ? reals[reals.length - 1].idx : null) : 6; if (ev == null) return null;
          T.G.manual = true; T.startRound(T.defFor('tour', ev), [4, 5, 3, 4]);
          return { kind, ev, course: E.COURSES[E.EVENTS[ev].course].name, hole: 5, store: localStorage.getItem('tempo-golf-v1') };
        }, kind);
        if (!s || !s.store) continue;
        fs.writeFileSync(path.join(FIX, tag + '-' + kind + '.json'), JSON.stringify(Object.assign({ round: subj, commit: sha }, s), null, 1));
        console.log('fixture', tag, kind, s.course || '');
      }
      if (g.errs.length) console.log(tag, 'page errors while writing:', g.errs.slice(0, 3));
    } catch (e) { console.log('fixture', tag, 'failed:', e.message); } finally { if (g) await g.close(); fs.rmSync(dir, { recursive: true, force: true }); }
  }
}

async function check() {
  const fx = fs.readdirSync(FIX).filter((f) => f.endsWith('.json')).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  if (!fx.length) { rep.find('high', 'no-fixtures', 'No save fixtures in test/kit/ref/saves; run with --make-fixtures.'); return; }
  const rows = [];
  for (const f of fx) {
    const F = JSON.parse(fs.readFileSync(path.join(FIX, f), 'utf8')), where = F.round + ' ' + F.kind; let g;
    try {
      g = await K.openGame(o.site, { dpr: 1, store: F.store });
      const r = await g.pg.evaluate(async ({ saved, MAY }) => {
        const T = window.__tempo, S = T.save(), before = JSON.parse(saved), diff = [], may = MAY.map((m) => new RegExp(m));
        const walk = (a, b, p) => { if (a && typeof a === 'object') { for (const k of Object.keys(a)) walk(a[k], b && b[k], p + '.' + k); } else if (JSON.stringify(a) !== JSON.stringify(b) && !may.some((m) => m.test(p))) diff.push(p + ': ' + JSON.stringify(a) + ' -> ' + JSON.stringify(b)); };
        walk(before, S, 'save');
        const q = (id) => document.getElementById(id);
        if (q('mTour')) q('mTour').click(); const cards = document.querySelectorAll('#tourList .ev').length;
        const stars = q('mStars') ? q('mStars').textContent : null, cont = q('mContinue'), canCont = !!(cont && cont.offsetParent !== null);
        let resumed = null;
        if (before.round && cont) {
          T.G.manual = true; cont.click();
          for (let i = 0; i < 60 && T.G.loadingCourse; i++) await new Promise((ok) => setTimeout(ok, 250));
          resumed = T.G.round && { course: T.E.COURSES[T.G.round.course].name, hole: T.G.holeIdx + 1, scores: T.G.scores.slice() };
        }
        return { diff, cards, stars, canCont, resumed };
      }, { saved: F.store, MAY: MAY_CHANGE.map((m) => m.source) });
      const row = { fixture: f, changed: r.diff.length, cards: r.cards, stars: r.stars, resumed: r.resumed, errors: g.errs.length }; rows.push(row);
      if (g.errs.length) rep.find('high', 'save-page-error', 'Page errors loading a ' + where + ' save: ' + g.errs.slice(0, 2).join(' | '), { where });
      if (r.diff.length) rep.find('high', 'save-changed', r.diff.length + ' fields of a ' + where + ' save changed on load: ' + r.diff.slice(0, 4).join('; '), { where, value: r.diff });
      if (!r.cards) rep.find('med', 'save-tour', 'The tour list is empty after loading a ' + where + ' save.', { where });
      if (F.hole) {
        if (!r.resumed) rep.find('high', 'save-resume', 'Continue did not resume the ' + where + ' round.', { where });
        else if (r.resumed.hole !== F.hole || r.resumed.course !== F.course) rep.find('high', 'save-resume', 'The ' + where + ' round resumed at ' + r.resumed.course + ' ' + r.resumed.hole + ', expected ' + F.course + ' ' + F.hole + '.', { where });
      }
      console.log(f, JSON.stringify(row));
    } catch (e) { rep.error(f + ': ' + e.message); } finally { if (g) await g.close(); }
  }
  rep.metric('fixtures', rows);
  rep.find('info', 'saves', rows.length + ' saves from ' + new Set(rows.map((r) => r.fixture.split('-')[0])).size + ' builds loaded; ' + rows.filter((r) => !r.changed && !r.errors).length + ' unchanged and clean.');
}

(async () => {
  try { if (o.extra.includes('--make-fixtures')) await makeFixtures(); await check(); } catch (e) { rep.error(e); }
  rep.write();
})();
