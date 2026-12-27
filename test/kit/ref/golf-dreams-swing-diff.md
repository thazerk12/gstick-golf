# Golf Dreams' swing against ours (2026-12-26)

> Round 19 (2026-12-27): rounds 16-16.2 closed items 1, 2 (then Taylor chose a continuous camera move instead of the cut) and most of 4; on Round 18.1 the swing numbers sit within Golf Dreams' tolerances. What still differs (flight framing, roll pace, putts, the waits between shots) is in `golf-dreams-flow.md` and `gstick-golf/round-19/feel/FINDINGS.md`.

Sources: two Golf Dreams screen recordings from the owner's iPhone (recording-1, 81 s; recording-2, 42 s; 588x1280, 60 fps, **no sound**: the audio track is silent at -91 dB). Ours: `node test/kit/feel.js --out test/kit/out/feel-gd` on build e2c32743e6 (Round 11), scripted thumb, 60 and 30 fps (report.md / measurements.md here). Feel only: nothing here copies Golf Dreams' art, UI or sound.

Labels: **[measured]** read frame by frame off the clips or ours; **[inferred]** follows from measurements but rests on an assumption; **[guess]** my judgement. Sample: 6 full swings (2 driver, 3 three-wood, 1 nine-iron) and 2 readable putt strokes. The swings agree with each other closely (see `gd-head-speed.png`), but they are one player's thumb on one phone.

How Golf Dreams was measured: the club head (orange on the driver, purple on the 3-wood) was found in every frame by colour against a still background (the camera never moves during the swing), giving its screen position per frame; the 9-iron by its dark shaft and head. Speeds are in points per 60 fps frame (393-pt-wide screen, the same unit as ours). Contact = the frame the head passes the ball (the ball is gone and the tracer starts on the next frame), ±1 frame. "Top" = the first frame of the steady speed-up into the downswing.

## Shot index

| Clip | Time (contact) | Shot | Club | Golf Dreams' readout |
|---|---|---|---|---|
| recording-1 | 4.02 s | tee shot | 3-wood | 96 mph, load 100%, back 0.2°R, down -0.3°L |
| recording-1 | ~22.5, ~29.8, ~35.5 s (±1 s, by eye) | putts, then the hole's card (double bogey) at ~37 s | putter | – |
| recording-1 | 43.20 s | tee shot, next hole | driver | 105 mph, 100%, -0.1°L, 0.3°R |
| recording-1 | 54.80 s | second shot | 3-wood | 95 mph, 100%, 0.0°R, -0.5°L |
| recording-1 | 65.78 s | approach | 9-iron | 70 mph, 94%, 0.4°R, -0.7°L |
| recording-1 | ~72-80 s | putts (clip ends) | putter | – |
| recording-2 | 4.42 s | tee shot, hole 3 par 4 488 yd | driver | 105 mph, 100%, 0.9°R, -1.0°L |
| recording-2 | 19.35 s | second shot | 3-wood | 94 mph, 98%, -0.2°L, -0.1°L |
| recording-2 | 34.45 s, 39.6 s (stroke start) | two putts, then the card at ~40.3 s | putter | – |

Note: the "94 mph, 98%" readout belongs to the **3-wood second shot** at 19.35 s in recording-2, not the driver tee shot (that one reads 105 mph, 100%).

## Measured side by side (driver unless said)

