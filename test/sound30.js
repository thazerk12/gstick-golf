// round 30: the course's sounds as the game plays them, recorded live from the page (real Web Audio, real timers) for each
// bird region, plus the hole-out and the menus' sounds. Reports per region: level (dB, 1 s windows), songs per minute, species
// heard, the longest quiet; writes WAVs for listening. node test/sound30.js [page.html] [outdir] [--sec 30] [--regions a,b] [--old]
// --old: the page is a build from before round 30 (records its single bird loop and its chimes for the before/after preview)
const path = require('path'), fs = require('fs');
const PW = process.env.PW || '/opt/npm-tools/node_modules/playwright', { chromium } = require(PW);
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const page = path.resolve(process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : path.join(__dirname, '../index.html'));
const OUT = process.argv[3] && !process.argv[3].startsWith('--') ? process.argv[3] : path.join(__dirname, 'out/sound30'), SEC = +arg('--sec', 30), OLD = process.argv.includes('--old');
const COURSES = { tn: 'franklin-bridge', south: 'augusta', florida: 'sawgrass-stadium', monterey: 'pebble-beach', torrey: 'torrey-south', scrub: 'santaluz', links: 'old-course', sandbelt: 'royal-melbourne-west' };
// drops into the cup as part 14 works them out (hit ms, kind, speed m/s; still ms): a trickle off the lip, a putt to the centre, a firm one off the back wall, one off the flagstick
const DROPS = { soft: { still: 600, hits: [[143, 'bottom', 1.403], [228, 'bottom', 0.413], [253, 'bottom', 0.121]] }, centre: { still: 600, hits: [[101, 'wall', 0.899], [143, 'bottom', 1.403], [228, 'bottom', 0.413], [253, 'bottom', 0.121]] },
  firm: { still: 600, hits: [[58, 'wall', 1.558], [143, 'bottom', 1.403], [185, 'wall', 0.273], [228, 'bottom', 0.413], [253, 'bottom', 0.121]] }, pole: { still: 600, hits: [[8, 'pole', 1.389], [34, 'wall', 0.431], [84, 'pole', 0.103], [122, 'wall', 0.054], [143, 'bottom', 1.403], [228, 'bottom', 0.413], [253, 'bottom', 0.121]] } };
