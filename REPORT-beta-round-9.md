# G$tick Golf: beta round 9 report

**What it is:** a more fluid swing, slower and smoother aim, a higher camera, and a cleaner look. `engine.js`, the shot results and the save format are unchanged.

## What your clips showed
- Our game ran at a steady 30 frames a second on the phone: every other frame of the recording is a repeat. Low Power Mode was on. That an iPhone limits web pages to 30 in that mode is my understanding; the steady 30 fits it.
- Golf Dreams ran at about 50 on the same phone, also in Low Power Mode. It is an installed app.
- In the driver swing, one in-between frame was visible between the top and the ball. Golf Dreams takes about a quarter of a second, spread over a dozen or more frames, with a streak behind the club head and a shadow on the ground.

## The swing (measured with a scripted thumb, `test/fluid9.js`)

| Driver, full pull | Round 8 | Round 9 |
|---|---|---|
| Club trails the thumb in the backswing | 95-103 ms | about 25 ms |
| Quick flick (0.1 s) at 30 fps: frames in the downswing | 3 | 8 |
| Same: biggest jump between two frames | 159 degrees | 69 degrees |
| Quick flick at 60 fps: frames / biggest jump | 7 / 79 degrees | 15 / 39 degrees |
| Half the follow-through is over in (60 fps) | 1 frame | 5 frames |

- **The trade-off:** the downswing never takes less than 0.24 s, so on a very quick flick the ball leaves about 0.15 s after the thumb crosses the line (it was 0.02 s). Slow flicks are unchanged. The number is `FEEL.commit.floor`.
- New: a soft streak behind the head, the club's shadow on the ground, the view leaning in as you load and opening at contact by power, and a tick at 100%.
- The ring flash at contact is gone.
- Power still comes from how far you pull, not from how fast you flick.

## Aim and camera
- Slow drags turn at about 36% of the old rate, quick ones up to 81%. The aim eases to the finger and glides for up to 0.7 s when let go.
- All three camera views are higher. In Standard the horizon moved from 50% to 42% down the screen. The putting view is about 25% higher.

## Look
- Clean, matte ground, brighter trees (they went nearly black against the sun), a brighter ball, thin high cloud, soft drifting cloud shadows and sparkle on water.
- Drawing cost in the software test: 318 against 353 ms at address, 397 against 417 on putts, so no heavier than round 8.

## Tests
- Saves from round 8 and saves shaped like rounds 1 and 2 load with 0 changed fields on the final build; real saves from rounds 4 and 7 did on a build earlier in the round.
- The offline test and the tour test pass on the final build. The swing, putting, hole-out, gesture and landing tests ran without errors shortly before the last drawing-only trim. The rest of `test/` was not re-run.

## Only the phone can tell
1. Does the swing feel fluid, with Low Power Mode off and on?
2. Is the short wait on very quick flicks fine, or does it feel late?
3. Is the aim speed right now?
