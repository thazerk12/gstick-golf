# G$tick Golf: beta round 19 report

**What it is:** the optimization round. Robot testers played every course, replayed Taylor's own logged swings, measured frame cost and compared the feel with his Golf Dreams clips. This round fixes what was clearly broken and makes frames cheaper to draw without changing the picture. Everything that would change how the game feels or plays is written up below as a proposal for Taylor to pick from. Menu label "Round 19".

Pictures and data: project files `gstick-golf/round-19/` (bots, misses, perf, feel, visual), each with its own FINDINGS.md.

## What's fixed

**Frame cost (biggest change).** The game drew everything around the course every frame, including what's behind the camera: three.js never culls instanced meshes, and they all had culling off. At a tee only 25-35% of the triangles drawn were on screen; at a putt about 12%.
- Trees, back trees and far trees are packed down to the ones in view each time the camera moves. The hole ground, the course mesh and the buildings are drawn in tiles, and tiles out of view are skipped. Patrons wholly out of view skip their pose in the shader. The soft cloud-shadow and sky noise lost an expensive filter that changed pixels by at most 1 of 255.
- In the test renderer (software WebGL, so compare these with each other, not with the phone): **frames cost 41% less** (median over 16 courses and 6 views; every one of 96 course-view pairs got cheaper, by 25-57%). Augusta's tee: 117 → 73 ms, 471k → 253k triangles. Augusta putt: 92 → 48 ms. Sawgrass crowd cam: 85 → 41 ms.
- The flyover hitch is gone: the hole's big ground picture now uploads while the hole loads, not a second into the flyover. Worst flyover frame 650-920 ms → 140-270 ms in the rig.
- 95 before/after pictures compared with a fixed random seed: 64 identical to 1/255, the rest differ in a few edge pixels where two flat faces now draw in a different order.
- The phone will gain less than the rig shows, because its GPU is much stronger at the triangle work this saved. My estimate is 10-30% of GPU time, plus the flyover hitch fixed, but that's inference.

**Ball physics bugs (bots, 295,210 shots before, 147,713 after):**

