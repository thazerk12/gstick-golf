# G$tick Golf: beta round 27 report

**What it is:** the Career & Economy items Taylor asked to have built while he was at work (Dec 28): a ball ladder to climb, four new pros, pro lines before and after rounds, a rival, the full adult bag around Grey Oaks, and the bag's long club names. Menu label "Round 27". Built on round 26 (course looks untouched).

## What's in

**Ball ladder** (F-033, F-041). Each ball opens in the Pro Shop when the tour reaches its stop and is a little better at spin or distance than the one before:

| Ball | Opens at | How it plays |
|---|---|---|
| Range Ball | the start | as always |
| U.S. Kids Golf (pink 4) | win the Tennessee Junior PGA at Franklin Bridge (prize) | straight and true, a touch more carry |
| Noodle | Legends Junior | longer, less spin |
| Bridgestone e6 | Mason Rudolph | straight distance |
| Srixon Soft Feel (new) | Grey Oaks | the longest distance ball |
| Srixon Q-Star Tour | Santaluz | first ball that beats the pink one everywhere |
| Vice Tour | Sage Valley | more bite |
| Callaway Chrome Soft | Farmers | soft, long, spinny; lines help putts |
| Vice Pro | U.S. Open | more spin |
| TaylorMade TP5 | Royal Melbourne | five layers |
| Titleist Pro V1 | THE PLAYERS | the best you can buy |
| Titleist Pro V1x, green jacket | win the Masters (prize) | the best ball in the game |

Effects stay small (2.4% carry at most). A ball you already own stays yours. Real colours and plain-text names, no logos.

**New pros** (F-036, F-041): Xander Schauffele (PGA Championship), Collin Morikawa (Cypress Point), Hideki Matsuyama (Augusta) and Tommy Fleetwood (Australian Open). Aberg is out, as Taylor asked. Each has his own low-poly look (build, hat, outfit; Fleetwood with no hat and long hair) and is always in his stop's field. One pro per cutscene, before and after rounds only.

**Pro lines** (F-028): a short line in a speech card at the top of each scene, in each pro's manner. At Augusta, Tiger says "Big dog." on the first tee, then Matsuyama welcomes you in a scene of his own ("Welcome to Augusta. Enjoy every hole."). Tiger says "Welcome to the club." as he puts the jacket on you. Walk-off lines follow how you did. Lines are written for the game, not real quotes.

**The rival: Rickie Fowler.** He plays every pro stop from Grey Oaks to the Masters, wears a RIVAL tag on the leaderboard and always shows on it. After every event you both play, the results screen shows his line and the head-to-head ("you 2, Rickie 1"). His Sawgrass scene knows who's ahead.

**Money pace** (F-041): local and early pro purses went up (Sned's $600 up to the Australian Open $2,100, each stop paying more than the last). Pace bots (tools/pacebot.js, 200 careers a skill):

| Player | Adult driver | Full adult bag | Tour gear |
|---|---|---|---|
| Casual | Tennessee Junior | Grey Oaks | The Open |
| Average | Tennessee Junior | Grey Oaks (was Farmers) | THE PLAYERS |
| Good | Tennessee Junior | Mason Rudolph | U.S. Open |

**Bag** (F-034 leftover): each club's full name now sits on its own line above its distance bar, so no name is cut.

## How to check it in Developer mode
Menu gear > Developer mode (every stop open, every ball, $1,000,000):
1. Pro Shop > Balls: the ladder in order, the green-jacket Pro V1x last. (With Developer mode off, a new career shows "Opens at ..." on balls the tour hasn't reached.)
2. Tour > The Masters > Tee off: Tiger's "Big dog.", then Matsuyama's welcome. One Skip skips both.
3. Tour > Australian Open, PGA Championship or Cypress Point: Fleetwood, Schauffele or Morikawa on the first tee.
4. Finish any pro event: Rickie's line on the results screen and the RIVAL tag on the board.
5. My Bag: names above the bars.

## Review fixes (independent review)
1. Rickie's card no longer lingers on a later Quick Play results screen.
2. Losing a playoff to Rickie now counts as a loss.
3. One Skip covers Tiger's and Matsuyama's scenes.
4. His Sawgrass walk-off line agrees with the head-to-head; a both-missed-the-cut line.

## Tests
- test/career27.js (new, Node): ladder, prizes, new pros' stops and fields, lines, rival scoring incl. playoffs, pace bots.
- test/cutscene27.js (new, no-browser rig): lines on screen at the right moments, the Augusta pair, the rival card and tag, no leftover card, the shop's locked balls, the bag's names.
- Updated: cutscene20, shop16_3, career20, stubdom14 (loads pros.js).
- Also run on the merged build (round 26 + 27): career20, shop16_3, shop_plain, shopasks21, bag14, cutscene20, lineskip21, range20, starter14, catalog15 (Node); devmode23, ticks22, markit24, rig26/careerintro26 (browser): all pass.
- Kit: layout.js 3 sizes: 18 medium, all the clubhouse menu's window art behind the shop (the bag's bars are gone from the list; round 26 had 36); saves.js: every published save loads with 0 page errors (findings are the old coin migrations, as on main); bots.js --quick: the same course findings as main (engine and courses untouched).

## Left
- Taylor to play: whether the ladder pace feels right, the lines' tone, Rickie as the rival.
- Still on hold, as agreed: more lines per pro, more pros.
