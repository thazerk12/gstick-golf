# G$tick Golf: beta round 11 report

**What it is:** six more real courses, 18 holes each, in the tour: Pebble Beach, Cypress Point, Torrey Pines South, Torrey Pines North, TPC Sawgrass (Stadium) and the Old Course at St Andrews. The swing, menus, sounds and save format are unchanged.

## Where they are
- **Tour → Real courses:** all seven real courses (Augusta included) in one group at the top, open from the start, outside the unlock chain, easiest first by slope rating: Torrey North, Torrey South, Sawgrass, Old Course, Pebble, Cypress, Augusta. Each is par 72 with a cut of +8, like Augusta.
- The nine six-hole events are untouched and still unlock one after another. The menu reads "Event N of 9" now that the real courses sit outside that chain.
- Stars are now out of 48 (16 events). Daily and quick rounds still use the four generated courses.

## How they load
- Each course is its own file (1.1 to 2.3 MB) and loads the first time it's played, behind "LOADING PEBBLE BEACH…" (0.1 to 0.5 s from a local server). After that the phone keeps it, so it plays offline.
- A course never played, opened offline, says it needs a connection once. Augusta still comes with the game as before.
- Each file's address carries its own version, so a regenerated course replaces the old copy on the phone.

## The look
- Each course has its own colours: white Monterey sand and dark cypress at Pebble and Cypress, tan sand and sandstone at Torrey, white sand and tea-dark ponds at Sawgrass, a grey sea and pale links grass at St Andrews.
- **The sea:** at Pebble and Cypress the survey itself shows where the sea is; at Torrey and the Old Course I drew the coastline from the survey's low ground and added open sea out to the horizon. Hills stand only on the land side. Sawgrass gets flat tree lines.
- At Torrey and the Old Course the haze starts further out (600 to 4,600 m), so the ocean below the cliffs reads blue at the horizon.

## One change to the ground
- **Torrey Pines North's greens are flattened to half their surveyed slope.** The survey is from 2014; the North greens were rebuilt in 2016. Several were steeper than a green can be at stimp 11: a ball landing by the pin on 16 rolled 30 m back down the fairway, and the test bot never finished the hole. Now its scores there look like the other courses'. No other course is changed.

## Frame time (`test/courses11.js`, 393×852 at 2×, SwiftShader software rendering, median of 30 frames at the tee)

| Course | Holes measured | Median ms per frame | Against Augusta |
|---|---|---|---|
| Augusta National | 12, 1, 13 | 401, 418, 489 (mean 436) | |
| Pebble Beach | 7, 1, 18 | 370, 495, 488 (mean 451) | +3% |
| Cypress Point | 16, 1, 17 | 478, 437, 422 (mean 446) | +2% |
| Torrey Pines South | 3, 1, 4 | 426, 420, 485 (mean 444) | +2% |
| Torrey Pines North | 15, 1, 14 | 392, 416, 599 (mean 469) | +8% |
| TPC Sawgrass | 17, 1, 18 | 617, 401, 538 (mean 519) | **+19%** |
| The Old Course | 11, 1, 17 | 486, 590, 404 (mean 494) | +13% |

- **Sawgrass is the heaviest:** its island 17th is 26% slower than Augusta's slowest view (617 against 489 ms). The cost is water filling the screen (the water is the most expensive thing drawn), not triangles: 105,000 there against Augusta's 218,000 on 13.
- Triangles per frame: 70,000 to 287,000 (Augusta 103,000 to 220,000). Draw calls: 21 to 33 (Augusta 22 to 27).
- Building a hole: 70 to 430 ms in this test, as Augusta's (140 to 340).
- These are software numbers. They compare courses with each other; a phone's graphics chip will be much faster and may weigh water differently.

## Tests
- `test/savecompat11.js`: saves written by the round 10 build load with 0 changed fields, and a round left half played (on Augusta, and on a generated course) continues at the right hole.
- `test/offline11.js`: a course played once plays offline; one never played says it needs a connection; a new version replaces the cached copy.
- `test/courses11.js`: all 108 new holes build, no page errors.
- `test/app4.js` (install, offline, update) passes.
- `COURSE=5..10 node test/augusta8.js 6` (the crude bot): Pebble 86, Cypress 88, Torrey South 88, Torrey North 85, Sawgrass 82, Old Course 82 (Augusta 94). Every tee lies on a tee and every pin on a green.
- Not re-run: the swing, putting, interface and sound tests (none of that changed).

## Known limits
- From the course spec: four lines of play run long or short of the card (Cypress 2, Old Course 2 and 14, Pebble 6), the HUD keeps the card's yardage. Pebble 8's chasm is ground, not water. A few roofs near holes in California and Florida may show as trees.
- The coastlines at Torrey and St Andrews are straight lines; the shore beyond the survey is approximate.
- The names are trademarks, Cypress Point is a private club, and the site is public, as with Augusta. Each name is one line in `COURSES` in `engine.js`.
- The claude.ai artifact copy of the game doesn't carry the new course files; there they say they need a connection.
- The other nine courses still wait on hole numbers (see the course spec).

## Only the phone can tell
1. Does each course load quickly the first time, and open instantly after?
2. Is the island 17th at Sawgrass smooth? It's the heaviest view.
3. Does the sea read right at Pebble 7, Cypress 16, Torrey South 3 and the Old Course?
4. Do Torrey North's greens feel right now, or too flat?
