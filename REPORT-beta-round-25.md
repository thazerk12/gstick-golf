# Round 25: putting by feel

Menu label "Round 25". From Taylor's notes on Dec 28: "Putting didn't seem to change very much, and I would kind of like putting to follow in the direction that we changed along with the swing feel... I can almost just like calculate the putt in terms of like power. I would like it a little more feel based and less just like looking at the numbers and distance on the putt... I would like a player to be able to like develop more and more feel as they go", and "I don't think anything should actually change about the swing or the difficulty of the swing. I think my hope is that players just get better as they play."

## What changed

1. **No numbers on the stroke.** While you pull a putt the card no longer shows the roll ("14 ft") or "roll · plays 14 ft", there are no target dashes on the pull, and the strip after the putt has no stroke number. The distance to the hole on the hole card, the ball's distance label while it rolls and the "3 ft short / long" result after it stops are still there: that's what you see on a real green, and it's how feel gets learned.
2. **The green read in words.** With the putter out on the green or fringe, the lie card reads the slope to the hole the way you'd read it by eye: Flat, Slight uphill, Uphill, Steep uphill (and the same downhill), plus "· fringe" when the line crosses the collar. No "Plays 14 ft ↓8 in". The card's line now cuts off with "…" instead of running off it.
3. **A putter with weight, like round 22's clubs.** The head trails your thumb on the way back and tops out 0.12-0.28 s after your thumb stops, swings through on a slower, smoother arc (the stroke into the ball takes about 0.17-0.23 s, was 0.12-0.19), meets the ball a beat (about 0.12 s) after your flick, and follows through longer.
4. **Let the putter get back.** As with the full swing, flicking before the head has reached the top keeps a little less pace. On your logged rhythm that's about 5% short on a 4 ft putt, nothing from 12 ft up; wait a moment at the bottom and it's nothing at all.
5. **Unchanged:** the pull-to-pace curve (same pull = same roll on the same green, every round), green speeds, the ball's roll, full swings and chips (chips keep their target dashes). The old putting is one switch away (`FEEL.puttFeel.on = false`).

## Checks

- Screen (test/rig25/hud.js, browser, Augusta, Pebble Beach, Little Course): 22 putts: the read in words on the card every time, no number or dash on any pull, no stroke number on the strip, every read fits the card; 9 of 9 chips still get their dash.
- Stroke (test/rig25/stroke.js, no-browser rig): pace kept on Taylor's rhythm (thumb down in 250-700 ms, held 120-180 ms): 0.979 at 4 ft, 0.998 at 12 ft, 1 at 30 ft; with a short wait 1 everywhere. Contact 123-130 ms after the thumb crosses (was 73-80).
- Make rates (test/rig25/putts.js, every hole of all 16 courses, about 1,100 putts a distance, each bot reads the break and plays 17 in past with a 6% thumb error):

| Distance | Reading the "plays" number (round 22) | Round 25, his rhythm before he adapts | Round 25, reading the words only |
|---|---|---|---|
| 3 ft | 99.8% | 99.4% | 99.6% |
| 5 ft | 97.0% | 94.9% | 96.8% |
| 8 ft | 85.5% | 80.5% | 84.1% |
| 12 ft | 62.2% | 61.1% | 61.3% |
| 20 ft | 33.8% | 33.2% | 31.9% |
| 30 ft | 20.9% | 20.9% | 19.3% |
| 40 ft | 13.5% | 13.5% | 11.6% |

  The exact number was never what made putts: a player with only the distance and the words makes about as many once the stroke is learned; long putts leave a little more (40 ft: 6.7 ft left against 6.0).
- Kit feel.js --quick: same findings as main; putter downswing 11 frames at 60 fps (was 8), biggest one-frame turn 5.3° (was 6.7°). physics.js: identical to main. saves.js: every published round's saves load, no errors. ticks22.js (round 22 putting behind the switch, chips): unchanged. bag14.js: all pass. rig16 smoke: a hole played to the cup, no errors.
- Independent review: three blockers (the putter's contact line had been swallowed by a comment, the build, the read could run off the card) and four smaller points, all fixed.

## For Taylor to feel
- Does the putter feel heavier and flow, like the new swing? Too slow on the way back, or not enough?
- Do you find yourself feeling the distance instead of reading it? The first few greens may come up a touch short on short putts until you let the putter get back.
- Are the slope words useful, or would you rather read the green with nothing on the card?

## For the next session
- `FEEL.puttFeel` holds every number (omega, zeta, downOmega, commit, followTf, load, read buckets). `E.puttRead` gives the slope share and the length off the green. `puttLoad()` applies the pace cut at the flick.
- test/rig25: putts.js (make rates, Node, ~30 min full), stroke.js (rig), hud.js (browser).
