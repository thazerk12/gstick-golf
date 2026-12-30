  /* =================== round 30: the sound kit =================== */
  // Everything here is made by the game itself (no recordings, nothing downloaded): birds by species, the sea, gusts, the menus'
  // taps and chimes, geese, the partners' claps. Pure functions over Float32Arrays (no audio context, no game state), so the round's
  // sound preview page runs this same code. Snd (part 11) turns the arrays into buffers and plays them.
  // The birds are drawn from real songs (rhythm, pitch range, how each note bends); a variant is one song of one bird.
  // SoundKitMake is kept as a function so part 11 can also run it in a Web Worker (the birds are made there, off the main thread)
  const SoundKitMake = function () {
    const TAU = Math.PI * 2;
    function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
    const lerp = (a, b, u) => a + (b - a) * u, cl = (v, a, b) => v < a ? a : v > b ? b : v;
    function norm(x, peak) { let m = 0; for (let i = 0; i < x.length; i++) m = Math.max(m, Math.abs(x[i])); const k = m > 0 ? peak / m : 0; for (let i = 0; i < x.length; i++) x[i] *= k; return x; }

    // ---- one syllable into out at s.t: a pitch contour s.f(u) (u 0..1 through the note), harmonics s.h, a smooth envelope,
    // rasp (s.rough: amplitude flutter at s.rr Hz, what makes a crow a crow), breath (s.noise: noise in a band round the pitch),
    // vibrato / trill (s.fm [rate Hz, depth share]), an amplitude shape s.ac(u), formants s.form [[Hz, width Hz, gain]...]
    function syl(out, sr, s, R) {
      const n = Math.floor(s.d * sr), i0 = Math.floor(s.t * sr), h = s.h || [1], att = s.att || 0.12, rel = s.rel || 0.25, amp = s.amp == null ? 1 : s.amp;
      let ph = R() * TAU, nz = 0, n1 = 0, n2 = 0, jit = 0; const rr = s.rr || 70 + R() * 50, fm = s.fm, form = s.form, bw = s.bw || 0.08;
      const nlp = Math.min(1, (s.nbw || 400) * TAU / sr);
      for (let i = 0; i < n && i0 + i < out.length; i++) {
        const u = i / n, t = i / sr;
        jit += ((R() * 2 - 1) * (s.jit || 0) - jit) * 0.02;
        let f = s.f(u) * (1 + jit); if (fm) f *= 1 + fm[1] * Math.sin(TAU * fm[0] * t);
        ph += TAU * f / sr;
        let v = 0;
        for (let k = 0; k < h.length; k++) {
          if (!h[k]) continue; const fk = f * (k + 1); if (fk > sr * 0.45) break;
          let w = h[k];
          if (form) { let g = 0.08; for (const q of form) { const d = (fk - q[0]) / q[1]; g += q[2] * Math.exp(-d * d); } w *= g; }
          v += w * Math.sin(ph * (k + 1));
        }
        if (s.noise) { n1 += ((R() * 2 - 1) - n1) * nlp; n2 += (n1 - n2) * nlp; nz += (n2 - nz) * nlp; v = v * (1 - s.noise) + nz * 9 * s.noise * Math.sin(ph * (s.nk || 1)); }   // three poles: a band, not a hiss
        if (s.rough) v *= 1 - s.rough * (0.5 + 0.5 * Math.sin(TAU * rr * t + jit * 40));
        const e = Math.sin(Math.PI / 2 * Math.min(1, u / att)) * Math.sin(Math.PI / 2 * Math.min(1, (1 - u) / rel)) * (s.ac ? s.ac(u) : 1);
        out[i0 + i] += v * e * amp;
      }
    }
    // a song: syllables laid end to end. Returns the array, peak 0.9, with 40 ms of quiet after
    function song(sr, syls, R) {
      let end = 0; for (const s of syls) end = Math.max(end, s.t + s.d);
      const out = new Float32Array(Math.ceil((end + 0.04) * sr));
      for (const s of syls) syl(out, sr, s, R);
      return norm(out, 0.9);
    }
    // pitch contours: straight, a bend (power curve), up-then-down, down-then-up
    const lin = (a, b, p) => (u) => a + (b - a) * (p ? Math.pow(u, p) : u);
    const hump = (a, b, c, at) => (u) => u < (at || 0.5) ? lerp(a, b, Math.sin(Math.PI / 2 * u / (at || 0.5))) : lerp(b, c, (u - (at || 0.5)) / (1 - (at || 0.5)));
    const rr = (R, a, b) => a + (b - a) * R(), ri = (R, a, b) => Math.floor(rr(R, a, b + 1));
    const WH = [1, 0.06, 0.02];   // a whistle: almost pure
    const HARSH = [1, 0.85, 0.75, 0.6, 0.5, 0.42, 0.33, 0.25, 0.18, 0.12, 0.08];

    // ---- the species. Each: (R) => syllables for one song. Pitches and timings from field guides' sonograms, roughly
    const SP = {
      // eastern US
      cardinal(R) {   // "cheer cheer cheer" downslurs, then often quick "birdy birdy" upslurs
        const S = [], k = rr(R, 0.9, 1.1); let t = 0;
        const n1 = ri(R, 3, 6), d1 = rr(R, 0.14, 0.2);
        for (let i = 0; i < n1; i++) { S.push({ t, d: d1, f: lin(3900 * k, 1900 * k, 0.6), h: WH, att: 0.05, rel: 0.4, amp: 1 - i * 0.04 }); t += d1 + rr(R, 0.07, 0.12); }
        if (R() < 0.7) { const n2 = ri(R, 4, 9), d2 = rr(R, 0.06, 0.08); t += 0.05; for (let i = 0; i < n2; i++) { S.push({ t, d: d2, f: lin(1800 * k, 3700 * k, 1.3), h: WH, att: 0.2, rel: 0.3, amp: 0.85 }); t += d2 + 0.045; } }
        return S;
      },
      wren(R) {   // Carolina wren: "tea-kettle tea-kettle", loud, rolling
        const S = [], k = rr(R, 0.92, 1.08), n = ri(R, 4, 6), P = rr(R, 0.24, 0.3); let t = 0;
        for (let i = 0; i < n; i++) {
          S.push({ t, d: 0.06, f: lin(2700 * k, 4600 * k), h: [1, 0.12], att: 0.2, rel: 0.2 });
          S.push({ t: t + 0.065, d: 0.085, f: lin(4800 * k, 2300 * k, 0.8), h: [1, 0.12], att: 0.1, rel: 0.3 });
          S.push({ t: t + 0.16, d: 0.06, f: lin(3300 * k, 2600 * k), h: [1, 0.1], att: 0.15, rel: 0.3, amp: 0.8 });
          t += P;
        }
        return S;
      },
      robin(R) {   // "cheerily, cheer-up, cheerio": short rich carolled phrases
        const S = [], k = rr(R, 0.9, 1.1); let t = 0;
        for (let p = 0, P = ri(R, 3, 5); p < P; p++) {
          for (let j = 0, J = ri(R, 2, 3); j < J; j++) {
            const a = rr(R, 1900, 2500) * k, b = rr(R, 2400, 3100) * k, c = rr(R, 1800, 2600) * k, d = rr(R, 0.1, 0.17);
            S.push({ t, d, f: hump(a, b, c, rr(R, 0.3, 0.6)), h: [1, 0.25, 0.08], fm: [rr(R, 30, 45), 0.015], att: 0.15, rel: 0.3 }); t += d + rr(R, 0.03, 0.06);
          }
          t += rr(R, 0.3, 0.55);
        }
        return S;
      },
      dove(R) {   // mourning dove: "oo-WOO-oo, oo, oo", low and breathy
        const k = rr(R, 0.94, 1.06), b = { h: [1, 0.22, 0.05], noise: 0.25, nbw: 250, att: 0.3, rel: 0.4 };
        return [
          Object.assign({ t: 0, d: 0.22, f: lin(470 * k, 540 * k) }, b),
          Object.assign({ t: 0.2, d: 0.42, f: hump(560 * k, 640 * k, 470 * k, 0.25), amp: 1.1 }, b),
          Object.assign({ t: 0.66, d: 0.3, f: lin(520 * k, 480 * k) }, b),
          Object.assign({ t: 1.2, d: 0.5, f: lin(490 * k, 470 * k), amp: 0.85 }, b),
          Object.assign({ t: 1.95, d: 0.5, f: lin(480 * k, 460 * k), amp: 0.75 }, b),
        ];
      },
      chickadee(R) {   // Carolina chickadee: "fee-bee, fee-bay", four clear whistles
        const k = rr(R, 0.94, 1.06), F = [4300, 3300, 4050, 3000];
        return F.slice(0, R() < 0.35 ? 2 : 4).map((f, i) => ({ t: i * 0.33, d: 0.24, f: lin(f * k, f * k * 0.97), h: [1, 0.03], att: 0.2, rel: 0.35 }));
      },
      titmouse(R) {   // tufted titmouse: "peter peter peter"
        const S = [], k = rr(R, 0.93, 1.07), n = ri(R, 4, 7); let t = 0;
        for (let i = 0; i < n; i++) { S.push({ t, d: 0.1, f: lin(3100 * k, 2700 * k), h: [1, 0.08], att: 0.15, rel: 0.3 }); S.push({ t: t + 0.12, d: 0.12, f: lin(2350 * k, 2250 * k), h: [1, 0.08], att: 0.15, rel: 0.3, amp: 0.85 }); t += rr(R, 0.3, 0.34); }
        return S;
      },
      jay(R) {   // blue jay: harsh "jeer jeer"
        const S = [], k = rr(R, 0.9, 1.1), n = ri(R, 2, 4); let t = 0;
        for (let i = 0; i < n; i++) { const d = rr(R, 0.22, 0.3); S.push({ t, d, f: hump(900 * k, 1150 * k, 820 * k, 0.3), h: HARSH, form: [[2600, 900, 1], [4200, 900, 0.5]], rough: 0.35, rr: 90, noise: 0.3, nbw: 900, jit: 0.02, att: 0.1, rel: 0.35 }); t += d + rr(R, 0.15, 0.25); }
        return S;
      },
      crow(R) {   // American crow: "caw caw caw"
        const S = [], k = rr(R, 0.88, 1.1), n = ri(R, 2, 5); let t = 0;
        for (let i = 0; i < n; i++) { const d = rr(R, 0.28, 0.4); S.push({ t, d, f: hump(520 * k, 610 * k, 450 * k, 0.35), h: HARSH, form: [[1300, 500, 1], [2300, 700, 0.6]], rough: 0.55, rr: rr(R, 60, 90), noise: 0.35, nbw: 700, jit: 0.03, att: 0.08, rel: 0.4 }); t += d + rr(R, 0.25, 0.45); }
        return S;
      },
      towhee(R) {   // eastern towhee: "drink your teeee"
        const k = rr(R, 0.94, 1.06);
        return [
          { t: 0, d: 0.12, f: lin(3000 * k, 2750 * k), h: [1, 0.1], att: 0.15, rel: 0.3 },
          { t: 0.17, d: 0.1, f: lin(1900 * k, 1800 * k), h: [1, 0.15], att: 0.2, rel: 0.3, amp: 0.8 },
          { t: 0.33, d: rr(R, 0.5, 0.7), f: (u) => 4100 * k - 300 * k * u, fm: [rr(R, 22, 28), 0.12], h: [1, 0.1], ac: (u) => 0.6 + 0.4 * Math.abs(Math.sin(Math.PI * 25 * u * 0.6)), att: 0.08, rel: 0.4 },
        ];
      },
      mocker(R) {   // northern mockingbird: one phrase after another, each said two to four times
        const S = []; let t = 0;
        for (let p = 0, P = ri(R, 3, 5); p < P; p++) {
          const typ = ri(R, 0, 4), rep = ri(R, 2, 4), base = rr(R, 1800, 3800);
          for (let r = 0; r < rep; r++) {
            if (typ === 0) { S.push({ t, d: 0.12, f: lin(base, base * 1.6), h: WH, att: 0.2, rel: 0.3 }); t += 0.17; }
            else if (typ === 1) { S.push({ t, d: 0.14, f: lin(base * 1.5, base * 0.8, 0.6), h: [1, 0.1], att: 0.1, rel: 0.3 }); t += 0.2; }
            else if (typ === 2) { S.push({ t, d: 0.22, f: () => base * 1.2, fm: [rr(R, 30, 45), 0.18], h: [1, 0.2], att: 0.1, rel: 0.2 }); t += 0.28; }
            else if (typ === 3) { S.push({ t, d: 0.1, f: lin(base, base * 0.95), h: [1, 0.5, 0.3, 0.2], rough: 0.5, rr: 140, noise: 0.25, nbw: 1200, att: 0.1, rel: 0.3 }); t += 0.15; }
            else { S.push({ t, d: 0.07, f: lin(base * 1.3, base * 1.1), h: WH, att: 0.2, rel: 0.3 }); S.push({ t: t + 0.09, d: 0.09, f: lin(base * 0.9, base * 0.75), h: WH, att: 0.2, rel: 0.3 }); t += 0.24; }
          }
          t += rr(R, 0.15, 0.35);
        }
        return S;
      },
      hawkRS(R) {   // red-shouldered hawk: "kee-ah kee-ah"
        const S = [], k = rr(R, 0.92, 1.08), n = ri(R, 3, 6); let t = 0;
        for (let i = 0; i < n; i++) { S.push({ t, d: 0.36, f: hump(2000 * k, 2350 * k, 1500 * k, 0.2), h: [1, 0.35, 0.15, 0.06], rough: 0.15, noise: 0.15, nbw: 500, jit: 0.01, att: 0.08, rel: 0.4 }); t += rr(R, 0.55, 0.75); }
        return S;
      },
      osprey(R) {   // osprey: a run of short rising whistles
        const S = [], k = rr(R, 0.93, 1.07), n = ri(R, 6, 11); let t = 0;
        for (let i = 0; i < n; i++) { S.push({ t, d: 0.08, f: lin(2350 * k, 3050 * k), h: [1, 0.15, 0.05], att: 0.2, rel: 0.3, amp: 0.7 + 0.3 * Math.sin(Math.PI * i / n) }); t += rr(R, 0.13, 0.17); }
        return S;
      },
      fishcrow(R) {   // fish crow: nasal "uh-uh"
        const k = rr(R, 0.9, 1.1), b = { h: HARSH, form: [[1450, 400, 1], [2500, 600, 0.4]], rough: 0.35, rr: 75, noise: 0.25, nbw: 500, att: 0.1, rel: 0.35 };
        return [Object.assign({ t: 0, d: 0.15, f: lin(720 * k, 690 * k) }, b), Object.assign({ t: 0.26, d: 0.15, f: lin(640 * k, 610 * k), amp: 0.85 }, b)];
      },
      // the sea and the cliffs
      gull(R) {   // western / herring gull: a long "kyow" or two, then laughing "ha-ha-ha"s
        const S = [], k = rr(R, 0.88, 1.12); let t = 0, n = ri(R, 1, 2);
        const b = { h: HARSH, form: [[1900, 700, 1], [3200, 900, 0.5]], rough: 0.2, rr: 110, noise: 0.25, nbw: 700, jit: 0.015 };
        for (let i = 0; i < n; i++) { const d = rr(R, 0.35, 0.5); S.push(Object.assign({ t, d, f: hump(780 * k, 1250 * k, 700 * k, 0.3), att: 0.12, rel: 0.4 }, b)); t += d + rr(R, 0.12, 0.2); }
        if (R() < 0.75) for (let i = 0, N = ri(R, 4, 9); i < N; i++) { const d = rr(R, 0.1, 0.13); S.push(Object.assign({ t, d, f: hump(950 * k, 1100 * k - i * 25, 850 * k - i * 20, 0.3), att: 0.15, rel: 0.35, amp: 0.85 }, b)); t += d + rr(R, 0.05, 0.08); }
        return S;
      },
      sealion(R) {   // California sea lions on the rocks: barks, heard from a way off
        const S = [], k = rr(R, 0.85, 1.15), n = ri(R, 3, 7); let t = 0;
        for (let i = 0; i < n; i++) { const d = rr(R, 0.15, 0.22); S.push({ t, d, f: hump(300 * k, 360 * k, 270 * k, 0.3), h: HARSH, form: [[750, 250, 1], [1400, 400, 0.5]], rough: 0.45, rr: 55, noise: 0.4, nbw: 400, jit: 0.04, att: 0.06, rel: 0.4 }); t += d + rr(R, 0.12, 0.28); }
        return S;
      },
      wcsparrow(R) {   // white-crowned sparrow: a clear whistle, a higher one, a buzz, two notes
        const k = rr(R, 0.94, 1.06);
        return [
          { t: 0, d: rr(R, 0.4, 0.55), f: lin(4200 * k, 4050 * k), h: [1, 0.04], att: 0.2, rel: 0.25 },
          { t: 0.6, d: 0.22, f: lin(5000 * k, 4500 * k), h: [1, 0.04], att: 0.2, rel: 0.3, amp: 0.85 },
          { t: 0.88, d: 0.35, f: lin(4400 * k, 4200 * k), h: [1, 0.2], rough: 0.7, rr: 62, noise: 0.25, nbw: 1500, att: 0.1, rel: 0.2, amp: 0.8 },
          { t: 1.3, d: 0.08, f: lin(3600 * k, 3400 * k), h: [1, 0.05], att: 0.2, rel: 0.3, amp: 0.75 },
          { t: 1.44, d: 0.08, f: lin(3200 * k, 3000 * k), h: [1, 0.05], att: 0.2, rel: 0.3, amp: 0.7 },
        ];
      },
      raven(R) {   // common raven: deep "kraa", gurgled
        const S = [], k = rr(R, 0.85, 1.1), n = ri(R, 1, 3); let t = 0;
        for (let i = 0; i < n; i++) { const d = rr(R, 0.3, 0.42); S.push({ t, d, f: hump(380 * k, 430 * k, 340 * k, 0.3), h: HARSH, form: [[1000, 400, 1], [1900, 600, 0.6]], rough: 0.6, rr: rr(R, 45, 60), noise: 0.35, nbw: 500, jit: 0.04, att: 0.08, rel: 0.4 }); t += d + rr(R, 0.35, 0.6); }
        return S;
      },
      finch(R) {   // house finch: a long bright jumble, often ending in a buzzy downslur
        const S = []; let t = 0;
        for (let i = 0, n = ri(R, 14, 24); i < n; i++) { const d = rr(R, 0.04, 0.09), a = rr(R, 2500, 5200), b = a * rr(R, 0.7, 1.35); S.push({ t, d, f: lin(a, b), h: [1, 0.12], att: 0.2, rel: 0.3, amp: rr(R, 0.6, 1) }); t += d + rr(R, 0.01, 0.04); }
        if (R() < 0.6) S.push({ t: t + 0.03, d: 0.2, f: lin(4200, 2400), h: [1, 0.3, 0.1], rough: 0.5, rr: 110, att: 0.1, rel: 0.4, amp: 0.8 });
        return S;
      },
      // southern California scrub
      quail(R) {   // California quail: "chi-CA-go"
        const k = rr(R, 0.94, 1.06), b = { h: [1, 0.3, 0.12], rough: 0.12, att: 0.15, rel: 0.35 };
        return [Object.assign({ t: 0, d: 0.08, f: lin(1750 * k, 2050 * k), amp: 0.7 }, b), Object.assign({ t: 0.12, d: 0.16, f: hump(2500 * k, 3050 * k, 2700 * k, 0.4), amp: 1 }, b), Object.assign({ t: 0.33, d: 0.13, f: lin(2250 * k, 1800 * k), amp: 0.8 }, b)];
      },
      wrentit(R) {   // wrentit: notes like a bouncing ball, quicker and quicker
        const S = [], k = rr(R, 0.94, 1.06), n = ri(R, 10, 17); let t = 0, gap = 0.13;
        for (let i = 0; i < n; i++) { S.push({ t, d: 0.03, f: lin(2700 * k, 2450 * k), h: [1, 0.15], att: 0.2, rel: 0.4, amp: 1 - i * 0.02 }); t += gap; gap = Math.max(0.04, gap * 0.88); }
        return S;
      },
      hawkRT(R) {   // red-tailed hawk: the hoarse, falling scream, from high up
        const k = rr(R, 0.92, 1.08);
        return [{ t: 0, d: rr(R, 1.6, 2.2), f: hump(2700 * k, 3000 * k, 1700 * k, 0.15), h: [1, 0.55, 0.35, 0.2, 0.1], noise: 0.55, nbw: 900, rough: 0.3, rr: 85, jit: 0.02, att: 0.05, rel: 0.6 }];
      },
      // Scottish links
      skylark(R) {   // skylark: the long, high, never-stopping song from far overhead
        const S = []; let t = 0;
        const end = rr(R, 7, 11);
        while (t < end) {
          const m = R();
          if (m < 0.45) { const d = rr(R, 0.03, 0.07), a = rr(R, 2800, 6200); S.push({ t, d, f: lin(a, a * rr(R, 0.75, 1.3)), h: [1, 0.1], att: 0.2, rel: 0.3, amp: rr(R, 0.6, 1) }); t += d + rr(R, 0.01, 0.03); }
          else if (m < 0.75) { const d = rr(R, 0.15, 0.35), a = rr(R, 3200, 5500); S.push({ t, d, f: () => a, fm: [rr(R, 25, 45), rr(R, 0.06, 0.15)], h: [1, 0.1], att: 0.1, rel: 0.2, amp: rr(R, 0.6, 0.9) }); t += d + 0.02; }
          else { const d = rr(R, 0.06, 0.12), a = rr(R, 2400, 4000); S.push({ t, d, f: hump(a, a * 1.35, a * 0.9, 0.4), h: [1, 0.15], att: 0.2, rel: 0.3 }); t += d + rr(R, 0.02, 0.05); }
        }
        return S;
      },
      oyster(R) {   // oystercatcher: loud piping "kleep! kleep!", often running into a trill
        const S = [], k = rr(R, 0.94, 1.06), n = ri(R, 4, 10); let t = 0, gap = rr(R, 0.2, 0.26);
        for (let i = 0; i < n; i++) { S.push({ t, d: 0.1, f: hump(3000 * k, 3450 * k, 2850 * k, 0.35), h: [1, 0.35, 0.15], att: 0.1, rel: 0.35 }); t += gap; if (R() < 0.4) gap = Math.max(0.1, gap * 0.85); }
        return S;
      },
      curlew(R) {   // curlew: a rising "cour-lee", then the bubbling trill
        const k = rr(R, 0.95, 1.05), S = [{ t: 0, d: 0.55, f: lin(1800 * k, 2550 * k, 1.4), h: [1, 0.1], att: 0.2, rel: 0.25 }];
        if (R() < 0.7) S.push({ t: 0.65, d: rr(R, 1.2, 1.7), f: lin(2000 * k, 3200 * k, 0.8), fm: [24, 0.04], ac: (u) => 0.55 + 0.45 * Math.abs(Math.sin(Math.PI * 24 * u)), h: [1, 0.15], att: 0.15, rel: 0.35 });
        return S;
      },
      jackdaw(R) {   // jackdaw: short "tchak"
        const S = [], k = rr(R, 0.9, 1.1), n = ri(R, 2, 4); let t = 0;
        for (let i = 0; i < n; i++) { S.push({ t, d: 0.1, f: lin(1150 * k, 1000 * k), h: HARSH, form: [[2100, 700, 1], [3500, 900, 0.5]], rough: 0.3, rr: 120, noise: 0.25, nbw: 900, att: 0.1, rel: 0.35 }); t += rr(R, 0.25, 0.45); }
        return S;
      },
      // Melbourne's sandbelt
      magpie(R) {   // Australian magpie: the flutey, gargling carol, often two birds at once
        const S = [], k = rr(R, 0.92, 1.08); let t = 0;
        const line = (t0, lo, hi, n) => { let t1 = t0; for (let i = 0; i < n; i++) { const d = rr(R, 0.07, 0.25), a = rr(R, lo, hi), b = rr(R, lo, hi); S.push({ t: t1, d, f: R() < 0.5 ? lin(a * k, b * k) : hump(a * k, b * k, a * 0.9 * k, 0.5), h: [1, 0.4, 0.15], fm: R() < 0.3 ? [rr(R, 20, 35), 0.05] : null, att: 0.15, rel: 0.3, amp: rr(R, 0.6, 1) }); t1 += d + rr(R, 0, 0.05); } return t1; };
        t = line(0, 900, 3200, ri(R, 10, 18));
        if (R() < 0.5) line(rr(R, 0.3, 0.8), 1300, 3500, ri(R, 6, 12));
        return S;
      },
      kookaburra(R) {   // laughing kookaburra: low chuckles rising into "koo-koo-koo-ka-ka-ka" and down again
        const S = [], k = rr(R, 0.9, 1.1), dur = rr(R, 3, 4.5); let t = 0;
        while (t < dur) {
          const u = t / dur, f0 = (650 + 650 * Math.sin(Math.PI * Math.min(1, u * 1.3))) * k * rr(R, 0.9, 1.1), d = (0.09 + 0.05 * (1 - u)) * rr(R, 0.75, 1.3);
          S.push({ t, d, f: hump(f0 * 0.85, f0 * 1.15, f0 * 0.8, 0.3), h: HARSH, form: [[1500, 700, 1], [2700, 900, 0.6]], rough: 0.3, rr: 95, noise: 0.35, nbw: 800, jit: 0.02, att: 0.1, rel: 0.3, amp: 0.4 + 0.6 * Math.sin(Math.PI * Math.min(1, u * 1.15)) });
          t += d + (0.025 + 0.04 * (1 - Math.sin(Math.PI * u))) * rr(R, 0.5, 1.8);
        }
        return S;
      },
      wattlebird(R) {   // little wattlebird: harsh coughs
        const S = [], k = rr(R, 0.9, 1.1), n = ri(R, 2, 5); let t = 0;
        for (let i = 0; i < n; i++) { const d = rr(R, 0.1, 0.16); S.push({ t, d, f: lin(850 * k, 700 * k), h: HARSH, form: [[1700, 600, 1], [3000, 900, 0.6]], rough: 0.5, rr: 100, noise: 0.5, nbw: 1200, att: 0.05, rel: 0.4 }); t += d + rr(R, 0.12, 0.3); }
        return S;
      },
      cockatoo(R) {   // sulphur-crested cockatoo: the raucous screech
        const S = [], k = rr(R, 0.9, 1.1), n = ri(R, 1, 3); let t = 0;
        for (let i = 0; i < n; i++) { const d = rr(R, 0.55, 0.85); S.push({ t, d, f: hump(620 * k, 720 * k, 560 * k, 0.3), h: HARSH, form: [[2200, 900, 1], [3600, 1100, 0.7]], rough: 0.55, rr: 70, noise: 0.55, nbw: 1600, jit: 0.06, att: 0.05, rel: 0.4 }); t += d + rr(R, 0.3, 0.7); }
        return S;
      },
      lorikeet(R) {   // rainbow lorikeets: shrill chatter going over
        const S = []; let t = 0;
        for (let i = 0, n = ri(R, 14, 26); i < n; i++) { const d = rr(R, 0.03, 0.07), a = rr(R, 3200, 6000); S.push({ t, d, f: lin(a, a * rr(R, 0.8, 1.2)), h: [1, 0.4, 0.2], rough: 0.4, rr: 160, noise: 0.35, nbw: 1500, att: 0.1, rel: 0.3, amp: rr(R, 0.5, 1) }); t += d + rr(R, 0.02, 0.09); }
        return S;
      },
      bellminer(R) {   // bell miners: clear "tink"s, here and there
        const S = []; let t = 0;
        for (let i = 0, n = ri(R, 2, 5); i < n; i++) { const f = rr(R, 2500, 2900); S.push({ t, d: 0.11, f: lin(f, f * 0.99), h: [1, 0.02], att: 0.03, rel: 0.85, ac: (u) => Math.exp(-u * 3) }); t += rr(R, 0.3, 0.9); }
        return S;
      },
      ravenAU(R) {   // Australian raven: "aah-aah-aaaaah", the last one drawn out and falling
        const S = [], k = rr(R, 0.9, 1.1), n = ri(R, 2, 4); let t = 0;
        const b = { h: HARSH, form: [[1150, 400, 1], [2100, 600, 0.6]], rough: 0.5, rr: 50, noise: 0.3, nbw: 500, jit: 0.03, att: 0.08, rel: 0.35 };
        for (let i = 0; i < n; i++) { const last = i === n - 1, d = last ? rr(R, 0.7, 1) : rr(R, 0.28, 0.36); S.push(Object.assign({ t, d, f: last ? lin(440 * k, 330 * k) : hump(420 * k, 460 * k, 400 * k, 0.4) }, b)); t += d + rr(R, 0.12, 0.2); }
        return S;
      },
    };
    // woodpecker drumming: a burst of knocks on hollow wood (not a voice, so its own maker)
    function drum(sr, R) {
      const n = ri(R, 14, 24), rate = rr(R, 15, 20), f = rr(R, 900, 1500), out = new Float32Array(Math.ceil((n / rate + 0.12) * sr));
      for (let i = 0; i < n; i++) {
        const i0 = Math.floor(i / rate * sr), a = Math.sin(Math.PI * (i + 1) / (n + 1)) ** 0.6 * rr(R, 0.8, 1);
        for (let j = 0; j < sr * 0.04 && i0 + j < out.length; j++) { const t = j / sr; out[i0 + j] += a * (Math.exp(-t / 0.006) * Math.sin(TAU * f * t) + 0.5 * Math.exp(-t / 0.0015) * (R() * 2 - 1)); }
      }
      return norm(out, 0.9);
    }
    // a species' songs: count variants, each a different bird or a different song of one
    function birds(name, sr, seed, count) {
      const R = rng(seed), L = [];
      for (let v = 0; v < count; v++) L.push(name === 'woodpecker' ? drum(sr, R) : song(sr, SP[name](R), R));
      return L;
    }

    // ---- where: each course's region and its birds. [species, weight, metres away (near, far), songs in a row (min, max),
    // seconds between songs (min, max), gain, how: 'fly' (crosses the sky) | 'high' (overhead, centred)]
    const REGION_OF = {
      'little-course': 'tn', 'legends-north': 'tn', 'legends-south': 'tn', 'franklin-bridge': 'tn', meadow: 'tn', autumn: 'tn',
      'sage-valley': 'south', augusta: 'south',
      'grey-oaks-palm': 'florida', 'sawgrass-stadium': 'florida',
      'pebble-beach': 'monterey', 'cypress-point': 'monterey', 'torrey-south': 'torrey', 'torrey-north': 'torrey',
      santaluz: 'scrub', desert: 'scrub', 'old-course': 'links', links: 'links',
      'royal-melbourne-west': 'sandbelt', 'royal-melbourne-composite': 'sandbelt',
    };
    const B = (n, w, near, far, r0, r1, g0, g1, gain, how) => ({ n, w, near, far, rep: [r0, r1], gap: [g0, g1], gain, how });
    const EAST = [B('cardinal', 2.4, 15, 70, 3, 6, 2.5, 6, 1), B('wren', 2, 15, 60, 2, 5, 3, 7, 1), B('robin', 2, 20, 80, 3, 6, 1.5, 3.5, 0.8), B('dove', 1.4, 25, 90, 2, 5, 8, 14, 0.7),
      B('chickadee', 1.2, 15, 60, 2, 5, 3, 7, 0.75), B('titmouse', 1.2, 20, 70, 3, 7, 2.5, 5, 0.85), B('jay', 0.6, 30, 110, 1, 3, 4, 9, 0.8), B('crow', 0.8, 60, 200, 1, 3, 4, 10, 0.9, 'fly'),
      B('woodpecker', 0.5, 40, 140, 1, 3, 6, 14, 0.7)];
    const REGIONS = {
      tn: { bed: 0.6, singers: 3, surf: 0, gust: 1, birds: EAST },
      south: { bed: 0.6, singers: 3, surf: 0, gust: 0.9, birds: EAST.concat([B('towhee', 1.5, 20, 80, 3, 7, 3, 6, 0.8), B('mocker', 0.8, 20, 70, 1, 2, 1, 2, 0.8)]) },
      florida: { bed: 0, singers: 3, surf: 0.12, gust: 1, birds: [B('mocker', 3, 15, 60, 1, 3, 0.6, 1.5, 0.9), B('cardinal', 2, 20, 70, 4, 9, 2, 5, 1), B('dove', 1.5, 25, 90, 2, 5, 8, 14, 0.7),
        B('hawkRS', 0.8, 60, 200, 1, 2, 8, 15, 0.8, 'fly'), B('osprey', 0.7, 60, 200, 1, 2, 8, 15, 0.7, 'fly'), B('fishcrow', 1, 40, 150, 2, 4, 3, 7, 0.8), B('wren', 1, 20, 60, 3, 6, 3, 6, 0.9)] },
      monterey: { bed: 0, singers: 2, surf: 1, gust: 1.2, birds: [B('gull', 3, 30, 160, 1, 3, 5, 12, 0.9, 'fly'), B('wcsparrow', 2, 15, 60, 2, 4, 4, 9, 0.85), B('raven', 0.9, 50, 180, 1, 3, 5, 12, 0.85, 'fly'),
        B('finch', 1, 20, 70, 2, 4, 3, 7, 0.75), B('sealion', 0.5, 250, 500, 1, 2, 5, 12, 0.6)] },
      torrey: { bed: 0, singers: 2, surf: 0.65, gust: 1.1, birds: [B('gull', 2.5, 40, 200, 1, 3, 5, 12, 0.85, 'fly'), B('finch', 1.6, 20, 70, 2, 4, 3, 7, 0.8), B('wcsparrow', 1, 20, 70, 3, 6, 4, 8, 0.8),
        B('raven', 1, 50, 180, 1, 3, 5, 12, 0.85, 'fly'), B('quail', 0.5, 30, 100, 2, 5, 3, 6, 0.7), B('wrentit', 0.6, 25, 80, 2, 5, 5, 10, 0.7)] },
      scrub: { bed: 0, singers: 3, surf: 0, gust: 0.9, birds: [B('quail', 3, 25, 100, 2, 5, 2.5, 6, 0.85), B('wrentit', 2, 20, 70, 2, 6, 4, 9, 0.8), B('finch', 2, 20, 70, 2, 5, 3, 7, 0.8),
        B('dove', 1.5, 25, 90, 2, 5, 8, 14, 0.7), B('hawkRT', 0.35, 120, 300, 1, 1, 10, 20, 0.8, 'high'), B('raven', 0.7, 60, 200, 1, 2, 6, 12, 0.8, 'fly')] },
      links: { bed: 0, singers: 3, surf: 0.45, gust: 1.5, birds: [B('skylark', 4, 50, 120, 1, 2, 2, 6, 0.6, 'high'), B('gull', 2, 40, 200, 1, 3, 5, 12, 0.85, 'fly'), B('oyster', 1.5, 40, 150, 1, 3, 4, 9, 0.85, 'fly'),
        B('curlew', 0.7, 80, 250, 1, 2, 6, 14, 0.8), B('jackdaw', 1, 30, 120, 1, 3, 3, 8, 0.75)] },
      sandbelt: { bed: 0, singers: 3, surf: 0, gust: 1, birds: [B('magpie', 3, 20, 90, 1, 3, 3, 8, 0.9), B('bellminer', 1.5, 30, 100, 3, 8, 1, 3, 0.55), B('wattlebird', 1.5, 15, 60, 2, 5, 3, 7, 0.85),
        B('lorikeet', 1, 30, 120, 1, 2, 4, 10, 0.8, 'fly'), B('kookaburra', 0.45, 60, 200, 1, 1, 10, 20, 0.85), B('cockatoo', 0.35, 80, 250, 1, 2, 8, 15, 0.8, 'fly'), B('ravenAU', 0.8, 50, 180, 1, 3, 5, 12, 0.85)] },
    };
    const region = (key) => REGIONS[REGION_OF[key] || 'tn'];
    const regionName = (key) => REGION_OF[key] || 'tn';

    // ---- the birds' plan: individuals, each a species at a place (pan, distance), singing a bout of songs then leaving;
    // a new one arrives after a while. state persists between calls, so plan(t0, t1) can be asked a window at a time.
    // dur(name, v): a song's length (s). Returns [{ t, name, v, pan, dist, gain, sweep }] for songs starting in [t0, t1)
    // Beta 1.2 (Taylor: the birds are "intrusive"): sp spaces them out: gapK x the seconds between songs, a new bird every arrive[0..1] s
    // (was 1.5-6), and `fewer` singers at once (at least 1). Without sp the old plan
    function plan(reg, state, t0, t1, R, dur, nVar, sp) {
      const ev = [], gk = sp ? sp.gapK : 1, ar = sp ? sp.arrive : [1.5, 6], fw = sp ? sp.fewer : 0;
      state.birds = state.birds || []; state.next = state.next == null ? t0 + rr(R, 0.3, 2) : state.next;
      state.want = state.want || Math.max(1, reg.singers - fw);
      if (t0 > (state.wantT || 0)) { state.wantT = t0 + rr(R, 20, 45); state.want = cl(Math.round(reg.singers - fw + rr(R, -1.4, 1.2)), 1, Math.max(1, reg.singers + 1 - fw)); }
      while (state.birds.length < state.want && state.next < t1) {   // someone new
        // a species already singing is rarely joined by a second; one that just finished rests a while (the rare ones a long while)
        const busy = state.birds.map((b) => b.sp.n), cool = state.cool || (state.cool = {}), wt = (s) => (busy.indexOf(s.n) >= 0 ? s.w * 0.05 : s.w) * (cool[s.n] > state.next ? 0.02 : 1);
        const tot = reg.birds.reduce((a, s) => a + wt(s), 0);
        let x = R() * tot, sp = reg.birds[0];
        for (const s of reg.birds) { x -= wt(s); if (x <= 0) { sp = s; break; } }
        const n = nVar(sp.n), v0 = Math.floor(R() * n);
        state.birds.push({ sp, pan: rr(R, -0.85, 0.85), dist: sp.near + (sp.far - sp.near) * R() ** 1.3, left: ri(R, sp.rep[0], sp.rep[1]), rate: 1 + rr(R, -0.04, 0.04), at: state.next, vs: [v0, (v0 + 1 + Math.floor(R() * Math.max(1, n - 1))) % n] });
        state.next += rr(R, ar[0], ar[1]);
      }
      for (let i = state.birds.length - 1; i >= 0; i--) {
        const b = state.birds[i];
        while (b.left > 0 && b.at < t1) {
          if (b.at >= t0 - 0.05) {
            const v = R() < 0.55 ? b.vs[0] : b.vs[1], fly = b.sp.how === 'fly', high = b.sp.how === 'high';
            ev.push({ t: Math.max(b.at, t0), name: b.sp.n, v, pan: high ? b.pan * 0.25 : b.pan, dist: b.dist, gain: b.sp.gain * rr(R, 0.85, 1.1), sweep: fly ? rr(R, -0.5, 0.5) : 0, rate: b.rate * (1 + rr(R, -0.012, 0.012)) });
            if (fly) { b.pan = cl(b.pan + rr(R, -0.5, 0.5), -0.9, 0.9); b.dist = cl(b.dist * rr(R, 0.8, 1.3), b.sp.near, b.sp.far); }
          }
          b.at += dur(b.sp.n, b.vs[0]) + rr(R, b.sp.gap[0], b.sp.gap[1]) * gk; b.left--;
        }
        if (b.left <= 0 && b.at < t1) { state.birds.splice(i, 1); state.next = Math.max(state.next, b.at + rr(R, 1, 8) * gk); (state.cool = state.cool || {})[b.sp.n] = b.at + (b.sp.w < 0.9 ? rr(R, 90, 180) : rr(R, 15, 40)); }
      }
      return ev.sort((a, b) => a.t - b.t);
    }

    // ---- an outdoor space: a short, soft, darkening tail (stereo), for the distant birds and the gallery
    function airIR(sr, R) {
      const n = Math.floor(sr * 1.3), L = new Float32Array(n), Rt = new Float32Array(n);
      let yl = 0, yr = 0;
      for (let i = 0; i < n; i++) { const t = i / sr, k = Math.exp(-t / 0.32) * (t < 0.012 ? t / 0.012 : 1), lp = 0.6 * Math.exp(-t / 0.4) + 0.05; yl += ((R() * 2 - 1) - yl) * lp; yr += ((R() * 2 - 1) - yr) * lp; L[i] = yl * k; Rt[i] = yr * k; }
      norm(L, 0.5); norm(Rt, 0.5); return [L, Rt];
    }

    // ---- the menus: a soft tap, a wooden two-note chime, a warm chord, a low two-note "not this time" (mallets, not beeps)
    function mallet(out, sr, t, f, amp, decay, R) {   // a marimba-like bar: 1x and ~4x partials, the high one dying fast, a little felt
      const i0 = Math.floor(t * sr);
      for (let i = 0; i + i0 < out.length; i++) {
        const s = i / sr, e = Math.exp(-s / decay), e2 = Math.exp(-s / (decay * 0.18)), a = Math.min(1, s / 0.002);
        if (e < 0.0005) break;
        out[i0 + i] += amp * a * (e * Math.sin(TAU * f * s) + 0.25 * e2 * Math.sin(TAU * f * 3.98 * s) + 0.06 * e2 * Math.sin(TAU * f * 9.1 * s)) + (s < 0.004 ? amp * 0.08 * (R() * 2 - 1) * (1 - s / 0.004) : 0);
      }
    }
    function ui(name, sr, seed) {
      const R = rng(seed);
      if (name === 'tick') {   // a soft tap: a tiny felt click with a little wooden body
        const o = new Float32Array(Math.floor(sr * 0.05)), f = rr(R, 1050, 1250); let y = 0;
        for (let i = 0; i < o.length; i++) { const s = i / sr; y += ((R() * 2 - 1) - y) * 0.35; o[i] = y * Math.exp(-s / 0.0012) * 0.8 + Math.exp(-s / 0.008) * Math.sin(TAU * f * s) * 0.5; }
        return norm(o, 0.5);
      }
      const o = new Float32Array(Math.floor(sr * (name === 'fanfare' ? 2.6 : 1.3)));
      if (name === 'chime') { mallet(o, sr, 0, 784, 0.8, 0.45, R); mallet(o, sr, 0.11, 1175, 0.7, 0.55, R); }
      else if (name === 'fanfare') { [523.3, 659.3, 784, 987.8, 1318.5].forEach((f, i) => mallet(o, sr, i * 0.055, f, 0.6 - i * 0.05, 1.1, R)); }
      else if (name === 'sad') { mallet(o, sr, 0, 392, 0.7, 0.5, R); mallet(o, sr, 0.17, 329.6, 0.65, 0.6, R); }
      return norm(o, name === 'fanfare' ? 0.8 : 0.7);
    }

    // ---- geese going over: a few birds, each its own pitch, honking out of step
    function geese(sr, seed) {
      const R = rng(seed), S = [], nb = ri(R, 3, 6);
      for (let b = 0; b < nb; b++) {
        const f0 = rr(R, 300, 420); let t = rr(R, 0, 0.4);
        for (let k = 0, K = ri(R, 2, 5); k < K; k++) { const d = rr(R, 0.12, 0.18); S.push({ t, d, f: hump(f0, f0 * 1.08, f0 * 0.78, 0.3), h: HARSH, form: [[1150, 350, 1], [2300, 600, 0.6]], rough: 0.25, rr: 60, noise: 0.3, nbw: 500, att: 0.08, rel: 0.4, amp: rr(R, 0.6, 1) }); t += d + rr(R, 0.12, 0.35); }
      }
      return song(sr, S, R);
    }

    // ---- the playing partners: three or four people clapping (a quiet round with no gallery)
    function partners(sr, seed) {
      const R = rng(seed), sec = rr(R, 1.6, 2.2), o = new Float32Array(Math.floor(sec * sr));
      for (let p = 0, P = ri(R, 2, 4); p < P; p++) {
        const f = rr(R, 1000, 2200), per = 1 / rr(R, 3.5, 5), amp = rr(R, 0.6, 1), w = 2 * Math.PI * f / sr, q = rr(R, 1.5, 2.5), a = Math.sin(w) / (2 * q), b0 = a / (1 + a), a1 = -2 * Math.cos(w) / (1 + a), a2 = (1 - a) / (1 + a);
        let t = rr(R, 0, 0.25); const stop = sec - rr(R, 0.2, 0.5);
        while (t < stop) {
          const i0 = Math.floor(t * sr), e = Math.min(1, (stop - t) / 0.5); let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
          for (let i = 0; i < sr * 0.03 && i0 + i < o.length; i++) { const x = (R() * 2 - 1) * Math.exp(-i / (0.004 * sr)), y = b0 * x - b0 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; o[i0 + i] += y * amp * e; }
          t += per * rr(R, 0.85, 1.15);
        }
      }
      return norm(o, 0.8);
    }

    return { rng, SP, birds, REGIONS, REGION_OF, region, regionName, plan, airIR, ui, geese, partners, song };
  };
  const SoundKit = SoundKitMake();

