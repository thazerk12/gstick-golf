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
  const log = cp.execSync('git -C ' + K.REPO + ' log --format=%h%x09%s', { encoding: 'utf8' }).trim().split('\n').map((l) => l.split('\t')).filter((x) => /^Round \d+(\.\d+)*(:| \(#\d+\)|$)/.test(x[1]));
  // round 19: subjects since round 15 carry a title and a PR number ("Round 18.1: Franklin Bridge 2 ... (#29)"); a round merged
  // twice (round 15: a commit, then the squash of PR #18) keeps the newest. Tags: r16_3_1
  const seen = new Set();
  for (const [sha, subj0] of log) {
    const num = /^Round (\d+(?:\.\d+)*)/.exec(subj0)[1], subj = 'Round ' + num, tag = 'r' + num.replace(/\./g, '_');
    if (seen.has(tag)) continue; seen.add(tag);
    // round 19: from round 16.3 on (the bag, the balls, crowds, scenery) a third mid-round save on a course that loads its own data
    // and scenery file (Franklin Bridge), the way Taylor's tour rounds are
    const ver = num.split('.').map(Number), late = ver[0] > 16 || (ver[0] === 16 && (ver[1] || 0) >= 3);
    const KINDS = ['career', 'midround-generated', 'midround-real'].concat(late ? ['midround-course'] : []);
    if (KINDS.every((k) => fs.existsSync(path.join(FIX, tag + '-' + k + '.json')) || (k === 'midround-real' && ver[0] < 18))) continue;
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'site-' + tag + '-'));
    const files = cp.execSync('git -C ' + K.REPO + ' ls-tree -r --name-only ' + sha, { encoding: 'utf8' }).trim().split('\n').filter((f) => /^(index\.html|three\.min\.js|augusta\.js|sounds\.js|courses\/.*\.js|scenery\/.*\.js|fonts\/.*\.woff2)$/.test(f));   // round 18: scenery/, round 16.3: the ball fonts
    if (!files.includes('index.html')) continue;
    for (const f of files) { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), cp.execSync('git -C ' + K.REPO + ' show ' + sha + ':' + f, { maxBuffer: 1 << 28 })); }
    let g;
    try {
      g = await K.openGame(dir, { dpr: 1 });
      for (const kind of KINDS) {
        if (fs.existsSync(path.join(FIX, tag + '-' + kind + '.json'))) continue;   // keep the ones already committed
        const s = await g.pg.evaluate(async (kind) => {
          localStorage.clear();
          const T = window.__tempo, E = T.E, S = T.save(); S.seenHow = true;
          if (kind === 'career') {
            S.coins = 1234; if (S.upg) S.upg.power = 2; if (S.settings) { S.settings.cam = 'high'; S.settings.units = 'm'; }
            // round 14-16.3: the bag, the shop and the balls. A career also owns a bought club and a bought ball (in play)
            const B = window.Bag;
            if (B && S.eq) {
              try {
                S.coins = 50000;
                const heads = (B.HEADS || Object.values(B.HEAD || {})).filter((h) => !h.hidden && h.kind !== 'putter' && h.maker !== 'uskids' && h.maker !== 'house');
                if (heads.length) B.buy(S, heads[0].id, [heads[0].slots[0]]);
                if (B.BALLS && B.BALLS.length > 1 && B.buyBall) B.buyBall(S, B.BALLS[B.BALLS.length - 1].id);
              } catch (e) { /* an older bag */ }
            }
            S.coins = 1234;
            if (S.events) { S.events[0] = { best: 22, stars: 3, passed: true }; S.events[3] = { best: 25, stars: 1, passed: true }; const reals = E.EVENTS.filter((e) => E.COURSES[e.course].real); for (const e of reals) S.events[e.idx] = { best: 70 + (e.idx % 9), stars: 2, passed: true }; }
            T.G.manual = true; T.startRound(T.defFor('tour', 0), [4]);   // stores the save
            return { kind, store: localStorage.getItem('tempo-golf-v1') };
          }
          const reals = E.EVENTS.filter((e) => E.COURSES[e.course].real && (E.realReady ? E.realReady(e.course) : true));
          let ev = kind === 'midround-real' ? (reals.length ? reals[reals.length - 1].idx : null) : 6;
          if (kind === 'midround-course') { const fb = E.EVENTS.find((e) => E.COURSES[e.course].key === 'franklin-bridge'); ev = fb ? fb.idx : null; if (S.settings) S.settings.flyover = false; }
          if (ev == null) return null;
          T.G.manual = true; T.startRound(T.defFor('tour', ev), [4, 5, 3, 4]);
          // round 18: a real course loads its scenery first; the round is stored once it has (wait up to 60 s)
          for (let i = 0; i < 240 && (T.G.loadingCourse || !JSON.parse(localStorage.getItem('tempo-golf-v1') || '{}').round); i++) await new Promise((ok) => setTimeout(ok, 250));
          return { kind, ev, course: E.COURSES[E.EVENTS[ev].course].name, hole: 5, store: localStorage.getItem('tempo-golf-v1') };
        }, kind);
        if (!s || !s.store) { console.log('fixture', tag, kind, 'not made'); continue; }
        fs.writeFileSync(path.join(FIX, tag + '-' + kind + '.json'), JSON.stringify(Object.assign({ round: subj, commit: sha }, s), null, 1));
        console.log('fixture', tag, kind, s.course || '');
      }
      if (g.errs.length) console.log(tag, 'page errors while writing:', g.errs.slice(0, 3));
    } catch (e) { console.log('fixture', tag, 'failed:', e.message); } finally { if (g) await g.close(); fs.rmSync(dir, { recursive: true, force: true }); }
  }
}

