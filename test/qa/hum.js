// Sound check (Dec 30, Taylor: "I'm hearing like a fan whirring noise ... especially at Augusta, but it's awful"). Every sound the
// game keeps running under a hole (the gallery's murmur, the wind recording, the bird bed recording, the gusts, the sea's roar) is
// taken as the game plays it and judged as a listener would:
//  - hum / whir: a steady loop (its level moves under 4 dB second to second) with a tone standing out of its own spectrum (a peak
//    10 dB over the 1/3 octave round it, 60-1500 Hz) or a band of noise (75% of it within two octaves): a fan, a drone, a buzz
//  - too loud for its role: a bed under play louder than -30 dBFS where the game plays it (the crowd at its Augusta level, the
//    wind at a 3 m/s breeze), or louder than the club's strike minus 12 dB
// Writes WAVs (test/qa/out/hum/) to listen to. Exit 1 on a flag.
//   node test/qa/hum.js [--site DIR] [--out DIR]
'use strict';
const fs = require('fs'), path = require('path');
const K = require('../kit/lib.js');
const o = K.args('hum'), rep = new K.Report('hum', o);

// ---- analysis
function fft(re, im) {
  const n = re.length; for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) { const a = -2 * Math.PI / len, wr = Math.cos(a), wi = Math.sin(a); for (let i = 0; i < n; i += len) { let cr = 1, ci = 0; for (let k = 0; k < len / 2; k++) { const ur = re[i + k], ui = im[i + k], vr = re[i + k + len / 2] * cr - im[i + k + len / 2] * ci, vi = re[i + k + len / 2] * ci + im[i + k + len / 2] * cr; re[i + k] = ur + vr; im[i + k] = ui + vi; re[i + k + len / 2] = ur - vr; im[i + k + len / 2] = ui - vi; const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t; } } }
}
function analyse(x, sr) {
  const N = 8192, P = new Float64Array(N / 2); let frames = 0;
  for (let s = 0; s + N <= x.length; s += N / 2) { const re = new Float64Array(N), im = new Float64Array(N); for (let i = 0; i < N; i++) re[i] = x[s + i] * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / N)); fft(re, im); for (let k = 0; k < N / 2; k++) P[k] += re[k] * re[k] + im[k] * im[k]; frames++; }
  const hz = sr / N; let best = 0, bestF = 0, peaks = 0;
  for (let k = Math.ceil(60 / hz); k < 1500 / hz; k++) {
    const w0 = Math.max(1, Math.round(k * 0.12)), nb = []; for (let j = k - w0; j <= k + w0; j++) if (j !== k && j > 0) nb.push(P[j]);
    nb.sort((a, b) => a - b); const med = nb[nb.length >> 1] || 1e-30, pr = 10 * Math.log10((P[k] + 1e-30) / (med + 1e-30));
    if (P[k] >= P[k - 1] && P[k] >= P[k + 1]) { if (pr > 10) peaks++; if (pr > best) { best = pr; bestF = k * hz; } }
  }
  const w = Math.floor(sr * 0.05), lv = []; for (let i = 0; i + w <= x.length; i += w) { let e = 0; for (let j = i; j < i + w; j++) e += x[j] * x[j]; lv.push(Math.sqrt(e / w)); }
  const m = lv.reduce((a, b) => a + b, 0) / lv.length, sd = Math.sqrt(lv.reduce((a, b) => a + (b - m) * (b - m), 0) / lv.length);
  let e = 0; for (const v of x) e += v * v; const rms = Math.sqrt(e / x.length);
  // how much the level moves second to second (dB, max - min of 1 s windows): wind gusts and people talking move; a fan doesn't
  const ws = sr, l1 = []; for (let i = 0; i + ws <= x.length; i += ws / 2) { let q = 0; for (let j = i; j < i + ws; j++) q += x[j] * x[j]; l1.push(10 * Math.log10(q / ws + 1e-12)); }
  const range1s = l1.length ? Math.max(...l1) - Math.min(...l1) : 0;
  // the share of its energy (40 Hz - 8 kHz) inside the two octaves round its middle: a band of noise, like a fan's rush
  let tot = 0, cs = 0; const lo = Math.ceil(40 / hz), hi = Math.min(P.length - 1, Math.floor(8000 / hz)); for (let k = lo; k <= hi; k++) { tot += P[k]; cs += P[k] * k * hz; }
  const cen = cs / (tot || 1); let band = 0; for (let k = lo; k <= hi; k++) if (k * hz > cen / 2 && k * hz < cen * 2) band += P[k];
  return { tonalDb: K.r1(best), toneHz: Math.round(bestF), tonePeaks: peaks, spread: K.r2(sd / (m || 1)), range1s: K.r1(range1s), centreHz: Math.round(cen), bandShare: K.r2(band / (tot || 1)), dbfs: K.r1(20 * Math.log10(rms || 1e-9)) };
}
// a hum or a fan: steady (its level moves under 4 dB second to second) and either a tone standing 10 dB out of its spectrum or
// a band of noise (75% of its energy within two octaves, a fan's rush)
function whir(a) {
  if (a.range1s >= 4) return null;
  if (a.tonalDb >= 10) return 'a steady loop (level moves ' + a.range1s + ' dB) with a ' + a.toneHz + ' Hz tone ' + a.tonalDb + ' dB over its surroundings';
  if (a.bandShare >= 0.75) return 'a steady band of noise round ' + a.centreHz + ' Hz (level moves ' + a.range1s + ' dB, ' + Math.round(a.bandShare * 100) + '% of it in two octaves)';
  return null;
}
function wav(file, x, sr) { const n = x.length, b = Buffer.alloc(44 + n * 2); b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40); for (let i = 0; i < n; i++) b.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(x[i] * 32767))), 44 + i * 2); fs.writeFileSync(file, b); }

