# Round 22: the swing, like Golf Dreams

Menu label "Round 22". Built from Taylor's two second-phone videos of Golf Dreams (Dec 27) and his words: "Golf dreams feels heavier and the club hinges at the edge of the grip. There is a flow to the swing that is much less mechanical. The direction of the finger swipe allows for draws/fades as long as the direction of backswing and follow through is the same." and "A right leaning slant is a draw and a fade is left leaning. The degree of the spin is determine by the degree of slant." Plan: project folder `gstick-golf/workstreams/swing-golf-dreams-plan.md`.

## What changed

1. **A heavy club.** Golf Dreams' club reaches the top about 0.7 s after the finger stops; ours rode the thumb (24 ms behind, round 9's choice). Now the club follows the pull on a slow spring: it eases out of address and tops out about 0.6 s after the thumb parks. You pull, wait for the club, then flick.
2. **The hinge at the bottom of the grip.** The grip turns with the arms and the shaft swings from the grip's bottom end as a pendulum: the head trails the takeaway, folds past the top (about 15°), settles with a bob, stays back on the way down, and whips square into the ball.
3. **Contact a beat after the flick** (about 0.1 s after the thumb crosses, as in their clips), on the club's own clock, never a snap.
4. **Waiting is free.** The top-of-swing timer that slowly drains power now starts when the club reaches the top, not when the thumb stops. Flicking long before a full swing has loaded costs up to 15% (none on chips and pitches); his old rhythm loses about 3% until he waits.
5. **Draws and fades from the slant.** The swipe's slant (backswing and flick lines together) shapes the ball: leaning right draws, leaning left fades, more slant bends more. A full slant bends a driver about 19 yd (starts right, curves back past the aim); irons less, wedges barely. A backswing and flick that don't match are still a miss. The game learns his usual thumb lean (it leans left about 6°) so a normal swipe flies straight.
6. **Labels from the thumb only (F-017):** DRAW / FADE when you slanted it, PULL FADE / PUSH DRAW (PULLED / PUSHED on wedges) for a mismatch, SLICE / HOOK for a big one, PURE (· DRAW / FADE) as before. The lie's random scatter never names a shot.
7. **Chip and putt target marks:** two small dashes on the pull path where a chip stops at the pin, or where a putt's roll equals the "Plays" distance; the number turns green within 5%.

## Checks

- feel.js (thumb parked 750 ms, as in his videos): club top 583 ms after the park (GD 700 ± 150), head folding past 15° (GD ~20), thumb up to contact 258 ms (GD 200-400), downswing 242 ms (GD 183-217), follow-through 242 ms (GD 242). Biggest one-frame turn at 30 fps 84° (round 21: 85°). Putters unchanged.
- His 144 logged swings replayed: full swings PURE 27 / STRAIGHT 16 / 1 DRAW (a swipe that really leaned right) / 2 mismatches, against round 21's 27 PURE / 17 / 2 FADE; partial swings 26 of 27 straight. Offline at rest 0.4 m median (0.5), 2.4 m 9 in 10 (2.0).
- Target marks: putts paced to the mark finish 0.97-1.0 of the distance, half holed; chips from fairway and fringe within a few percent, rough chips still scatter.
- course, physics, saves, bots: identical to main (same findings, no errors).
- Independent review: two blockers (a shaft stub poking out of the grip, the build) and seven smaller points, all fixed except the ones noted below.

## Left / for Taylor to feel
- Is ~0.6 s of club lag right, or should it be heavier (Golf Dreams ~0.7) or lighter? One number (`FEEL.heavy.omega`).
- Is the hinge fold big enough to read like theirs? Their grip segment looks longer; ours is a real grip's length.
- A light pre-check: the club can still leave the top of the screen with the driver at Standard (as before).
- The old feel is one switch away (`FEEL.heavy.on = false`).
