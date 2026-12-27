# G$tick Golf: beta round 18 report (course scenery)

Built on round 17.2. Your ask: make each course look and feel like the real place, with its landmarks, cart paths and carts, your notes in `scenery/TAYLOR-NOTES.md`, a short flyover before each course, and geese at Franklin Bridge. The menu reads "Round 18".

## What changed

1. **Every course is placed on the real map.** Each of the 16 courses has a scenery file built from the scenery research and OpenStreetMap, lined up with the real greens to under 1 metre. Buildings, bridges, walls, nets, grandstands, roads, ponds and cart paths sit where they really are.
2. **Real trees.** Each tree gets a kind that fits the course: Augusta's tall pines, Franklin Bridge's hardwoods and willows by the water, Monterey cypress at Cypress Point and Pebble, palms at Grey Oaks, tea trees and eucalyptus at Royal Melbourne. Broadleaf trees now fill from the lowest branch up instead of looking like lollipops, and the ball hits them where they look full.
3. **The land past the course.** The whole course is painted out to its edges, and real ground rises out to 20 km (the Pacific at Torrey and Pebble, St Andrews town, the Harpeth valley), with distant trees and haze in place of the old made-up hills.
4. **Cart paths and carts on every course.** The real paths are painted in, with parked carts by greens, tees and the clubhouse. Round 17's walking patrons now use the real cart paths where a hole has one, and stand on the rough out of the camera's way as before.
5. **Course flyover.** Before the first hole of a round the camera flies over the course's landmarks with a caption for each, then glides down to the 1st tee. It runs 20 seconds at most. Hold your finger down to go 3x faster, like a shot, or tap Skip. Pause → Course flyover turns it off.
6. **Franklin Bridge geese.** Flocks of Canada geese graze by the water on a few holes (four spots on the course). They walk around, and when a ball lands near them they run, honk and fly off.
7. **Flags.** Course name and hole number on each flag in the course's colours, no club emblems. Franklin Bridge reads "Franklin Bridge GC" in black with our own little red bridge.
8. **A Scenery setting.** Pause → Scenery: **Full** (the default) or **Light**, which keeps the look but draws fewer far trees, a coarser course picture and no house rows or town blocks, for a faster phone.

## Your notes, checked off

- **Franklin Bridge 4:** the small red bridge on the right over the water, fairway to green. Done.
- **Cart paths and a few parked carts on all courses.** Done (11 to 106 path runs and 18 to 76 carts per course).
- **Franklin Bridge flag:** "Franklin Bridge GC" in black with a simple red bridge of our own. Done.
- **Little Course 4:** a big tree up right that you can still play past, with a bunker past it fronting the green, same length. Done.
- **Little Course clubhouse:** Golf House Tennessee from your photo: red brick, white trim, teal shutters, the columned porch with its pediment, hip roof, chimneys, the US flag, boxwood hedges and the plaza with its pedestal. Done.
- **Franklin Bridge 1:** the driving range to the left with a tall net you can see from the tee. Done.
- **Course intro flyover,** 20 s max, landmarks, hold to fast-forward, smooth camera. Done.
- **Canada geese** near the water on a few Franklin Bridge holes, walking and flying off when a ball lands near. Done.

## What each flyover shows

- **Augusta:** Magnolia Lane, the clubhouse, the Big Oak, 1 Tea Olive.
- **Cypress Point:** the 16th, over the Pacific, the clubhouse.
- **Franklin Bridge:** the red bridge on the 4th, the Harpeth River, the clubhouse and the 1st.
- **Grey Oaks (Palm):** the 18th, the clubhouse, the lagoons, the 1st.
- **Legends North:** the clubhouse, the pond on the 2nd, the 1st.
- **Legends South:** the clubhouse, Roper's Knob.
- **The Little Course:** Golf House Tennessee, the nine par 3s.
- **Old Course:** the Road Hole and the Old Course Hotel, the Swilcan Bridge, Hamilton Grand, the R&A clubhouse, the 1st and the Swilcan Burn.
- **Pebble Beach:** Carmel Bay, the seawall on 18, the 18th green, the Lodge.
- **Royal Melbourne (West and Composite):** Hell's Half Acre, the 7th West on its knoll, the clubhouse, the 18th West green, the 1st.
- **Sage Valley:** the clubhouse, the cottages, 1 Redbud, the lake.
- **Santaluz:** the 18th, the clubhouse.
- **TPC Sawgrass:** the island green, 18 with water down the left, the clubhouse, the 1st.
- **Torrey Pines (North and South):** the bluffs over the Pacific, the Lodge, the clubhouse.

Pictures of every course (round 17 tee, round 18 tee, flyover frames and landmark close-ups) are in the project files under `gstick-golf/round-18/pictures/`.

