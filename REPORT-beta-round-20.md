# G$tick Golf: beta round 20 report

**What it is:** the course-looks round. The bots now look at the whole game the way a player sees it, including every flyover, and compare each hole with real survey data. All 16 real courses got a pass, Augusta first. This round also brings in four things Taylor asked for: shorter waits, crowd lines about every other hole, a ball on the lip that drops in some of the time, and neater gallery ropes. Swing, power and putting feel are untouched. Menu label "Round 20".

Pictures and notes: project files `gstick-golf/round-20/`. Each course has a folder under `courses/<course>/` with FINDINGS.md and before/after pictures. Also `flyover/`, `aim/`, `play/` (with `rope/`) and `eyes/`.

## What Taylor saw, and why

- **Augusta's "huge brown thing":** round 18 painted the whole surveyed square in the course's pine-straw colour, except a band round the holes. The survey has no trees outside the course, so the opening flyover showed a bare olive-brown field in front of the clubhouse. Sawgrass, Legends, Royal Melbourne, the Old Course and Sage Valley had the same problem.
- **Hot pink ovals:** Augusta's 23 flower beds were painted as flat, fully saturated pink shapes, and flowering trees far off were drawn as pink blobs. Legends had the same.
- **The flyover:** the hole intro started past the pin looking back, then flew to the tee and passed over the point it was looking at. On most holes the view spun up to 10,800°/s, a half turn in one frame. The course flyover swung its look between landmarks (up to 5,000°/s) and went up and down between 15 and 155 m.
- **Aim not at the flag:** round 13.1's "don't aim into a tree" check simulated a *full* swing even for a 14 m chip. So near the green it turned the aim up to 25° off the flag when an imaginary full shot would have reached trees behind the green. About 1 spot in 27 within 60 m of the pin was affected. Off the tee, lay-ups aimed at a point a few degrees off the flag even on straight holes.
- **Why the round 19 bots missed all this:** they only looked at hole 1's tee view, never the flyover, and had nothing real to compare against.

## What changed

**The bots' eyes (`test/kit/look.js`)** record every flyover and hole intro frame by frame, measuring turn rate, jumps, lurches, height and looking away from the hole. They render the tee, landing, approach, green and overhead views of every hole. In every picture they flag bare land, hot pink and other unnatural colours, flat blobs, spikes on the horizon, and floating or buried objects. They also compare a top-down render of each hole with real data: tree cover from canopy-height maps, outlines from OpenStreetMap and Overture, and Sentinel-2 satellite colour. Aerial photo services are blocked from this machine, so that's the closest it gets to photos.

**Flyover and hole intro:**
- **Hole intro:** one calm glide on every hole. It starts high behind the tee, follows the hole at one height, settles its look on the pin, then dips into a short haze and lands on the address. A tap skips it.
- **Course flyover:** a smooth curve through the landmarks at one cruising height and speed, with the look turning at most 18°/s. It ends exactly where hole 1's intro starts. First hole, flyover plus intro: 23.6 s before, 17.4-20.8 s now.
- **Land round every course:** filled in with woods, lawns and the far land in each course's own colours, using the research and canopy data. No bare fields. Augusta's Magnolia Lane is lined with magnolias.
- **Far trees:** no more white spikes on the horizon; distant trees are hazed like the land behind them.

**Aim:** the game now opens aimed at the flag whenever your club can reach it. Across 46,214 test spots on all 16 courses, the share of reachable spots aimed at the flag went from 95.9% to 100% with the starter bag, and from 95.3% to 100% with the adult bag. Par 3 tees aim at the flag unless that shot finds water or out of bounds; with the starter bag that's now 68 of 68, up from 45. Real lay-ups on long holes and doglegs stay.

**Courses** (details and pictures per course in `round-20/courses/<course>/`):
- **Augusta:**
  - The pink ovals are now 3D azalea shrubs in mulch beds (334 of them): behind 12, down 13's creek, round 16 and the clubhouse.
  - Pine straw is rust instead of olive, the pines are darker, and the fairways are one even tone.
  - 1,384 trees were added where the survey missed them, and the par 3 course's greens, tees and bunkers are drawn.
- **Sage Valley:** the same treatment, plus stripes along the hole instead of a checkerboard.
- **Pebble Beach and Cypress Point:**
  - The stepped 18th seawall now runs level, and the cliffs are painted rock.
  - About 10 ha of survey noise standing in Stillwater Cove is now flat sea, and 2.4 ha of beach that sat under the sea (Pebble 6) is raised.
  - Granite faces across Cypress 16 and 15, plus beaches, horizon sea and the missing trees.
- **TPC Sawgrass:**
  - All 22 timber bulkheads, including the island green, have a level cap instead of steps.
  - Rust pine straw, a pine wall past the survey and darker lakes.
  - Four houses that stood right behind the 17th green are dropped; the research photos show the mound and pines there.
