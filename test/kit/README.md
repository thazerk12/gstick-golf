# Robot test kit

Six testers that play the game headless and report what they find, so the optimization round can check every course, shot and screen without a person testing it all by hand. Each writes `report.json` (machine-readable), `report.md` and pictures in `img/` under `test/kit/out/<tester>/` (git-ignored).

| Tester | Runs in | Time (round 11, this sandbox) | What it checks |
|---|---|---|---|
| `course.js` | Node | 40 s | Every hole as the tour builds it: the game's own tee club and aim, plus a ±4° fan of shots, for trees in the way (Pebble 3); where the default tee shot ends; box-shaped turf outlines (Torrey South); par and length against the scorecards in `ref/scorecards.json` (wrong hole order); tee and pin lies, pin slope; a crude bot plays each hole 10 times |
| `physics.js` | Node + one page | 30 s quick, ~2 min full | The pull to power curve (112%); every club's carry at 30-100% against its target, spread, club gaps; thousands of putts on every real green (holed, lip-outs, rolled off); approaches that land on each green and stay; balls that never settle, sink through the ground, gain speed or hit the 40 s time-out; a cup capture grid |
| `saves.js` | Browser | 3-4 min | Real saves from every published round (`ref/saves/`, a career and a round left half played) load in this build: no field changes, no page errors, tour and stars show, Continue resumes the same course and hole |
| `feel.js` | Browser, simulated clock | 35 s quick, ~3 min full | Swing (thumb lag, top, downswing, contact, follow-through, per-frame jumps, club on screen), ball flight, camera timing, sound timing, putt roll and frame pacing at 60 and 30 fps, against Golf Dreams numbers in `ref/golf-dreams.json` |
| `speed.js` | Browser | ~25-55 min full | Frame time of every hole's tee, landing and green views as a ratio to Augusta's, measured in the same run; draw calls, triangles, build time, hitches, GPU object growth |
| `visual.js` | Browser | ~25 min full | Ball marks that look like cups, cluttered distance readouts, flat divots, power over 100% on screen, bare land to the horizon, straight-edged rectangles and thin lines in the drawn ground, colour against reference photos (`ref/visual/photos/<course>/`, none yet) |
| `look.js` | Browser + Python | ~16 min Augusta full, ~6 min a course `--quick` | Round 20, the bots' eyes: every hole's opening (hole 1's course flyover + the hole intro) frame by frame on the simulated clock (turn rate, whips, tilt, roll, lurches, ground rush, reversals, flying backwards, jumps, sky-only, brown untextured ground, pink blobs; a contact sheet); tee, landing, approach, green and overhead stills checked for brown flat ground, hot pink / pure colours (ray-picked, flags and patrons excused), flat blobs, skyline spikes, sky below the horizon, z-fighting (near plane moved), floating / buried trees, the camera in a crown; top-down renders compared with the real place by `look_truth.py` (Sentinel-2, Meta canopy height, Overture buildings and OSM outlines, fetched once by `look_ref.py` into a cache outside git): missing / extra trees, bare brown where it's green, missing buildings, surface shapes and colours. One page per course in `courses/<key>.md` (worst 10) and `flyover-metrics.md` |

Round 19 (feel.js): Golf Dreams' flight, roll, putt pace and shot-to-shot flow are in `ref/golf-dreams-flow.md` and the reference file; reference entries with `decision` are Taylor's own choices (the 16.2 shot camera) and always report as info with the Golf Dreams number beside; `camera.<club>.turn_step_dps` catches one-frame jumps in the camera's turn (hitches); each frame rate runs on a fresh page. At 30 fps a few swing numbers can still move by one frame between browser runs; `test/rig16/feel.js` is exact.

Round 20 (aim): `aim.js` (Node, ~2 min, `--bag kids|house`, `--r19` for round 19's rule) puts the ball on the tee and ~2,900 resting spots a course (down the line of play and either side, rings round the pin, greenside bunkers) and records the game's opening club and aim (`E.autoAim`) against the pin's bearing, with the reason (putt, pin, flag-layup, layup, layup-tree); `aimshots.js --spots FILE.json --tag before|after` (browser) takes the address picture at chosen spots with the aim line on and reports where the flag sits on screen.

Also: `feel-extract.py` turns a screen recording into reference numbers (true frame rate, swing and ball events, annotation by frame number), and `RECORDINGS.md` lists the clips we want from the phone.

## Setup

Playwright 1.49 and Chrome for Testing's headless shell 131 (see HANDOFF.md, Testing). Paths come from `PW` and `CHROME` in the environment, or the sandbox paths the older tests use. Python 3 with numpy and Pillow, and ffmpeg, for `feel-extract.py`.

## Running

Every tester takes `--site DIR` (a built site, default the repo root), `--out DIR`, `--courses key1,key2`, `--quick`; speed and visual take `--shard i/n`.

- One tester: `node test/kit/course.js --courses pebble-beach,torrey-south`
- Everything, three at a time, one ranked summary: `node test/kit/run.js` (then read `test/kit/out/run/SUMMARY.md`). `--quick` for a fast pass, `--shards 3` to split speed and visual by course, `--only course,physics`.
- Two builds: run each with its own `--site` and `--out` and compare the summaries.
- After each round, add that round's saves: `node test/kit/saves.js --make-fixtures` (commit the new files in `ref/saves/`).

## In the optimization round (many subagents)

The engine testers are cheap; the browser ones share the CPU (4 cores here, about 3 renderers at once before frame times stop meaning much; speed.js corrects for load with a probe frame, but read single-view differences under 15% as noise).

1. **Course, physics, saves:** one subagent each, full runs, at once.
2. **Speed:** 3 subagents, `--shard 0/3`, `1/3`, `2/3`, then `node test/kit/speed.js --merge DIR0,DIR1,DIR2`.
3. **Visual:** 2 subagents, `--shard 0/2`, `1/2`.
4. **Feel:** one subagent; when new recordings arrive, first `feel-extract.py` on each, fill `ref/golf-dreams.json`, then `feel.js`.
5. One subagent merges every `report.json` (or runs `run.js` with `--only` on what's left) and ranks the fixes. Each fix gets re-checked by the tester that found it, with `--courses` narrowed to where it was found.

The kit tests what it can headless. It can't judge feel on a real phone, real frame rate, touch timing or sound latency; the iPhone list in each round's report is still the way in.

## Reading findings

`high`: broken or unplayable. `med`: looks or plays wrong. `low`: polish, or a check that may be a false alarm. `info`: a measurement. Thresholds are named constants at the top of each tester, with the reason. Known false alarms: real tee boxes are rectangles (course `boxy-turf` tee outlines and visual straight edges), Red Mesa's desert reads as bare land, the visual divot rule fires until the divot model changes, the bot is crude (it ignores slopes, wind and trouble).

Round 20 (look.js): `python3 test/kit/look_ref.py CACHE` once (Overture, Sentinel-2 and Meta canopy buckets on AWS; ~5 min for all 16 courses, ~60 MB), then `node test/kit/look.js --courses augusta --ref CACHE` (default cache `/mnt/project-files/gstick-golf/round-20/eyes/refcache`, or `LOOK_REF`). `--holes 1,5`, `--every N` (opening frames drawn, default every 4th), `--no-truth`, `--no-views`. Known false alarms: Augusta's water reads off-colour against 10 m satellite pixels (dark ponds); far tree lines anchored on the far-ground model report as floating (info); missing buildings far from the hole are mostly town.
