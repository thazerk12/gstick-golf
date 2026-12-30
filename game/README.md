# game/: the game's code, one file per topic (round 28)

Until round 27 all of this was one file, `game.js`. Round 28 cut it into the parts below **without changing a single character**: `build.py` joins them back, in file-name order, into exactly the old `game.js` (and the same `index.html`). The split exists so rounds can work at the same time in different parts, and so a round reads only the part it needs.

## Rules

1. **Edit the parts, never `game.js`.** `game.js` is now made by `python3 build.py` (not committed; the tests and tools that load it read the built copy, so build first). If `game.js` was edited by hand after a build, `build.py` stops and says so rather than throwing the edit away.
2. **The parts are pieces of one script, not modules.** `01-core-save.js` opens it (`(function () {`), `27-boot-api.js` closes it (`})();`). Everything shares one scope: a name declared in one part is visible in all the others, and the order of the parts is the order the code runs in. A part can't be run or syntax-checked on its own; `node test/parts28.js` checks the joined whole.
3. **Don't move code between parts or reorder them** unless that is the round's job. Top-level `const` / `let` must still come before the code that runs with them at load time.
4. **A new part** gets a number between its neighbours (`04a-name.js` sorts after `04-...` and before `05-...`). Add it to the map below.
5. **Who edits what:** each part belongs to one workstream (below). A round edits only the parts its brief names. Two rounds may run at once when their part lists don't overlap. Calling or reading anything from another part is fine; changing another workstream's part means stopping and telling the lead.
6. **Shared parts** (marked *shared*) and `game.src.html` (markup and CSS) are still one round at a time; the lead names the owner in STATE.md.
7. **`FEEL`** (the tuning numbers for everything) sits at the top of `10-club.js`, lines 4-257. A round may change the entries for its own system there (git merges separate lines cleanly); the rest of `10-club.js` belongs to Gameplay & Feel.
8. **Build output** (`index.html`, `sw.js`): rebuild once at the end, after rebasing on main. If a rebase or merge conflicts only in `index.html` / `sw.js`, never merge them by hand: take either side and run `python3 build.py`.

## Map

