// Robot test kit: shared helpers for every tester (see test/kit/README.md).
// A tester is `node test/kit/<name>.js [--site DIR] [--out DIR] [--courses k1,k2] [--quick] [--shard i/n]`.
// It writes <out>/report.json (machine-readable) and <out>/report.md, plus pictures in <out>/img/.
'use strict';
const path = require('path'), fs = require('fs'), http = require('http');

const REPO = path.resolve(__dirname, '../..');
// Playwright and the headless Chrome: env first, then the sandbox paths the older tests hard-code (see HANDOFF.md, Testing)
const PW = process.env.PW || '/opt/npm-tools/node_modules/playwright';
const CHROME = process.env.CHROME || '/opt/pw-browsers/chromium-1194/chrome-linux/chrome';

function args(name) {
  const a = process.argv.slice(2), o = { site: REPO, out: null, courses: null, quick: false, shard: [0, 1], extra: [] };
  for (let i = 0; i < a.length; i++) {
    const k = a[i];
    if (k === '--site') o.site = path.resolve(a[++i]);
    else if (k === '--out') o.out = path.resolve(a[++i]);
    else if (k === '--courses') o.courses = a[++i].split(',');
    else if (k === '--quick') o.quick = true;
    else if (k === '--shard') { const [i0, n] = a[++i].split('/').map(Number); o.shard = [i0, n]; }
    else o.extra.push(k);
  }
  o.out = o.out || path.join(REPO, 'test/kit/out', name);
  fs.mkdirSync(path.join(o.out, 'img'), { recursive: true });
  return o;
}

// the build under test: the hash in sw.js and the version label
function buildInfo(site) {
  const sw = fs.existsSync(path.join(site, 'sw.js')) ? fs.readFileSync(path.join(site, 'sw.js'), 'utf8') : '';
  const html = fs.existsSync(path.join(site, 'index.html')) ? fs.readFileSync(path.join(site, 'index.html'), 'utf8') : '';
  const m = /Build ([0-9a-f]+)/.exec(sw), v = /id="verLabel"[^>]*>([^<]*)</.exec(html);
  return { hash: m ? m[1] : null, label: v ? v[1].trim() : null, site };
}

// the engine of the build under test, in Node (fresh copy, so two builds can be compared in one process)
function engine(site) {
  const p = path.join(site, 'engine.js'); delete require.cache[require.resolve(p)];
  for (const k of Object.keys(require.cache)) if (k.startsWith(path.join(site, 'courses')) || k.endsWith('augusta.js')) delete require.cache[k];
  delete globalThis.AugustaData; delete globalThis.RealCourses; delete globalThis.CourseScenery;
  // round 19: the scenery files too (scenery/<key>.js), as the game loads them with a course: they add and remove trees, drop
  // survey "trees" that are roofs and give every tree its kit's shape, so without them Node plays different trees from the phone
  const scDir = path.join(site, 'scenery');
  if (fs.existsSync(scDir) && !process.env.KIT_NO_SCENERY) {
    const SC = globalThis.CourseScenery = {};
    for (const f of fs.readdirSync(scDir)) if (f.endsWith('.js')) { const q = path.join(scDir, f); delete require.cache[q]; const d = require(q); if (d && d.key) SC[d.key] = d; }
  }
  const E = require(p); E.calibrate(); return E;
}

// every course as the tour plays it: [{ idx, key, name, real, ev, tier }] (generated courses use their first tour event)
function courseList(E, only) {
  const out = [];
  E.COURSES.forEach((C, idx) => {
    const ev = E.EVENTS.find((e) => e.course === idx); if (!ev) return;
    if (only && !only.includes(C.key)) return;
    out.push({ idx, key: C.key, name: C.name, real: !!C.real, ev: ev.idx, tier: ev.tier });
  });
  return out;
}
const shard = (list, [i, n]) => list.filter((_, k) => k % n === i);
// a course's holes, built the way the tour builds them
function holesOf(E, c) {
  const R = E.makeRound('tour-' + c.ev, c.tier, c.idx);
  return R.holes.map((cfg) => E.buildHole(cfg));
}

