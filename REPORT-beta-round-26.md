# Round 26: clean horizons, tidy patron bubbles, building shadows, a Graphics setting

Menu label "Round 26". Courses & Visuals. Taylor (Dec 28): "Do you see the glitching far off in background ... That's happening a lot on every course" (screenshot: Torrey, a jagged dark band with a white strip under it where the land meets the sky); "The text bubbles from the people, I don't really like where they pop up ... sometimes it like pops up over their head, like overlapping the person ... a little bit cleaner, just a little bit more polished"; "Speed and shadows can go" (build both); "Don't do steepest greens" (not touched).

## The jagged horizon (F-040)

- **Cause.** The land past each course (`farLandBuild`, rings out to 20 km; past 4 km drawn nearer and lifted toward the eye so the ridges keep their angle) had its triangles wound facing down. It is drawn double-sided, so wherever the squeezed strip past 4 km folded toward the camera, the player saw the triangles' undersides lit as if the sun were below: a dark olive band along the horizon whose lower edge is the triangle edges (the stair steps). Over the sea the same strip made the grey band at the Torrey horizon. Found by drawing the far land alone with each side switched off (only the front faces were dark).
- **Fix.** The far land's normals now come from the land's true shape (not the squeezed one), always face up and lean 55% toward straight up; its material lights both sides as the front. Its haze stops at 68% of the sky colour (was 85%), so the far hills read as hazy land, not a white strip.
- **Checked:** all 16 courses, holes 1 and 10, from the flight camera, two side views and 120 m above the tee (128 pictures each build, `test/rig26/horizon.js`): the dark jagged band is gone everywhere it showed (Torrey North and South, Santaluz, Sage Valley, Pebble, Old Course and others); nothing else in the picture changes. Pictures: project folder `round-26/horizon/`.

## Patron bubbles (F-039)

- Bubbles sit **beside the speaker's head**, comic style, on the side facing the middle of the screen (then the other side, then above with a gap). They never cover the speaker (body, head or raised arms), other bubbles, the HUD band, the ball or the distance label; a narrower box (up to 4 lines) lets "beside" work in the crowd cam.
- Once a side is chosen it stays while it fits; the box rides with the head, so no jumping (largest move frame to frame 2.2 px, was 38-59 px). The tail is curved, from the box's edge nearest the mouth to just off the face; box and tail share one shadow. The bubble pops out of the tail over 0.2 s.
- The Skip pill sits under the box's outer end, away from the speaker. The gallery voice at a hole-out eases clear of the banner.
- Numbers (`test/rig26/bubbles.js`, Augusta, Pebble, Little Course, Torrey South, both chatter modes, 27 bubbles): over the speaker 1 -> 0, on raised arms 14 -> 0, out of the safe band 3 -> 0. Pacing, Skip and every-other-hole plan unchanged (chatter20, chatpics20).
- Code: `Bub` (`figAt`, `fits`, `lays`, `headsNear`, `tailOf`, `tailPts`, `draw`, `pillSync`).

## The hole-intro "400 m jump" (open lead)

- Not a bug: it is the planned cut back to the tee inside the haze dip; the haze covers 98% of the screen (60 fps) at that frame. The photo check flagged it because it reads only the 3D canvas, not the haze layer. 46 runs, 5 courses, 60 and 30 fps (`test/rig26/introjump26.js`).
- Found on the way and fixed: with the course flyover off, the career first-tee cutscene handed back one frame early and showed the green for a frame (Little Course 150 m, Pebble 352 m jump). `introCut`'s end now puts the camera on the intro's first spot (`introStep(0)`).
- Evidence: project folder `round-26/intro/`.

## Shadows (F-042)

- Trees and patrons already had painted shadows. Now **buildings, clubhouses, bridges, walls, hedges, stands, towers, shelters, house rows, towns and parked carts** cast them too: every triangle that stands above the ground under it is thrown away from the hole's sun and painted into the hole's ground picture (and the course picture seen from afar) as one shape, so overlaps don't darken.
- No cost per frame (painted once per hole). The close-up repaint round the ball takes a few ms more where a town is near (Old Course hole 1 the worst).
- Code: `shadowTris`, `paintShadowTris`, `SCN.shTris` / `SCN.shHole`, `SHADOWS.on`.

## Graphics setting (F-042, "speed")

- Settings (menu gear) and Pause: **Graphics: Balanced / Smooth / Sharp**. Balanced is rounds 24-25 exactly (2 pixels a point in play, 2.5 in the flyover, intros and cutscenes on a 3x iPhone). Smooth: 1.5 everywhere (about half the pixels, smoother on an older phone). Sharp: 2.5 in play, 3 in the non-play views (crisper, more battery and heat). On a 2x iPhone Sharp looks the same as Balanced.
- Old saves start on Balanced. Code: `GFX`, `gfxOf`, `resize`, `sharpStep`, `toggleSetting('gfx')`, `#pGfx` / `#tGfx`.

## Checks

- `test/rig26/horizon.js` (new): every course, play cameras, before/after pictures (see above).
- `test/rig26/bubbles.js` (new): 27 bubbles, both chatter modes, 4 courses: 0 over the speaker, 0 out of the safe band, 0 overlaps, no jumps. `test/rig20/chatter20.js` (Augusta hurried, Pebble calm) and `chatpics20.js`: pacing and Skip as before.
- `test/rig26/introjump26.js`, `careerintro26.js` (new): one jump per opening, always inside the haze; career flash gone.
- Graphics: Balanced 2 -> Smooth 1.5 -> Sharp 2.5 -> Balanced 2 pixels a point on a 3x page, both labels follow, no errors.
- Kit: saves.js (every published save loads, 0 errors; findings the same old coin/upgrade migrations as main), layout.js (3 sizes, 36 medium, same as round 24: menu art and bag bars), bots.js --quick (same findings as main: engine untouched), physics.js --quick (0 high), feel.js --quick (identical findings to main's build). devmode23.js, markit24.js, cutscene20.js: all pass.
- Independent review subagent: one blocking (a row of houses on a hill measured from its lowest point, so uphill houses threw 45-190 m shadows), two should-fix (the close-up repaint walked every triangle on big courses; no same-course check on the shadow cache) and four small points (Skip pill toward the speaker on a narrow side bubble, estate shadow length, a comment, 2x phones): all fixed. Heights now max 15-26 m; close-up repaint culled by each triangle's own reach.

## For Taylor to check on the phone

- The far horizon on a few courses (Torrey, Santaluz, Pebble): a soft hazy edge, no dark jagged band.
- Patron lines (Pause > Patron chatter, Crowd cam and Bubbles): beside the person, not on top of them.
- Building and cart shadows on the ground (Franklin Bridge, Augusta's clubhouse, Torrey's lodge).
- Pause > Graphics: try Smooth if the phone gets warm or choppy, Sharp for the crispest picture.

## Left

- The far hills on the haziest courses (Santaluz, Legends) are still pale mint at the horizon; that's the haze, tunable with `FAR_HAZE`.
- Bubbles beside the head can cover other patrons in a dense gallery (scored down, not forbidden).
- Shadows: the golfer and the flag cast none; patrons that walk keep none (as before).
- Steepest greens: not touched (Taylor's call).
