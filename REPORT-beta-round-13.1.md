# G$tick Golf: beta round 13.1 report (Taylor's playtest list)

Built on Round 13 (the nine new courses are in), so the menu reads "Round 13.1". Save format unchanged; old saves load.

## What changed, item by item

1. **Putter hidden behind the club button:** on putts longer than about 3 m the camera put the ball (and the putter head behind it) under the round button. The putting camera now keeps the ball at least a tenth of the screen above the button's top, by lowering its angle over the ball at the same distance; the horizon and the cup stay where they were. Measured headless on an iPhone-sized screen: for 8 to 20 m putts the ball now sits 75% of the way down (before, by the same camera maths, 81 to 87%, which is behind the button).
2. **Three different distances:** the putter's button showed its full-pull roll (79 ft), which read as a third distance to the pin. It now shows no distance. The card that shows your pull's roll while putting says "roll" after the number.
3. **Ball size:** the ball shrank to 1 to 2 px as it came down on a far fairway or green, then looked big again at the putt. Outside putting it is now never smaller than 7 px across (the size at address), in the air and on the ground; within a couple of metres of the pin it goes back to the green's size so the ball and cup still match. Measured headless: 7 px through the whole drive, flight and roll.
4. **Ball marks:** were near-black discs about the size of the cup. Now small soft dents that only darken the green under them.
5. **Power:** full swings stop at 100%. Pulling past full still costs accuracy (the overswing), and the number turns red, but it never reads over 100% and adds no distance. Putts unchanged.
6. **Pull length (your later ask):** a full swing now needs a 30% shorter pull: 22.4% of the screen height, 125 to 233 px (was 32%, 179 to 333 px). The tempo window is scaled with it so the same thumb speed scores the same.
7. **Divots:** were flat dark ovals. Now a torn strip of bare soil in a ring of bruised turf, with the lifted piece of turf lying upside down a little way ahead. Per your note, each divot shows for 3 s and then fades away over 2.5 s, as if it had been fixed.
8. **Pebble Beach 3 (aimed into a tree):** the hole's line ran up to 74 m away from the real one, so the opening aim pointed through a tree 25 m off the tee. The line now follows OpenStreetMap's mapped hole. Separately, every course now checks the opening aim: if a full shot along it would hit a tree, it turns to the nearest clear line that lands on short grass. The test bot's average on Pebble 3 went from 6.5 (2 tree hits a round) to 3.7 (none).
9. **Torrey Pines South "not the right hole" and funny fairways:**
   - Hole 1 was routed from the wrong tee, 760 m from the real one: it was being played backwards down the 2nd fairway. It now starts from the real tee and doglegs left to the green, as the real one does.
   - The fairways on every real course were painted "even-odd", so where the course tools had cut a fairway into pieces (or pieces overlapped) the fairway came out hollow: rough inside with a thin double line round it. That was the straight strips and double lines in your screenshot. Fairways are now painted as one surface; this is shared code, so it covers all 16 real courses, round 13's included.
   - Other holes' tee boxes were bright slabs out in the rough; they are now mown fairway colour with a soft edge.
   - I checked every round 11 hole line against OpenStreetMap's own hole lines (now reachable from here) and replaced the ones that were off by more than 15 m: Torrey South 6 (1, 2, 5, 6, 13, 15), Pebble 10, Cypress 13, Torrey North 7, Sawgrass 8, the Old Course 7 (its 2nd turned 180°). Where OpenStreetMap's line started from a forward tee and ours matched the card better, ours stayed (Pebble 17, Old Course 13, 14, 17). The bot's averages over 6 rounds: Pebble 86.2 to 83.0, Cypress 87.8 to 83.7, Torrey South 87.5 to 89.7, Torrey North 84.8 to 84.0, Sawgrass 82.2 to 83.0, Old Course 81.5 to 78.5, with far fewer tree hits.
10. **Bare tan land to the horizon:** the land past the course now has clumps of low-poly trees out to about 1.2 km (gorse on the Old Course), never on the sea, and the coast land is patchy rather than one flat tan (Torrey's is a little greener). All 16 real courses. Cost: two extra draw calls and about 13,000 to 18,000 triangles (a course view is 70,000 to 290,000).
11. **The hole map:** a narrower lens from higher up, so it reads more like a plan; the ball has a marker you can always find; a dashed line runs to your club's full-power landing spot with a ring and a label ("D · 258 yd"); a fainter line runs on to the pin with what's left ("142 yd"). On the green: a line to the cup with the distance.
12. **The yellow box:** the tee markers were 16 cm boxes at the very edge of the levelled tee, so on a sloping real tee one sank into the bank and the other stood alone. Now a pair of round markers on short pegs, 2 m either side of the ball and a metre ahead, on the flat of the tee.
13. **Flags:** on the real courses each flag shows the course's name across the top and the hole number big, in plain lettering, no club emblems or look-alike marks. Colours: Augusta's plain yellow; Torrey Pines white; the Old Course white going out and red coming in (10 to 17), as St Andrews does. Pebble Beach, Cypress Point, Sawgrass and the nine new courses: white with dark green lettering, since I couldn't confirm theirs. Each course's colours are one line in its theme (`flag`), so they're easy to change.
14. **"That's a cart ride":** still one of the long-drive lines, and now also the line for really wild shots: out of bounds (headline, with the penalty under it), or finishing at least 40 m and a fifth of the shot's length off the aim line, off the short grass. Never after a tree bounce.

## Flag colour sources
- Old Course: [Scottish Golf History, coloured flags](https://www.scottishgolfhistory.org/origin-of-golf-terms/coloured-colored-flags/) (white for the outgoing holes, red for the return holes) and [Golf.com on flagsticks](https://golf.com/lifestyle/flagsticks-more-interesting-ever-knew/).
- Torrey Pines: an official embroidered pin flag sold as white ([listing](https://reach.dog/shop/patron-gear/products/torrey-pines-official-embroidered-white-pin-flag)).
- Augusta National: yellow, as on the Masters' flags ([Golf.com](https://golf.com/lifestyle/flagsticks-more-interesting-ever-knew/)).

## How it was tested
- This cloud session had no browser (Chromium downloads are switched off here), so the Playwright tests and the frame-time check on the heaviest course could not run, and I could not look at the 3D view. I measured triangle counts instead (above).
- New `test/node13_1.js` runs the real game in Node with a stand-in for WebGL: it plays frames, starts all 16 real courses (holes 1, 5 and 9 each) with no errors, checks the putting camera, the ball's pixel size through a drive, the 100% cap, the map overlay, divots appearing and fading, the cart-ride callout, and saves the 2D pictures (course paint, map overlay, flags).
- Engine: `test/augusta8.js` bot on the six round 11 courses before and after (numbers above); `calib`, `roll`, `trees4`, `bounce4` unchanged.

## Please check on your iPhone
1. A long putt (30 ft or more) from the fringe: are the ball and putter clear of the club button?
2. A drive: does the ball stay visible all the way down and through the roll, without shrinking away?
3. Pull a full swing: does 100% now come within a comfortable thumb pull? Too short or still too long?
4. Torrey Pines South holes 1 and 2, and Pebble 3: do they feel like the real holes now, and do the fairways look right?
5. The map: is it easier to read?
6. Look past the course on Torrey or Pebble: do the trees help, and is it still smooth (that's the one cost I couldn't measure)?
7. A divot and a ball mark: better, and does the divot fade nicely?
