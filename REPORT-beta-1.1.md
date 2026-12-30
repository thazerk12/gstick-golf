# Beta 1.1: putting

From Taylor's first Beta 1 playtest (Dec 29, 22:10-22:14 CT). Putting only (his call); Little Course 1's slope moved to Beta 1.2; full-swing power unchanged until he reports.

## What was wrong
- **Zoomed-out putting view.** The Beta 1 gate's flag fix (FAILS item 9) backed the putting camera off along its line, up to 2.4x, until the flag cleared the HUD cards. On most putts it sat far back, and Close was pushed back again.
- **Camera resets each putt.** Full swings and putts shared one camera preset, so picking a view on the green was undone by the next tee shot's pick.
- **Pale greens, hard-to-read break.** The gate's "greens up close" fix lifted the uphill side toward a pale sunlit green (washing out the slope shading), made the slope dots faint pale-green, and faded grid lines early (worse with the camera far back).
- **Long putts hard to reach.** The putting pull stopped at 1.12x swingLen (30 m flat), and the putter's backstroke stopped there too.

## What changed
1. `game/15-camera.js`: puttFlag.kMax 2.4 -> 1 (the back-off is off; earlier framing back). Putts keep their own preset, `save.settings.camPutt` (Standard to start, High and Close optional); the full-swing preset is separate. Both are settings, so they survive the Beta 1 wipe rule.
2. `game/19-swing-input.js`: the camera button sets the putting preset when the putter is out; putting pull cap is `FEEL.putt.cap`.
3. `game/04-world-plants.js`: uphill tint back to colour x (1 + tint), scaled down as a whole where a channel passes 0.95 (no neon, no wash); slope dots near-white with a soft edge; grid lines fade only where they truly pack together (1.0-2.2 line widths, was 1.8-4.0).
4. `game/10-club.js`, `game/12-state-rounds.js`: `FEEL.putt.cap` 1.4 (was 1.12): a longer stroke reaches 47 m (154 ft) flat and the putter goes further back; every pull up to 1.12 rolls exactly as before.

## Checks
- `test/beta11-putt.js` (new, Node, runs the game's own functions): camera persistence both ways, Standard start, saved; short and medium rolls unchanged; long reach; full swings unchanged; no flag back-off. All pass.
- Kit physics (quick, no browser), kit course (quick), qa flight: no high findings, no errors (engine untouched).
- No browser in this container, so the browser testers (camgate1, play.js) were not run. camgate1's putt part will now report the flag behind the HUD on some short putts: expected, logged for Beta 1.2.

## For Taylor to feel
- Can you read the break from the Standard putting view? Is High still useful?
- Do long putts get there with a longer stroke, and do short ones feel the same?