// the site over http (as GitHub Pages serves it), so courses/ files load the way they do on the phone
const TYPES = { '.html': 'text/html', '.js': 'application/javascript', '.json': 'application/json', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.mp3': 'audio/mpeg' };
function serve(root) {
  return new Promise((ok) => {
    const s = http.createServer((q, r) => {
      const p = path.join(root, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html'));
      if (!p.startsWith(root) || !fs.existsSync(p)) { r.writeHead(404); r.end(); return; }
      r.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(r);
    }).listen(0, () => ok({ s, port: s.address().port, url: 'http://localhost:' + s.address().port + '/index.html', close: () => s.close() }));
  });
}

// a phone-sized page on the build, at the main menu. opts: { W, H, dpr, sim (a hand-stepped clock, as fluid9), store (a save to seed) }
async function openGame(site, opts) {
  opts = opts || {};
  const { chromium } = require(PW);
  const own = !opts.br, br = opts.br || await chromium.launch({ executablePath: fs.existsSync(CHROME) ? CHROME : undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  const ctx = await br.newContext({ viewport: { width: opts.W || 393, height: opts.H || 852 }, deviceScaleFactor: opts.dpr || 2, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
  if (opts.sim) await ctx.addInitScript(() => { const real = performance.now.bind(performance); window.__sim = { on: false, t: 0 }; performance.now = () => window.__sim.on ? window.__sim.t : real(); });
  if (opts.store) await ctx.addInitScript((v) => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('gstick-beta1-wiped', 'test'); localStorage.setItem('tempo-golf-v1', v); sessionStorage.setItem('seeded', '1'); } }, opts.store);
  if (opts.init) await ctx.addInitScript(opts.init);
  const pg = await ctx.newPage(), errs = [];
  pg.on('pageerror', (e) => errs.push(e.message));
  pg.on('console', (m) => { if (m.type() === 'error' && !/fonts\.g|net::ERR/.test(m.text())) errs.push('console: ' + m.text()); });
  await pg.route(/fonts\.(googleapis|gstatic)/, (r) => r.abort());
  const srv = await serve(site);
  await pg.goto(srv.url, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__tempo && window.__tempo.G.mode === 'menu', null, { timeout: 180000 });
  return { br, ctx, pg, errs, srv, close: async () => { if (own) await br.close(); else await ctx.close(); srv.close(); } };   // opts.br: reuse one browser (round 19)
}

// start a tour event at a hole (1-based) on an open page and run until the player can aim. Returns { mode, hole, par, yards }
async function playHole(pg, ev, hole) {
  await pg.evaluate(({ ev, hole }) => { const T = window.__tempo; T.save().seenHow = true; T.G.manual = true; T.startRound(T.defFor('tour', ev), Array(hole - 1).fill(4)); }, { ev, hole });
  await pg.waitForFunction(() => !window.__tempo.G.loadingCourse, null, { timeout: 120000 });
  return pg.evaluate(() => {
    const T = window.__tempo, G = T.G; let n = 0; while (G.mode !== 'aim' && n++ < 2000) T.tick(1 / 60, false);
    for (let i = 0; i < 60; i++) T.tick(1 / 60, false);
    return { mode: G.mode, hole: G.holeIdx + 1, par: G.hole.par, yards: G.hole.yards };
  });
}
// draw one finished frame (readPixels waits for the GPU) and return its time in ms
async function frame(pg) {
  return pg.evaluate(() => { const T = window.__tempo, gl = T.renderer.getContext(), px = new Uint8Array(4); const a = performance.now(); T.tick(1 / 60, true); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return performance.now() - a; });
}

// findings: sev is 'high' (broken or unplayable), 'med' (looks or plays wrong), 'low' (polish), 'info' (a measurement, no problem)
const SEV = { high: 3, med: 2, low: 1, info: 0 };
class Report {
  constructor(tester, o) { this.o = o; this.r = { tester, build: buildInfo(o.site), started: new Date().toISOString(), findings: [], metrics: {}, errors: [] }; }
  find(sev, id, what, extra) { const f = Object.assign({ sev, id, what }, extra || {}); this.r.findings.push(f); return f; }
  metric(k, v) { this.r.metrics[k] = v; }
  error(e) { this.r.errors.push(String(e && e.stack || e)); }
  img(name) { return path.join(this.o.out, 'img', name); }
  rel(p) { return path.relative(this.o.out, p); }
  write() {
    const r = this.r; r.finished = new Date().toISOString();
    r.findings.sort((a, b) => SEV[b.sev] - SEV[a.sev] || (b.score || 0) - (a.score || 0));
    r.counts = { high: 0, med: 0, low: 0, info: 0 }; for (const f of r.findings) r.counts[f.sev]++;
    fs.writeFileSync(path.join(this.o.out, 'report.json'), JSON.stringify(r, null, 1));
    const L = ['# ' + r.tester + ' tester', '', 'Build ' + r.build.hash + ' (' + r.build.label + '), ' + r.started, '',
      'High ' + r.counts.high + ', medium ' + r.counts.med + ', low ' + r.counts.low + ', info ' + r.counts.info + (r.errors.length ? ', ' + r.errors.length + ' errors' : ''), ''];
    for (const f of r.findings) L.push('- **' + f.sev + '** `' + f.id + '`' + (f.where ? ' (' + f.where + ')' : '') + ': ' + f.what + (f.img ? ' [' + path.basename(f.img) + '](' + this.rel(f.img) + ')' : ''));
    if (r.errors.length) L.push('', '## Errors', ...r.errors.map((e) => '    ' + e.split('\n')[0]));
    fs.writeFileSync(path.join(this.o.out, 'report.md'), L.join('\n') + '\n');
    console.log(r.tester + ': high ' + r.counts.high + ', med ' + r.counts.med + ', low ' + r.counts.low + ', info ' + r.counts.info + ', errors ' + r.errors.length + ' -> ' + this.o.out);
    return r;
  }
}

// simple stats
const q = (a, p) => { const s = a.slice().sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : NaN; };
const mean = (a) => a.reduce((s, v) => s + v, 0) / (a.length || 1);
const r1 = (v) => Math.round(v * 10) / 10, r2 = (v) => Math.round(v * 100) / 100;

module.exports = { REPO, PW, CHROME, args, buildInfo, engine, courseList, shard, holesOf, serve, openGame, playHole, frame, Report, SEV, q, mean, r1, r2 };
