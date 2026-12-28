# G$tick Golf: beta round 21 report

**What it is:** the career round. G$tick Golf gets a tour you play from The Little Course to Augusta, real money, a trophy room, sponsor letters, cutscenes with one pro each, Quick Play on the courses you've opened, the driving range, and a simpler Pro Shop. Swing feel and course looks are untouched (round 20 is folded in). Menu label "Round 21". Plans and research: project files `gstick-golf/career/` (PLAYERS.md, ECONOMY.md, HANDOFF.md, pace-bots.txt).

## What Taylor asked for, and what's in

**Money is dollars.** Old coins become dollars once at the old rate (3 coins = $1), and so does what you paid for each club. Real gear prices (a new adult driver from $480; balls by the dozen at real prices). No in-app purchases.

**The tour** (Tour on the menu): 16 stops in Taylor's order:
1. Sned's Tour Championship (The Little Course, 9 holes)
2. Tennessee Junior PGA (Franklin Bridge)
3. Legends Junior (Legends North)
4. Mason Rudolph (Legends South)
5. Grey Oaks Invitational
6. Santaluz Classic
7. Sage Valley Invitational
8. Farmers Insurance Open (Torrey North)
9. U.S. Open (Torrey South, 4 rounds)
10. Royal Melbourne Invitational (West)
11. Australian Open (Royal Melbourne Composite)
12. THE PLAYERS (Sawgrass)
13. The Open (Old Course, 4 rounds)
14. PGA Championship (Pebble Beach, 4 rounds)
15. Cypress Point Invitational
16. The Masters (Augusta, 4 rounds)

- **Unlocks:** each stop opens the next when you shoot its target score over the event. A leaderboard shows on the scorecard and at the end.
- **Purses** are paid by finish; winners get the big checks ($400 at Sned's up to $6,000 at the Masters). Replays pay half unless you finish better.
- **Shot bonuses** are paid on the spot: birdie $10, eagle $40, hole in one $250, chip-in $15, a 30 ft putt $10, a pure strike $2, plus one long-drive hole and one closest-to-the-pin hole an event ($25 each).
- **Fields:**
  - Local stops use people Taylor knows (Keith Hays, Taylor Hays, more to add in `tools/career/local-roster.json`) plus made-up local names.
  - Pro stops use today's top players, including Scheffler, McIlroy, Fowler, Rose and Tiger.
  - 4-round majors have a cut.
- **The Masters** is the real 2019 field with every player's exact card (Tiger 70-68-67-70) and the real 147 cut. Scheffler, who wasn't in that field, gets a random card that always stays behind Tiger.
- **Winning the Masters** gives you the green jacket (Tiger puts it on you) and beats the game. You keep playing for money after.

**Trophy room** (Trophies on the menu): a shelf for every stop, with trophies drawn to look like the real ones (no logos), and the green jacket on display.

**Sponsor letters:** after a good finish an envelope appears on the menu with a deal. It starts with the home pro shop (10% off), then a brand ambassador deal, staff, tour and full bag. You get a signing check, pay per event, and money off that brand's clubs.

**Cutscenes:** short low-poly scenes with one pro each:
- The Bryan brothers on the development stops
- Rose at Torrey North
- Scheffler at the U.S. Open
- Rickie in all orange at Sawgrass
- Spieth at The Open
- Tiger in Sunday red at Augusta, where your caddie wears the white jumpsuit with your name on the back

A tap shows a Skip pill; only the pill skips.

**Patron lines:** taps no longer clear a line. A small Skip pill sits by the line, and only the pill closes it.

**Quick Play:** only courses you've opened on the tour, with your own gear. 18 holes, front 9 or back 9 (the back nine is numbered 10 to 18). It pays nothing. The driving range is first on the list: hit any club and see your averages.

**Pro Shop:**
- About three shafts a club, with every flex kept, and two or three grips a brand.
- Your bag's yardages with the new club in its place.
- "Good fit for you" badges; specs behind Details.
- Kids clubs are more forgiving with less spin, and distances are to scale.
- No mph anywhere (your swing shows as your driver's carry).
- New this round (F-029, F-030): an **All** option on the Brands row, the **brand name** on every club card and My Bag row, a **plain line on what each club is for**, and a box at the top that **says what your bag is missing**, with chips to the clubs that fill it.

## Money pace (tools/pacebot.js, 200 careers per skill)

| Player | Adult driver | Full adult bag | Tour gear | Masters jacket first try |
|---|---|---|---|---|
| Casual (2-3 over target) | 2nd event | Sage Valley (7th) | 74% by the PGA | 4% |
| Average (about the target) | 2nd event | Farmers (8th) | The Open | 10% |
| Good (2-3 under target) | 2nd event | Santaluz (6th) | Royal Melbourne | 67% |

The aim was an adult driver after a couple of local events, a full bag around Grey Oaks, and tour gear by the majors. To get closer, this round raised the pay for finishing 2nd to 20th: 2nd now gets 45% of the win, 6th to 10th get 12%, and 11th to 20th get 7%. Shot bonuses come to about $2,300 over a career.

## Review fixes (independent review before the PR)

1. A tour round you quit part-way now picks up where you left it from the Tour screen (it used to restart, which could also pay bonuses twice).
2. Results screens no longer show a leftover leaderboard or letter from the last tour round.
3. Selling clubs pays dollars, not coin-sized amounts (the kids set no longer sells for more than a win).
4. The patron Skip pill hides while paused or in a cutscene.
5. The old six-hole tour and daily round (only reachable from an old saved round) pay nothing now.
6. Withdrawing from an event also drops its saved round.
7. Guards so a stale saved round can't break the leaderboard or a playoff.
8. Turning down the home pro shop deal sticks.
9. The cutscene safety timer counts only time on screen with frames running.
10. A hole that paid a bonus before a quit pays nothing again when replayed.

Also: card prices show your sponsor discount, and the money pills read "Money" to screen readers.

## Tests

- **Plain Node, all passing:** test/career20.js (tour logic and game screens), cutscene20.js, range20.js, lineskip21.js (new: patron Skip pill), shopasks21.js (new: All brands, brands, what each club is for, what's missing), shop_plain.js, shop16_3.js, bag14.js, rig20/intro20.js (every course's hole intro), rig20/chatter20.js (Augusta patron lines, no errors).
- **Checked in this run:** of the remaining tests, 22 more pass. The rest need tools this machine doesn't have (playwright, jsdom, headless-gl) or other arguments; I checked that they fail the same way on main.
- **Tests changed:** bag14 (the old tour pays nothing now; no mph in results), shop16_3 (six brand tabs, All first), career20 (resume after a quit, no second bonus), rig16/boot.js (loads the career files).
