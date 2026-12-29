# Round 34 (Career & Economy): the tour's home screen

Taylor (Dec 28-29): "Should the tour have more of like its own menu as well with more detail" ... "let's max it out", "I want to have different rivals as well", and the sponsor letter: "Dear Your Name ... Welcome to the team. Fake name underneath Titleist Tour Representative."

## What changed
- **The Tour opens on a home screen** (new part `game/23b-tour-home.js`, CSS block "round 34" in `game.src.html`):
  1. Next up: event, course, format, winner's check, the score that opens the next stop (or your place after the last round of an event under way), your group with a tee time (your rival(s) tagged), the trophy you're playing for, Tee off / Continue. No name yet: Tee off opens the stop page, which asks for it.
  2. Road to the Stick Piece: all 16 stops as a winding 4 x 4 path; trophies for wins, your best finish on the others, gold rings on majors, the path filled in gold up to where you are, a pulsing Next. Tap a stop for its page.
  3. Your standing: money list rank (junior rankings on the local stops), career prize money, wins and top 10s, the top of the list with you and your rival, the current rival(s) with head to head, and Past rivals with each record (round 31's rivals by stage and takeover).
  4. Trophy case: trophies on a shelf, the pink U.S. Kids ball and the green jacket. Tap: Trophy Room.
  5. Sponsor and gear: round 31's one-line deal, whether the signature item is in the bag, earned so far, what earns the next deal; an offer waiting opens the letter; My Bag and Pro Shop. Back from the Trophy Room, bag and shop opened here comes back to the tour.
  6. Full schedule (the old list) and the Game / Real fields setting at the bottom.
- **career.js:** every finished event is logged (`c.log`) and prize money added up (`c.earn`); old saves get an estimate once from their best finishes. `season()`, `moneyList()` (the field's finishes seeded from strength, the 2019 Masters from its real finishes; you count your best finish per stop, as they do), `SHORT` stop names, `REPS` (one invented tour rep per brand).
- **Sponsor letter:** "Dear <your name>," (the name entered at the tour's first stop; a save with none is asked once on the letter), "Welcome to the team," signed by the brand's invented rep with "<Brand> Tour Representative" under it.

## Checks
- New: `test/career34.js` (Node), `test/rig34/tourhome.js` (browser: every way in and out, live event, no-name Tee off, 360/393/820 layouts). Updated: `test/career20.js`, `test/markit24.js` (the tour opens on its home now).
- Passing: parts28, career20, career27, career34, bag14, cutscene27, devmode23, shop16_3, shop_plain, lineskip21, range20, markit24, ticks22, rig34.
- Kit: layout (tour screens 0 finds at three sizes; one in-round toast overlap at 360 px, not this round), saves (same as release/big-update before this round).
- Independent review: nothing blocking; fixed replays climbing the money list, Next marking only the next stop, initials from names with spaces, the results screen's Next landing on the stop page.

## Pictures
Project folder `round-34/`: preview-before-after.png, preview-*.png, sponsor-letter.png.
