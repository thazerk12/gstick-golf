  /* =================== audio =================== */
  const Snd = (function () {
    let ctx = null, master = null, noise = null, on = save.settings.sound, initErr = null;
    function init() {
      if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
      try {
        ctx = new (window.AudioContext || window.webkitAudioContext)();
        master = ctx.createGain(); master.gain.value = on ? 0.8 : 0; master.connect(ctx.destination);
        noise = makeNoise(ctx);
        warm();
        crowdSynth(); crowdReady();   // round 17
        try { kitInit(); } catch (e) { initErr = String(e && e.stack || e); }   // round 30: the course's sounds (birds by region, wind, sea), the menus' sounds, the roll
      } catch (e) { ctx = null; initErr = String(e && e.stack || e); }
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
      q.buffer = L[i].buf; q.playbackRate.value = 1 + (Math.random() * 2 - 1) * FEEL.sound.vary; g.gain.value = gain;
      // round 30: no two hits quite alike: each take through a gentle peak or dip somewhere in its body (+-eq dB)
      const E2 = FEEL.sound.eq; if (E2 && E2.db > 0) { const f = c.createBiquadFilter(); f.type = 'peaking'; f.frequency.value = E2.f0 * Math.pow(E2.f1 / E2.f0, Math.random()); f.Q.value = 1.1; f.gain.value = (Math.random() * 2 - 1) * E2.db; q.connect(f); f.connect(g); } else q.connect(g);
      g.connect(out); q.start(t, L[i].at);
    }
    function play(name, amt) {
      if (!ctx || !on) return;
      amt = amt == null ? 1 : amt;
      const t = ctx.currentTime;
      switch (name) {
        case 'rattle': case 'cup': case 'canopy': case 'trunk': case 'pin': case 'lip': case 'water': fxVoice(ctx, master, t, name, amt); break;
        // round 30: the menus' sounds are mallets and a soft tap, not beeps (F-046); on the course nothing musical plays
        case 'chime': case 'fanfare': case 'sad': if (KIT.ui[name]) kitPlay(KIT.ui[name], master, FEEL.sound.ui[name], 0, 1); break;
        case 'tick': if (KIT.ui.tick) kitPlay(pick(KIT.ui.tick, 'tick'), master, FEEL.sound.ui.tick, 0, 1 + (Math.random() * 2 - 1) * 0.03); break;
        case 'honk': if (KIT.geese) kitPlay(pick(KIT.geese, 'geese'), AMB.dry || master, FEEL.sound.amb.geese * amt, (Math.random() * 2 - 1) * 0.6, 1, AMB.wet, 0.25); break;   // a few geese going over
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
    function setWind(w, key) { AMB.wind = w || 0; if (key) AMB.key = key; if (ctx) ambRegion(key); }   // key: tests and the preview choose a course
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
        () => make('clap2', norm(room(claps(3.0, 22, 3.9, 0.2, 1.1)), 0.9)),   // round 30: a second take of the common ones
        () => make('applause2', norm(room(claps(5.0, 64, 4.8, 0.2, 1.8)), 0.9)),
        () => make('aww2', norm(room(voices(1.7, 24, [700, 1080], [560, 830], (u) => 1.25 - 0.4 * u, 0.3)), 0.85)),
        () => make('ooh2', norm(room(voices(2.0, 26, [400, 960], [310, 880], (u) => 0.9 + 0.45 * u, 0.24)), 0.85)),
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
    }
    // a crowd clip: gain 0..1, lp: a low-pass in Hz (far away), rise: s to ramp up over (the "ooh" that follows the ball)
    function crowd(name, gain, lp, rise) {
      if (!ctx || !on || !crowdG || !crowdBufs[name] || !(gain > 0)) return null;
      const t = ctx.currentTime, q = ctx.createBufferSource(), g = ctx.createGain();
      const two = !!crowdBufs[name + '2'], k2 = two && (last['crowd' + name] === 1 ? false : last['crowd' + name] === 2 ? true : Math.random() < 0.5); last['crowd' + name] = k2 ? 2 : 1;   // never the same take twice running
      q.buffer = k2 ? crowdBufs[name + '2'] : crowdBufs[name]; q.playbackRate.value = 1 + (Math.random() * 2 - 1) * 0.04;
      if (rise) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + rise); } else g.gain.value = gain;
      let tail = g;
      if (lp) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; g.connect(f); tail = f; }
      q.connect(g); tail.connect(crowdG); q.start(t);
      return { stop: (s) => { const t1 = ctx.currentTime; g.gain.setTargetAtTime(0.0001, t1, s || 0.15); q.stop(t1 + (s || 0.15) * 6); } };
    }
    function crowdBed(gain, tau) { if (crowdBedG && ctx) crowdBedG.gain.setTargetAtTime(Math.max(0, gain), ctx.currentTime, tau || 0.4); }

    // ======== round 30: the course's sounds (F-046: "the noises of the birds get way too repetitive... a whole noise upgrade")
    // Before: one 24 s recording of New Jersey birds, looped on every course; one 20 s breeze loop. Now each course has its region's
    // birds (SoundKit.REGIONS), made by the game: individual birds at their own place left or right and near or far, each singing
    // a bout of songs and then going quiet, others arriving; gulls, crows and hawks crossing the sky; a soft outdoor space round
    // the far ones; the sea on the coast; gusts that follow the hole's wind; and the old recordings played in random stretches
    // (never the same 24 s twice). All of it is quiet during the swing's start and stops in the menus.
    const KIT = { ui: {}, geese: null, partners: null }, AMB = { key: null, reg: null, bank: {}, building: 0, st: {}, wind: 0, dry: null, wet: null, bus: null, lvl: 0, count: {}, force: null };
    const KSR = 24000, pick = (L, k) => { let i = Math.floor(Math.random() * L.length); if (L.length > 1 && i === last['kit' + k]) i = (i + 1) % L.length; last['kit' + k] = i; return L[i]; };
    const toBuf = (d, sr) => { const b = ctx.createBuffer(1, d.length, sr); b.getChannelData(0).set(d); return b; };
    // play a kit buffer: gain, pan (-1..1), rate; wet: a send to the outdoor space at share `w`; lp: a low-pass (Hz, far away); sweep: pan moves by this over the sound
    function kitPlay(buf, out, gain, pan, rate, wet, w, lp, sweep, at) {
      if (!ctx || !buf || !(gain > 0)) return;
      const t = at || ctx.currentTime, q = ctx.createBufferSource(), g = ctx.createGain(); q.buffer = buf; q.playbackRate.value = rate || 1; g.gain.value = gain;
      let n = q; if (lp && lp < 11000) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; f.Q.value = 0.5; n.connect(f); n = f; }
      n.connect(g); let tail = g;
      if (ctx.createStereoPanner && (pan || sweep)) { const p = ctx.createStereoPanner(); p.pan.setValueAtTime(clamp(pan || 0, -1, 1), t); if (sweep) p.pan.linearRampToValueAtTime(clamp((pan || 0) + sweep, -1, 1), t + buf.duration / (rate || 1)); g.connect(p); tail = p; }
      tail.connect(out); if (wet && w > 0) { const s2 = ctx.createGain(); s2.gain.value = w; tail.connect(s2); s2.connect(wet); }
      q.start(t);
    }
    function kitInit() {
      const K = SoundKit, A = AMB;
      for (const n of ['chime', 'fanfare', 'sad']) KIT.ui[n] = toBuf(K.ui(n, KSR, 30), KSR);
      KIT.ui.tick = [1, 2, 3].map((i) => toBuf(K.ui('tick', 44100, 40 + i), 44100));
      setTimeout(() => { if (!ctx) return; KIT.geese = [1, 2, 3].map((i) => toBuf(K.geese(KSR, 50 + i), KSR)); KIT.partners = [1, 2, 3].map((i) => toBuf(K.partners(22050, 60 + i), 22050)); }, 400);
      A.bus = ctx.createGain(); A.bus.gain.value = 0; A.bus.connect(master);
      A.dry = ctx.createGain(); A.dry.connect(A.bus);
      const ir = K.airIR(ctx.sampleRate, K.rng(77)), ib = ctx.createBuffer(2, ir[0].length, ctx.sampleRate);   // a convolver's buffer must be at the context's rate
      ib.getChannelData(0).set(ir[0]); ib.getChannelData(1).set(ir[1]);
      A.wet = ctx.createConvolver(); A.wet.normalize = false; A.wet.buffer = ib; const wg = ctx.createGain(); wg.gain.value = FEEL.sound.amb.space; A.wet.connect(wg); wg.connect(A.bus);
      A.bedG = ctx.createGain(); A.bedG.gain.value = 0; A.bedG.connect(A.bus);
      A.windG = ctx.createGain(); A.windG.gain.value = 0; A.windG.connect(A.bus);
      // the sea: two swells left and right over a steady far roar; gusts: noise through a band that wanders
      const chain = (type, f, q, pan) => { const src = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), g = ctx.createGain(); src.buffer = A.pink; src.loop = true; src.playbackRate.value = 0.9 + Math.random() * 0.2; fl.type = type; fl.frequency.value = f; fl.Q.value = q; g.gain.value = 0; src.connect(fl); fl.connect(g); let t2 = g; if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); t2 = p; } t2.connect(A.bus); src.start(0, Math.random() * 5); return { fl, g }; };
      A.pink = (() => { const n = ctx.sampleRate * 7, b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0), r = E.mulberry32(0x5ea); let b0 = 0, b1 = 0, b2 = 0; for (let i = 0; i < n; i++) { const w = r() * 2 - 1; b0 = 0.997 * b0 + w * 0.03; b1 = 0.985 * b1 + w * 0.05; b2 = 0.9 * b2 + w * 0.1; d[i] = (b0 + b1 + b2) * 0.9; } const X = ctx.sampleRate; for (let i = 0; i < X; i++) { const u = i / X; d[i] = d[i] * u + d[n - X + i] * (1 - u); } return b; })();
      A.waves = [chain('lowpass', 400, 0.4, -0.45), chain('lowpass', 400, 0.4, 0.5)]; A.roar = chain('lowpass', 320, 0.3, 0); A.gust = chain('bandpass', 450, 0.7, 0.15);
      A.waveT = [0, 0]; A.gustT = 0; A.set = {}; A.grain = { bed: 0, wind: 0, murmur: 0 };
      setInterval(ambTick, 200);
      ambRegion();
    }
    // a new course: its region's birds (made a species at a time in small jobs), its sea, its wind
    function ambRegion(force) {
      const A = AMB; if (!ctx || !A.bus) return;
      const key = force || (typeof G !== 'undefined' && G.hole && G.hole.courseKey) || A.key; if (!key) return;
      const name = SoundKit.regionName(key), reg = SoundKit.region(key);
      if (name !== A.name) {
        A.name = name; A.reg = reg; A.st = {}; A.bank = {}; const job = ++A.building, todo = reg.birds.map((b) => b.n), V = FEEL.sound.amb.variants;
        const seed = (n) => (n.length * 7919 + n.charCodeAt(0) * 131 + (Math.random() * 1e6 | 0)) >>> 0;
        const W = birdWorker();
        if (W) for (const n of todo) W.postMessage({ job, n, sr: KSR, seed: seed(n), count: V });
        else {   // no worker: one song at a time on the main thread, never while a swing or a shot is under way
          let n = null, R = null, k = 0, got = [];
          const next = () => { if (job !== A.building) return;
            const m = typeof G !== 'undefined' ? G.mode : 'menu'; if (m === 'swing' || m === 'impact' || m === 'flight') { setTimeout(next, 300); return; }
            if (!n) { if (!todo.length) return; n = todo.shift(); R = SoundKit.rng(seed(n)); k = 0; got = []; }
            try { got.push(toBuf(n === 'woodpecker' ? SoundKit.birds(n, KSR, (R() * 1e9) >>> 0, 1)[0] : SoundKit.song(KSR, SoundKit.SP[n](R), R), KSR)); } catch (e) { /* that song stays unsung */ }
            if (++k >= V) { A.bank[n] = got; n = null; } setTimeout(next, 40); };
          setTimeout(next, 40);
        }
      }
      A.key = key;
    }
    // the birds' songs are made in a Web Worker (SoundKitMake's own source), so a new course never stalls a frame
    function birdWorker() {
      const A = AMB; if (A.worker !== undefined) return A.worker;
      try {
        const src = 'const K = (' + SoundKitMake.toString() + ')();\nonmessage = (e) => { const d = e.data; let L = []; try { L = K.birds(d.n, d.sr, d.seed, d.count); } catch (x) { /* none */ } postMessage({ job: d.job, n: d.n, sr: d.sr, L }, L.map((x) => x.buffer)); };';
        const W = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
        W.onmessage = (e) => { const d = e.data; if (d.job === A.building && ctx && d.L.length) A.bank[d.n] = d.L.map((x) => toBuf(x, d.sr)); };
        W.onerror = () => { A.worker = null; if (A.name) { A.name = null; ambRegion(); } };   // workers refused: make them here instead
        A.worker = W;
      } catch (e) { A.worker = null; }
      return A.worker;
    }
    // the next stretch of a recording: a random place in it, faded in and out, a touch of pan and pitch, overlapping the last
    function grain(kind, buf, out, seg0, seg1, xf, from, to) {
      const A = AMB, t = ctx.currentTime; if (A.grain[kind] > t + 0.4 || !buf) return;
      const at = Math.max(t + 0.05, A.grain[kind]), seg = seg0 + (seg1 - seg0) * Math.random(), q = ctx.createBufferSource(), g = ctx.createGain();
      const lo = from || 0.2, hi = (to || buf.duration - 0.2) - seg; if (hi <= lo) return;
      q.buffer = buf; q.playbackRate.value = 1 + (Math.random() * 2 - 1) * 0.025;
      g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(1, at + xf); g.gain.setValueAtTime(1, at + seg - xf); g.gain.linearRampToValueAtTime(0.0001, at + seg);
      q.connect(g); let tail = g; if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = (Math.random() * 2 - 1) * 0.35; g.connect(p); tail = p; }
      tail.connect(out); q.start(at, lo + Math.random() * (hi - lo)); q.stop(at + seg + 0.05);
      A.grain[kind] = at + seg - xf;
    }
    function ambTick() {
      const A = AMB; if (!ctx || !A.bus) return;
      const t = ctx.currentTime, M = FEEL.sound.amb, mode = typeof G !== 'undefined' ? G.mode : 'menu', reg = A.reg;
      const live = on && !!reg && !document.hidden && !(typeof G !== 'undefined' && G.paused);
      const lvl = A.force != null ? A.force : !live ? 0 : mode === 'menu' ? M.menu : mode === 'card' || mode === 'cut' ? 0.7 : 1;
      if (Math.abs(lvl - A.lvl) > 0.01) { A.bus.gain.setTargetAtTime(lvl, t, lvl > A.lvl ? 1.2 : 0.4); A.lvl = lvl; }
      if (rollN && rollN.v && (!live || (typeof G !== 'undefined' && G.mode !== 'flight'))) roll(0, 0);   // no roll left hissing under a pause or a hidden page
      if (!live) return;
      if (crowdBedG && crowdBufs.murmur && crowdBedG.gain.value > 0.001) grain('murmur', crowdBufs.murmur, crowdBedG, 2.5, 5, 0.8);   // the gallery's murmur, never the same 10 s twice
      const w = A.wind, R0 = recs.breeze && recs.breeze[0], RB = recs.birds && recs.birds[0];
      const set = (k, p, v, tau) => { if (A.set[k] === v) return; A.set[k] = v; p.setTargetAtTime(v, t, tau); };   // only on a change
      set('wind', A.windG.gain, Math.min(M.breeze.max, M.breeze.base + w * M.breeze.perWind) * reg.gust, 0.8);
      if (R0) grain('wind', R0.buf, A.windG, 5, 9, 1.8);
      set('bed', A.bedG.gain, M.bed * reg.bed, 0.8);
      if (RB && reg.bed) grain('bed', RB.buf, A.bedG, 3, 7, 1.2);
      // gusts: the band wanders, and the level swells now and then with the wind
      if (t > A.gustT) { const W = M.gust, k = W.base + w * W.perWind; A.gustT = t + 1.5 + Math.random() * 4; A.gust.g.gain.setTargetAtTime(k * reg.gust * (0.4 + Math.random() * (Math.random() < 0.25 ? 1.6 : 0.8)), t, 1.2); A.gust.fl.frequency.setTargetAtTime(250 + Math.random() * 500, t, 1.5); }
      // the sea: each side's next wave builds, breaks and washes out
      set('roar', A.roar.g.gain, M.surf.roar * reg.surf, 1);
      if (!reg.surf) for (let i = 0; i < 2; i++) if (A.set['wave' + i] !== 0) { const g = A.waves[i].g.gain; A.set['wave' + i] = 0; g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.setTargetAtTime(0, t, 0.8); }   // inland: the last coast's waves die away (their own ramps cancelled first)
      else for (let i = 0; i < 2; i++) A.set['wave' + i] = null;
      for (let i = 0; i < 2 && reg.surf; i++) if (t > A.waveT[i]) {
        const S2 = M.surf, up = 1.4 + Math.random() * 1.4, down = 2.5 + Math.random() * 3, pk = S2.wave * reg.surf * (0.6 + Math.random() * 0.5), fl = A.waves[i].fl.frequency, g = A.waves[i].g.gain;
        g.cancelScheduledValues(t); g.setValueAtTime(Math.max(0.0001, g.value), t); g.linearRampToValueAtTime(pk, t + up); g.exponentialRampToValueAtTime(pk * 0.12, t + up + down);
        fl.cancelScheduledValues(t); fl.setValueAtTime(Math.max(200, fl.value), t); fl.linearRampToValueAtTime(900 + Math.random() * 700, t + up); fl.exponentialRampToValueAtTime(320, t + up + down);
        A.waveT[i] = t + up + down * (0.6 + Math.random() * 0.5) + Math.random() * 3;
      }
      // the birds: plan the next half second; nobody starts singing as the swing starts
      const bank = A.bank, quiet = mode === 'swing' || mode === 'impact';
      const ev = SoundKit.plan(reg, A.st, t + 0.1, t + 0.5, Math.random, (n, v) => (bank[n] && bank[n][v] ? bank[n][v].duration : 2.5), (n) => (bank[n] ? bank[n].length : 1), M.spread);
      for (const e of ev) {
        const L = bank[e.name]; if (!L || !L[e.v] || quiet) continue;
        const near = clamp(M.near / Math.max(e.dist, 1), M.far, 1), lp = 14000 * Math.pow(25 / Math.max(e.dist, 25), 0.7);
        A.count[e.name] = (A.count[e.name] || 0) + 1;
        kitPlay(L[e.v], A.dry, M.birds * e.gain * near, e.pan, e.rate, A.wet, M.wet0 + M.wet1 * clamp(e.dist / 150, 0, 1), lp, e.sweep, e.t);
      }
    }
    // ---- the ball rolling: a soft grassy hiss under a putt (and a little on the fairway), louder and brighter as it runs
    let rollN = null;
    function roll(speed, surf) {
      if (!ctx || !on) return;
      if (!rollN) { const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noise; s.loop = true; f.type = 'bandpass'; f.Q.value = 0.9; f.frequency.value = 900; g.gain.value = 0; s.connect(f); f.connect(g); g.connect(master); s.start(); rollN = { f, g, v: 0 }; }
      const RL = FEEL.sound.roll, k = surf === S.GREEN || surf === S.FRINGE ? RL.green : surf === S.FAIRWAY || surf === S.TEE ? RL.fairway : 0;
      const u = clamp(speed / RL.vFull, 0, 1), v = k * Math.pow(u, 1.4), t = ctx.currentTime;
      if (Math.abs(v - rollN.v) > 0.0005) { rollN.g.gain.setTargetAtTime(v, t, 0.05); rollN.v = v; }
      if (v > 0) rollN.f.frequency.setTargetAtTime((surf === S.GREEN || surf === S.FRINGE ? 600 : 1500) + 900 * u, t, 0.08);
    }

    // ---- round 30 (F-047): the ball into the cup. Taylor: the synthesized drop "sounds like silverware... it just needs to be a ball
    // falling into a cup". So it is a real one: AGFX's recording of a ball dropped into a cup (freesound 20428, CC BY 4.0, SOUNDS.md),
    // the whole drop and its rattle as one take, its first knock placed on the audio clock at the moment the ball meets the bottom
    // (part 14 works the drop out in advance: hits [[ms after now, 'wall' | 'bottom' | 'pole', speed m/s]]).
    // A slow drop (straight down, no knock on the wall) plays it softer and lets the rattle die sooner; a firm one plays it all. Knocks on the wall before the bottom (a
    // firm putt into the back of the cup) are the old cup take, at most one per gap; the flagstick keeps its own clank.
    // Returns false when it isn't used (switched off, no recording, no sound): the caller then plays the old sounds per contact.
    function cupDrop(hits) {
      const C = FEEL.sound.cupDrop, L = recs.drop;
      if (!ctx || !on || !C.on || !L || !L[0] || !hits || !hits.length) return false;
      const t0 = ctx.currentTime + 0.01, bi = hits.findIndex((h) => h[1] === 'bottom'), first = bi >= 0 ? hits[bi] : hits.find((h) => h[1] !== 'pole');
      let lastT = -1, wallV = 0;   // wallV: the hardest knock before the bottom (wall or flagstick)
      for (let i = 0; i < hits.length; i++) {
        const [ms, kind, v] = hits[i], t = t0 + ms / 1000;
        if (kind === 'pole') { rec(ctx, master, t, 'pin', FEEL.sound.pin.gain * C.pole * clamp(v / 1.2, 0.3, 1)); if (bi < 0 || i < bi) wallV = Math.max(wallV, v); continue; }
        if (bi >= 0 && i >= bi) continue;
        wallV = Math.max(wallV, v);
        if (kind === 'wall' && v > C.wallMin && t - lastT >= C.gap) { rec(ctx, master, t, 'cup', FEEL.sound.cup.gain * C.wall * clamp(v / C.vRef, 0.3, 1)); lastT = t; }
      }
      if (!first) return true;
      // every drop meets the bottom at ~1.4 m/s; how hard it came in shows at the wall
      const firm = bi >= 0 ? clamp(wallV / C.wallFull, 0, 1) : clamp(first[2] / C.vRef, 0, 1), soft = C.soft + (1 - C.soft) * firm, t = t0 + first[0] / 1000;
      const b = L[0], q = ctx.createBufferSource(), g = ctx.createGain(); q.buffer = b.buf; q.playbackRate.value = 1 + (Math.random() * 2 - 1) * 0.03;
      const len = (C.tail0 + (C.tail1 - C.tail0) * firm) / q.playbackRate.value, at = Math.max(ctx.currentTime, t - 0.002);
      g.gain.setValueAtTime(C.gain * soft, at); g.gain.setValueAtTime(C.gain * soft, at + len); g.gain.setTargetAtTime(0.0001, at + len, 0.12);
      q.connect(g); g.connect(master); q.start(at, b.at); q.stop(at + len + 0.8);
      return true;
    }
    // the playing partners clapping (a holed putt with no gallery round the green)
    function partners(gain) { if (ctx && on && KIT.partners) kitPlay(pick(KIT.partners, 'partners'), master, FEEL.sound.crowd.partners * (gain == null ? 1 : gain), (Math.random() * 2 - 1) * 0.3, 1 + (Math.random() * 2 - 1) * 0.04, AMB.wet, 0.3); }
    return { recs, ready, init, play, land, setWind, setOn, impact, renderInto, whooshStart, whooshSet, whooshStop, warm, crowd, crowdBed, crowdSynth, crowdBufs, roll, partners, cupDrop, amb: AMB, kit: KIT, ctx: () => ctx, out: () => master, err: () => initErr, whoosh: () => (wh ? { gain: wh.gain, speed: wh.speed, power: wh.power } : null) };
  })();