| What | Golf Dreams [measured] | Ours [measured, feel.js] |
|---|---|---|
| App frame rate | 60, steady: 99.4% / 99.6% of moving frames unique (a few 2-3 frame gaps, one 6-frame gap in 81 s) | 60 headless; on the phone 30 in Low Power Mode (round 9); not yet recorded with it off |
| Backswing, start to top | 783, 817 ms (3-wood 517-633, 9-iron ~690); slow ease-in (0.3-3 pt/frame for 5-10 frames), fastest near the end, then eases out over ~8-10 frames | follows the scripted thumb's 600 ms pull with ~25 ms lag (spring ω 20, feed-forward) |
| At the top | head under 15% of its backswing speed for 150, 150 ms (3-wood 300-383), **never still**: drifts 1-3 pt a frame | 200 ms (scripted 100 ms thumb hold) |
| Transition | hands (grip) start down ~4-5 frames before the head speeds up: the shaft angle is held, then released late | club follows `down` τ curve from the reversal |
| Downswing, top to contact | 183, 217 ms; 11, 13 frames (3-wood 167-200 ms, 9-iron 200 ms) | 237.5 ms on the club's clock (15 frames at 60, 8 at 30) |
| Visible downswing (10% of the head's path to contact) | 110, 114 ms (~7 frames) | 140 ms (7 frames at 60, ~4 at 30) |
| Head path on screen, top to contact | 372, 379 pt (3-wood 308-322) | 383 pt |
| Biggest head move in one frame | 87 pt (3-wood 76-83) | 86 pt at 60; 166 pt at 30 |
| Share of the path in the last 4 frames before contact | 57-59% (3-wood 69-72%) | [inferred] ~46% of the angle (a0·(1-τ²) over the last 4 of 15 frames) |
| Club comes toward the camera | yes: the head's image grows to ~2.7x its address size at the bottom of the downswing | [inferred] no comparable depth swing (plane seen from behind) |
| Impact | no freeze, no slow motion, no shake, no flash; a small spark at the head; the tracer starts on the next frame | no slow motion since round 8; FOV kick `power9.kickFov` 3°·power² at contact |
| Follow-through | head keeps ~40-48 pt/frame for 6-7 frames after contact, **stops hard**, recoils ~55 pt, drifts back over ~0.5 s; under ~4 pt/frame after 233, 250 ms (3-wood 267-300, 9-iron ~150) | finish phase reached at 962 ms; half the angle done in 6 frames, then an exponential tail (`follow` n 5 over Tf 0.95 s) [inferred: under the same 4 pt/frame threshold at ~0.5 s] |
| Camera during the swing | **completely still** from address through the finish (no lean, zoom, pan or shake) | FOV leans in by `power9.loadFov` 4.5% while loading, kicks open at contact |
| Camera after contact | still for 817, 817 ms (3-wood 800-833, 9-iron 817), then a **hard cut** (one frame) to a flight view behind the ball | holds 0.2 s (`contact.camHold`), then eases 0.5 s (`camEase`) toward the flight view: moving from 279 ms (60) / 296 ms (30) |
| Streak behind the head | yes, a thin yellow comet on the fast frames, on the way back too | yes (`blur`, a soft fan) |
| Club shadow | yes | yes (`drawClubShadow`) |
| Putts | putter back 370-530 ms eased; held 200-570 ms at the top with a slow sink; at the stroke the buttons hide and the camera starts moving at once | camera eases over `contact.puttEase` 0.6 s from contact |

Pictures: `gd-head-speed.png` (head speed per frame for the 5 wood/driver swings, aligned at contact; the spikes near -650 and -450 ms are the tracker losing the head as it leaves and re-enters the screen edge, not real), `gd-driver-every-frame.png` (recording-2 driver, frames 200-280, every frame), `gd-driver-impact-zoom.png` (frames 256-271), `gd-9iron-strip.png`, `gd-putt-strokes.png`, `gd-rec1/2-motion-timeline.png`. Per-swing events and speeds: `gd-swing-events.json`.

## The differences, ranked by how much they likely matter to "fluid / weighty"

The surprise first [measured]: **the downswing itself is not the problem.** Golf Dreams' visible downswing (110-114 ms, ~7 frames, 372-379 pt of path, 87 pt peak per frame) is almost exactly ours at 60 fps (140 ms, 7 frames, 383 pt, 86 pt). What differs is everything around it.

### 1. The follow-through: a fast whip, a hard stop and a recoil, not a long glide [measured both; the "weight" reading is a guess]
- Golf Dreams: the head carries its speed through the ball (40-48 pt/frame for 6-7 frames, ~115 ms) to the end of the arc, stops abruptly, bounces back a little and settles over ~0.5 s. Contact to finish ~240 ms (driver), ~280 ms (3-wood), ~150 ms (9-iron).
- Ours: 962 ms to the finish phase; half the angle in ~120 ms, then a slow exponential creep for ~0.8 s, plus the `settleDeg` drift.
- Why it matters [guess]: momentum that is carried, then caught, reads as mass; an easing tail reads as floating. This is the most likely source of "weightier".
- Fix (`setFollow` / `followPose`, `FEEL.follow`): Tf 0.95 → ~0.16-0.20 s with nMin/nMax ~1.2-1.6 (near-constant speed, a little ease at the end); then in the `finish` phase replace the `settleDeg`/`settleRate` exponential with an underdamped spring on `CV.a` (overshoot ~8-12% of `aFin`, ζ ~0.4-0.5, ω ~15-20 rad/s, settled by ~0.5 s). Putters keep their own numbers. Check with feel.js `swing.driver.follow_ms` (target 242 ± 60) and `halfFollowFrames`.

### 2. The camera holds perfectly still, then cuts [measured both]
- Golf Dreams: nothing moves but the club from address to 0.8 s after contact (817 ms in 6 of 6 swings: likely a fixed timer), then one hard cut to the flight view. No lean-in, no zoom kick, no shake.
- Ours: the lens leans in while loading (`power9.loadFov`), kicks open at contact (`power9.kickFov`), and the camera starts sliding away 0.28 s after contact while the club is still in its follow-through.
- Why it matters [guess]: with a still frame the club's motion is the only motion, so it reads clean and fluid, and the held finish gives the strike a moment. Two motions at once (club + camera) blur both.
- Fix: `FEEL.contact.camHold` 0.2 → ~0.8 s; `camEase` 0.5 → a cut (0) or a very fast move (≤ 0.1 s) in `updateCamera`; `FEEL.power9.loadFov` and `kickFov` → 0 (keep the 100% tick). Putts are different (see 7). Check with `camera.driver.move_ms` (target 817 ± 30). Watch: a 0.8 s hold costs the ball's first 0.8 s of flight on screen; Golf Dreams accepts that.

### 3. Frame rate on the phone [measured for Golf Dreams; ours on the phone not yet measured]
- Golf Dreams ran a locked 60 in these clips (Low Power Mode presumably off). Ours is 30 in Low Power Mode (round 9), where one frame moves the head up to 166 pt instead of 86 and the visible downswing is ~4 frames.
- Why it matters: at 30 fps no curve tuning can look as fluid as 60. This may be part of the gap the owner feels, if his phone was in Low Power Mode when he played ours.
- Fix: none in game.js can lift WebKit's 30 cap; check what ours actually runs at on his phone with Low Power Mode off (clip below). If it's 60 there, the 30 fps case is a warning in the game ("Low Power Mode limits the game to 30 fps"), not a tuning target.

### 4. The transition: hands first, head late, more back-loaded [measured for Golf Dreams; ours inferred from the curve]
- Golf Dreams: the grip moves down 4-5 frames before the head accelerates; then 57-59% (driver) to 69-72% (3-wood) of the head's path happens in the last 4 frames. The downswing from the top is 183-217 ms.
- Ours: `angle = a0·(1 − τ²)` puts ~46% of the angle in the last 4 of 15 frames, and the club's clock downswing is 237.5 ms with `commit.floor` 0.24 s.
- Fix (smaller): raise the τ exponent in the `down` curve to ~3 (a0·(1 − τ³)), or hold the wrist hinge longer (`down.lagExp` 0.5 → ~1, so `b` releases later), and lower `commit.floor` 0.24 → ~0.20 s. Keep `visible_downswing_ms` near 112 and the biggest frame jump at 30 fps from growing (feel.js reports both).

### 5. The club swings through depth [measured for Golf Dreams; ours inferred]
- In Golf Dreams the head comes toward the camera at the bottom of the downswing (its image ~2.7x its address size) and away again through the ball; the arc reads as 3-D and fast without a faster clock.
- Ours: the plane is seen from behind the golfer; the head stays roughly the same size. [inferred, not measured: feel.js doesn't record the head's drawn size]
- Fix (drawing only, larger change): tilt the drawn plane or the address camera so the bottom of the arc passes nearer the lens (`FEEL.swingSteep` / `setPlane`, `ADDR` camera offsets). Measure the head's projected size per frame in feel.js first.

### 6. A soft top that never freezes [measured for Golf Dreams; cause unknown]
- Golf Dreams eases out over ~150 ms into the top and keeps drifting 1-3 pt a frame until the downswing. Its backswing is slow at first (0.5-1 s total, fastest near the end).
- Ours: the club follows the thumb within ~25 ms (`FEEL.back` ω 20, ff 0.75), so it stops when the thumb stops; `FEEL.hold` sways only after 0.6 s.
- Unknown: how much of Golf Dreams' ease is the player's thumb. Needs the thumb clip. [guess] A little more lag in the last part of the backswing (`back.omega` 20 → ~12-14 near the top only) and starting `hold.sway` at once (not after `hold.free`) would give the "alive" top.

### 7. Putts: the camera moves with the stroke [measured, rough]
- Golf Dreams hides the buttons and starts the camera move the moment the stroke starts; ours eases after contact (`contact.puttEase` 0.6 s). Roll and contact times couldn't be read (the camera moves). Low priority until the putt clips exist.

### 8. Small things [measured]
- Streak: Golf Dreams' is a thin, bright comet that also shows on a fast backswing; ours is a soft fan above `blur.v0` 350 °/s. Matching is taste, low priority.
- Readouts: Golf Dreams shows swing speed, swing load, backswing and downswing angle and an impact-spot picture after every full shot; ours shows similar stat cards (`#hudStats`). No change needed for feel.

## What the reference now holds (test/kit/ref/golf-dreams.json)

Filled from these clips (source "recording-1 2026-12-26" / "recording-2 2026-12-26"): `fps.app_normal` 60; `swing.driver.downswing_ms` 200; `swing.driver.visible_downswing_ms` 112 (was 250 from round 9); `swing.driver.downswing_frames_gd` 12; `swing.driver.visible_downswing_frames_gd` 7 (was 12); `swing.driver.streak` true; `swing.driver.club_shadow` true; `swing.driver.top_hold_ms` 150; `swing.driver.follow_ms` 242; `camera.driver.move_ms` 817. Added for the record (feel.js has no metric for them yet): `swing.3wood.*` (downswing 183, visible 100, top hold 333, follow 283), `camera.3wood.move_ms` 811, `swing.9iron.downswing_ms` 200, `swing.9iron.follow_ms` 150, `camera.9iron.move_ms` 817, `swing.backswing_ms` 690, `swing.putter.note`. Kept: `fps.app_low_power` 50 (round 9). Still null: every sound key (the clips are silent), everything that needs the thumb, all flight / roll / putt / hole-out / 7-iron / wedge keys.

feel.js against it (report.md here): high — `camera.driver.move_ms` (ours 279 / 296 vs 817) and `swing.driver.follow_ms` (ours 962 vs 242); low — `top_hold_ms` (200 vs 150), `visible_downswing_ms` (140 vs 112); in tolerance — `downswing_ms` (237.5 vs 200 ± 40), frame counts, streak.

## What's still needed from the owner (against RECORDINGS.md)

These two clips cover: R1 partly (60 fps, Low Power Mode off assumed), D (2 driver swings), extra 3-wood swings, 1 nine-iron, a few putts without lengths. Missing:
1. **Sound on** (silent switch off, volume about half). Both clips are silent, so contact, landing and cup sound timings are all still null.
2. **Our game, same phone, same settings, Low Power Mode off**: 2-3 driver and 7-iron swings. This is the most useful next clip: it tells us whether ours runs 60 there (item 3) and lets `feel-extract.py --vs` compare like for like.
3. **Clip Hand**: a second phone filming the thumb and the screen at 240 fps for a driver and a 7-iron, so we can split thumb from game in the backswing ease and the top (item 6) and measure `cross_to_contact_ms`.
4. **7-iron and wedge full swings** ×3 each (I and W), and a half wedge; a quick-flick driver ×2 (D-q).
5. **Putts of 5, 10, 20, 40 ft** with the length the game shows, and a holed putt through to the next hole (H).
6. **2 s still at address** before each swing and **3 s untouched** after the ball stops (the cut came at a fixed 0.8 s; we didn't see what happens after the ball stops).
7. Optional: 30 s with Low Power Mode on (R2), and one shot written down with carry and total.
