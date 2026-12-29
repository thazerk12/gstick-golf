// Round 32, course integrity: every hole of every course, every build, compared with the last accepted build.
// For each hole it keeps the numbers a golfer would notice (par, yards, tee-to-green rise, where the green is, the number of
// bunkers, ponds and trees within 40 m of the line of play) and two pictures (the tee view and the hole map), then compares
// them with the baseline. Taylor (Dec 29): a change passes if his notes asked for it, or if it fixes a bug or brings the hole
// closer to the real course; one that moves a hole away from the real course is lost realism, a blocker. This tester finds
// and shows every change (before / after side by side); the golfer reviewer decides which it is. It also checks his Mark it
// notes that can be measured (qa/marks-expect.json in the project folder: uphill / downhill tee to green).
//   node test/qa/holes.js [--site DIR] [--out DIR] [--courses k] [--shard i/n] [--baseline DIR] [--no-pictures] [--accept]
// --baseline: default /mnt/project-files/gstick-golf/qa/baseline/holes (numbers.json + pictures). --accept writes this build
// as the new baseline (the lead does this when a release ships).
'use strict';
const path = require('path'), fs = require('fs'), cp = require('child_process');
const Q = require('./qalib.js');
const o = Q.args('qa-holes'), rep = new Q.QAReport('qa-holes', o);
const BASE = path.resolve(o.xi('--baseline') || '/mnt/project-files/gstick-golf/qa/baseline/holes');
const MARKS = o.xi('--marks') || '/mnt/project-files/gstick-golf/qa/marks-expect.json';
const E = Q.engine(o.site), S = E.S;
const T = { len: 3, rise: 1.0, green: 4, haz: 1, trees: 0.15, px: 0.06 };   // yd; m; m green centre moved; count; share; share of pixels changed

function numbers(c) {
  const out = [];
  Q.holesOf(E, c).forEach((h, k) => {
    const tee = h.tee, pin = h.pin, L = Math.hypot(pin.x - tee.x, pin.z - tee.z) || 1;
    const nearLine = (x, z) => { const t = Math.max(0, Math.min(1, ((x - tee.x) * (pin.x - tee.x) + (z - tee.z) * (pin.z - tee.z)) / (L * L))); return Math.hypot(x - (tee.x + t * (pin.x - tee.x)), z - (tee.z + t * (pin.z - tee.z))) < 40; };
    const trees = (h.trees || []).filter((t) => nearLine(t.x, t.z)).length;
    const gc = h.gc || h.green || { x: pin.x, z: pin.z };
    out.push({ hole: k + 1, par: h.par, yards: Math.round(h.yards), rise: +((pin.y - tee.y)).toFixed(2), green: [+(gc.x || pin.x).toFixed(1), +(gc.z || pin.z).toFixed(1)], bunkers: (h.bunkers || []).length, ponds: (h.ponds || []).length, trees });
  });
  return out;
}

