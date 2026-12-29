# Round 31 report: clubs, not swing speed, set distance (Career & Economy)

Merged into release/big-update (PR #42), not main (D-020).

## What changed for Taylor
- Swing speed is gone. The clubs and ball you own set your distance. No flex fitting, no "Your swing grew", no speed picker in Developer mode. Old saves keep every club, the bag and the money.
- Four steps per brand, with real clubs: Easiest to hit, Easy to hit, For good players, For tour players. Each step goes farther and forgives less. Inside a step each club has a one-line character ("Long, but misses go wider", "Helps fight a slice"). Driver carry: U.S. Kids 156 yd, then about 190-196, 202-216, 215-232, 229-243.
- Money is the only lock: everything is for sale from the start at stepped game prices (driver $250 / $450 / $650 / $900). Balls too. The pink U.S. Kids 4 and the green-jacket Pro V1x stay prizes.
- Calmer shop and My Bag: plain step names, four bars and one line per card, "38 yd longer than your driver" in words, brand with the model, no grid lines, one-line note, plain U.S. Kids names, shafts by flight (1 or 2 per brand), extras under Details.
- Rivals by stage: Blades Brown and Jackson Herrington (locals, strong at the Little Course and Franklin Bridge), the Bryan brothers (development stops), Rickie (tour stops), Scottie Scheffler (majors), Tiger (Augusta). Someone who finishes just ahead of you three events running takes over until the stage changes ("NEW RIVAL"). Every rival's record is kept. Keith and Taylor Hays are out of the computer fields.
- Sponsors in one line: "35% off Titleist gear, plus $350 each event you play their ball." One signature item per deal; if it isn't in the bag that week's check doesn't pay, said on the results screen. Sponsor badge in the shop and My Bag, struck-through prices, one-sentence letter with Accept.
- Early tour eased a stroke at TN Junior, Legends Junior, Grey Oaks, Santaluz and Sage Valley (robot golfers with the shorter starter set).

## For the next rounds
- Round 34: Career.rivalsAt(stopIndex or stop, career) -> [names]; career.rivals[name] = { met, wins, losses, last, took? }; career.rv = { stage, name, streak } is the takeover.
- Career.dealLine(sponsor, money), Career.dealItem(sponsor), Bag.carries(eq, brand, item), Bag.ballPrice(eq, ball).
- test/kit/layout.js now opens a club card and the ball shelf for real (the 19 "shop-balls" problems were the menu, because the tester never reached the shelf); 0 problems on the shop and bag.
- Retired tests: test/shop15.js and test/jsdom14.js (both already failed on main; old shop and menu labels).
- The saves kit flags the round 14 and 21 money conversions on every old fixture (expected; no load errors). It has no fixtures newer than round 18.
- A local event in progress when this lands redraws its field without the Hays names.
