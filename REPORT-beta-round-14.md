# G$tick Golf: beta round 14 report (your bag and the pro shop)

Built on Round 13.1, so the 100% power cap, the shorter pull, the putting camera, the callouts and all 16 real courses are as they were. The menu reads "Round 14". This is part A of the equipment plan in the project's `gstick-golf/equipment/SPEC.md` (that file calls it round 13; its round 14 is now 15 and its sponsors are now 17).

## What you'll see

1. **A one-time screen the first time you open it.** Your three old upgrades become coins: 110% of what you paid (maxing all three cost 9,900, so a maxed save gets 10,890). Your clubs stay exactly as they were, as the "House set" at a 105 mph swing, so every carry is the same as yesterday. The same screen offers **Start with the U.S. Kids set**: you start over at 75 mph with the kids' seven clubs and keep your coins and results (it asks you to confirm, and the House set goes).
2. **New players** start with the real U.S. Kids Golf UL7-63 seven-club set (15° driver, 4 hybrid, 6 and 8 irons, PW, SW, Sandhills putter), 300 coins and a 75 mph swing. Full carries: 190, 164, 145, 124, 107 and 78 yd. The 3W, 5I, 7I, 9I, GW and LW slots are empty, and the first U.S. Kids add-on is free.
3. **Bag** (new menu button): your swing speed in big type over the flex bands (L, A, R, S, X, TX with their mph), then the 13 slots. Each row shows the club, its shaft and flex, its full carry at your speed, and a coloured left edge for the fit (green fitted, yellow a little off, red well off: "Too soft: higher and left" or "Too stiff: lower and right"). Empty slots are dashed with the yardage they'd cover. Tap a row to change the shaft or flex (60 coins), take the club out, sell it, swap in a spare, or jump to the shop for that slot. Clubs you've replaced wait in the **Locker**.
4. **Pro Shop:** chips for Drivers, Woods, Hybrids, Irons, Wedges, Putters, and for each maker. 73 clubs:
   - **Titleist:** GTS2 and GTS3 drivers and fairways, GT1 and GT3 hybrids, T350 and T100 irons, Vokey SM11 wedges, Scotty Cameron Studio Style Newport 2 and Phantom 7.2.
   - **PING:** G440 MAX and LST drivers and fairways, G440 hybrid, G440 and i240 irons, s259 wedges, Scottsdale Anser and Scottsdale TEC Hayden.
   - **TaylorMade:** Qi4D Max and LS drivers, Qi4D Max and Tour fairways, Qi4D Max and Qi4D Rescues, Qi Max and P·7CB irons, Milled Grind Chrome and MG5 wedges, Spider Tour V and Spider ZT Max.
   - **Callaway:** Quantum Max and Triple Diamond drivers and fairways, Quantum Max hybrid and Apex utility iron, Quantum Max and Apex Pro irons, CB 12 and Opus SP wedges, Odyssey Ai-DUAL #1 and TRTL DB.
   - **L.A.B. Golf:** DF3, MEZZ.2i, LINK.2.1, OZ.1 (all torque-free).
   - **U.S. Kids Golf:** the UL7-63 add-ons (3W, 5I, 7I, 9I).
   Each card shows the maker, tier, year, price (1 dollar = 3 coins), a one-line description and four bars (distance, forgiveness, spin, workability; putters: aim, stability, torque-free). Tap it to pick a stock shaft and flex (the fit is coloured against your speed) and see the full carry for every club it fills. Irons and wedges can be bought one at a time or as a set (5% off). A new club goes straight into your bag.
5. **Real names, no logos:** names are plain text in the game's own fonts. The club heads now take each model's crown, sole, face and finish colours (chrome, satin, black, raw) and the driver's size from its cc; no marks of any kind. A line at the bottom of the shop says the game isn't connected with or endorsed by the makers.
6. **Prize money on the Tour:** six-hole events pay 80 coins for event 1 up to 240 for event 9, the Little Course 160, the other real courses 360 and Augusta 500, times your finish against the cut: missed 25%, made 50%, 1 under the cut "Top 10" 80%, 2 under "Top 3" 120%, 4 under "Win" 160% (18-hole events double those margins). A replay pays half unless you beat your best finish. The results card shows the prize line.
7. **Swing speed grows:** +0.5 mph for a six-hole round at 75 mph, tapering as you get faster (18 holes count three times), +0.3 per new star, up to 115. The results card shows "Swing speed +0.5 mph". As you pass about 76 mph the kids K-Flex starts to read "too soft", which is your cue to move to adult shafts.
8. **A round keeps its clubs:** if you shop or change the bag in the middle of a round, Continue still plays the clubs it started with; the new ones count from the next round.
9. **"Yanked it"** (your add-on): a full swing pulled well past full (106% of the pull or more) gets "Yanked it" at contact, in place of the slice or hook line, and the cart-ride line won't pile on after it. A putt gets it when you pull the full putting stroke and it runs 3 m or more past, or when the stroke is pulled hard left and finishes left of the line. I read "pull it pretty hard" as pulling the thumb back too far, since that's the game's pull. If you meant the ball starting left of the target, say so and I'll switch it.