- **Torrey Pines South and North:** past the survey the ground was flat fans 60-90 m high, a dark wall from the 3rd tee where the bluff should drop to the beach. They're now filled from a real height model, so the 3rd tee looks out to the sea. The box-shaped fairways are rounded.
- **Santaluz:** real ground past the survey, stripes instead of checkers, and sage mounds in the gold native grass.
- **Grey Oaks:** bare pine trunks no longer stand like poles by the greens and in the sand. Palms, live oaks and pines now stand where the research puts them.
- **The Little Course:** hole 5's tee was wrong, not the Golf House. Round 13's tee point sent the line through the building 54 m out. The tee now sits where OpenStreetMap's tee box is, pointing at the 5th green, with the house off to the right.
- **Franklin Bridge:** colours follow Taylor's photo of 18: darker hardwoods, deeper fairways, blue-grey ponds. The woods follow the real canopy.
- **Legends North and South:** no more orange autumn crowns on summer grass; the pink blobs are shrubs in mulch beds.
- **The Old Course:**
  - The bay's coastline drowned the whole town; it's refitted to the real sea.
  - The 230 m hotel "wall" by hole 2 is now six blocks with pitched roofs.
  - The neighbouring links are painted in.
- **Royal Melbourne West and Composite:** the orange suburb behind the tees is softened, with more yard trees and less bright brick.

**Taylor's other asks:**

| | Before | After |
|---|---|---|
| Ball at rest to next address | 2.45 s | 0.98 s (an eased move, not a cut) |
| Putt stops to next address | 0.80 s | 0.42 s |
| Hole-out to next tee (card tapped at once) | 5.8 s | 4.3 s (up to 5.2 s on long par 5s, because of the intro) |
| Holes with a patron line (Augusta, 36 holes, holding to fast-forward) | 8 | 18 |
| Lines offered but never shown | 17 | 0 |
| Balls stopped hanging on the lip that drop in (of 181 in 38,593 putts) | 0 | 92 (51%), after a 0.5-1.5 s pause |
| Gallery rope spans over a cart path or road | 83 | 0 |
| Gallery post spacing / height | 1.8-14.6 m / 0.76-0.91 m | 5.0 m / 0.95 m |

Patron lines are planned as one per pair of holes, seeded by the round. Big moments (ace, eagle, chip-in, long putt) still get a line on any hole. When you hold to fast-forward, a line waits until the fast-forward ends and stays up for its reading time; a tap brings it forward.

**Crowd code location:** all crowd, rope and patron-line code is between `CROWD + PATRON LINES: BEGIN (rounds 17-20)` and `... END` in game.js. The waits are in `FEEL.flow` and `FEEL.cam.backT`.

## Checks

- **Play-throughs:** the rig16 smoke test plays hole 1 to the cup, and the rig17 tour plays Augusta holes with 520 patrons and every crowd setting. Both had 0 errors.
- **Saves:** 16 saves from rounds 4, 11, 15, 16.3 and 18.1 load unchanged and resume on the right course and hole.
- **Frame cost (test renderer, against Round 19):**
  - Augusta's tee view is about 9% slower (64 → 70 ms) and its flight view about 21% slower (75 → 91 ms), because of the added woods and shrubs. That's still well under Round 18.1 (117 ms at the tee).
  - Pebble is mixed, between −8% and +40% by view; its crowd-cam view is the outlier (44 → 63 ms).
  - The Old Course is unchanged.
  - The phone will feel these less than the software renderer shows.
- **Look tester:** the brown field and pink blobs are gone from Augusta's checks.

- **Independent review:** a separate reviewer read the whole change, rebuilt it, replayed saves, loaded every real course and its flyover in Chrome, and found nothing blocking. Two small fixes went in from it: the course surroundings read their masks without stalling the graphics (course load had gone from about 0.1 s to 5-16 s in the test browser, now about 0.1 s again), and the gallery rope posts can't be wrongly hidden. Smoke play-through, the Augusta crowd tour and saves passed again after the fixes.

## Known limits

- **Hole intro on sharp doglegs:** the glide still turns fast on a few, up to about 325°/s for a moment on Augusta 13 and 180°/s on Augusta 2, right at the haze dip. Most holes stay calm. If it still reads as fast on the phone, the fix is a longer intro or looking at the pin throughout.
- **Woods from above** look a little browner and thinner than in real life, because the shared pine shape has narrow crowns. From the ground they look right.
- **Azalea shrubs on steep banks** float about 0.6 m.
- **A grey band** shows along Torrey's sea horizon, and Pebble's high views have some flicker on the sea.
- **Old Course and Royal Melbourne:** their pale tan links and heath ground is the research's colour; it's a look call for Taylor.
- **Franklin Bridge 9** is probably still the pre-2021 layout; there isn't enough evidence to move it.
- **No aerial photo comparison:** those services are blocked here. The bots used satellite colour, canopy height and map outlines instead.

- Round 19 saves have no test fixture yet; make one after merge (`test/kit/saves.js --make-fixtures`). This round doesn't change the save format.
- Pausing during the intro's haze dip can leave the haze under the pause menu until play resumes.

## For the phone

1. Does the flyover and hole intro feel calm now?
2. Do the courses look like the real places, Augusta especially?
3. Do the shorter waits, the crowd lines and the ropes feel right?
