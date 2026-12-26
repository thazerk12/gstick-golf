# Round 16 rig: the game in Node, no browser

Runs the real `game.js` frame by frame on a simulated clock with a small hand-written DOM (`boot.js`), `@napi-rs/canvas` for the 2D canvases and three.js with a stub WebGL renderer (nothing is drawn in 3D, but the scene graph, cameras and club models are real). Made for round 16 because this container has no browser.

Needs the test kit's `test/kit/feel.js` (PR #17): the rig reuses its scripted thumb and its swing analysis by line range (pageLib lines 96-198, analyseSwing / analyseFollow 201-279), so if that file changes, check the ranges. Set `KIT=` to its path until PR #17 is merged, and `NAPI_CANVAS=` if `@napi-rs/canvas` isn't at `/opt/node-tools/node_modules/@napi-rs/canvas`.

- `node test/rig16/feel.js SITE out.json`: driver, 7-iron and sand wedge, full pull, 180 ms flick, at 60 and 30 fps: the test kit's swing and camera numbers, plus `headStopMs` (contact until the head stays under 4 pt a frame, with the camera frozen at contact, as the Golf Dreams clips were measured) and `last4SharePct` (share of the head's on-screen path in the last 4 frames at 60 before contact). `python3 test/rig16/summ.py < output` prints the main ones.
- `node test/rig16/drift.js SITE DX NOISE`: 30 driver swings with a thumb that drifts DX px over the flick (plus up to NOISE px either way): how many start off line.
- `node test/rig16/pace.js SITE`: the frame clock (`paceDt`) against jittered timestamps at 60, 30 and 120 Hz.
- `node test/rig16/glide.js SITE`: the camera's speed and turn per frame after contact (driver and sand wedge), to catch jumps.
- `node test/rig16/smoke.js SITE`: plays hole 1 of a quick round to the cup and counts errors.

Checked against the kit's Chrome run on the same build: head path 382 vs 383 px, biggest frame jump 86 vs 86 px, visible downswing 140 vs 140 ms, follow-through 962 ms, camera moving at 279 ms. The getBoundingClientRect stand-in gives HUD cards (class `card`) a bottom of 110 px; everything else fills the screen.
