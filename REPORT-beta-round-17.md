# G$tick Golf: beta round 17 report (crowds and patrons)

Built on round 16.3.1 (the U.S. Kids Golf ball name), so everything from round 16.3 down is as it was. The menu reads "Round 17". This is the patrons round from the spec in the project's `gstick-golf/patrons/` (SPEC.md), with the trimmed 2,002-line comment bank in `gstick-golf/patrons/crowd-bank/`.

## What you'll see

1. **Galleries at tour events.** Low-poly people in the game's flat look stand round the greens, along the landing zones behind a cream rope on thin stakes, behind the tees and in a thin line down both sides of the hole. No faces, logos or writing on clothes. Each person is different: build, shirt, trousers or shorts, skin, hair, and a cap, bucket hat, visor, straw hat or no hat. Each person has a soft shadow painted into the ground like the trees.
2. **The crowd grows event by event (your ask, Dec 26).** Patrons per hole, at Full:

   | Course | Patrons | | Course | Patrons |
   |---|---|---|---|---|
   | The Little Course (Sned's Tour Championship) | 10, round the greens only | | Royal Melbourne West | 230 |
   | Franklin Bridge | 24 | | Royal Melbourne Composite | 265 |
   | Legends North | 38 | | TPC Sawgrass | 300 |
   | Legends South | 52 | | The Old Course | 340 |
   | Grey Oaks Palm | 78 | | Pebble Beach | 380 |
   | Santaluz | 104 | | Cypress Point | 420 |
   | Sage Valley | 130 | | Augusta National | 520 |
   | Torrey Pines North | 160 | | | |
   | Torrey Pines South | 195 | | | |

   This follows your tour order for the career mode. It's one table (`CROWD_SIZE` in game.js), and the career round can set any event's crowd by course or per event. The four made-up courses' six-hole events start at 30 and add 15 each. Ropes go up at galleries of 100 or more.
3. **They react.** They go quiet and still with hands clasped while you address the ball. Heads follow the ball in flight. Then the reaction ripples out from where it happened:
   - a pure drive gets applause at the tee; a good one a polite clap; a hook or slice a wince and an "ooh";
   - a ball passing within 6 m of them low: they duck, with a gasp;
   - trees: a wince; sand: a small "aww"; water: a groan; out of bounds: a quiet groan;
   - rough after a hook or slice: a few point at the ball;
   - close approach: big applause at the green; green hit: a clap;
   - a putt heading for the cup: a rising "ooh"; a lip-out: a big "aww"; a missed short one: a groan; way past: a wince;
   - holed: a cheer for a long putt or a chip-in, then applause; birdie applause; par a clap; bogey nothing;
   - hole in one or eagle: the whole hole cheers.
4. **Patron chatter.** Now and then a patron says something in a cream speech bubble, picked for the course, its region and the hole: egg salad and pimento cheese at Augusta, Scottish and English sayings at the Old Course, Australian at Royal Melbourne, Tennessee at the local courses, Sawgrass 17, the Road Hole, Amen Corner and so on. It keeps to the bank's pacing: about one hole in three has none, at most 17 on 18 holes, 12 s apart, none repeated in a round (or from the last 120 shown), at most three tournament references a round. A bubble never shows during the swing (the swing clears it), sits clear of the ball, the cards and the buttons, and points at the patron talking, who points or cheers. When you hole out the camera looks down at the cup with the gallery out of frame, so that bubble sits at the side with its tail pointing off the edge, as a voice from the gallery.
5. **Pause has two new rows:** Crowd (Full / Light / Off: Light halves the crowd) and Patron chatter (On / Off). Pause → Perf shows "crowd N", and "(auto)" if the game thinned the crowd itself.
6. **Crowd sound.** A murmur under everything at tour events (louder at Augusta), quiet at address, plus clap, applause, cheer, groan, aww, ooh, aah and gasp. At Augusta a far-off roar from another hole now and then, never at address.

## What only your phone can judge

1. **Speed.** Play Augusta holes 2, 12, 13 and 18 with Pause → Perf on, Crowd Full, then Off, and in Low Power Mode. It should hold 60 fps (30 in Low Power). If it drops for 3 seconds, the game thins the crowd itself to half, then a quarter, and the Perf line says "(auto)".
2. **The look.** Are the people the right size and number for each course? Do the rope and stakes read? Should the Little Course have more or fewer than 10?
3. **The sounds.** These are made by the game, not recorded (see below). Do the claps and murmur sound like a gallery, and are the cheers and groans good enough until real recordings go in?
4. **Bubbles.** Do they show often enough without getting in the way? Is the "voice from the gallery" at hole-outs OK?

## Decisions and limits

- **The crowd sounds are synthesized, not recordings.** The spec picked CC0 recordings on freesound.org, but freesound.org couldn't be reached from this build, so the game makes the sounds itself at load (many single claps for applause, sung vowel crowds for cheers, groans and "ooh", a talking murmur loop). They're made in small pieces while the menu is up, so nothing stalls mid-round. A later round can drop in real recordings through `tools/sounds_gen.py` without changing anything else.
- **The patrons are pictures only.** A ball flies through a person (they duck); the engine and scores don't change (spec question 1).
- **Tour events only**, as asked: no crowd in quick rounds, the old daily round or the menu.
- **The Old Course** places fewer than its table says on some holes (hole 1: 205 of 340), because its shared fairways leave little rough to stand in.
- **Course place names** in bubbles: the bank kept two place names that come from people (Rae's Creek, Strath bunker), as its README says. Everything else named after a person was cut.
- The near/far switch, the keep-out round the ball and the camera's clear line are all as in the spec.

## How it was tested (no browser in this container)

- **`test/rig17/crowd17.js` (new): the real game with a real WebGL1 context** (headless-gl under Xvfb, not a browser). For all 20 tour courses: every shader compiles (0 errors), every patron stands on rough, 0.55 m or more apart, clear of every tree trunk; placement is the same every time; nobody in the camera's line at address; the near set fills; the crowd's frame work is about 0.1 ms; pictures at the tee, a close look at the gallery, the ropes, a cheer, and the bubbles; and the line picker for every key. A frame draws about 30 calls; Augusta about 290,000 triangles with its crowd.
- **`test/rig17/tour17.js` (new):** plays Augusta tour holes with the scripted thumb: applause, winces, groans and pointing fire, egg-salad bubbles show, 0 errors; Crowd Light 260, Off 0, Full 520; chatter Off shows nothing; a quick round has no crowd.
- **Round 16 rig** (`smoke.js`, `feel.js`): a hole played to the cup with 0 errors; swing numbers unchanged.
- **`bag14.js`, `catalog15.js`, `shop16_3.js`:** all pass (old saves load with the two new settings at their defaults).
- **Not run:** the Playwright browser tests (no browser here). Real-phone speed is untested.

## Files

- `game.js`: the patrons section (`PAT` bodies, `patronShader`, `placeCrowd`, `buildRopes`, `makeCrowd`, `pickNear`, `crowdClear`, `crowdReact`, the shot hooks, `updateCrowd`, `Bub` for the bubbles), the crowd sounds in `Snd`, `FEEL.sound.crowd`, the two Pause rows, `save.settings.crowd` / `chatter`, `save.crowdSeen`, `__tempo.crowd()`.
- `crowd_bank.js` (new, generated by `tools/crowd_bank.py` from the project's crowd bank): the 2,002 lines, inlined by `build.py`.
- `test/rig17/` (new), `test/rig16/boot.js` (takes a real GL context, loads `crowd_bank.js`), `test/stubdom14.js` (loads `crowd_bank.js`).
