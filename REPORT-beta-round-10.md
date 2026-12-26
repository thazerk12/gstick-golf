# G$tick Golf: beta round 10 report

**What it is:** a new swing motion, a real top of the swing, fairer and more realistic shot direction, and a new look. The save format, hole shapes and sounds are unchanged.

## The swing
Matched by eye, frame by frame, to the Golf Dreams clip.
- **Flatter:** the driver was drawn 17 degrees steeper than its address angle; now 2. The other clubs go back level with it or up to 10 degrees flatter. The arms fold in, so the club stays on screen.
- **The wrists move on their own:** they lag going back and fold over the top after the hands stop. Peak jerk in the backswing fell from 1.76 to 0.74 degrees per frame squared at 60 fps.
- **Holding costs something:** after 0.6 s at the top the club sinks and power drains (full pull: 92% after 1.2 s, 80% after 2.5 s, 74% after 4 s). Never on putts.
- Follow-through timing and aim are unchanged. Shaft flex is matched to round 9 (143.5 mm against 145 for the driver).

## Direction
The old clips show what the thumb does on full swings: it pulls 2-9 degrees right and flicks 7-9 degrees left. The game measured from straight up, so that natural arc counted as a swipe to the left. Now the flick is compared with your own pull line, and the guide on screen leans with it.

| Driver, flat ground, no wind (`test/thumb10.js`) | Round 9 | Round 10 |
|---|---|---|
| Your four thumb angles, full pull: yards right | 11, 16, 11, 14 | 5, 1, 1, 0 |
| Same, overswing: random spread (12 shots each) | 26-38 yd | 5-7 yd |
| 20 degree swipe: driver / 7-iron / wedge | 40 / 8 / 0 yd offline | 30 / 8 / 3 yd offline |

- **Overswing** has no side of its own. It exaggerates the swipe you made by up to 30%, plus a little looseness.
- **Ball flight:** the ball starts further toward the swipe, then curves back. Woods curve most; wedges mostly go where they are swiped.
- **Flick speed:** on near-full swings a quick flick adds up to 3% power (about 7 yards) and exaggerates the swipe by up to 20%. A slow one still loses distance.

## The look
New colours on every course, faceted pines, snowy mountains (parkland and autumn courses), distant tree lines, crisper shadows, calmer water, a bright club head, and a sharp repaint of the ground around the ball. Augusta keeps its flat setting.
- Drawing cost in the software test: 246 ms against 381 in round 9. A phone's graphics chip will differ.

## Tests
- Saves from rounds 8 and 9, and saves shaped like rounds 1 and 2, load with 0 changed fields.
- The offline, tour, all-holes, thumb and save tests pass on the final build. The other swing, putting, landing, hole-out, interface and sound tests ran without errors on builds from the same round, before the last colour changes.
- Some older tests in `test/` were not re-run. A few were already out of date (see the round 8 report).

## Guesses
- That the drain while holding is the cost you wanted; "0.6 s free" is my number.
- That your thumb still moves as it did in those clips. There were only four full swings.

## Only the phone can tell
1. Does the top of the swing feel alive, and is the drain fair?
2. Do straight-feeling swings now go straight?
3. Does it run smoothly on Augusta? Is there a tiny pause when the next shot is set up (the ground repaint)?