## Frame cost (test rig)

Measured in the no-browser rig with a real WebGL renderer (headless-gl, software), drawing one frame at the first tee. These are only for comparing before and after; your phone's GPU is much faster than this renderer, and the software renderer's times move a few percent run to run.

| Course | Triangles r17 / Full / Light | Draw ms r17 / Full / Light | Draw calls | Scenery build |
|---|---|---|---|---|
| augusta | 301k / 471k / 389k | 42.4 / 54.4 (+29%) / 48.4 (+14%) | 37 / 51 | 899 ms |
| pebble-beach | 339k / 465k / 385k | 41.8 / 49.9 (+19%) / 44.6 (+7%) | 28 / 31 | 842 ms |
| cypress-point | 243k / 405k / 328k | 38.9 / 49.1 (+26%) / 42.9 (+10%) | 36 / 37 | 864 ms |
| torrey-south | 231k / 355k / 293k | 32.1 / 39.2 (+22%) / 35.4 (+10%) | 35 / 37 | 467 ms |
| torrey-north | 193k / 308k / 254k | 30.2 / 43.1 (+43%) / 36.9 (+22%) | 37 / 40 | 510 ms |
| sawgrass-stadium | 258k / 447k / 369k | 41.5 / 53.9 (+30%) / 48.9 (+18%) | 45 / 57 | 1027 ms |
| old-course | 198k / 296k / 235k | 34.8 / 41.7 (+20%) / 37.4 (+8%) | 39 / 40 | 631 ms |
| little-course | 124k / 170k / 147k | 17.2 / 21.7 (+26%) / 22.0 (+28%) | 33 / 40 | 235 ms |
| legends-north | 194k / 325k / 238k | 28.9 / 41.4 (+43%) / 33.5 (+16%) | 37 / 48 | 505 ms |
| legends-south | 257k / 414k / 329k | 26.3 / 36.1 (+37%) / 33.4 (+27%) | 32 / 46 | 529 ms |
| franklin-bridge | 188k / 318k / 240k | 23.1 / 30.1 (+30%) / 26.3 (+14%) | 39 / 53 | 672 ms |
| grey-oaks-palm | 249k / 393k / 303k | 27.5 / 37.6 (+37%) / 36.4 (+32%) | 40 / 52 | 742 ms |
| sage-valley | 247k / 462k / 383k | 35.2 / 51.3 (+46%) / 45.3 (+29%) | 39 / 47 | 1214 ms |
| santaluz | 352k / 466k / 361k | 43.7 / 51.0 (+17%) / 40.5 (-7%) | 39 / 52 | 641 ms |
| royal-melbourne-west | 213k / 374k / 271k | 30.5 / 44.8 (+47%) / 37.0 (+21%) | 37 / 36 | 650 ms |
| royal-melbourne-composite | 219k / 373k / 278k | 35.1 / 48.8 (+39%) / 42.5 (+21%) | 38 / 40 | 613 ms |

Building a course's scenery takes 0.2 to 1.2 seconds once, while the course loads. The game's own per-frame work (physics, crowd, geese) stayed at about 0.4 to 0.8 ms. If Augusta, Sage Valley or TPC Sawgrass feel slow on your phone, Light is the first thing to try.

## Please look on your phone

1. Start a round at Franklin Bridge: watch the flyover, try holding your finger to speed it up, find the red bridge on 4 and the net left of 1, and land a ball near the geese.
2. Start a round at The Little Course: does Golf House look like your photo, and does the tree on 4 play right?
3. Play a hole at Augusta and TPC Sawgrass with Scenery Full, then Light. Does either feel slower than round 17.2?

## Open questions

- **Franklin Bridge's old trestle bridge.** The research mentioned one behind the 7th green, but the map shows only one river crossing (the red bridge on 4). I left it out. Is there a second bridge?
- **Flag colours.** These still use white flags because I couldn't confirm the real colours: Pebble Beach, Cypress Point, Santaluz, Sage Valley, Grey Oaks, TPC Sawgrass and Royal Melbourne. If you know any of them, they're a one-line change each.
- **Hole order** at The Little Course and Legends South is still a guess from round 13.
- **Augusta and Franklin Bridge flyovers** can't reach every far landmark inside 20 seconds, so they show the nearest ones.

## Notes

- Tested in the rig on all 16 courses: no shader or script errors (only texture-size warnings that three.js always prints), flyovers ran to the 1st tee, geese flushed on a landing. Engine tests (`test/calib.js`, `test/trees4.js`, `test/bot.js`) passed, so carries and tree hits are unchanged apart from the bigger tree crowns.
- Map data (c) OpenStreetMap contributors, ODbL.
- Details for the next round are in HANDOFF.md under "Round 18".
