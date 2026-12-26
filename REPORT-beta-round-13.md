# G$tick Golf: beta round 13 report

**What it is:** the last nine real courses: The Little Course, Vanderbilt Legends North and South, Franklin Bridge, Grey Oaks Palm, Sage Valley, Santaluz, and Royal Melbourne West and Composite. Added the same way round 11 added its six. The swing, sound, menus (beyond the course list), the round 11 courses and the save format are unchanged.

## Where they are
- **Tour → Real courses**, now sixteen, all open from the start: The Little Course first, then Legends North, Legends South, then Franklin Bridge, Santaluz, Royal Melbourne West, Royal Melbourne Composite, Grey Oaks Palm, Sage Valley, then round 11's seven in the same order as before (Torrey North … Augusta).
- Legends and Royal Melbourne are two cards each (North / South, West / Composite).
- **The Little Course** is nine par 3s (59 to 169 yd), par 27. Its event is the easiest (one difficulty dot) with a cut of +4. Every other new course is par 70 to 72, cut +8, like Augusta.
- Stars are now out of 75 (25 events).

## Which holes are best guesses
- **Legends South:** the hole order is my best guess. South has no numbered hole lines on the map; the order was solved from the land North leaves, matching the card's lengths. Six lines of play run 36 to 70 yd off the card (1, 6, 8, 10, 12, 15), which fits it being a guess.
- **The Little Course:** the hole order is a best guess too (not numbered on the map either).
- **Franklin Bridge:** holes 1 to 8 and 10 to 17 come straight from the map. **18** is inferred (the island green from the current par-4 tee). **9** is a guess: the new par-3 9th isn't mapped yet.
- **Royal Melbourne:** no lidar reaches it, so its ground is a 30 m elevation model and its greens come from that coarse data, not a survey. Their contours are smoothed away, and they came out as tilted planes up to 14%; I flattened both Royal Melbourne courses' greens to 0.4 of that (the same `greenK` Torrey North uses), so the steepest is now about 5.5%, close to Augusta's steepest. The bot's score there went from 94 to 77.
- Everything else (Legends North, Grey Oaks Palm, Sage Valley, Santaluz) takes its hole order from the map's numbered hole lines, with pars matching the card.

## One fix to the data
- **Grey Oaks Palm 14** (par 3, 203 yd) was broken in the data file: its green isn't outlined on the map, so the course tool joined the hole to the 13th green, 438 yd away, and the tee faced away from the hole. I put a 30 × 24 m green (565 m²) at the end of the mapped hole line, made the line of play straight from the tee to it (197 yd), and took its heights from the survey ground there (a raised pad, which looks like the real green). So 14's green shape is mine, not mapped.
- The Royal Melbourne files' header named the wrong source (USGS lidar); it now names the Copernicus elevation model and Meta's tree-height map. The credits line under the tour list adds both.

## The look
- **Middle Tennessee** (The Little Course, Legends, Franklin Bridge): hardwoods and cedars, white sand, low wooded hills all round and a soft blue ridge behind. No mountains.
- **Grey Oaks Palm:** Sawgrass's Florida look with bluer lakes. **Sage Valley:** Augusta's pine country, darker pines and pine straw.
- **Santaluz:** tan chaparral hills near, blue-grey ranges further out, no snow.
- **Royal Melbourne:** pale firm fairways, heath rough, golden sand, grey-green gums, flat with low tree lines.

## Frame time (`test/courses13.js`, 393×852 at 2×, SwiftShader software rendering, median of 30 frames at the tee)

| Course | Holes measured | Median ms per frame | Mean against Augusta |
|---|---|---|---|
| Augusta National | 12, 1, 13 | 404, 453, 534 (mean 464) | |
| The Little Course | 1, 5, 9 | 363, 329, 304 (mean 332) | −28% |
| Legends North | 4, 1, 15 | 648, 464, 469 (mean 527) | +14% |
| Legends South | 6, 1, 12 | 411, 481, 452 (mean 448) | −3% |
| Franklin Bridge | 18, 1, 7 | 478, 418, 482 (mean 459) | −1% |
| **Grey Oaks Palm** | 13, 1, 15 | 654, 446, 521 (mean 540) | **+16%** |
| Sage Valley | 15, 1, 10 | 416, 467, 413 (mean 432) | −7% |
| Santaluz | 1, 9, 2 | 562, 469, 467 (mean 499) | +8% |
| Royal Melbourne West | 11, 1, 4 | 381, 447, 395 (mean 408) | −12% |
| Royal Melbourne Composite | 10, 1, 4 | 369, 413, 486 (mean 423) | −9% |

- **The heaviest new course is Grey Oaks Palm:** its 13th tee (a lake across the view) is 22% slower than Augusta's slowest view (654 against 534 ms). That's in line with round 11's Sawgrass (+19% mean, 617 ms on the island 17th). Water filling the screen is again the cost.
- Legends North 4 is the second heaviest single view (648 ms; 279,000 triangles, 466 trees).
- Triangles per frame: 75,000 to 344,000 (Augusta 103,000 to 220,000). Draw calls: 21 to 33 (Augusta 22 to 27).
- Each file loads in 130 to 430 ms from a local server; building a hole takes 1 to 7 ms in the engine.
- These are software numbers. They compare courses with each other; a phone's graphics chip will be much faster.

## Tests
- `test/savecompat13.js /path/to/round-12.2-site`: saves written by the round 12.2 build (main) load with 0 changed fields, and a round left half played continues at the right hole on Augusta, on Pebble Beach (round 11) and on a generated course. The tour then shows 25 events.
- `test/courses13.js`: all 153 new holes build over http, no page errors.
- `test/offline11.js` and `test/app4.js` (install, offline, update) pass.
- `COURSE=11..19 node test/augusta8.js 6` (the crude bot, which aims at the pin and reads nothing): The Little Course 27.7 (par 27), Legends North 84, Legends South 86, Franklin Bridge 76, Grey Oaks Palm 80, Sage Valley 97, Santaluz 81, Royal Melbourne West 77, Composite 78 (Augusta 94). Every tee lies on a tee and every pin on a green.
- Not re-run: the swing, putting, callout, interface and sound tests (none of that changed).

## Known limits
- **Sage Valley is the tightest:** 700+ trees on 8, 10 and 15, and the bot hits trees about 10 times per hole there. That fits the real course, but it's the one to try first if anything feels unfair.
- Lines of play that run 40 yd or more off the card (the HUD keeps the card's yardage): Legends South (above), Legends North 13 (−40), Sage Valley 8 (−41) and 15 (−77), Royal Melbourne Composite 4 (−46) and 17 (−63).
- Tee pads show as flat light-green rectangles in front of some tees (Legends North 4 and 15, for example), the same thing as in your round 11 screenshot. That's in the feedback log for the graphics round.
- Names are trademarks and most of these are private clubs (Sage Valley, Santaluz, Grey Oaks, Royal Melbourne), on a public site, as with round 11. Each name is one line in `COURSES`.
- The claude.ai artifact copy of the game doesn't carry the course files.

## Only the phone can tell
1. Does The Little Course work as a first course: short, easy, clear?
2. Legends South: do the holes feel like a real routing? Its order is a guess.
3. Grey Oaks Palm 13: is it smooth? It's the heaviest new view.
4. Royal Melbourne: do the flattened greens feel right, or too flat?
5. Sage Valley 8, 10 and 15: tight, or unfair?