async function main() {
  const g = await K.openGame(o.site, { dpr: 1 }), pg = g.pg;
  // the loops as the game holds them
  const bufs = await pg.evaluate(async () => {
    const S = window.__tempo.Snd; S.init(); await S.ready;
    for (let i = 0; i < 100 && !S.crowdBufs.murmur; i++) await new Promise((ok) => setTimeout(ok, 200));
    const take = (b) => b ? { sr: b.sampleRate, x: Array.from(b.getChannelData(0).slice(0, Math.min(b.length, b.sampleRate * 10))) } : null;
    return { murmurGain: window.__tempo.FEEL.sound.crowd.murmur, murmur: take(S.crowdBufs.murmur), breeze: take(S.recs.breeze && S.recs.breeze[0] && S.recs.breeze[0].buf), birdBed: take(S.recs.birds && S.recs.birds[0] && S.recs.birds[0].buf) };
  });
  // the synthesized beds, live: the gusts and the sea's roar on a coast at a 3 m/s wind, and the whole course at Augusta with the
  // gallery's murmur at its Augusta level (FEEL.sound.crowd.murmur x 1.6, 16-crowd.js) and without it, plus a driver's strike
  const live = await pg.evaluate(async () => {
    const T = window.__tempo, S = T.Snd, ctx = S.ctx(), A = S.amb, sr = ctx.sampleRate, wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
    const rec = async (node, sec) => { const sp = ctx.createScriptProcessor(4096, 1, 1), z = ctx.createGain(); z.gain.value = 0; const L = []; sp.onaudioprocess = (e) => L.push(Float32Array.from(e.inputBuffer.getChannelData(0))); node.connect(sp); sp.connect(z); z.connect(ctx.destination); await wait(sec * 1000); node.disconnect(sp); sp.disconnect(); const n = L.reduce((s, a) => s + a.length, 0), o2 = new Float32Array(n); let k = 0; for (const a of L) { o2.set(a, k); k += a.length; } return Array.from(o2); };
    const out = { sr };
    A.force = 1; S.setWind(3, 'pebble-beach'); await wait(2500);
    out.gust = await rec(A.gust.g, 9); out.roar = await rec(A.roar.g, 9);
    S.setWind(3, 'augusta'); await wait(2500);
    S.crowdBed(0, 0.05); await wait(800); out.courseQuiet = await rec(S.out(), 9);
    S.crowdBed(T.FEEL.sound.crowd.murmur * 1.6, 0.05); await wait(1500); out.courseCrowd = await rec(S.out(), 9);
    S.crowdBed(0, 0.05); A.force = 0; await wait(1500);
    const sp = ctx.createScriptProcessor(4096, 1, 1), z = ctx.createGain(); z.gain.value = 0; const L = []; sp.onaudioprocess = (e) => L.push(Float32Array.from(e.inputBuffer.getChannelData(0))); S.out().connect(sp); sp.connect(z); z.connect(ctx.destination);
    S.impact('driver', 1, 1); await wait(1500); S.out().disconnect(sp); let pk = 0; for (const a of L) for (const v of a) pk = Math.max(pk, Math.abs(v)); out.strikePeak = pk;
    return out;
  });
  await g.close();
  fs.mkdirSync(o.out, { recursive: true });
  const R = {}, judge = (name, x, sr, role) => {
    if (!x || !x.length) { rep.find('low', 'hum-missing', name + ': not found'); return; }
    const a = analyse(Float32Array.from(x), sr); R[name] = Object.assign({ role }, a); wav(path.join(o.out, name + '.wav'), Float32Array.from(x), sr);
    const why = whir(a);
    if (why) rep.find('high', 'hum-whir', name + ' (' + role + ') sounds like a hum or a fan: ' + why, { where: name, numbers: a });
    else rep.find('info', 'hum-ok', name + ': spread ' + a.spread + ', strongest tone ' + a.tonalDb + ' dB at ' + a.toneHz + ' Hz', { where: name, numbers: a });
  };
  if (bufs.murmurGain > 0) judge('murmur', bufs.murmur && bufs.murmur.x, bufs.murmur && bufs.murmur.sr, 'the gallery\'s murmur loop');
  else rep.find('info', 'hum-off', 'the gallery murmur loop is not played (FEEL.sound.crowd.murmur 0)');
  judge('breeze', bufs.breeze && bufs.breeze.x, bufs.breeze && bufs.breeze.sr, 'the wind recording');
  judge('birdBed', bufs.birdBed && bufs.birdBed.x, bufs.birdBed && bufs.birdBed.sr, 'the far birds recording');
  judge('gust', live.gust, live.sr, 'the gusts (synthesized)');
  judge('roar', live.roar, live.sr, 'the sea\'s far roar (synthesized)');
  // level in play: the murmur's share of Augusta's course sound, against the strike
  const q = analyse(Float32Array.from(live.courseQuiet), live.sr), c = analyse(Float32Array.from(live.courseCrowd), live.sr);
  wav(path.join(o.out, 'augusta-course-with-crowd.wav'), Float32Array.from(live.courseCrowd), live.sr);
  const crowdOnly = 10 * Math.log10(Math.max(1e-12, Math.pow(10, c.dbfs / 10) - Math.pow(10, q.dbfs / 10))), strikeDb = 20 * Math.log10(live.strikePeak || 1e-9);
  R.augusta = { courseDb: q.dbfs, withCrowdDb: c.dbfs, crowdDb: K.r1(crowdOnly), strikePeakDb: K.r1(strikeDb), withCrowd: c };
  if (crowdOnly > -30 || crowdOnly > strikeDb - 12) rep.find('high', 'hum-too-loud', 'the gallery murmur at Augusta plays at ' + K.r1(crowdOnly) + ' dBFS, loud for a bed under play (over -30, or within 12 dB of a driver strike at ' + K.r1(strikeDb) + ')', { where: 'augusta', numbers: R.augusta });
  if (crowdOnly > q.dbfs - 6 && whir(c)) rep.find('high', 'hum-whir', 'Augusta with its gallery: ' + whir(c), { where: 'augusta', numbers: c });
  rep.metric('loops', R);
  console.log(JSON.stringify(R, (k, v) => (k === 'withCrowd' ? undefined : v)));
}
(async () => { try { await main(); } catch (e) { rep.error(e); console.error(e); } const r = rep.write(); process.exitCode = r.counts.high || r.errors.length ? 1 : 0; })();
