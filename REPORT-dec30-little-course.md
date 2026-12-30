# Dec 30: Little Course clean-up and Augusta fixes

From Taylor's notes, Dec 29 late: "Hole 6 is still a nightmare. It's not flat enough ... I see a mound on the left" / "There's also a tree in the fairway on 6" / "There's no road that should get in the way on hole 8" / "There is no bunker on hole 9" / "I think our original one looked even better" / "On Augusta, the pink space trees are back too" / "There should be no carts on Augusta" / "I'm hearing like a fan whirring noise ... especially at Augusta" / "Clearly the checks are not really working".

## Little Course
Started from `scenery/little-course.js` as it was at 1f95f62 (before Beta 1.2's two hole 1 and 6 rounds), then only his notes, by `tools/dec30_little.js` (rerunnable; it drops what it wrote before). Beta 1.2's other work stays (putts read "2 feet / to hole", greens, swing, putting).
- Hole 1: pretty flat, the 2 ft mound gone; hole 3's green and bunkers kept out of the edit; a 20 m oak right on the line in front of the green removed.
- Hole 6: 158 yd from a new raised tee (the old pads in the fairway gone), an even fall to the green, a flat 25-30 m fairway, the green redrawn about 25 x 21 m (the survey's ran 80 m, under hole 7's tee shot), a pond left with a tree line behind it, trees up the left, a bunker right of the green, 5 m clear of hole 5's green and bunkers.
- Hole 7: its own raised tee beside hole 2's (hole 2's tee unchanged), a 14 m flat fairway falling evenly to the green, 10 m clear of the 6th green.
- Hole 8: the drive to the Golf House stops 25 m in from Franklin Road (it crossed holes 2, 3, 7, 8 and 9); the cart path across hole 7's shot ends short of it.
- Hole 9: no bunker.
- Hole 2: its tee 0.4 m lower so it plays uphill as his Mark it note says.
- Holes 2, 3, 4, 5, 8: fairways smoothed to under 1 ft, each keeping its own fall (Mark it uphill/downhill notes kept); every tee pad nearby kept level at its own height.
- Engine: scenery `grade` edits (set the ground to a line of play's heights, level across), `holeEdits.green`, `replaceFair`, `fair`, `removeBunkers` (scenery/FORMAT.md).

## Augusta
- The "pink space trees" were the flowering trees (dogwoods, redbuds): a canopy painted pink with round 18's big pink faceted lumps. Round 33 redid the azaleas but never these. Now each is a soft green crown with small blossoms in clumps (round 33's azalea build on a trunk); far ones are green with a touch of the bloom. The azaleas were not reverted (round 33's code is unchanged since; looks.js confirms).
- No golf carts (54 removed). Cart paths kept.

## Sound
The fan whir: the gallery's murmur bed, 18 synthesized voices on fixed pitches, measured as a steady band of noise round 470 Hz (level moves 3.5 dB, 81% of it within two octaves), louder at Augusta (x1.6). It is off (`FEEL.sound.crowd.murmur` 0); claps, cheers, oohs and groans unchanged. Wind, gusts, birds and the sea pass the new check.

## New checks (every round: `node test/qa/run.js --round`)
- `test/qa/courselook.js`: every hole of every real course: ground bumps over 1 ft across fairways and the landing corridor (against a smooth fit), tee pads level; trees, bunkers, water, roads, cart paths, carts and structures in a fairway, tee, green or the line of play (trees by the ball's height there; a bunker by the green is the green's own; a carry in mid-flight isn't in the way); holes on top of each other. Blocking for courses in `test/qa/course-rules.json` "clean" (Little Course: all; Augusta: carts). Hazards Taylor asked for are listed there (Little Course 8's bunker, Mark it 9).
- `test/qa/looks.js`: each course's scenery and the drawing code fingerprinted against the approved looks (`test/qa/looks-approved.json`, history from rounds 20, 26, 28, 33, Beta 1 and last night); anything back on a replaced version blocks. Tested: putting round 29's tree code and last night's Little Course back flags 13 reverts. At each release the lead runs `--accept`.
- `test/qa/hum.js`: the loops played under a hole, as the game plays them: a steady loop with a tone or a narrow band of noise (a hum, a fan) blocks; the gallery's level at Augusta against the strike.

## Results
- courselook: Little Course 0 blocking (9 listed: lines of play next to another hole's tee by a tee or green, and shared fairway outlines). Other courses listed, not blocking (dec30-lc/courselook-all-courses.md).
- looks: 0 reverts. hum: 0 flags (before the fix: the murmur flagged).
- Independent reviewer on the player-eye views: merge OK, no blockers (dec30-lc/REVIEW.md).
- Taylor's Mark it slope notes (qa/marks-expect.json): all 5 match now (hole 2 was 0.8 m uphill in the original too, 1 m wanted; its tee is 0.4 m lower, now 1.2 m).
- Round checks (`run.js --round`, 31 min): flight, simtour, kit course and physics, looks, hum, courselook: no blockers. holes: only the changes above (Little Course 2, 3, 5, 6, 7; Augusta's maps without carts), each from his notes. cliffs: 22 balls that can stop off the built ground on Pebble, Cypress, Torrey North, Legends, Sage Valley and Royal Melbourne; the same on main before this round (checked on 46d71db), not from it, so they go to the next Courses & Visuals round (ROADMAP).

## For Taylor
- The Little Course's routing crosses itself in places (1 over 3's green complex, 2 near 3's and 5's tee, 8 across 7's fairway). That's the survey's layout; re-routing is his call.
- The murmur comes back only as a real recording.
