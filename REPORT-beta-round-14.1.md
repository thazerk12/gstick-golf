# G$tick Golf: beta round 14.1 report (the clubhouse menu)

Built on Round 14 (the bag and the pro shop), so the menu reads "Round 14.1". Save format unchanged; old saves load.

## What changed

1. **A new main menu: the clubhouse window.** Taylor picked this look from two rounds of mockups (the project's `gstick-golf/menu/`, look E, the first version with the big window). You sit at the bar; the 18th green at dusk fills the window above the counter, with the trophy, a mug and a scorecard on the counter and the G$tick Golf sign hanging in the window. Flat colours with one dark outline and a light paper grain; no glows, shine or blur.
   - **Moves a little:** the flag waves, the two clouds drift, and over about 80 s the light goes towards dusk and back while the sun sinks a few pixels. CSS animation only; switched off under "reduce motion".
   - **The trophy is our own design:** a silver golfer at the finish of the swing on a fluted column and a walnut base with a G$ plaque. No Masters or Augusta National marks, wordmarks or trophy.
   - **Fonts:** Fraunces (the logo's face) for the sign only; Archivo, already in the game, for every button. No new downloads.
2. **Buttons:** big outlined slabs with a solid lip (they press down when tapped): Continue (gold, when a round is saved), The Tour, Quick Round, then Bag and Pro Shop side by side. With nothing to continue, The Tour becomes the gold button. How to play is the ? button and the settings (Sound, Units, Landing guide) are behind the gear, both at the top right; coins and Tour stars are the two pills at the top left. Every destination is the same screen as before.
3. **Daily Round is off the menu.** Its round kind is kept, so a daily round saved before the update still shows under Continue and plays and scores as before, and `save.daily` stays in the save. There is no longer a way to start a new one (or earn the first-daily-round 100 coins).
4. **Battery:** the menu is opaque, so the 3D course is no longer drawn behind it (it was a slow flyover). The flyover camera keeps moving, and the course draws again behind the Tour, Shop, Bag and How to play screens. Measured headless: 0 WebGL draw calls while the menu shows.
5. **Sizes:** portrait phones from 360 × 780 to 430 × 932 and 375 × 667 (the window shrinks, the buttons don't); landscape phones put the window on the left and the buttons on the right; on a wide screen the menu is a 560 px column on the wall.

## Tests
- `test/menu14_1.js` (Playwright, new): at 393 × 852, 375 × 667, 430 × 932, 360 × 780, 844 × 390 and 1280 × 800, every button is on screen, above the home bar and not overlapping another; no Daily Round; label Round 14.1; Tour is gold with nothing to continue; every button opens its screen and Back returns; settings open, Units toggles, × closes; Quick Round starts; Continue resumes a saved tour round and a saved daily round at hole 3; no WebGL draws while the menu shows, draws again behind the Tour. All pass. Screenshots go to the out dir.
- `test/bag14.js`, `test/jsdom14.js` (its version check now accepts "Round 14" or later) and `test/resume12.js`: pass.

## Not checked
- On a real iPhone: the feel of the button press, the animation's smoothness and the battery saving. Every check runs headless.
