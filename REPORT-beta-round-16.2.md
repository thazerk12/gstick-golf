# G$tick Golf: beta round 16.2 report (putting, roll, landings and the shot camera)

Built on Round 16.1. The menu reads "Round 16.2". It covers your messages after 16.1: the ball sliding instead of rolling, putts running long, how the greens look, the harsh camera after the swing, and landings (sand especially). It also uses your third shot log (Round 16.1, Little Course holes 1-5). The swing itself is unchanged.

## What you'll see and feel

1. **The ball rolls like a ball.** It used to turn at no more than 20 rad/s, which is a quarter of what a firm putt needs, so the ball's markings crept round while it moved: it looked like it was sliding. It now turns at its real rolling speed. At that speed the markings would strobe on a 60 Hz screen, so they get a motion blur that grows with the spin and fades as the ball slows. A putt you've lined up keeps its red line rolling end over end.
2. **Putts from the fringe go the distance the roll card says.** Every putt used to be paced for the green's speed even when it started on the slower fringe, so fringe putts died about 25% short on average, and anywhere from a third to one and a half times the distance. Now a putt is paced for the grass it really crosses.
3. **"Plays" readout on putts.** With the putter out on the green or fringe, the lie card reads like "Plays 14 ft ↓8 in": the hole is 8 inches below you, and the putt plays like a 14 ft flat putt. While you pull, the card shows the roll and "plays 14 ft" side by side. Pull until they match and the ball gets to the hole, before break. On real greens slope alone changes a putt by 20-40% either way, which is why your mid-length putts went 0.5 to 2.5 times the distance. Matching the two numbers in the no-browser rig rolls putts to within about 5% of the hole on green and fringe.
4. **Half wedges stop.** A part swing with a wedge or short iron kept too little spin and skidded on: a 75 m pitching wedge ran 10 m on the fairway (your kids' PW in the log ran 17 m after 56 m). Lofted clubs now keep more spin on part swings and the fairway grabs a little harder on landing. Fairway roll-out, before and after: PW 75 m 9.6 to 4.7 m, PW 34 m 14 to 8.5 m, 7-iron 100 m 17.6 to 10.5 m, driver 23 to 19 m. Carries and the carry numbers on the cards are unchanged. Greens are unchanged.
5. **Rough grabs a fast ball harder.** Long grass now drags more the faster the ball is going, as real rough does. Slow balls behave about as before.
6. **One smooth camera move after the swing.** No cut and no glide. The camera holds for 0.2 s, then slides from where you stood to behind the ball over about 2.4 s, easing in and out, while it turns onto the ball over the first second. It ends exactly where the follow camera would be, moving at its speed, so there's no lurch when it takes over. The horizon stays level. In 16.1 the camera rushed about 40 m in 0.4 s (up to 150 m/s) and then dropped back to 10 m/s. Now the biggest change in speed from one frame to the next is about 2 m/s (it was 20), and the ball stays on screen and clear of the cards in every frame (sand wedge: off screen 26 frames before).
7. **Sand landings.** A spray of sand thrown up and forward, a small pale cloud that hangs for a moment, and a crater left where the ball landed. The ball sits down in the sand, deeper if it came in hard (a slight plug). It still stops dead, as it did.
8. **Ground landings.** A hard landing on the fairway or tee leaves a faint scuff, half as dark as a pitch mark on a green. Greens keep their pitch mark and grass puff.
9. **Greens.** A crosscut mowing pattern (soft diamonds turned to the line of play) in place of the plain stripes, a darker clean-up ring just inside the edge where the mower turns, a two-tone collar, and a crisp line where green meets collar. The cup has a thin ring of darker cut edge round it so it reads as cut into the green, and the flagstick has a dark ferrule at the bottom and a band at the top. The slope shading is unchanged; the up and down to the hole is now in the "Plays" readout.

## What your three shot logs showed about putting

- On putts that missed from 3.5 to 9 m, your pull was almost the same every time (0.5 to 0.58 of a full pull) whether the hole was 4 m or 9 m away, so 4 m putts ran long and 9 m putts came up short.
- The card's flat roll was right on flat ground, but on real greens the slope moved the result 0.5 to 1.6 times. Fringe putts were 0.4 to 2.9 times.
- Short putts mostly dropped even when hit 2 to 5 times too hard, because the cup catches a firm putt that's on line.

## How it was checked

All in the no-browser rig (the game in Node, no pictures), since this container has no browser.
- **Putts:** about 2,900 start points 2-12 m from the pin on the Little Course and Augusta, paced by "Plays": 1.00 of the distance in the middle, 0.95-1.03 for 8 in 10, on green and fringe. Paced by the old card, on four courses: about 0.8-1.4 on the green and 0.35-1.4 from the fringe.
- **Spin:** a firm 10 m putt turns up to 128° a frame at 60 fps; the blur spans up to 75° then.
- **Camera:** `test/r162/camflow.js`, contact to the next address for a driver, 8-iron and sand wedge.
- **Swing:** the round 16 rig's swing numbers are unchanged. Hole 1 plays to the cup with no errors; `bag14.js` passes; the bots' tour scores are about the same as Round 16.1's, and the bot plays every hole of Augusta and the Little Course.

## Please try on your iPhone

1. Hit a few putts from 15 to 30 ft and from the fringe. Pull until the roll matches "plays". Do they get there? Does the ball look like it's rolling now?
2. Hit a drive and a wedge. Does the camera feel smooth from the swing to following the ball? Is 2.4 s too slow or too quick?
3. Put one in a bunker. Does the splash and the ball sitting down look right?
4. Look at a green up close. Too busy, or about right?

## What only your phone can judge

How the blur, the sand spray and the mowing look on a real screen, and how the camera move feels. Each is a number in `FEEL` if it needs a nudge: `FEEL.ballBlur.shutter` 0.6, `FEEL.sandLie`, `FEEL.green.mow`, `FEEL.contact.follow` (hold 0.2 s, ramp 2.4 s).

## Changed numbers (for the next round)

- `engine.js`: `SP` fairway and tee `mu` 0.42 to 0.55; rough and OB `roll` 0.42 to 0.30 plus `rollV` 0.035 per m/s; fringe `roll` 0.17 to 0.15. `ROLL` (part-swing spin keep, 0.55 to 0.82 by loft 18-34°) in `shotParams` and `simCarry`. New `rollRes`, `puttSpeedLine`, `puttPlays`.
- `game.js`: putts use `E.puttSpeedLine`; `puttPlays()` and `fmtRise()` for the cards; the shot log adds `plays`, `rise` and `roll` on putts. `FEEL.spinMax` 20 to 400 (a guard), `FEEL.ballBlur`, `FEEL.contact.follow`, `FEEL.green.mow`, `FEEL.land.scuffMin`, `FEEL.sandLie`. `greenTurf`, `spawnSand`, `addCrater`, `sandLie`, `matScuff`, `matFerrule`.