| Part | Was game.js lines | What's in it | Workstream |
|---|---|---|---|
| `01-core-save.js` | 1-97 | Opens the script; the save (`SAVE_KEY`, `loadSave`, migrations), Developer mode's switch and test save, the career's `CAR` | *shared* |
| `02-themes.js` | 98-219 | Course themes: sky, ground and backdrop colours per course | Courses & Visuals |
| `03-renderer-materials.js` | 220-473 | three.js renderer, scene, lights, sizes (`VW`, `VH`, `DPR`), Graphics setting, shared materials | Courses & Visuals |
| `04-world-plants.js` | 474-983 | World build: shared noise, terrain materials, low-poly templates, trees / shrubs / rocks, frustum culling | Courses & Visuals |
| `05-course-paint.js` | 984-1585 | The course painted into its ground texture (fairways, greens, bunkers, water, edges) | Courses & Visuals |
| `06-scenery-structures.js` | 1586-2035 | Round 18 scenery: the ground past the survey, the geometry kit, buildings, bridges, walls, nets, stands, towns | Courses & Visuals |
| `07-scenery-trees-land.js` | 2036-2642 | Tree kits by species, the course's own meshes (paths, carts, ground paint), the land round the course, the geese | Courses & Visuals |
| `08-flyover-intro.js` | 2643-3034 | The hole intro and the course flyover camera moves | Courses & Visuals |
| `09-world-fx.js` | 3035-3385 | Clouds, the rough-lie patch, impact debris and divots | Courses & Visuals |
| `10-club.js` | 3386-4424 | `FEEL` (all tuning), the club models, the swing's club motion, flex, contact | Gameplay & Feel |
| `11-audio.js` | 4425-4678 | Sounds (`Snd`) | *shared* |
| `11a-soundkit.js` | (round 30, new) | The sounds the game makes itself: birds by species and region, the bird planner, the sea, gusts, cup rattles, geese, partners' claps, the menus' tap and mallets. Pure functions, no game state (the round 30 preview page runs the same code) | *shared* (with 11) |
| `12-state-rounds.js` | 4679-4940 | Game state `G`, the perf readout, putt reads, auto club and aim, tour helpers, loading courses and scenery, starting rounds and holes | *shared* |
| `13-shots.js` | 4941-5319 | Taking a shot, callouts (PURE etc.), the shot log | Gameplay & Feel |
| `14-preview-visuals.js` | 5320-5729 | Shot preview, the aim line and beam, other per-frame visuals, the ball, hole-out | Gameplay & Feel |
| `15-camera.js` | 5730-6095 | Address, flight and putting cameras, look mode | Gameplay & Feel |
| `16-crowd.js` | 6096-7262 | Crowds, patrons, their reactions and speech bubbles (between the CROWD + PATRON LINES markers) | Courses & Visuals |
| `17-cutscenes.js` | 7263-7686 | Career cutscenes: the pros' figures, poses, scenes, Skip | Career & Economy |
| `18-main-loop.js` | 7687-7829 | Frame pacing and the main update loop | *shared* |
| `19-swing-input.js` | 7830-8127 | Touch input: the gesture rule, aim drag, the swing | Gameplay & Feel |
| `20-fx-ticks.js` | 8128-8417 | The overlay canvas (the STRAIGHT / PURE fan, the distance label) and round 22's target ticks | Gameplay & Feel |
| `21-hud.js` | 8418-8597 | HUD cards, toasts, stats strip | Gameplay & Feel |
| `22-menus.js` | 8598-8646 | Screen switching and the clubhouse menu | Career & Economy |
| `23-career-tour.js` | 8647-9120 | Tour, Quick Play, leaderboards, the driving range, trophies, sponsors, green jacket, end of a tour round (and the small `cutscene()` wrapper that starts the scenes in 17) | Career & Economy |
| `23b-tour-home.js` | (round 34) | The Tour's home screen: next up with your group, the road of 16 stops, your standing (money list, rivals), trophy case, sponsor and gear; Back from the Trophy Room, bag and shop opened from it | Career & Economy |
| `24-shop-bag.js` | 9121-9845 | Pro shop, club and ball pictures, the bag, the locker, menu buttons for them | Career & Economy |
| `24b-golfer-look.js` | (round 37) | Your golfer: the outfit (save.look, applied to CUT_YOU for every cutscene and the tour badge) and the locker room screen, opened from the menu's shirt button and My Bag | Career & Economy |
| `25-card-settings.js` | 9846-9988 | Scorecard, finishing and beginning rounds, menu buttons, Settings | Career & Economy |
| `26-devmode-markit.js` | 9989-10329 | Developer mode, your name, Mark it | Career & Economy (Mark it with Courses & Visuals) |
| `26a-loading-quotes.js` | (round 36, new) | The loading screen's golfer quotes (Taylor's Keep/Cut picks; `on`, weight `w`) and its tagline | Courses & Visuals / UI |
| `26b-ui-kit.js` | (round 36, new) | The UI kit's screens: Settings sheet, Pause card, How to play, loading screen, live menu window (`menuLive()`), header signs that fit. Styles in `ui-kit.css` (UI-KIT.md) | Courses & Visuals / UI |
| `26c-feedback.js` | (Beta 1, new) | Settings > Help > Feedback: notes kept on the phone (`gstick-feedback-v1`, untouched by the Beta 1 wipe), stamped with date and place; Share sheet and Copy | Career & Economy / UI |
| `27-boot-api.js` | 10330-10415 | Start-up, `window.__tempo` (the test hooks); closes the script | *shared* |

The line numbers are the old `game.js` (main `d86f884`, tag-like branch `before-split`), for reading old reports.