// one browser for every fixture (a fresh context each, so storage starts empty): round 19, 3x faster on a busy machine
let BR = null;
async function shared() { if (!BR) { const { chromium } = require(K.PW); BR = await chromium.launch({ executablePath: fs.existsSync(K.CHROME) ? K.CHROME : undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] }); } return BR; }
async function check() {
  const only = o.extra.indexOf('--only') >= 0 ? new RegExp(o.extra[o.extra.indexOf('--only') + 1]) : null;   // --only REGEX: a subset of the fixtures
  const fx = fs.readdirSync(FIX).filter((f) => f.endsWith('.json') && (!only || only.test(f))).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  if (!fx.length) { rep.find('high', 'no-fixtures', 'No save fixtures in test/kit/ref/saves; run with --make-fixtures.'); return; }
  const rows = [];
  for (const f of fx) {
    const F = JSON.parse(fs.readFileSync(path.join(FIX, f), 'utf8')), where = F.round + ' ' + F.kind; let g;
    try {
      g = await K.openGame(o.site, { dpr: 1, store: F.store, br: await shared() });
      const r = await g.pg.evaluate(async ({ saved, MAY }) => {
        const T = window.__tempo, S = T.save(), before = JSON.parse(saved), diff = [], may = MAY.map((m) => new RegExp(m));
        const walk = (a, b, p) => { if (a && typeof a === 'object') { for (const k of Object.keys(a)) walk(a[k], b && b[k], p + '.' + k); } else if (JSON.stringify(a) !== JSON.stringify(b) && !may.some((m) => m.test(p))) diff.push(p + ': ' + JSON.stringify(a) + ' -> ' + JSON.stringify(b)); };
        walk(before, S, 'save');
        // round 14's one-time migration (a save from before the bag): the old upgrades become coins at 110% (Bag.refundFor) and go to 0.
        // That change is by design; anything else is still reported
        let migrated = null;
        if (!before.migratedV2 && before.upg && T.Bag && T.Bag.refundFor) {
          const refund = T.Bag.refundFor(before.upg), dc = (S.coins || 0) - (before.coins || 0);
          if (dc === refund) { migrated = { refund }; for (let i = diff.length - 1; i >= 0; i--) if (/^save\.coins: /.test(diff[i]) || /^save\.upg\.\w+: \d+ -> 0$/.test(diff[i])) diff.splice(i, 1); }
        }
        // round 15's one-time move to the U.S. Kids set (Bag.migrate15) marks the bag v 2; clubs you bought stay (checked below)
        if (before.eq && before.eq.v === 1 && S.eq && S.eq.v === 2) { const i = diff.indexOf('save.eq.v: 1 -> 2'); if (i >= 0) { diff.splice(i, 1); migrated = Object.assign({}, migrated, { kids15: true }); } }
        const q = (id) => document.getElementById(id);
        if (q('mTour')) q('mTour').click(); const cards = document.querySelectorAll('#tourList .ev').length;
        const stars = q('mStars') ? q('mStars').textContent : null, cont = q('mContinue'), canCont = !!(cont && cont.offsetParent !== null);
        let resumed = null;
        if (before.round && cont) {
          T.G.manual = true; cont.click();
          for (let i = 0; i < 60 && T.G.loadingCourse; i++) await new Promise((ok) => setTimeout(ok, 250));
          resumed = T.G.round && { course: T.E.COURSES[T.G.round.course].name, hole: T.G.holeIdx + 1, scores: T.G.scores.slice() };
        }
        // round 14-16.3: the bag and the ball in play after loading (and resuming) are the saved ones
        let bag = null;
        if (before.eq && before.eq.inv && T.bagKey) {
          const k = T.bagKey(), pe = before.round && before.round.eq && before.round.eq.inv ? before.round.eq : before.eq, items = [];
          for (const s of Object.keys(pe.bag || {})) { const uid = pe.bag[s], c = pe.inv.find((x) => x.uid === uid); if (c) items.push(c.item); }
          const missing = items.filter((it) => k.indexOf(it) < 0);
          bag = { ball: pe.ball || null, ballOk: !pe.ball || k.indexOf('"' + pe.ball + '"') >= 0, clubs: items.length, missing };
        }
        return { diff, cards, stars, canCont, resumed, migrated, bag };
      }, { saved: F.store, MAY: MAY_CHANGE.map((m) => m.source) });
      const row = { fixture: f, migrated: r.migrated, bag: r.bag, changed: r.diff.length, cards: r.cards, stars: r.stars, resumed: r.resumed, errors: g.errs.length }; rows.push(row);
      if (g.errs.length) rep.find('high', 'save-page-error', 'Page errors loading a ' + where + ' save: ' + g.errs.slice(0, 2).join(' | '), { where });
      if (r.diff.length) rep.find('high', 'save-changed', r.diff.length + ' fields of a ' + where + ' save changed on load: ' + r.diff.slice(0, 4).join('; '), { where, value: r.diff });
      if (r.bag && (!r.bag.ballOk || r.bag.missing.length)) rep.find('high', 'save-bag', 'The ' + where + ' save plays a different bag or ball after loading: ' + JSON.stringify(r.bag), { where });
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
  if (BR) await BR.close();
  rep.write();
})();
