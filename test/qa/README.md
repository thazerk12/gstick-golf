# The AI playtest team (round 32)

Testers that play G$tick Golf headless on a phone-size screen, measure what a robot can measure, capture what a player sees, and hand the pictures to AI reviewers who judge them against Taylor's standard: **`/mnt/project-files/gstick-golf/qa/TASTE.md`** (seven pillars, three reviewers, course integrity; signed off Dec 29). Reports land in `/mnt/project-files/gstick-golf/qa/reports/<run>/REPORT.md`.

Built on the robot kit (`test/kit/`, rounds 11-26): same browser, server, build info and finding format.

## When it runs (Taylor, Dec 29)
- **Every release** (the combined update before it goes live): the full pass, `--release`, and the review step. Required: the lead doesn't ship a release with an open blocker or a course-integrity failure.
- **Every round** before merge: the cheap measured checks, `--round` (ball flight, the simulated tour, every hole against the last release, the kit's course and physics checks). Any blocker or integrity failure stops the merge.

## One command
```
node test/qa/run.js --round   [--site DIR] [--label NAME]          # ~10-15 min
node test/qa/run.js --release [--site DIR] [--label NAME]          # ~1.5-2.5 h on 4 cores
#   then the review step (below), then:
node test/qa/run.js --report test/qa/out/<run> [--digest DIGEST.md] [--usage "..."]
```
`--quick` makes a short smoke test of the kit itself. `--accept-baseline` makes this build the course-integrity baseline (the lead does this when a release goes live). Output: `test/qa/out/<date>-<label>/` (git-ignored); the report and its pictures are copied to the project folder.

## The testers
| Tester | Runs in | What it does |
|---|---|---|
| `play.js` | browser | Plays holes on every course (1, every 4th, the last; `--all-holes`): hole intro frames, tee, ball in the air, landing, next shot, putt, the cup close-up, the roll and the hole-out. Measures stuck balls, ball off the ground, camera jumps, frame time per view, waits between shots and after holing out, grid lines over the cup (same frame with the grid on and off), text checks |
| `tour.js` | browser | A career through the tour (`--stops`): every cutscene sampled every frame (every moving part of every figure and the camera: snaps between poses, frozen stretches, figures moving in step, teleports, camera jerks) with a picture every 0.5 s; first tees, scorecards, results, the green jacket; money, prize money and unlocks |
| `screens.js` | browser | Every menu at 375x667, 393x852, 430x932 with a mid-career save: settings, how to play, tour and a stop, Quick Play, trophies, the shop's every tab, a club, a ball, My Bag and a slot, the driving range and a range shot, pause, scorecard. Text checks, words and buttons per screen |
| `holes.js` | Node + browser | Course integrity: every hole's numbers (par, yards, tee-to-green rise, green position, bunkers, ponds, trees by the line) and pictures (tee view, hole map) against the last release; before/after pairs; Taylor's measurable Mark it notes (`qa/marks-expect.json`) |
| `flight.js` | Node | Every club's full shot against TrackMan tour averages, as shapes: land angle, apex as a share of carry, hang time, roll, gapping, spin order, half wedges |
| `simtour.js` | Node | 1,000 careers per skill (casual, average, good, great) through the whole tour: winning scores and cut lines against the real events, playoffs, walls and free passes, money and gear pace, jackets |
| `courselook.js` | Node | Dec 30: what a golfer sees on every hole: fairway bumps over 1 ft, trees / bunkers / water / roads / paths / carts / buildings in play, holes on top of each other. Blocking for the courses in `course-rules.json` "clean" |
| `looks.js` | Node | Dec 30: each course's scenery and the drawing code against the approved looks (`looks-approved.json`); anything back on a replaced version blocks. `--accept "<release>"` when a release goes live |
| `hum.js` | browser | Dec 30: the loops under a hole as the game plays them; a steady hum or fan-like band of noise blocks, and a gallery too loud for a bed |
| kit `course`, `physics`, `saves`, `bots` | Node / browser | The round 19 checks: hole build, carries and putts, old saves, thousands of bot shots |

## The review step
`packets.js` (run by `run.js`) turns the captures into contact sheets in `<run>/packets/<name>/` with a `PACKET.md` each: courses (4 courses a packet), people (every cutscene), screens (by phone size and the career screens), integrity (changed holes before/after, every hole's tee view and map).

The session running the pass starts **one reviewer subagent per packet** (they run side by side), each with this brief:
> Read /home/claude/gstick-golf/test/qa/REVIEWER.md and follow it for the packet in <run>/packets/<name>/. Don't call mcp__hearthbot__ tools.

Each writes `review.json` (findings with pillar, severity, which reviewer's eyes, evidence, what good looks like, we-fix or needs-Taylor, a 0-10 App Store readiness score and the one-star review). Then `--report` merges everything, the lead reads it, writes the five-line digest, and runs `--report` again with `--digest`.

## The report
Digest on top; course integrity first; then **Needs Taylor** (creative, taste, trade-offs, anything touching his vision or a course's realism); then **We fix it**, by pillar, ranked; the reviewers' scores and one-star reviews; measurements; what the testers can't judge. `findings.json` beside it is for the lead to route fixes to rounds; each fix is re-checked by the tester that found it.

## Adding to it
- A new check on a tester: a `rep.add(pillar, sev, id, what, { where, img })`. Pillars and severities are in `qalib.js`.
- A new tester: a script that writes `report.json` through `QAReport` (and `rep.cap()` for pictures to review), then a line in `run.js`. Ideas Taylor has heard and parked: nightly runs with a morning digest, research of real golf game reviews, a design critic.
- A new Mark it note that a robot can measure: a line in `qa/marks-expect.json`.
- Reference photos of a real course: `test/kit/ref/visual/photos/<course>/` (the reviewers are told to use them).

## Limits
Headless Chrome with a software renderer: frame times are ratios, not phone fps; no touch latency, no sound playback, no motion blur. What only Taylor can judge stays with him (TASTE.md, last section).
