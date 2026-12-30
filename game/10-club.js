  /* =================== club =================== */
  // Swing feel. Every tuning number for the club's motion, contact and shaft lives here.
  // Angles are degrees, times seconds, omegas rad/s.
  const FEEL = {
    addressOmega: 10,                                      // club easing back to address
    // round 9: the club rides with the thumb: its target moves smoothly between finger samples and the spring is fed the target's
    // own speed (low-passed over ffTau s), so it no longer trails (it was ~100 ms behind)
    back: { omega: 20, zeta: 1.0, putterOmega: 18, ffTau: 0.02, ff: 0.75, hingeFrom: 0.15, hingeTo: 0.9 },
    // round 22 (Taylor: Golf Dreams "feels heavier and the club hinges at the edge of the grip ... much less mechanical"). His second-phone
    // videos: their club reaches the top ~0.7 s after the finger stops, the shaft hinges at the bottom of the grip, folds past at the top,
    // settles with one bob, trails on the way down and whips through. on: false = round 21's thumb-tracking club (`back` above).
    //  arm: a spring to the finger's pull with no feed-forward (omega rad/s, zeta); per club class x k (woods slower, wedges quicker).
    //  hinge: a pendulum, b'' = w^2 (bRest(a) - b) - 2 z w b' - k a'' (kAcc while the arm speeds up, kDec while it slows), so the head trails
    //    the takeaway and folds on past the top; held within maxK x bTop. Downswing: the same pendulum with downK, blended onto the
    //    round 4 lag curve from rel[0] to rel[1] of the downswing clock, so it is square at the ball.
    //  topShare: the arm counts as at the top within this share of its target (FEEL.hold's clock starts there, not when the finger parks).
    //  load: a flick long before the club has loaded costs a little power (their "Swing Load"): nothing from a reached share of `free`,
    //    then down to `min` at a share of `low`. Gentle on purpose: Taylor's logged rhythm flicks with the heavy club ~60% loaded.
    heavy: { on: true, omega: 4.9, zeta: 0.85, k: { wood: 0.95, iron: 1, wedge: 1.1 },
      hinge: { omega: 13, zeta: 0.42, kAcc: 1.5, kDec: 5, maxK: 1.35, downK: 0.3, rel: [0.5, 0.97] },
      topShare: 0.96, load: { free: 0.7, low: 0.3, min: 0.85, from: 0.75 },
      // the club keeps its backswing momentum longer over the top (topDecay), and meets the ball a beat after the thumb crosses its
      // start line (arrive), no sooner than floor s after the turn (Golf Dreams: contact 0.2-0.4 s after the finger starts up)
      down: { topDecay: 0.08, arrive: 0.08, floor: 0.24 } },
    // downswing (non-putters): starts on the first finger sample revPx above the lowest point. The club runs on a smooth time
    // curve, not on finger position: angle = a0*(1 - tau^2) + v0*t*exp(-t/topDecay), where a0 and v0 are the club's angle and
    // speed at the reversal (the second term carries the backswing's last motion over the top, so nothing snaps) and tau runs
    // 0 -> 1. T_est is the predicted time from the reversal to the finger reaching the start line (least-squares quadratic through
    // every sample since the lowest point; fewer than 3 samples: the last three) plus `arrive` s, low-passed with tauLP s, clamped
    // to Tmin..Tmax (the first one to Tmax0). tau advances at (1 - tau)/(T_est - t) per second: 1/T_est while on schedule; a new
    // estimate changes the pace, never the position. predictMin/Max clamp the touch-interval estimate (kept for the test hook)
    down: { revPx: 3, tauLP: 0.03, arrive: 0.025, Tmin: 0.04, Tmax: 1, Tmax0: 0.4, remMin: 0.012, topDecay: 0.04, predictMin: 1 / 120, predictMax: 1 / 60, bEase: 0.04, impactGain: 1.15, putterOmega: 19, putterExp: 1.35, lagExp: 0.5 },
    // commit after the finger crosses: from the downswing it is always speed-matched (the club keeps its speed, rising by
    // down.impactGain, into the ball); a gap that would take longer than `max` s is covered in `max` s at constant acceleration
    // floor (round 9): from the reversal to the ball takes at least this long, however fast the flick: a shorter downswing is only a few
    // frames of a huge arc and reads as choppy
    commit: { floor: 0.21, base: 0.015, perDeg: 1 / 4000, min: 0.02, max: 0.032, v1Gain: 2.3, v1Add: 200 },   // max: brief said 0.05; 0.032 keeps contact within 2 frames of a fast flick
    // putter (round 8): it meets the ball at the ball's speed / smash, at constant acceleration, in min..max s (was 0.09-0.3 s whatever
    // the putt, so the ball left 117-183 ms after the flick, off a putter that was hardly moving)
    putterCommit: { min: 0.03, max: 0.075, smash: 1.65 },
    follow: { Tf: 0.95, nMin: 2.5, nMax: 5, putterTf: 0.55, putterN: 1.6, putterNMax: 6, putterOver: 1.15, settleDeg: 5, settleRate: 2.5,   // round 9: nMax 14 -> 5, Tf 0.8 -> 0.95 (putters still use Tf, n and over)
      // round 16 (full swings): the club carries its contact speed through the ball, stops hard at the end of the arc, rocks back and
      // settles, as Golf Dreams does. The arm and wrists turn together through over x past the finish at a speed that falls as
      // 1 - k^m (k = t / T: near full speed for most of the way, then a sharp stop), starting at speedK x the club's own speed over
      // the last frame before contact (speedWin s; Golf Dreams' head runs at about half its downswing speed after the ball). T = (m + 1)/m x angle / speed, held in Tmin..Tmax. Then an
      // underdamped spring (omega rad/s, zeta) brings it back to the finish
      m: 3, over: 0.06, speedWin: 1 / 60, speedK: 0.45, Tmin: 0.1, Tmax: 0.36, omega: 12, zeta: 0.7 },
    // round 8: no slow motion at contact. The ball, its sound and the club happen on the contact frame; the rest follows one job a
    // frame (afterContact): debris, divot, card swap, then the popup after a frame's rest. The camera holds the address view for
    // camHold s, then its target eases over to the flight view in camEase s (putts: at once, over puttEase s)
    // round 16 (full shots): the camera stays exactly where it was through the swing and camHold s past contact (Golf Dreams holds
    // 0.8 s in every swing we measured). Round 16.1: then it glides to the flight view over glide s (ease in and out, drawn exactly,
    // no spring lag), handing over at the flight camera's own speed; glide 0 = round 16's one-frame cut (Taylor: too harsh).
    // cut: false = the round 8 ease over camEase s
    contact: { camHold: 0.8, glide: 0.45, camEase: 0.5, cut: true, puttEase: 0.6,
      // round 16.2 (Taylor: the 16.1 glide was still harsh and disorienting: the camera rushed 40 m in 0.4 s at up to 150 m/s, then
      // dropped back to 10): one continuous move. The camera holds `hold` s, then the place it's drawn at slides from the address spot
      // to the flight camera's spot behind the ball over `ramp` s (ease in and out), along the ball's line, so it never rushes to catch
      // up; its look turns onto the ball over look[0]..look[1] s. Drawn exactly, then the follow spring carries on from its speed.
      // follow: null = round 16.1's hold and glide (camHold, glide)
      follow: { hold: 0.2, ramp: 2.4, look: [0.08, 1.3], fov: [0.2, 1.6] } },
    // motion blur (round 9): a soft swept fan behind the moving club, over the last `win` s, from `from` x the shaft's length down to
    // the head; its strength follows the club's speed (deg/s) between v0 and v1
    blur: { win: 0.034, from: 0.3, alpha: 0.85, v0: 350, v1: 1900 },
    // power you can feel (round 9): the lens closes in by loadFov (share) as the club loads, and opens by kickFov degrees x power^2 at
    // contact, easing back over kickTau s; a soft tick when the pull reaches 100%
    power9: { loadFov: 0, kickFov: 0, kickTau: 0.16, loadTau: 0.09 },   // round 16: no lean-in and no kick (were 0.045 and 3), the lens holds still; the 100% tick stays
    // swing path (round 5): f = tan(phi), phi = the flick's angle from straight up (lowest point -> where it crosses the start
    // line, right +). |f| <= dead: dev 0; else dev = sign(f)(|f| - dead)/span, clamped to +-max. PURE needs |f| <= pure (plus
    // power, tempo and lie). The club's sideways tilt uses the same mapping once the finger has risen minRise px, low-passed
    // (tiltTau s). Direction fan over the ball (full swings): radii fanR0..fanR1 x swingLen, half-angle = the STRAIGHT window
    // atan(dead + 0.12 span), the PURE band atan(pure); alphas; fade in fanIn s from the press, out fanOut s from contact
    // round 16, your natural line: the median flick of your last n full swings (pulls of minPull or more, flicks within +-keep, so a
    // swipe you meant isn't counted) is taken as straight, k of it, at most cap (about 20 px over a full driver flick), from min swings.
    // It applies in full from a pull of `to`, fading out below `from` (Taylor's first shot log: his long swings flick about 0.1 left
    // of his pull line, his chips don't)
    learn: { n: 15, min: 5, k: 0.9, cap: 0.1, keep: 0.3, minPull: 0.85, from: 0.55, to: 0.9 },
    // round 22, draws and fades from the slant (Taylor: "A right leaning slant is a draw and a fade is left leaning. The degree of the
    // spin is determine by the degree of slant"). The slant is the mean of the backswing's line (press -> lowest point) and the flick's
    // (lowest point -> start line), as tan from straight up, right +. Less your natural slant (the median of your last n clean swings,
    // pulls from minPull, within keep of it, at most cap; natural0 until min swings: a right thumb's arc leans left), past `dead` it is
    // a shape of (|x| - dead) / span, at most max: + = draw, - = fade (E.SHAPE: 1 = about 19 yd of bend with the driver). It counts
    // in full from a pull of `to`, fading in from `from`. A gap between the two lines is still a miss (FEEL.path, as before).
    // baseMax: with slants on, a backswing line up to this tilt is matched by the flick (FEEL.path.baseMax 0.36 without).
    // The natural slant counts in full from a pull of natTo, fading out to none at natFrom (a short chip barely shows the thumb's arc).
    // labelMin: the shape that says DRAW / FADE on the toast
    slant: { on: true, baseMax: 0.6, dead: 0.05, span: 0.3, max: 1.5, natural0: -0.08, n: 15, min: 5, keep: 0.12, cap: 0.25, minPull: 0.85, from: 0.3, to: 0.6, labelMin: 0.33, natFrom: 0.3, natTo: 0.85 },
    path: { dead: 0.06, span: 0.9, fanLean: false, max: 1.6, pure: 0.05, baseMax: 0.36, tiltTau: 0.06, minRise: 12,
      fanR0: 0.30, fanR1: 0.55, fanA: 0.30, fanPureA: 0.45, fanLineA: 0.55, fanLineW: 1.5, fanIn: 0.25, fanOut: 0.15 },
    // camera: critically damped spring on position and look target, rate = cam.k * kToOmega (matches the old lerp's arrival
    // time); after a shot, a new aim more than orbitDeg off the camera's heading swings the camera round the ball over orbitT s
    cam: { kToOmega: 1.5, orbitDeg: 60, orbitT: 1.1, flightTopPad: 14, tiltEase: 6, tiltRise: 1.2, tiltSoft: 0.04, backT: 0.45, backOrbitT: 0.55 },
    // round 20 (Taylor, Dec 27: shorter waits): after the ball stops, settle s (putts settlePutt), then one eased move of cam.backT s to the
    // next address (an orbit round the ball adds up to cam.backOrbitT for a half turn); a hole-out shows the score for holed s before the
    // card. The shot's result toast stays up at least toastMin s (it sits above the horizon at address), until the next touch
    flow: { settle: 0.5, settlePutt: 0.4, holed: 1.4, toastMin: 1.8 },   // round 5: in flight the ball stays flightTopPad px below the HUD cards
    // round 19: the tilt starts tiltSoft rad before the ball reaches that line and blends in (need = (x + s)^2 / 4s for |x| < s), so the
    // camera's turn builds up over a few frames instead of jumping from 0 to the ball's own climb rate (a sand wedge: 6 -> 41 deg/s in
    // one frame). The ball is never higher than before (the blend is always >= the old need)
    // shaft bend (drawing only): bend'' = -w^2 (bend + c*alpha*g) - 2 z w bend', alpha = angular accel of a+b; g drops to 0
    // over releaseWidth s once the club is releaseLead s from the ball (round 5: timed by the downswing's own clock), stays 0 for
    // releaseHold s after contact so the shaft whips through the ball, then comes back over releaseBack s. droop: toe-down bow
    // out of the swing plane, as a share of the in-plane bend (so the bend reads from behind the ball)
    flex: { omega: 42, zeta: 0.2, finishZeta: 0.45, alphaTau: 0.01, alphaMax: 900, releaseLead: 0.046, releaseWidth: 0.006, releaseHold: 0.08, releaseBack: 0.12, droop: 0.5,
      c: { driver: 5.9e-4, wood: 4.4e-4, iron: 3.1e-4, wedge: 2.35e-4, putter: 0 } },   // round 8: 1.3x round 5 (peak tip about 0.23 m driver, 0.11 m irons); same spring, so it settles as fast
    tempoLift: 5.38,   // round 13.1: x0.7 with the shorter pull (7.68 before)                                       // px: the downswing clock starts at the last sample this close to the lowest point (round 7: 6 x 1.28, with the pull)
    // sounds. Impacts: noise burst (0.3 ms attack, `burst` s) through resonant bandpass modes [Hz, Q, gain]; `decay` = time to
    // -40 dB; `crack` = a direct high-passed click; `gain` = level at full strike. Turf, sand and rough are filtered noise.
    sound: {
      // round 8: real recordings (sounds.js, sources in SOUNDS.md). Every clip is cut to the same loudness; these set how loud each
      // plays (the clubs, trees and cup at the level of the synthesized sounds they replace). min: share left on the softest hit.
      // Hits play at up to +-vary of their pitch, so no two are identical
      vary: 0.025,
      // Dec 30 (Taylor: "I'm hearing like a fan whirring noise ... especially at Augusta, but it's awful"): the murmur bed was 18
      // synthesized voices on fixed pitches, a steady band of noise round 470 Hz (test/qa/hum.js: level moves 3.5 dB, 81% of it in
      // two octaves), loudest at Augusta. It is off (0, was 0.05) until a real recording replaces it; the gallery's claps, cheers,
      // oohs and groans are unchanged
      // round 17: the crowd (synthesized at load). gain: every clip; murmur: the bed at a big gallery (Augusta x1.6), ducked to 15%
      // at address; distMin: the quietest share far away (gain x clamp(25 m / distance, distMin, 1), low-passed past 120 m)
      crowd: { gain: 0.55, murmur: 0, distMin: 0.3, partners: 0.6, clapFt: 15, lastHole: 1.25 },   // round 30: partners: the playing partners' claps with no gallery (a putt from clapFt ft+, a hole-out from off the green, a birdie or better); lastHole: the gallery's reaction on a round's last hole x this
      driver: { gain: 1.2, min: 0.35 }, wood: { gain: 1.0, min: 0.35 }, iron: { gain: 0.7, min: 0.35 }, wedge: { gain: 0.5, min: 0.35 },
      putt: { gain: 0.4, min: 0.15, vFull: 4.5 },          // vFull: ball speed (m/s) for full volume
      rough: { club: 0.75, swish: 0.3 }, bunker: { club: 0.12, sand: 0.6 },   // the lie's own sound with the strike
      land: { fairway: 0.4, green: 0.3, sand: 0.4, under: 0.2, swish: 0.16, min: 0.15 },   // soft; under + swish: the rough
      canopy: { gain: 0.3, min: 0.4 }, trunk: { gain: 0.35, min: 0.45 }, cup: { gain: 0.4, min: 0.35 }, rattle: { gain: 0.14, min: 0.3 },
      pin: { gain: 0.25, min: 0.3 }, lip: { gain: 0.25, min: 1 }, water: { gain: 0.5, min: 1 },
      // round 30 (F-046): the course's background (part 11's ambience, SoundKit's regions). birds: a song's level at `near` m (x the
      // species' gain), down to `far` of it far off, with wet0..wet1 of it into the outdoor space (space: that space's level);
      // bed: the old birds recording in random stretches (eastern US courses only, x the region's bed); breeze: the breeze recording
      // (in stretches) by wind; gust: the wind's own band of noise; surf: the sea's far roar and each wave's peak (x the region's
      // surf); menu: all of it behind the clubhouse menu; variants: songs made per species; geese: the geese going over
      amb: { spread: { gapK: 1.8, arrive: [5, 14], fewer: 1 },   // Beta 1.2 (Taylor, Dec 29: "the bird noises, at least at Little Course, are intrusive"): birds 0.11 -> 0.06 (-5 dB), bed 0.1 -> 0.06, calls spaced out (SoundKit.plan)
        birds: 0.06, near: 25, far: 0.15, wet0: 0.12, wet1: 0.5, space: 0.3, bed: 0.06, menu: 0.35, variants: 4, geese: 0.4,
        breeze: { base: 0.07, perWind: 0.025, max: 0.26 }, gust: { base: 0.035, perWind: 0.012 }, surf: { roar: 0.05, wave: 0.13 } },
      eq: { db: 3, f0: 700, f1: 5000 },                    // round 30: each hit through a random +-db peak between f0 and f1 Hz (no two alike)
      ui: { tick: 0.26, chime: 0.22, fanfare: 0.24, sad: 0.11 },   // round 30: the menus' tap and mallets
      roll: { green: 0.05, fairway: 0.02, vFull: 3 },      // round 30: the rolling ball's hiss at vFull m/s and up
      // round 30 (F-047): the drop into the cup (Snd.cupDrop): the real recording (sounds.js 'drop', AGFX, CC BY 4.0) from the first knock on
      // the bottom, at gain x (soft + (1 - soft) x firmness); its rattle runs tail0 s on a slow drop up to tail1 s on a firm one; wall
      // knocks before it (over wallMin m/s, gap s apart) are the old cup take x wall; the flagstick's clank x pole. on: false = the
      // round 8 sounds per contact. On since Taylor heard it (Dec 28 22:31 CT): "That sounds way better and more realistic"; credit in Settings
      cupDrop: { on: true, gain: 0.55, soft: 0.6, tail0: 0.7, tail1: 1.65, wall: 0.6, wallMin: 0.25, wallFull: 0.9, gap: 0.05, pole: 1.1, vRef: 1.4 },   // wallFull: a knock on the wall at this m/s plays the drop firmly
      // whoosh gain = gain * power * min(1, club speed / vRef)^2; its bandpass slides f0 -> f1 with speed; tau = smoothing (s)
      whoosh: { gain: 0.22, vRef: 3000, f0: 250, f1: 1600, q: 1.1, tau: 0.008, fall: 0.12 },   // fall: fade time after contact (s)
      treeGap: 0.25, treeVRef: 45,                         // at most one tree sound per treeGap s; hit speed (m/s) for full level
    },
    tree: E.TREE,                                          // the engine's tree response (canopy e, keepT, scatterDeg, spin, ignore; trunk): changing it here changes the physics
    // hole-out: the ball keeps its speed and falls under gravity in the cup; walls (radius CUP_R - BALL_R) and the flagstick
    // bounce it (wallE, poleE), the bottom (depth) bounces it (bottomE) and takes friction; it is still by `settle` s.
    // An engine capture point outside the wall is eased back inside at no more than `push` m/s (never a jump)
    holeOut: { depth: 0.102, wallE: 0.3, poleE: 0.3, poleR: 0.0095, bottomE: 0.3, bottomFric: 0.4, rollTau: 0.07, settle: 0.6, push: 0.6, hitMin: 0.02, rattleMin: 0.1, rattleGap: 0.04, step: 0.001 },   // hitMin: slower wall contact is rolling along it. Round 29: poleR 0.0125 -> 0.0095 (a 15 mm stick x 1.25, as the cup and ball; the drawn stick too): at 12.5 mm the drawn ball had 1.8 mm between the stick and the wall, so every drop wedged
    ballCapEase: 0.3,                                      // s: ball size cap transition
    divot: { hold: 3, fade: 2.5 },                          // round 13.1: a divot shows hold s, then fades over fade s (as if it was fixed)
    map: { fov: 40, hK: 1.34, ball: 7, ring: 10 },            // round 13.1: the hole map's lens and height factor; ball marker and landing ring radii (CSS px)
    clearAim: { maxDeg: 25 },                              // round 13.1: the opening aim turns up to this far (deg) to miss the trees (E.clearAim)
    ballPx: { px: 7, maxK: 30, pinNear: 0.8, pinFar: 2.5 },   // round 13.1: the ball's smallest on-screen size (CSS px across) outside putting; at most maxK x real; faded out within pinNear..pinFar m of the pin
    ballGreenK: E.BALL_GREEN_K,                                      // round 7: the ball's drawn size on the green and during putts (x real; 1 in round 6). Round 8: the engine's own number, so the cup check uses the ball you see
    // round 8: a rolling ball is turned by its real roll up to about spinMax rad/s, easing to that limit above it. Unlimited, a putt
    // turned the markings 71-144 deg a frame, which strobes (putting's choppiness)
    spinMax: 400,                                          // round 16.2: 20 -> 400 (a guard only): the ball turns at its real roll, blurred (ballBlur)
    ballBlur: { shutter: 0.6 },                            // round 16.2: the markings' blur spans this share of the frame's turn
    tracer: { wPerM: 0.004, wMin: 0.025, wMax: 1.6, start: 0.3, coreA: 0.5, headBoost: 0.25, ballMax: 0.8, hold: 0.7, fade: 0.6 },   // half-width per m from the camera (min, max m); start taper; core alpha, x(1 + headBoost) at the flying ball; core at the ball <= ballMax x ball diameter; s (round 4: no edge, hold 1.2 -> 0.7; round 7: no glow, coreA 0.94 -> 0.5, headBoost 1.0 -> 0.25)
    // swingLen = len x height, clamped to lenMin..lenMax px (round 5). Round 6: no zone; any press can start a swing (FEEL.gesture).
    // Round 7: a longer pull for full power, 25% -> 32% of the height (lenMin / lenMax x 1.28 too: 140 / 260 px in round 6)
    // round 15 (Taylor: chips and putts too easy to overhit): the pull for full power is longer on the short clubs (`clubK`: x1 woods,
    // irons to x1.15 at the PW, wedges x1.3, putter x1.5, capped at capMax px, the rounds 7-12 length), and the wedges' power curve is
    // gentler at the low end (power.wedge since Beta 1.2), so a small pull is a small chip
    swingZone: { len: 0.224, lenMin: 125.4, lenMax: 233, clubK: [1, 1, 1, 1.02, 1.04, 1.06, 1.08, 1.11, 1.15, 1.3, 1.3, 1.3, 1.65], capMax: 332.8 },   // Beta 1.2 (Taylor: "the putting swing also just needs to go slower"): putter 1.5 -> 1.65, 10% more stroke for the same roll   // round 13.1: 30% shorter (0.32, 179.2 / 332.8 px in rounds 7-12.2) so a comfortable thumb pull reaches full
    // round 7: power from the pull fraction f = pull / swingLen on full swings: f^exp up to 1 (exp 1 = linear, as round 6), then
    // linear to the same 1.12 cap at the same full-overswing pull (f 1.12). Putts keep power = f (their roll is dMax x f^2)
    // Beta 1.2 (Taylor, Dec 29: "It feels very 0-46-100 percent"; "Chipping is also goes so far... it's hard to like keep it short"):
    // woods and irons are now linear (exp 1.25 -> 1), so the club's backswing, the % and the carry agree. PW and wedges follow `wedge`,
    // a smooth curve through [pull, power] points (was pull^1.55): a small pull is a shorter chip than before, and 60-80% come
    // at a 60-80% pull (it took 72-87%). Full pull still 100%
    power: { exp: 1, wedge: [[0, 0], [0.2, 0.05], [0.3, 0.1], [0.45, 0.22], [0.6, 0.45], [0.8, 0.76], [1, 1]] },
    // tempo (lift to the start line, full swings): at most `slow` s is OK; past it the shot loses perS per s, to at least `min`.
    // Round 7: slow and perS scaled by the pull's 1.28 so the same thumb speed scores the same (round 6: 0.34 s, 0.75 /s)
    // round 10: overswing exaggerates the swipe you made (x(1 + gain (power - 1))) with a little looseness either way; it has no side of its own.
    // A quick flick (upstroke q0 -> q1 s) on a near-full swing adds up to `add` power and exaggerates the swipe by `wild`
    over: { gain: 2.5, rnd: 0.5, dead: 0.6, max: 0.15 },   // round 16.1: from 1.6 x (his second log: full pulls 1.18-1.58, 4 of 8 past 1.45). Round 16: on the thumb's real pull, not the 1.12 cap: overswing from 1.45 x swingLen (Taylor's log: his full pulls run 1.06-1.43, median 1.2; round 15: dead 0.05 of the capped pull, 28 of his 30 full swings)   // round 15: the first 5% past full costs nothing (a natural full pull runs a little past)
    quick: { q0: 0.2, q1: 0.1, add: 0.03, wild: 0.2, p0: 0.85 },
    // round 10, the top of the swing: after `free` s of holding, the coil slowly lets go: power eases to 1 - lose over about tau s and the
    // club sinks with it (never on putts); sway: the club breathes by this share of its backswing while held
    hold: { free: 0.6, lose: 0.3, tau: 1.6, sink: 0.55, sway: 0.012, slack: 4 },
    // the wrists are a spring of their own: they lag the arms going back and fold on over the top after the hands have stopped
    arms: { fold: 0.5, from: 0.1, drop: 1.45 },
    wrist: { omega: 13, zeta: 0.62, carry: 0.05 },
    tempo: { slow: 0.3046, perS: 0.837, min: 0.6 },   // round 13.1: x0.7 / /0.7 with the shorter pull (round 7-12.2: 0.4352 s, 0.586 /s)
    // round 6 gestures: a one-finger press anywhere but a button waits for decidePx of movement; within swingDeg of straight
    // down it is a swing (the press point is the start line), anything else turns the aim. A tap does nothing in aim
    gesture: { decidePx: 10, swingDeg: 35 },
    // aim drag: rad per px of sideways drag (putter puttSens); on release the aim coasts at its last speed (measured over velWin
    // s, capped at coastMax rad/s), slowing with time constant coastTau s and stopping coastT s after release. The address
    // camera's yaw springs to the aim at camOmega rad/s (critically damped)
    // round 9: slower and speed-sensitive: a slow drag turns `slow` x sens, a quick one up to sens (finger px/s between v0 and v1), so
    // small corrections are fine and a big turn still takes one swipe; the drag is eased over tau s and glides further when let go
    aim: { sens: 0.0021, puttSens: 0.0009, slow: 0.45, v0: 120, v1: 1100, tau: 0.05, velWin: 0.08, coastMax: 0.9, coastTau: 0.14, coastT: 0.7, camOmega: 9 },
    // aim beam (round 6, replaces the always-on aim line): shows while dragging and holdT s after, then fades over fadeT s. Cream,
    // alpha at the ball (fading to fadeTo x along it), soft edges; width w0 m at the ball + wK m per m, at most wMax m
    // It ends at the full-power landing spot (with the Landing guide on, round 8: no ring there; off: lenNoGuide m) or puttPast m
    // past the cup (putts, at most puttMax m); it fades in over the first inMax m (at most 12% of it)
    beam: { holdT: 0.6, fadeT: 0.3, alpha: 0.4, fadeTo: 0.25, w0: 0.25, wK: 0.03, wMax: 6, step: 1.2, lift: 0.08, start: 0.35, inMax: 4,
      lenNoGuide: 40, puttPast: 0.5, puttMax: 30, puttW: 0.09, puttStep: 0.15, puttLift: 0.012 },
    // look mode (round 6): fly in over inT s to back/up m from the club's full-power landing spot, looking `ahead` m past it;
    // fly back over outT s. One-finger drag pans (panK x the ground under the finger), pinch zooms zoomMin..zoomMax; pan is
    // kept within panMax m. Putts: the whole green, puttBack / puttUp x its radius behind and above its centre. FOV fov
    // From that height the slope grid (12 mm above the drawn green) loses the depth test to the green itself, so in look mode
    // only it is drawn with a depth bias (gridBias: polygon offset factor, units); at address it is drawn as round 5
    look: { inT: 0.9, outT: 0.5, back: 30, up: 24, ahead: 8, fov: 52, panK: 1, panMax: 160, zoomMin: 0.5, zoomMax: 2.2, puttBack: 1.4, puttUp: 2.0, gridBias: [-4, -40],
      btnY: [0.3, 0.62] },   // the look button's centre: on the address view's horizon, kept between these shares of the height
    // address chevron (round 6): under the ball (`below` x height down), moved up if a full pull from there wouldn't fit above
    // the bottom edge (fitPad px); half-width and bob in px; "PULL DOWN · FLICK UP" under it for the first textShots shots
    hint: { chev: 9, bob: 3, below: 0.05, fitPad: 8, fitK: 1.12, textShots: 3 },   // round 7: the chevron sits where a fitK x swingLen pull fits
    // putting (round 6): one curve. Flat roll = dMax x p^2 m, p = pull / swingLen (to the 1.12 cap); E.puttSpeed turns it into
    // the ball speed for this green's stimp. No tempo penalty on putts
    putt: { dMax: 24, cap: 1.4 },   // Beta 1.1: cap, the longest putting pull (x swingLen; was 1.12, 30 m flat): a longer backstroke now reaches 47 m
    // round 25 (Taylor, Dec 28: "a little more feel based and less just like looking at the numbers"): putts by feel. No roll or
    // "plays" numbers on the pull, no putt target dashes, the green read in words; the putter has weight like round 22's clubs: the
    // head trails the thumb on a slower spring (omega, zeta; tops 120-280 ms after the thumb parks), swings through on a slower
    // spring (downOmega), meets the ball a beat after the flick (commit s; in practice the max, ~0.12 s) and follows through longer
    // (followTf). A stroke flicked before the head has got back keeps less pace: under load.free of the pull's reach, the pull is cut
    // toward load.min (at load.low); roll goes with pull^2, so at most ~19% of the roll (Taylor's quick 4 ft rhythm: ~5% short).
    // Same curve and physics as before, the same every round. on: false = round 22's putting
    puttFeel: { on: true, omega: 10, zeta: 0.9, downOmega: 12, commit: { min: 0.06, max: 0.12 }, followTf: 0.7,
      load: { free: 0.9, low: 0.5, min: 0.9 }, read: { flat: 0.05, slight: 0.15, steep: 0.35, offMin: 0.5 } },
    // flight strip (round 6): clubhead speed = launch ball speed / smash (by club class)
    stats: { smash: { driver: 1.48, wood: 1.45, hybrid: 1.40, iron: 1.35, wedge: 1.25 } },
    // round 12: shot callouts (CALLOUTS holds the lines). slice / hook are the shot's own label; pure (12.2) is a PURE label (which itself now
    // needs power >= purePow on a full swing) with the flick within purePath of the pull line (tan, 0.035 = 2 deg). The intended distance is
    // the pin, or the club's full carry (lie and power upgrades) when the pin is further. fat ("Chunked it"): a full swing that
    // finishes under fatFrac of that, and at least fatMin m short; thin ("Skulled it"): finishes off the green at least
    // thinFrac of the pin's distance, and thinMin m, past the pin along the line. longDrive: driver off the tee, total >= driveK x
    // its 100% carry with the power upgrades (a pure 100% drive on flat ground runs about 1.08x, so it takes a bigger swing or
    // help from the slope or wind); stuck (12.2): from off the green, stuckFrom m or more out, finishes on the green within
    // stuckK x the start distance of the pin, but never more than stuckMax or less than stuckMin (a 15 m chip: 0.9 m, 3 ft; 50 yd: 2.7 m);
    // longPutt: long by >= longM and >= longFrac of the putt; shortPutt: short by >= shortM and >= shortFrac; holed: a hole-out
    // that wasn't a putt, or a putt from holedFrom m or more. A shot that hit a tree is never fat or thin
    callout: { wildM: 40, wildFrac: 0.2, purePow: 0.9, purePath: 0.035, driveK: 1.15, stuckFrom: 10, stuckK: 0.06, stuckMin: 0.9, stuckMax: 3.0, fatFrac: 0.6, fatMin: 10, thinFrac: 0.25, thinMin: 15,
      longM: 2.4, longFrac: 0.35, shortM: 0.9, shortFrac: 0.25, holedFrom: 1.8,
      // round 15 (Taylor): "Yanked it" only for a snap hook: a full swing swiped yankDev or more to the hook side (a hook is 0.42), in
      // place of the hook line. Pulling past full and putts no longer yank. Results win over the swing: a tree hit says so in flight
      // (the tree pool), and a ball that ends up behind where it started (backM m back along the aim) or barely moves (a full swing
      // under dribbleFrac of where it was going, dribbleMin m short and under dribbleMax m in all) gets its own line at the end
      yankDev: 0.62, backM: 0.5, dribbleFrac: 0.3, dribbleMin: 20, dribbleMax: 40 },
    // distance label (round 6): rides gap px above the drawn ball (h px tall, font px Archivo 700) in flight and on the roll;
    // at rest it holds restT s, then fades over fadeT s
    label: { gap: 6, h: 16, font: 14, restT: 1, fadeT: 0.4 },
    hudSwingDim: 0.4,                                       // bottom buttons' opacity while swinging (round 5)
    fontWait: 1.5,                                         // s: longest wait for the brand face before the game starts without it
    pinMarker: { far: 60, near: 40, h: 18 },               // flag glyph over the pin: full above `far` m from the camera, gone under `near`; px tall
    club: { shaftR: [0.0126, 0.0075], gripR: [0.019, 0.0146], putterGripR: [0.022, 0.0177], head: 1.25, headWood: 1.35, headH: { wood: 0.5, iron: 0.65, putter: 0.5 }, putterNeckX: 0.03, seg: 8,   // round 7: putter 0.6 -> 0.5, neck 0.014 -> 0.03 m toward the heel
      // driver and woods (round 4): outline points [u, v] in (L, Dp) from the toe-face corner round the face, heel, back and toe;
      // the first faceN segments are the face. Rings: [scale toward the crown centre, height x Hh]. mark: [z0, z1 (x Dp), y0, y1 (x Hh), width m]
      wood: { outline: [[-0.46, -0.03], [-0.3, 0.008], [-0.1, 0.016], [0.1, 0.016], [0.28, 0.008], [0.43, -0.035], [0.51, -0.16], [0.53, -0.34], [0.48, -0.55], [0.35, -0.75], [0.14, -0.88], [-0.1, -0.89], [-0.31, -0.78], [-0.45, -0.58], [-0.5, -0.32]],
        faceN: 6, crown: [0.01, -0.45], sole: 0.9, skirt: 0.32, edge: [0.985, 0.62], line: [0.955, 0.7], c1: [0.78, 0.88], c2: [0.45, 0.97], bulgeZ: 0.016,
        mark: [-0.1, -0.3, 0.905, 0.985, 0.006], hosel: [0.44, 0.62, -0.1] } },   // m: shaft and grip radii (top, bottom); head scale (woods: headWood); head height factor by class (keeps the ball visible at address); radial segments
    swingSteep: { deg: [2, 0, -3, -5, -6, -7, -8, -9, -10, -10, -10, -10], from: 0, to: 0.5 },   // drawing only: degrees added to the address plane as the club goes back. Round 10: flatter, round the body (round 7 had the long clubs 4-17 steeper)
    green: { tintA: 0.30, tintH: 0.10, stripeAlpha: 0.35,   // stripeAlpha: rounds 5-16.1's single stripes (unused from round 16.2: `mow`)
      // round 16.2 turf (greenTurf): mower bands `band` m wide, the two passes' darkening a1 / a2 (green2 over green); clean-up pass
      // cleanW m wide inside the edge at cleanA; collar: the inner collarIn of it lightened collarLift toward a warm white
      mow: { band: 0.9, a1: 0.24, a2: 0.24, cleanW: 0.55, cleanA: 0.28, collarIn: 0.42, collarLift: 0.07 },
      // round 7 tint: 0.30 / 0.10 (round 6: 0.14 / 0.2; the brief's start 0.15 gave 1.9-2.2x the spread)  // height tint: x(1 + tintA*tanh((y - pin.y)/tintH)); stripes 1.7-1.9% contrast by theme
      // round 5, drawing only: the green's height difference from the cup is drawn `relief` times larger (weight w: 1 on the
      // green, 0 at the fringe's outer edge); a ball fades out of it between reliefFade[0] and [1] m above the surface.
      // Slope grid: cream lines every gridGap m, gridW CSS px wide, gridA opacity, on the exaggerated surface
      relief: 3.5, reliefReal: 1.5, reliefFade: [0.3, 1.0], gridGap: 0.9, gridW: 2.5, gridA: 0.85 },   // round 8: relief 2.5 -> 3.5, gridW 1.5 -> 2.25, gridA 0.35 -> 0.55
    roughPaint: { bandW: 6, bandContrast: 0.022, shadeW: 0.6, shadeDark: 0.08 },   // rough mowing bands (m, luma contrast) and the darker band outside the first cut (m, fraction darker)
    // rough lie decal: ellipse length along the line and width (m), darkening, soft rim (share of the radius); ball drawn sink x
    // its diameter lower, eased over sinkT s. At rest in the rough the decal stands in for the ball's contact shadow
    lie: { len: 0.36, wid: 0.28, dark: 0.12, soft: 0.45, sink: 0.25, sinkT: 0.15 },
    // round 8 landings: a bounce at least puffMin m/s hard throws n0..n1 bits of grass (radius: at least minPx CSS px across on
    // screen), up to `up` m/s, gone in life s. The first landing on the green at least markMin m/s hard leaves a ball mark, markR m
    land: { puffMin: 2.5, full: 22, n0: 7, n1: 20, r: 0.008, minPx: 5, up: 2.2, minRise: 26, life: [0.35, 0.75], tones: [0.6, -0.2, 0.4], markMin: 5, markR: [0.018, 0.027],
      scuffMin: 8 },   // round 16.2: a fairway or tee landing harder than scuffMin m/s leaves a faint scuff (matScuff: half as dark as a pitch mark)
    // round 16.2: sand landings (spawnSand, addCrater) and the lie (sandLie): grains n[0..1] by impact (full m/s), at least minPx CSS px;
    // `puffs` cloud bits of puffR m; crater radius (m) at the landing; at rest the dish is rest[0..1] m and the ball sits sink[0..1] of its
    // diameter into the sand, soft to plugged (plugV m/s impact or more)
    sandLie: { full: 18, n: [26, 70], grain: 0.006, minPx: 3, puffs: 6, puffR: 0.05, crater: [0.05, 0.09], rest: [0.045, 0.07], sink: [0.18, 0.4], plugV: 16 },   // round 13.1: marks were 0.028-0.045 m and near-black; now smaller and multiplied (x0.78 at the middle, markGeo)
    flagMark: { h: 0.6, dx: 0 },                          // G$ on the flag: mark height as a share of the flag's height; nudge right (em)
  };
  // rough lie decal (see lieDecal): built here, after FEEL
  const lieTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, '#fff'); gr.addColorStop(1 - FEEL.lie.soft, '#fff'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c);
  })();
  // black at `dark` opacity over the rough: 12% darker where it is solid, fading out over the soft rim
  const matLie = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: FEEL.lie.dark, alphaMap: lieTex, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -14 });
  const lieMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), matLie);
  lieMesh.renderOrder = 3; lieMesh.visible = false; scene.add(lieMesh);
  // clubs: flat-shaded Lambert in the brand palette, lit by the same sun and sky as the course (no chrome, no reflections).
  // Each club is three meshes on one vertex-coloured material: grip (static), shaft (bent on the CPU), head + ferrule (rides
  // the tip). r128's Lambert lights per vertex, so the facets come from un-indexed geometry with one normal per face.
  const matClub = new THREE.MeshLambertMaterial({ vertexColors: true }); matClub.flatShading = false; matClub.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <fog_fragment>', '  gl_FragColor.rgb += diffuseColor.rgb * 0.42;\n#include <fog_fragment>'); };   // r128's Lambert takes no flatShading option, so it is set directly
  const _cc = new THREE.Color();
  // add one part: col is a palette colour or fn(cx, cy, cz, nx, ny, nz) -> colour per face, in the part's own frame; m places it
  // round 35 (Taylor F-068: "You can kind of see they're poly"): parts marked smooth (wood heads) and round parts (shafts, grips,
  // necks) keep shared vertex normals, so they shade round; everything else keeps a normal per face, as before
  function clubPart(list, geo, col, m) {
    const sm = !!(geo.index && (geo.userData.smooth || geo.type === 'CylinderGeometry'));
    if (sm && geo.type !== 'CylinderGeometry') geo.computeVertexNormals();   // cylinders already carry true round normals (a recompute would tilt the seam)
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (!sm) g.computeVertexNormals();
    const p = g.attributes.position.array, nn = g.attributes.normal.array, c = new Float32Array(p.length);
    for (let i = 0; i < p.length; i += 9) {
      const hex = typeof col === 'function' ? col((p[i] + p[i + 3] + p[i + 6]) / 3, (p[i + 1] + p[i + 4] + p[i + 7]) / 3, (p[i + 2] + p[i + 5] + p[i + 8]) / 3, nn[i], nn[i + 1], nn[i + 2]) : col;
      _cc.setHex(hex); for (let k = 0; k < 9; k += 3) { c[i + k] = _cc.r; c[i + k + 1] = _cc.g; c[i + k + 2] = _cc.b; }
    }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    if (m) { g.applyMatrix4(m); if (!sm) g.computeVertexNormals(); }   // round 35: applyMatrix4 carries the smooth normals (uniform scale)
    list.push(g); geo.dispose();
  }
  function mergeParts(list) {
    let n = 0; for (const g of list) n += g.attributes.position.count;
    const P = new Float32Array(n * 3), N = new Float32Array(n * 3), C = new Float32Array(n * 3); let o = 0;
    for (const g of list) { P.set(g.attributes.position.array, o); N.set(g.attributes.normal.array, o); C.set(g.attributes.color.array, o); o += g.attributes.position.array.length; g.dispose(); }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(P, 3)); out.setAttribute('normal', new THREE.BufferAttribute(N, 3)); out.setAttribute('color', new THREE.BufferAttribute(C, 3));
    return out;
  }

  const CLUB_HEAD = 0xF0692E;   // round 10: a bright head, so the eye can follow it round
  // round 14: the catalog head in a slot (null for the House set, which keeps the round 13 look), and its finish colours
  function clubHead(i) { const id = E.CLUBS[i].item, h = id && B.HEAD[id]; return h && h.maker !== 'house' ? h : null; }
  const FINISH = { chrome: [0xD5DADF, 0xA9B0B7], satin: [0xB9BEC3, 0x8E959C], black: [0x3A3D41, 0x232527], raw: [0x9C8F7E, 0x6F6558] };
  // round 15: shape presets. Woods by outline, irons by construction, wedges by sole grind, putters by head and neck. Only shapes,
  // sizes and plain colours: no marks of any kind
  const WOOD_DIMS = [[0.122, 0.062, 0.115], [0.104, 0.043, 0.088], [0.094, 0.04, 0.064]], WOOD_CC = [460, 170, 110];
  const IRON_TYPE = {   // sx, sy: head size; T: face plate; flD / flH: sole flange depth and height; cav: perimeter frame; mus: muscle pad; back: closed hollow back
    blade: { sx: 0.95, sy: 0.95, T: 0.0072, flD: 0.010, flH: 0.010, cav: 0, mus: 1, back: 0, top: 0.0012 },
    muscle: { sx: 0.97, sy: 0.97, T: 0.0072, flD: 0.013, flH: 0.012, cav: 0.5, mus: 1, back: 0, top: 0.0016 },
    cavity: { sx: 1, sy: 1, T: 0.0062, flD: 0.018, flH: 0.013, cav: 1, mus: 0, back: 0, top: 0.0022 },
    hollow: { sx: 1.02, sy: 1, T: 0.0062, flD: 0.02, flH: 0.013, cav: 0, mus: 0, back: 0.012, top: 0.0026 },
    wide: { sx: 1.08, sy: 1.06, T: 0.0062, flD: 0.026, flH: 0.015, cav: 1, mus: 0, back: 0, top: 0.0032 },
  };
  const TOPLINE = { thin: 0.7, mid: 1, thick: 1.45 };
  const SOLE = { full: 0.02, narrow: 0.013, crescent: 0.016, wide: 0.026, thin: 0.009, cambered: 0.024 };   // wedge flange depth by grind
  // graphite shafts take their colour from the model's name (Ventus Blue, Tensei White...); steel stays bright
  const SHAFT_HUE = [['black', 0x1E1F22], ['onyx', 0x1E1F22], ['blue', 0x2A5CAA], ['red', 0xB0262A], ['white', 0xF0F0EC], ['orange', 0xE0702A], ['green', 0x2E7D4A],
    ['violet', 0x6A3FA0], ['purple', 0x6A3FA0], ['silver', 0xB8BEC4], ['frost', 0xC9CED3], ['charcoal', 0x3A3D40], ['smoke', 0x34373A], ['gold', 0xC9A227], ['teal', 0x2A9D9A],
    ['slate', 0x5A6670], ['grey', 0x8A8F94], ['gray', 0x8A8F94], ['pink', 0xD9839F], ['yellow', 0xD8B53A]];
  function shaftColour(sh) {
    if (!sh) return 0xE6F1F4;
    const n = (sh.model + ' ' + (sh.maker || '')).toLowerCase();
    const steel = sh.kind === 'putter' ? !/carbon|graphite|accra|gears|tpt|diamana|tour ad|lab|bgt/.test(n) : sh.kind === 'iron' && !/graphite|mmt|recoil|cypher|alta|axiom|mci|speeder|tensei|ust|helium|elevate graph/.test(n);
    if (steel) return /black|onyx|black pvd|matte black/.test(n) ? 0x2A2C2F : 0xE6F1F4;
    for (const [w, c] of SHAFT_HUE) if (n.indexOf(w) >= 0) return c;
    return 0x2B2D31;
  }
  const lighten = (hex, k) => { _cc.setHex(hex); _cc.r += (1 - _cc.r) * k; _cc.g += (1 - _cc.g) * k; _cc.b += (1 - _cc.b) * k; return _cc.getHex(); };
  const darken = (hex, k) => { _cc.setHex(hex); _cc.multiplyScalar(1 - k); return _cc.getHex(); };
  function clubSpec(i) {
    const c = E.CLUBS[i], hd = clubHead(i), vis = Object.assign({}, c.vis);
    if (vis.shaft) vis.shaftHex = shaftColour(B.SHAFT[vis.shaft]);
    if (c.putter) return { type: 'putter', th: 73, rArm: 0.52, Ls: 0.72, loft: 3, aTop: 26, bTop: 0, aFin: 30, bFin: 0, look: hd && hd.look, vis, cat: !!hd, pname: hd ? hd.name : '' };
    if (i <= 2 && !(hd && hd.kind !== 'wood')) {
      // round 15: woods are drawn at their own size (cc; 460cc = the round 13 driver) and outline preset
      const lk = hd && hd.look, base = WOOD_DIMS[i];
      let dims = base;
      if (lk && i === 0 && lk.dims) dims = lk.dims.map((v, k) => clamp(v, base[k] * 0.78, base[k] * 1.12));
      else if (lk && lk.cc) { const k = clamp(Math.cbrt(lk.cc / WOOD_CC[i]), 0.82, 1.1); dims = base.map((v) => v * k); }
      if (lk && (lk.shape === 'compact' || lk.shape === 'mini')) dims = [dims[0] * 0.97, dims[1] * 1.03, dims[2] * 0.94];
      return {
        type: 'wood', th: [48, 50, 53][i], rArm: 0.68, Ls: [1.0, 0.95, 0.9][i], loft: [10, 15, 21][i], graphite: true,
        dims, aTop: 122, bTop: 112, aFin: 155, bFin: 95, look: lk, vis, cat: !!hd,
      };
    }
    const t = Math.max(0, (i - 3) / 8);
    return { type: 'iron', th: lerp(56, 62, t), rArm: lerp(0.66, 0.62, t), Ls: lerp(0.85, 0.775, t), loft: c.loft * 1.2 + 6, wedge: i >= 9 || (hd && hd.kind === 'wedge'), aTop: lerp(116, 104, t), bTop: lerp(106, 98, t), aFin: lerp(150, 135, t), bFin: 92, look: hd && hd.look, vis, cat: !!hd };
  }

  const _m4 = new THREE.Matrix4(), _yAxis = new V3(0, 1, 0);
  function shearLoft(geo, loft) { const p = geo.attributes.position, k = Math.tan(loft * D2R); for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) - p.getY(i) * k); return geo; }
  // a hosel: cylinder from base along dir
  function neckGeo(base, dir, len, r0, r1, seg) { const g = new THREE.CylinderGeometry(r1, r0, len, seg).translate(0, len / 2, 0); g.applyMatrix4(_m4.compose(base, new THREE.Quaternion().setFromUnitVectors(_yAxis, dir), new V3(1, 1, 1))); return g; }
  const boxAt = (w, h, d, x, y, z, rx) => { const g = new THREE.BoxGeometry(w, h, d); if (rx) g.rotateX(rx); return g.translate(x, y, z); };
  const fract = (v) => v - Math.floor(v);
  // round 15: the grip's colours and pattern (plain shapes and bands only), per face in the grip's own frame (axis y)
  function gripColour(g, y0, y1) {
    const base = g.base, band = g.band, pat = g.pattern || 'plain', dk = darken(base, 0.18);
    return (cx, cy, cz) => {
      const a = Math.atan2(cz, cx) / (2 * Math.PI) + 0.5, v = (cy - y0) / (y1 - y0);   // a: round the grip 0..1, v: 0 at the bottom, 1 at the cap
      if (v > 0.93) return band;                                     // the band at the cap
      if (pat === 'wrap') return fract(a * 2 + v * 9) < 0.22 ? band : base;
      if (pat === 'cord') return fract(v * 34 + a * 6) < 0.5 ? dk : base;
      if (pat === 'stripes') return fract(v * 5) < 0.12 ? band : base;
      if (pat === 'twotone') return v < 0.45 ? band : base;
      if (pat === 'align') return Math.abs(a - 0.5) < 0.07 ? band : base;
      if (pat === 'dots') return fract(v * 12) < 0.35 && fract(a * 8) < 0.35 ? band : base;
      if (pat === 'hex') return (Math.floor(v * 16) + Math.floor(a * 8)) % 2 ? dk : base;
      return v < 0.06 ? band : base;                                 // plain: a thin band at the bottom too
    };
  }
  // woods: the outline preset bends the round 13 pear outline (points [u, v] in (L, Dp); x toward the heel, v back from the face)
  function woodOutline(O, shape) {
    if (!shape || shape === 'pear') return O;
    return O.map(([u, v]) => {
      const back = clamp((-v - 0.2) / 0.6, 0, 1);
      if (shape === 'square') return [u < 0 ? u * (1 + 0.1 * back) : u * (1 + 0.04 * back), v < -0.8 ? v * 0.985 : v];
      if (shape === 'triangle') { const b2 = clamp((-v - 0.5) / 0.4, 0, 1); return [u * (1 + 0.04 * (1 - back)) * (1 - 0.32 * b2), v * (1 + 0.05 * b2)]; }
      if (shape === 'round') { const a = Math.atan2(v + 0.45, u), r = 0.48; return [lerp(u, Math.cos(a) * r, 0.45), lerp(v, -0.45 + Math.sin(a) * 0.46, 0.45)]; }
      if (shape === 'compact' || shape === 'mini') return [u * 0.98, v * (1 - 0.03 * back)];
      return [u, v];
    });
  }
  // club frame: hands at the origin, shaft running down -y to the hosel; x = target direction in the swing plane
  // head frame: x toward the heel, y up, z out of the face; the sole sits on y = 0 and the face on z = 0
  function buildClubModel(i) {
    const sp = clubSpec(i), grp = new THREE.Group(), K = FEEL.club, PL = PALETTE, HS = sp.type === 'wood' ? K.headWood : K.head, SEG = K.seg;
    const th = sp.th * D2R, s = Math.sin(th), c = Math.cos(th), shaftDir = new V3(c, s, 0), vis = sp.vis || {};
    const top = 0.13, len = sp.Ls + top;
    // shaft: round 15 takes the fitted shaft's colour (graphite by its name, steel bright), bent on the CPU
    // round 22: the shaft starts just inside the grip's bottom (it hinges there; a full-length shaft poked out of the grip as a stub)
    const sTop = top - 0.27 + 0.01, sLen = sp.Ls + sTop;
    const shaftL = []; clubPart(shaftL, new THREE.CylinderGeometry(K.shaftR[0], K.shaftR[1], sLen, SEG, 12, true).translate(0, sTop - sLen / 2, 0), sp.cat && vis.shaftHex != null ? vis.shaftHex : 0xE6F1F4);
    const shaft = new THREE.Mesh(mergeParts(shaftL), matClub); grp.add(shaft);
    const tipG = new THREE.Group(); tipG.position.set(0, -sp.Ls, 0); grp.add(tipG);
    const flex = { tip: tipG, Ls: sp.Ls, gb: top - 0.27, Lf: sp.Ls + top - 0.27, last: 0, defs: [] };
    const bendable = (mesh) => { const at = mesh.geometry.attributes.position; flex.defs.push({ attr: at, base: Float32Array.from(at.array) }); };
    bendable(shaft);
    // grip: round 15 draws the fitted grip (colourway, pattern, size; putters pistol / flat / round); the House set keeps green
    const gv = vis.grip, gripL = [];
    let gr = sp.type === 'putter' ? K.putterGripR : K.gripR;
    if (gv) {
      const sz = { undersize: 0.96, standard: 1, midsize: 1.06, jumbo: 1.12, oversize: 1.12 }[gv.size] || (sp.type === 'putter' && /^\d(\.\d)?$/.test(gv.size || '') ? 0.95 + 0.06 * parseFloat(gv.size) : sp.type === 'putter' && /xl|large|jumbo|oversize/i.test(gv.size || '') ? 1.15 : 1);
      gr = sp.type === 'putter' && (gv.taper === 'none' || gv.shape === 'flat' || gv.shape === 'paddle') ? [gr[0] * sz, gr[0] * sz * 0.97] : [gr[0] * sz, gr[1] * sz];
      const g = new THREE.CylinderGeometry(gr[0], gr[1], 0.27, Math.max(SEG, 12), 16).translate(0, top - 0.135, 0);
      if (sp.type === 'putter') { const sxz = gv.shape === 'flat' || gv.shape === 'paddle' ? [1.35, 0.82] : gv.shape === 'pistol' || gv.shape === 'claw' ? [1.12, 0.9] : [1, 1]; g.scale(sxz[1], 1, sxz[0]); }
      clubPart(gripL, g, gripColour(gv, top - 0.27, top));
      clubPart(gripL, new THREE.CylinderGeometry(gr[0] * 1.04, gr[0] * 1.04, 0.012, SEG).translate(0, top + 0.004, 0), gv.band);
    } else {
      clubPart(gripL, new THREE.CylinderGeometry(gr[0], gr[1], 0.27, SEG).translate(0, top - 0.135, 0), PL.green);
      clubPart(gripL, new THREE.CylinderGeometry(gr[0] * 1.06, gr[0] * 1.06, 0.014, SEG).translate(0, top + 0.004, 0), PL.cream);
    }
    const gripMesh = new THREE.Mesh(mergeParts(gripL), matClub); grp.add(gripMesh);   // round 22: its own transform, so it turns with the arms and the shaft hinges at its bottom end
    // head parts, built in the head frame at 1x and scaled by HS about the sole/face origin
    const H = [], k = Math.tan(sp.loft * D2R), fN = new V3(0, Math.sin(sp.loft * D2R), Math.cos(sp.loft * D2R));
    let Ph, cp;
    if (sp.type === 'wood') {
      // pear-shaped head: an outline (wider at the back and heel, a flatter face; round 15: bent by the model's preset), lofted through
      // rings from the sole to a low domed crown. Colours by part: face, top-line, crown (carbon crowns: the rear panel a shade lighter), sole
      const L = sp.dims[0], Hh = sp.dims[1] * K.headH.wood, Dp = sp.dims[2], W = K.wood, lk = sp.look;
      // round 35: the outline is resampled three times finer along a smooth closed curve, so the head reads round, not faceted
      const O0 = woodOutline(W.outline, lk && lk.shape), RS = 3, O = [];
      for (let j = 0; j < O0.length; j++) { const p0 = O0[(j - 1 + O0.length) % O0.length], p1 = O0[j], p2 = O0[(j + 1) % O0.length], p3 = O0[(j + 2) % O0.length];
        for (let q = 0; q < RS; q++) { const t = q / RS, t2 = t * t, t3 = t2 * t, cr = (a, b, c2, d) => 0.5 * (2 * b + (-a + c2) * t + (2 * a - 5 * b + 4 * c2 - d) * t2 + (-a + 3 * b - 3 * c2 + d) * t3); O.push([cr(p0[0], p1[0], p2[0], p3[0]), cr(p0[1], p1[1], p2[1], p3[1])]); } }
      const N = O.length, cx = W.crown[0] * L, cz = W.crown[1] * Dp;
      const ring = (sc, y) => O.map(([u, v]) => [cx + (u * L - cx) * sc, y, cz + (v * Dp - cz) * sc]);
      const Rg = { sole: ring(W.sole, 0), skirt: ring(1, W.skirt * Hh), edge: ring(W.edge[0], W.edge[1] * Hh), line: ring(W.line[0], W.line[1] * Hh), c1: ring(W.c1[0], W.c1[1] * Hh),
        c2: ring(W.c2[0], W.c2[1] * Hh), c3: ring(W.c2[0] * 0.48, W.c2[1] * Hh + (1 - W.c2[1]) * Hh * 0.75) };
      Rg.c1b = ring((W.c1[0] + W.c2[0]) / 2 + 0.02, ((W.c1[1] + W.c2[1]) / 2 + 0.008) * Hh);   // round 35: two more crown rings, for a rounder dome
      const topP = [cx, Hh, cz], front = (j) => j < W.faceN * RS;   // outline segments 0..faceN-1 (before resampling) run along the face
      const groups = { face: [], line: [], crown: [], crown2: [], sole: [] }, weave = lk && lk.carbon;
      const tri = (g, a, b, c2) => g.push(a[0], a[1], a[2], b[0], b[1], b[2], c2[0], c2[1], c2[2]);
      const band = (A, Bq, gFront, gBack, wv) => { for (let j = 0; j < N; j++) { const q = (j + 1) % N, g = front(j) ? gFront : gBack, jj = Math.floor(j / RS); tri(wv && jj % 2 ? groups.crown2 : g, A[j], Bq[q], Bq[j]); tri(wv && jj % 2 === 0 ? groups.crown2 : g, A[j], A[q], Bq[q]); } };
      band(Rg.sole, Rg.skirt, groups.face, groups.crown);      // lower body: the face at the front, crown colour round the sides
      band(Rg.skirt, Rg.edge, groups.face, groups.crown);
      band(Rg.edge, Rg.line, groups.line, groups.crown);       // the thin top-line along the face only
      band(Rg.line, Rg.c1, groups.crown, groups.crown);
      band(Rg.c1, Rg.c1b, groups.crown, groups.crown);
      band(Rg.c1b, Rg.c2, groups.crown, groups.crown);
      band(Rg.c2, Rg.c3, weave ? groups.crown2 : groups.crown, weave ? groups.crown2 : groups.crown);
      for (let j = 0; j < N; j++) { const q = (j + 1) % N; tri(weave ? groups.crown2 : groups.crown, Rg.c3[j], Rg.c3[q], topP); tri(groups.sole, Rg.sole[q], Rg.sole[j], [cx, 0, cz]); }   // round 15: a carbon crown's rear panel a shade lighter
      // round 35: each colour panel is one smooth surface (shared corners, so the light rolls across the crown), with a crease only where
      // panels meet (face edge, top-line, sole), like the real head
      const mk = (arr) => {
        const idx = [], pos = [], seen = new Map();
        for (let i = 0; i < arr.length; i += 3) { const key = Math.round(arr[i] * 1e6) + ',' + Math.round(arr[i + 1] * 1e6) + ',' + Math.round(arr[i + 2] * 1e6); let v = seen.get(key); if (v == null) { v = pos.length / 3; seen.set(key, v); pos.push(arr[i], arr[i + 1], arr[i + 2]); } idx.push(v); }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.userData.smooth = true; return shearLoft(g, sp.loft);
      };
      const crownC = lk ? lk.crown : CLUB_HEAD;
      H.push([mk(groups.face), lk ? lk.face : PL.green], [mk(groups.line), lk ? lk.accent : PL.cream], [mk(groups.crown), crownC], [mk(groups.sole), lk ? lk.sole : PL.cream2]);
      if (groups.crown2.length) H.push([mk(groups.crown2), lighten(crownC, 0.07)]);
      // alignment mark: a short bar on the crown, just behind the top-line, along the target line (catalog heads: a plain light grey)
      { const z0 = W.mark[0] * Dp, z1 = W.mark[1] * Dp, y0 = W.mark[2] * Hh, y1 = W.mark[3] * Hh, ml = Math.hypot(z1 - z0, y1 - y0);
        const g = new THREE.BoxGeometry(W.mark[4] * (lk ? 0.6 : 1), 0.0016, ml * (lk ? 0.7 : 1)); g.rotateX(Math.atan2(y1 - y0, -(z1 - z0))); g.translate(cx * 0.2, (y0 + y1) / 2 + 0.0004, (z0 + z1) / 2);
        H.push([shearLoft(g, sp.loft), lk ? 0xD9DCDF : PL.yellow]); }
      // round 15: sole weight ports and a weight track (plain discs and a rail)
      if (lk && lk.ports) for (let p = 0; p < Math.min(4, lk.ports); p++) {
        const g = new THREE.CylinderGeometry(0.0075, 0.0075, 0.0016, 10).translate(cx + (p - (lk.ports - 1) / 2) * L * 0.28, -0.0006, cz - Dp * (p % 2 ? 0.15 : 0.32));
        H.push([shearLoft(g, sp.loft), lk.accent]);
      }
      if (lk && (lk.track === 'front' || lk.track === 'back')) { const g = boxAt(L * 0.62, 0.0018, 0.008, cx, -0.0006, lk.track === 'front' ? -Dp * 0.12 : -Dp * 0.78); H.push([shearLoft(g, sp.loft), lighten(lk.sole, 0.25)]); }
      const base = new V3(L * W.hosel[0], Hh * W.hosel[1], Dp * W.hosel[2] - Hh * W.hosel[1] * k);
      H.push([neckGeo(base, shaftDir, 0.034, 0.0078, 0.0068, SEG), lk ? darken(lk.accent, 0.2) : PL.cream2]);
      Ph = base.clone().addScaledVector(shaftDir, 0.034);
      // contact point: on the face (its bulge included) at the ball's centre height, a touch toward the toe
      cp = new V3(-L * 0.02 * HS, E.BALL_R, W.bulgeZ * Dp * HS - E.BALL_R * k);
    } else if (sp.type === 'iron') {
      // round 15: the construction preset (blade, muscle cavity, cavity back, hollow body, wide-sole game improvement) sets the head's
      // size, the face plate, the sole flange, the perimeter frame and the top-line; wedges take their sole width from the grind
      const lk = sp.look, ty = IRON_TYPE[(lk && lk.type) || (sp.wedge ? 'blade' : 'cavity')] || IRON_TYPE.cavity;
      const sx = (sp.wedge ? 1.05 : 1) * (sp.cat ? ty.sx : 1), sy = (sp.wedge ? 1.14 : 1) * K.headH.iron * (sp.cat ? ty.sy : 1);
      const off = sp.cat ? -clamp(lk.offset != null ? lk.offset : 0.3, 0, 1) * 0.004 : 0;   // offset: the blade sits behind the hosel
      const P = (x, y) => [x * sx, y * sy];
      const sh = new THREE.Shape();
      sh.moveTo(...P(0.03, 0)); sh.lineTo(...P(-0.028, 0));
      sh.quadraticCurveTo(...P(-0.044, 0.001), ...P(-0.045, 0.02));
      sh.quadraticCurveTo(...P(-0.046, 0.046), ...P(-0.03, 0.05));
      sh.lineTo(...P(0.024, 0.037));
      sh.quadraticCurveTo(...P(0.034, 0.035), ...P(0.035, 0.026));
      sh.lineTo(...P(0.035, 0.008)); sh.quadraticCurveTo(...P(0.035, 0), ...P(0.03, 0));
      const T = sp.cat ? ty.T + (ty.back || 0) : 0.0085;
      const ib = Math.min(0.0007, T * 0.18), blade = new THREE.ExtrudeGeometry(sh, { depth: T - ib * 2, bevelEnabled: true, bevelThickness: ib, bevelSize: ib, bevelOffset: -ib, bevelSegments: 2, curveSegments: 10 });   // round 35: softly rounded edges
      blade.translate(0, 0, ib);
      blade.translate(0, 0, -T + off); shearLoft(blade, sp.loft);
      const fk = vis.finish || (lk && lk.finish), fin = lk && (FINISH[fk] || FINISH.chrome);   // round 14: the line's finish; round 15: the finish you picked
      const bodyC = lk ? (vis.finishHex != null ? vis.finishHex : lk.body != null && !vis.finish ? lk.body : fin[0]) : CLUB_HEAD, faceC = lk ? (vis.finishHex != null ? darken(vis.finishHex, 0.18) : fin[1]) : PL.cream2;
      const badgeC = lk ? (lk.badge != null ? lk.badge : lk.accent) : PL.green;
      H.push([blade, (cx, cy, cz, nx, ny, nz) => nx * fN.x + ny * fN.y + nz * fN.z > 0.82 ? faceC : bodyC]);
      // sole flange: depth by construction (or the wedge's grind), narrower toward the toe on a crescent sole
      const flD = sp.cat ? (sp.wedge && vis.sole && SOLE[vis.sole] ? SOLE[vis.sole] : ty.flD) : 0.018, flH = sp.cat ? ty.flH : 0.015;
      const cres = vis.sole === 'crescent' || vis.sole === 'thin' ? 0.6 : 1;
      const fl = new THREE.Shape();
      fl.moveTo(...P(0.028, 0)); fl.lineTo(...P(-0.03, 0)); fl.quadraticCurveTo(...P(-0.043, 0.002), ...P(-0.042, flH * cres));
      fl.lineTo(...P(0.03, flH)); fl.quadraticCurveTo(...P(0.032, 0.004), ...P(0.028, 0));
      const fb2 = Math.min(0.0008, flD * 0.15), flange = new THREE.ExtrudeGeometry(fl, { depth: flD - fb2 * 2, bevelEnabled: true, bevelThickness: fb2, bevelSize: fb2, bevelOffset: -fb2, bevelSegments: 2, curveSegments: 10 });
      flange.translate(0, 0, fb2);
      flange.translate(0, 0, -flD - T * 0.6 + off); shearLoft(flange, sp.loft * 0.5);
      H.push([flange, vis.sole === 'cambered' ? lighten(bodyC, 0.08) : bodyC]);
      if (sp.cat) {
        const zb = -T + off - 0.0009;   // just behind the face plate
        const tl = ty.top * (TOPLINE[lk.topline] || 1);   // top-line: a strip along the top edge
        { const ax = -0.03 * sx, ay = 0.05 * sy, bx = 0.024 * sx, by = 0.037 * sy, ln = Math.hypot(bx - ax, by - ay), g = new THREE.BoxGeometry(ln, 0.0022, tl * 2 + 0.002);
          g.rotateZ(Math.atan2(by - ay, bx - ax)); g.translate((ax + bx) / 2, (ay + by) / 2 - 0.0011, zb - tl); H.push([shearLoft(g, sp.loft), bodyC]); }
        if (ty.cav) {   // perimeter frame round the toe and along the top of the cavity
          const d = 0.006 * ty.cav;
          H.push([shearLoft(boxAt(0.006 * sx, 0.034 * sy, d, -0.04 * sx, 0.024 * sy, zb - d / 2), sp.loft), bodyC]);
          H.push([shearLoft(boxAt(0.05 * sx, 0.004 * sy, d, -0.004 * sx, 0.041 * sy, zb - d / 2), sp.loft), bodyC]);
        }
        if (ty.mus) H.push([shearLoft(boxAt(0.05 * sx, 0.014 * sy, 0.004, -0.006 * sx, 0.016 * sy, zb - 0.002), sp.loft), bodyC]);   // a muscle pad low behind the sweet spot
        H.push([shearLoft(boxAt((ty.back ? 0.05 : 0.026) * sx, (ty.back ? 0.022 : 0.013) * sy, 0.0018, -0.004 * sx, 0.026 * sy, zb - (ty.mus ? 0.004 : ty.cav ? 0.002 : 0) - 0.0002), sp.loft), badgeC]);   // a plain colour panel (no marks)
      } else { const y = 0.024 * sy; H.push([boxAt(0.026 * sx, 0.013 * sy, 0.002, -0.004, y, -T - 0.0009 - y * k, -sp.loft * D2R), badgeC]); }   // House: the round 13 back panel
      for (let g = 0; g < 4; g++) { const y = (0.012 + g * 0.0065) * sy; H.push([boxAt(0.046 * sx, 0.0013, 0.0012, -0.006, y, 0.0005 - y * k + off, -sp.loft * D2R), lk ? darken(faceC, 0.35) : PL.green]); }   // grooves
      const base = new V3(0.031 * sx, 0.03 * sy, -0.005 - 0.03 * sy * k);
      H.push([neckGeo(base, shaftDir, 0.058, 0.0076, 0.0066, SEG), lk ? bodyC : PL.cream2]);
      Ph = base.clone().addScaledVector(shaftDir, 0.058);
      cp = new V3(-0.006 * HS, E.BALL_R, -E.BALL_R * k + off * HS);
    } else {
      // round 15: putter heads by shape (blade, Anser-style, mid mallet, fang, big mallet, L.A.B. styles), drawn low (headH) so the
      // ball shows above them at address; neck by type; sight lines, dots or an arc in the model's paint colour
      const pl = sp.look, Hh = 0.024 * K.headH.putter;
      // round 35 (Taylor: "Is the lab DF3 in the game... why doesn't it look like the attached photo?"): each model's real plan-view
      // family, from its name (round-35/putter-shapes.md): the DF3's bar and ring, two-ball, Spider wings, Jailbird stripes, frames,
      // half-moons, winged mid-mallets and the VZN's hexagon. Anything not named keeps its catalog shape
      const shape = pl ? putterArch(sp.pname || '', pl.shape) : 'house', D0 = pl && pl.dims ? pl.dims : null;
      const Lp = clamp(D0 ? D0[0] : shape === 'blade' || shape === 'anser' || shape === 'labblade' ? 0.09 : shape === 'midmallet' ? 0.095 : 0.105, 0.08, 0.125);
      const Dp = clamp(D0 ? D0[2] : { blade: 0.03, anser: 0.03, labblade: 0.032, midmallet: 0.06, fang: 0.09, mallet: 0.09, labdf: 0.1, labmezz: 0.075, house: 0.074 }[shape] || 0.074, 0.026, 0.115);
      const bodyC = pl ? (vis.finishHex != null ? vis.finishHex : pl.body) : PL.green, faceC = pl ? pl.face : PL.green2, sightC = pl ? pl.sight : PL.cream, inlayC = pl && pl.inlay != null ? pl.inlay : null;
      // round 35 (Taylor F-068: "You can kind of see they're poly"): bodies get a soft rounded edge and smoother curves; thin inlays stay flat
      const ext = (shp, h, y0) => {
        const bv = h > 0.004 ? Math.min(0.0014, h * 0.14) : 0;
        const g = new THREE.ExtrudeGeometry(shp, bv ? { depth: h - bv * 2, bevelEnabled: true, bevelThickness: bv, bevelSize: bv, bevelOffset: -bv, bevelSegments: 3, curveSegments: 14 } : { depth: h, bevelEnabled: false, curveSegments: 14 });
        g.rotateX(-Math.PI / 2); g.translate(0, (y0 || 0) + bv, 0); return g;
      };
      // through-holes (Taylor: "they're holes if you actually look at it"): wound against the outline, so r128 builds inward-facing walls
      const hole = (sh, pts) => { if (THREE.ShapeUtils.isClockWise(pts.map((q) => new THREE.Vector2(q[0], q[1])))) pts = pts.slice().reverse(); const pth = new THREE.Path(); pth.moveTo(pts[0][0], pts[0][1]); for (let q = 1; q < pts.length; q++) pth.lineTo(pts[q][0], pts[q][1]); sh.holes.push(pth); return sh; };
      const holeC = (sh, x, y, r) => { const pth = new THREE.Path(); pth.absarc(x, y, r, 0, Math.PI * 2, false); sh.holes.push(pth); return sh; };
      const half = Lp / 2;
      const outline = (pts) => { const sh = new THREE.Shape(); sh.moveTo(pts[0][0], pts[0][1]); for (let q = 1; q < pts.length; q++) { const p = pts[q]; if (p.length === 4) sh.quadraticCurveTo(p[0], p[1], p[2], p[3]); else sh.lineTo(p[0], p[1]); } return sh; };
      let alignLen = Dp * 0.6, prongX = null, neckZ = null, sightKind = null, tStem = null;
      if (shape === 'house') {   // the round 7 mallet
        const sh = new THREE.Shape(); sh.moveTo(0.056, 0); sh.lineTo(-0.056, 0); sh.bezierCurveTo(-0.064, 0.03, -0.05, 0.072, 0, 0.074); sh.bezierCurveTo(0.05, 0.072, 0.064, 0.03, 0.056, 0);
        H.push([ext(sh, Hh), bodyC]);
      } else if (shape === 'blade' || shape === 'anser' || shape === 'labblade') {
        // a face bar the full height, a lower flange behind it, and heel and toe bumpers (Anser-style: squarer and a touch longer)
        const r = shape === 'anser' ? 0.004 : 0.008, fb = 0.011;
        H.push([ext(outline([[half, 0], [-half, 0], [-half, fb], [half, fb]]), Hh), bodyC]);
        H.push([ext(outline([[half - 0.002, fb], [-half + 0.002, fb], [-half + 0.002, Dp - r], [-half + 0.002 + r, Dp, -half + r * 2, Dp], [half - r * 2, Dp], [half - 0.002, Dp, half - 0.002, Dp - r]]), Hh * 0.5), inlayC != null ? inlayC : bodyC]);
        for (const sx2 of [-1, 1]) H.push([ext(outline([[sx2 * half, fb], [sx2 * (half - 0.014), fb], [sx2 * (half - 0.014), Dp * 0.85], [sx2 * half, Dp * 0.85]]), Hh * 0.9), bodyC]);
        if (shape === 'labblade') H.push([boxAt(0.01, Hh * 0.8, Dp * 0.5, half - 0.02, Hh * 1.2, -Dp * 0.4), bodyC]);   // the heel riser
        alignLen = fb * 0.9;
      } else if (shape === 'midmallet' || shape === 'labmezz') {
        const back = shape === 'labmezz' ? [[half, 0], [-half, 0], [-half, Dp * 0.45, -half * 0.95, Dp * 0.95], [-half * 0.3, Dp, 0, Dp * 0.86], [half * 0.3, Dp, half * 0.95, Dp * 0.95], [half, Dp * 0.45, half, 0]]
          : [[half, 0], [-half, 0], [-half, Dp * 0.55, -half * 0.7, Dp], [half * 0.7, Dp], [half, Dp * 0.55, half, 0]];
        H.push([ext(outline(back), Hh), bodyC]);
        if (inlayC != null) H.push([ext(outline([[half * 0.6, Dp * 0.3], [-half * 0.6, Dp * 0.3], [-half * 0.45, Dp * 0.8], [half * 0.45, Dp * 0.8]]), 0.0008, Hh), inlayC]);
      } else if (shape === 'fang') {
        const fb = 0.022, pw = 0.02;
        H.push([ext(outline([[half, 0], [-half, 0], [-half, fb], [half, fb]]), Hh), bodyC]);
        for (const sx2 of [-1, 1]) H.push([ext(outline([[sx2 * half, fb], [sx2 * (half - pw), fb], [sx2 * (half - pw * 0.8), Dp], [sx2 * (half - 0.004), Dp, sx2 * half, Dp * 0.85]]), Hh * 0.85), inlayC != null ? inlayC : bodyC]);
        H.push([ext(outline([[0.012, fb], [-0.012, fb], [-0.008, Dp * 0.55], [0.008, Dp * 0.55]]), Hh * 0.55), bodyC]);   // the centre spine
        prongX = half - pw * 0.45;
      } else if (shape === 'labdf') {   // a wide, flat, deep head with a scooped back
        H.push([ext(outline([[half, 0], [-half, 0], [-half, Dp * 0.7, -half * 0.75, Dp], [-half * 0.2, Dp, 0, Dp * 0.8], [half * 0.2, Dp], [half * 0.75, Dp, half, Dp * 0.7], [half, 0]]), Hh), bodyC]);
        if (inlayC != null) H.push([ext(outline([[half * 0.75, Dp * 0.25], [-half * 0.75, Dp * 0.25], [-half * 0.6, Dp * 0.7], [half * 0.6, Dp * 0.7]]), 0.0008, Hh), inlayC]);
        alignLen = Dp * 0.75;
      } else if (shape === 'labdf3') {   // L.A.B. DF3 (Taylor's photo): a flat face bar, a short bridge, and a D-shaped ring with a ball-sized hole
        const L = Lp, a = 0.33 * L;
        H.push([ext(outline([[half, 0], [-half, 0], [-half, 0.19 * L], [-half + 0.05 * L, 0.24 * L], [half - 0.05 * L, 0.24 * L], [half, 0.19 * L]]), Hh), bodyC]);
        H.push([ext(outline([[0.11 * L, 0.2 * L], [-0.11 * L, 0.2 * L], [-0.11 * L, a + 0.06 * L], [0.11 * L, a + 0.06 * L]]), Hh), bodyC]);
        H.push([ext(holeC(outline([[0.45 * L, a], [-0.45 * L, a], [-0.45 * L, a + 0.72 * L, 0, a + 0.72 * L], [0.45 * L, a + 0.72 * L, 0.45 * L, a]]), 0, 0.63 * L, 0.2 * L), Hh * 0.92), bodyC]);
        neckZ = a; sightKind = 'T'; alignLen = 0.36 * L;
      } else if (shape === 'twoball') {   // Odyssey 2-Ball: a face bar, a round back, two white discs the size of a ball
        H.push([ext(outline([[half, 0], [-half, 0], [-half, Dp * 0.45], [-half, Dp, 0, Dp], [half, Dp, half, Dp * 0.45]]), Hh), bodyC]);
        sightKind = 'balls';
      } else if (shape === 'spider') {   // TaylorMade Spider: a face body, a centre channel, and two wings flaring to the full width at the back
        const sh = outline([[half, 0], [-half, 0], [-half, Dp * 0.3], [-half * 1.04, Dp * 0.98, -half * 0.86, Dp], [-half * 0.2, Dp * 0.86], [half * 0.2, Dp * 0.86], [half * 0.86, Dp], [half * 1.04, Dp * 0.98, half, Dp * 0.3]]);
        for (const sx2 of [-1, 1]) hole(sh, [[sx2 * half * 0.3, Dp * 0.34], [sx2 * half * 0.78, Dp * 0.34], [sx2 * half * 0.86, Dp * 0.82], [sx2 * half * 0.34, Dp * 0.74]]);
        H.push([ext(sh, Hh), bodyC]);
        H.push([ext(outline([[half * 0.16, Dp * 0.06], [-half * 0.16, Dp * 0.06], [-half * 0.16, Dp * 0.84], [half * 0.16, Dp * 0.84]]), 0.0008, Hh), inlayC != null ? inlayC : 0xE9E9E6]);
        alignLen = Dp * 0.78;
      } else if (shape === 'jailbird') {   // Odyssey Jailbird: a big squared mallet with two white stripes front to back
        H.push([ext(outline([[half, 0], [-half, 0], [-half, Dp * 0.85, -half * 0.86, Dp], [half * 0.86, Dp], [half, Dp * 0.85, half, 0]]), Hh), bodyC]);
        for (const sx2 of [-1, 1]) H.push([ext(outline([[sx2 * half * 0.22, Dp * 0.05], [sx2 * half * 0.5, Dp * 0.05], [sx2 * half * 0.5, Dp * 0.95], [sx2 * half * 0.22, Dp * 0.95]]), 0.0008, Hh), 0xF2F2F0]);
        if ((pl.align || 'line') === 'line') sightKind = 'none';   // the stripes are the aid; a Half Ball keeps its arc
      } else if (shape === 'frame') {   // frame mallets (PING Craz-E and Ketsch, L.A.B. DF 2.1 and Reno): rails round a big open window
        const sh = outline([[half, 0], [-half, 0], [-half * 1.02, Dp * 0.85, -half * 0.85, Dp], [half * 0.85, Dp], [half * 1.02, Dp * 0.85, half, 0]]);
        hole(sh, [[half * 0.62, Dp * 0.3], [-half * 0.62, Dp * 0.3], [-half * 0.62, Dp * 0.82], [half * 0.62, Dp * 0.82]]);
        H.push([ext(sh, Hh), bodyC]);
        H.push([ext(outline([[0.007, Dp * 0.25], [-0.007, Dp * 0.25], [-0.007, Dp * 0.86], [0.007, Dp * 0.86]]), Hh), bodyC]);   // the centre rail the line sits on
        alignLen = Dp * 0.8; sightKind = 'rail';
      } else if (shape === 'halfmoon' || shape === 'fetch') {   // half-moon mid-mallets (L.A.B. OZ, Odyssey Rossie, PING Mundy); PING Fetch adds a ball hole
        const sh = outline([[half, 0], [-half, 0], [-half, Dp * 0.22], [-half, Dp, 0, Dp], [half, Dp, half, Dp * 0.22]]);
        const fr = Math.min(0.0215, Dp * 0.3);
        if (shape === 'fetch') holeC(sh, 0, Dp * 0.6, fr);
        H.push([ext(sh, Hh), bodyC]);
        alignLen = shape === 'fetch' ? Math.max(0.008, Dp * 0.6 - fr - 0.006) : Dp * 0.7;
      } else if (shape === 'wing') {   // winged mid-mallets (Scotty Phantom 5 and 9, PING Ally Blue, Odyssey Ten): wings sweep back round an open notch
        const sh = outline([[half, 0], [-half, 0], [-half, Dp * 0.45], [-half * 0.95, Dp, -half * 0.62, Dp], [-half * 0.3, Dp], [-half * 0.3, Dp * 0.55], [half * 0.3, Dp * 0.55], [half * 0.3, Dp], [half * 0.62, Dp], [half * 0.95, Dp, half, Dp * 0.45]]);
        H.push([ext(sh, Hh), bodyC]);
        if (inlayC != null) H.push([ext(outline([[half * 0.62, Dp * 0.12], [-half * 0.62, Dp * 0.12], [-half * 0.5, Dp * 0.45], [half * 0.5, Dp * 0.45]]), 0.0008, Hh), inlayC]);
        alignLen = Dp * 0.5;
      } else if (shape === 'vzn') {   // L.A.B. VZN: six-sided with a small square hole
        const sh = outline([[half * 0.85, 0], [-half * 0.85, 0], [-half, Dp * 0.35], [-half * 0.45, Dp], [half * 0.45, Dp], [half, Dp * 0.35]]);
        hole(sh, [[0.011, Dp * 0.45 - 0.011], [-0.011, Dp * 0.45 - 0.011], [-0.011, Dp * 0.45 + 0.011], [0.011, Dp * 0.45 + 0.011]]);
        H.push([ext(sh, Hh), bodyC]);
        sightKind = 'T'; alignLen = 0.3 * Lp; tStem = Math.max(0.004, Dp * 0.45 - 0.011 - 0.12 * Lp - 0.004);   // the stem stops short of the square hole
      } else {   // mallet: a big rounded high-MOI head
        H.push([ext(outline([[half, 0], [-half, 0], [-half * 1.02, Dp * 0.6, -half * 0.75, Dp], [half * 0.75, Dp], [half * 1.02, Dp * 0.6, half, 0]]), Hh), bodyC]);
        if (inlayC != null) H.push([ext(outline([[half * 0.7, Dp * 0.35], [-half * 0.7, Dp * 0.35], [-half * 0.55, Dp * 0.88], [half * 0.55, Dp * 0.88]]), 0.0008, Hh), inlayC]);
      }
      const Hi = Math.min(0.016, Hh * 0.9);                                                                       // round 7: the insert no taller than the body
      H.push([boxAt(Lp * 0.82, Hi, 0.0018, 0, Hi / 2 + 0.002, 0.0006), faceC]);                                 // face insert
      const al = pl ? pl.align || 'line' : 'house', yT = (shape === 'blade' || shape === 'anser' || shape === 'labblade' ? Hh : Hh) + 0.0004;
      if (sightKind === 'T') { const st = tStem != null ? tStem : 0.2 * Lp; H.push([boxAt(alignLen, 0.0008, 0.0024, 0, yT, -0.12 * Lp), sightC]); H.push([boxAt(0.0024, 0.0008, st, 0, yT, -0.12 * Lp - st / 2), sightC]); }
      else if (sightKind === 'rail') H.push([boxAt(0.0022, 0.0008, alignLen * 0.75, 0, yT, -Dp * 0.25 - alignLen * 0.375), sightC]);
      else if (sightKind === 'balls') { const r = Math.min(0.0215, Dp * 0.19); for (const z of [0.3, 0.72]) { H.push([new THREE.CylinderGeometry(r, r, 0.0008, 40).translate(0, yT, -Dp * z), 0x151515]); H.push([new THREE.CylinderGeometry(r * 0.9, r * 0.9, 0.0009, 40).translate(0, yT + 0.0001, -Dp * z), 0xF4F4F0]); } }
      else if (sightKind === 'none') { /* the stripes are the aid */ }
      else if (al === 'house') for (const x of [-0.0058, 0.0058]) H.push([boxAt(0.0026, 0.0008, 0.058, x, Hh + 0.0003, -0.036), sightC]);
      else if (al === 'line') H.push([boxAt(0.0022, 0.0008, alignLen, 0, yT, -alignLen / 2 - 0.002), sightC]);
      else if (al === 'lines') for (const x of [-0.0065, 0, 0.0065]) H.push([boxAt(0.0018, 0.0008, alignLen * (x ? 0.85 : 1), x, yT, -alignLen / 2 - 0.002), sightC]);
      else if (al === 'dots') for (const z of [0.4, 0.75]) H.push([new THREE.CylinderGeometry(0.0105, 0.0105, 0.0008, 16).translate(0, yT, -Dp * z), sightC]);
      else if (al === 'arc') { H.push([new THREE.CylinderGeometry(0.0105, 0.0105, 0.0008, 16, 1, false, Math.PI / 2, Math.PI).translate(0, yT, -Dp * 0.45), sightC]); H.push([boxAt(0.0018, 0.0008, Dp * 0.3, 0, yT, -Dp * 0.25), sightC]); }
      if (prongX != null && al !== 'none') for (const x of [-prongX, prongX]) H.push([boxAt(0.0018, 0.0008, Dp * 0.55, x, Hh * 0.85 + 0.0004, -Dp * 0.55), sightC]);
      // necks: plumber's and L-necks rise from the heel on a short post; centre and onset necks sit near the middle; slant and flow
      // necks come straight off the heel
      const neck = pl ? pl.neck || 'plumber' : 'house', nx = neck === 'center' ? 0.012 : neck === 'onset' ? 0.016 : neck === 'single' || neck === 'double' ? 0.026 : K.putterNeckX;
      let base = new V3(neckZ != null ? 0 : nx, Hh - 0.002, neckZ != null ? -neckZ : -0.009), nl = 0.056;
      if (neck === 'plumber' || neck === 'lneck' || neck === 'jet' || neck === 'double') {
        const ph = neck === 'jet' ? 0.006 : 0.011;
        H.push([boxAt(0.007, ph, 0.006, nx - 0.004, Hh + ph / 2 - 0.001, -0.006), bodyC]);
        H.push([boxAt(0.01, 0.005, 0.006, nx, Hh + ph - 0.002, -0.006), bodyC]);
        base = new V3(nx + 0.002, Hh + ph - 0.001, -0.006); nl = 0.05 - ph;
      } else if (neck === 'flow' || neck === 'slant') { base = new V3(nx - 0.004, Hh - 0.002, -0.012); nl = 0.05; }
      H.push([neckGeo(base, shaftDir, nl, 0.0056, 0.005, SEG), pl ? bodyC : PL.cream2]);
      Ph = base.clone().addScaledVector(shaftDir, nl);
      cp = new V3(0, E.BALL_R, 0);
    }
    // head axes in the club frame: heel-ward (0, c, -s), up (0, s, c), face normal (1, 0, 0); scaled by HS about its origin
    const hq = new THREE.Quaternion().setFromRotationMatrix(_m4.makeBasis(new V3(0, c, -s), new V3(0, s, c), new V3(1, 0, 0)));
    const hp = Ph.clone().multiplyScalar(HS).applyQuaternion(hq).negate();
    const hm = new THREE.Matrix4().compose(hp, hq, new V3(HS, HS, HS));
    const headL = [];
    for (const [g, col] of H) clubPart(headL, g, col, hm);
    // ferrule where the shaft meets the hosel (tip frame): yellow on the House set, black on catalog clubs
    clubPart(headL, new THREE.CylinderGeometry(K.shaftR[1] * 1.25, K.shaftR[1] * 1.35, 0.03, SEG).translate(0, 0.015, 0), sp.cat ? 0x141414 : PL.yellow);
    tipG.add(new THREE.Mesh(mergeParts(headL), matClub));
    return { grp, gripMesh, sp, flex, meshes: 3, cp: cp.clone().applyQuaternion(hq).add(hp).add(tipG.position) };
  }

  // round 35: a putter's plan-view family from its model name (round-35/putter-shapes.md); others keep the catalog's shape
  function putterArch(n, sh) {
    if (/\bDF3/.test(n)) return 'labdf3';
    if (/DF 2\.1|Reno|Craz-E|Ketsch/.test(n)) return 'frame';
    if (/VZN/.test(n)) return 'vzn';
    if (/^OZ\.|Rossie|Mundy|Santa Fe|Soto/.test(n)) return 'halfmoon';
    if (/Fetch/.test(n)) return 'fetch';
    if (/2-Ball|Two-?Ball/i.test(n) && !/Blade|V-Line/.test(n)) return 'twoball';
    if (/Jailbird/.test(n)) return 'jailbird';
    if (/^Spider/.test(n)) return 'spider';
    if (/Phantom (5|9|3)|Ally Blue|^Ten$|#10/.test(n)) return 'wing';
    return sh;
  }
  const clubRoot = new THREE.Group(), planeG = new THREE.Group();
  clubRoot.add(planeG); scene.add(clubRoot); clubRoot.visible = false;
  const clubModels = {};
  let curClub = null;
  // a: arm angle and b: wrist hinge, both in degrees (+ back, - through). alpha: path tilt from finger drift
  const CV = { ci: -1, spec: null, a: 0, v: 0, b: 0, phase: 'address', aS: 0, bS: 0, v0: 0, v1: 0, t: 0, Tc: 0.1, Tf: 0.7, nF: 4, aFin: 0, bFin: 0, alpha: 0, shot: null, hit: false,
    bend: 0, bendV: 0, flexC: 0, flexTh: 0, flexW: 0, flexAl: 0, flexInit: false,
    pseq: -1, tSub: 0, bBack: false, vAppr: 0, flexAa: 0, flexVp: null,
    tau: 0, Test: 0, Traw: 0, tr0: 0, a0: 0, v0top: 0, alphaT: 0, subRem: 0, hitSince: null };
  function flexClass(i) { const c = E.CLUBS[i]; return c.putter ? 'putter' : i === 0 ? 'driver' : i <= 2 ? 'wood' : i >= 8 ? 'wedge' : 'iron'; }
  function stepFlex(h) {
    const F = FEEL.flex, th = (CV.a + CV.b) * D2R;
    if (!CV.flexInit) { CV.flexInit = true; CV.flexTh = th; CV.flexW = 0; CV.flexAl = 0; }
    const w = (th - CV.flexTh) / h;
    const al = clamp((w - CV.flexW) / h, -F.alphaMax, F.alphaMax);   // clip the spikes at the kinematic joins
    CV.flexTh = th; CV.flexW = w;
    if (CV.flexVp != null) CV.flexAa += ((CV.v - CV.flexVp) / h - CV.flexAa) * (1 - Math.exp(-h / 0.01));
    CV.flexVp = CV.v;
    CV.flexAl += (al - CV.flexAl) * (1 - Math.exp(-h / F.alphaTau));
    // release: once the club is within releaseLead s of the ball, the lag drive switches off over releaseWidth s, so the loaded
    // shaft swings through and kicks forward at impact. Round 5: the time to the ball comes from the downswing's own clock (tau
    // reaches 1 at T_est; in the commit, Tc - t), and the drive stays off for releaseHold s after contact, then returns
    let g = 1;
    if (F.releaseLead > 0 && CV.spec && CV.spec.type !== 'putter') {
      if (CV.phase === 'down' || CV.phase === 'commit') {
        const tau = CV.phase === 'commit' ? Math.max(0, CV.Tc - CV.t) : Math.max(0, CV.Test - (CV.tSub - CV.tr0));
        g = E.smoothstep(Math.max(0, F.releaseLead - F.releaseWidth), F.releaseLead, tau);
        CV.flexTau = tau;
      } else if (CV.phase === 'follow') g = E.smoothstep(F.releaseHold, F.releaseHold + F.releaseBack, CV.t);
    }
    CV.flexG = g;
    const zt = CV.phase === 'finish' && CV.thF ? F.finishZeta : F.zeta;   // round 16: the shaft's wobble off the hard stop dies out in about two swings
    const acc = -F.omega * F.omega * (CV.bend + CV.flexC * CV.flexAl * g) - 2 * zt * F.omega * CV.bendV;
    CV.bendV += acc * h; CV.bend += CV.bendV * h;
  }
  // quadratic bow from the bottom of the grip (0) to the hosel (full); head and ferrule ride the tip
  // round 5: plus a toe-down droop out of the swing plane (club-frame -z), FEEL.flex.droop x |bend|, with the same quadratic bow
  function applyFlex(m, bend) {
    const fl = m.flex;
    if (Math.abs(bend - fl.last) < 1e-5) return;
    fl.last = bend;
    const dr = FEEL.flex.droop * Math.abs(bend);
    for (const d of fl.defs) {
      const a = d.attr.array, b0 = d.base;
      for (let i = 0; i < a.length; i += 3) {
        const y = b0[i + 1];
        const s = fl.gb - y, q = s > 0 ? (s / fl.Lf) * (s / fl.Lf) : 0;
        a[i] = b0[i] - bend * q;
        a[i + 2] = b0[i + 2] - dr * q;
      }
      d.attr.needsUpdate = true;
    }
    fl.tip.position.set(-bend, -fl.Ls, -dr);
    fl.tip.rotation.set(2 * dr / fl.Lf, 0, -2 * bend / fl.Lf);
  }
  function setupClub(i) {
    pBeg('setupClub');
    if (!clubModels[i]) clubModels[i] = buildClubModel(i);
    if (curClub) planeG.remove(curClub.grp);
    curClub = clubModels[i]; planeG.add(curClub.grp);
    const sp = curClub.sp; CV.spec = sp; CV.ci = i;
    CV.flexC = FEEL.flex.c[flexClass(i)]; CV.bend = 0; CV.bendV = 0; CV.flexInit = false;
    // hands at address put the face's contact point just behind the ball; the swing centre is an arm's length above them
    const hands0 = new V3(-(E.BALL_R + 0.003), 0, 0).sub(curClub.cp);
    const C = hands0.clone(); C.y += sp.rArm;
    CV.planeC = C; CV.steep = FEEL.swingSteep.deg[i] || 0; CV.stD = 0; setPlane(sp.th);
    pEnd('setupClub');
  }
  // the swing plane at thDeg from the ground, turned about the target line through the ball
  const _pe1 = new V3(), _pe2 = new V3(), _pe3 = new V3();
  function setPlane(thDeg) {
    const th = thDeg * D2R, s = Math.sin(th), c = Math.cos(th), C = CV.planeC;
    // clubRoot sits at the ball centre: +z down the target line, +x toward the golfer (right-handed stance)
    const e1 = _pe1.set(0, 0, 1), e2 = _pe2.set(c, s, 0), e3 = _pe3.crossVectors(e1, e2);
    planeG.position.set(0, 0, 0).addScaledVector(e1, C.x).addScaledVector(e2, C.y).addScaledVector(e3, C.z);
    planeG.quaternion.setFromRotationMatrix(_m4.makeBasis(e1, e2, e3));
  }
  function resetClub() { Object.assign(CV, { a: 0, v: 0, b: 0, phase: 'address', t: 0, alpha: 0, alphaT: 0, shot: null, hit: false, bend: 0, bendV: 0, wv: 0, wv0: 0, flexInit: false, tau: 0, hitSince: null }); }
  // swing path mapping (FEEL.path): finger drift as a fraction of swingLen -> path value (+ = drift right). dev = -pathMap(f)
  function pathMap(f) { const P = FEEL.path, a = Math.abs(f); return a <= P.dead ? 0 : Math.sign(f) * Math.min(P.max, (a - P.dead) / P.span); }
  // tan of the flick's angle from straight up, from the swing's lowest point to (x, y) (round 5)
  // round 10: measured against the thumb's own pull line, not straight up: a thumb pivots, so it pulls down-right and flicks back up-left
  function backTan(s) { const B = FEEL.slant.on ? FEEL.slant.baseMax : FEEL.path.baseMax, h = s.yLow - s.y0; return h > 1 ? clamp((s.x0 - s.xLow) / h, -B, B) * E.smoothstep(12, 40, h) : 0; }
  function flickTan(x, y, s) { return (x - s.xLow) / Math.max(1, s.yLow - y) - backTan(s); }
  // round 22: the swipe's slant (FEEL.slant): mean of the backswing's and the flick's lines, tan from straight up, right +
  function slantOf(s, ix) {
    const h = s.yLow - s.y0, tB = h > 1 ? (s.x0 - s.xLow) / h * E.smoothstep(12, 40, h) : 0, tF = (ix - s.xLow) / Math.max(1, h);
    return (tB + tF) / 2;
  }
  function slantNatural() {
    const L = FEEL.slant, q = save.slantLearn; if (!q || q.length < L.min) return L.natural0;
    const v = q.slice().sort((a, b) => a - b), m = v.length % 2 ? v[v.length >> 1] : (v[v.length / 2 - 1] + v[v.length / 2]) / 2;
    return clamp(m, -L.cap, L.cap);
  }
  function slantShape(sl, pull) {
    const L = FEEL.slant; if (!L.on || isPutter()) return 0;
    const x = sl - slantNatural() * E.smoothstep(L.natFrom, L.natTo, pull), a = Math.abs(x); if (a <= L.dead) return 0;
    return Math.sign(x) * Math.min(L.max, (a - L.dead) / L.span) * E.smoothstep(L.from, L.to, pull);
  }
  function slantLearn(sl, f, pull) {
    const L = FEEL.slant, q = save.slantLearn = Array.isArray(save.slantLearn) ? save.slantLearn : [];
    // the first `min` clean swings teach it whatever their slant; after that only swings near what it has learned (a meant shape isn't counted)
    if (isPutter() || pull < L.minPull || Math.abs(f) > FEEL.learn.keep || (q.length >= L.min && Math.abs(sl - slantNatural()) > L.keep)) return; q.push(+sl.toFixed(4)); while (q.length > L.n) q.shift(); persist();
  }
  // round 16: the player's own straight line (FEEL.learn), kept in the save
  function flickBias(pull) {
    const L = FEEL.learn, q = save.flickLearn; if (isPutter() || !q || q.length < L.min) return 0;
    const w = E.smoothstep(L.from, L.to, pull == null ? 1 : pull); if (w <= 0) return 0;
    const v = q.slice().sort((a, b) => a - b), m = v.length % 2 ? v[v.length >> 1] : (v[v.length / 2 - 1] + v[v.length / 2]) / 2;
    return clamp(m * L.k, -L.cap, L.cap) * w;
  }
  function flickLearn(f, pull) {
    const L = FEEL.learn; if (isPutter() || Math.abs(f) > L.keep || pull < L.minPull) return;
    const q = save.flickLearn = Array.isArray(save.flickLearn) ? save.flickLearn : []; q.push(+f.toFixed(4)); while (q.length > L.n) q.shift(); persist();
  }
  // predicted time (s, on the touch clock) the finger reaches the start line, from the samples since its lowest point
  function fingerCross(s) {
    const q = s.ls;
    if (q && q.n >= 3) {
      // least-squares quadratic u = c0 + c1 x + c2 x^2 (x = t - q.t0, s) through every sample since the lowest point
      const A = q.S0, B = q.S1, C = q.S2, Dd = q.S3, Ee = q.S4;
      const det = A * (C * Ee - Dd * Dd) - B * (B * Ee - Dd * C) + C * (B * Dd - C * C);
      if (Math.abs(det) > 1e-18) {
        const c0 = (q.U0 * (C * Ee - Dd * Dd) - B * (q.U1 * Ee - Dd * q.U2) + C * (q.U1 * Dd - C * q.U2)) / det;
        const c1 = (A * (q.U1 * Ee - Dd * q.U2) - q.U0 * (B * Ee - Dd * C) + C * (B * q.U2 - q.U1 * C)) / det;
        const c2 = (A * (C * q.U2 - q.U1 * Dd) - B * (B * q.U2 - q.U1 * C) + q.U0 * (B * Dd - C * C)) / det;
        const x = q.xl, u = c0 + c1 * x + c2 * x * x, uv = c1 + 2 * c2 * x, ua = 2 * c2;
        return q.t0 + x + fingerRem(u, Math.max(0, uv), ua);
      }
    }
    return s.ut / 1000 + fingerRem(s.u, s.uv, s.ua);
  }
  // time for the finger to cover the rest of the way at speed uv and acceleration ua (progress units per s)
  function fingerRem(u, uv, ua) {
    const r = 1 - u; if (r <= 0) return 0;
    if (ua > 1e-6) return (-uv + Math.sqrt(uv * uv + 2 * ua * r)) / ua;
    if (ua < -1e-6) { const d = uv * uv + 2 * ua * r; return d >= 0 && uv > 0 ? (-uv + Math.sqrt(d)) / ua : FEEL.down.Tmax; }   // slowing: first time it gets there
    return uv > 1e-6 ? r / uv : FEEL.down.Tmax;
  }
  function springTo(target, w, dt, zeta) { const acc = w * w * (target - CV.a) - 2 * (zeta || 1) * w * CV.v; CV.v += acc * dt; CV.a += CV.v * dt; }

  // round 22: the heavy club's numbers when it is on (full swings only; putters keep round 8's stroke)
  function heavyOn() { return FEEL.heavy.on && CV.spec && CV.spec.type !== 'putter'; }
  function downPar(k) { return heavyOn() ? FEEL.heavy.down[k] : k === 'floor' ? FEEL.commit.floor : FEEL.down[k]; }
  // round 22: the hinge at the bottom of the grip, a pendulum on the arm (see FEEL.heavy.hinge). rest: where the wrists would sit;
  // acc / vel: the arm's angular acceleration and speed (deg/s^2, deg/s); k: the arm's pull on the head
  function hingeStep(rest, dt, acc, k) {
    const H = FEEL.heavy.hinge, w = H.omega, bT = Math.max(CV.spec.bTop, 1);
    CV.wv += (w * w * (rest - CV.b) - 2 * H.zeta * w * CV.wv - k * clamp(acc, -30000, 30000)) * dt; CV.b += CV.wv * dt;
    if (CV.b > H.maxK * bT) { CV.b = H.maxK * bT; CV.wv = Math.min(0, CV.wv); } else if (CV.b < -0.5 * bT) { CV.b = -0.5 * bT; CV.wv = Math.max(0, CV.wv); }
  }
  function stepClub(dt) {
    const sp = CV.spec; if (!sp) return;
    const s = G.swing;
    switch (CV.phase) {
      case 'address':
        if (G.mode === 'swing' && s) { CV.phase = 'back'; CV.wv = 0; CV.aPeak = 0; CV.topT = null; CV.tgRev = null; CV.aAcc = 0; }
        springTo(0, FEEL.addressOmega, dt); CV.b += (0 - CV.b) * (1 - Math.exp(-dt * FEEL.addressOmega));
        break;
      case 'back': {
        if (!s) { CV.phase = 'address'; break; }
        if (sp.type === 'putter' ? s.phase === 'down' : s.rev) {
          const hv = heavyOn();
          CV.phase = 'down'; CV.aS = Math.max(CV.a, 1); CV.bS = CV.b; CV.wv0 = sp.type === 'putter' || hv ? 0 : CV.wv; if (!hv) CV.wv = 0; CV.t = 0;
          CV.tgRev = CV.tg; CV.vPrevD = null;   // round 22: the pull's target at the turn (for the club's load) and the hinge keeps its swing
          CV.pseq = s.useq; CV.dn = false; CV.bBack = false; CV.vAppr = 0;
          if (sp.type !== 'putter') {
            // the club's own clock starts at this substep; tau from 0, T_est from the finger samples so far
            const D = FEEL.down;
            CV.tau = 0; CV.tr0 = CV.tSub - dt; CV.a0 = CV.a; CV.v0top = CV.v;
            CV.Traw = clamp(fingerCross(s) + downPar('arrive') - CV.tr0, downPar('floor'), D.Tmax0); CV.Test = CV.Traw;
            Snd.whooshStart(Math.min(s.power, 1));
          }
        }
        // the club follows the finger: its backswing is the pull fraction (round 7: the shot's power is curved, the club is not)
        // round 22 (FEEL.heavy): a heavy club, no feed-forward and a slow spring, so it gets to the top on its own time
        const HV = FEEL.heavy, hv = heavyOn();
        {
          const kc = hv ? (HV.k[sp.type === 'wood' ? 'wood' : sp.wedge ? 'wedge' : 'iron'] || 1) : 1;
          const pf = sp.type === 'putter' && FEEL.puttFeel.on, PF = FEEL.puttFeel;   // round 25: the putter's own weight
          const w = hv ? HV.omega * kc : pf ? PF.omega : sp.type === 'putter' ? FEEL.back.putterOmega : FEEL.back.omega, z = hv ? HV.zeta : pf ? PF.zeta : FEEL.back.zeta, ff = hv || pf ? 0 : FEEL.back.ff;
          CV.tg += (CV.tgV || 0) * dt; CV.tgV2 += ((CV.tgV || 0) - CV.tgV2) * (1 - Math.exp(-dt / FEEL.back.ffTau));
          const v0 = CV.v;
          CV.v += (w * w * (CV.tg - CV.a) + 2 * z * w * (CV.tgV2 * ff - CV.v)) * dt; CV.a += CV.v * dt;
          CV.aAcc = (CV.v - v0) / dt; if (CV.a > (CV.aPeak || 0)) CV.aPeak = CV.a;
          // the top of the swing: the club, not the finger (FEEL.hold's clock starts here)
          if (hv) { if (CV.tg > 2 && CV.a >= HV.topShare * CV.tg) { if (CV.topT == null) CV.topT = CV.tSub * 1000; } else if (CV.a < 0.9 * CV.tg) CV.topT = null; }
        }
        const bT = sp.bTop * E.smoothstep(FEEL.back.hingeFrom, FEEL.back.hingeTo, CV.a / sp.aTop);
        // back from an aborted downswing: the wrists ease onto the backswing hinge instead of snapping
        if (CV.bBack) { CV.b += (bT - CV.b) * (1 - Math.exp(-dt / FEEL.down.bEase)); if (Math.abs(bT - CV.b) < 0.1) CV.bBack = false; }
        else if (hv) hingeStep(bT, dt, CV.aAcc, CV.aAcc * CV.v >= 0 ? HV.hinge.kAcc : HV.hinge.kDec);   // round 22: the head trails, then folds past the top
        else { const W = FEEL.wrist; CV.wv += (W.omega * W.omega * (bT - CV.b) - 2 * W.zeta * W.omega * CV.wv) * dt; CV.b += CV.wv * dt; }
        break;
      }
      case 'down': {
        if (!s) { CV.phase = 'address'; break; }
        if (sp.type === 'putter') {
          if (s.phase === 'back') { CV.phase = 'back'; break; }
          const frac = clamp((s.y - s.y0) / Math.max(1, s.maxDy), 0, 1);
          springTo(CV.aS * Math.pow(frac, FEEL.down.putterExp), FEEL.puttFeel.on ? FEEL.puttFeel.downOmega : FEEL.down.putterOmega, dt);   // round 25: slower through
          if (CV.a > (CV.aPeak || 0)) CV.aPeak = CV.a;   // round 25 review: the heavier head can still be rising after the turn
          CV.b = CV.bS * Math.pow(clamp(CV.a / CV.aS, 0, 1), FEEL.down.lagExp);
          break;
        }
        // finger went back down to its lowest point: the backswing spring takes over from the club's current angle and speed
        if (!s.rev) { CV.phase = 'back'; CV.bBack = true; break; }
        const D = FEEL.down;
        CV.t += dt;
        // a new finger sample only moves the predicted arrival; T_est follows it through a low-pass, so it changes the pace
        if (s.useq !== CV.pseq) { CV.pseq = s.useq; CV.Traw = clamp(fingerCross(s) + downPar('arrive') - CV.tr0, downPar('floor'), D.Tmax); }
        CV.Test += (CV.Traw - CV.Test) * (1 - Math.exp(-dt / D.tauLP));
        const el = CV.tSub - CV.tr0;
        CV.tau = Math.min(1, CV.tau + (1 - CV.tau) / Math.max(CV.Test - el, D.remMin) * dt);
        let aN = CV.a0 * (1 - CV.tau * CV.tau) + CV.v0top * el * Math.exp(-el / downPar('topDecay'));
        // once on its way down, the club never steps back up
        if (CV.dn && aN > CV.a) aN = CV.a; else if (aN < CV.a) CV.dn = true;
        CV.v = (aN - CV.a) / dt; CV.a = aN;
        if (CV.a > 0.03 * CV.aS) CV.vAppr = Math.max(0, -CV.v);   // speed on the way in, kept for the commit if the club gets to the ball first
        if (CV.a > (CV.aPeak || 0)) CV.aPeak = CV.a;
        if (heavyOn()) {
          // round 22: the hinge stays a pendulum: the arm's pull down leaves the head back (the V), then it is blended onto the lag
          // curve over the end of the downswing clock, so it is square at the ball
          const H = FEEL.heavy.hinge, acc = CV.vPrevD == null ? 0 : (CV.v - CV.vPrevD) / dt; CV.vPrevD = CV.v;
          const rest = CV.bS * Math.pow(clamp(CV.a / CV.aS, 0, 1), D.lagExp), bp = CV.bp == null || CV.t <= dt + 1e-9 ? CV.b : CV.bp;
          CV.b = bp; hingeStep(rest, dt, acc, H.downK); CV.bp = CV.b;
          const R = E.smoothstep(H.rel[0], H.rel[1], CV.tau); CV.b = CV.bp * (1 - R) + rest * R;
        } else CV.b = CV.bS * Math.pow(clamp(CV.a / CV.aS, 0, 1), D.lagExp) + CV.wv0 * el * Math.exp(-el / FEEL.wrist.carry) * (1 - CV.tau);
        break;
      }
      case 'commit': {
        // the club finishes the downswing on its own, accelerating into the ball (cubic Hermite)
        CV.t += dt; const k = Math.min(1, CV.t / CV.Tc), k2 = k * k, k3 = k2 * k;
        CV.a = (2 * k3 - 3 * k2 + 1) * CV.aS + (k3 - 2 * k2 + k) * CV.Tc * CV.v0 + (k3 - k2) * CV.Tc * CV.v1;
        CV.b = CV.bS * Math.pow(clamp(CV.a / Math.max(CV.aS, 1e-3), 0, 1), FEEL.down.lagExp);
        if (k >= 1) {
          // contact fell inside this substep: the time past it is not lost, the follow-through starts that far in
          const over = Math.max(0, CV.t - CV.Tc);
          CV.a = 0; CV.b = 0; CV.hitSince = over + CV.subRem; clubImpact();
          CV.t = over; followPose();
        }
        break;
      }
      case 'follow': {
        CV.t += dt; followPose();
        break;
      }
      case 'finish':
        CV.t += dt;
        if (sp.type !== 'putter') {
          // round 16: the rock back off the hard stop, an underdamped spring from the overshoot (at rest) to the finish
          const F = FEEL.follow, w = F.omega, z = F.zeta, wd = w * Math.sqrt(1 - z * z), x = Math.exp(-z * w * CV.t) * (Math.cos(wd * CV.t) + z * w / wd * Math.sin(wd * CV.t));
          const th = CV.thF * (1 + F.over * x); CV.a = -th * CV.aFin / CV.thF; CV.b = -th * CV.bFin / CV.thF;
        }
        break;
    }
  }
  function followPose() {
    if (CV.thF) {
      // round 16: carry, then a hard stop past the finish (see FEEL.follow.m)
      const m = FEEL.follow.m, k = Math.min(1, CV.t / CV.Tf), g = (m + 1) / m * (k - Math.pow(k, m + 1) / (m + 1)), th = CV.thF * (1 + FEEL.follow.over) * g;
      CV.a = -th * CV.aFin / CV.thF; CV.b = -th * CV.bFin / CV.thF;
      if (k >= 1) { CV.phase = 'finish'; CV.t = 0; }
      return;
    }
    const k = Math.min(1, CV.t / CV.Tf), e = 1 - Math.pow(1 - k, CV.nF);
    CV.a = -CV.aFin * e;
    CV.b = -CV.bFin * E.smoothstep(0.05, 0.7, e);
    if (k >= 1) { CV.phase = 'finish'; CV.t = 0; }
  }
  // round 22 review: a flick that turns and crosses the start line inside one frame commits straight from the backswing; with the heavy
  // club it still takes the downswing floor and counts its load
  function clubCommit() {
    puttLoad();   // round 25
    const hb = heavyOn() && CV.phase === 'back';
    if (hb && CV.tgRev == null) CV.tgRev = CV.tg;
    clubCommit0();
    if (hb && CV.Tc < downPar('floor')) { const C = FEEL.commit; CV.Tc = downPar('floor'); CV.v0 = clamp(CV.v, -2.5 * CV.aS / CV.Tc, 0); CV.v1 = -C.v1Gain * CV.aS / CV.Tc - C.v1Add; }
  }
  // round 25: a putt flicked before the putter head got back keeps less pace (FEEL.puttFeel.load). Reach = the head's furthest angle /
  // the pull's target at the turn. Applied at the flick, so the stroke the club then makes is the one the ball gets
  function puttLoad() {
    const P = G.pendingShot, PF = FEEL.puttFeel;
    if (!P || !PF.on || !CV.spec || CV.spec.type !== 'putter' || P.loadK != null) return;
    const tg = CV.phase === 'back' || CV.tgRev == null ? CV.tg : CV.tgRev, Lq = PF.load;   // review: a flick straight from the backswing uses this pull
    if (!(tg > 0.5)) return;
    const sh = clamp((CV.aPeak || 0) / tg, 0, 1), k = 1 - (1 - Lq.min) * clamp((Lq.free - sh) / (Lq.free - Lq.low), 0, 1);
    P.power *= k; P.loadK = k; P.load = sh; if (G.logIn) { G.logIn.load = +sh.toFixed(3); G.logIn.loadK = +k.toFixed(3); }
  }
  function clubCommit0() {
    const sp = CV.spec, fromDown = CV.phase === 'down';
    CV.phase = 'commit'; CV.t = 0;
    CV.aS = Math.max(CV.a, 0.5); CV.bS = CV.b;
    const PC = FEEL.putterCommit, C = FEEL.commit;
    if (sp.type === 'putter') {
      const P = G.pendingShot, vHit = P ? E.puttSpeed(G.hole, puttRoll(P.power)) / PC.smash / (sp.rArm + sp.Ls) / D2R : 0, v0 = Math.max(0, -CV.v);   // deg/s
      const PW = FEEL.puttFeel.on ? FEEL.puttFeel.commit : PC; CV.Tc = clamp(2 * CV.aS / Math.max(v0 + vHit, 1), PW.min, PW.max);   // round 25: a beat after the flick
      CV.v0 = -Math.min(v0, 2 * CV.aS / CV.Tc); CV.v1 = -(2 * CV.aS / CV.Tc + CV.v0); return;
    }
    else {
      // from the downswing the club keeps its speed into the ball, rising by impactGain; a gap too big for that within
      // commit.max is covered in commit.max at constant acceleration (the speed is still continuous)
      const vD = Math.max(-CV.v, CV.vAppr);
      if (fromDown && vD > 0) {
        const vH = vD * FEEL.down.impactGain, Tm = 2 * CV.aS / (vD + vH);
        CV.v0 = -vD;
        const el0 = CV.tSub - CV.tr0, mx = Math.max(C.max, downPar('floor') - el0, heavyOn() ? (CV.Test || 0) - el0 : 0);   // round 9 (round 22: the heavy club's floor, and it keeps to its own clock: a slow flick crosses before the club arrives)
        if (Tm <= mx) { CV.Tc = Math.max(1e-3, Tm); CV.v1 = -vH; } else { CV.Tc = mx; CV.v1 = -(2 * CV.aS / mx - vD); }
        return;
      }
      CV.Tc = clamp(C.base + CV.aS * C.perDeg, C.min, C.max); CV.v1 = -C.v1Gain * CV.aS / CV.Tc - C.v1Add;
      // a club already swinging fast keeps its speed into the ball: the small gap left is covered no slower than the
      // club is moving (speed rising by impactGain), instead of braking to fill the commit's minimum time
      const vNow = Math.max(-CV.v, fromDown ? CV.vAppr : 0), vHit = vNow * FEEL.down.impactGain;
      if (vNow > 0 && 2 * CV.aS / (vNow + vHit) < CV.Tc) { CV.Tc = Math.max(1e-3, 2 * CV.aS / (vNow + vHit)); CV.v0 = -vNow; CV.v1 = -vHit; return; }
    }
    CV.v0 = clamp(CV.v, -2.5 * CV.aS / CV.Tc, 0);
  }
  // round 16: the club's turn (arm + wrists, deg/s) over the last FEEL.follow.speedWin s before contact (it is at 0 at contact)
  function contactSpeed() {
    if (BL.n < 2) return 0;
    const at = (q) => (BL.n - 1 - q) % 32, tNow = CV.tSub, win = FEEL.follow.speedWin;
    let q = 0; while (q < 30 && q < BL.n - 1 && tNow - BL.t[at(q)] < win) q++;
    const dt = tNow - BL.t[at(q)]; return dt > 1e-4 ? Math.abs(BL.ab[at(q)]) / dt : 0;
  }
  function setFollow(power) {
    const sp = CV.spec, pw = Math.min(power, 1);
    CV.phase = 'follow'; CV.t = 0; CV.thF = 0;
    const F = FEEL.follow;
    if (sp.type === 'putter') { CV.aFin = Math.max(4, Math.max(CV.aS, 3) * F.putterOver); CV.bFin = 0; CV.Tf = FEEL.puttFeel.on ? FEEL.puttFeel.followTf : F.putterTf; CV.nF = clamp(Math.abs(CV.v1) * CV.Tf / CV.aFin, F.putterN, F.putterNMax); }
    else {
      CV.aFin = sp.aFin * (0.5 + 0.5 * pw); CV.bFin = sp.bFin * (0.6 + 0.4 * pw);
      // round 16: the follow-through starts at the club's own speed (arm + wrists) over the last frame before contact
      CV.thF = CV.aFin + CV.bFin;
      const w0 = Math.max(200, contactSpeed() * F.speedK), m = F.m;
      CV.Tf = clamp((m + 1) / m * CV.thF * (1 + F.over) / w0, F.Tmin, F.Tmax); CV.w0 = w0;
    }
  }
  function clubImpact() {
    const P = G.pendingShot; G.pendingShot = null;
    setFollow(P ? P.power : 1);
    CV.hit = true;
    if (P && !isPutter()) G.kick = FEEL.power9.kickFov * Math.min(1, P.power) ** 2;
    if (P && heavyOn() && CV.tgRev == null) CV.tgRev = CV.tg;   // round 22 review: a flick that turned and crossed in one frame
    if (P && heavyOn() && CV.tgRev > 0) {
      // round 22: a flick before the heavy club has loaded keeps (its reached share)^exp of the power (FEEL.heavy.load)
      const Lq = FEEL.heavy.load, sh = clamp((CV.aPeak || 0) / CV.tgRev, 0, 1);
      if (CV.tgRev / Math.max(1, CV.spec.aTop) >= Lq.from) { const k = 1 - (1 - Lq.min) * clamp((Lq.free - sh) / (Lq.free - Lq.low), 0, 1); P.power *= k; P.loadK = k; P.load = sh; if (G.logIn) G.logIn.load = +sh.toFixed(3); }
    }
    if (P) takeShot(P.power, P.dev, P.tempoMul, P.f, P.over, P.shape, P.loadK);
  }
  // round 9 motion blur: the club's angles over the last few substeps, and the fan they swept (in the swing plane's own frame)
  const BL = { n: 0, a: new Float32Array(32), ab: new Float32Array(32), t: new Float64Array(32), cols: 14 };
  function blurPush(t) { const i = BL.n++ % 32; BL.a[i] = CV.a; BL.ab[i] = CV.a + CV.b; BL.t[i] = t; }
  const blurMesh = (() => {
    const N = BL.cols, g = new THREE.BufferGeometry(), I = [];
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 9), 3)); g.setAttribute('al', new THREE.BufferAttribute(new Float32Array(N * 3), 1));
    for (let i = 0; i < N - 1; i++) for (let r = 0; r < 2; r++) { const q = i * 3 + r; I.push(q, q + 1, q + 3, q + 1, q + 4, q + 3); }
    g.setIndex(I);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { col: { value: new THREE.Color(0xfff0b0) } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: 'attribute float al; varying float vA; void main() { vA = al; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform vec3 col; varying float vA; void main() { gl_FragColor = vec4(col, vA); }' }));
    m.frustumCulled = false; m.visible = false; m.renderOrder = 5; planeG.add(m); return m;
  })();
  // round 9: the club's shadow on the ground, one ribbon from the grip to the head thrown along the sun, laid on the drawn ground
  const SHN = 14, shadeMesh = (() => {
    const g = new THREE.BufferGeometry(), I = []; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SHN * 6), 3));
    for (let i = 0; i < SHN - 1; i++) { const q = i * 2; I.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } g.setIndex(I);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0x0c2410, transparent: true, opacity: 0.26, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -30 }));
    m.frustumCulled = false; m.visible = false; m.renderOrder = 3; scene.add(m); return m;
  })();
  const _sa = new V3(), _sb = new V3();
  function drawClubShadow() {
    const sp = CV.spec, P = shadeMesh.geometry.attributes.position.array, L = sunL.position, k = 1 / Math.max(0.45, L.y);   // a low sun's shadow is kept from running away
    curClub.grp.updateWorldMatrix(true, true);
    const gq = Math.abs(curClub.flex.gb) / sp.Ls, gm = curClub.gripMesh || curClub.grp;   // round 22: the grip's own part of the ribbon turns with the grip
    let px = 0, pz = 0;
    for (let i = 0; i < SHN; i++) {
      const head = i >= 9, u = head ? 0.96 + (i - 9) * 0.02 : i / 8 * 0.955;
      const at = (v, q) => { v.set(-CV.bend * q * q, -sp.Ls * q, 0).applyMatrix4(q < gq ? gm.matrixWorld : curClub.grp.matrixWorld); const g0 = hFast(v.x, v.z), h = Math.max(0, v.y - g0); v.x -= L.x * k * h; v.z -= L.z * k * h; v.y = hFast(v.x, v.z) + visOff(v.x, v.z, 0) + 0.006; return v; };
      const a = at(_sa, u); if (i < SHN - 1) { const b = at(_sb, Math.min(1.06, u + 0.02)); const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz); if (l > 1e-5) { px = -dz / l; pz = dx / l; } }
      const w = head ? [0.03, 0.055, 0.06, 0.05, 0.015][i - 9] * (sp.type === 'driver' || sp.type === 'putter' ? 1.25 : 0.85) : (u < 0.28 ? 0.02 : 0.013);
      P[i * 6] = a.x + px * w; P[i * 6 + 1] = a.y; P[i * 6 + 2] = a.z + pz * w; P[i * 6 + 3] = a.x - px * w; P[i * 6 + 4] = a.y; P[i * 6 + 5] = a.z - pz * w;
    }
    shadeMesh.geometry.attributes.position.needsUpdate = true; shadeMesh.visible = true;
  }
  // round 10: the arms fold in as the club goes back (drawing only; full length at address, contact and after)
  // and the middle of the arc comes down with them, so the hands stay in front of the body instead of sweeping out of the picture
  const HP = { x: 0, y: 0 };
  function handsAt(aDeg) {
    const sp = CV.spec, F = FEEL.arms, k = aDeg <= 0 || sp.type === 'putter' ? 0 : F.fold * E.smoothstep(F.from, 1, aDeg / sp.aTop), rA = sp.rArm * (1 - k);
    HP.x = -rA * Math.sin(aDeg * D2R); HP.y = -rA * Math.cos(aDeg * D2R) - sp.rArm * k * F.drop; return HP;
  }
  function drawBlur(now) {
    const B = FEEL.blur, sp = CV.spec; blurMesh.visible = false;
    if (sp.type === 'putter' || BL.n < 32 || CV.phase === 'address' || CV.phase === 'finish') return;
    const at = (q) => (BL.n - 1 - q) % 32; let m = 0; while (m < 30 && now - BL.t[at(m + 1)] <= Math.max(B.win, Math.min(0.09, (G.lastDt || 0) * 1.6))) m++;   // at 30 frames a second the fan covers the longer gap
    if (m < 2) return;
    const swept = Math.abs(BL.ab[at(0)] - BL.ab[at(m)]), k = E.smoothstep(B.v0, B.v1, swept / Math.max(1e-3, BL.t[at(0)] - BL.t[at(m)]));
    if (k <= 0.01) return;
    const P = blurMesh.geometry.attributes.position.array, A = blurMesh.geometry.attributes.al.array, N = BL.cols, d0 = sp.Ls * B.from, d1 = sp.Ls * 0.84, d2 = sp.Ls * 1.02;
    for (let i = 0; i < N; i++) {
      const u = i / (N - 1), f = u * m, q = Math.min(m - 1, Math.floor(f)), w = f - q, a = lerp(BL.a[at(q)], BL.a[at(q + 1)], w) * D2R, ab = lerp(BL.ab[at(q)], BL.ab[at(q + 1)], w) * D2R;
      handsAt(a / D2R); const gb = curClub.flex.gb, sx = HP.x + gb * Math.sin(a), sy = HP.y + gb * Math.cos(a), fade = (1 - u) * (1 - u) * k * B.alpha;   // round 22: from the hinge at the grip's bottom
      for (let r = 0; r < 3; r++) { const d = (r === 0 ? d0 : r === 1 ? d1 : d2) + gb, o = (i * 3 + r) * 3; P[o] = sx - d * Math.sin(ab); P[o + 1] = sy - d * Math.cos(ab); P[o + 2] = 0; A[i * 3 + r] = r === 0 ? 0 : r === 1 ? fade * 0.22 : fade; }
    }
    blurMesh.geometry.attributes.position.needsUpdate = blurMesh.geometry.attributes.al.needsUpdate = true; blurMesh.visible = true;
  }
  // round 10: holding at the top. Returns the share of the backswing the club still shows
  function stepHold(s, dt) {
    const H = FEEL.hold, now = performance.now();
    if (CV.spec.type === 'putter') return 1;
    if (s.leak == null) { s.leak = 1; s.hy = 0; s.th = now; }
    if (s.maxDy > s.hy + H.slack) { s.hy = s.maxDy; s.th = now; }
    if (!s.rev) {
      // round 22: with the heavy club the clock starts when the club gets to the top, not when the finger parks
      const t0 = heavyOn() ? (CV.topT == null ? now : Math.max(s.th, CV.topT)) : s.th;
      const h = Math.max(0, now - t0) / 1000, to = h > H.free ? 1 - H.lose * (1 - Math.exp(-(h - H.free) / H.tau)) : 1;
      s.leak += (to - s.leak) * (1 - Math.exp(-dt / 0.12)); s.power = pullPower(s.pull) * s.leak;
      s.sw = Math.sin(h * 2.4) * Math.min(1, h / 0.8) * H.sway;
    }
    return 1 - (1 - s.leak) * H.sink + (s.sw || 0);
  }
  function updateClub(dt) {
    const m = G.mode;
    let show = !!(G.round && G.hole) && (m === 'intro' || m === 'aim' || m === 'swing' || m === 'impact');
    if (CV.shot && G.shot && (m === 'flight' || m === 'settle')) show = G.shot.putt || (m === 'flight' && G.ball.t < 2.4);
    clubRoot.visible = show; if (!show) shadeMesh.visible = false;
    if (!show) return;
    if (CV.ci !== G.club && CV.phase === 'address' && !CV.shot) setupClub(G.club);
    if (!CV.spec) setupClub(G.club);
    // small fixed steps keep the springs stable at any frame rate. Contact does not stop the loop: the club carries on into the
    // follow-through for the rest of the frame (subRem: club time left in this frame after the current substep)
    CV.hit = false;
    // round 9: the backswing's target glides from where it was to the finger's latest pull over this frame
    if (G.swing && dt > 0) { const to = Math.min(G.swing.pull, CV.spec.type === 'putter' ? FEEL.putt.cap : 1.12) * CV.spec.aTop * stepHold(G.swing, dt); if (CV.phase === 'address') { CV.tg = Math.max(0, CV.a); CV.tgV2 = 0; } CV.tgV = (to - CV.tg) / dt; } else CV.tgV = 0;
    let rem = dt; const tEnd = performance.now() / 1000;
    while (rem > 1e-6) { const h = Math.min(rem, 1 / 240); CV.tSub = tEnd - (rem - h); CV.subRem = rem - h; stepClub(h); stepFlex(h); blurPush(CV.tSub); rem -= h; }
    // the whoosh follows the club's speed
    const ab = CV.a + CV.b;
    if (CV.phase === 'address' || CV.phase === 'finish') Snd.whooshStop();
    else if (CV.abPrev != null && G.lastDt > 0) Snd.whooshSet(Math.abs(ab - CV.abPrev) / G.lastDt, CV.phase === 'follow' ? Math.exp(-CV.t / FEEL.sound.whoosh.fall) : 1);
    CV.abPrev = ab;
    // sideways tilt: the path mapping of the finger's drift (at the line once it has crossed), low-passed so thumb wobble is not
    // copied onto the club; back to square at address
    if (m === 'swing' && G.swing && G.swing.phase === 'down' && G.swing.yLow - G.swing.y >= FEEL.path.minRise) CV.alphaT = pathMap(flickTan(G.swing.x, G.swing.y, G.swing) - flickBias(G.swing.pull));
    if (CV.phase === 'address' || CV.phase === 'back') { CV.alphaT = 0; CV.alpha *= Math.exp(-dt * 6); }
    else CV.alpha += (CV.alphaT - CV.alpha) * (1 - Math.exp(-dt / FEEL.path.tiltTau));
    const P = CV.shot || G.ball, sp = CV.spec, a = CV.a * D2R, b = CV.b * D2R;
    // round 7: on putts the face meets the drawn ball. A ball drawn k x real (its bottom on the ground) is wider at the contact
    // height R by R(sqrt(2k - 1) - 1), so the putter sits that much further back; the stroke keeps the address value
    const yaw = CV.shot ? CV.shot.yaw : addrYaw(), cOff = CV.shot ? (CV.shot.off || 0) : clubBack();
    clubRoot.position.set(P.x - Math.sin(yaw) * cOff, P.y + visOff(P.x, P.z, 0), P.z - Math.cos(yaw) * cOff);   // round 5: on the green's drawn relief
    clubRoot.rotation.set(0, yaw - CV.alpha * 0.07, 0);   // round 6: the camera's yaw at address
    // round 7 Task 4, drawing only: the long clubs (FEEL.swingSteep) go back and down on a steeper plane, eased in from the
    // takeaway and back out by contact, so address, contact and the follow-through are drawn as before
    const stD = CV.steep && CV.a > 0 ? CV.steep * E.smoothstep(FEEL.swingSteep.from, FEEL.swingSteep.to, CV.a / sp.aTop) : 0;
    if (stD !== CV.stD) { CV.stD = stD; setPlane(sp.th + stD); }
    // round 22: the shaft hinges at the bottom of the grip (flex.gb below the hands); the grip turns with the arms (a) only
    handsAt(CV.a);
    { const gb = curClub.flex.gb, ab = a + b, hx = HP.x - gb * Math.sin(-a), hy = HP.y + gb * Math.cos(-a);   // hinge point, plane frame
      curClub.grp.position.set(hx + gb * Math.sin(-ab), hy - gb * Math.cos(-ab), 0); curClub.grp.rotation.set(0, 0, -ab);
      const gm = curClub.gripMesh; if (gm) { gm.position.set(gb * Math.sin(b), gb - gb * Math.cos(b), 0); gm.rotation.set(0, 0, b); } }
    applyFlex(curClub, CV.bend);
    drawBlur(tEnd); drawClubShadow();
  }