## How the clubs play
- Every club's carry is the slot's adult carry × your speed (105 mph = 100%; at 75 mph drivers are 80%, wedges 90%) × the head (±5% at most) × the shaft fit. A badly fitted shaft costs up to about 10%, so playing and fitting matter more than buying.
- Better tiers aren't simply better: players and tour heads spin less and curve more on a bad swipe, game-improvement heads forgive more and keep more distance on a slow tempo (the head's "mishit keep").
- Each club's built-in draw or fade lean is a small steady curve.
- Putters: the catalog's aim number scales the stroke's aim error; on poor strokes a high-MOI head twists less and a blade more, and a torque-free head (L.A.B., Spider ZT Max) cuts most of the face twist. The House putter plays exactly as the old one. Distance control per putter is in the catalog but not wired yet (round 15's putter fitting).

## What's not in yet (rounds 15 and 17)
Adjustable hosels and CG tracks, loft and lie bends, iron set make-ups beyond picking clubs, wedge grinds, aftermarket shafts, fittings, balls, speed training, putter and iron head shapes (the shapes are still round 13's; only colours and driver size change), the full catalog, last-season and used racks, Recommended / Stretch badges, sponsors, long drive and closest to the pin.

## How it was tested
- This cloud session has no browser, so I couldn't look at the screens or the 3D clubs, and I couldn't run the Playwright tests or measure frame time on a phone (jsdom builds the page but doesn't lay it out or draw it).
- New `test/stubdom14.js` boots the real game in plain Node with a small hand-made page (no packages to install). New `test/bag14.js` uses it, 44 checks, all passing:
  - the House set at 105 mph carries round 13.1's bag to within 1 yd (it's exact); the kids set at 75 mph carries 190 / 164 / 145 / 124 / 107 / 78;
  - round 13.1 saves (upgrades, results, settings, a round half played on a generated course and on Augusta) load three times over: the refund lands once (1,234 + 4,290), a backup of the old save is kept, every other field is unchanged, and Continue resumes hole 5 with the old carries;
  - a maxed save gets 10,890, and switching to the kids set keeps the coins;
  - the shop's every category and maker list draws; buying the free kids 3 wood, a Titleist iron set and a PING driver updates the bag and the engine; a round in progress keeps its clubs; a quick round with the kids bag never lands on an empty slot; the bag screen draws 13 rows with 5 empty;
  - event 1 under the cut pays its prize and adds speed; "Yanked it" fires at 110% and not at 103%; the House putter is unchanged and a DF3 holds a bad stroke straighter.
- After your OK I installed jsdom and canvas in my own workspace (jsdom 26, since newer jsdom no longer uses canvas). New `test/jsdom14.js` runs the real page's buttons on top of `test/node13_1.js`, 21 checks, all passing: the notice, the menu, every shop list, opening a PING driver card, a stiffer flex reading "Too stiff" with a shorter carry (201 to 188 yd at 75 mph), the buy button off until you have the coins, buying, the bag rows and locker, a few shots on every real course with the kids bag, the results card, and a round 13.1 save resuming with the House clubs.
- CPU time per frame at the tee, without the 3D drawing: about 1 to 2 ms on every course, no slower than round 13.1's 2 ms on the same check. The GPU side still needs your phone.
- `test/bot.js` (24 tour events) gives the same scores as round 13.1's engine, and `calib.js` the same carries.
- New `test/starter14.js`: the old test bot plays Willow Creek Open (cut +4) 40 times with each bag. The kids set averages 22.0 (par 23) against the House set's 19.4, and both always make the cut. The bot putts better than people do, so the real gap will be larger; the 70% target for an average player needs your thumb.
- Rebuilding the bag (after a purchase, a flex change, or the speed growing at the end of a round) takes about 0.15 to 0.2 s in Node on the results or menu screens, never during a shot. A phone may take two or three times that.
- Old tests that write a save with upgrades (`savecompat*`, `tour8`) now see the upgrades turn into coins, as intended.

## Please try on your iPhone
1. Open the app once: does the "Upgrades are now clubs" screen show your refund? Pick **Start with the U.S. Kids set** to see the starter game (or keep the House set if you'd rather).
2. Open **Bag**: is the speed, flex bar and row list readable at phone size, and do the fit colours make sense?
3. In the **Pro Shop**, open a driver, switch shafts and flexes, and buy something: does it land in the bag, and does the carry match on the course?
4. Play Willow Creek Open with the kids set: does it feel short but fair, and do you make the cut?
5. Look at a new driver and a set of irons at address: do the colours look like the real clubs, and can you still follow the head through the swing? (The bright orange head is gone for real models.)
6. Pull a drive well past full: "Yanked it"?
