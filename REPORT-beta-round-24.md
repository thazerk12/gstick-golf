# Round 24: Mark it, and this morning's quick fixes

Menu label "Round 24". Courses & Visuals, with small UI and career fixes. Taylor (Dec 28): wants "the course commentary fixer mode as soon as possible" (Mark it, his pick of the Dec 28 options), first and last name with the caddie wearing the last name, and the things he saw this morning: flickering distant windows, blurry cuts, text that overlaps or runs off, dud patron lines.

## Mark it (Developer mode)

1. **MARK button:** in any round while Developer mode is on, a red MARK button sits on the left edge (address, flight, flyover, hole intros, cutscenes). Tapping it stops the game where it is and holds the view still.
2. **Tap the spot:** "Tap the spot" shows; a tap rings the spot and opens a note box (the keyboard comes up; the iPhone mic dictates). Save note / Move the spot / Cancel. The box moves to the bottom if the spot is near the top.
3. **What a note keeps:** course, hole, par, length, what was on screen (flyover, intro, aim, flight...), shot number, the spot (hole metres, the course data's map metres, yards to the pin, from the tee, left/right of the tee-to-pin line, the ground there, a tree within 8 m), where the tap was on screen, the camera (position, direction, field of view, preset), the ball and pin, the build, and a JPEG of the screen with the spot ringed.
4. **Where they live:** outside both saves. Words in localStorage `gstick-marks-v1` (200 notes at most), pictures in IndexedDB `gstick-marks`. Turning Developer mode off, resetting the test save, or the real save never touches them, and marking never writes the real save.
5. **The list:** Settings > Mark it notes (in the Developer mode box) or Pause > Mark it notes. Each note shows its picture, course and hole, the note and the spot; Delete; Delete all notes.
   - **Send notes:** the phone's share sheet with a text file of the notes plus every picture (so he can send them to Claude in one go); if the phone can't share files, the text alone; if it can't share at all, it copies.
   - **Copy as text:** the notes as plain text, ending in a `MARKS-JSON` line with every field for the studio's tools.
6. Code: game.js after the Developer mode tools ("round 24: Mark it"); markup and CSS in game.src.html (`#btnMark`, `#markLayer`, `#scrMarks`). Test hook: `window.__tempo.mark`.

## Quick fixes

- **Names:** the tour asks for first name and last name (two boxes). The leaderboard and captions show the full name; the caddie's bib at Augusta shows the last name only. Settings > Your name edits it (any save). Old saves: a one-word name stays as it was (the bib shows it); a two-word name splits into first and last. Save fields: `career.first`, `career.last`, `career.name` (full, as before).
- **Flickering distant windows:** windows and their trims sat 6-8 cm off the wall in the same mesh, so far away the depth buffer couldn't separate them. They're now their own meshes with a depth offset that grows with distance (trims a step in front of the wall, panes a step in front of the trims). Applies to every building with windows on every course.
- **Blurry flyover and cuts:** the land round the course (the "estate" picture seen from the flyover's height) is 4096 px instead of 2048 (about 0.55 m a pixel instead of 1.1) where the phone allows 4096 textures, with full texture filtering. On a 3x iPhone the flyover, hole intros and cutscenes draw at 2.5 pixels a point instead of 2; if those frames run slow it drops back to 2 for the session.
- **Text running off or overlapping** (bots at 360x780, 393x852, 430x932):
  - Results: "Next: Tennessee Junior PGA Championship" ran off the right edge. Now "Next event" with the event name on a second line, across the whole row. Button rows anywhere may wrap instead of running off.
  - Course flyover: the HUD (cards, hole card, bottom buttons) showed under the flyover; the place caption sat on the club picker and Skip sat on the hole card. The HUD is hidden during the flyover now (Skip and hold-to-speed-up stay).
  - Tour, shop and bag lists: event, course and club names cut off with "..." now wrap to a second line (tour names in full; shop names, kinds and perks up to two lines). The bag's distance bars still shorten long club names inside short bars (see Left).
  - The DEV MODE tag sat on the hole card; it now hides while the in-play cards show (the red MARK button marks Developer mode there).
  - Layout bot findings: 157 before, 36 after (the rest: the clubhouse menu's window frames over the trophy and counter art, which is the drawing, and the bag bars).
- **Patron lines:** the 70 Australia and 60 California lines Taylor rated Dud are cut (Australia 180 -> 110, California 183 -> 123). The cut lines are kept in the project files (patrons/crowd-bank/cut/). No new lines; other regions unchanged.
- **Found on the way:** after a pause or a tap handler reset the frame clock, the game's clock could step backwards for a frame (seen in the test browser running time 6 s backwards after closing Mark it). Every frame's step is now at least 0.

## Checks

- `test/markit24.js` (new, browser): Developer mode on: no MARK on the menu; MARK at address stops the game and holds the view; a tap on the ball lands within 0.01 m of it; the spot has map metres, yards and the ground; an empty note isn't saved; the saved note has course, hole, spot, camera, tap and a picture (IndexedDB); the game resumes at address with the HUD back; a mark during the flyover holds the view and the flyover carries on; Pause shows Mark it notes (2); the list shows both with pictures; copy text has everything; delete; Back to Pause; real save byte-for-byte untouched; no page errors. Developer mode off: no MARK button in a round. Names: two boxes on the tour, a missing last name is asked for, "Taylor Hays" saves with bib "HAYS"; old saves (Keith / Keith Hays / Mary Ann Smith / none) give KEITH / HAYS / SMITH / YOU; Settings > Your name edits an old one-word name. All pass.
- `test/devmode23.js`, `test/kit/saves.js` (every published save loads, resumes), `test/kit/layout.js` (3 sizes), `test/kit/feel.js --quick` (against main's build), `test/kit/bots.js --quick`: see the PR.
- Independent review subagent: no blocking code errors; one likely iPhone problem (the share sheet opened after waiting on the pictures, which Safari refuses outside a tap) fixed by preparing the files when the list opens; also fixed: IndexedDB open timeout, toasts above the mark layer, keyboard focus inside the tap, the click that could land on the sheet, the DEV tag's cache, the tap position stored at tap time, button words breaking mid-word.

## Left

- The bag's distance bars still shorten long club names inside short bars ("U.S. Kids UL7-63 Pitching" in a 79 yd bar). Fixing it means a layout choice for the bag (name above the bar, or outside it).
- The flyover has no pause button now (Skip and hold stay).
- The 4096 estate picture uses about 64 MB more memory on the phone; watch for reloads on older iPhones.
- Not touched (per the brief): swing and putting feel, pros, dialogue, tour unlocks. The feel bot's putting and pace gaps to Golf Dreams are the same as main's.
