# G$tick Golf: beta round 16.3 report (The Rack: a new pro shop and bag, and golf balls)

Built on round 16.2 (putting, roll, landings and greens), which sits on 16.1, so everything in rounds 16 to 16.2 is as it was. This pull request carries 16.2 with it, so merging it brings 16.2 too if that isn't merged yet. The ball's colour and print sit under 16.2's spinning-ball blur, and the balls' small effects ride on top of 16.2's launch and landing code (they change each club's carry, spin and dispersion, which 16.2's engine then flies and rolls). The menu reads "Round 16.3". You picked "The Rack" from the shop and bag mockups (in the project's `gstick-golf/shop/`), then asked for a ball ladder topped by the pink U.S. Kids Golf 4.

## What you'll see

1. **The Pro Shop looks like the clubhouse menu now.** A wood wall up top with a back button, a hanging green sign and your coins; maker tabs on the wood (Titleist, PING, TaylorMade, Callaway, L.A.B.); a green panelled room below. Category chips (All, Drivers, Woods, Hybrids, Irons, Wedges, Putters, Balls, and Earlier models), then the maker's clubs as cards in two columns, grouped by kind under gold headings. Each card shows the club, three small bars (distance, forgiveness, spin; putters aim, pace, stability) and its price. Clubs you own say "In your bag".
2. **Tap a card for the club's page.** The club stands in a wooden display case (switch Top / Face, or Back / Address for irons), with its year. Under it: the name, and a gold tag with its carry at your swing speed against the club in your bag ("+18 on yours"). Two tabs:
   - **Stats:** every bar (wedges add sand, rough and tight lies), with a small dark mark over each bar for the club in your bag, and the full carry for each club of a set.
   - **Build:** round 15's loft, set make-up, wedge grinds, finish, shaft and flex (with fit dots), grip and putter length, in big buttons. The picture, the bars and the carry follow what you pick.
   - **The Buy bar** stays at the bottom of the screen with the price.
3. **Sharper club pictures.** Each picture is drawn at your screen's full resolution (round 15 drew 220 pixels and stretched it), with a dark ink outline like the menu's drawings. They're drawn a few at a time as the cards scroll into view, and kept.
4. **The bag is your yardage on the range.** Your swing speed and the flex bands on the wood; then a mown range with yardage boards at 50, 100, 150 and 200 yd. Each slot is one row: its badge (with a green, gold or red fit dot), a small picture, and a ball flight out to its carry, so gaps stand out. Empty slots are dashed ("+ Add a 3 wood · about 186 yd"). Tap a row for the club's page: the case, its bars, and round 15's tuning (hosel, weights, bends, shaft, grip, putter fitting), Take out, Sell and "Shop for…". Your locker is below, with pictures.
5. **Golf balls (new).** A "Ball in play" row on the bag screen and a Balls shelf in the shop. You start with a plain white **Range Ball** that just says RANGE (it plays exactly as every ball did before). Up the shelf, cheapest first: **Noodle** 150 (cursive name, red number), **Bridgestone e6** 300 (a sharp, slanted black B drawn by us), **Srixon Q-Star Tour** (yellow) 450, **Vice Tour** 520 (white) and **Vice Pro** 600 (neon lime), both in script, **Callaway Chrome Soft Triple Track** 800 (the name arched over the number, three short red-blue-red lines under it), **TaylorMade TP5** 900 (says TaylorMade, with a long putting line either side of the name), **Titleist Pro V1** 1,050 and **Pro V1x** 1,100 (Titleist with Pro V1 or Pro V1x under it; the V1x has a red number), and on top the **U.S. Kids Golf 4**: pink, with a small plain American flag, blue "U.S. Kids Golf" and a blue 4, at **3,000 coins**. It's the best on every bar.
   - Each ball's name is in its own font, never a copy of a maker's logo or wordmark. Two free fonts ship with the game in `fonts/` (Dancing Script for Vice, Pacifico for the Noodle; SIL Open Font License, `fonts/OFL.txt`); the ball pictures and the ball on the course are drawn again once they load.
   - Each ball has small effects, as you asked: the pink 4 adds about 1.9% carry, 5.5% spin, 4.4% straighter shots and truer putts. The Noodle runs long with less spin; the Triple Track helps putts most below the pink 4.
   - A ball is bought once and kept. "Play this ball" switches between ones you own. A round in progress keeps the ball it started with.
   - **The ball in play shows its colour, name, number and lines on the course** (only the ball's texture changes, so round 16.2's ball work combines with it).

## Please try on your iPhone

1. Open the Pro Shop: do the cards look like the menu, and are the club pictures sharp?
2. Open a driver: switch Top and Face, then Build: does the picture change with the shaft and grip colours, and do the bars and carry move with the loft?
3. Scroll a long list (Titleist, All): do pictures appear quickly, and does it scroll smoothly?
4. Open the bag: does the range read well, and does a row open the club's page and tuning?
5. Buy a ball and hit a few shots: can you see its colour on the course?

## How it was tested

- **`test/shop16_3.js` (new, plain Node, nothing to install):** the shelf (11 balls, Range Ball first, free and printed RANGE, a Vice and a Vice Pro, the Titleist and Chrome Soft and TaylorMade and Bridgestone prints, prices rising, the pink 4 dearest and best on every stat, every effect small), the Range Ball changes no club number, buying and switching balls, the snapshot keeps the ball; in the game: maker tabs and grouped cards, a driver's page (case, five bars, the mark for your driver, the carry tag), Build and a loft change, the Balls shelf and the pink 4's page, buying it (3,000 coins, the driver carries farther), the range (13 rows, longer clubs farther, the ball row), back buttons, a club picture with the outline, and an old save with no ball. All pass.
- **Updated for the new screens:** `test/bag14.js` and `test/jsdom14.js` (every category × maker list draws, a PING driver's page, a too-stiff flex, buy, the bag's rows and club page, the locker). Both pass. `starter14.js` and `catalog15.js` pass.
- **A static look at the real screens:** the shop and bag were booted in jsdom and drawn with WeasyPrint (club pictures stood in by the round 15 sheet, since no WebGL there). It doesn't do every layout rule a phone does, so it only checked the pieces fit.

## What I couldn't check

- How it looks and feels on a real iPhone: no browser could be installed in this container, so the Playwright tests (`shop15.js`, `menu14_1.js` and the rest) didn't run.
- The speed of drawing club pictures on the phone (one WebGL render plus the outline per picture; about 1 to 3 ms each in round 15, a bit more at full sharpness).
- The balls' colours and lines are from what I know of the real balls, not checked against photos. The shelf picture is in the project's `gstick-golf/shop/round-16.3/` (drawn with the same two free fonts the game ships).
