# G$tick Golf: beta round 28 report

**What it is:** the game.js split Taylor approved (Dec 28, "Start it with the split"). Architecture only: no feature changes, no fixes. Menu label "Round 28".

## What changed for Taylor
Nothing he can see or feel. The game is the same code in the same order; the only change in the built site is the menu's version label (Round 27 -> Round 28). His career, settings, test save and Mark it notes live on his phone and are stored exactly as before.

## What changed in the repo
- `game.js` (10,415 lines) is now 27 parts in `game/`, cut at its own section headers with no character changed: save, themes, renderer, world, course paint, scenery (2), flyover and intro, world effects, club, audio, state and rounds, shots, preview and visuals, camera, crowd, cutscenes, main loop, swing input, overlay and ticks, HUD, menus, career and tour, shop and bag, scorecard and settings, Developer mode and Mark it, boot. `game/README.md` maps each part (old line range, contents, owning workstream) and sets the rules.
- `build.py` joins the parts in file-name order into `game.js`, then builds the site as before. `game.js` is built, not committed (git-ignored), so the Node rigs that load it keep working after a build. build.py stops if `game.js` was edited by hand since its last build, and refuses stray files in `game/`.
- The Node rigs (`test/rig16/boot.js`, `test/stubdom14.js`, `test/node13_1.js`) stop if `game.js` is older than the parts (`test/gamejs28.js`). `test/parts28.js` checks the joined parts parse and `game.js` is current.
- HANDOFF.md: file map and a Round 28 section (parallel rounds, build output conflicts, guards, undo).

## Snapshot and undo
Branch `before-split` = main `d86f884`, the game exactly as it was before this round. (The git proxy refused a tag, and creating one through the API was blocked, so the snapshot is a branch.) To undo: revert the round 28 merge commit on main (one new commit, no force-push), and Pages serves round 27 again.

## Proof it's the same game
All runs compare the pre-split tree (d86f884) with this branch, built the same way.
- **Built output:** with the label unchanged, `index.html`, `sw.js`, `game.js` and `tempo-golf.html` are byte-for-byte identical (build hash 5ffa8b4471 both). With the label bumped, `index.html` differs only in "Round 28".
- **Taylor's logged swings:** all 144 shots in his three shot logs replayed through the real gesture code (`test/r19/replay.js`): results identical, byte for byte.
- **Old saves:** all 84 published saves (rounds 4 to 18.1), a fresh start and a Developer-mode boot, in the no-browser stub: what the game stores after booting is identical in both; no crashes; in Developer mode the real save stays untouched and the test save is made. (One stub-only error in the Developer-mode case: the stub has no `<select>` options; same before and after.)
- **Tests:** bag14, career20, career27, catalog15, cutscene20, cutscene27, lineskip21, range20, shop16_3, shop_plain, shopasks21, starter14 and the rig16 hole-to-cup smoke test pass in both. Output differs only where a test seeds from the clock (career seeds, random lines).
- **Career run:** the money-pace bots (`tools/pacebot.js`, 3 careers a skill) give identical results.
- **Course bots:** `test/kit/bots.js --quick` on all 16 real courses and the 4 generated ones, 28,614 shots: every score, shot count and finding identical (only the run time differs).
- **Independent review** (subagent): byte identity confirmed separately, cut points all fall between top-level statements, map spot-checked; it found four small things (hand-edit guard could miss an edit, stray files would be joined, `game.js` ignore rule too broad, rigs could test a stale `game.js`), all fixed in this round.
- Not run: browser tests. This container has no browser and Playwright couldn't download one. Since the built page is the same bytes as round 27's, the browser results can't differ.

## For the next rounds
- A round's brief names the `game/` parts it owns; two rounds can run at once when their parts don't overlap. Shared parts (save, audio, state and rounds, main loop, boot) and `game.src.html` stay one round at a time.
- Conflicts in `index.html` / `sw.js` only: take either side and rerun `python3 build.py`.
- Notes for round 29 (no bugs found; two test gaps) are in the project folder: `round-28/notes-for-round-29.md`.
