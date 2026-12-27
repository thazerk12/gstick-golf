# G$tick Golf: beta round 17.1 report (a livelier gallery)

Built on round 17. Your note: the people look right, but standing still in rows reads like a horror movie. This round makes them act like patrons at a golf event. The crowd sizes by event, the Pause settings and the automatic thinning are as they were. The menu reads "Round 17.1".

## What changed

1. **Small groups.** People come in groups of 1 to 4. Between shots a group turns in to face each other. When you address the ball near them, swing, or the ball is in the air, they turn back to watch.
2. **Only the people near you go quiet.** At address, people within about 40 m of your ball stop, face you and hold still. Groups further away keep talking until you swing, and then everyone goes quiet.
3. **Things to do while they wait.** Each person has a habit: talking with their hands, a cup they drink from now and then, a phone they look down at (and hold up to film your shot), hands on hips, arms folded, or just shifting their weight and looking around. Everyone sways a little and turns their head, so nobody is frozen.
4. **Folding chairs behind the greens.** At the bigger events, a few short rows of people sit in folding chairs behind the green. Augusta has the most (43 seats on hole 1).
5. **People walking.** About 8% of the gallery (up to 40) walk a gallery path behind the rope line on one side of the hole, the colour of a cart path. They stop to watch when you're near or the ball is flying, and turn back at the ends.
6. **A looser rope line.** About half the people at the ropes stand right at the rope, alone or in pairs. The rest stand back in groups, up to about 6 m behind it. Round the greens some stand further back too.

## Please look on your phone

1. Play a tour hole at Augusta and one at TPC Sawgrass. Does the gallery look like people at a golf event now?
2. Watch a group while you line up, then swing. Do they turn and watch at the right times?
3. Speed: play Augusta with Pause → Perf on. The crowd's own work on each frame went from about 0.1 to 0.35 ms in the test rig (the walkers and the extra poses). How it runs on the phone itself still needs checking.

## Notes

- The gallery path is painted only where a crowd stands. Round 18 (scenery) can replace it with real cart paths and add the parked carts from your notes.
- Pictures are in the project files, `gstick-golf/round-17.1/`.

## How it was tested (no browser here)

- `test/rig17/crowd17.js` (real WebGL1 through headless-gl): shaders compile, every person on legal ground, the same each time, nobody in the camera's line at address, on the courses tested.
- `test/rig17/look171.js` (new): the pictures (address, ropes, the green's gallery, chairs, a walker, a group, an approach, a putt).
- `test/rig17/tour17.js`, round 16 `smoke.js`, `bag14.js`, `shop16_3.js`: all pass, 0 errors.
