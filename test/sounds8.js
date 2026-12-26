// round 8: the recordings as the game plays them, rendered offline: every one decodes, starts on the contact frame, how loud (50 ms RMS), how
// long, how bright; none synthesized; the loops join cleanly; what a round's worth of audio costs. node test/sounds8.js [page.html] [wavdir]
const { chromium } = require('playwright'), path = require('path'), fs = require('fs');
(async () => {
  const br = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] }), pg = await br.newPage(), errs = [], net = [];
  pg.on('pageerror', (e) => errs.push(e.message)); pg.on('request', (r) => { if (/^https?:/.test(r.url())) net.push(r.url()); });
  await pg.route(/^https?:/, (r) => /three\.min/.test(r.request().url()) ? r.fulfill({ path: path.join(__dirname, '../three.min.js'), contentType: 'application/javascript' }) : r.abort());
  await pg.goto('file://' + path.resolve(process.argv[2] || path.join(__dirname, '../tempo-golf.html'))); await pg.waitForFunction(() => window.__tempo && window.__tempo.G.mode === 'menu', null, { timeout: 60000 });
  const res = await pg.evaluate(async () => {
    const T = window.__tempo, S = T.E.S, SR = 48000; await T.Snd.ready; const out = { clips: {}, rows: [], wav: {} }; let osc = 0;
    for (const k in T.Snd.recs) out.clips[k] = T.Snd.recs[k].map((b) => +(b.at * 1000).toFixed(1));
    const oc = OfflineAudioContext.prototype, o0 = oc.createOscillator; oc.createOscillator = function () { osc++; return o0.call(this); };
    for (const [n, k, l, a] of [['driver', 'driver', S.TEE, 1], ['3-wood', 'wood', S.FAIRWAY, 1], ['iron', 'iron', S.FAIRWAY, 1], ['iron half', 'iron', S.FAIRWAY, 0.5], ['iron, rough', 'iron', S.ROUGH, 1], ['wedge', 'wedge', S.FAIRWAY, 0.6], ['bunker shot', 'wedge', S.SAND, 0.6], ['putt long', 'putt', S.GREEN, 1], ['putt short', 'putt', S.GREEN, 0.3], ['land fairway', 'land', S.FAIRWAY, 0.8], ['land green', 'land', S.GREEN, 0.8], ['land rough', 'land', S.ROUGH, 0.8], ['land sand', 'land', S.SAND, 0.8], ['cup', 'cup', 0, 1], ['rattle', 'rattle', 0, 1], ['pin', 'pin', 0, 1], ['lip', 'lip', 0, 1], ['leaves', 'canopy', 0, 1], ['trunk', 'trunk', 0, 1], ['water', 'water', 0, 1]]) {
      const c = new OfflineAudioContext(1, SR * 1.5, SR); T.Snd.renderInto(c, k, l, a, a, 0.01); const x = (await c.startRendering()).getChannelData(0);
      let m = 0, s = 0, p = 0, ip = 0; for (let i = 0; i < x.length; i++) { s += x[i] * x[i]; if (i >= 2400) s -= x[i - 2400] ** 2; m = Math.max(m, s); if (Math.abs(x[i]) > p) { p = Math.abs(x[i]); ip = i; } }
      let on = 0; while (on < x.length && Math.abs(x[on]) < p * 0.05) on++; let en = x.length - 1; while (en > on && Math.abs(x[en]) < p * 0.01) en--;
      let zc = 0; for (let i = on + 1; i < Math.min(en, on + 4800); i++) if (x[i] * x[i - 1] < 0) zc++;
      out.rows.push([n, +(20 * Math.log10(Math.sqrt(m / 2400))).toFixed(1), +p.toFixed(2), +((on / SR - 0.01) * 1000).toFixed(1), +((ip / SR - 0.01) * 1000).toFixed(1), Math.round((en - on) / SR * 1000), Math.round(zc / 2 / Math.min(0.1, (en - on) / SR))]); out.wav[n] = Array.from(x);
    }
    out.osc = osc;
    for (const k of ['birds', 'breeze']) { const b = T.Snd.recs[k][0].buf, d = b.getChannelData(0), L = window.GolfSounds[k + 'Loop'], i0 = Math.round(L[0] * b.sampleRate), i1 = Math.round(L[1] * b.sampleRate); let e = 0, r = 0; for (let i = 0; i < 2000; i++) { e += (d[i0 + i - 1000] - d[i1 + i - 1000]) ** 2; r += d[i0 + i - 1000] ** 2; } out[k] = { s: +(b.duration).toFixed(2), joinError: +(Math.sqrt(e / r)).toFixed(3) }; }
    out.mb = +(Object.values(T.Snd.recs).flat().reduce((a, b) => a + b.buf.length * 4, 0) / 1048576).toFixed(1); return out;
  });
  console.log('decoded, ms trimmed in front of each hit:', JSON.stringify(res.clips)); console.log('sound          loud dB  peak  starts ms  peaks ms  lasts ms  ~pitch Hz');
  for (const r of res.rows) console.log(r[0].padEnd(14), ...r.slice(1).map((v) => String(v).padStart(8)));
  console.log('oscillators', res.osc, ' loops', JSON.stringify({ birds: res.birds, breeze: res.breeze }), ' decoded', res.mb, 'MB  requests', net.filter((u) => !/three|fonts/.test(u)).length, ' errors', errs);
  if (process.argv[3]) for (const k in res.wav) { const d = res.wav[k], b = Buffer.alloc(44 + d.length * 2); b.write('RIFF', 0); b.writeUInt32LE(36 + d.length * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(48000, 24); b.writeUInt32LE(96000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(d.length * 2, 40); d.forEach((v, i) => b.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(v * 32767))), 44 + i * 2)); fs.writeFileSync(path.join(process.argv[3], k.replace(/\W+/g, '-') + '.wav'), b); }
  await br.close(); process.exit(errs.length || Object.keys(res.clips).length < 18 ? 1 : 0);
})();