(async () => {
  const list = Q.shard(Q.courseList(E, o.courses), o.shard);
  const now = {};
  for (const c of list) now[c.key] = numbers(c);
  // the baseline: one numbers file per course (shards write their own courses)
  const ND = path.join(BASE, 'numbers'); let baseNum = null;
  if (fs.existsSync(ND)) { baseNum = { holes: {} }; for (const f of fs.readdirSync(ND)) if (f.endsWith('.json')) { const d = JSON.parse(fs.readFileSync(path.join(ND, f), 'utf8')); baseNum.holes[d.key] = d.holes; baseNum.build = d.build; } }
  const changed = new Set();
  // 1. the numbers against the baseline
  if (!baseNum) rep.add('golf', 'note', 'holes-no-baseline', 'no baseline yet: this run becomes the first one to compare with (run with --accept)');
  else for (const c of list) {
    const was = baseNum.holes && baseNum.holes[c.key]; if (!was) { rep.add('golf', 'note', 'holes-new-course', c.name + ' has no baseline'); continue; }
    for (const h of now[c.key]) {
      const b = was.find((x) => x.hole === h.hole), where = c.name + ' hole ' + h.hole; if (!b) continue;
      const d = [];
      if (h.par !== b.par) d.push('par ' + b.par + ' -> ' + h.par);
      if (Math.abs(h.yards - b.yards) > T.len) d.push(b.yards + ' -> ' + h.yards + ' yd');
      if (Math.abs(h.rise - b.rise) > T.rise) d.push('tee to green ' + (b.rise >= 0 ? 'up ' : 'down ') + Math.abs(b.rise).toFixed(1) + ' m -> ' + (h.rise >= 0 ? 'up ' : 'down ') + Math.abs(h.rise).toFixed(1) + ' m');
      if (Math.hypot(h.green[0] - b.green[0], h.green[1] - b.green[1]) > T.green) d.push('green moved ' + Math.hypot(h.green[0] - b.green[0], h.green[1] - b.green[1]).toFixed(0) + ' m');
      if (h.bunkers !== b.bunkers) d.push('bunkers ' + b.bunkers + ' -> ' + h.bunkers);
      if (h.ponds !== b.ponds) d.push('ponds ' + b.ponds + ' -> ' + h.ponds);
      if (Math.abs(h.trees - b.trees) > Math.max(3, b.trees * T.trees)) d.push('trees near the line ' + b.trees + ' -> ' + h.trees);
      if (d.length) { changed.add(c.key + ':' + h.hole); rep.add('golf', 'fix', 'hole-changed', 'changed since the last release: ' + d.join('; ') + '. Needs a reason (his note, a bug, closer to the real hole) or it is lost realism', { where, numbers: { was: b, now: h }, integrity: true }); }
    }
  }
  // 2. his Mark it notes that can be measured
  if (fs.existsSync(MARKS)) {
    const M = JSON.parse(fs.readFileSync(MARKS, 'utf8'));
    for (const m of M.expect || []) {
      const h = now[m.course] && now[m.course].find((x) => x.hole === m.hole); if (!h) continue;
      const where = (list.find((c) => c.key === m.course) || {}).name + ' hole ' + m.hole;
      const ok = m.want === 'uphill' ? h.rise > (m.min || 1) : m.want === 'downhill' ? h.rise < -(m.min || 1) : true;
      rep.add('golf', ok ? 'note' : 'fix', ok ? 'mark-ok' : 'mark-not-done', (ok ? 'matches' : 'does not match') + ' Taylor\u2019s Mark it note "' + m.note + '": tee to green is ' + (h.rise >= 0 ? 'up ' : 'down ') + Math.abs(h.rise).toFixed(1) + ' m', { where, integrity: true, numbers: h });
    }
  }
  // 3. pictures: the tee view and the map of every hole; compared with the baseline's
  const pics = {};
  if (!o.has('--no-pictures')) {
    const { chromium } = require(Q.PW);
    const br = await chromium.launch({ executablePath: fs.existsSync(Q.CHROME) ? Q.CHROME : undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
    for (const c of list) {
      const g = await Q.openGame(o.site, { br, W: 393, H: 852, dpr: 1 }), pg = g.pg, dir = path.join(o.out, 'img', c.key); fs.mkdirSync(dir, { recursive: true });
      try {
        await pg.evaluate(() => { const T = window.__tempo, S = T.save(); S.seenHow = true; S.settings.flyover = false; T.G.manual = true; });
        for (const h of now[c.key]) {
          const tag = 'h' + String(h.hole).padStart(2, '0');
          await Q.playHole(pg, c.ev, h.hole);
          await pg.evaluate(() => { const T = window.__tempo; for (let i = 0; i < 60; i++) T.tick(1 / 60, i === 59); });
          const tee = path.join(dir, tag + '_tee.png'); await pg.screenshot({ path: tee });
          await pg.evaluate(() => { const T = window.__tempo; T.toggleMap(); for (let i = 0; i < 120; i++) T.tick(1 / 60, i === 119); });
          const map = path.join(dir, tag + '_map.png'); await pg.screenshot({ path: map });
          await pg.evaluate(() => { const T = window.__tempo; T.toggleMap(); T.tick(1 / 60, false); });
          pics[c.key + ':' + h.hole] = { tee, map };
        }
      } catch (e) { rep.error(c.key + ': ' + e.message); }
      await g.close(); console.log(c.key, 'pictures');
    }
    await br.close();
    // pixel comparison with the baseline (python: share of pixels that changed noticeably), and before/after pairs for review
    const pairs = [];
    for (const [k, p] of Object.entries(pics)) for (const v of ['tee', 'map']) { const b = path.join(BASE, 'img', k.split(':')[0], path.basename(p[v])); if (fs.existsSync(b)) pairs.push([k, v, b, p[v]]); }
    if (pairs.length) {
      const pf = path.join(o.out, 'pairs.json'); fs.writeFileSync(pf, JSON.stringify(pairs));
      const out = JSON.parse(cp.execFileSync('python3', ['-I', path.join(__dirname, 'sheets.py'), 'diff', pf, path.join(o.out, 'img', 'diff')], { maxBuffer: 1 << 26 }).toString());
      for (const d of out) if (d.share > T.px) {
        const [k, v] = [d.key, d.view], [ck, hn] = k.split(':'), c = list.find((x) => x.key === ck), where = c.name + ' hole ' + hn;
        changed.add(k);
        rep.add('golf', 'fix', 'hole-looks-changed', 'the ' + (v === 'map' ? 'hole map' : 'tee view') + ' changed (' + Math.round(d.share * 100) + '% of the picture) since the last release: check it is a fix or closer to the real hole', { where, img: d.pair, integrity: true });
        rep.cap({ area: 'integrity', kind: 'pair', where, moment: (v === 'map' ? 'hole map' : 'tee view') + ': before (left) and after (right)', file: d.pair });
      }
    }
    for (const [k, p] of Object.entries(pics)) { const [ck, hn] = k.split(':'), c = list.find((x) => x.key === ck); rep.cap({ area: 'holes', kind: 'pair', where: c.name + ' hole ' + hn, moment: 'tee view and hole map', files: [p.tee, p.map] }); }
  }
  rep.metric('holes', now); rep.metric('changed', [...changed]);
  if (o.has('--accept')) {
    fs.mkdirSync(BASE, { recursive: true });
    fs.mkdirSync(ND, { recursive: true });
    for (const [key, holes] of Object.entries(now)) fs.writeFileSync(path.join(ND, key + '.json'), JSON.stringify({ key, holes, build: Q.buildInfo(o.site), at: new Date().toISOString() }, null, 1));
    for (const [k, p] of Object.entries(pics)) { const d = path.join(BASE, 'img', k.split(':')[0]); fs.mkdirSync(d, { recursive: true }); for (const f of [p.tee, p.map]) fs.copyFileSync(f, path.join(d, path.basename(f))); }
    console.log('baseline updated:', BASE);
  }
  rep.write();
})().catch((e) => { rep.error(e.stack || e); rep.write(); });
