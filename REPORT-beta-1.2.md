# Beta 1.2: swing power, chips, putting, greens, birds, fresh start

From Taylor's Beta 1 playtest and shot log (Dec 29, 22:25-22:55 CT). Lean round: Node testers only, no reviewer team.

## What was wrong
- **Power "0-46-100".** Pull to power was pull^1.25 (woods, irons) and pull^1.55 (PW and wedges). His partial wedge pulls (0.5-0.65) all came out 35-50%; 60-80% needed a 72-87% pull. Carry itself follows power evenly (checked in the engine on every lie).
- **Chips too long.** His chip pulls were 41-52% of the swing; a 44% SW pull carried ~23 m flat.
- **Putting stroke too quick.** Since Beta 1.1 a long pull keeps adding roll to 47 m.
- **Lip-outs on centre putts; fast greens.** Real courses all played stimp 11.
- **Approaches ran off greens.**
- **Birds intrusive:** ~20 calls a minute at Little Course at gain 0.11, plus the old recording as a bed.

## What changed
1. `game/10-club.js`, `game/19-swing-input.js`: woods and irons linear (power = pull); PW and wedges follow `FEEL.power.wedge`, a monotone cubic through [0.2, 0.05], [0.3, 0.1], [0.45, 0.22], [0.6, 0.45], [0.8, 0.76]. Full pull still 100%; club distances unchanged.
2. Putter `clubK` 1.5 -> 1.65 (10% more stroke for the same roll; putt power = pull as before).
3. `engine.js`: CUP centre 0.75 -> 0.85 of the radius, centreV 1.85 -> 2.2 m/s. `REAL_STIMP` per course: 7.5 Little Course ... 10.8 Augusta (was 11 everywhere); generated courses 7.5 + 3.2 tf (7.2-10.9).
4. `engine.js` green surface: e 0.38 -> 0.30, turf 0.45 -> 0.52, grip 1.45 -> 1.75 (7I roll ~5 -> ~3 m, PW ~2.4 -> ~1.1 m on a flat green).
5. Birds: gain 0.11 -> 0.06, bed 0.1 -> 0.06, `amb.spread` (songs 1.8x further apart, a new bird every 5-14 s, one fewer singer): Little Course 20 -> 7 calls a minute.
6. `game/01-core-save.js`: one-time Beta 1.2 wipe (`gstick-beta12-wiped`): saves, settings, test save, Developer mode, backup and Beta 1's kept copy. Feedback notes, Mark it notes and shot logs stay.
7. Settings > Play: Break dots, Charcoal (default) or White.

## Checks
- `test/beta12-feel.js` (new): monotonic, even pull -> carry for 5I-LW; half pull = half carry on irons; wedge 60/70/80% pulls give 45/61/76%; shorter small chips; putter; birds per minute. Pass.
- `test/beta11-putt.js`, `test/cupcentre.js`, `test/drop-gate1.js`: pass. `qa/run.js --round`: see run log.
- Not run here (no browser): screens, play, sound30.

## Not done (ROADMAP)
- Darker greens and fairways (needs before/after renders).
- Restart tour keeping trophies.

## Follow-up: darker grass
`game/06-scenery-structures.js` `grassTone`: on every course (theme and scenery palettes), greens, second cut and collar x(0.86, 0.87, 0.91) per channel (13% darker, a touch cooler, no more vivid), fairways, first cut and tees x0.94. Checked as colour swatches before/after (project folder `beta12-grass-before-after.png`); no in-game render here (no browser).
