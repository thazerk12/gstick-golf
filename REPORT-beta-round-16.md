# G$tick Golf: beta round 16 report (swing feel)

Built on Round 15.1 (round 15 plus the fix that lets full swings hit the ball again). The menu reads "Round 16". Everything here is about how the swing looks and moves; distances, the 100% power cap and round 15's pull lengths are unchanged.

The plan came from the test kit's frame-by-frame comparison of your two Golf Dreams recordings with our game. Its main surprise held up: our downswing was already about as fast on screen as Golf Dreams'. The difference was what happens around it.

## What you'll feel differently

1. **The club stops hard at the finish.** After the ball it whips through at a steady speed, stops at the end of the arc, rocks back a little and settles. Before, it slowed down right at the ball and then drifted into the finish for about a second, which reads as floaty.
2. **The camera holds perfectly still.** No zooming in while you pull, no jolt at contact. The only thing moving is the club. About 0.8 s after contact the view cuts straight to the ball in flight, already moving with it, instead of sliding over. Putts are unchanged.
3. **A slightly quicker, later snap.** The downswing takes about 210 ms instead of 240, with more of the head's travel in the last few frames before the ball.
4. **Steadier motion.** The game's clock now runs on the screen's own refresh beat, so a frame that arrives a little early or late no longer makes the club step unevenly.
5. **A note at 30 fps.** If the phone is running the game at 30 frames a second (Low Power Mode does this), the game says so once a session. At 30 the swing has half as many frames, and no tuning can make it look as smooth as 60.
6. **Fewer pulls and fades.** Your first shot log showed what's happening. Your thumb pulls down about 7% to the right, as you said, and the game already allows for that: flicking straight back along that line counts as straight. On full swings, though, your flick comes back up about twice that far to the left (the middle of your flicks is 0.1 left of the pull line, on 24 of 30 full swings). In this game a flick left starts the ball left and fades it right. So the game now learns your own line. After 5 full swings, it takes 90% of the middle of your last 15 full flicks as straight, up to about 20 px over a driver flick. It counts in full from 90% of a full pull and fades out below 55%, because your chips didn't drift. A swipe well off your usual line still counts, so you can still shape shots and still miss. Putts aren't affected. The straight zone is also a touch wider (0.06, was 0.05).
7. **Overswing is much rarer, and full power stays easy.** You still reach 100% at the same pull. Overswing used to start just 5% past that, but your log shows your natural full pull runs 6% to 43% past it (most often about 20%), so 28 of your 30 full swings overswung. It now starts at 45% past the full pull, beyond 9 in 10 of your swings. Only the most extreme pull shows OVERSWING, and the power number turns orange only there. Run through your log, 2 of 30 full swings would still overswing.
8. **No freeze frame at contact.** Golf Dreams doesn't pause at impact in any of the swings we measured, so I left one out. Contact is the sound, the ball leaving and the still camera.

## Before and after, against your Golf Dreams clips

