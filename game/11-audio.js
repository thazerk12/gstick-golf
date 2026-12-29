  /* =================== audio =================== */
  const Snd = (function () {
    let ctx = null, master = null, noise = null, windG = null, birdG = null, on = save.settings.sound;
    function init() {
      if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
      try {
        ctx = new (window.AudioContext || window.webkitAudioContext)();
        master = ctx.createGain(); master.gain.value = on ? 0.8 : 0; master.connect(ctx.destination);
        noise = makeNoise(ctx);
        const loop = (name) => {   // the background: a recording that runs into itself
          const g = ctx.createGain(); g.gain.value = 0; g.connect(master);
          ready.then(() => { const b = recs[name] && recs[name][0]; if (!b) return; const q = ctx.createBufferSource(), L = GolfSounds[name + 'Loop']; q.buffer = b.buf; q.loop = true; q.loopStart = L[0]; q.loopEnd = L[1]; q.connect(g); q.start(0, L[0]); });
          return g;
        };
        windG = loop('breeze'); birdG = loop('birds');
        warm();
        crowdSynth(); crowdReady();   // round 17
      } catch (e) { ctx = null; }
    }
    // the recordings, decoded once at load. at: where the hit starts (MP3 decoders add a few ms in front, and not all the same)
    const recs = {}, last = {};
    const ready = (() => {
      const GS = window.GolfSounds, OC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
      if (!GS || !OC) return Promise.resolve();
      const c = new OC(1, 1, 44100), jobs = [];
      for (const k in GS) if (typeof GS[k][0] === 'string') GS[k].forEach((b64, i) => {
        const s = atob(b64), a = new Uint8Array(s.length); for (let j = 0; j < a.length; j++) a[j] = s.charCodeAt(j);
        jobs.push(new Promise((ok) => { const done = (buf) => { if (buf) { const d = buf.getChannelData(0); let m = 0, n = 0; for (let j = 0; j < d.length; j++) m = Math.max(m, Math.abs(d[j])); while (n < d.length && Math.abs(d[n]) < m * 0.02) n++; (recs[k] = recs[k] || [])[i] = { buf, at: Math.max(0, n / buf.sampleRate - 0.0005) }; } ok(); };
          const p = c.decodeAudioData(a.buffer, done, () => done(null)); if (p && p.catch) p.catch(() => {}); }));
      });
      return Promise.all(jobs);
    })();
    function rec(c, out, t, name, gain) {
      const L = recs[name]; if (!L || !L.length || gain <= 0) return;
      let i = Math.floor(Math.random() * L.length); if (L.length > 1 && i === last[name]) i = (i + 1) % L.length; last[name] = i;   // never the same take twice running
      const q = c.createBufferSource(), g = c.createGain(); if (!L[i]) return;
      q.buffer = L[i].buf; q.playbackRate.value = 1 + (Math.random() * 2 - 1) * FEEL.sound.vary; g.gain.value = gain; q.connect(g); g.connect(out); q.start(t, L[i].at);
    }
    function env(g, t, a, peak, dec) {
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t + a);
      g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec);
    }
    function tone(t, f0, f1, dur, peak, type) {
      const o = ctx.createOscillator(); o.type = type || 'sine'; o.frequency.setValueAtTime(f0, t);
      if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
      const g = ctx.createGain(); o.connect(g); g.connect(master); env(g, t, 0.004, peak, dur);
      o.start(t); o.stop(t + dur + 0.05);
    }
    function play(name, amt) {
      if (!ctx || !on) return;
      amt = amt == null ? 1 : amt;
      const t = ctx.currentTime;
      switch (name) {
        case 'rattle': case 'cup': case 'canopy': case 'trunk': case 'pin': case 'lip': case 'water': fxVoice(ctx, master, t, name, amt); break;
        case 'chime': [523, 659, 784, 1047].forEach((f, i) => tone(t + i * 0.09, f, 0, 0.35, 0.14, 'sine')); break;
        case 'fanfare': [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => tone(t + i * 0.08, f, 0, 0.55, 0.13, 'triangle')); break;
        case 'sad': [392, 330, 262].forEach((f, i) => tone(t + i * 0.14, f, 0, 0.3, 0.09, 'sine')); break;
        case 'tick': tone(t, 1900, 0, 0.025, 0.04, 'sine'); break;
        case 'honk': for (let k = 0; k < 4; k++) {   // round 18: Canada geese taking off: short nasal honks
          const tt = t + k * 0.21 + Math.random() * 0.06, f = 330 + Math.random() * 70, o = ctx.createOscillator(), bp = ctx.createBiquadFilter(), g = ctx.createGain();
          o.type = 'sawtooth'; o.frequency.setValueAtTime(f, tt); o.frequency.exponentialRampToValueAtTime(f * 0.8, tt + 0.15);
          bp.type = 'bandpass'; bp.frequency.value = 1150; bp.Q.value = 2.2; o.connect(bp); bp.connect(g); g.connect(master); env(g, tt, 0.012, 0.055 * amt, 0.16); o.start(tt); o.stop(tt + 0.25);
        } break;
      }
    }
    function landInto(c, out, t, surf, amt) {
      const L = FEEL.sound.land, a = L.min + (1 - L.min) * clamp(amt, 0, 1);
      if (surf === S.SAND) rec(c, out, t, 'sand', L.sand * a);
      else if (surf === S.GREEN || surf === S.FRINGE) rec(c, out, t, 'green', L.green * a);
      else if (surf === S.ROUGH || surf === S.OB) { rec(c, out, t, 'green', L.under * a); rec(c, out, t, 'swish', L.swish * a); }
      else if (surf !== S.WATER) rec(c, out, t, 'fairway', L.fairway * a);
    }
    function land(surf, amt) { if (ctx && on) landInto(ctx, master, ctx.currentTime, surf, amt); }
    function setWind(w) {
      if (!windG || !ctx) return; const B = FEEL.sound.breeze, t = ctx.currentTime;
      windG.gain.setTargetAtTime(Math.min(B.max, B.base + w * B.perWind), t, 0.6); birdG.gain.setTargetAtTime(FEEL.sound.birds, t, 0.6);
    }
    function setOn(v) { on = v; if (master) master.gain.value = v ? 0.8 : 0; }

    function makeNoise(c) { const len = Math.floor(c.sampleRate * 2), b = c.createBuffer(1, len, c.sampleRate), d = b.getChannelData(0), r = E.mulberry32(0x5eed); for (let i = 0; i < len; i++) d[i] = r() * 2 - 1; return b; }
    // kind: 'driver' | 'wood' | 'iron' | 'wedge' | 'putt'; lie: S.*; amt: 0..1 strike size (putts: stroke length)
    function voice(c, out, t, kind, lie, amt) {
      const V = FEEL.sound, v = V[kind], g = v.gain * (v.min + (1 - v.min) * clamp(amt, 0, 1));
      const sand = kind !== 'putt' && lie === S.SAND, rough = kind !== 'putt' && lie === S.ROUGH;
      rec(c, out, t, kind, g * (sand ? V.bunker.club : rough ? V.rough.club : 1));
      if (sand) rec(c, out, t, 'sand', V.bunker.sand * (0.35 + 0.65 * amt));
      if (rough) rec(c, out, t, 'swish', V.rough.swish * (0.35 + 0.65 * amt));
    }
    function impact(kind, lie, amt) { if (!ctx || !on) return; voice(ctx, master, ctx.currentTime, kind, lie, amt); }
    function fxVoice(c, out, t, kind, amt) { const v = FEEL.sound[kind], a = clamp(amt == null ? 1 : amt, 0, 1); rec(c, out, t, kind, v.gain * (v.min + (1 - v.min) * a)); }
    // tests: render a voice into another context (an OfflineAudioContext), by default at t = 0.01 s
    function renderInto(c, kind, lie, amt, pw, t, dest) {
      const out = dest || c.destination, t0 = t == null ? 0.01 : t;
      if (kind === 'land') landInto(c, out, t0, lie, amt);
      else if (/^(canopy|trunk|cup|rattle|pin|lip|water)$/.test(kind)) fxVoice(c, out, t0, kind, amt);
      else voice(c, out, t0, kind, lie, amt);
    }

    // ---- swing whoosh: starts at the club's reversal, follows club speed (rising to impact), falls through the follow-through
    let wh = null;
    function whooshStart(power) {
      whooshStop();
      if (!ctx || !on) return;
      const W = FEEL.sound.whoosh, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      s.buffer = noise; s.loop = true; f.type = 'bandpass'; f.Q.value = W.q; f.frequency.value = W.f0; g.gain.value = 0;
      s.connect(f); f.connect(g); g.connect(master); s.start(ctx.currentTime, Math.random() * 1.5);
      wh = { s, f, g, power, gain: 0, speed: 0 };
    }
    function whooshSet(speed, fade) {
      if (!wh) return;
      const W = FEEL.sound.whoosh, k = Math.min(1, speed / W.vRef), t = ctx.currentTime;
      wh.speed = speed; wh.gain = W.gain * Math.min(1, wh.power) * k * k * (fade == null ? 1 : fade);
      wh.g.gain.setTargetAtTime(wh.gain, t, W.tau); wh.f.frequency.setTargetAtTime(W.f0 + (W.f1 - W.f0) * k, t, W.tau);
    }
    function whooshStop() {
      if (!wh) return;
      const t = ctx.currentTime; wh.g.gain.setTargetAtTime(0, t, 0.04); wh.s.stop(t + 0.3); wh = null;
    }
    // first use of every voice costs a few ms (node setup, compiling the code paths); do it silently up front
    function warm() {
      if (!ctx) return;
      const sink = ctx.createGain(); sink.gain.value = 0; sink.connect(ctx.destination);
      const t = ctx.currentTime + 0.02;
      ready.then(() => { for (const k in recs) if (k !== 'birds' && k !== 'breeze') rec(ctx, sink, ctx.currentTime, k, 1); });
      const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noise; s.connect(f); f.connect(g); g.connect(sink);
      g.gain.setTargetAtTime(0, t, 0.01); f.frequency.setTargetAtTime(500, t, 0.01); s.start(t); s.stop(t + 0.05);
      setTimeout(() => sink.disconnect(), 1500);
    }
    // ---- round 17: the crowd. Made here, not recorded: freesound.org (where every other sound came from) could not be
    // reached from the round 17 build, so the gallery is synthesized once at load (FEEL.sound.crowd sets the mix). The
    // clips: clap, applause, cheer, groan, aww, ooh, aah, gasp, and the murmur bed (a loop). A later round can swap in
    // CC0 recordings (patrons SPEC section 5) through tools/sounds_gen.py without touching the callers
    const crowdBufs = {}, crowdRaw = {}; let crowdG = null, crowdBedG = null, crowdMade = false, crowdDone = false;
    // made in small jobs while the clubhouse menu is up (no audio context needed), turned into buffers once sound starts
    function crowdSynth() {
      if (crowdMade) return; crowdMade = true;
      const SR = 22050, R = E.mulberry32(0xc20d), rr = (a, b) => a + (b - a) * R();
      const buf = (sec) => new Float32Array(Math.floor(sec * SR));
      // a two-pole resonator (bandpass, unit peak) over a block, in place
      function reson(x, f, q, out, gain) {
        const w = 2 * Math.PI * f / SR, a = Math.sin(w) / (2 * q), b0 = a / (1 + a), a1 = -2 * Math.cos(w) / (1 + a), a2 = (1 - a) / (1 + a);
        let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
        for (let i = 0; i < x.length; i++) { const y = b0 * x[i] - b0 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x[i]; y2 = y1; y1 = y; out[i] += y * gain; }
      }
      function claps(sec, n, rate, envA, envD) {
        const o = buf(sec);
        for (let c = 0; c < n; c++) {
          const f = rr(900, 2600), q = rr(1.5, 3), per = 1 / (rate * rr(0.8, 1.2)), amp = rr(0.4, 1);
          let t = rr(0, 0.35) + rr(0, per);
          const stop = sec - envD * rr(0.3, 1);
          const one = new Float32Array(Math.floor(0.03 * SR)); for (let i = 0; i < one.length; i++) one[i] = (R() * 2 - 1) * Math.exp(-i / (0.004 * SR));
          const tmp = new Float32Array(one.length);
          while (t < stop) {
            tmp.fill(0); reson(one, f * rr(0.9, 1.1), q, tmp, 1);
            const s0 = Math.floor(t * SR), e = Math.min(1, t / envA) * (t > stop - envD ? Math.max(0, (stop - t) / envD) : 1);
            for (let i = 0; i < tmp.length && s0 + i < o.length; i++) o[s0 + i] += tmp[i] * amp * e;
            t += per * rr(0.85, 1.15);
          }
        }
        return o;
      }
      // a crowd of voices on one vowel glide (F1, F2 from v0 to v1), each with its own pitch, contour and start
      function voices(sec, n, v0, v1, contour, breath) {
        const o = buf(sec);
        for (let k = 0; k < n; k++) {
          const male = R() < 0.6, f0 = male ? rr(95, 140) : rr(180, 250), st = rr(0, 0.18), len = sec * rr(0.6, 0.95), amp = rr(0.5, 1);
          const L = Math.floor(len * SR), src = new Float32Array(L);
          let ph = 0; const vib = rr(4, 6), vibA = rr(0.01, 0.03);
          for (let i = 0; i < L; i++) {
            const u = i / L, f = f0 * contour(u) * (1 + vibA * Math.sin(2 * Math.PI * vib * i / SR)) * (1 + (R() - 0.5) * 0.02);
            ph += f / SR; if (ph >= 1) ph -= 1;
            const env = Math.min(1, u / 0.12) * Math.min(1, (1 - u) / 0.35);
            src[i] = ((ph * 2 - 1) * (1 - breath) + (R() * 2 - 1) * breath * 0.7) * env;
          }
          const tmp = new Float32Array(L), half = Math.floor(L / 2);
          // the vowel glides: two halves, each through its own formant pair, crossfaded
          const ff = (u) => [v0[0] + (v1[0] - v0[0]) * u, v0[1] + (v1[1] - v0[1]) * u];
          const a = ff(0.15), b = ff(0.85), sA = src.slice(0, Math.min(L, half + 2000)), sB = src.slice(Math.max(0, half - 2000));
          const tA = new Float32Array(sA.length), tB = new Float32Array(sB.length);
          reson(sA, a[0] * (male ? 1 : 1.15), 6, tA, 1); reson(sA, a[1] * (male ? 1 : 1.15), 9, tA, 0.6);
          reson(sB, b[0] * (male ? 1 : 1.15), 6, tB, 1); reson(sB, b[1] * (male ? 1 : 1.15), 9, tB, 0.6);
          for (let i = 0; i < L; i++) {
            const ia = i, ib = i - Math.max(0, half - 2000), x = clamp((i - (half - 2000)) / 4000, 0, 1);
            tmp[i] = (ia < tA.length ? tA[ia] : 0) * (1 - x) + (ib >= 0 && ib < tB.length ? tB[ib] : 0) * x;
          }
          const s0 = Math.floor(st * SR); for (let i = 0; i < L && s0 + i < o.length; i++) o[s0 + i] += tmp[i] * amp;
        }
        return o;
      }
      function room(x) {   // a little open-air space: two short echoes
        const o = new Float32Array(x.length), d1 = Math.floor(0.043 * SR), d2 = Math.floor(0.097 * SR);
        for (let i = 0; i < x.length; i++) o[i] = x[i] + (i >= d1 ? x[i - d1] * 0.22 : 0) + (i >= d2 ? x[i - d2] * 0.12 : 0);
        return o;
      }
      function norm(x, peak) { let m = 0; for (let i = 0; i < x.length; i++) m = Math.max(m, Math.abs(x[i])); const k = m > 0 ? peak / m : 0; for (let i = 0; i < x.length; i++) x[i] *= k; return x; }
      const mix = (a, b, kb) => { const o = new Float32Array(Math.max(a.length, b.length)); for (let i = 0; i < o.length; i++) o[i] = (a[i] || 0) + (b[i] || 0) * kb; return o; };
      const make = (name, data) => { crowdRaw[name] = data; };
      let vA = null;
      const jobs = [
        () => make('clap', norm(room(claps(3.4, 26, 3.6, 0.25, 1.2)), 0.9)),
        () => make('applause', norm(room(claps(4.6, 70, 5.2, 0.15, 1.6)), 0.9)),
        () => { vA = voices(3.2, 17, [530, 1840], [730, 1090], (u) => 1.25 + 0.45 * Math.sin(Math.PI * Math.min(1, u * 1.6)) - 0.25 * u, 0.25); },
        () => { vA = mix(vA, voices(3.2, 17, [530, 1840], [730, 1090], (u) => 1.25 + 0.45 * Math.sin(Math.PI * Math.min(1, u * 1.6)) - 0.25 * u, 0.25), 1); },
        () => { make('cheer', norm(room(mix(vA, claps(3.6, 50, 5.5, 0.2, 1.4), 0.5)), 0.95)); vA = null; },
        () => make('groan', norm(room(voices(1.9, 26, [570, 840], [500, 760], (u) => 1.05 - 0.3 * u, 0.3)), 0.8)),
        () => make('aww', norm(room(voices(1.6, 26, [730, 1090], [570, 840], (u) => 1.3 - 0.45 * u, 0.28)), 0.85)),
        () => make('ooh', norm(room(voices(1.9, 28, [380, 940], [300, 870], (u) => 0.95 + 0.4 * u, 0.22)), 0.85)),
        () => make('aah', norm(room(voices(1.7, 24, [700, 1150], [690, 1100], (u) => 1.2 - 0.25 * u, 0.3)), 0.8)),
        () => make('gasp', norm(room(voices(0.8, 22, [650, 1250], [700, 1100], (u) => 1.3 + 0.2 * u, 0.7)), 0.8)),
        () => {   // the murmur: many people talking low (short vowel blips), a 10 s loop crossfaded into itself
          const sec = 10.5, o = buf(sec), V = [[730, 1090], [530, 1840], [270, 2290], [570, 840], [300, 870], [660, 1720]];
          for (let k = 0; k < 18; k++) {
            const male = R() < 0.55, f0 = male ? rr(95, 135) : rr(175, 235); let t = rr(0, 1);
            while (t < sec - 0.3) {
              const d = rr(0.08, 0.26), L = Math.floor(d * SR), src = new Float32Array(L), v = V[Math.floor(R() * V.length)]; let ph = 0;
              for (let i = 0; i < L; i++) { const u = i / L; ph += f0 * (1 + 0.1 * Math.sin(u * 3)) / SR; if (ph >= 1) ph -= 1; src[i] = ((ph * 2 - 1) * 0.6 + (R() * 2 - 1) * 0.4) * Math.sin(Math.PI * u); }
              const tmp = new Float32Array(L); reson(src, v[0] * (male ? 1 : 1.15), 5, tmp, 1); reson(src, v[1] * (male ? 1 : 1.15), 8, tmp, 0.5);
              const s0 = Math.floor(t * SR), a = rr(0.3, 1); for (let i = 0; i < L && s0 + i < o.length; i++) o[s0 + i] += tmp[i] * a;
              t += d + (R() < 0.3 ? rr(0.3, 1.4) : rr(0.02, 0.12));
            }
          }
          const lp = new Float32Array(o.length); let y = 0; for (let i = 0; i < o.length; i++) { y += (o[i] - y) * 0.25; lp[i] = y; }
          const X = Math.floor(0.5 * SR), N = lp.length - X, loop = new Float32Array(N);
          for (let i = X; i < N; i++) loop[i] = lp[i];
          for (let i = 0; i < X; i++) loop[i] = lp[i] * (i / X) + lp[N + i] * (1 - i / X);
          make('murmur', norm(loop, 0.7));
        },
      ];
      const next = () => { const j = jobs.shift(); if (!j) { crowdDone = true; crowdReady(); return; } try { j(); } catch (e) { /* no crowd sound */ } setTimeout(next, 40); };
      setTimeout(next, 60);
    }
    function crowdReady() {
      if (!ctx || !crowdDone || crowdBedG) return;
      for (const k in crowdRaw) { const d = crowdRaw[k], b = ctx.createBuffer(1, d.length, 22050); b.getChannelData(0).set(d); crowdBufs[k] = b; }
      if (!crowdBufs.murmur) return;
      crowdG = ctx.createGain(); crowdG.gain.value = 1; crowdG.connect(master);
      crowdBedG = ctx.createGain(); crowdBedG.gain.value = 0; crowdBedG.connect(crowdG);
      const q = ctx.createBufferSource(); q.buffer = crowdBufs.murmur; q.loop = true; q.connect(crowdBedG); q.start(0, Math.random() * 8);
    }
    // a crowd clip: gain 0..1, lp: a low-pass in Hz (far away), rise: s to ramp up over (the "ooh" that follows the ball)
    function crowd(name, gain, lp, rise) {
      if (!ctx || !on || !crowdG || !crowdBufs[name] || !(gain > 0)) return null;
      const t = ctx.currentTime, q = ctx.createBufferSource(), g = ctx.createGain();
      q.buffer = crowdBufs[name]; q.playbackRate.value = 1 + (Math.random() * 2 - 1) * 0.04;
      if (rise) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + rise); } else g.gain.value = gain;
      let tail = g;
      if (lp) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; g.connect(f); tail = f; }
      q.connect(g); tail.connect(crowdG); q.start(t);
      return { stop: (s) => { const t1 = ctx.currentTime; g.gain.setTargetAtTime(0.0001, t1, s || 0.15); q.stop(t1 + (s || 0.15) * 6); } };
    }
    function crowdBed(gain, tau) { if (crowdBedG && ctx) crowdBedG.gain.setTargetAtTime(Math.max(0, gain), ctx.currentTime, tau || 0.4); }
    return { recs, ready, init, play, land, setWind, setOn, impact, renderInto, whooshStart, whooshSet, whooshStop, warm, crowd, crowdBed, crowdSynth, crowdBufs, whoosh: () => (wh ? { gain: wh.gain, speed: wh.speed, power: wh.power } : null) };
  })();

