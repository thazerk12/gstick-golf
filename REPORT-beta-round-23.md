# Round 23: Developer mode

Menu label "Round 23". Taylor (Dec 28): "I need a way that I can play all the courses for testing purposes ... toggle like developer mode in the game, or I can see all the courses and have access to the money and clubs and stuff, but then I can toggle it off to see what it would be like without that?"

## What changed

1. **The switch:** clubhouse menu, gear (Settings) > **Developer mode**. It asks once, then the game restarts on the other save. The row turns brick red while it's on.
2. **A separate test save.** Developer mode runs on its own save (`gstick-dev-save-v1`); the switch itself is `gstick-devmode-v1`. While it's on, the real career (`tempo-golf-v1`) is never written. Turning it off reloads the real career exactly as it was, a round in progress included.
   - The first time on (or after **Reset test save**), the test save starts as a copy of the real career (bag, settings, name, trophies), without any round or tour event in progress.
   - Every start in Developer mode tops it up: every tour stop open (so Quick Play lists all 16 courses), at least $1,000,000 for the Pro Shop, and every ball including the U.S. Kids 4 prize ball.
   - Turning it on copies the real save's settings (sound, units, camera...) into the test save. Nothing is ever copied the other way.
   - A broken test save starts over as a fresh copy.
3. **The marker:** a small red DEV MODE tag at the top of the screen on every screen, and "Round 23 · DEV" on the menu, so screenshots can't be confused. Shot-log swings made in Developer mode carry `devMode: true`.
4. **Test tools** (in Settings, only while on):
   - **Swing speed:** Kids 75 / Junior 90 / Adult 105 / Tour 115 mph, with the driver carry it gives.
   - **Jump to any course and hole:** pick a course and hole, Play from this hole. It's a Quick Play round from that hole to the last, with the real hole numbers (Continue and Again keep them).
   - **Reset test save.**
5. Nothing else changes: economy, tour, prices and the normal game are as they were.

## Checks
- `test/devmode23.js` (new, browser): three saves (round 18.1 career, round 18.1 half-played Augusta round, new player). Off, on, play and buy in dev, off, on, reset, off, a broken test save, off: the real save and its backup stay byte-for-byte the same every time; $1,000,000, stop 16 of 16, 16 Quick Play courses, 11/11 balls; jump to Augusta 12 starts hole 12 with 7 to play; swing speed changes; no page errors. All pass.
- Jump rounds played to the results screen on The Little Course (from 8) and Torrey Pines South (from 16); real save untouched.
- saves.js: same findings as main (the old coin and upgrade migrations). Engine, courses, career and bag code untouched, so physics, course and bot results are main's.
- Independent review: nothing blocking; six smaller points (shot-log flag name, Continue's hole number on a jump round, Again keeps the jump, ask before replacing a test round, a broken save, the settings box scrolling on short phones) all fixed.

## Left
- The scorecard's OUT/IN split on a jump round counts the holes played, not the course's nines (Developer mode only).
- Browser for tests here: Chrome for Testing headless shell 153 from Google's storage (Playwright's own download host is closed in this sandbox); `CHROME=/tmp/cft/chrome-headless-shell-linux64/chrome-headless-shell PW=/opt/node-tools/node_modules/playwright`.