Driver, full pull, a 180 ms flick, at 60 fps (Golf Dreams' numbers are from your two recordings):

| What | Before | Now | Golf Dreams |
|---|---|---|---|
| Downswing, top to contact | 238 ms, 15 frames | 208 ms, 13 frames | 183-217 ms, 11-13 frames |
| Visible downswing | 140 ms | 122 ms | 110-114 ms |
| Biggest head move in one frame | 86 pt | 95 pt | 87 pt |
| Share of the head's path in the last 4 frames | 66% | 74% | 57-59% (3-wood 69-72%) |
| Head speed after contact | rises to 48 pt a frame and fades out over 10 frames | 46-55 pt a frame for 6 frames, stops within 2, rocks back about 60 pt | 40-48 for 6-7 frames, stops, rocks back about 55 pt |
| Finish pose reached | 962 ms | 258 ms | about 240-280 ms |
| Head still (under 4 pt a frame) | 250 ms | 333 ms | 233-250 ms |
| Camera starts moving | 279 ms | 792 ms (a cut) | 817 ms (a cut) |
| Lens during the swing | 38.2° to 46.3° | 40° throughout | still |

The 7-iron and sand wedge moved the same way (downswing 208 ms, finish at 258-275 ms, camera at 792 ms). "Head still" is a little longer than Golf Dreams' because our shaft wobbles once more after the rock back; the wobble now dies out about twice as fast as before.

At 30 fps: the driver's downswing is 7 frames (8 before) and the biggest frame jump 187 pt (166 before). That's the cost of the quicker downswing, and it's the main reason for the 30 fps note.

**Pulls and fades, from your shot log** (your 47 full swings replayed through the new rules): of the 30 full-power swings, 24 swiped left (pull-fade), 1 right and 5 straight before. Now 7 swipe left, 6 right and 17 straight, so the misses go both ways instead of always left. Your 17 chips stay about as they were (11 straight before and after).

**With a simulated thumb** (30 driver swings, plus or minus 6 px of random wobble), drifting 20 px left over the flick: 30 of 30 pull-fades before; now 0 of the last 20, and all 20 PURE. A straight thumb: no change.

**Frame clock:** frame times that wobble by about 2.5 ms either way (normal on a phone) now reach the game as steady to within about 0.2 ms, at 60, 30 and 120 Hz, with no drift from real time.

## Please try on your iPhone

1. Turn Low Power Mode off, then hit a few drivers and irons. Does the finish feel like it stops and rocks back, with more weight?
2. Watch the camera: does holding still and then cutting to the ball feel better, or does the cut feel abrupt?
3. Turn Low Power Mode on for a hole: does the 30 fps note show, and how much choppier does the swing look?
4. Play a round normally. After the first 5 swings, are you pulling and fading less?
5. Try a deliberate swipe left and right: do they still shape the ball?
6. Send me a shot log from Settings after a round or two. It now records your raw flick and the learned line, so I can check the pull-fade change against your real thumb.

## What I couldn't check

- How any of it feels on your phone: touch timing, real frame rate and sound timing need the iPhone.
- **Vibration at contact:** a web app on iPhone can't vibrate (Safari blocks it). A thud at impact would need the game wrapped as a real app.
- The comparison runs on a scripted thumb. The learned line was tuned on one shot log of 47 full swings; a second log after round 16 will show whether it holds.
- **Putts, not changed here:** your log shows short putts are fine (under 4 m nearly all holed), but 5 to 8 m putts ran anywhere from 15% to 355% of the distance. Your pulls for those ranged from 0.33 to 0.82 of the zone, and the roll grows with the square of the pull, so 10% too much pull rolls 21% too far. That's a job for a putting round: a gentler curve in the middle, or a pull guide for the distance.
- The browser tests from earlier rounds couldn't run, because there's no browser in this container. The Node tests pass (bag14, catalog15, starter14, calib), and a new no-browser rig (`test/rig16/`) ran the real game frame by frame for every number above. It matches the test kit's Chrome numbers on the same build (head path 382 vs 383 px, biggest jump 86 vs 86 px).
- With the camera still for 0.8 s, a high wedge leaves the top of the screen for a moment before the cut (about 6% of its flight). Golf Dreams accepts the same thing.

## How it was built (for the next round)

- `FEEL.follow` (full swings): `m` 3, `over` 0.06, `speedK` 0.45, `speedWin` 1/60 s, `Tmin` 0.1, `Tmax` 0.36, `omega` 12, `zeta` 0.7. `contactSpeed()` reads the club's turn over the last frame before contact from the blur buffer. `followPose` carries the arm and wrists together, then `finish` runs an underdamped spring from the overshoot. Putters keep `Tf` / `n` / `putterOver`. `FEEL.flex.finishZeta` 0.45 damps the shaft's wobble in the finish.
- `FEEL.contact`: `camHold` 0.8, `cut` true. `easeCam` holds the address target exactly, then sets `G.camCut`, and `updateCamera` hard-sets onto the flight view with the ball's velocity. `flightTilt` is off while the camera holds. `FEEL.power9` `loadFov` and `kickFov` are now 0 (the 100% tick stays).
- `FEEL.commit.floor` 0.24 to 0.21.
- `paceDt` / `PACE`: the frame clock (refresh period from the median of the first 16 frames, then phase-locked). `paceNote`: the 30 fps toast, once a session, after 2.5 s at address.
- `FEEL.learn` (k 0.9, cap 0.1, minPull 0.85, from 0.55, to 0.9) / `flickBias(pull)` / `flickLearn`: `save.flickLearn` keeps the last 15 raw full flicks. `FEEL.path.dead` 0.06. The shot log adds `fRaw`, `bias` and `pullRaw` (`f` is now after the bias). `test/rig16/shotlog16.py` replays a log through these rules.
- Overswing: `s.pullRaw` is the thumb's real pull (not capped at 1.12); `FEEL.over.dead` 0.45 and `max` 0.15 apply to it. The power card turns warn only past that point.