| What was broken | Before → after |
|---|---|
| A ball on a slope just under what the grass holds neither stopped nor rolled; it crept to the 40 s time-out while the camera waited | 290 runs → 0 |
| Slow balls sat on a tree crown or bounced between two crowns, 7 s on average, up to 40 s. Now after 6 crown hits in one shot the ball drops through (97% of tree hits take 4 or fewer and don't change) | 56 stuck → 0 |
| A ball dying at the hole could stop with its centre over the cup, sitting on top of it | 60 → 0 |
| Water drops inside a trunk or a building, 0.5 m from the water (Legends North 2: seven times running), or on the beach under a cliff (Pebble 4, 5, 6) | 14 → 0 |
| 12 of the 15 course files listed most ponds and creeks twice, so the water physics ran twice | no lie changes; Franklin Bridge putts simulate 40% faster |

Ball feel is untouched: of 17,020 putts and shots compared before and after, 17 end more than 1 m apart, and those are the creeping and stuck balls.

**One visible rule:** a ball that stops inside a building used to be played from inside it. Now it gets a free drop just outside, no nearer the hole, with a "FREE DROP · Clear of the building · no penalty" note. It's one commit if Taylor would rather not.

**Screens and scenery:**
- The clubhouse menu art has been missing a far hill, a tree and a bush since round 14.1 (three shapes had their numbers wiped by a tool, logging 3 errors on every launch). Restored from the 14.1 mockup.
- Shop cards: the stat bars were 2 px wide on every club and ball card since 16.3. They now fill the card, and long names end in "…".
- The putt readout ("20 ft roll · plays 11 ft") ran under the hole card on 393- and 360-wide screens. It now stacks in two lines.
- The bag's "+ Add a 3 wood · about 150 yd" ran out of its pill. Fixed.
- On a slow connection the scenery file gave up while the course file downloaded, so hole 1 showed the old made-up land (snowy peaks at Franklin Bridge). Its wait now starts after the course file arrives.
- Old Course: 4 parked carts stood on putting greens. Santaluz: the clubhouse corner cut into the practice green.
- Two small camera hitches after the swing: the flight tilt switched on in one frame (now blends in; biggest frame-to-frame turn 33 → 7 °/s), and the shot camera's look twitched once on every full shot (13-14 → 0-1 °/s).

**Saves:** 84 saves from 27 published builds (rounds 4 to 18.1: careers with bought clubs and balls, half-played rounds at generated courses, Augusta and Franklin Bridge) all load with every field kept, except the two migrations meant to happen (round 14's upgrades to coins, round 15's bag version), and Continue resumes the same course, hole and scores.

## What the bots found that isn't a bug

- **No tee is blocked by trees** once the testers load the round 18 scenery the game uses. The earlier flags on Legends South 1 and 5 and Augusta 11 came from the testers' old tree shapes.
- **Legends South 15 is in the right order.** Every green-to-next-tee walk is 30-135 m; any swap makes them 2-4 km. Its surveyed line is 16% longer than the card.
- 335 real-course holes played in the real game: 0 page errors, 0 stuck states; the crowd cam cut away 165 times and always came back.

## Taylor's swings, replayed (all 144 logged swings, through this build, on the holes he hit them on)

- **Pulls and fades are much rarer now.** His 46 logged full swings start off line 12 times in this build (7 pull-fades, 5 push-draws), against 30 times when he played them. Overswing went from 36 to 0. In the two newer logs, 0 of 16 swings start off line. 9 in 10 full shots end within 5.1 m of the line. Most of this comes from round 16's learned line, and his flick is getting straighter on its own.
- **Most FADE/DRAW labels he still sees come from the rough's random scatter.** About 1 in 3 rough shots gets a label whatever his thumb did, chips included, even when it moves the ball less than 1 m.
- **Off the tee his misses are long, not crooked:** 22 of 25 par-3 tee shots finished past the pin (median 10.7 m past). He swings full every time and the ball rolls on.
- **Chips:** he pulls about 5% more than the chip needs, and ±13% in the pull is ±22% in distance; 7 of 21 chips finished more than 15% long.
- **Putts:** the line never matters (his flicks move the ball 5 cm at most at the hole). Pace does: short putts come out firm (1.38× under 2 m), long ones soft (0.94×), scatter ±21%. Nothing is broken at 5-8 m: the putt curve has no step and the "Plays" readout matches the roll (0.93-1.03). His 5-8 m misses were on steep spots playing 0.33-1.26× their length, before 16.2 added that readout.
- **Steep greens:** 8-24% of the green within 14 m of the pin is steeper than a ball can stop on at stimp 11 on six courses; Cypress 9 is 61%. That adds to the 5-8 m problem and may be part of "the ball slides off".

## Feel against Golf Dreams

**The swing now matches:**

| What | Golf Dreams | Round 11 | Round 19 |
|---|---|---|---|
| Downswing | 183-217 ms | 238 ms | 208 ms |
| Visible downswing | 110-114 ms | 140 ms | 122 ms |
| Top of the swing | 150 ms | 200 ms | 183 ms |
| Follow-through | 233-250 ms | 962 ms | 258 ms |

What still differs is the time between shots: after the ball stops, Golf Dreams moves to the next shot in about 0.3 s; we wait 2.45 s. From hole-out to the next tee, Golf Dreams takes 2.75 s and we take 6.5 s.

## Proposals for Taylor (none of these are in this round)

1. **Faster flow between shots:** settle wait 1.3 → 0.5 s (putts 0.8 → 0.4 s) and an eased 0.45 s move to the next address. Hole-out to next tee 6.5 → about 4 s.
2. **Shape labels:** label FADE/DRAW from the thumb only, and fade out the rough scatter on short swings (labels per 74 swings: 12.5 → about 3; chips 7.4 → 1.4).
3. **Chips:** a target tick on the pull that stops the chip at the pin (chips more than 15% long: 33% → 18% if he misses the tick by 10%, 4% if by 5%).
4. **Putts:** treat the "Plays N ft" readout as the target on the pull (5-8 m holed 18% → 31%, left more than 1.5 m 57% → 21%, missing the target by 10%). No physics change.
5. **Tee shots:** show where a full swing stops, not just carries, or pick the club by it.
6. **Steep greens:** flatten Cypress Point and Pebble greens a little (greenK about 0.6, as Torrey North has).
7. **Little Course 5:** the Golf House stands in the line of play 57 m out on the 141 yd par 3, and balls fly through it. Either the house spot or hole 5's tee (a guess from round 13) is wrong; only Taylor knows which.
8. **Phone resolution setting:** Sharp 2x (today) / Balanced 1.5x / Battery 1x. 1.5x paints 44% fewer pixels; the biggest speed lever left.
9. Smaller: ball in flight a little lower on screen (more like Golf Dreams), the slow end of a long roll-out at 2x, a ride-along camera on long putts, an "unplayable" drop in deep hollows (Cypress 17, Pebble 6 and 8), aim that avoids water the club can't carry (Legends North 2), Pebble 6's beach marked as water, walls on buildings, trees in Augusta 16's bunker and on a few tee boxes, the ball mark beside the ball that still reads as a second cup.

## Tests

- New in `test/kit/`: the six testers from PR #17 (course, physics, saves, feel, speed, visual) plus bots.js, scenery.js, layout.js, closeups.js, and save fixtures from rounds 4 to 18.1. `test/rig19/`: perf19.js (frame cost per view), rounds19.js, through19.js, browser19.js. `test/r19/`: replay of Taylor's shot logs.
- On the merged build: rig16 smoke (hole 1 to the cup, 0 errors), rig17 tour17 (Augusta with 520 patrons, 0 errors), course and physics testers, the feel tester at 60 and 30 fps, perf19 on Augusta and Sawgrass (same savings as the perf branch), saves on rounds 4, 11, 14 to 18.1.

## Only the phone can tell

1. Is it smoother? Pause → Perf at Augusta's 1st tee, on a putt with the gallery behind, in the crowd cam and in the flyover, with Low Power Mode off and on.
2. Does the flyover start without the old stutter?
3. Do the shop cards' stat bars fill the card on the phone?
4. Anything look different that shouldn't? The picture should be the same as 18.1.
