# G$tick Golf: beta round 16.1 report (softer camera, straight swing guide)

Three fixes from your first Round 16 playtest and its shot log. The menu reads "Round 16.1". Nothing else changed.

## What you'll see

1. **No more harsh cut after full swings.** The camera still holds perfectly still through the swing and for 0.8 s after contact. Then it glides to the ball in flight over about half a second, easing in and out, and carries straight on following the ball. Before, it jumped there in one frame. Putts are unchanged.
2. **The swing guide points straight.** The fan above the ball used to lean along your pull. Your thumb pulls down a little to the right, so the fan leaned left on every swing and read as aiming left. Now it always points at the target. Your pull line and the line the game learned from your flicks still count in the scoring, so how the ball goes is the same as Round 16.

3. **Overswing is rarer still.** Your Round 16 log shows your full pulls running longer than in the first log (1.18 to 1.58 times the full pull), so 4 of your 8 full swings still read OVERSWING at the 1.45 mark. It now starts at 1.6 times the full pull, past every full swing in both your logs (38 swings). Full power is still at the same pull.

## What your Round 16 shot log showed

- **Pull-fades:** 1 of your 8 full swings swiped left, and that was before the game had learned your line (it needs 5 full swings). After that, 0. In the first log it was 24 of 30. The learned line settled at about 0.045, half the most it allows.
- **Chip misses from the rough** (labeled DRAW or FADE) come from the rough's own scatter, not your thumb: those swipes read straight.
- **Mid-length putts** still run long: from 4 to 9 m they went 0.75 to 2.5 times the distance, most of them past. That's still the next thing to fix, in a putting round.

## How it was checked

- No-browser rig (`test/rig16/`): after contact the camera stays at 0 m/s for 0.8 s, then speeds up smoothly and slows back down over the glide. The biggest change from one frame to the next is about 20 m/s on a driver, and it never turns faster than 41° a second. Round 16's cut moved it about 28 m in one frame.
- Swing numbers unchanged from Round 16 (follow-through 258 ms, downswing 208 ms). Hole 1 plays to the cup with no errors, and `bag14.js` passes.

## Please try on your iPhone

1. Hit a few drives and irons: does the move to the flight view feel smooth now, and is about half a second the right speed?
2. Pull back: does the fan point straight up at the target?

## What I couldn't check

How the glide feels on the phone. If it's too slow or too quick, it's one number (`FEEL.contact.glide`, 0.45 s).