DROPS.slide = { still: 600, hits: [[17, 'wall', 0.62]].concat(Array.from({ length: 122 }, (_, i) => [19 + i, 'wall', 0.32 - i * 0.002]), [[140, 'bottom', 1.4], [226, 'bottom', 0.41], [251, 'bottom', 0.12]]) };   // a firm putt that runs round the wall first
const regions = (arg('--regions', '') || Object.keys(COURSES).join(',')).split(',');
fs.mkdirSync(OUT, { recursive: true });
function wav(file, L, R, sr) { const n = L.length, b = Buffer.alloc(44 + n * 4); b.write('RIFF', 0); b.writeUInt32LE(36 + n * 4, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22); b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) { b.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(L[i] * 32767))), 44 + i * 4); b.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(R[i] * 32767))), 46 + i * 4); } fs.writeFileSync(file, b); }
const stats = (L, R, sr) => { const w = Math.min(sr, Math.floor(L.length / 4)) || 1, db = []; for (let i = 0; i + w <= L.length; i += w) { let s = 0; for (let j = i; j < i + w; j++) s += (L[j] * L[j] + R[j] * R[j]) / 2; db.push(10 * Math.log10(s / w + 1e-12)); } let pk = 0; for (let i = 0; i < L.length; i++) pk = Math.max(pk, Math.abs(L[i]), Math.abs(R[i])); const sd = db.slice().sort((a, b) => a - b);
  return { meanDb: +(db.reduce((a, b) => a + b, 0) / db.length).toFixed(1), quietDb: +sd[Math.floor(sd.length * 0.1)].toFixed(1), loudDb: +sd[Math.floor(sd.length * 0.9)].toFixed(1), peak: +pk.toFixed(2) }; };
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROME || '/opt/pw-browsers/chromium-1194/chrome-linux/chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
  const pg = await br.newPage(), errs = []; pg.on('pageerror', (e) => errs.push(e.message));
  await pg.route(/^https?:/, (r) => /three\.min/.test(r.request().url()) ? r.fulfill({ path: path.join(__dirname, '../three.min.js'), contentType: 'application/javascript' }) : r.abort());
  await pg.goto('file://' + page); await pg.waitForFunction(() => window.__tempo && window.__tempo.G.mode === 'menu', null, { timeout: 90000 });
  // capture: a ScriptProcessor on the master (old builds: on the destination's input, by wrapping connect)
  await pg.evaluate(async (old) => {
    const T = window.__tempo, S = T.Snd;
    if (old) { const AC = window.AudioContext; const c0 = AudioNode.prototype.connect; window.__taps = []; AudioNode.prototype.connect = function (d, ...a) { if (d instanceof AudioDestinationNode && !this.__tap) { this.__tap = 1; window.__taps.push(this); } return c0.call(this, d, ...a); }; }
    S.init(); await S.ready; await new Promise((ok) => setTimeout(ok, 2500));
    const ctx = old ? null : S.ctx();
    window.__rec = { on: false, L: [], R: [] };
    const hook = (c, node) => { const sp = c.createScriptProcessor(4096, 2, 2); window.__sp = sp; node.connect(sp); sp.connect(c.destination); sp.onaudioprocess = (e) => { const o0 = e.outputBuffer.getChannelData(0), o1 = e.outputBuffer.getChannelData(1); o0.fill(0); o1.fill(0); if (!window.__rec.on) return; window.__rec.L.push(Float32Array.from(e.inputBuffer.getChannelData(0))); window.__rec.R.push(Float32Array.from(e.inputBuffer.getChannelData(1))); }; };
    if (old) { const m = window.__taps[0]; hook(m.context, m); window.__sr = m.context.sampleRate; } else { hook(ctx, S.out()); window.__sr = ctx.sampleRate; }
  }, OLD);
  const take = async (sec) => { await pg.evaluate(() => { window.__rec.L = []; window.__rec.R = []; window.__rec.on = true; }); await pg.waitForTimeout(sec * 1000);
    const r = await pg.evaluate(() => { window.__rec.on = false; const cat = (a) => { const n = a.reduce((s, x) => s + x.length, 0), o = new Float32Array(n); let k = 0; for (const x of a) { o.set(x, k); k += x.length; } return Array.from(o, (v) => Math.round(v * 32767)); }; return { L: cat(window.__rec.L), R: cat(window.__rec.R), sr: window.__sr }; });
    return { L: Float32Array.from(r.L, (v) => v / 32767), R: Float32Array.from(r.R, (v) => v / 32767), sr: r.sr }; };
  const report = { regions: {}, oneShots: {}, errors: errs };
  if (OLD) {
    await pg.evaluate(() => window.__tempo.Snd.setWind(3)); await pg.waitForTimeout(1500);
    const a = await take(SEC); wav(path.join(OUT, 'old-course-ambience.wav'), a.L, a.R, a.sr); report.regions.old = stats(a.L, a.R, a.sr);
    await pg.evaluate(() => window.__tempo.Snd.setWind(0));
  } else for (const r of regions) {
    await pg.evaluate((k) => { const S = window.__tempo.Snd; S.amb.force = 1; S.amb.count = {}; S.setWind(3, k); }, COURSES[r]);
    await pg.waitForFunction((r) => { const A = window.__tempo.Snd.amb; return A.reg && A.reg.birds.every((b) => A.bank[b.n]); }, r, { timeout: 30000 });
    await pg.evaluate(() => { window.__tempo.Snd.amb.count = {}; });
    const a = await take(SEC), cnt = await pg.evaluate(() => window.__tempo.Snd.amb.count);
    wav(path.join(OUT, r + '.wav'), a.L, a.R, a.sr);
    report.regions[r] = Object.assign(stats(a.L, a.R, a.sr), { course: COURSES[r], songs: Object.values(cnt).reduce((x, y) => x + y, 0), perMin: +(Object.values(cnt).reduce((x, y) => x + y, 0) / SEC * 60).toFixed(1), species: cnt });
    await pg.evaluate(() => { window.__tempo.Snd.amb.force = 0; }); await pg.waitForTimeout(1500);
  }
  // one-shots: the hole-out (cup, two rattles, then what followed it), a menu tap, the shop's chime, a win, a miss
  const shots = OLD ? { holeout: [['cup', 0], ['rattle', 120], ['rattle', 260], ['chime', 250]], tick: [['tick', 0], ['tick', 400], ['tick', 800]], chime: [['chime', 0]], fanfare: [['fanfare', 0]], sad: [['sad', 0]] }
    : { dropSoft: [['drop:soft', 0]], dropCentre: [['drop:centre', 0]], dropFirm: [['drop:firm', 0]], dropPole: [['drop:pole', 0]], dropSlide: [['drop:slide', 0]], holeout: [['drop:centre', 0], ['partners', 450]], holeoutGallery: [['drop:centre', 0], ['crowd:applause', 300]], tick: [['tick', 0], ['tick', 400], ['tick', 800]], chime: [['chime', 0]], fanfare: [['fanfare', 0]], sad: [['sad', 0]] };
  for (const [k, list] of Object.entries(shots)) {
    await pg.evaluate(([list, DROPS]) => { const S = window.__tempo.Snd; window.__tempo.FEEL.sound.cupDrop.on = true; for (const [n, ms] of list) setTimeout(() => { if (n.startsWith('drop:')) S.cupDrop(DROPS[n.slice(5)].hits, DROPS[n.slice(5)].still); else if (n === 'partners') S.partners(0.7); else if (n.startsWith('crowd:')) S.crowd(n.slice(6), 0.4); else S.play(n, 0.8); }, ms + 100); }, [list, DROPS]);
    const a = await take(k === 'fanfare' || k.startsWith('holeout') ? 3.2 : 1.8); wav(path.join(OUT, (OLD ? 'old-' : '') + k + '.wav'), a.L, a.R, a.sr); report.oneShots[k] = stats(a.L, a.R, a.sr);
  }
  fs.writeFileSync(path.join(OUT, (OLD ? 'old-' : '') + 'report.json'), JSON.stringify(report, null, 1));
  console.log(JSON.stringify(report, null, 1)); await br.close(); process.exit(errs.length ? 1 : 0);
})();
